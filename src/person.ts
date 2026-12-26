import { BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, type Object3D, type PerspectiveCamera, Quaternion, type Scene, Skeleton, SkinnedMesh, Bone, Vector3 } from 'three';
import { loadModel, loadSurface } from './assets.ts';
import { BONES, joint, weights } from './skeleton.ts';
import { frame, type Hands } from './tools.ts';

const UP = new Vector3(0, 1, 0), clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const v = (a: readonly number[]) => new Vector3(a[0], a[1], a[2]);
const length = (from: Parameters<typeof joint>[0], to: Parameters<typeof joint>[0]) => v(joint(from)).distanceTo(v(joint(to)));
const UPPER = length('shoulder', 'elbow'), FORE = length('elbow', 'wrist'), THIGH = length('hip', 'knee'), SHIN = length('knee', 'ankle');
const SPINE = 0.47, WAIST = 0.16; // pelvis to shoulders, and pelvis to waist
const ANKLE = new Vector3(0, 0.105, 0.045); // in boot space
const BEHIND = new Vector3(0, 0, 1), AHEAD = new Vector3(0, 0, -1), RIGHT = new Vector3(1, 0, 0);

/** Where a bone lies and which way it is rolled. */
const lie = (from: Vector3, to: Vector3, edge: Vector3, stretch = 1) => new Matrix4().compose(from, frame(to.clone().sub(from), edge), new Vector3(1, stretch, 1));
/** Bends a two-part limb so its end lands on `to`, or as near as it reaches. The middle joint points towards `pole`. */
function bend(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3) {
  const line = to.clone().sub(from), far = clamp(line.length(), Math.abs(a - b) + 0.02, (a + b) * 0.998);
  line.normalize();
  const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize(), along = (a * a - b * b + far * far) / (2 * far);
  return { middle: from.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along))), hinge: out.cross(line), end: from.clone().addScaledVector(line, far) };
}

/** The player seen from outside: work overalls, gloves and a closed helmet. Holds the same tool, in the same place, as the hands on screen. */
export class Person {
  group = new Group();
  /** Tool and gloves hang on this while the person is shown; it stands where the player's eyes are. */
  rig = new Group();
  private bones: Bone[] = BONES.map(() => new Bone());
  private rest: Matrix4[];
  private head = new Group();
  private boots: Object3D[];
  private feet = [new Vector3(), new Vector3()];

  static async load(scene: Scene, boot: Mesh) {
    const [{ model }, denim, leather] = await Promise.all([loadModel('person'), loadSurface('denim_fabric'), loadSurface('brown_leather')]);
    return new Person(scene, model, boot, {
      overalls: new MeshStandardMaterial({ ...denim, color: 0x99a3ba, envMapIntensity: 1.9 }), gear: new MeshStandardMaterial({ ...leather, color: 0x4a3f38 }),
      helmet: new MeshStandardMaterial({ color: 0xd8461f, roughness: 0.28 }), visor: new MeshStandardMaterial({ color: 0x07080a, roughness: 0.06, metalness: 0.4, envMapIntensity: 1.6 }),
    });
  }

  private constructor(scene: Scene, model: Group, boot: Mesh, looks: Record<string, MeshStandardMaterial>) {
    this.rest = BONES.map(({ from, to, side }) => {
      const a = v(joint(from, side)), b = v(joint(to, side)), way = b.clone().sub(a).normalize();
      return lie(a, b, !side ? RIGHT : new Vector3().crossVectors(from === 'hip' || from === 'knee' ? AHEAD : BEHIND, way));
    });
    const skeleton = new Skeleton(this.bones, this.rest.map((m) => m.clone().invert()));
    for (const name of ['overalls', 'gear']) {
      const { geometry } = model.getObjectByName(name) as Mesh, at = geometry.attributes.position, index = new Uint16Array(at.count * 4), share = new Float32Array(at.count * 4);
      for (let i = 0; i < at.count; i++) { const w = weights(at.getX(i), at.getY(i), at.getZ(i)); index.set(w.bone, i * 4); share.set(w.share, i * 4); }
      geometry.setAttribute('skinIndex', new BufferAttribute(index, 4));
      geometry.setAttribute('skinWeight', new BufferAttribute(share, 4));
      const skin = new SkinnedMesh(geometry, looks[name]);
      skin.bind(skeleton, new Matrix4());
      this.group.add(skin);
    }
    for (const name of ['helmet', 'visor']) { const m = model.getObjectByName(name) as Mesh; m.material = looks[name]; this.head.add(m); }
    this.head.scale.setScalar(0.93);
    this.boots = [1, -1].map(() => boot.clone());
    this.group.add(this.head, ...this.boots);
    this.rig.matrixAutoUpdate = false;
    this.group.traverse((o) => { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; });
    this.group.visible = false;
    scene.add(this.group, this.rig);
  }

  /** Puts both feet down where the player stands, the left one leading towards `ahead`. */
  stand(floor: Vector3, ahead: Vector3, stride = 0.2) {
    const right = new Vector3().crossVectors(ahead, UP);
    this.feet[0].copy(floor).addScaledVector(ahead, -stride - 0.04).addScaledVector(right, 0.15);
    this.feet[1].copy(floor).addScaledVector(ahead, stride + 0.06).addScaledVector(right, -0.13);
  }

