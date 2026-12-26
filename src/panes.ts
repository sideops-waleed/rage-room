import type { Collider, RigidBody } from '@dimforge/rapier3d-simd-compat';
import { BatchedMesh, BoxGeometry, BufferAttribute, BufferGeometry, type Material, Matrix4, Mesh, Quaternion, type Object3D, PlaneGeometry, Vector2, Vector3 } from 'three';
import { KINDS } from './materials.ts';
import { type Physics, RAPIER } from './physics.ts';

export type PaneOptions = {
  width: number; height: number; thickness: number; position: Vector3; rotation: Quaternion; kind: string; material: Material;
  /** Texture size in metres; leave out to stretch the texture over the pane. */
  tile?: number;
  /** Where the pane's middle lies on the texture, in metres, so neighbours line up. */
  origin?: Vector2;
  /** Energy needed for the first crack. */
  tough: number;
  /** Stuck to a wall: pieces fall only where it is hit, and the wall behind stays solid. Intact panes are drawn together in `sheet`. */
  sheet?: BatchedMesh;
};

const SLOT_POINTS = 60, SLOT_INDICES = 108;

/** Room for a fixed number of freshly made shards of one material. */
export class ShardPool {
  mesh: BatchedMesh;
  private slots: { geometry: number; id: number }[] = [];
  private next = 0;
  private size: number;

  constructor(size: number, material: Material, scene: Object3D) {
    this.size = size;
    this.mesh = new BatchedMesh(size, size * SLOT_POINTS, size * SLOT_INDICES, material);
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = !material.transparent;
    scene.add(this.mesh);
  }

  /** Uses the next slot. When the pool is full the oldest shard is replaced. */
  take(geometry: BufferGeometry): number {
    const i = this.next++ % this.size;
    const slot = this.slots[i];
    if (slot) this.mesh.setGeometryAt(slot.geometry, geometry);
    else {
      const id = this.mesh.addGeometry(geometry, SLOT_POINTS, SLOT_INDICES);
      this.slots[i] = { geometry: id, id: this.mesh.addInstance(id) };
    }
    return this.slots[i].id;
  }
}

type Shard = { ring: number; sector: number; points: Vector2[]; centre: Vector2; slot: number; collider?: Collider; edge: boolean; loose: boolean };

/** A flat sheet of glass, mirror or plaster that cracks outward from wherever it is hit. */
export class Pane {
  body: RigidBody;
  broken = false;
  private shards: Shard[] = [];
  private mesh: Mesh;
  private matrix: Matrix4;
  private options: PaneOptions;
  private physics: Physics;
  private pool: ShardPool;
  private scene: Object3D;
  private whole = -1;
  /** Collision shape of the unbroken pane. */
  private face: Collider;
  onBreak: (pane: Pane, point: Vector3, energy: number, first: boolean, pieces: number) => void = () => {};

