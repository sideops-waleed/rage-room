// Turns the source models into game props: the intact mesh, its pre-cut pieces, and how the pieces hold together.
// Usage: node tools/fracture.ts [prop id ...]
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Document, Logger, type Material, NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { cut, volume, type Triangle, type Vertex } from './cut.ts';
import { MODELS } from './models.ts';
import { ROOM_MODELS } from './models-rooms.ts';
import { Build } from './shapes.ts';

type PropConfig = {
  /** Scanned model to start from; without one the object of the same name in models.ts is used. */
  source?: string; node?: string; kind: string;
  /** Use only, or leave out, the parts whose names contain any of these. */
  pick?: string[]; omit?: string[]; centre?: boolean; scale?: number;
  /** Largest texture side in pixels, and most triangles before cutting. */
  texture?: number; detail?: number;
  pieces?: number; wall?: number;
  hollow?: boolean; shared?: boolean; grain?: boolean; liquid?: string[]; decals?: string[];
};
const configs: Record<string, PropConfig> = JSON.parse(readFileSync(new URL('./props.json', import.meta.url), 'utf8'));
const assets = process.env.RAGE_ASSETS ?? '../_assets/rage-room';
const out = 'worker/assets/props';

function read(doc: Document, { node: only, pick, omit, scale = 1, centre }: PropConfig) {
  const materials: Material[] = [];
  const tris: Triangle[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    const has = (names?: string[]) => names?.some((n) => node.getName().includes(n));
    if (!mesh || (only && !node.getName().includes(only)) || has(omit) || (pick && !has(pick))) continue;
    // Sets such as four bottles in a row are placed side by side; a single one belongs at the origin.
    const m = only ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : node.getWorldMatrix();
    const move = (v: number[], w: number) => [0, 1, 2].map((k) => (m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k] * w) * (w ? scale : 1));
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial()!;
      if (!materials.includes(material)) materials.push(material);
      const [p, n, uv] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((name) => prim.getAttribute(name)!);
      const index = prim.getIndices()!;
      const corner = (i: number): Vertex => [...move(p.getElement(i, []), 1), ...move(n.getElement(i, []), 0), ...uv.getElement(i, []), 0, 0, 0];
      for (let i = 0; i < index.getCount(); i += 3) tris.push({
        v: [0, 1, 2].map((k) => corner(index.getScalar(i + k))), mat: materials.indexOf(material), part: 0, cap: -1 });
    }
  }
  if (centre) {
    const range = [0, 1, 2].map((k) => { const all = tris.flatMap((t) => t.v.map((p) => p[k])); let lo = Infinity, hi = -Infinity; for (const x of all) { lo = Math.min(lo, x); hi = Math.max(hi, x); } return [lo, hi]; });
    const shift = [(range[0][0] + range[0][1]) / 2, range[1][0], (range[2][0] + range[2][1]) / 2];
    for (const t of tris) for (const p of t.v) for (let k = 0; k < 3; k++) p[k] -= shift[k];
  }
  return { materials, tris };
}

function model(id: string, doc: Document) {
  const b = new Build();
  (MODELS[id] ?? ROOM_MODELS[id])(b);
  doc.createScene();
  const rgb = (hex: number) => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);
  const materials = b.looks.map(({ name, color = 0xffffff, rough = 0.6, metal = 0, glow }) => {
    const m = doc.createMaterial(name).setBaseColorFactor([...rgb(color), 1] as [number, number, number, number]).setRoughnessFactor(rough).setMetallicFactor(metal);
    // Brightness above 1 is carried in the name's own field, since the format caps it.
    if (glow) m.setEmissiveFactor(rgb(color) as [number, number, number]).setExtras({ glow });
    return m;
  });
  return { materials, tris: b.tris };
}

