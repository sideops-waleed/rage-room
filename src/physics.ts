import type RapierModule from '@dimforge/rapier3d-simd-compat';
import type { Collider, EventQueue, RigidBody, World } from '@dimforge/rapier3d-simd-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';

export let RAPIER: typeof RapierModule;

// A tiny module that uses one SIMD instruction: old browsers reject it and get the standard build.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export async function loadPhysics() {
  RAPIER = WebAssembly.validate(SIMD_PROBE)
    ? (await import('@dimforge/rapier3d-simd-compat')).default
    : (await import('@dimforge/rapier3d-compat')).default as unknown as typeof RapierModule;
  await RAPIER.init();
}

/** The plane an edge travels in, for tools that split rather than smash. */
export type Cut = { normal: Vector3 };

/** Anything that can be struck. */
export interface Target {
  kind: string;
  body: RigidBody;
  hit(point: Vector3, direction: Vector3, energy: number, cut?: Cut): boolean;
  /** Opens, closes or switches it. Returns false if it no longer works. */
  use?(): boolean;
}

/** A hole in a wall. `min` and `max` reach from the room's face out through the wall. */
export type Opening = { min: Vector3; max: Vector3 };

/** A moving body and the drawing it carries. */
export interface Mover {
  body: RigidBody;
  /** Small loose debris may be frozen into scenery when there is too much of it. */
  debris: boolean;
  place(matrix: Matrix4): void;
}

type Tracked = Mover & { from: Float32Array; to: Float32Array; still: boolean };
export type Impact = { point: Vector3; energy: number; kinds: string[] };

export const STEP = 1 / 60;
const STILL = { x: 0, y: 0, z: 0 };
const pos = new Vector3(), pos2 = new Vector3(), rot = new Quaternion(), rot2 = new Quaternion(), one = new Vector3(1, 1, 1), matrix = new Matrix4();