  /** Bends the body to fit the hands. `ahead` is level, `look` a point the helmet faces. */
  pose(camera: PerspectiveCamera, hands: Hands, ahead: Vector3, look: Vector3) {
    const { rig } = this, right = new Vector3().crossVectors(ahead, UP);
    rig.matrix.copy(camera.matrixWorld);
    rig.updateMatrixWorld(true);
    const wrists = hands.wrists().map((w) => w.applyMatrix4(rig.matrix)), floor = Math.min(this.feet[0].y, this.feet[1].y);
    // Shoulders follow the eyes, then go wherever both hands can reach their grip.
    const top = camera.position.clone().addScaledVector(UP, -0.235).addScaledVector(ahead, -0.05), turn = new Quaternion(), spine = new Vector3(), across = new Vector3(), shoulders = [new Vector3(), new Vector3()];
    let twist = 0;
    for (let pass = 0; pass < 5; pass++) {
      const middle = wrists[0].clone().lerp(wrists[1], 0.5).sub(top), low = clamp((floor + 1.42 - top.y) / 0.85, 0, 1);
      const stoop = 0.1 + low * 1.05 + clamp(middle.dot(ahead) - 0.3, 0, 0.5) * 0.5;
      spine.copy(UP).multiplyScalar(Math.cos(stoop)).addScaledVector(ahead, Math.sin(stoop));
      twist = clamp(-middle.dot(right) * 1.5, -0.95, 0.95);
      across.copy(right).applyQuaternion(turn.setFromAxisAngle(spine, twist)).addScaledVector(spine, -across.dot(spine)).normalize();
      const pull = new Vector3();
      shoulders.forEach((s, i) => {
        s.copy(top).addScaledVector(across, i ? -0.176 : 0.176);
        const gap = wrists[i].clone().sub(s), over = gap.length() - (UPPER + FORE) * 0.95;
        // The joint itself gives a little before the body has to follow.
        if (over > 0) { s.addScaledVector(gap.normalize(), Math.min(over, 0.05)); pull.addScaledVector(gap, Math.max(0, over - 0.05) * 0.75); }
      });
      top.add(pull);
      top.y = Math.max(top.y, floor + 0.55);
    }
    const pelvis = top.clone().addScaledVector(spine, -SPINE), hipAcross = right.clone().applyQuaternion(turn.setFromAxisAngle(UP, twist * 0.4));
    pelvis.y = clamp(pelvis.y, floor + 0.42, floor + 0.93);
    const waist = pelvis.clone().addScaledVector(spine, WAIST).addScaledVector(UP, 0.012), neck = top.clone().addScaledVector(spine, 0.05), crown = neck.clone().addScaledVector(spine, 0.05).addScaledVector(UP, 0.05).addScaledVector(ahead, 0.02);
    const set = (i: number, from: Vector3, to: Vector3, edge: Vector3, natural: number) =>
      this.bones[i].matrixWorld.copy(lie(from, to, edge, clamp(from.distanceTo(to) / natural, 0.85, 1.35)));
    set(0, pelvis, waist, hipAcross, WAIST);
    set(1, waist, neck, across, 0.36);
    set(2, neck, crown, across, 0.09);
    for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const pole = new Vector3().addScaledVector(across, side * 0.75).addScaledVector(UP, -0.8).addScaledVector(ahead, -0.35);
      const arm = bend(shoulders[i], wrists[i], UPPER, FORE, pole), b = 3 + i * 4;
      set(b, shoulders[i], arm.middle, arm.hinge, UPPER);
      set(b + 1, arm.middle, wrists[i], arm.hinge, FORE);
      const hip = pelvis.clone().addScaledVector(hipAcross, side * 0.098).addScaledVector(UP, -0.02), boot = this.boots[i], toe = ahead.clone().applyAxisAngle(UP, side > 0 ? -0.6 : 0.12);
      // The back heel comes up once the leg is stretched.
      const foot = this.feet[i], flat = new Quaternion().setFromUnitVectors(AHEAD, toe), ankle = ANKLE.clone().applyQuaternion(flat).add(foot), lift = clamp((hip.distanceTo(ankle) - (THIGH + SHIN) * 0.97) * 3.4, 0, 0.95);
      boot.quaternion.copy(flat).multiply(new Quaternion().setFromAxisAngle(RIGHT, -lift));
      const ball = new Vector3(0, 0, -0.13); // the heel turns up about the ball of the foot
      boot.position.copy(ball.clone().applyQuaternion(flat)).sub(ball.applyQuaternion(boot.quaternion)).add(foot);
      ankle.copy(ANKLE).applyQuaternion(boot.quaternion).add(boot.position);
      const leg = bend(hip, ankle, THIGH, SHIN, toe.clone().addScaledVector(across, side * 0.25));
      set(b + 2, hip, leg.middle, leg.hinge, THIGH);
      set(b + 3, leg.middle, ankle, leg.hinge, SHIN);
    }
    this.head.position.copy(crown);
    const face = look.clone().sub(crown).normalize(), level = spine.clone().lerp(UP, 0.6);
    this.head.quaternion.copy(frame(level.addScaledVector(face, -level.dot(face)), new Vector3().crossVectors(face, UP)));
  }

  /** Takes tool and gloves off the screen and into the room, or gives them back. */
  show(on: boolean, hands: Hands, camera: PerspectiveCamera) {
    this.group.visible = on;
    hands.lend(on ? this.rig : camera, on);
  }
}
