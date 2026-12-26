import type { Collider, RigidBody } from '@dimforge/rapier3d-simd-compat';
import { BatchedMesh, BufferAttribute, BufferGeometry, Group, InstancedMesh, Material, Matrix4, Mesh, MeshStandardMaterial, type Object3D, Quaternion, Vector3 } from 'three';
import type { Model } from './assets.ts';
import { KINDS } from './materials.ts';
import { type Cut, type Physics, RAPIER, type Target } from './physics.ts';

export type PropData = { kind: string; liquid?: string[]; pieces?: { volume: number; hull: number[] }[]; bonds?: [number, number, number][] };
type Bond = { a: number; b: number; area: number; middle: Vector3 };

const GONE = new Matrix4().makeScale(0, 0, 0), spot = new Matrix4(), now = new Matrix4();
const pose = (m: Matrix4) => { const at = new Vector3(), turn = new Quaternion(), scale = new Vector3(); m.decompose(at, turn, scale); return { at, turn, scale }; };
const HIT_SHARE = 0.18; // part of the blow that goes into any one joint
const LOOK_AHEAD = 0.25; // metres; stops thin fast pieces sinking into the floor

/** One kind of object: its meshes, cut pieces and joints, shared by every copy in the room. */
export class PropType {
  kind: string;
  hulls: Float32Array[];
  centres: Vector3[];
  volumes: number[];
  bonds: Bond[];
  batches: { mesh: BatchedMesh; pieces: Map<number, number> }[] = [];
  liquid: boolean;
  id: string;
  /** The unbroken copies, drawn together part by part. */
  private whole: { mesh: InstancedMesh; offset: Matrix4 }[] = [];
  private lit: { mesh: Mesh; offset: Matrix4 }[] = [];
  private made = 0;
  private dress: (m: MeshStandardMaterial) => MeshStandardMaterial;

  /** `copies` is how many of it the room holds. `dress` may swap a material, and `kind` what it is made of. */
  constructor(id: string, { model, cut, data }: Model, group: Object3D, copies: number, dress = (m: MeshStandardMaterial) => m, kind = data.kind) {
    this.id = id;
    this.dress = dress;
    this.kind = kind;
    this.liquid = !!data.liquid?.length;
    const pieces = data.pieces ?? [];
    this.hulls = pieces.map((p) => new Float32Array(p.hull));
    this.volumes = pieces.map((p) => p.volume);
    this.centres = pieces.map(({ hull }) => {
      const c = new Vector3();
      for (let i = 0; i < hull.length; i += 3) c.add(new Vector3(hull[i], hull[i + 1], hull[i + 2]));
      return c.divideScalar(hull.length / 3);
    });
    this.bonds = (data.bonds ?? []).map(([a, b, area]) => ({ a, b, area, middle: this.centres[a].clone().lerp(this.centres[b], 0.5) }));
    model.updateMatrixWorld(true);
    const root = model.matrixWorld.clone().invert();
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const material = dress(o.material as MeshStandardMaterial), offset = root.clone().multiply(o.matrixWorld);
      // Each lamp gets its own light, so one can go out without the others.
      if (material.userData.glow) { this.lit.push({ mesh: new Mesh(o.geometry, material), offset }); return; }
      const mesh = new InstancedMesh(o.geometry, material, copies);
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      mesh.frustumCulled = false;
      group.add(mesh);
      this.whole.push({ mesh, offset });
    });
    cut?.traverse((o) => { if (o instanceof Mesh) this.batches.push(this.batch(o, group, copies)); });
  }

  private batch(mesh: Mesh, group: Object3D, copies: number) {
    const source = mesh.geometry as BufferGeometry;
    const owner = source.getAttribute('_piece'), index = source.index!;
    const byPiece = new Map<number, number[]>();
    for (let i = 0; i < index.count; i++) {
      const v = index.getX(i), p = owner.getX(v);
      if (!byPiece.has(p)) byPiece.set(p, []);
      byPiece.get(p)!.push(v);
    }
    let material = this.dress(mesh.material as MeshStandardMaterial);
    // A broken lamp or screen has no light in it.
    if (material.userData.glow) { material = material.clone(); material.emissiveIntensity = 0; }
    if (mesh.material instanceof Material && mesh.material.name === 'inside') {
      const { inside, roughness } = KINDS[this.kind];
      material = this.kind === 'glass' ? (this.glass(mesh) as MeshStandardMaterial ?? material) : new MeshStandardMaterial({ color: inside, roughness });
    }
    const batched = new BatchedMesh(byPiece.size * copies, index.count, index.count, material);
    batched.sortObjects = false;
    batched.frustumCulled = false;
    batched.visible = false;
    batched.castShadow = batched.receiveShadow = !material.transparent;
    const pieces = new Map<number, number>();
    for (const [piece, corners] of byPiece) {
      const remap = new Map<number, number>();
      const compact = corners.map((v) => { if (!remap.has(v)) remap.set(v, remap.size); return remap.get(v)!; });
      const geometry = new BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const from = source.getAttribute(name);
        const to = new Float32Array(remap.size * from.itemSize);
        for (const [v, i] of remap) for (let k = 0; k < from.itemSize; k++) to[i * from.itemSize + k] = from.getComponent(v, k);
        geometry.setAttribute(name, new BufferAttribute(to, from.itemSize));
      }
      geometry.setIndex(compact);
      pieces.set(piece, batched.addGeometry(geometry));
    }
    group.add(batched);
    return { mesh: batched, pieces };
  }

  private glass(mesh: Mesh) {
    let found: Material | undefined;
    mesh.parent?.traverse((o) => { if (o instanceof Mesh && (o.material as Material).transparent) found ??= o.material as Material; });
    return found;
  }

  /** One more unbroken copy. `move` places it; without a matrix it vanishes. */
  intact() {
    const copy = new Group(), glows: MeshStandardMaterial[] = [], slot = this.made++;
    for (const { mesh, offset } of this.lit) {
      const own = mesh.clone(), material = (mesh.material as MeshStandardMaterial).clone();
      own.material = material;
      own.applyMatrix4(offset);
      own.castShadow = own.receiveShadow = !material.transparent;
      glows.push(material);
      copy.add(own);
    }
    const move = (matrix?: Matrix4) => { for (const { mesh, offset } of this.whole) { mesh.setMatrixAt(slot, matrix ? spot.multiplyMatrices(matrix, offset) : GONE); mesh.instanceMatrix.needsUpdate = true; } };
    return { copy, glows, move };
  }
}

