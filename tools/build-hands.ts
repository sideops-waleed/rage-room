// Sculpts the player's work gloves, sleeves and boot as smooth blended solids and writes them to worker/assets/props/hands.glb.
// Glove space: the handle runs along Y through the origin, knuckles face -Z, the wrist leaves along +Z. Right hand; the left is its mirror.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

type V = [number, number, number];
type Field = (x: number, y: number, z: number) => number;

const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const capsule = (x: number, y: number, z: number, a: V, b: V, ra: number, rb: number) => {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p: V = [x - a[0], y - a[1], z - a[2]];
  const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t);
};
const box = (x: number, y: number, z: number, c: V, h: V, r: number) => {
  const q = [Math.abs(x - c[0]) - h[0] + r, Math.abs(y - c[1]) - h[1] + r, Math.abs(z - c[2]) - h[2] + r];
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
};
const wave = (x: number, y: number, z: number) => Math.sin(x * 190 + Math.sin(y * 130) * 2) * Math.sin(y * 170 + z * 60) * Math.sin(z * 210 + Math.sin(x * 90) * 2);

/** A gloved right hand closed around a handle of the given radius. */
function glove(grip: number): Field {
  const around = (angle: number, extra: number, y: number): V => {
    const a = (angle * Math.PI) / 180, r = grip + extra;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  };
  const fingers = [[0.033, 0.0112, 0.98], [0.0112, 0.0118, 1.04], [-0.0108, 0.0114, 1], [-0.0315, 0.0102, 0.92]].map(([y, r, long]) => ({
    r, joints: [around(8, 0.031, y * 1.04), around(72 * long, 0.0235, y), around(140 * long, 0.0155, y * 0.97), around(200 * long, 0.0125, y * 0.95)],
  }));
  const thumb: V[] = [[grip + 0.018, 0.022, 0.05], [grip * 0.6, 0.046, 0.034 + grip * 0.4], [-grip - 0.012, 0.047, 0.012], [-grip - 0.0235, 0.036, -0.013]];
  const back = grip + 0.018;
  return (x, y, z) => {
    let d = box(x - (z > 0 ? z * 0.05 : 0), y, z, [back, -0.001, 0.028], [0.0155, 0.043, 0.043], 0.0145);
    d = blend(d, capsule(x, y * 0.86, z, [back, -0.002, 0.06], [back + 0.004, -0.006, 0.105], 0.027, 0.0285), 0.02);
    d = blend(d, capsule(x, y, z, [back - 0.006, 0.02, 0.055], thumb[1], 0.019, 0.015), 0.014);
    let digits = Infinity;
    for (const { r, joints } of fingers) {
      let f = Infinity;
      for (let i = 0; i < 3; i++) f = blend(f, capsule(x, y, z, joints[i], joints[i + 1], r * (1.08 - i * 0.05), r * (1.03 - i * 0.05)), 0.003);
      f = blend(f, Math.hypot(x - joints[1][0], y - joints[1][1], z - joints[1][2]) - r * 1.14, 0.004); // knuckle
      digits = blend(digits, f, 0.0018);
    }
    d = blend(d, digits, 0.007);
    d = blend(d, blend(capsule(x, y, z, thumb[1], thumb[2], 0.0148, 0.0132), capsule(x, y, z, thumb[2], thumb[3], 0.0132, 0.0118), 0.003), 0.004);
    // Creases where the leather folds, a seam along the back, and the elastic cuff.
    const fold = z > 0.06 && z < 0.1 ? Math.sin(z * 620 + Math.sin(y * 60) * 1.2) * 0.0009 : 0;
    const cuff = Math.max(Math.abs(Math.hypot((x - back - 0.004) * 1.02, (y + 0.006) * 0.86) - 0.0325 - Math.max(0, z - 0.1) * 0.12) - 0.0026, Math.abs(z - 0.113) - 0.017) - 0.001;
    return Math.min(blend(d + fold + wave(x, y, z) * 0.00045, cuff, 0.004), Infinity);
  };
}

/** A denim sleeve from the wrist (z = 0) to past the elbow (z = 0.42). */
const sleeve: Field = (x, y, z) => {
  const along = Math.max(0, Math.min(0.42, z)), angle = Math.atan2(y, x);
  const folds = Math.sin(z * 95 + Math.sin(angle * 2 + z * 14) * 2.2) * 0.0024 * Math.min(1, z / 0.05) + Math.sin(z * 43 + angle * 3) * 0.0022;
  const tube = Math.hypot(x, y * 0.93) - (0.041 + along * 0.075) + folds;
  const hem = Math.hypot(Math.hypot(x, y * 0.93) - 0.0405, z - 0.006) - 0.0042;
  return blend(Math.max(tube, -z, z - 0.42), hem, 0.004);
};

