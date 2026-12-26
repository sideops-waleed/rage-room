import type { RigidBody } from '@dimforge/rapier3d-simd-compat';
import {
  AddEquation, BoxGeometry, type BufferGeometry, CatmullRomCurve3, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, type Scene, ShaderMaterial, TubeGeometry, Vector3,
} from 'three';
import { glassLook } from './assets.ts';
import type { Marks } from './marks.ts';
import { type Physics, RAPIER } from './physics.ts';

/** `flat` bits are thin sheets that drift down instead of dropping. */
type Chip = { colour: number | number[]; count: number; speed: number; size: number; shape: [number, number, number]; long?: boolean; glass?: boolean; flat?: boolean };
type Puff = { colour: number; count: number; speed: number; size: number; life: number; gravity: number; drag: number; alpha: number; stretch: number; smoke?: boolean; stain?: boolean };

const CHIPS: Record<string, Chip> = {
  glass: { colour: 0xcfe6de, count: 34, speed: 3.6, size: 0.013, shape: [1, 0.16, 1.5], glass: true },
  ceramic: { colour: 0xe9e1d3, count: 24, speed: 2.8, size: 0.013, shape: [1, 0.35, 1.3] },
  wood: { colour: 0xc79a63, count: 22, speed: 3, size: 0.012, shape: [0.3, 3.4, 0.22], long: true },
  plastic: { colour: 0x2c2d30, count: 18, speed: 3, size: 0.011, shape: [1, 0.25, 1.4] },
  plaster: { colour: 0xd8cfc0, count: 26, speed: 2.1, size: 0.016, shape: [1, 0.7, 1.2] },
  stone: { colour: 0xd5cfc2, count: 24, speed: 2.4, size: 0.015, shape: [1, 0.8, 1.2] },
  fabric: { colour: 0xf2ede0, count: 26, speed: 2.6, size: 0.036, shape: [0.3, 0.02, 1.1], flat: true },
  paper: { colour: 0xece6d6, count: 9, speed: 2.6, size: 0.17, shape: [0.72, 0.002, 1], flat: true },
  leaf: { colour: 0x3f6b2c, count: 12, speed: 2, size: 0.045, shape: [0.35, 0.02, 1], flat: true },
  sleeve: { colour: [0xe8262f, 0x2f8bd8, 0xf2b01e, 0x26262a, 0xe9e4d6, 0x6b2a86, 0x2f8f4a], count: 9, speed: 3.4, size: 0.3, shape: [1, 0.004, 1], flat: true },
  note: { colour: 0x7fa37a, count: 26, speed: 3, size: 0.15, shape: [0.44, 0.002, 1], flat: true },
  coin: { colour: [0xd9b24a, 0xc9ccd0], count: 30, speed: 3.2, size: 0.016, shape: [1, 0.12, 1] },
  gum: { colour: [0xe8262f, 0x2f8bd8, 0xf2b01e, 0xf4f1ea, 0x2f8f4a, 0xff7ac0], count: 60, speed: 2.6, size: 0.017, shape: [1, 1, 1] },
  soil: { colour: 0x2c1d12, count: 30, speed: 1.8, size: 0.012, shape: [1, 0.8, 1] },
};
const PUFFS: Record<string, Puff> = {
  dust: { colour: 0xa39685, count: 9, speed: 0.95, size: 0.2, life: 2.1, gravity: 0.12, drag: 2.6, alpha: 0.34, stretch: 0, smoke: true },
  smoke: { colour: 0x4a4744, count: 4, speed: 0.4, size: 0.12, life: 2.6, gravity: -0.5, drag: 1.4, alpha: 0.4, stretch: 0, smoke: true },
  powder: { colour: 0xcbbd9f, count: 26, speed: 2.6, size: 0.005, life: 0.8, gravity: 6, drag: 2.2, alpha: 0.8, stretch: 0.004 },
  metal: { colour: 0xffa040, count: 22, speed: 6, size: 0.0035, life: 0.45, gravity: 9.8, drag: 0.6, alpha: 0, stretch: 0.02 },
  spark: { colour: 0x9accff, count: 46, speed: 6.5, size: 0.004, life: 0.6, gravity: 9.8, drag: 0.7, alpha: 0, stretch: 0.02 },
  foam: { colour: 0xffffff, count: 14, speed: 1.4, size: 0.17, life: 3.6, gravity: 0.22, drag: 1.9, alpha: 0.6, stretch: 0, smoke: true },
  water: { colour: 0x9fc0d2, count: 90, speed: 3.6, size: 0.007, life: 1.4, gravity: 9.8, drag: 0.2, alpha: 0.55, stretch: 0.016, stain: true },
  drink: { colour: 0x64091c, count: 80, speed: 3.4, size: 0.007, life: 1.4, gravity: 9.8, drag: 0.25, alpha: 0.95, stretch: 0.014, stain: true },
};

