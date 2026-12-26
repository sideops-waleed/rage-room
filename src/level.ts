import type { ImpulseJoint, PrismaticImpulseJoint, RevoluteImpulseJoint, RigidBody } from '@dimforge/rapier3d-simd-compat';
import { BatchedMesh, BoxGeometry, CatmullRomCurve3, type Color, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, PointLight, Quaternion, type Scene, SpotLight, TubeGeometry, Vector3 } from 'three';
import { glassLook, loadModel, loadSurface, type Model, release, surfaceMaterial } from './assets.ts';
import { Prop, PropType } from './destruction.ts';
import type { Effects } from './effects.ts';
import type { Marks } from './marks.ts';
import { Pane, ShardPool } from './panes.ts';
import { type Physics, RAPIER } from './physics.ts';
import { board, canvasText, print, screen } from './pictures.ts';
import type { Place, RoomPlan } from './rooms/plan.ts';
import { buildShell, onWall, type Shell } from './rooms/shell.ts';
import type { Sound } from './sound.ts';

const UP = new Vector3(0, 1, 0), FRONT = new Vector3(0, 0, 1);
/** Things with a plug: they spit sparks when they break, as long as there is power. */
const ELECTRIC = new Set(['tv', 'tv-flat', 'monitor', 'laptop', 'printer', 'server-rack', 'fuse-box', 'robot-vacuum', 'light-panel', 'floor-lamp', 'desk-lamp', 'chandelier', 'chandelier-carved']);
/** Where the hands of a clock sit on its face, and how long the minute hand is. */
const CLOCKS: Record<string, [at: [number, number, number], length: number]> = { 'wall-clock': [[0, 0, 0.034], 0.105], 'grandfather-clock': [[0, 1.73, 0.125], 0.095] };
const LEAST = 0.45; // a thing counts as wrecked once less than this share of it hangs together

export type Event = 'blackout' | 'rocket' | 'short' | 'clock' | 'exit';
/** One thing on the bill. Its number is its place in the list both the page and the scoreboard build from the plan. */
export type Item = { index: number; id: string; at: () => Vector3; stage: 0 | 1 | 2; prop?: Prop };
export type Twist = { porcelain?: boolean; slip?: number; bounce?: number; dark?: boolean; text?: string };
type Lamp = { light: PointLight | SpotLight; power: number; carrier?: Prop; at: Vector3; ceiling: boolean; level: number; fading: number };
type Link = { joint: ImpulseJoint; ends: [Prop, Vector3, number][]; gone?: () => void };
/** A door or drawer. */
export type Leaf = { joint: RevoluteImpulseJoint | PrismaticImpulseJoint; prop: Prop; far: number; open: boolean; locked: boolean; works: boolean; soft: boolean };

/** The lamps every room shares. A lamp that is off has no power but stays in the scene, so nothing needs rebuilding. */
export class Lights {
  key = new SpotLight(0xffffff, 0, 16, 1.2, 0.9, 2);
  points: PointLight[];
  constructor(scene: Scene, points: number, shadow: number) {
    const { key } = this;
    key.castShadow = true;
    key.shadow.mapSize.set(shadow, shadow);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 5;
    key.shadow.camera.near = 0.1;
    this.points = Array.from({ length: points }, () => new PointLight(0xffffff, 0, 6, 2));
    scene.add(key, key.target, ...this.points);
  }
}

type World = { scene: Scene; physics: Physics; effects: Effects; marks: Marks; sound: Sound; lights: Lights };

/** Everything a room needs, fetched ahead so that switching rooms never waits. */
export async function preload(plan: RoomPlan) {
  const surfaces = ['red_brick', plan.floor.surface, plan.ceiling.surface, plan.trim.surface, plan.rug?.surface, 'metal_plate', ...plan.walls.map((b) => b.surface)].filter((s) => s !== undefined);
  await Promise.all([...new Set(plan.things.map((t) => t.prop))].map(loadModel as (id: string) => Promise<unknown>).concat([...new Set(surfaces)].map(loadSurface)));
}