/** A work boot: sole on the XZ plane, toe towards -Z, leg leaving along +Y. */
const boot: Field = (x, y, z) => {
  const waist = 1 - 0.16 * Math.exp(-(((z + 0.04) / 0.05) ** 2));
  let d = blend(capsule(x / waist, y * 1.15, z, [0, 0.05, 0.045], [0.004, 0.044, -0.165], 0.04, 0.043), capsule(x, y, z, [0, 0.07, 0.04], [0, 0.26, 0.06], 0.045, 0.052), 0.07);
  d += Math.sin(y * 330 + z * 200) * 0.0009 * (y > 0.07 && y < 0.16 ? 1 : 0) + wave(x, y, z) * 0.0004;
  const laces = y > 0.075 && y < 0.24 ? Math.max(Math.abs(((y * 1.0 + z * 0.55 + 1) % 0.024) - 0.012) - 0.0034, Math.abs(x) - 0.026, d - 0.0045) : 1;
  const sole = box(x / waist, y, z, [0.002, 0.006, -0.062], [0.047, 0.014, 0.153], 0.012) + (y < 0 ? Math.max(0, Math.sin(z * 260)) * 0.004 : 0);
  return Math.min(blend(d, laces, 0.002), blend(sole, d, 0.004));
};

/** Turns a solid into a mesh with one point per surface cell (surface nets). */
function mesh(field: Field, min: V, max: V, cell: number, target: number) {
  const n = min.map((m, i) => Math.ceil((max[i] - m) / cell) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const values = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) values[at(i, j, k)] = field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  const id = new Int32Array(values.length).fill(-1), points: number[] = [], index: number[] = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let count = 0;
    const sum = [0, 0, 0];
    for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
      if (c & (1 << axis)) continue;
      const a = [i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1)], b = [...a];
      b[axis]++;
      const va = values[at(a[0], a[1], a[2])], vb = values[at(b[0], b[1], b[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      for (let s = 0; s < 3; s++) sum[s] += a[s] + (s === axis ? t : 0);
      count++;
    }
    if (!count) continue;
    id[at(i, j, k)] = points.length / 3;
    points.push(...sum.map((s, axis) => min[axis] + (s / count) * cell));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const v = values[at(i, j, k)] < 0;
    const quad = (inside: boolean, a: number, b: number, c: number, d: number) => { if (inside) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c); };
    if (v !== values[at(i + 1, j, k)] < 0) quad(v, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    if (v !== values[at(i, j + 1, k)] < 0) quad(v, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    if (v !== values[at(i, j, k + 1)] < 0) quad(v, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const [slim] = MeshoptSimplifier.simplify(new Uint32Array(index), new Float32Array(points), 3, target * 3, 0.02);
  // Each face takes its texture from the side it looks at most, so leather and denim never stretch.
  const e = cell * 0.4, corners = new Map<string, number>(), position: number[] = [], normal: number[] = [], uv: number[] = [], out: number[] = [];
  const normalAt = (p: V): V => {
    const g: V = [field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)];
    const l = Math.hypot(...g) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
  };
  for (let t = 0; t < slim.length; t += 3) {
    const p = [0, 1, 2].map((c) => [0, 1, 2].map((a) => points[slim[t + c] * 3 + a]) as V), ns = p.map(normalAt);
    const facing = [0, 1, 2].map((a) => Math.abs(ns[0][a] + ns[1][a] + ns[2][a])), side = facing.indexOf(Math.max(...facing));
    p.forEach((q, c) => {
      const key = `${slim[t + c]}/${side}`;
      if (!corners.has(key)) { corners.set(key, position.length / 3); position.push(...q); normal.push(...ns[c]); uv.push(q[(side + 1) % 3] * 6, q[(side + 2) % 3] * 6); }
      out.push(corners.get(key)!);
    });
  }
  return { position, normal, uv, index: out };
}

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
for (const [name, field, min, max, cell, target] of [
  ['glove', glove(0.0165), [-0.07, -0.068, -0.075], [0.09, 0.08, 0.14], 0.0021, 11000],
  ['fist', glove(0.006), [-0.07, -0.068, -0.075], [0.09, 0.08, 0.14], 0.0021, 11000],
  ['boot', boot, [-0.07, -0.02, -0.235], [0.07, 0.33, 0.13], 0.003, 9000],
  ['sleeve', sleeve, [-0.09, -0.095, -0.012], [0.09, 0.095, 0.43], 0.0032, 7000],
] as [string, Field, V, V, number, number][]) {
  const m = mesh(field, min, max, cell, target);
  const attribute = (type: 'VEC3' | 'VEC2' | 'SCALAR', data: Float32Array | Uint32Array) => doc.createAccessor().setType(type).setBuffer(buffer).setArray(data as Float32Array<ArrayBuffer>);
  const primitive = doc.createPrimitive().setMaterial(doc.createMaterial(name)).setIndices(attribute('SCALAR', new Uint32Array(m.index)))
    .setAttribute('POSITION', attribute('VEC3', new Float32Array(m.position))).setAttribute('NORMAL', attribute('VEC3', new Float32Array(m.normal))).setAttribute('TEXCOORD_0', attribute('VEC2', new Float32Array(m.uv)));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  console.log(`${name}: ${m.index.length / 3} triangles`);
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write('worker/assets/props/hands.glb', doc);