function primitives(doc: Document, tris: Triangle[], materials: Material[], piece?: Map<Triangle, number>): Primitive[] {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  return materials.flatMap((material, mat) => {
    const mine = tris.filter((t) => t.mat === mat);
    if (!mine.length) return [];
    const corners = mine.flatMap((t) => t.v);
    const attribute = (type: 'VEC2' | 'VEC3', from: number, to: number) =>
      doc.createAccessor().setType(type).setBuffer(buffer).setArray(new Float32Array(corners.flatMap((c) => c.slice(from, to))));
    const prim = doc.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', attribute('VEC3', 0, 3)).setAttribute('NORMAL', attribute('VEC3', 3, 6)).setAttribute('TEXCOORD_0', attribute('VEC2', 6, 8));
    if (piece) prim.setAttribute('_PIECE', doc.createAccessor().setType('SCALAR').setBuffer(buffer)
      .setArray(new Uint16Array(mine.flatMap((t) => Array(3).fill(piece.get(t))))));
    return [prim];
  });
}

async function build(id: string): Promise<string> {
  const config = configs[id];
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = config.source ? await io.read(join(assets, 'models', config.source, `${config.source}.gltf`)) : new Document();
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  if (config.source) {
    const total = doc.getRoot().listNodes().reduce((s, n) => s + (n.getMesh()?.listPrimitives().reduce((x, p) => x + p.getIndices()!.getCount() / 3, 0) ?? 0), 0), most = config.detail ?? 8000;
    await MeshoptSimplifier.ready;
    if (total > most) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: most / total, error: 0.004 }));
  }
  const { materials, tris } = config.source ? read(doc, config) : model(id, doc);
  const named = (names: string[] = []) => new Set(materials.flatMap((m, i) => (names.some((n) => m.getName().includes(n)) ? [i] : [])));
  const root = doc.getRoot();
  root.listNodes().forEach((n) => n.dispose());
  root.listMeshes().forEach((m) => m.dispose());
  const scene = root.listScenes()[0];
  const add = (name: string, prims: Primitive[]) => {
    const mesh = doc.createMesh(name);
    prims.forEach((p) => mesh.addPrimitive(p));
    scene.addChild(doc.createNode(name).setMesh(mesh));
  };
  add('intact', primitives(doc, tris, materials));

  let summary = '';
  if (config.pieces) {
    const liquid = named(config.liquid);
    const inside = materials.length;
    materials.push(doc.createMaterial('inside').setRoughnessFactor(0.8).setMetallicFactor(0));
    const { pieces, bonds } = cut(tris.filter((t) => !liquid.has(t.mat)), {
      pieces: config.pieces, wall: config.wall!, hollow: config.hollow, shared: config.shared, grain: config.grain, decals: named(config.decals), inside });
    const owner = new Map(pieces.flatMap((p, i) => p.tris.map((t) => [t, i] as const)));
    add('pieces', primitives(doc, [...owner.keys()], materials, owner));
    scene.setExtras({
      kind: config.kind,
      liquid: [...liquid].map((i) => materials[i].getName()),
      pieces: pieces.map((p) => ({ volume: +p.volume.toPrecision(4), hull: p.hull })),
      bonds: bonds.map((b) => [b.a, b.b, +b.area.toPrecision(3)]),
    });
    const litres = pieces.reduce((s, p) => s + p.volume, 0) * 1000;
    summary = `${pieces.length} pieces, ${bonds.length} bonds, ${litres.toFixed(2)} l of material (model encloses ${(Math.abs(volume(tris)) * 1000).toFixed(2)} l)`;
  } else scene.setExtras({ kind: config.kind });

  await MeshoptEncoder.ready;
  await doc.transform(prune({ keepAttributes: true }), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [config.texture ?? 512, config.texture ?? 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  mkdirSync(out, { recursive: true });
  const file = join(out, `${id}.glb`);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc);
  return `${id.padEnd(16)} ${(statSync(file).size / 1024).toFixed(0).padStart(5)} KB  ${summary}`;
}

if (isMainThread) {
  const wanted = process.argv.slice(2);
  const queue = wanted.length ? wanted : Object.keys(configs);
  const size = Math.min(queue.length, Math.max(1, availableParallelism() - 4));
  await Promise.all(Array.from({ length: size }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: {} });
    const next = () => { const id = queue.shift(); if (id) worker.postMessage(id); else { worker.terminate(); done(); } };
    worker.on('message', (line: string) => { console.log(line); next(); });
    worker.on('error', fail);
    next();
  })));
} else if (workerData) {
  parentPort!.on('message', async (id: string) => parentPort!.postMessage(await build(id)));
}