/** One room, alive: its things, doors, lamps and chain reactions. */
export class Level {
  plan: RoomPlan;
  group = new Group();
  items: Item[] = [];
  props: Prop[] = [];
  leaves: Leaf[] = [];
  exit?: Leaf;
  shell!: Shell;
  /** Ceiling lights on at the wall switch; `fused` once the fuse box has gone. */
  mains = true;
  fused = false;
  time = 0;
  onScore: (item: Item, stage: 1 | 2, at: Vector3) => void = () => {};
  /** Plaster or ceiling tiles knocked off. */
  onWall: (at: Vector3, pieces: number) => void = () => {};
  onEvent: (event: Event, at: Vector3) => void = () => {};
  onFeel: (energy: number, at: Vector3) => void = () => {};
  private world: World;
  private twist: Twist;
  private named = new Map<string, { matrix: Matrix4; prop: Prop }>();
  private lamps: Lamp[] = [];
  private links: Link[] = [];
  private steps: ((h: number) => void)[] = [];
  private frames: ((dt: number) => void)[] = [];
  private puddles: Vector3[] = [];
  private happened = new Set<Event>();
  private rising = 0;

  private constructor(plan: RoomPlan, world: World, twist: Twist) { this.plan = plan; this.world = world; this.twist = twist; }

  /** Builds the room in the emptied world. Call `preload` first. */
  static async build(plan: RoomPlan, world: World, twist: Twist = {}): Promise<Level> {
    const level = new Level(plan, world, twist), { group, items, props } = level, { physics, scene } = world;
    const models = new Map(await Promise.all([...new Set(plan.things.map((t) => t.prop))].map(async (id) => [id, await loadModel(id)] as const)));
    const steel = await surfaceMaterial('metal_plate', 0x8d9094, { metalness: 1 });
    level.shell = await buildShell(plan, physics, group);
    const types = level.types(models);
    for (const place of plan.things) level.put(place, types.get(place.prop)!);
    for (const [a, b] of plan.ropes ?? []) level.rope(level.named.get(a)!.prop, level.named.get(b)!.prop);
    await level.sheets();
    for (const pane of level.shell.windows) level.sheet('window', pane);
    for (const pane of level.shell.panels) pane.onBreak = (_, at, energy, __, pieces) => level.plaster(pane, at, energy, pieces);
    level.switches(steel);
    level.light();
    scene.add(group);
    physics.settle(90);
    for (const { prop } of items) if (prop) { prop.onHit = (_, at, way, energy) => level.struck(prop, at, way, energy); }
    if (twist.dark) { level.fused = true; for (const lamp of level.lamps) lamp.level = 0; }
    props.forEach((p) => p.object.updateMatrixWorld(true));
    level.update(0);
    return level;
  }

  /** Shaders and shapes for broken pieces are readied in one drawn frame, so the first smash does not stutter. */
  warm(draw: () => void) {
    const hidden: BatchedMesh[] = [];
    this.group.traverse((o) => { if (o instanceof BatchedMesh && !o.visible) { o.visible = true; hidden.push(o); } });
    draw();
    hidden.forEach((o) => (o.visible = false));
  }