/** A connected set of pieces moving as one body. */
class Chunk {
  body: RigidBody;
  pieces: number[];
  constructor(body: RigidBody, pieces: number[]) { this.body = body; this.pieces = pieces; }
}

export class Prop {
  type: PropType;
  health: Float32Array;
  chunks: Chunk[] = [];
  broken = false;
  /** The body it started with; the largest part keeps it. */
  body: RigidBody;
  /** Lit parts of the whole model. */
  glows: MeshStandardMaterial[];
  /** Moves with the whole model until it breaks: its lit parts, clock hands and the like. */
  object: Group;
  private move: (matrix?: Matrix4) => void;
  private group: Object3D;
  private slip?: number;
  private bounce?: number;
  private chunkOf: Chunk[] = [];
  private colliders: Collider[] = [];
  private instances: { mesh: BatchedMesh; id: number }[][];
  private physics: Physics;
  onBreak: (prop: Prop, point: Vector3, energy: number, first: boolean, pieces: number) => void = () => {};

  onHit: (prop: Prop, point: Vector3, direction: Vector3, energy: number) => void = () => {};
  use?: () => boolean;

  /** `fixed` things hang on the wall until something that strong (J) hits them. `slip` and `bounce` replace the material's own. */
  constructor(type: PropType, position: Vector3, rotation: Quaternion, physics: Physics, group: Object3D, { fixed = 0, slip, bounce }: { fixed?: number; slip?: number; bounce?: number } = {}) {
    this.fixed = fixed;
    this.home = new Matrix4().compose(position, rotation, new Vector3(1, 1, 1));
    this.bounce = bounce;
    this.type = type;
    this.physics = physics;
    this.group = group;
    this.slip = slip;
    this.health = new Float32Array(type.bonds.map((b) => b.area * KINDS[type.kind].strength));
    this.instances = type.hulls.map((_, piece) => type.batches.flatMap(({ mesh, pieces }) => {
      const geometry = pieces.get(piece);
      if (geometry === undefined) return [];
      const id = mesh.addInstance(geometry);
      mesh.setVisibleAt(id, false);
      return [{ mesh, id }];
    }));
    ({ copy: this.object, glows: this.glows, move: this.move } = type.intact());
    group.add(this.object);
    this.body = physics.world.createRigidBody((fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(position.x, position.y, position.z).setRotation(rotation).setLinearDamping(0.05).setAngularDamping(0.3).setSoftCcdPrediction(LOOK_AHEAD));
    this.adopt(this.body, type.hulls.map((_, i) => i));
  }

  private fixed: number;
  private home: Matrix4;

  /** Returns a function that moves every part some share of the way back to where it was when the room was new. */
  rewinder(): (share: number) => void {
    const to = pose(this.home), parts = this.chunks.map((chunk) => {
      const here = new Matrix4(), seen = chunk.pieces.map((i) => this.instances[i][0]).find((i) => i);
      if (!this.broken) here.compose(this.object.position, this.object.quaternion, this.object.scale); else if (seen) seen.mesh.getMatrixAt(seen.id, here);
      const lost = here.determinant() === 0, from = pose(lost ? this.home : here);
      // Something lost through a window comes back out of nothing.
      if (lost) from.scale.setScalar(0);
      return { chunk, from, far: Math.min(1, from.at.distanceTo(to.at) / 3) };
    });
    const at = new Vector3(), turn = new Quaternion(), scale = new Vector3();
    return (share) => {
      for (const { chunk, from, far } of parts) {
        // Whatever flew furthest sets off first, so everything arrives together.
        const x = Math.max(0, Math.min(1, (share - (1 - far) * 0.35) / (0.65 + far * 0.35))), t = x * x * (3 - 2 * x);
        at.lerpVectors(from.at, to.at, t).y += Math.sin(t * Math.PI) * far * 0.45;
        this.place(chunk, now.compose(at, turn.slerpQuaternions(from.turn, to.turn, t), scale.lerpVectors(from.scale, to.scale, t)));
      }
    };
  }

  /** Comes off the wall. */
  loosen() { if (this.body.isValid() && this.body.isFixed()) this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); }