  constructor(options: PaneOptions, physics: Physics, pool: ShardPool, scene: Object3D) {
    this.options = options;
    this.physics = physics;
    this.pool = pool;
    this.scene = scene;
    const { width, height, thickness, position, rotation, tile, origin = new Vector2(width / 2, height / 2), sheet } = options;
    this.matrix = new Matrix4().compose(position, rotation, new Vector3(1, 1, 1));
    const geometry = sheet ? new PlaneGeometry(width, height).translate(0, 0, thickness / 2) : new BoxGeometry(width, height, thickness);
    if (tile) {
      const p = geometry.attributes.position, uv = geometry.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + origin.x) / tile, (p.getY(i) + origin.y) / tile);
    }
    this.mesh = new Mesh(geometry, options.material);
    this.mesh.applyMatrix4(this.matrix);
    this.mesh.castShadow = this.mesh.receiveShadow = !options.material.transparent;
    if (sheet) { this.whole = sheet.addInstance(sheet.addGeometry(geometry)); sheet.setMatrixAt(this.whole, this.matrix); } else scene.add(this.mesh);
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z).setRotation(rotation));
    this.face = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, height / 2, thickness / 2)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(60), this.body);
    physics.targets.set(this.face.handle, { kind: options.kind, body: this.body, hit: (p, d, e) => this.crack(p, d, e) });
  }

  get kind() { return this.options.kind; }
  get middle() { return this.options.position; }

  /** Share of the sheet still in place. */
  get left() {
    if (!this.broken) return 1;
    const area = (list: Shard[]) => list.reduce((s, x) => s + Math.abs(polygonArea(x.points)), 0);
    return area(this.shards.filter((s) => !s.loose)) / area(this.shards);
  }

  /** Whether some of the pane is still there at a point on it. */
  covers(point: Vector3) {
    if (!this.broken) return true;
    const p = point.clone().applyMatrix4(this.matrix.clone().invert());
    return this.shards.some((s) => !s.loose && s.points.every((a, i) => { const b = s.points[(i + 1) % s.points.length]; return ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) * Math.sign(polygonArea(s.points)) >= 0; }));
  }

  /** How far a point in the pane's own plane is from its edge; 0 when it is on the pane. */
  gap(point: Vector3) {
    const p = point.clone().applyMatrix4(this.matrix.clone().invert()), { width, height } = this.options;
    return Math.abs(p.z) > 0.3 ? Infinity : Math.hypot(Math.max(0, Math.abs(p.x) - width / 2), Math.max(0, Math.abs(p.y) - height / 2));
  }

  /** Cracks from a blow on a neighbouring pane. */
  spread(point: Vector3, direction: Vector3, energy: number) {
    if (this.broken) this.release(point, direction, energy, false); else this.crack(point, direction, energy);
  }

  private crack(point: Vector3, direction: Vector3, energy: number): boolean {
    const { sheet } = this.options;
    energy *= this.physics.frail;
    if (energy < this.options.tough) return false;
    if (this.broken) return !!sheet && this.release(point, direction, energy, false);
    this.broken = true;
    if (sheet) sheet.setVisibleAt(this.whole, false);
    else {
      this.scene.remove(this.mesh);
      this.physics.targets.delete(this.face.handle);
      this.physics.world.removeCollider(this.face, false);
    }
    const hit = point.clone().applyMatrix4(this.matrix.clone().invert());
    this.shards = this.pattern(new Vector2(hit.x, hit.y), energy);
    const { thickness, kind } = this.options;
    for (const s of this.shards) {
      s.slot = this.pool.take(this.geometry(s));
      this.pool.mesh.setMatrixAt(s.slot, this.matrix);
      this.pool.mesh.setVisibleAt(s.slot, true);
      if (sheet) continue;
      const shape = RAPIER.ColliderDesc.convexHull(this.prism(s, new Vector2(), thickness));
      if (!shape) continue;
      s.collider = this.physics.world.createCollider(shape.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(25), this.body);
      this.physics.targets.set(s.collider.handle, { kind, body: this.body, hit: (p, d, e) => e > this.options.tough / 4 && this.release(p, d, e, false) });
    }
    return this.release(point, direction, energy, true);
  }

  /** Drops the shards near the blow, then any that no longer reach the frame. */
  private release(point: Vector3, direction: Vector3, energy: number, first: boolean): boolean {
    const local = point.clone().applyMatrix4(this.matrix.clone().invert());
    const at = new Vector2(local.x, local.y);
    const { reach, fling, density } = KINDS[this.options.kind];
    const radius = reach * Math.min(2.2, Math.max(0.35, Math.sqrt(energy / 90)));
    const held = () => this.shards.filter((s) => !s.loose);
    const falling = held().filter((s) => s.centre.distanceTo(at) < radius);
    falling.forEach((s) => (s.loose = true));
    const { sheet } = this.options, supported = new Set(held().filter((s) => s.edge || sheet));
    for (const s of supported) for (const o of held()) {
      const beside = s.ring === o.ring ? Math.abs(s.sector - o.sector) === 1 || Math.abs(s.sector - o.sector) === this.sectors - 1 : s.sector === o.sector && Math.abs(s.ring - o.ring) === 1;
      if (beside) supported.add(o);
    }
    for (const s of held()) if (!supported.has(s)) { s.loose = true; falling.push(s); }
    const q = this.options.rotation;
    for (const s of falling) {
      if (s.collider) { this.physics.targets.delete(s.collider.handle); this.physics.world.removeCollider(s.collider, false); }
      const { thickness, kind } = this.options;
      const shape = RAPIER.ColliderDesc.convexHull(this.prism(s, s.centre, thickness));
      if (!shape) { this.pool.mesh.setVisibleAt(s.slot, false); continue; }
      // Off a wall, pieces start just clear of it and drop.
      const p = new Vector3(s.centre.x, s.centre.y, sheet ? thickness * 1.2 : 0).applyMatrix4(this.matrix);
      const near = Math.max(0, 1 - s.centre.distanceTo(at) / radius);
      const speed = Math.min(fling, Math.sqrt(energy) * 0.45) * near * (0.6 + Math.random() * 0.8);
      const out = p.clone().sub(point).normalize();
      const v = (sheet ? new Vector3(0, 0, 0.7).applyQuaternion(q) : direction.clone()).multiplyScalar(speed).addScaledVector(out, speed * 0.35);
      const spin = () => (Math.random() - 0.5) * (1 + speed * 3);
      const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setSoftCcdPrediction(0.25)
        .setLinvel(v.x, v.y, v.z).setAngvel({ x: spin(), y: spin(), z: spin() }).setAngularDamping(0.4));
      const { friction, bounce } = KINDS[kind];
      const collider = this.physics.world.createCollider(shape.setDensity(density).setFriction(friction).setRestitution(bounce)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(10), body);
      this.physics.targets.set(collider.handle, { kind, body, hit: () => false });
      const shift = new Matrix4().makeTranslation(-s.centre.x, -s.centre.y, 0);
      this.physics.add({ body, debris: true, place: (m) => this.pool.mesh.setMatrixAt(s.slot, new Matrix4().multiplyMatrices(m, shift)) });
    }
    if (falling.length) this.onBreak(this, point, energy, first, falling.length);
    return falling.length > 0;
  }

  private sectors = 0;

  /** Straight cracks run out from the hit; shorter ones join them in rings, as in real glass. */
  private pattern(centre: Vector2, energy: number): Shard[] {
    const { width, height } = this.options;
    const w = width / 2, h = height / 2;
    // Glass splits in clean rays; plaster and boards crumble unevenly.
    const rough = this.options.sheet ? 2.6 : 1;
    const sectors = this.sectors = Math.round(9 + Math.min(6, energy / 40));
    const start = Math.random() * Math.PI * 2;
    const angles = Array.from({ length: sectors }, (_, i) => start + ((i + (Math.random() - 0.5) * 0.7) / sectors) * Math.PI * 2);
    const far = Math.hypot(w + Math.abs(centre.x), h + Math.abs(centre.y)) * 1.3;
    const radii = [0];
    for (let r = Math.min(rough > 1 ? 0.06 : 0.03, far / 8); r < far; r *= 1.55 + Math.random() * 0.35) radii.push(r);
    radii.push(far * 1.2);
    const corners = radii.map((r, ring) => angles.map((a) => {
      const wobble = ring === radii.length - 1 ? 1 : 1 + (Math.random() - 0.5) * 0.3 * Math.min(2, rough);
      const bend = a + (Math.random() - 0.5) * 0.06 * rough;
      return new Vector2(centre.x + Math.cos(bend) * r * wobble, centre.y + Math.sin(bend) * r * wobble);
    }));
    const shards: Shard[] = [];
    for (let ring = 0; ring < radii.length - 1; ring++) for (let sector = 0; sector < sectors; sector++) {
      const next = (sector + 1) % sectors;
      const quad = ring === 0 ? [centre.clone(), corners[1][sector], corners[1][next]]
        : [corners[ring][sector], corners[ring + 1][sector], corners[ring + 1][next], corners[ring][next]];
      const points = clipToSheet(quad, w, h);
      if (points.length < 3 || Math.abs(polygonArea(points)) < 2e-5) continue;
      const middle = points.reduce((c, p) => c.add(p), new Vector2()).divideScalar(points.length);
      const edge = points.some((p) => Math.abs(Math.abs(p.x) - w) < 1e-4 || Math.abs(Math.abs(p.y) - h) < 1e-4);
      shards.push({ ring, sector, points, centre: middle, slot: -1, edge, loose: false });
    }
    return shards;
  }

  private prism(s: Shard, origin: Vector2, thickness: number) {
    return new Float32Array(s.points.flatMap((p) => [p.x - origin.x, p.y - origin.y, thickness / 2, p.x - origin.x, p.y - origin.y, -thickness / 2]));
  }

  private geometry(s: Shard): BufferGeometry {
    const { thickness, width, height, tile, origin = new Vector2(width / 2, height / 2) } = this.options;
    // A hair's gap between shards makes the crack lines catch the light.
    const pts = s.points.map((p) => p.clone().lerp(s.centre, Math.min(0.2, 0.0007 / (p.distanceTo(s.centre) + 1e-6))));
    if (polygonArea(pts) < 0) pts.reverse();
    const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
    const push = (p: Vector2, z: number, n: [number, number, number]) => {
      position.push(p.x, p.y, z); normal.push(...n);
      uv.push((p.x + origin.x) / (tile ?? width), (p.y + origin.y) / (tile ?? height));
      return position.length / 3 - 1;
    };
    for (const side of [1, -1] as const) {
      const ids = pts.map((p) => push(p, (thickness / 2) * side, [0, 0, side]));
      for (let i = 2; i < ids.length; i++) index.push(ids[0], ...(side === 1 ? [ids[i - 1], ids[i]] : [ids[i], ids[i - 1]]));
    }
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], l = a.distanceTo(b) || 1, n: [number, number, number] = [(b.y - a.y) / l, -(b.x - a.x) / l, 0];
      const [a1, b1, a2, b2] = [push(a, thickness / 2, n), push(b, thickness / 2, n), push(a, -thickness / 2, n), push(b, -thickness / 2, n)];
      index.push(a1, a2, b2, a1, b2, b1);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    return g;
  }
}

const polygonArea = (p: Vector2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;

function clipToSheet(points: Vector2[], w: number, h: number): Vector2[] {
  const sides: ((p: Vector2) => number)[] = [(p) => w - p.x, (p) => w + p.x, (p) => h - p.y, (p) => h + p.y];
  for (const side of sides) {
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length], da = side(a), db = side(b);
      const cross = da >= 0 !== db >= 0 ? [a.clone().lerp(b, da / (da - db))] : [];
      return da >= 0 ? [a, ...cross] : cross;
    });
  }
  return points;
}