export class Physics {
  world: World;
  events: EventQueue;
  targets = new Map<number, Target>();
  movers = new Map<number, Tracked>();
  maxBodies = 420;
  /** Above 1, everything breaks more easily. */
  frail = 1;
  timeScale = 1;
  /** Inside corners of the room. Nothing may leave it except through an opening. */
  room?: { min: Vector3; max: Vector3; floor: string; openings: Opening[] };
  /** What is doing the damage right now, for the bill. */
  by = '';
  /** Bodies the player threw or knocked flying, and what with. */
  sent = new Map<number, string>();
  onLost: (body: RigidBody) => void = () => {};
  onImpact: (impact: Impact) => void = () => {};
  /** What the player holds; it keeps moving while time stands still. */
  carried?: RigidBody;
  private kept?: { speeds: Map<number, { v: Vector3; w: Vector3 }>; blows: (() => void)[] };
  private pending = 0;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.events = new RAPIER.EventQueue(true);
  }

  get frozen() { return !!this.kept; }
  /** Stops everything where it is. Speeds are kept and blows wait until time runs on, and then all land at once. */
  freeze(on: boolean) {
    if (on === this.frozen) return;
    if (on) { this.kept = { speeds: new Map(), blows: [] }; this.halt(true); return; }
    const { speeds, blows } = this.kept!;
    this.kept = undefined;
    for (const { body } of this.movers.values()) {
      if (!body.isValid() || !body.isDynamic()) continue;
      const kept = speeds.get(body.handle);
      if (kept) { body.setLinvel(kept.v.clampLength(0, 22), true); body.setAngvel(kept.w.clampLength(0, 20), true); }
      body.wakeUp();
    }
    for (const blow of blows) blow();
  }
  /** Takes the speed out of every body. `keep` adds it to what is given back later. */
  private halt(keep: boolean) {
    for (const { body } of this.movers.values()) {
      if (!body.isDynamic() || body === this.carried) continue;
      const v = body.linvel(), w = body.angvel();
      if (v.x === 0 && v.y === 0 && v.z === 0 && w.x === 0 && w.y === 0 && w.z === 0) continue;
      if (keep) {
        const { speeds } = this.kept!, own = speeds.get(body.handle) ?? { v: new Vector3(), w: new Vector3() };
        own.v.add(v as Vector3);
        own.w.add(w as Vector3);
        speeds.set(body.handle, own);
      }
      body.setLinvel(STILL, false);
      body.setAngvel(STILL, false);
    }
  }
  /** A blow by the player. Returns whether something broke, which has to wait while time stands still. */
  strike(target: Target, point: Vector3, direction: Vector3, energy: number, cut?: Cut): boolean {
    if (!this.kept) return target.hit(point, direction, energy, cut);
    const { by } = this;
    this.kept.blows.push(() => { if (target.body?.isValid()) { this.by = by; target.hit(point, direction, energy * 1.4, cut); } });
    return false;
  }

  /** Empties the world for the next room. Nothing may hold on to an old body after this. */
  reset() {
    this.targets.clear();
    this.movers.clear();
    this.sent.clear();
    this.carried = this.kept = undefined;
    this.by = '';
    this.room = undefined;
    this.pending = 0;
    const { world } = this, bodies: RigidBody[] = [], loose: Collider[] = [];
    world.forEachRigidBody((b) => bodies.push(b));
    bodies.forEach((b) => world.removeRigidBody(b));
    world.forEachCollider((c) => loose.push(c));
    loose.forEach((c) => world.removeCollider(c, false));
  }

  add(mover: Mover) {
    const state = new Float32Array(7);
    read(mover.body, state);
    const tracked = { ...mover, from: state, to: state.slice(), still: false };
    this.movers.set(mover.body.handle, tracked);
    draw(tracked, 1);
  }

  /** Lets everything come to rest before the player arrives. Nothing breaks meanwhile. */
  settle(steps: number) {
    this.world.timestep = STEP;
    for (let i = 0; i < steps; i++) this.world.step(this.events);
    this.events.drainContactForceEvents(() => {});
    for (const m of this.movers.values()) { read(m.body, m.to); m.from.set(m.to); draw(m, 1); }
  }

  remove(body: RigidBody) {
    this.movers.delete(body.handle);
    for (let i = 0; i < body.numColliders(); i++) this.targets.delete(body.collider(i).handle);
    this.world.removeRigidBody(body);
  }

  /** Runs fixed steps. Slow motion makes each step smaller, so movement stays smooth. */
  update(dt: number, beforeStep: (h: number) => void) {
    this.pending += Math.min(dt, 0.05);
    while (this.pending >= STEP) {
      this.pending -= STEP;
      if (this.timeScale === 0) continue;
      this.world.timestep = STEP * this.timeScale;
      beforeStep(this.world.timestep);
      const { gravity } = this.world;
      if (this.kept) { this.halt(true); this.world.gravity = STILL; }
      this.world.step(this.events);
      if (this.kept) { this.halt(false); this.world.gravity = gravity; this.events.drainContactForceEvents(() => {}); }
      for (const m of this.movers.values()) {
        const asleep = m.body.isSleeping();
        if (asleep && m.still) continue;
        if (!asleep && m.body.isDynamic() && !this.contain(m.body)) continue;
        m.from.set(m.to);
        read(m.body, m.to);
        m.still = asleep;
        if (asleep) this.sent.delete(m.body.handle);
      }
      this.collisions();
    }
    const blend = this.pending / STEP;
    for (const m of this.movers.values()) if (!m.still || m.from[0] !== m.to[0] || m.from[1] !== m.to[1] || m.from[2] !== m.to[2]) draw(m, blend);
    this.limitDebris();
  }

  /** Heavy furniture can press a tiny shard into the floor or a wall. This puts it back on the surface. Returns false if the body has left the room for good. */
  private contain(body: RigidBody): boolean {
    if (!this.room) return true;
    const { min, max } = this.room, c = body.worldCom();
    const x = Math.min(max.x, Math.max(min.x, c.x)) - c.x, y = Math.min(max.y, Math.max(min.y, c.y)) - c.y, z = Math.min(max.z, Math.max(min.z, c.z)) - c.z;
    if (x === 0 && y === 0 && z === 0) return true;
    const out = this.room.openings.find((o) => c.x > o.min.x && c.x < o.max.x && c.z > o.min.z && c.z < o.max.z && c.y < o.max.y);
    if (out) {
      // Thrown out of the window: gone once it has dropped well below the sill.
      if (c.y < out.min.y - 2.5) { this.onLost(body); this.movers.get(body.handle)?.place(matrix.makeScale(0, 0, 0)); this.remove(body); return false; }
      return true;
    }
    const p = body.translation(), v = body.linvel();
    body.setTranslation({ x: p.x + x, y: p.y + y, z: p.z + z }, false);
    body.setLinvel({ x: x === 0 ? v.x : 0, y: y === 0 ? v.y : 0, z: z === 0 ? v.z : 0 }, false);
    return true;
  }

  private collisions() {
    const hits: { a: number; b: number; force: number }[] = [];
    this.events.drainContactForceEvents((e) => { hits.push({ a: e.collider1(), b: e.collider2(), force: e.maxForceMagnitude() }); });
    hits.sort((x, y) => y.force - x.force);
    for (const { a, b, force } of hits.slice(0, 24)) {
      const ca = this.world.getCollider(a), cb = this.world.getCollider(b);
      if (!ca || !cb) continue;
      const ma = bodyMass(ca), mb = bodyMass(cb);
      const mass = ma && mb ? (ma * mb) / (ma + mb) : ma || mb;
      const energy = (force * this.world.timestep) ** 2 / (2 * (mass || 1));
      const point = contactPoint(this.world, ca, cb);
      if (!point || energy < 0.01) continue;
      const ta = this.targets.get(a), tb = this.targets.get(b);
      this.onImpact({ point, energy, kinds: [ta?.kind, tb?.kind].filter((k) => k !== undefined) });
      if (energy < 0.4) continue;
      const down = new Vector3(0, 0, 0), pa = ca.parent()?.handle ?? -1, pb = cb.parent()?.handle ?? -1;
      this.by = this.sent.get(pa) ?? this.sent.get(pb) ?? 'Knock-on';
      ta?.hit(point, down, energy * hidden(ta));
      if (this.world.getCollider(b)) tb?.hit(point, down, energy * hidden(tb));
    }
  }

  /** Old settled shards stop being simulated but stay where they lie. When far too many are about, nearly still ones go too. */
  private limitDebris() {
    let extra = this.movers.size - this.maxBodies;
    if (extra <= 0) return;
    const crowded = extra > this.maxBodies * 0.25;
    const slow = (b: RigidBody) => { const v = b.linvel(); return Math.hypot(v.x, v.y, v.z) < 0.15; };
    for (const m of this.movers.values()) {
      if (extra <= 0) break;
      if (m.debris && (m.body.isSleeping() || (crowded && slow(m.body)))) { this.remove(m.body); extra--; }
    }
  }
}

function read(body: RigidBody, into: Float32Array) {
  const p = body.translation(), q = body.rotation();
  into[0] = p.x; into[1] = p.y; into[2] = p.z; into[3] = q.x; into[4] = q.y; into[5] = q.z; into[6] = q.w;
}

function draw(m: Tracked, blend: number) {
  pos.fromArray(m.from).lerp(pos2.fromArray(m.to), blend);
  rot.fromArray(m.from, 3).slerp(rot2.fromArray(m.to, 3), blend);
  m.place(matrix.compose(pos, rot, one));
}

/** The solver spreads a landing over several steps, so less than half of its energy shows. Brittle things need all of it, and shatter at the peak. */
const hidden = (t: Target) => (t.kind === 'glass' || t.kind === 'ceramic' ? 4 : 1);
const bodyMass = (c: Collider) => { const b = c.parent(); return b && b.isDynamic() ? b.mass() : 0; };

function contactPoint(world: World, a: Collider, b: Collider): Vector3 | undefined {
  let found: Vector3 | undefined;
  world.contactPair(a, b, (m) => {
    if (!found && m.numSolverContacts() > 0) { const p = m.solverContactPoint(0); if (p) found = new Vector3(p.x, p.y, p.z); }
  });
  return found;
}
