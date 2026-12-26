import type { Collider, KinematicCharacterController, RigidBody } from '@dimforge/rapier3d-simd-compat';
import { type PerspectiveCamera, Vector3 } from 'three';
import { type Physics, RAPIER } from './physics.ts';

const RADIUS = 0.28, STAND = 1.75, CROUCH = 1.05;

/** What the player wants to do. Filled in by the keyboard and mouse, or by the touch controls. */
export type Intent = { x: number; z: number; run: boolean; jump: boolean; crouch: boolean };

export class Player {
  body!: RigidBody;
  collider!: Collider;
  yaw = 0;
  pitch = 0;
  intent: Intent = { x: 0, z: 0, run: false, jump: false, crouch: false };
  speed = 0;
  grounded = false;
  /** Stands still and looks straight on, while shown from outside. */
  still = false;
  /** How well the feet hold; ice is about 0.15. */
  hold = 1;
  /** Set while the way out is open, so the player can walk through it. */
  exit?: { min: Vector3; max: Vector3 };
  private controller?: KinematicCharacterController;
  private physics: Physics;
  private velocity = new Vector3();
  private height = STAND;
  private eye = new Vector3();
  private bob = 0;

  constructor(physics: Physics) { this.physics = physics; }

  /** Puts the player into a freshly built room. */
  enter(at: Vector3, yaw: number) {
    const { physics } = this;
    this.height = STAND;
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.08;
    this.exit = undefined;
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + STAND / 2, at.z));
    // The controller does all blocking and shoving. A solid capsule would crush shards into the floor.
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(STAND / 2 - RADIUS, RADIUS).setCollisionGroups(0), this.body);
    if (this.controller) physics.world.removeCharacterController(this.controller);
    this.controller = physics.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.32, 0.15, true);
    this.controller.enableSnapToGround(0.25);
    this.controller.setMaxSlopeClimbAngle(0.9);
    this.eye.set(at.x, at.y + STAND - 0.12, at.z);
  }

  look(dx: number, dy: number) {
    if (this.still) return;
    this.yaw -= dx;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy));
  }

  /** Shards and other light bits never block the player. */
  private solid = (c: Collider) => { const b = c.parent(); return c !== this.collider && !(b?.isDynamic() && b.mass() < 1.2); };

  step(h: number) {
    const { controller } = this;
    if (h === 0 || !controller || this.still) return;
    const { x, z, run, crouch } = this.intent;
    this.resize(crouch);
    const length = Math.max(1, Math.hypot(x, z));
    const pace = this.height < STAND ? 1.6 : run ? 5.2 : 3.2;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wantX = ((x * cos + z * sin) / length) * pace, wantZ = ((z * cos - x * sin) / length) * pace;
    const grip = 1 - Math.exp(-h * (this.grounded ? 14 * this.hold : 3));
    this.velocity.x += (wantX - this.velocity.x) * grip;
    this.velocity.z += (wantZ - this.velocity.z) * grip;
    if (this.grounded) this.velocity.y = this.intent.jump ? 4.4 : -0.5;
    else this.velocity.y += Math.max(-9.81, Math.min(-2.6, this.physics.world.gravity.y)) * h; // feet stay out of a gravity pulse
    controller.computeColliderMovement(this.collider, { x: this.velocity.x * h, y: this.velocity.y * h, z: this.velocity.z * h },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.solid);
    const move = controller.computedMovement(), p = this.body.translation();
    this.grounded = controller.computedGrounded();
    if (this.velocity.y > 0 && move.y < this.velocity.y * h * 0.5) this.velocity.y = 0;
    this.speed = Math.hypot(move.x, move.z) / h;
    const to = new Vector3(p.x + move.x, p.y + move.y, p.z + move.z), { room } = this.physics, way = this.exit;
    // An open window must not let the player climb out.
    if (room && !(way && to.x > way.min.x && to.x < way.max.x && to.z > way.min.z && to.z < way.max.z)) {
      to.x = Math.max(room.min.x + RADIUS, Math.min(room.max.x - RADIUS, to.x));
      to.z = Math.max(room.min.z + RADIUS, Math.min(room.max.z - RADIUS, to.z));
    }
    this.body.setNextKinematicTranslation(to);
    this.shove(controller, wantX, wantZ, pace);
  }

  /** Pushes loose things along the floor. The engine's own version also presses down and can fire light objects through it. */
  private shove(controller: KinematicCharacterController, x: number, z: number, pace: number) {
    if ((x === 0 && z === 0) || this.physics.frozen) return;
    for (let i = 0; i < controller.numComputedCollisions(); i++) {
      const hit = controller.computedCollision(i), body = hit?.collider?.parent();
      if (!hit || !body?.isDynamic()) continue;
      const v = body.linvel(), missing = pace * 0.7 - (v.x * x + v.z * z) / pace;
      if (missing <= 0) continue;
      const push = (Math.min(body.mass(), 14) * missing * 0.4) / pace;
      body.applyImpulseAtPoint({ x: x * push, y: 0, z: z * push }, hit.witness1, true);
    }
  }

  private resize(crouch: boolean) {
    const wanted = crouch ? CROUCH : STAND;
    if (wanted === this.height) return;
    const p = this.body.translation(), shift = (wanted - this.height) / 2;
    if (!crouch) {
      const up = this.physics.world.castShape({ x: p.x, y: p.y, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 1, z: 0 },
        new RAPIER.Ball(RADIUS * 0.9), 0, STAND - CROUCH + this.height / 2 - RADIUS, true, undefined, undefined, this.collider, undefined, this.solid);
      if (up) return;
    }
    this.height = wanted;
    this.collider.setHalfHeight(wanted / 2 - RADIUS);
    this.body.setTranslation({ x: p.x, y: p.y + shift, z: p.z }, true);
  }

  view(camera: PerspectiveCamera, dt: number) {
    const p = this.body.translation();
    if (this.grounded) this.bob += this.speed * dt * 2.1;
    const y = p.y + this.height / 2 - 0.12 + Math.sin(this.bob * 2) * 0.012 * Math.min(1, this.speed / 3);
    this.eye.x += (p.x - this.eye.x) * (1 - Math.exp(-dt * 40));
    this.eye.z += (p.z - this.eye.z) * (1 - Math.exp(-dt * 40));
    this.eye.y += (y - this.eye.y) * (1 - Math.exp(-dt * 18));
    camera.position.copy(this.eye);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  get feet() { return this.body.translation().y - this.height / 2; }
}
