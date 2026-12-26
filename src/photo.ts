import { type PerspectiveCamera, Vector3 } from 'three';
import type { Intent } from './player.ts';

type Room = { min: Vector3; max: Vector3 };
const LENS = 50, NEAR = 0.7, FAR = 6, WALL = 0.12; // degrees; metres from the middle of the picture; metres kept from the walls

/** Circles around a stopped moment. */
export class Photo {
  private middle: Vector3;
  private yaw: number;
  private pitch = 0.18;
  private far = 3;
  private room: Room;
  private lens: number;

  constructor(camera: PerspectiveCamera, yaw: number, room: Room) {
    this.lens = camera.fov;
    this.room = room;
    this.yaw = yaw + 0.7;
    this.middle = camera.position.clone().add(new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.9)).setY(camera.position.y - 0.5);
  }

  turn(dx: number, dy: number) { this.yaw -= dx; this.pitch = Math.max(-0.5, Math.min(1.45, this.pitch + dy)); }
  zoom(by: number) { this.far = Math.max(NEAR, Math.min(FAR, this.far * by)); }

  frame(dt: number, camera: PerspectiveCamera, { x, z, jump, crouch }: Intent) {
    const { middle, yaw, pitch, far, room } = this, step = dt * 1.8, sin = Math.sin(yaw), cos = Math.cos(yaw);
    middle.x += (x * cos + z * sin) * step;
    middle.z += (z * cos - x * sin) * step;
    middle.y += (Number(jump) - Number(crouch)) * step;
    middle.clamp(room.min, room.max);
    camera.position.set(sin * Math.cos(pitch), Math.sin(pitch), cos * Math.cos(pitch)).multiplyScalar(far).add(middle);
    camera.position.clamp(room.min.clone().addScalar(WALL), room.max.clone().addScalar(-WALL));
    camera.fov = LENS;
    camera.updateProjectionMatrix();
    camera.lookAt(middle);
    camera.updateMatrixWorld();
  }

  end(camera: PerspectiveCamera) { camera.fov = this.lens; camera.updateProjectionMatrix(); }
}
