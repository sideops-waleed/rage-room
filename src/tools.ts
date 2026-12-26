import type { Collider, RigidBody } from '@dimforge/rapier3d-simd-compat';
import { BufferAttribute, BufferGeometry, DoubleSide, type Group, Matrix4, Mesh, MeshBasicMaterial, type Object3D, type PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import { type Cut, type Physics, RAPIER, type Target } from './physics.ts';
import type { Player } from './player.ts';

export type Tool = {
  /** Origin where the right hand holds it, +Y towards the head, +X the side that strikes. Absent for bare fists. */
  name: string; model?: Group;
  /** Weight behind the blow (kg), top speed of the head (m/s) and seconds per swing. */
  mass: number; speed: number; time: number;
  /** Grip to the middle of the striking part, half its length, and its thickness (m). */
  length: number; half: number; size: number;
  /** How far below the right hand the left one holds. Absent for one-handed tools. */
  left?: number;
  /** Fires instead of swinging. */
  shot?: boolean;
  /** Let go of low down at the end of an underarm swing. */
  roll?: boolean;
  /** Sends what it hits flying this many times faster. */
  launch?: number;
  /** Edged tools part an object along the plane of the swing. */
  blade?: boolean;
  /** Extra effect on some materials. */
  bonus?: Record<string, number>;
  /** Colour of the smear it leaves in the air. */
  smear: number;
};

export type Limbs = { glove: Mesh; fist: Mesh; sleeve: Mesh; boot: Mesh };
export type Strike = { point: Vector3; direction: Vector3; energy: number; tool: Tool; target?: Target; broke: boolean; stopped: boolean; critical: boolean };
type Pose = { at: Vector3; turn: Quaternion };

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const WRIST = new Vector3(0.036, -0.005, 0.105); // in glove space
const MAX_SPEED = 9, MAX_SPIN = 14;
const SHOULDER = new Vector3(0.03, -0.21, 0), ARM = 0.5;
const WINDUP = 0.45, QUICKEST = 0.13; // seconds to full power, and the least a tap gets
const CONTACT = 0.6; // share of the swing at which the head passes the crosshair
const SMEAR = 26, SMEAR_TIME = 0.085;
const FLICK = 0.05; // radians turned within about a tenth of a second that count as a flick
const NEXT_BALL = 0.75; // seconds before another ball is in hand
const REACH_TIME = 0.34; // seconds the free hand is out to open or switch something
const KICK = 0.42, KICK_LANDS = 0.13;
const SWEET = 0.24, CRITICAL = 2.4, REST = 6; // seconds after full power in which letting go is critical, what it multiplies the blow by, and seconds until the next one
const TOSS = 0.36, FOLLOW = 0.3; // seconds from winding up a throw to letting go, and until the hands come back

/** Knocks a body away. An off-centre blow on something thin would otherwise spin it fast enough to dig through the floor. */
function knock(body: RigidBody, direction: Vector3, impulse: number, point: Vector3, launch = 1) {
  body.applyImpulseAtPoint(direction.clone().multiplyScalar(Math.min(impulse, body.mass() * MAX_SPEED) * launch), point, true);
  const w = body.angvel(), spin = Math.hypot(w.x, w.y, w.z), slow = MAX_SPIN / spin;
  if (spin > MAX_SPIN) body.setAngvel({ x: w.x * slow, y: w.y * slow, z: w.z * slow }, true);
}

/** Rotation that points +Y along `up` and turns +X as close to `edge` as it will go. */
export function frame(up: Vector3, edge: Vector3): Quaternion {
  const y = up.clone().normalize(), x = edge.clone().addScaledVector(y, -edge.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
}

/** Hold to wind up, flick to aim the swing, release to strike. The tool on screen is the very one that hits. */
export class Hands {
  tool: Tool;
  held?: RigidBody;
  onStrike: (strike: Strike) => void = () => {};
  onSwing: (tool: Tool, charge: number) => void = () => {};
  onShoot: (from: Vector3, along: Vector3, speed: number, tool: Tool) => void = () => {};
  /** Every blow, kick, throw and shot. */
  onSpend: () => void = () => {};
  /** Tied hands cannot start anything new. */
  tied = false;
  /** Asked just before a throw or a critical blow. Answering yes shows it from outside, so a throw gets its full wind-up. */
  onShow: (what: 'throw' | 'critical', at: Vector3) => boolean = () => false;
  /** A press while the player is seen from outside. */
  onSkip: () => void = () => {};
  critical = false;
  private tired = 0;
  private tossing = -1;
  private after = 0;
  private thrown?: RigidBody;
  private lent = false;
  private grips = [new Vector3(), new Vector3()];
  private hidden = false;
  private wait = 0;
  private back = 0;
  phase: 'idle' | 'wind' | 'strike' | 'recoil' | 'recover' = 'idle';
  private physics: Physics;
  private player: Player;
  private camera: PerspectiveCamera;
  private arms: { hand: Mesh; bare: Mesh; sleeve: Mesh; side: number }[];
  private leg: { boot: Mesh; sleeve: Mesh };
  private smear: Mesh<BufferGeometry, MeshBasicMaterial>;
  private clock = 0;
  private shown = 0; // clock used for drawing; eases between physics steps
  private released = false;
  private charge = 0;
  private flick = new Vector2(1, 0);
  private side = 1;
  private power = 0;
  private aimed = new Vector3();
  private aimedAt?: Collider;
  private struck = new Set<number>();
  private begin: Pose = { at: new Vector3(), turn: new Quaternion() };
  private pose: Pose = { at: new Vector3(0.3, -0.8, -0.4), turn: new Quaternion() };
  private last?: Pose;
  private stop = 0; // when in the swing it hit something it could not get through
  private drive = 0; // how far the body leans into the swing, -1 wound up to 1 followed through
  private sway = new Vector2();
  private smearAge = 1;
  private reaching = 0;
  private kicking = KICK;
  private crowd = 0;
  private time = 0;

  constructor(tool: Tool, limbs: Limbs, physics: Physics, player: Player, camera: PerspectiveCamera) {
    this.physics = physics;
    this.player = player;
    this.camera = camera;
    this.tool = tool;
    const add = (mesh: Mesh) => { const m = mesh.clone(); m.receiveShadow = true; m.frustumCulled = false; camera.add(m); return m; };
    this.arms = [1, -1].map((side) => ({ side, hand: add(limbs.glove), bare: add(limbs.fist), sleeve: add(limbs.sleeve) }));
    this.leg = { boot: add(limbs.boot), sleeve: add(limbs.sleeve) };
    const ribbon = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < SMEAR; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    ribbon.setAttribute('position', new BufferAttribute(new Float32Array((SMEAR + 1) * 6), 3));
    ribbon.setAttribute('color', new BufferAttribute(new Float32Array((SMEAR + 1) * 8), 4));
    ribbon.setIndex(index);
    this.smear = new Mesh(ribbon, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
    this.smear.frustumCulled = false;
    camera.add(this.smear);
    this.equip(tool);
  }

  /** Empties the hands before the room changes. */
  reset() {
    this.held = this.physics.carried = undefined;
    this.tied = false;
    this.aimedAt = undefined;
    this.struck.clear();
    this.phase = 'idle';
    this.kicking = KICK;
    this.critical = false;
    this.tossing = -1;
    this.after = this.tired = 0;
  }

  equip(tool: Tool) {
    if (this.tool.model) this.camera.remove(this.tool.model);
    this.tool = tool;
    if (tool.model) this.camera.add(tool.model);
    this.phase = 'idle';
    this.pose.at.set(0.35, -0.95, -0.35); // comes up from below
  }

  /** Hides or shows arms and tool. */
  show(on: boolean) {
    this.hidden = !on;
    for (const { hand, bare, sleeve } of this.arms) hand.visible = bare.visible = sleeve.visible = on;
    this.leg.boot.visible = this.leg.sleeve.visible = this.smear.visible = false;
    if (this.tool.model) this.tool.model.visible = on;
  }

  /** Hangs the tool and gloves on something other than the screen, where the player is seen from outside. */
  lend(to: Object3D, lent: boolean) {
    this.lent = lent;
    to.add(this.smear, ...this.arms.flatMap((a) => [a.hand, a.bare]));
    if (this.tool.model) to.add(this.tool.model);
    for (const { sleeve } of this.arms) sleeve.visible = !lent && !this.hidden;
  }
  /** Where the sleeves end, right first, seen from the player's eyes. */
  wrists() { return this.arms.map(({ hand, bare }) => WRIST.clone().applyMatrix4((hand.visible ? hand : bare).matrix)); }
  /** 0 to 1 while winding up, then 2 as long as letting go would be critical. */
  get sweet() {
    if (this.phase !== 'wind' || this.tired > 0 || this.tool.shot || this.tool.roll) return 0;
    return this.clock < WINDUP ? this.clock / WINDUP : this.clock < WINDUP + SWEET ? 2 : 0;
  }

  private shoot() {
    if (this.wait > 0) return;
    // The muzzle sits low and to the right, so it aims at a point the eye is looking at.
    const from = this.camera.localToWorld(new Vector3(0.18, -0.3, -0.75)), along = this.camera.localToWorld(new Vector3(0, 0.12, -5)).sub(from).normalize();
    this.wait = 0.55;
    this.back = 1;
    this.onSpend();
    this.onShoot(from, along, 19, this.tool);
  }

  /** Lets the ball go along the floor, or up in an arc when the player looks up. */
  private bowl() {
    const from = this.camera.localToWorld(this.pose.at.clone()), along = this.camera.getWorldDirection(new Vector3());
    from.y = Math.max(this.player.feet + 0.13, from.y);
    along.setY(Math.max(-0.02, along.y)).normalize();
    this.wait = NEXT_BALL;
    this.onShoot(from, along, 4 + 8 * this.charge, this.tool);
  }

  press() {
    if (this.lent) { this.onSkip(); return; }
    if (this.tied || (this.tool.roll && this.wait > 0 && !this.held)) return;
    if (this.held) { this.throw(); return; }
    if (this.tool.shot) { this.shoot(); return; }
    if (this.phase === 'strike') return;
    this.phase = 'wind';
    this.clock = 0;
    this.released = false;
    this.side = -this.side;
    this.flick.set(0, 0);
  }

  /** Mouse or thumb movement while winding up decides the direction of the swing. */
  aim(dx: number, dy: number) {
    this.sway.x = clamp(this.sway.x - dx * 0.35, -0.09, 0.09);
    this.sway.y = clamp(this.sway.y + dy * 0.35, -0.07, 0.07);
    if (this.phase === 'wind' && !this.released) this.flick.add(new Vector2(dx, -dy));
  }

  release() { if (this.phase === 'wind') this.released = true; }

  private strike() {
    const { camera } = this;
    // The flick turns the view too, so strike what was under the crosshair before it, unless the player has turned right away.
    if (this.aimed.clone().sub(camera.position).angleTo(camera.getWorldDirection(new Vector3())) > 0.65) this.measure();
    this.charge = clamp(this.clock / WINDUP, 0.4, 1);
    const aim = this.aimedAt?.isValid() ? this.physics.targets.get(this.aimedAt.handle) : undefined;
    this.critical = this.sweet === 2 && !!aim && aim.kind !== 'plaster';
    if (this.critical) { this.tired = REST; this.onShow('critical', this.aimed); }
    this.flick.copy(this.way());
    this.phase = 'strike';
    this.clock = this.shown = 0;
    this.last = undefined;
    this.power = 1;
    this.struck.clear();
    this.begin.at.copy(this.pose.at);
    this.begin.turn.copy(this.pose.turn);
    this.onSpend();
    this.onSwing(this.tool, this.charge);
  }

  /** Direction of the swing on screen: the flick, or alternating sides when there was none. */
  private way() { return this.flick.length() > FLICK ? this.flick.clone().normalize() : new Vector2(this.side, -0.3).normalize(); }

  /** Finds what is under the crosshair, so the middle of the swing passes through it. */
  private measure() {
    const ahead = this.camera.getWorldDirection(new Vector3()), reach = ARM + this.tool.length;
    // Looking down means bending down, so things on the floor are within reach.
    const limit = reach + 0.65 + Math.max(0, -ahead.y) * 0.9;
    const found = this.physics.world.castShape(this.camera.position, { x: 0, y: 0, z: 0, w: 1 }, ahead,
      new RAPIER.Ball(0.04), 0, limit, true, undefined, undefined, this.player.collider);
    this.aimedAt = found?.collider;
    this.aimed.copy(this.camera.position).addScaledVector(ahead, found ? Math.max(0.5, found.time_of_impact + 0.05) : reach);
  }

  /** Shape of the reach towards the target over the swing. */
  private reach(x: number) { return smooth(x / 0.55) * (1 - smooth((x - 0.66) / 0.34)); }

  /** Where the tool is at a point of the swing, in front of the camera. The hands lead and the head whips through after them. */
  private swing(x: number, out: Pose, winding = false): Pose {
    const { length } = this.tool, way = winding ? this.way() : this.flick;
    const target = winding ? new Vector3(0, 0, -ARM - length) : this.camera.worldToLocal(this.aimed.clone());
    target.z = Math.min(target.z, -0.45);
    if (this.tool.roll) {
      const back = new Vector3(0.3, -0.5, 0.1);
      out.at.copy(back).lerp(new Vector3(0.1, -0.55, -0.85), smooth(x / CONTACT)).lerp(new Vector3(0.06, -0.14, -0.8), smooth((x - CONTACT) / (1 - CONTACT)));
      out.at.y -= Math.sin(Math.PI * clamp(x / CONTACT)) * 0.14;
      return out;
    }
    if (!this.tool.model) return this.jab(x, target, way, out, winding);
    const middle = SHOULDER.clone().add(new Vector3(0, 0, -ARM));
    const ahead = target.clone().sub(middle), far = ahead.length();
    ahead.normalize();
    const across = new Vector3(way.x, way.y, 0);
    across.addScaledVector(ahead, -across.dot(ahead)).normalize();
    const lead = mix(-0.6, 0.68, smooth(x ** 0.85)), whip = mix(-2.2, 1.6, smooth(x ** 1.15));
    out.at.copy(SHOULDER).addScaledVector(across, Math.sin(lead) * ARM).addScaledVector(ahead, clamp(far - length, -0.3, 1.5) * this.reach(x));
    out.at.z -= Math.cos(lead) * ARM;
    const up = across.clone().multiplyScalar(Math.sin(whip)).addScaledVector(ahead, Math.cos(whip));
    // Cocked upright beside the head like a batter, then flattening into the swing.
    up.lerp(new Vector3(-way.x * 0.28, 1, 0.05), (1 - smooth(x / 0.42)) * Math.abs(way.x));
    const edge = across.clone().multiplyScalar(Math.cos(whip)).addScaledVector(ahead, -Math.sin(whip));
    out.turn.copy(frame(up, edge));
    return out;
  }

  private jab(x: number, target: Vector3, way: Vector2, out: Pose, winding: boolean): Pose {
    const out1 = x < CONTACT ? 1 - (1 - x / CONTACT) ** 2 : 1 - smooth((x - CONTACT) / (1 - CONTACT));
    const s = this.side, guard = new Vector3(0.2 * s, -0.25, winding ? -0.26 : -0.4);
    out.at.copy(guard).lerp(target.clone().setZ(target.z + 0.04), x === 0 ? 0 : out1);
    const curve = Math.sin(Math.PI * clamp(x / CONTACT)) * 0.17;
    out.at.x -= way.x * curve;
    out.at.y -= way.y * curve;
    out.turn.copy(frame(new Vector3(-s * mix(0.3, 1, out1), mix(1, 0.2, out1), 0), new Vector3(s, 0, 0)));
    return out;
  }

  /** The swing, eased in from wherever the tool was when it was let go. */
  private struckPose(clock: number, out: Pose): Pose {
    const x = clamp(clock / this.tool.time);
    this.swing(x, out);
    const t = smooth(x / 0.3);
    if (t < 1) { out.at.lerpVectors(this.begin.at, out.at, t); out.turn.slerpQuaternions(this.begin.turn, out.turn, t); }
    return out;
  }

  /** Leans the body into the swing. Runs after the player has placed the camera and before anything is aimed. */
  lean() {
    const { camera, flick, drive } = this;
    if (this.phase === 'strike') camera.position.addScaledVector(camera.getWorldDirection(new Vector3()),
      clamp(this.aimed.distanceTo(camera.position) - ARM - this.tool.length + 0.12, 0.05, 0.42) * this.reach(this.clock / this.tool.time));
    const way = this.phase === 'wind' ? this.way() : flick;
    camera.rotation.x += way.y * drive * 0.035;
    camera.rotation.y -= way.x * drive * 0.04;
    camera.rotation.z -= way.x * drive * 0.05;
    camera.updateMatrixWorld();
  }

  step(h: number) {
    if (h === 0) return;
    if (this.held) this.carry(h);
    if (this.after > 0) this.after -= h;
    if (this.kicking < KICK) { const before = this.kicking; this.kicking += h; if (before < KICK_LANDS && this.kicking >= KICK_LANDS) this.landKick(); }
    if (this.phase === 'wind' && this.flick.length() < FLICK) this.measure();
    if (this.phase === 'wind' && this.released && this.clock >= QUICKEST) this.strike();
    if (this.phase !== 'strike') return;
    if (this.tool.roll) {
      const { time } = this.tool, ready = this.clock < time * CONTACT;
      this.clock += h;
      if (ready && this.clock >= time * CONTACT) { this.struckPose(this.clock, this.pose); this.bowl(); }
      if (this.clock >= time) { this.phase = 'recover'; this.clock = 0; }
      return;
    }
    const { time, speed, mass, half, size, length, model } = this.tool, { world } = this.physics;
    const shape = half ? new RAPIER.Capsule(half, size) : new RAPIER.Ball(size), next: Pose = { at: new Vector3(), turn: new Quaternion() };
    const steps = 8;
    for (let i = 0; i < steps && this.phase === 'strike'; i++) {
      this.clock += (h * Math.max(0.45, this.power)) / steps;
      const x = this.clock / time;
      this.struckPose(this.clock, next);
      const middle = new Vector3(0, model ? length : 0, 0).applyQuaternion(next.turn).add(next.at);
      const here = { at: this.camera.localToWorld(middle), turn: this.camera.getWorldQuaternion(new Quaternion()).multiply(next.turn) };
      const from = this.last ?? here;
      this.last = here;
      const move = here.at.clone().sub(from.at), far = move.length();
      if (far < 1e-4 || x < 0.18 || (!model && x > CONTACT + 0.05)) continue;
      const found = world.castShape(from.at, from.turn, move, shape, 0, 1, true, undefined, undefined, this.player.collider, undefined, (o) => {
        const body = o.parent();
        if (this.struck.has(body?.handle ?? -1)) return false;
        // Furniture grazed on the way in must not rob the blow of its target.
        const immovable = !body?.isDynamic() || body.mass() > mass * 5;
        return !immovable || x > CONTACT - 0.12 || o.handle === this.aimedAt?.handle || (!!body && !!this.aimedAt?.isValid() && body.handle === this.aimedAt.parent()?.handle);
      });
      if (!found) continue;
      const pace = speed * this.charge * this.power * Math.sin(Math.PI * clamp(x * 0.75 + 0.05));
      this.land(found.collider, from.at.clone().addScaledVector(move, found.time_of_impact), move.normalize(), 0.5 * mass * pace * pace * (this.critical ? CRITICAL : 1), here.turn);
    }
    if (this.phase === 'strike' && this.clock >= time) { this.phase = 'recover'; this.clock = 0; this.critical = false; }
  }

  private land(collider: Collider, head: Vector3, sweep: Vector3, energy: number, turn: Quaternion) {
    const body = collider.parent(), { tool } = this;
    this.struck.add(body?.handle ?? -1);
    const on = collider.projectPoint(head, true)?.point ?? head;
    const point = new Vector3(on.x, on.y, on.z);
    const direction = sweep.lerp(this.camera.getWorldDirection(new Vector3()), 0.4).normalize();
    const target = this.physics.targets.get(collider.handle);
    const mass = body?.isDynamic() ? body.mass() : Infinity;
    this.physics.by = tool.name;
    if (body?.isDynamic()) { this.physics.sent.set(body.handle, tool.name); if (tool.launch) body.enableCcd(true); knock(body, tool.launch ? direction.clone().setY(direction.y + 0.22).normalize() : direction, Math.sqrt(2 * energy * tool.mass) * 0.8, point, tool.launch); }
    const cut: Cut | undefined = tool.blade ? { normal: new Vector3(0, 0, 1).applyQuaternion(turn) } : undefined;
    const broke = !!target && this.physics.strike(target, point, direction, energy * (tool.bonus?.[target.kind] ?? 1), cut);
    // Light or shattered things barely slow the swing; heavy ones stop it dead.
    this.power *= broke ? 0.78 : tool.mass / (tool.mass + Math.min(mass, 200) * 0.6);
    const stopped = this.power < 0.3;
    this.onStrike({ point, direction, energy, tool, target, broke, stopped, critical: this.critical });
    if (stopped) { this.phase = 'recoil'; this.stop = this.clock; this.clock = 0; this.critical = false; }
  }

  kick() { if (this.kicking >= KICK && !this.lent && !this.tied) { this.kicking = 0; this.onSpend(); } }

  private landKick() {
    const from = this.camera.position.clone(), ahead = this.camera.getWorldDirection(new Vector3());
    from.y = Math.max(this.player.feet + 0.35, from.y - 0.9);
    const found = this.physics.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, ahead, new RAPIER.Ball(0.14), 0, 1.3, false, undefined, undefined, this.player.collider);
    if (!found) return;
    const body = found.collider.parent();
    const at = from.addScaledVector(ahead, found.time_of_impact + 0.1);
    const push = ahead.clone().setY(ahead.y + 0.25).normalize();
    this.physics.by = 'Kick';
    if (body?.isDynamic()) { this.physics.sent.set(body.handle, 'Kick'); knock(body, push, 130, at); }
    const target = this.physics.targets.get(found.collider.handle);
    const broke = !!target && this.physics.strike(target, at, push, 90);
    this.onStrike({ point: at, direction: push, energy: 90, tool: this.tool, target, broke, stopped: !broke, critical: false });
  }

  /** What the player could take hold of right now. */
  facing(): { target?: Target; body?: RigidBody } {
    const ahead = this.camera.getWorldDirection(new Vector3());
    const cast = (only?: (c: Collider) => boolean) => this.physics.world.castShape(this.camera.position, { x: 0, y: 0, z: 0, w: 1 }, ahead, new RAPIER.Ball(0.05), 0, 2.2, false, undefined, undefined, this.player.collider, undefined, only);
    // Shapes of carved furniture bulge over their own drawers, so a drawer just behind the surface counts.
    const front = cast(), usable = cast((c) => !!this.physics.targets.get(c.handle)?.use), found = usable && front && usable.time_of_impact < front.time_of_impact + 0.25 ? usable : front;
    return found ? { target: this.physics.targets.get(found.collider.handle), body: found.collider.parent() ?? undefined } : {};
  }

  /** Opens, closes or switches what the player looks at, or picks it up. Lets go of anything already held. */
  grab() {
    if (this.lent) return;
    if (this.held) { this.drop(); return; }
    const { target, body } = this.facing();
    if (target?.use?.()) { this.reaching = REACH_TIME; return; }
    if (!body?.isDynamic() || body.mass() > 40) return;
    if (this.tied) return;
    this.held = this.physics.carried = body;
    this.phase = 'idle';
    body.setGravityScale(0, true);
    body.enableCcd(true);
  }

  private carry(h: number) {
    const body = this.held!;
    if (!body.isValid()) { this.held = this.physics.carried = undefined; this.tossing = -1; return; }
    const at = this.camera.localToWorld(new Vector3(0.05, -0.2, -1.05)), p = body.worldCom();
    if (this.tossing >= 0) {
      this.tossing += h;
      if (this.tossing >= TOSS) { this.letGo(); return; }
      // Straight along the path of the arms; a soft pull would lag too far behind.
      const v = this.tossPath(this.tossing / TOSS).sub(new Vector3(p.x, p.y, p.z)).multiplyScalar(0.35 / h).clampLength(0, 14);
      body.setLinvel(v, true);
      return;
    }
    const gap = at.sub(new Vector3(p.x, p.y, p.z));
    if (gap.length() > 2) { this.drop(); return; }
    // Heavy things lag behind the hands and swing about more.
    const grip = Math.min(14, 60 / Math.sqrt(body.mass() + 1)), v = body.linvel(), ease = 1 - Math.exp(-h * (4 + 40 / (body.mass() + 1)));
    body.setLinvel({ x: mix(v.x, gap.x * grip, ease), y: mix(v.y, gap.y * grip, ease), z: mix(v.z, gap.z * grip, ease) }, true);
    const w = body.angvel();
    body.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true);
  }

  drop() { if (this.held?.isValid()) this.held.setGravityScale(1, true); this.held = this.physics.carried = undefined; }

  /** Back over the shoulders, then forward. Light things go from one hand, beside the head. */
  private tossPath(t: number) {
    const light = this.held!.mass() < 1.6, hold = new Vector3(0.05, -0.2, -1.05), back = light ? new Vector3(0.36, 0.2, 0.16) : new Vector3(0.02, 0.42, 0), out = light ? new Vector3(0.12, 0.12, -0.72) : new Vector3(0.02, 0.2, -0.85);
    const at = t < 0.62 ? hold.lerp(new Vector3(0.4, 0.15, -0.5), Math.sin(Math.min(1, t / 0.62) * Math.PI) * 0.35).lerp(back, smooth(t / 0.62)) : back.lerp(out, ((t - 0.62) / 0.38) ** 1.6);
    return this.camera.localToWorld(at);
  }

  throw() {
    if (!this.held?.isValid()) { this.drop(); return; }
    const p = this.held.worldCom();
    this.phase = 'idle';
    if (!this.onShow('throw', new Vector3(p.x, p.y, p.z))) { this.letGo(); return; }
    this.tossing = 0;
    this.clearOfThings(true); // or it would catch on every lamp behind the player
  }

  private clearOfThings(on: boolean) { const b = this.held; if (b?.isValid()) for (let i = 0; i < b.numColliders(); i++) b.collider(i).setCollisionGroups(on ? 0 : 0xffffffff); }

  /** What was thrown last, for as long as it exists. */
  get flying() { return this.thrown?.isValid() ? this.thrown : undefined; }

  private letGo() {
    const body = this.held;
    if (this.tossing >= 0) this.clearOfThings(false);
    this.drop();
    this.tossing = -1;
    if (!body?.isValid()) return;
    this.thrown = body;
    this.after = FOLLOW;
    this.onSpend();
    this.physics.sent.set(body.handle, 'Throw');
    const v = this.camera.getWorldDirection(new Vector3()).multiplyScalar(Math.min(17, 34 / Math.sqrt(body.mass() + 1.2)));
    body.setLinvel({ x: v.x, y: v.y + 0.8, z: v.z }, true);
    body.setAngvel({ x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 }, true);
    this.drive = 1;
  }

  /** Draws the tool, arms and smear. `frozen` is the instant of impact, when everything but the shudder stands still. */
  view(dt: number, frozen: boolean) {
    const { tool, pose } = this, { model, time } = tool;
    if (this.hidden) return;
    if (this.tool.roll && this.wait > 0 && this.wait <= dt) { pose.at.set(0.3, -0.95, -0.35); this.phase = 'idle'; }
    this.wait -= dt;
    this.tired -= dt;
    this.back *= Math.exp(-dt * 7);
    this.time += dt;
    this.reaching = Math.max(0, this.reaching - dt);
    if (!frozen && (this.phase === 'wind' || this.phase === 'recover' || this.phase === 'recoil')) this.clock += dt;
    if (this.phase === 'recoil' && this.clock > 0.2) { this.phase = 'recover'; this.clock = 0; }
    if (this.phase === 'recover' && this.clock > 0.5) this.phase = 'idle';
    const lean = { idle: 0, recover: 0, recoil: 0.15, wind: -0.75 * smooth(this.clock / WINDUP), strike: 1.15 }[this.phase];
    if (!frozen) this.drive += (lean - this.drive) * (1 - Math.exp(-dt * (this.phase === 'strike' ? 13 : 6)));
    this.sway.multiplyScalar(Math.exp(-dt * 9));
    if (this.phase === 'wind' && !this.released) this.flick.multiplyScalar(Math.exp(-dt * 10));

    if (this.phase === 'strike') {
      this.shown = clamp(this.shown + dt * this.power, this.clock - 1 / 50, this.clock);
      this.struckPose(this.shown, pose);
      this.smearAge = 0;
    } else {
      this.smearAge += dt;
      const target: Pose = { at: new Vector3(), turn: new Quaternion() };
      let pace = 11;
      if (this.phase === 'wind') { this.swing(0, target, true); pace = 12; }
      else if (this.phase === 'recoil') {
        // The bounce runs back along the same swing.
        this.swing(this.stop / time - 0.12 * Math.sin(clamp(this.clock / 0.2) * (Math.PI / 2)), target);
        const shudder = Math.exp(-this.clock * 16) * 0.05;
        target.turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.sin(this.time * 170) * shudder));
        pace = 60;
      } else {
        this.rest(target);
        if (this.phase === 'recover') pace = mix(2.5, 10, smooth(this.clock / 0.35));
      }
      const settle = frozen ? 0 : 1 - Math.exp(-dt * pace);
      pose.at.lerp(target.at, settle);
      pose.turn.slerp(target.turn, settle);
    }
    const jolt = frozen ? 0.004 : 0;
    const at = pose.at.clone().add(new Vector3(Math.sin(this.time * 310) * jolt, Math.cos(this.time * 270) * jolt, 0));
    if (model) {
      model.visible = !this.held && this.after <= 0 && !(tool.roll && this.wait > 0);
      model.position.copy(at);
      model.quaternion.copy(pose.turn);
    }
    this.drawArms(at);
    this.drawLeg();
    this.drawSmear();
  }

  /** Ready position, with breathing, footsteps and the lag of a heavy thing when turning. */
  private rest(out: Pose) {
    const ahead = this.camera.getWorldDirection(new Vector3());
    const wall = this.physics.world.castRay(new RAPIER.Ray(this.camera.position, ahead), 1.1, true, undefined, undefined, this.player.collider);
    this.crowd += (clamp((1.05 - (wall?.timeOfImpact ?? 9)) / 0.6) - this.crowd) * 0.12;
    const walk = Math.min(1, this.player.speed / 3.2), t = this.time, heavy = Math.min(1, this.tool.mass / 5);
    const bobX = Math.sin(t * 7.2) * 0.011 * walk, bobY = Math.abs(Math.cos(t * 7.2)) * 0.014 * walk + Math.sin(t * 1.7) * 0.0035;
    if (!this.tool.model) {
      out.at.set(0.2 * this.side + bobX + this.sway.x * 0.6, -0.25 + bobY + this.sway.y * 0.6, -0.42);
      out.turn.copy(frame(new Vector3(-0.3 * this.side, 1, 0), new Vector3(this.side, 0, 0)));
      return;
    }
    if (this.tool.shot) {
      // Carried low at the hip with both handles up, so the hands stay in view.
      out.at.set(0.08 + bobX + this.sway.x, -0.25 + bobY + this.sway.y, -0.5 + this.back * 0.16);
      out.turn.copy(frame(new Vector3(-0.06 + this.sway.x, 0.09 + this.back * 0.25 + this.sway.y, -1), new Vector3(0.65, 0.75, 0)));
      return;
    }
    if (this.tool.roll) { out.at.set(0.14 + bobX + this.sway.x, -0.34 + bobY + this.sway.y, -0.52); return; }
    out.at.set(0.2 + bobX + this.sway.x, -0.3 - heavy * 0.03 + bobY + this.sway.y, -0.58 + this.crowd * 0.2);
    const up = new Vector3(mix(-0.28, 0.1, heavy) + this.sway.x * 2.2, 1, mix(-0.55, -0.35, heavy) + this.crowd * 0.75 + this.sway.y * 2.2);
    out.turn.copy(frame(up, new Vector3(-0.75, 0, -1)));
  }

  private drawArms(at: Vector3) {
    const { tool, pose, held } = this, along = new Vector3(0, 1, 0).applyQuaternion(pose.turn);
    if (held?.isValid()) this.hold(held);
    for (const arm of this.arms) {
      const { side, hand, bare, sleeve } = arm, striking = !tool.model && side === this.side;
      const grip = new Vector3(), y = new Vector3();
      let shut = bare;
      if (held) { grip.copy(this.grips[side === 1 ? 0 : 1]); y.set(-side * 0.5, 0.6, -0.6); }
      else if (this.after > 0) { const t = 1 - this.after / FOLLOW; grip.set(side * 0.2 - t * 0.1, mix(0.08, -0.42, smooth(t)), mix(-0.8, -0.5, t)); y.set(-side * 0.4, 0.7, -0.5); }
      else if (tool.roll) { const open = side === 1 || (this.phase !== 'strike' && this.wait <= 0); if (open) grip.copy(at).add(new Vector3(side * 0.1, -0.03, 0.045)); else grip.set(-0.27, -0.36, -0.34); y.set(-side * 0.5, 0.6, -0.6); }
      else if (!tool.model) {
        if (striking) { grip.copy(at); y.copy(along); }
        else { grip.set(0.2 * side + this.sway.x * 0.6, -0.27 + this.sway.y * 0.6 + Math.sin(this.time * 1.7) * 0.004, -0.36); y.set(-0.3 * side, 1, 0); }
      } else if (side === 1 || tool.left) { shut = hand; grip.copy(at).addScaledVector(along, side === 1 ? 0 : -tool.left!); y.copy(along); }
      else if (this.reaching > 0) { const out = Math.sin((this.reaching / REACH_TIME) * Math.PI); grip.set(mix(-0.27, -0.06, out), mix(-0.36, -0.14, out), mix(-0.34, -0.78, out)); y.set(0.5, 0.6, -0.4); }
      else { grip.set(-0.27 + this.sway.x * 0.5, -0.36 - this.drive * 0.05, -0.34 - this.drive * 0.08); y.set(0.35, 1, -0.1); }
      hand.visible = shut === hand;
      bare.visible = shut === bare;
      const elbow = new Vector3(side * (0.33 + Math.max(0, grip.y + 0.22) * 0.9) + grip.x * 0.4, -0.44 + grip.y * 0.25, 0.2 + grip.z * 0.35);
      const back = elbow.clone().sub(grip);
      shut.position.copy(grip);
      // Glove space has the wrist along +Z, so aim that at the elbow while the fist stays closed around the handle.
      shut.quaternion.copy(frame(y, new Vector3().crossVectors(y, back)));
      shut.scale.set(side, 1, 1);
      shut.updateMatrix();
      const wrist = WRIST.clone().applyMatrix4(shut.matrix);
      sleeve.position.copy(wrist);
      sleeve.visible = !this.lent;
      sleeve.scale.z = Math.max(1, elbow.distanceTo(wrist) / 0.34);
      sleeve.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), elbow.sub(wrist).normalize());
    }
  }

  /** Puts the hands on the surface of what is carried. */
  private hold(body: RigidBody) {
    const p = body.worldCom(), middle = new Vector3(p.x, p.y, p.z), right = new Vector3(1, 0, 0).transformDirection(this.camera.matrixWorld), light = this.tossing >= 0 && body.mass() < 1.6;
    this.grips.forEach((grip, i) => {
      if (light && i) { grip.lerp(new Vector3(-0.16, -0.08, -0.52), 0.25); return; }
      const from = middle.clone().addScaledVector(right, i ? -0.7 : 0.7);
      let near = Infinity;
      for (let k = 0; k < body.numColliders(); k++) {
        const on = body.collider(k).projectPoint(from, true)?.point, far = on ? Math.hypot(on.x - from.x, on.y - from.y, on.z - from.z) : Infinity;
        if (on && far < near) { near = far; grip.set(on.x, on.y, on.z); }
      }
      if (near < Infinity) this.camera.worldToLocal(grip);
    });
  }

  private drawLeg() {
    const { boot, sleeve } = this.leg, t = this.kicking / KICK;
    boot.visible = sleeve.visible = t < 1;
    if (t >= 1) return;
    const lands = KICK_LANDS / KICK, out = t < lands ? smooth(t / lands) : 1 - smooth((t - lands) / (1 - lands));
    const foot = new Vector3(0.1, mix(-0.95, -0.42, out), mix(-0.1, -0.95, out)), knee = new Vector3(0.14, -0.62, 0.05);
    const shin = knee.clone().sub(foot).normalize();
    boot.position.copy(foot);
    boot.quaternion.copy(frame(new Vector3(0, 0.55, 0.83).lerp(shin, 0.35), new Vector3(1, 0, 0)));
    boot.updateMatrix();
    sleeve.position.set(0, 0.2, 0.052).applyMatrix4(boot.matrix);
    sleeve.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), knee.sub(sleeve.position).normalize());
    sleeve.scale.set(1.45, 1.45, 1.7);
  }

  /** The blur a fast tool leaves behind, traced along its true path. */
  private drawSmear() {
    const { tool, smear } = this, { length, half, time } = tool;
    const fade = 1 - this.smearAge / 0.09;
    smear.visible = !!tool.model && !tool.roll && fade > 0 && this.phase !== 'wind' && this.phase !== 'idle';
    if (!smear.visible) return;
    const position = smear.geometry.attributes.position as BufferAttribute, colour = smear.geometry.attributes.color as BufferAttribute;
    const end = this.phase === 'strike' ? this.shown : this.phase === 'recoil' ? this.stop : time, p: Pose = { at: new Vector3(), turn: new Quaternion() };
    smear.material.color.setHex(tool.smear);
    for (let i = 0; i <= SMEAR; i++) {
      const t = i / SMEAR, clock = Math.max(0, end - t * SMEAR_TIME * Math.min(1, fade));
      this.struckPose(clock, p);
      for (const [k, far] of [[0, Math.max(0.12, length - half * 1.6)], [1, length + half * 1.05]] as const) {
        const v = new Vector3(0, far, 0).applyQuaternion(p.turn).add(p.at);
        position.setXYZ(i * 2 + k, v.x, v.y, v.z);
        colour.setXYZW(i * 2 + k, 1, 1, 1, (1 - t) ** 1.3 * 0.85 * (k ? 1 : 0.3) * smooth(clock / time / 0.35) * (1 - smooth((clock / time - 0.8) / 0.2)) * this.charge);
      }
    }
    position.needsUpdate = colour.needsUpdate = true;
  }
}