  /** Share of it that is still in one piece. */
  get left() {
    const { volumes } = this.type, size = (list: number[]) => list.reduce((s, i) => s + volumes[i], 0);
    return Math.max(...this.chunks.map((c) => size(c.pieces))) / size(volumes.map((_, i) => i));
  }

  /** Whether the part that kept its first body still reaches a spot, given in the object's own frame. */
  reaches(spot: Vector3, within: number) {
    const own = this.chunks.find((c) => c.body === this.body);
    return !!own && own.pieces.some((i) => this.type.centres[i].distanceTo(spot) < within);
  }

  /** Whether a body is one of its parts. */
  owns(handle: number) { return this.chunks.some((c) => c.body.handle === handle); }

  private adopt(body: RigidBody, pieces: number[]) {
    const chunk = new Chunk(body, pieces);
    const { density, friction, bounce } = KINDS[this.type.kind];
    for (const piece of pieces) {
      const shape = RAPIER.ColliderDesc.convexHull(this.type.hulls[piece]);
      if (!shape) throw new Error(`No collision shape for ${this.type.id} piece ${piece}`);
      const mass = this.type.volumes[piece] * density;
      const collider = this.physics.world.createCollider(shape.setMass(mass).setFriction(this.slip ?? friction).setRestitution(this.bounce ?? bounce)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS), body);
      this.colliders[piece] = collider;
      this.chunkOf[piece] = chunk;
      this.physics.targets.set(collider.handle, this.target(piece));
    }
    // Resting weight must not count as a blow.
    const quiet = 12 + body.mass() * 9.81 * 3;
    for (const piece of pieces) this.colliders[piece].setContactForceEventThreshold(quiet);
    this.chunks.push(chunk);
    this.physics.add({ body, debris: pieces.length === 1, place: (m) => this.place(chunk, m) });
  }

  private target(piece: number): Target {
    const prop = this;
    return { kind: this.type.kind, get body() { return prop.chunkOf[piece].body; }, get use() { return prop.chunkOf[piece].body === prop.body ? prop.use : undefined; }, hit: (point, direction, energy, cut) => prop.hit(piece, point, direction, energy, cut) };
  }

  private place(chunk: Chunk, matrix: Matrix4) {
    if (!this.broken) { this.object.visible = matrix.determinant() !== 0; matrix.decompose(this.object.position, this.object.quaternion, this.object.scale); this.move(matrix); return; }
    for (const piece of chunk.pieces) for (const { mesh, id } of this.instances[piece]) mesh.setMatrixAt(id, matrix);
  }

  /** Weakens joints near the blow and lets go of whatever is no longer connected. Returns true if something broke. */
  hit(piece: number, point: Vector3, direction: Vector3, energy: number, cut?: Cut): boolean {
    const chunk = this.chunkOf[piece];
    if (!chunk.body.isValid()) return false; // it has left the room
    energy *= this.physics.frail;
    if (energy > this.fixed) this.loosen();
    this.onHit(this, point, direction, energy);
    if (chunk.pieces.length === 1) return false;
    const { reach } = KINDS[this.type.kind];
    const radius = reach * Math.min(1.8, Math.max(0.5, Math.cbrt(energy / 100)));
    const p = chunk.body.translation(), q = chunk.body.rotation();
    const inverse = new Quaternion(q.x, q.y, q.z, q.w).invert(), local = point.clone().sub(new Vector3(p.x, p.y, p.z)).applyQuaternion(inverse);
    const across = cut?.normal.clone().applyQuaternion(inverse), sideOf = (i: number) => this.type.centres[i].clone().sub(local).dot(across!) > 0;
    let snapped = false;
    this.type.bonds.forEach((bond, i) => {
      if (this.health[i] <= 0 || this.chunkOf[bond.a] !== chunk || this.chunkOf[bond.b] !== chunk) return;
      // The struck piece levers on its own joints however far off they are.
      const away = bond.middle.distanceTo(local) / radius;
      let near = Math.max(1 - away, bond.a === piece || bond.b === piece ? 0.5 : 0);
      // An edge reaches further, but only through joints that straddle its path.
      if (across) near = sideOf(bond.a) !== sideOf(bond.b) ? 1.8 * Math.max(0, 1 - away / 2.5) : near * 0.3;
      if (near <= 0) return;
      this.health[i] -= energy * HIT_SHARE * near;
      if (this.health[i] <= 0) snapped = true;
    });
    return snapped && this.split(chunk, local, point, direction, energy, radius);
  }

  private split(chunk: Chunk, local: Vector3, point: Vector3, direction: Vector3, energy: number, radius: number): boolean {
    const links = new Map<number, number[]>(chunk.pieces.map((p) => [p, []]));
    this.type.bonds.forEach((b, i) => { if (this.health[i] > 0 && links.has(b.a) && links.has(b.b)) { links.get(b.a)!.push(b.b); links.get(b.b)!.push(b.a); } });
    const groups: number[][] = [];
    const seen = new Set<number>();
    for (const start of chunk.pieces) {
      if (seen.has(start)) continue;
      const group = [start];
      seen.add(start);
      for (let i = 0; i < group.length; i++) for (const n of links.get(group[i])!) if (!seen.has(n)) { seen.add(n); group.push(n); }
      groups.push(group);
    }
    if (groups.length === 1) return false;

    const first = !this.broken, from = this.physics.sent.get(chunk.body.handle);
    if (first) this.shatter();
    this.loosen();
    const weight = (g: number[]) => g.reduce((s, i) => s + this.type.volumes[i], 0);
    const centre = (g: number[]) => g.reduce((c, i) => c.addScaledVector(this.type.centres[i], this.type.volumes[i]), new Vector3()).divideScalar(weight(g));
    groups.sort((a, b) => weight(b) - weight(a));
    const { body } = chunk;
    const p = body.translation(), v = body.linvel(), w = body.angvel(), old = body.worldCom();
    const rotation = new Quaternion().copy(body.rotation() as Quaternion);
    const spin = new Vector3(w.x, w.y, w.z);
    const { fling, density } = KINDS[this.type.kind];
    for (const group of groups.slice(1)) {
      for (const piece of group) { this.physics.targets.delete(this.colliders[piece].handle); this.physics.world.removeCollider(this.colliders[piece], false); }
      const at = centre(group);
      const world = at.clone().applyQuaternion(rotation).add(new Vector3(p.x, p.y, p.z));
      const velocity = new Vector3(v.x, v.y, v.z).add(spin.clone().cross(world.clone().sub(new Vector3(old.x, old.y, old.z))));
      const near = Math.max(0, 1 - at.distanceTo(local) / (radius * 1.5));
      const speed = Math.min(fling, Math.sqrt((0.3 * energy) / (weight(group) * density + 0.05))) * near;
      const outward = world.sub(point).normalize();
      velocity.addScaledVector(direction, speed).addScaledVector(outward, speed * 0.6);
      const next = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z).setRotation(rotation).setLinvel(velocity.x, velocity.y, velocity.z)
        .setAngvel({ x: spin.x + (Math.random() - 0.5) * speed * 4, y: spin.y + (Math.random() - 0.5) * speed * 4, z: spin.z + (Math.random() - 0.5) * speed * 4 })
        .setLinearDamping(0.08).setAngularDamping(0.5).setSoftCcdPrediction(LOOK_AHEAD));
      this.adopt(next, group);
      if (from) this.physics.sent.set(next.handle, from);
    }
    chunk.pieces = groups[0];
    body.recomputeMassPropertiesFromColliders();
    body.wakeUp();
    const mover = this.physics.movers.get(body.handle);
    if (mover) { mover.debris = chunk.pieces.length === 1; mover.still = false; }
    this.onBreak(this, point, energy, first, groups.length - 1);
    return true;
  }

  /** Swaps the intact model for its pieces, already in place. */
  private shatter() {
    this.broken = true;
    this.group.remove(this.object);
    this.move();
    for (const { mesh } of this.type.batches) mesh.visible = true;
    const matrix = new Matrix4().compose(this.object.position, this.object.quaternion, this.object.scale);
    for (const list of this.instances) for (const { mesh, id } of list) { mesh.setMatrixAt(id, matrix); mesh.setVisibleAt(id, true); }
  }
}