// Everything else that comes in bottles moves like wine.
for (const [kind, colour] of Object.entries({ soda: 0x6b3416, milk: 0xe3b9a6, serum: 0x49d66a, slush: 0x2a7fe0, coffee: 0x2b160a, paint: 0x1f7a8c, fizz: 0xd9b45a })) PUFFS[kind] = { ...PUFFS.drink, colour };

const pos = new Vector3(), mat = new Matrix4(), axis = new Vector3(), turn = new Quaternion();

/** Small bits of real geometry that bounce, tumble and stay where they land. */
class Chips {
  mesh: InstancedMesh;
  private max: number;
  private next = 0;
  private bits: { p: Vector3; v: Vector3; q: Quaternion; spin: Vector3; size: Vector3; rest: number; long: boolean; flat: boolean; state: 'gone' | 'fly' | 'lie' }[];
  private time = 0;
  private check = 0;
  private physics: Physics;

  constructor(max: number, material: MeshStandardMaterial, scene: Scene, physics: Physics, shape: BufferGeometry = new CylinderGeometry(0.42, 0.62, 1, 3)) {
    this.max = max;
    this.physics = physics;
    const shard = shape.toNonIndexed();
    shard.computeVertexNormals();
    this.mesh = new InstancedMesh(shard, material, max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    mat.makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, mat); this.mesh.setColorAt(i, new Color(1, 1, 1)); }
    this.bits = Array.from({ length: max }, () => ({ p: new Vector3(), v: new Vector3(), q: new Quaternion(), spin: new Vector3(), size: new Vector3(), rest: 0, long: false, flat: false, state: 'gone' as const }));
    scene.add(this.mesh);
  }

  clear() {
    mat.makeScale(0, 0, 0);
    this.bits.forEach((b, i) => { b.state = 'gone'; this.mesh.setMatrixAt(i, mat); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  add(chip: Chip, at: Vector3, v: Vector3) {
    const i = this.next = (this.next + 1) % this.max, b = this.bits[i], s = chip.size * (chip.flat ? 0.8 + Math.random() * 0.4 : 0.35 + Math.random() ** 2 * 1.5);
    b.flat = !!chip.flat;
    b.p.copy(at).addScaledVector(v, 0.008);
    b.v.copy(v);
    b.q.random();
    b.spin.randomDirection().multiplyScalar(6 + Math.random() * 26);
    b.size.set(chip.shape[0] * s, chip.shape[1] * s * (chip.long ? 0.6 + Math.random() : 1), chip.shape[2] * s);
    b.long = !!chip.long;
    b.state = 'fly';
    b.rest = this.below(pos.copy(b.p).addScaledVector(v, 0.3).setY(b.p.y + 0.05));
    this.mesh.setColorAt(i, new Color(typeof chip.colour === 'number' ? chip.colour : chip.colour[Math.floor(Math.random() * chip.colour.length)]).multiplyScalar(0.75 + Math.random() * 0.4));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** Height of whatever would catch a bit dropped from here. Anything light or moving is ignored. */
  private below(from: Vector3): number {
    const hit = this.physics.world.castRay(new RAPIER.Ray(from, { x: 0, y: -1, z: 0 }), 4, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, undefined,
      (c) => { const b = c.parent(); return !b?.isDynamic() || (b.mass() > 2 && b.isSleeping()); });
    return hit ? from.y - hit.timeOfImpact : 0;
  }

  update(dt: number) {
    const { room } = this.physics;
    let moved = false;
    this.time += dt;
    for (let i = 0; i < this.max; i++) {
      const b = this.bits[i];
      if (b.state !== 'fly') continue;
      moved = true;
      b.v.y += this.physics.world.gravity.y * dt;
      if (b.flat) {
        // Air holds sheets back and slides them from side to side.
        const slow = Math.exp(-dt * (b.v.y < 0 ? 9 : 3)), t = this.time * 3.4 + i;
        b.v.set(b.v.x * slow + Math.sin(t) * 5 * dt, b.v.y * slow, b.v.z * slow + Math.cos(t * 0.83) * 5 * dt);
        b.spin.multiplyScalar(Math.exp(-dt * 0.9));
      }
      b.p.addScaledVector(b.v, dt);
      const w = b.spin.length();
      if (w > 0.01) b.q.premultiply(turn.setFromAxisAngle(axis.copy(b.spin).divideScalar(w), w * dt));
      if (room) for (const a of ['x', 'z'] as const) if (b.p[a] < room.min[a] || b.p[a] > room.max[a]) { b.p[a] = Math.max(room.min[a], Math.min(room.max[a], b.p[a])); b.v[a] *= -0.35; }
      const floor = b.rest + (b.long ? b.size.x : b.size.y) * 0.5;
      if (b.p.y <= floor) {
        b.p.y = floor;
        if (b.flat || (Math.abs(b.v.y) < 0.5 && Math.hypot(b.v.x, b.v.z) < 0.35)) {
          b.state = 'lie';
          b.q.setFromAxisAngle(axis.set(0, 1, 0), Math.random() * 6.3);
          if (b.long) b.q.multiply(turn.setFromAxisAngle(axis.set(1, 0, 0), Math.PI / 2));
        } else { b.v.set(b.v.x * 0.55, Math.abs(b.v.y) * 0.32, b.v.z * 0.55); b.spin.multiplyScalar(0.55); }
      }
      this.mesh.setMatrixAt(i, mat.compose(b.p, b.q, b.size));
    }
    // Bits lying on furniture fall when it goes.
    for (let n = 0; n < 14; n++) {
      const b = this.bits[this.check = (this.check + 1) % this.max];
      if (b.state !== 'lie' || b.rest < 0.02) continue;
      const now = this.below(pos.copy(b.p).setY(b.p.y + 0.03));
      if (now < b.rest - 0.03) { b.rest = now; b.v.set(0, 0, 0); b.state = 'fly'; }
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Dust, smoke, sparks and droplets, all drawn in one go as camera-facing sprites. */
class Puffs {
  onLand: (at: Vector3, colour: number) => void = () => {};
  private max: number;
  private bits: { p: Vector3; v: Vector3; life: number; look: Puff; size: number }[] = [];
  private next = 0;
  clear() { for (const b of this.bits) if (b) b.life = Math.min(b.life, 1e-6); }
  private attributes: Record<'centre' | 'motion' | 'tint' | 'form', InstancedBufferAttribute>;
  private physics: Physics;

  constructor(max: number, scene: Scene, physics: Physics) {
    this.max = max;
    this.physics = physics;
    const quad = new PlaneGeometry(2, 2), geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    const attribute = (name: string, size: number) => {
      const a = new InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
      geometry.setAttribute(name, a);
      return a;
    };
    this.attributes = { centre: attribute('centre', 3), motion: attribute('motion', 3), tint: attribute('tint', 4), form: attribute('form', 3) };
    const mesh = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 centre, motion, form; attribute vec4 tint; varying vec4 vTint; varying vec2 vAt; varying vec2 vForm; varying float vHeight, vNear;
        void main() {
          vec4 c = viewMatrix * vec4(centre, 1.0);
          vec2 v = (viewMatrix * vec4(motion, 0.0)).xy; float pace = length(v);
          vec2 along = pace > 0.01 ? v / pace : vec2(0.0, 1.0);
          float a = form.z; if (form.y > 0.5) along = vec2(cos(a), sin(a));
          vec2 offset = along * position.y * (form.x + (form.y > 0.5 ? 0.0 : pace * tint.a)) + vec2(along.y, -along.x) * position.x * form.x;
          vNear = smoothstep(0.15, 0.7, -c.z);
          c.xy += offset; vAt = position.xy; vTint = tint; vForm = form.yz;
          vHeight = (inverse(viewMatrix) * c).y;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `varying vec4 vTint; varying vec2 vAt; varying vec2 vForm; varying float vHeight, vNear;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float d = length(vAt); if (d > 1.0) discard;
          if (vForm.x > 0.5) {
            vec2 p = vAt * 1.7 + vForm.y * 7.0;
            float cloud = noise(p) * 0.55 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.15;
            float a = vTint.a * (1.0 - smoothstep(0.15, 1.0, d + (0.5 - cloud) * 0.9)) * (1.0 - smoothstep(0.55, 1.0, d)) * smoothstep(0.0, 0.14, vHeight) * vNear;
            gl_FragColor = vec4(vTint.rgb * (0.4 + cloud * 1.2) * a, a);
          } else { float solid = step(2.0, vForm.y); float edge = 1.0 - d * d; gl_FragColor = vec4(vTint.rgb * edge, solid * smoothstep(0.0, 0.3, edge)); }
        }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
  }

  add(look: Puff, at: Vector3, v: Vector3) {
    const i = this.next = (this.next + 1) % this.max;
    this.bits[i] = { p: at.clone(), v: v.clone(), life: 1, look, size: look.size * (0.45 + Math.random()) };
    this.attributes.form.setXYZ(i, this.bits[i].size, look.smoke ? 1 : 0, look.smoke ? Math.random() * 6.3 : look.alpha ? 3 : 0);
  }

  update(dt: number) {
    const { centre, motion, tint, form } = this.attributes, { room } = this.physics, colour = new Color();
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      const { look } = b;
      b.life -= dt / look.life;
      b.v.y -= look.gravity * dt;
      b.v.multiplyScalar(Math.exp(-look.drag * dt));
      b.p.addScaledVector(b.v, dt);
      if (room && !look.smoke) {
        const out = b.p.y < 0 || b.p.x < room.min.x || b.p.x > room.max.x || b.p.z < room.min.z || b.p.z > room.max.z;
        if (out && look.stain) { this.onLand(b.p.clamp(room.min, room.max), look.colour); b.life = 0; }
        else if (b.p.y < 0) { b.p.y = 0; b.v.set(b.v.x * 0.6, -b.v.y * 0.35, b.v.z * 0.6); }
      }
      if (look.smoke) b.size += dt * 0.32 * (0.3 + b.life);
      const life = Math.max(0, b.life);
      colour.setHex(look.colour);
      if (look.smoke) { const a = look.alpha * Math.min(1, life * 1.4) * Math.min(1, (1 - life) * 9); tint.setXYZW(i, colour.r * 0.75, colour.g * 0.75, colour.b * 0.75, a); }
      else { const glow = look.alpha ? 0.8 : 22 * life * life; tint.setXYZW(i, colour.r * glow, colour.g * glow, colour.b * glow, look.stretch); }
      centre.setXYZ(i, b.p.x, b.p.y, b.p.z);
      motion.setXYZ(i, b.v.x, b.v.y, b.v.z);
      form.setX(i, life > 0 ? b.size : 0);
    });
    for (const a of [centre, motion, tint, form]) a.needsUpdate = true;
  }
}

/** Everything a blow throws into the air, plus its flash and the jolt it gives the camera. */
export class Effects {
  shake = 0;
  /** How much of the shaking reaches the camera. */
  steady = 1;
  shaking = true;
  /** Off for players who cannot stand flicker. */
  flashing = true;
  onArc: (at: Vector3) => void = () => {};
  private solid: Chips;
  private glass: Chips;
  private sheets: Chips;
  private puffs: Puffs;
  private marks: Marks;
  private physics: Physics;
  private flash = new PointLight(0x9fd0ff, 0, 5, 2);
  private arcs: { body: RigidBody; left: number }[] = [];
  private scene: Scene;
  private bolts: { mesh: Mesh; left: number }[] = [];
  private hot = new MeshBasicMaterial({ color: new Color(5, 9, 18) });
  private tilt = new Vector3();
  private tiltSpeed = new Vector3();

  constructor(scene: Scene, physics: Physics, marks: Marks, amount: number) {
    this.scene = scene;
    this.physics = physics;
    this.marks = marks;
    this.solid = new Chips(Math.round(1100 * amount), new MeshStandardMaterial({ roughness: 0.85 }), scene, physics);
    this.glass = new Chips(Math.round(700 * amount), new MeshStandardMaterial({ ...glassLook, color: 0x9fb8b0, opacity: 0.35, envMapIntensity: 2.4 }), scene, physics);
    this.sheets = new Chips(Math.round(420 * amount), new MeshStandardMaterial({ roughness: 1 }), scene, physics, new BoxGeometry(1, 1, 1));
    this.puffs = new Puffs(Math.round(700 * amount), scene, physics);
    this.puffs.onLand = (at, colour) => { if (Math.random() < 0.3) marks.add('drops', at, 0.05 + Math.random() * 0.12, colour); };
    scene.add(this.flash);
  }

  private pile(chip: Chip) { return chip.glass ? this.glass : chip.flat ? this.sheets : this.solid; }

  /** Forgets everything, for a new room. */
  clear() {
    for (const part of [this.solid, this.glass, this.sheets, this.puffs]) part.clear();
    this.arcs = [];
    this.fade(Infinity);
    this.flash.intensity = 0;
  }

  /** Lightning between two places, gone in a blink. */
  bolt(from: Vector3, to: Vector3, thick = 1) {
    const long = from.distanceTo(to), steps = Math.max(4, Math.round(long * 8));
    const path = Array.from({ length: steps + 1 }, (_, i) => { const p = from.clone().lerp(to, i / steps); return i % steps ? p.add(new Vector3().randomDirection().multiplyScalar(0.05 + long * 0.045)) : p; });
    const mesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(path, false, 'catmullrom', 0), steps * 2, 0.0045 * thick, 4), this.hot);
    this.scene.add(mesh);
    this.bolts.push({ mesh, left: 0.07 + Math.random() * 0.09 });
    if (this.flashing) { this.flash.position.copy(to); this.flash.intensity = 9 * thick; }
  }
  private fade(dt: number) {
    this.bolts = this.bolts.filter((b) => { if ((b.left -= dt) > 0) return true; this.scene.remove(b.mesh); b.mesh.geometry.dispose(); return false; });
  }

  /** A steady stream: `amount` bits, all going one way. */
  jet(kind: string, at: Vector3, velocity: Vector3, amount: number) {
    for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
      const v = new Vector3().randomDirection().multiplyScalar(velocity.length() * 0.22).add(velocity);
      if (CHIPS[kind]) this.pile(CHIPS[kind]).add(CHIPS[kind], at, v); else this.puffs.add(PUFFS[kind], at, v);
    }
  }

  /** Where a wire is sparking right now, if any is. */
  live(): Vector3 | undefined {
    const arc = this.arcs.find((a) => a.body.isValid()), c = arc?.body.worldCom();
    return c && new Vector3(c.x, c.y, c.z);
  }

  /** Throws out bits of a material. `direction` is where most of them go. */
  burst(kind: string, at: Vector3, direction: Vector3, strength = 1) {
    const chip = CHIPS[kind], puff = PUFFS[kind];
    const way = (speed: number) => new Vector3().randomDirection().multiplyScalar(0.75).addScaledVector(direction, 0.8).multiplyScalar(speed * (0.25 + Math.random()) * Math.sqrt(strength));
    if (chip) for (let n = Math.round(chip.count * Math.min(2, strength)); n > 0; n--) this.pile(chip).add(chip, at, way(chip.speed));
    if (puff) for (let n = Math.round(puff.count * Math.min(2, strength)); n > 0; n--) this.puffs.add(puff, at, way(puff.speed));
    if (kind === 'ceramic' || kind === 'plaster' || kind === 'wood') this.burst('powder', at, direction, strength * 0.6);
    if (kind === 'spark') { this.burst('smoke', at, direction, strength); if (this.flashing) { this.flash.position.copy(at); this.flash.intensity = 14 * strength; } }
  }

  /** A full bottle bursting: thrown drops, a puddle underneath and a splash on a nearby wall. */
  spill(at: Vector3, direction: Vector3, what: string, much = false) {
    this.burst(what, at, direction, much ? 2 : 1.2);
    const { world } = this.physics, colour = what === 'water' ? 0x3c4448 : PUFFS[what].colour, big = much ? 1.9 : 1;
    for (const [way, reach, size] of [[new Vector3(0, -1, 0), 2.5, 0.75], [direction, 1.8, 0.9]] as const) {
      const hit = world.castRay(new RAPIER.Ray(at, way), reach, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
      if (hit) this.marks.add('splash', at.clone().addScaledVector(way, hit.timeOfImpact), size * big * (0.8 + Math.random() * 0.4), what === 'water' && way.y === 0 ? 0xaab2b4 : colour);
    }
  }

  /** Keeps a broken appliance spitting sparks for a few seconds. */
  arc(body: RigidBody, seconds: number) { this.arcs.push({ body, left: seconds }); }

  /** Jolts the view the way the blow went. */
  jolt(across: number, up: number, power: number) {
    this.tiltSpeed.x += up * power * 1.1;
    this.tiltSpeed.y -= across * power * 1.1;
    this.tiltSpeed.z -= across * power * 1.6;
  }

  update(dt: number, camera: PerspectiveCamera) {
    this.solid.update(dt);
    this.glass.update(dt);
    this.sheets.update(dt);
    this.puffs.update(dt);
    this.fade(dt);
    this.flash.intensity = this.flash.intensity < 0.05 ? 0 : this.flash.intensity * Math.exp(-dt * 14) * (0.8 + Math.random() * 0.4);
    this.arcs = this.arcs.filter((a) => {
      a.left -= dt;
      if (a.left <= 0 || !a.body.isValid()) return false;
      if (Math.random() < dt * 5) { const c = a.body.worldCom(), at = new Vector3(c.x, c.y, c.z); this.burst('spark', at, new Vector3(0, 1, 0), 0.25 + Math.random() * 0.35); this.onArc(at); }
      return true;
    });
    this.shake = Math.max(0, this.shake - dt * 2.6);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.tiltSpeed.addScaledVector(this.tilt, -420 * h).multiplyScalar(Math.exp(-19 * h));
      this.tilt.addScaledVector(this.tiltSpeed, h);
    }
    if (!this.shaking) return;
    const s = this.shake * this.shake * this.steady, t = performance.now() / 1000, tilt = this.tilt.clone().multiplyScalar(this.steady);
    camera.rotation.x += tilt.x + Math.sin(t * 71) * s * 0.018;
    camera.rotation.y += tilt.y + Math.sin(t * 83 + 1) * s * 0.018;
    camera.rotation.z += tilt.z + Math.sin(t * 61 + 2) * s * 0.02;
  }
}
