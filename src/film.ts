import { type PerspectiveCamera, Quaternion, type Scene, Vector3 } from 'three';
import type { Hands } from './tools.ts';
import { Person } from './person.ts';
import { type Physics, RAPIER } from './physics.ts';
import type { Player } from './player.ts';

export type Kind = 'throw' | 'critical';
const UP = new Vector3(0, 1, 0), LENS = 50;
const HOLD = 0.75, LONGEST = 3.2; // seconds on screen after the blow or the landing, and for the whole shot

/** Short slow-motion shots of the player from outside. */
export class Film {
  /** World speed while a shot runs. */
  slow = 1;
  kind?: Kind;
  person?: Person;
  private scene: Scene;
  private physics: Physics;
  private player: Player;
  private hands: Hands;
  private ahead = new Vector3();
  private aim = new Vector3();
  private look = new Vector3();
  private from = new Vector3();
  private side = 1;
  private age = 0;
  private done = 0;
  private landed = false;
  private lens = 72;

  constructor(scene: Scene, physics: Physics, player: Player, hands: Hands) { this.scene = scene; this.physics = physics; this.player = player; this.hands = hands; }

  /** Fetched after the first room, so nobody waits for it. Until then there are no shots. */
  async load(boot: Parameters<typeof Person.load>[1]) { this.person = await Person.load(this.scene, boot); }

  /** Starts a shot of what is about to happen at `at`. Says no when there is nowhere to film from. */
  start(kind: Kind, at: Vector3, camera: PerspectiveCamera): boolean {
    if (!this.person || this.kind) return false;
    const { player, ahead } = this, feet = new Vector3(camera.position.x, player.feet, camera.position.z);
    ahead.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    this.aim.copy(kind === 'critical' ? at : camera.position.clone().addScaledVector(camera.getWorldDirection(new Vector3()), 2.6));
    const spot = this.find(feet, this.aim);
    if (!spot) return false;
    this.from.copy(spot);
    this.look.copy(feet).setY(player.feet + 1.15).lerp(this.aim, 0.35);
    this.lens = camera.fov;
    Object.assign(this, { kind, age: 0, done: 0, landed: false });
    this.person.stand(feet, ahead);
    this.person.show(true, this.hands, camera);
    document.body.classList.add('filmed');
    return true;
  }

  /** Puts the player into the picture just as they stand, or takes them out again. */
  portrait(on: boolean, camera: PerspectiveCamera) {
    if (!this.person) return;
    const { player, ahead, hands } = this;
    if (on) {
      ahead.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      this.person.stand(new Vector3(camera.position.x, player.feet, camera.position.z), ahead);
    }
    this.person.show(on, hands, camera);
    if (on) this.person.pose(camera, hands, ahead, camera.position.clone().addScaledVector(camera.getWorldDirection(new Vector3()), 3));
  }

  stop(camera: PerspectiveCamera) {
    if (!this.kind) return;
    this.kind = undefined;
    this.slow = 1;
    this.person!.show(false, this.hands, camera);
    camera.fov = this.lens;
    camera.updateProjectionMatrix();
    document.body.classList.remove('filmed');
  }

  /** The blow has landed, or the player wants to get on with it. */
  land(skip = false) { if (skip && this.landed) this.done = HOLD; this.landed = true; }

  /** Looks for a place in the room that sees both the player and the target. */
  private find(feet: Vector3, aim: Vector3): Vector3 | undefined {
    const { world, room } = this.physics;
    if (!room) return;
    const chest = feet.clone().setY(feet.y + 1.25), head = feet.clone().setY(feet.y + 1.6), knees = feet.clone().setY(feet.y + 0.6);
    const sees = (from: Vector3, to: Vector3) => {
      const way = to.clone().sub(from), far = way.length(), hit = world.castRay(new RAPIER.Ray(from, way.divideScalar(far)), far, true, undefined, undefined, this.player.collider);
      return hit ? hit.timeOfImpact / far : 1;
    };
    let best = 0.9, found: Vector3 | undefined;
    for (const turn of [0.95, 1.35, 1.8, 2.2]) for (const side of [1, -1]) for (const [far, high] of [[2.5, 1.35], [2.1, 1.75], [1.8, 1.1], [3.1, 1.6]]) {
      const at = this.ahead.clone().applyAxisAngle(UP, turn * side).multiplyScalar(far).add(feet).setY(feet.y + high);
      const x = Math.max(room.min.x + 0.22, Math.min(room.max.x - 0.22, at.x)), z = Math.max(room.min.z + 0.22, Math.min(room.max.z - 0.22, at.z)), off = Math.hypot(x - at.x, z - at.z);
      at.set(x, at.y, z);
      if (Math.hypot(x - feet.x, z - feet.z) < 1.35 || world.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(0.16), undefined, undefined, this.player.collider)) continue;
      const near = aim.clone().addScaledVector(aim.clone().sub(at).normalize(), -0.25);
      const score = sees(at, chest) * 1.2 + sees(at, head) + sees(at, knees) * 0.5 + sees(at, near) * 0.9 - off * 0.35 - Math.abs(turn - 1.35) * 0.25 + Math.random() * 0.2;
      if (score > best) { best = score; found = at; this.side = side; }
    }
    return found;
  }

  /** After the hands have been placed: bends the body to them, then moves the camera outside. Returns false once the shot is over. */
  frame(dt: number, camera: PerspectiveCamera): boolean {
    const { kind, hands, person, aim, look } = this;
    if (!kind) return false;
    this.age += dt;
    const flying = kind === 'throw' && !hands.held ? hands.flying : undefined, chest = new Vector3(camera.position.x, this.player.feet + 1.2, camera.position.z);
    if (flying) {
      const p = flying.worldCom();
      aim.set(p.x, p.y, p.z);
    } else if (kind === 'throw' && !hands.held) this.landed = true;
    if (kind === 'critical' && hands.phase !== 'strike') this.landed = true;
    if (this.landed) this.done += dt;
    this.slow = this.landed ? 0.24 : kind === 'critical' ? 0.3 : flying ? 0.5 : 0.34;
    person!.pose(camera, hands, this.ahead, kind === 'throw' && hands.held ? chest.clone().addScaledVector(this.ahead, 3) : aim);
    // A slow drift around the player, following what flies off.
    const share = flying ? 0.62 : kind === 'throw' && hands.held ? 0.12 : 0.4, ease = 1 - Math.exp(-dt * 5);
    look.lerp(chest.setY(chest.y + (kind === 'throw' && !flying ? 0.22 : -0.05)).lerp(aim, share), ease);
    const middle = new Vector3(camera.position.x, this.from.y, camera.position.z), swing = new Quaternion().setFromAxisAngle(UP, this.side * this.age * 0.07);
    camera.position.copy(this.from).sub(middle).applyQuaternion(swing).multiplyScalar(1 - Math.min(0.1, this.age * 0.04)).add(middle);
    camera.fov = LENS;
    camera.updateProjectionMatrix();
    camera.up.copy(UP);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    return this.done < HOLD && this.age < LONGEST;
  }
}