  dispose() {
    this.world.scene.remove(this.group);
    release(this.group);
    this.group.traverse((o) => {
      if (o instanceof BatchedMesh) o.dispose();
      if (o instanceof Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); }
    });
  }

  private types(models: Map<string, Model>) {
    const count = new Map<string, number>(), { porcelain, text } = this.twist, made = new Map<string, MeshStandardMaterial>();
    for (const { prop } of this.plan.things) count.set(prop, (count.get(prop) ?? 0) + 1);
    const china = new MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.16 });
    return new Map([...models].map(([id, model]) => {
      const dress = (m: MeshStandardMaterial) => {
        const { shows } = m.userData as { shows?: string };
        if (porcelain) return china;
        if (!shows || (shows === 'canvas' && !text)) return m;
        const key = `${id} ${m.name}`;
        if (!made.has(key)) {
          const look = shows === 'screen' ? new MeshStandardMaterial({ color: 0x050608, roughness: 0.12, emissive: 0xffffff, emissiveMap: screen(id.startsWith('tv') ? 'news' : 'work', text ?? ''), emissiveIntensity: 1.25, userData: { glow: 1.25 } })
            : new MeshStandardMaterial({ map: shows === 'canvas' ? canvasText(text!) : print(), roughness: 0.8 });
          look.name = m.name;
          made.set(key, look);
        }
        return made.get(key)!;
      };
      return [id, new PropType(id, model, this.group, count.get(id)!, dress, porcelain ? 'ceramic' : undefined)];
    }));
  }

  // ---- placing things

  private put(place: Place, type: PropType) {
    const { physics } = this.world, { slip, bounce } = this.twist, inside = place.in ? this.named.get(place.in) : undefined;
    const at = new Vector3(...place.at);
    if (place.hang) at.y = this.plan.size.height - place.hang[0] - place.hang[1];
    const matrix = new Matrix4().compose(at, new Quaternion().setFromAxisAngle(UP, place.turn ?? 0), new Vector3(1, 1, 1));
    if (inside) matrix.premultiply(inside.matrix);
    const position = new Vector3().setFromMatrixPosition(matrix), turn = new Quaternion().setFromRotationMatrix(matrix);
    const prop = new Prop(type, position, turn, physics, this.group, { fixed: place.fixed, slip: slip ?? place.slip, bounce });
    if (place.name) this.named.set(place.name, { matrix, prop });
    this.props.push(prop);
    const item: Item = { index: this.items.length, id: type.id, at: () => { const c = prop.body.worldCom(); return new Vector3(c.x, c.y, c.z); }, stage: 0, prop };
    this.items.push(item);
    prop.onBreak = (_, point, energy, first, pieces) => this.broke(item, prop, point, energy, first, pieces);
    if (place.hang) this.hang(prop, place.hang, position);
    if (place.hinge || place.slide) this.leaf(place, prop, inside, position, turn);
    if (place.lamp) this.lamps.push({ light: undefined as unknown as PointLight, power: place.lamp.power, carrier: prop, at: new Vector3(...place.lamp.at), ceiling: !ELECTRIC.has(type.id) || /light|lamp|chandelier/.test(type.id), level: 1, fading: 0 });
    this.act(type.id, prop);
  }

  private link(joint: ImpulseJoint, ends: Link['ends'], gone?: () => void) { joint.setContactsEnabled(false); this.links.push({ joint, ends, gone }); }

  /** Lets go of doors, drawers and lamps whose hinge no longer has anything solid at both ends. */
  private loosen(prop: Prop) {
    const { world } = this.world.physics;
    this.links = this.links.filter((l) => {
      if (!l.ends.some(([p]) => p === prop) || l.ends.every(([p, spot, within]) => p.reaches(spot, within))) return true;
      world.removeImpulseJoint(l.joint, true);
      l.gone?.();
      return false;
    });
  }

  private hang(prop: Prop, [chain, hook]: [number, number], at: Vector3) {
    const { world } = this.world.physics, ceiling = new Vector3(at.x, this.plan.size.height, at.z), top = new Vector3(0, hook, 0);
    const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(ceiling.x, ceiling.y, ceiling.z));
    prop.body.setAngularDamping(0.7);
    let holds = true;
    this.link(world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: hook + chain, z: 0 }), anchor, prop.body, true), [[prop, top, 0.45]], () => { holds = false; });
    const rod = new Mesh(new CylinderGeometry(0.005, 0.005, 1, 6), new MeshStandardMaterial({ color: 0x8d7440, metalness: 1, roughness: 0.35 })), rose = new Mesh(new CylinderGeometry(0.06, 0.045, 0.03, 20), rod.material);
    rose.position.copy(ceiling).y -= 0.015;
    this.group.add(rod, rose);
    const end = new Vector3();
    this.frames.push(() => {
      if (holds && prop.body.isValid()) this.spot(prop, top, end); else end.lerp(new Vector3(ceiling.x, ceiling.y - chain, ceiling.z), 0.06);
      rod.position.lerpVectors(ceiling, end, 0.5);
      rod.scale.y = ceiling.distanceTo(end) || 1e-3;
      rod.quaternion.setFromUnitVectors(UP, ceiling.clone().sub(end).normalize());
    });
  }

  /** A door on its hinges or a drawer on its runners, moved by a soft motor so it can also be shoved, slammed or torn off. */
  private leaf(place: Place, prop: Prop, inside: { matrix: Matrix4; prop: Prop } | undefined, at: Vector3, turn: Quaternion) {
    const { world } = this.world.physics, slide = !!place.slide, far = place.slide ?? place.hinge!;
    const parent = inside?.prop.body ?? world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z).setRotation(turn));
    const from = inside ? new Vector3(...place.at) : new Vector3(), hulls = prop.type.centres, middle = slide ? 0 : hulls.reduce((s, c) => s + c.y, 0) / hulls.length;
    const a = from.clone().setY(from.y + middle), b = new Vector3(0, middle, 0);
    const data = slide ? RAPIER.JointData.prismatic(a, b, FRONT) : RAPIER.JointData.revolute(a, b, UP);
    const joint = world.createImpulseJoint(data, parent, prop.body, true) as Leaf['joint'];
    const leaf: Leaf = { joint, prop, far, open: false, locked: !!place.exit, works: true, soft: slide };
    joint.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
    const held = slide ? hulls.reduce((m, c) => (c.z < m.z ? c : m)) : b, ends: Link['ends'] = [[prop, held, 0.45]];
    if (inside) ends.push([inside.prop, held.clone().add(from), 0.5]);
    this.link(joint, ends, () => { leaf.works = false; });
    this.leaves.push(leaf);
    prop.use = () => this.toggle(leaf);
    if (place.exit) this.exit = leaf;
    this.drive(leaf, (place.open ?? 0) * far);
    leaf.open = !!place.open;
  }

  private drive(leaf: Leaf, to: number) {
    const { far, locked, soft } = leaf, slack = soft ? 0.002 : 0.012;
    if (locked) leaf.joint.setLimits(-slack, slack); else leaf.joint.setLimits(Math.min(0, far), Math.max(0, far));
    leaf.joint.configureMotorPosition(to, soft ? 60 : 26, soft ? 13 : 8.5);
    leaf.prop.body.wakeUp();
  }

  toggle(leaf: Leaf): boolean {
    if (!leaf.works) return false;
    const { sound } = this.world, at = this.spot(leaf.prop, leaf.prop.type.centres[0]);
    if (leaf.locked) { sound.play('metal', at, 0.35, 0.7); leaf.prop.body.applyTorqueImpulse({ x: 0, y: 0.6, z: 0 }, true); return true; }
    leaf.open = !leaf.open;
    this.drive(leaf, leaf.open ? leaf.far : 0);
    sound.play(leaf.prop.type.kind, at, 0.3, leaf.open ? 1.1 : 0.8);
    sound.slide(at, leaf.soft ? 0.35 : 0.5);
    return true;
  }

  /** The way out: the door swings open, the shutter behind it rises and light falls in. `quiet` only unlocks it. */
  openExit(quiet = false) {
    const { exit, shell } = this;
    if (!shell.exit || this.happened.has('exit')) return;
    this.happened.add('exit');
    if (exit?.works) { exit.locked = false; exit.open = !quiet; this.drive(exit, quiet ? 0 : exit.far); }
    this.world.physics.world.removeCollider(shell.exit.shutter.collider, false);
    this.rising = quiet ? 1 : 0.001;
    if (!quiet) this.world.sound.slide(shell.exit.end, 1.4);
    this.onEvent('exit', shell.exit.end);
  }

  private rope(a: Prop, b: Prop) {
    const { world } = this.world.physics, top = new Vector3(0, 0.88, 0), from = new Vector3(), to = new Vector3();
    const long = this.spot(a, top, from).distanceTo(this.spot(b, top, to)) * 1.09;
    let tied = true;
    this.link(world.createImpulseJoint(RAPIER.JointData.rope(long, top, top), a.body, b.body, true), [[a, top, 0.35], [b, top, 0.35]], () => { tied = false; });
    const velvet = new MeshStandardMaterial({ color: 0x5c0f16, roughness: 0.95 }), mesh = new Mesh(new TubeGeometry(), velvet), seen = new Vector3(), other = new Vector3();
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    let drop = 0;
    this.frames.push((dt) => {
      if (a.body.isValid()) this.spot(a, top, from);
      if (b.body.isValid()) this.spot(b, top, to);
      if (!tied) drop = Math.min(1, drop + dt * 2.6);
      if (from.distanceToSquared(seen) + to.distanceToSquared(other) < 1e-6 && (tied || drop === 1) && drop !== 0.5) { if (tied || mesh.userData.down) return; mesh.userData.down = true; }
      seen.copy(from);
      other.copy(to);
      const ends = [from, to].map((p) => p.clone().setY(p.y + (0.02 - p.y) * drop * drop)), gap = ends[0].distanceTo(ends[1]), sag = Math.sqrt(Math.max(0.0004, long * long - gap * gap)) * 0.42;
      const curve = new CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const t = i / 8, p = ends[0].clone().lerp(ends[1], t); p.y = Math.max(0.02, p.y - sag * 4 * t * (1 - t)); return p; }));
      mesh.geometry.dispose();
      mesh.geometry = new TubeGeometry(curve, 22, 0.017, 7);
    });
  }

  private sheet(id: string, pane: Pane) {
    const item: Item = { index: this.items.length, id, at: () => pane.middle, stage: 0 };
    this.items.push(item);
    pane.onBreak = (_, at, energy, first, pieces) => {
      this.noise('glass', at, energy, pieces);
      if (first) this.grade(item, 1, at);
      if (pane.left < LEAST) this.grade(item, 2, at);
    };
  }

  private async sheets() {
    const { group } = this, { physics } = this.world, mirror = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.015 });
    let pool: ShardPool | undefined;
    for (const s of this.plan.sheets) {
      const { point, along, rotation } = onWall(this.plan, s.wall), written = s.kind === 'board' ? new MeshStandardMaterial({ ...glassLook, color: 0xffffff, map: board(this.twist.text ?? ''), opacity: 0.9, envMapIntensity: 1.4 }) : undefined;
      pool = written ? new ShardPool(160, written, group) : pool ?? new ShardPool(260, mirror, group);
      const pane = new Pane({ kind: 'glass', width: s.width, height: s.height, thickness: 0.006, position: point(along(s.at), s.y, written ? 0.035 : 0.012), rotation, material: written ?? mirror, tough: 6 }, physics, pool, group);
      this.sheet(`sheet-${s.kind}`, pane);
      if (!written) continue;
      const pin = new MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.25 });
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const stud = new Mesh(new CylinderGeometry(0.011, 0.011, 0.045, 14).rotateX(Math.PI / 2), pin);
        stud.position.copy(point(along(s.at) + x * (s.width / 2 - 0.05), s.y + y * (s.height / 2 - 0.05), 0.022));
        stud.quaternion.copy(rotation);
        group.add(stud);
      }
    }
  }

  private switches(steel: MeshStandardMaterial) {
    const { physics, sound } = this.world, white = new MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.4 });
    for (const s of this.plan.switches) {
      const { point, along, rotation } = onWall(this.plan, s.wall), at = point(along(s.at), 1.12, 0.006);
      const plate = new Mesh(new BoxGeometry(0.085, 0.13, 0.01), steel), key = new Mesh(new BoxGeometry(0.036, 0.066, 0.014), white);
      plate.position.copy(at);
      key.position.copy(point(along(s.at), 1.12, 0.012));
      plate.quaternion.copy(rotation);
      const show = () => key.quaternion.copy(rotation).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.mains ? 0.16 : -0.16));
      show();
      this.group.add(plate, key);
      const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z).setRotation(rotation));
      const collider = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.08, 0.02), body);
      const flip = () => { this.mains = !this.mains; show(); sound.play('plastic', at, 0.5, 1.7); return true; };
      physics.targets.set(collider.handle, { kind: 'plastic', body, use: flip, hit: () => { flip(); return false; } });
    }
  }

  // ---- light

  private light() {
    const { key, fill } = this.plan, { lights } = this.world, on = key.on ? this.named.get(key.on)?.prop : undefined;
    const spot = lights.key, aim = new Vector3(...key.aim);
    spot.color.set(key.color);
    spot.angle = key.angle;
    spot.position.set(...key.at);
    spot.target.position.copy(aim);
    spot.target.updateMatrixWorld();
    // A lamp carries its light with it, given relative to where it hangs.
    const at = new Vector3(...key.at);
    if (on) at.sub(on.object.position);
    const places = this.plan.things.filter((t) => t.lamp);
    this.lamps = this.lamps.filter((lamp, i) => {
      const light = lights.points[i];
      if (!light) return false;
      const { color, range } = places[i].lamp!;
      light.color.set(color);
      light.distance = range;
      lamp.light = light;
      return true;
    });
    for (const spare of lights.points.slice(this.lamps.length)) spare.intensity = 0;
    this.lamps.push({ light: spot, power: key.power, carrier: on, at, ceiling: true, level: 1, fading: 0 });
    // What seeps in from outside never goes out.
    const { scene } = this.world, glow = new PointLight(fill.color, fill.power, 14, 1.6), hole = this.plan.holes.find((h) => h.kind === 'window');
    if (hole) { const { point, along } = onWall(this.plan, hole.wall); glow.position.copy(point(along(hole.at), 1.7, 0.5)); } else glow.position.set(0, this.plan.size.height - 0.4, 0);
    this.group.add(glow);
    scene.environmentIntensity = 1;
  }

  private dim(dt: number) {
    const { scene, lights, sound } = this.world, spot = new Vector3();
    let lit = 0, all = 0;
    for (const lamp of this.lamps) {
      const { carrier, light, power } = lamp, alive = !carrier || !carrier.broken || (carrier.left > 0.6 && !ELECTRIC.has(carrier.type.id)), on = alive && !this.fused && (this.mains || !lamp.ceiling);
      if (!on && lamp.level > 0 && lamp.fading <= 0) lamp.fading = 0.45;
      if (on) { lamp.fading = 0; lamp.level += (1 - lamp.level) * Math.min(1, dt * 14); }
      else if (lamp.fading > 0) { lamp.fading -= dt; lamp.level = lamp.fading <= 0 || !this.mains && alive && !this.fused ? 0 : !this.world.effects.flashing ? lamp.fading / 0.45 : Math.random() < 0.55 ? 0.05 : 0.9; }
      else lamp.level = 0;
      if (carrier && !carrier.broken && carrier.body.isValid()) light.position.copy(this.spot(carrier, lamp.at, spot));
      light.intensity = power * lamp.level;
      lit += power * lamp.level;
      all += power;
    }
    for (const prop of this.props) if (!prop.broken) for (const m of prop.glows) {
      const lamp = /panel|shade|bulb|light/.test(m.name), own = this.lamps.find((l) => l.carrier === prop)?.level;
      m.emissiveIntensity = (m.userData.glow as number) * (this.fused ? 0 : lamp ? own ?? (this.mains ? 1 : 0) : 1);
    }
    scene.environmentIntensity = 0.16 + 0.84 * (all ? lit / all : 1);
    if (this.fused && lit < 1) {
      // Emergency light, turning slowly, and just enough glow around the player to see their hands.
      const [alarm, near] = lights.points, { width, depth, height } = this.plan.size;
      alarm.color.set(0xff1a10);
      alarm.distance = 12;
      alarm.position.set(width * 0.38 * Math.sin(this.time * 2.4), height - 0.35, depth * 0.38 * Math.cos(this.time * 2.4));
      alarm.intensity = 13;
      if (near) { near.color.set(0xffd9b0); near.distance = 5; near.intensity = 1.6; near.position.copy(sound.ears); }
    }
  }

  // ---- damage

  /** A spot on a thing, in the room. */
  private spot(prop: Prop, local: Vector3, out = new Vector3()) {
    const p = prop.body.translation(), q = prop.body.rotation();
    return out.copy(local).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w)).add(p as Vector3);
  }

  private once(event: Event, at: Vector3): boolean {
    if (this.happened.has(event)) return false;
    this.happened.add(event);
    this.onEvent(event, at);
    return true;
  }

  private grade(item: Item, stage: 1 | 2, at: Vector3) {
    while (item.stage < stage) { item.stage = (item.stage + 1) as 1 | 2; this.onScore(item, item.stage, at); }
  }

  /** The bang, bits and dust of something giving way. */
  private noise(kind: string, at: Vector3, energy: number, pieces: number) {
    const { effects, sound } = this.world, size = Math.min(1, 0.35 + pieces / 14 + energy / 700);
    const away = at.clone().sub(sound.ears).setY(0).normalize().multiplyScalar(0.8).setY(0.6);
    sound.play(`${kind}-break`, at, size, 1.15 - size * 0.25);
    effects.burst(kind, at, away, size * 1.5);
    if (kind !== 'glass') effects.burst('dust', at, new Vector3(0, 0.5, 0), size);
    this.onFeel(energy * 0.6 + pieces * 6, at);
  }

  private broke(item: Item, prop: Prop, at: Vector3, energy: number, first: boolean, pieces: number) {
    const { effects, sound } = this.world, { id, kind, liquid } = prop.type;
    this.noise(kind, at, energy, pieces);
    this.loosen(prop);
    if (first) {
      this.grade(item, 1, at);
      if (id === 'plant') { effects.burst('soil', at, new Vector3(0, 0.6, 0), 1.4); effects.burst('leaf', at, new Vector3(0, 0.9, 0), 1.2); }
      if (liquid) {
        const water = id === 'water-bottle';
        effects.spill(at, at.clone().sub(sound.ears).setY(0).normalize(), water ? 'water' : 'drink');
        if (water) this.puddles.push(at.clone().setY(0));
      }
      if (ELECTRIC.has(id) && !this.fused && this.twist.porcelain !== true) {
        if (/^tv|monitor|laptop/.test(id)) { effects.burst('glass', at, new Vector3(0, 0.6, 0), 1.6); sound.play('glass-break', at, 0.9); }
        effects.burst('spark', at, new Vector3(0, 1, 0));
        effects.arc(prop.body, id === 'server-rack' ? 9 : 3.5);
      }
    }
    if (prop.left < LEAST) this.grade(item, 2, at);
  }

  private struck(prop: Prop, at: Vector3, way: Vector3, energy: number) {
    const leaf = this.leaves.find((l) => l.prop === prop);
    // A hard knock throws a cupboard open.
    if (leaf?.works && !leaf.locked && !leaf.open && energy > 60) { leaf.open = true; this.drive(leaf, leaf.far); }
    this.reactions.get(prop)?.(at, way, energy);
  }

  private bare(at: Vector3) { return this.shell.panels.some((p) => p.broken && p.gap(at) === 0 && !p.covers(at)); }
  /** How far behind its face the wall is at a spot: brick shows where the covering has gone. */
  depth(at: Vector3) { return this.bare(at) ? 0.021 : 0; }

  private spreading = false;
  private plaster(pane: Pane, at: Vector3, energy: number, pieces: number) {
    const { marks } = this.world, { kind } = pane;
    marks.prune((m) => pane.gap(m) > 0 || pane.covers(m));
    if (!this.spreading) {
      this.noise(kind, at, energy * 0.7, pieces);
      this.onWall(at, pieces);
      this.spreading = true;
      const reach = 0.24 * Math.min(2, Math.sqrt(energy / 90));
      for (const next of this.shell.panels) if (next !== pane && next.gap(at) < reach) next.spread(at, new Vector3(), energy * 0.8);
      this.spreading = false;
    }
  }

  // ---- things that do something of their own

  private reactions = new Map<Prop, (at: Vector3, way: Vector3, energy: number) => void>();

  private act(id: string, prop: Prop) {
    const { effects, sound, physics } = this.world, { reactions, steps, frames } = this;
    if (CLOCKS[id]) this.clock(prop, ...CLOCKS[id]);
    if (id === 'fuse-box') reactions.set(prop, (at, _, energy) => {
      if (energy < 35 || this.fused) return;
      this.blow(at);
      effects.arc(prop.body, 5);
    });
    if (id === 'extinguisher') {
      let left = 0;
      reactions.set(prop, (at, way, energy) => {
        if (energy <= 20 || !this.once('rocket', at)) return;
        left = 4.2;
        sound.hiss(prop.body, left);
        // The blow knocks it over; standing up it would only press itself into the floor.
        const { body } = prop, push = way.clone().setY(0);
        if (push.length() < 0.1) push.randomDirection().setY(0);
        body.applyImpulseAtPoint(push.setLength(body.mass() * 2.4).setY(body.mass() * 1.6), this.spot(prop, new Vector3(0, 0.6, 0)), true);
      });
      const kick = new Vector3();
      steps.push((h) => {
        if (left <= 0 || !prop.body.isValid()) return;
        left -= h;
        const { body } = prop, q = body.rotation(), up = UP.clone().applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w)), v = body.linvel(), fast = Math.hypot(v.x, v.y, v.z), power = Math.min(1, left / 0.8);
        physics.sent.set(body.handle, 'Extinguisher');
        if (Math.random() < h * 5) kick.randomDirection();
        if (fast < 8.5) body.applyImpulse(up.clone().multiplyScalar(-body.mass() * (up.y > 0.7 ? 4 : 34) * h * power), true);
        body.applyTorqueImpulse(kick.clone().multiplyScalar(body.mass() * 1.3 * h), true);
        effects.jet('foam', this.spot(prop, new Vector3(0, 0.62, 0)), up.multiplyScalar(3.4).add(v as Vector3), h * 75);
      });
    }
    if (id === 'robot-vacuum') {
      let heading = Math.random() * 6.3, stuck = 0, turning = 0;
      const { body } = prop;
      steps.push((h) => {
        if (prop.broken || this.fused || !body.isValid()) return;
        const q = body.rotation(), r = new Quaternion(q.x, q.y, q.z, q.w), v = body.linvel(), front = FRONT.clone().applyQuaternion(r);
        if (UP.clone().applyQuaternion(r).y < 0.9 || body.translation().y > 0.2) return;
        const off = Math.atan2(Math.sin(heading - Math.atan2(front.x, front.z)), Math.cos(heading - Math.atan2(front.x, front.z)));
        turning = Math.abs(off) > 0.12 ? 1 : 0;
        stuck = !turning && Math.hypot(v.x, v.z) < 0.09 ? stuck + h : 0;
        if (stuck > 0.35) { heading += 1.4 + Math.random() * 2.2; stuck = 0; }
        const pace = turning ? 0 : 0.36;
        body.setLinvel({ x: v.x + (front.x * pace - v.x) * 0.25, y: v.y, z: v.z + (front.z * pace - v.z) * 0.25 }, true);
        body.setAngvel({ x: 0, y: Math.max(-1.8, Math.min(1.8, off * 5)), z: 0 }, true);
      });
    }
    if (id === 'printer') {
      let left = 0;
      reactions.set(prop, (_, __, energy) => { if (energy > 25 && !this.fused) left = Math.max(left, 1.6); });
      frames.push((dt) => {
        if (left <= 0 || !prop.body.isValid()) return;
        left -= dt;
        if (Math.random() < dt * 22) effects.jet('paper', this.spot(prop, new Vector3(-0.03, 0.42, 0.2)), new Vector3((Math.random() - 0.5) * 1.6, 3.4, (Math.random() - 0.5) * 1.6), 1);
      });
    }
  }

  /** The fuses go: sparks, darkness and an emergency light. */
  private blow(at: Vector3) {
    if (this.fused) return;
    this.fused = true;
    this.world.effects.burst('spark', at, new Vector3(0, 0.4, 0), 2.4);
    this.world.sound.play('spark-break', at, 1);
    this.world.sound.thump(at, 1);
    this.once('blackout', at);
  }

  private clock(prop: Prop, at: [number, number, number], length: number) {
    const ink = new MeshStandardMaterial({ color: 0x14110d, roughness: 0.5 }), now = new Date();
    const hands = ([[0.62, 0.011], [1, 0.007], [0.95, 0.003]] as const).map(([share, wide], i) => {
      const hand = new Mesh(new BoxGeometry(wide, length * share, 0.0015).translate(0, length * share * 0.44, 0), ink);
      hand.position.set(at[0], at[1], at[2] + i * 0.002);
      prop.object.add(hand);
      return hand;
    });
    this.frames.push(() => {
      if (prop.broken) return;
      const s = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + Math.floor(this.time);
      [s / 43200, s / 3600, s / 60].forEach((turns, i) => { hands[i].rotation.z = -turns * Math.PI * 2; });
    });
    this.reactions.set(prop, (where, _, energy) => { if (energy > 15) this.once('clock', where); });
  }

  // ---- running

  step(h: number) {
    for (const f of this.steps) f(h);
    // Loose wires near a puddle find it.
    if (this.puddles.length && !this.fused && Math.random() < h * 7) {
      const wire = this.world.effects.live(), pool = wire && this.puddles.find((p) => Math.hypot(p.x - wire.x, p.z - wire.z) < 1.7 && wire.y < 1.2);
      if (pool) { this.once('short', pool); this.blow(pool.clone().setY(0.05)); }
    }
  }

  update(dt: number) {
    this.time += dt;
    this.dim(dt);
    for (const f of this.frames) f(dt);
    const { exit } = this.shell;
    if (!exit || !this.rising) return;
    this.rising = Math.min(1, this.rising + dt / 1.3);
    exit.shutter.mesh.position.y = this.rising ** 2 * 2.1;
    (exit.light.color as Color).setRGB(3.2, 2.9, 2.4).multiplyScalar(this.rising);
    exit.sign.color.setScalar(0.3 + 1.6 * this.rising);
  }

  // ---- the cannon

  private balls: { mesh: Mesh; body?: RigidBody }[] = [];
  private shots = 0;
  /** Fires a bowling ball. The oldest one makes room when there are too many. */
  fire(from: Vector3, along: Vector3) {
    const { physics, sound, effects } = this.world, slot = this.shots++ % 12;
    void loadModel('bowling-ball').then(({ model }) => {
      if (!this.group.parent) return;
      const old = this.balls[slot];
      if (old?.body?.isValid()) physics.remove(old.body);
      if (old) this.group.remove(old.mesh);
      const mesh = model.clone() as unknown as Mesh;
      mesh.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      this.group.add(mesh);
      const v = along.clone().multiplyScalar(19);
      const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(from.x, from.y, from.z).setLinvel(v.x, v.y, v.z).setCcdEnabled(true).setAngularDamping(0.25));
      const collider = physics.world.createCollider(RAPIER.ColliderDesc.ball(0.108).setMass(6).setFriction(0.3).setRestitution(this.twist.bounce ?? 0.12).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(300), body);
      physics.targets.set(collider.handle, { kind: 'stone', body, hit: () => false });
      physics.sent.set(body.handle, 'Cannon');
      physics.add({ body, debris: false, place: (m) => m.decompose(mesh.position, mesh.quaternion, mesh.scale) });
      this.balls[slot] = { mesh, body };
      sound.thump(from, 1);
      sound.play('metal', from, 0.8, 0.5);
      effects.jet('foam', from, along.clone().multiplyScalar(2.6), 7);
    });
  }

  /** Whether the player has walked out through the open door. */
  left(at: { x: number; z: number }) { const e = this.shell.exit; return !!e && this.rising > 0.5 && Math.hypot(at.x - e.end.x, at.z - e.end.z) < 0.75; }

  /** Body the player could use or pick up; for hints on screen. */
  hint(body: RigidBody | undefined): string {
    const leaf = body && this.leaves.find((l) => l.works && l.prop.body === body);
    return leaf ? (leaf.locked ? 'Locked' : leaf.open ? 'Close' : 'Open') : '';
  }
}
