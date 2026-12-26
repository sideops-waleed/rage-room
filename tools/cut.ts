// Cuts a triangle mesh into closed Voronoi pieces and works out which pieces touch.
// Thin open surfaces are first turned into shells with a real wall, so every cut face can be sealed.
import { ShapeUtils, Vector2 } from 'three';

/** position 0-2, normal 3-5, uv 6-7, smooth normal 8-10 */
export type Vertex = number[];
/** Triangles with the same `group` stay in one lump unless it is large enough to be cut up. */
export type Triangle = { v: Vertex[]; mat: number; part: number; cap: number; group?: number };
export type Piece = { tris: Triangle[]; volume: number; hull: number[] };
export type Bond = { a: number; b: number; area: number };
export type CutOptions = {
  pieces: number;
  /** Wall thickness in metres for hollow objects and open surfaces. */
  wall: number;
  hollow?: boolean;
  /** One set of cuts through the whole object instead of one per part. */
  shared?: boolean;
  /** Long splinters along the longest side of each part. */
  grain?: boolean;
  /** Materials that are cut but never sealed or thickened, such as labels. */
  decals?: Set<number>;
  inside: number;
  seed?: number;
};

const EPS = 1e-9;
type Vec = [number, number, number];
const sub = (a: ArrayLike<number>, b: ArrayLike<number>): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const areaVector = (t: Triangle) => cross(sub(t.v[1], t.v[0]), sub(t.v[2], t.v[0]));
export const area = (t: Triangle) => Math.hypot(...areaVector(t)) / 2;
export const volume = (tris: Triangle[]) => tris.reduce((sum, { v }) => sum + dot(v[0], cross(v[1] as Vec, v[2] as Vec)) / 6, 0);

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Groups {
  parent: number[];
  constructor(size: number) { this.parent = Array.from({ length: size }, (_, i) => i); }
  find(i: number): number { while (this.parent[i] !== i) i = this.parent[i] = this.parent[this.parent[i]]; return i; }
  join(a: number, b: number) { this.parent[this.find(a)] = this.find(b); }
}

/** Numbers the corners of the mesh by position, so triangles that share a corner can be linked. */
function weld(tris: Triangle[], grid = 1e5, acrossMaterials = false) {
  const ids = new Map<string, number>();
  const corners = tris.map((t) => t.v.map((p) => {
    const key = `${acrossMaterials ? '' : t.mat}|${Math.round(p[0] * grid)},${Math.round(p[1] * grid)},${Math.round(p[2] * grid)}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    return id;
  }));
  return { corners, count: ids.size };
}

/** Labels connected parts and stores a smooth normal on every vertex. Returns the number of parts. */
export function prepare(tris: Triangle[]): number {
  const { corners, count } = weld(tris);
  const groups = new Groups(count);
  const normals = Array.from({ length: count }, (): Vec => [0, 0, 0]);
  tris.forEach((t, i) => {
    const n = areaVector(t);
    for (const c of corners[i]) { groups.join(c, corners[i][0]); for (let k = 0; k < 3; k++) normals[c][k] += n[k]; }
  });
  const labels = new Map<number, number>();
  tris.forEach((t, i) => {
    const rootId = groups.find(corners[i][0]);
    if (!labels.has(rootId)) labels.set(rootId, labels.size);
    t.part = labels.get(rootId)!;
    t.v = t.v.map((p, k) => [...p.slice(0, 8), ...unit(normals[corners[i][k]])]);
  });
  return labels.size;
}

/** Adds an inner surface, and a rim along every open edge, so a thin surface becomes a closed shell. */
export function thicken(tris: Triangle[], wall: number, inside: number): Triangle[] {
  const { corners } = weld(tris);
  const used = new Map<string, number>();
  corners.forEach((c) => c.forEach((a, k) => {
    const b = c[(k + 1) % 3], key = a < b ? `${a}_${b}` : `${b}_${a}`;
    used.set(key, (used.get(key) ?? 0) + 1);
  }));
  const inner = (p: Vertex): Vertex => [
    p[0] - p[8] * wall, p[1] - p[9] * wall, p[2] - p[10] * wall, -p[3], -p[4], -p[5], p[6], p[7], -p[8], -p[9], -p[10]];
  const out = [...tris];
  tris.forEach((t, i) => {
    const [a, b, c] = t.v;
    out.push({ ...t, v: [inner(a), inner(c), inner(b)], mat: inside });
    corners[i].forEach((ca, k) => {
      const cb = corners[i][(k + 1) % 3];
      if (used.get(ca < cb ? `${ca}_${cb}` : `${cb}_${ca}`) !== 1) return;
      const p = t.v[k], q = t.v[(k + 1) % 3], pi = inner(p), qi = inner(q);
      const n = unit(cross(sub(p, q), sub(pi, q)));
      const flat = (x: Vertex): Vertex => [x[0], x[1], x[2], ...n, x[6], x[7], ...n];
      out.push({ ...t, v: [flat(q), flat(p), flat(pi)], mat: inside }, { ...t, v: [flat(q), flat(pi), flat(qi)], mat: inside });
    });
  });
  return out;
}

/** Keeps the side of the plane where normal·p >= offset. Seals the opening unless the surface is a decal. */
function slice(tris: Triangle[], normal: Vec, offset: number, tag: number, opts: CutOptions): Triangle[] {
  const kept: Triangle[] = [];
  const edges = new Map<number, [Vertex, Vertex][]>();
  for (const t of tris) {
    const d = t.v.map((p) => dot(normal, p) - offset);
    if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0) { kept.push(t); continue; }
    if (d[0] < 0 && d[1] < 0 && d[2] < 0) continue;
    const poly: Vertex[] = [];
    let entry: Vertex | undefined, exit: Vertex | undefined;
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (d[i] >= 0) poly.push(t.v[i]);
      if (d[i] >= 0 === d[j] >= 0) continue;
      // Always interpolate from the kept side so both triangles on an edge get the same point.
      const [from, to] = d[i] >= 0 ? [i, j] : [j, i];
      const f = d[from] / (d[from] - d[to]);
      const p = t.v[from].map((x, k) => x + (t.v[to][k] - x) * f);
      poly.push(p);
      if (d[i] >= 0) exit = p; else entry = p;
    }
    for (let i = 2; i < poly.length; i++) kept.push({ ...t, v: [poly[0], poly[i - 1], poly[i]] });
    if (!opts.decals?.has(t.mat)) {
      if (!edges.has(t.part)) edges.set(t.part, []);
      edges.get(t.part)!.push([entry!, exit!]);
    }
  }
  const n = unit([-normal[0], -normal[1], -normal[2]]);
  for (const [part, list] of edges) kept.push(...seal(list, n, part, tag, opts.inside));
  return kept;
}

/** Joins loose edges into loops and fills them, leaving holes open. */
function seal(edges: [Vertex, Vertex][], n: Vec, part: number, tag: number, mat: number): Triangle[] {
  const u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), w = cross(n, u);
  const flat = (p: Vertex) => new Vector2(dot(p, u), dot(p, w));
  const open = edges.map(([a, b]) => ({ a, b, a2: flat(a), b2: flat(b) })).filter((e) => e.a2.distanceTo(e.b2) > EPS);
  const loops: { ring: Vector2[]; points: Vertex[]; size: number }[] = [];
  while (open.length) {
    const first = open.pop()!;
    const points = [first.a], ring = [first.a2];
    let end = first.b2, last = first.b;
    for (;;) {
      const gapHome = end.distanceTo(first.a2);
      let next = -1, gap = Infinity;
      for (let i = 0; i < open.length; i++) {
        const g = open[i].a2.distanceTo(end);
        if (g < gap) { gap = g; next = i; }
      }
      if (next < 0 || gapHome <= gap) break;
      points.push(last); ring.push(end);
      const [e] = open.splice(next, 1);
      end = e.b2; last = e.b;
    }
    const size = ShapeUtils.area(ring);
    if (ring.length > 2 && Math.abs(size) > 1e-10) loops.push({ ring, points, size });
  }
  const within = (p: Vector2, ring: Vector2[]) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  const tris: Triangle[] = [];
  const holes = loops.filter((l) => l.size < 0);
  const outers = loops.filter((l) => l.size > 0).sort((a, b) => a.size - b.size);
  const owner = holes.map((h) => outers.find((o) => o.size > -h.size && within(h.ring[0], o.ring)));
  for (const outer of outers) {
    const mine = holes.filter((_, i) => owner[i] === outer);
    const points = [outer, ...mine].flatMap((l) => l.points);
    for (const face of ShapeUtils.triangulateShape(outer.ring, mine.map((h) => h.ring))) {
      const v = face.map((i) => { const p = points[i]; return [p[0], p[1], p[2], ...n, dot(p, u), dot(p, w), ...n]; });
      const t: Triangle = { v, mat, part, cap: tag };
      if (dot(areaVector(t), n) < 0) t.v.reverse();
      if (area(t) > 1e-12) tris.push(t);
    }
  }
  return tris;
}

const DIRECTIONS: Vec[] = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (2 * i + 1) / 48, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

/** A small set of outermost points, enough for the physics engine to build a close convex hull. */
function hullPoints(tris: Triangle[]): number[] {
  const seen = new Map<string, Vertex>();
  for (const d of DIRECTIONS) {
    let best: Vertex | undefined, far = -Infinity;
    for (const t of tris) for (const p of t.v) { const s = dot(p, d); if (s > far) { far = s; best = p; } }
    seen.set(best!.slice(0, 3).map((x) => x.toFixed(4)).join(), best!);
  }
  return [...seen.values()].flatMap((p) => p.slice(0, 3).map((x) => Math.round(x * 1e4) / 1e4));
}

function samples(tris: Triangle[], count: number, rnd: () => number): Vec[] {
  const sums: number[] = [];
  let total = 0;
  for (const t of tris) sums.push((total += area(t)));
  return Array.from({ length: count }, () => {
    const x = rnd() * total;
    let lo = 0, hi = sums.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sums[mid] < x) lo = mid + 1; else hi = mid; }
    let a = rnd(), b = rnd();
    if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const [p, q, r] = tris[lo].v;
    return [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * a + (r[k] - p[k]) * b) as Vec;
  });
}

const bounds = (tris: Triangle[]) => {
  const min: Vec = [Infinity, Infinity, Infinity], max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t.v) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  return { min, max, size: sub(max, min) };
};

function pointToTriangle(p: Vec, { v: [a, b, c] }: Triangle): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap), d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac);
  const det = d00 * d11 - d01 * d01 || 1;
  const s = (d11 * d1 - d01 * d2) / det, t = (d00 * d2 - d01 * d1) / det;
  const at = (x: number, y: number) => Math.hypot(ap[0] - ab[0] * x - ac[0] * y, ap[1] - ab[1] * x - ac[1] * y, ap[2] - ab[2] * x - ac[2] * y);
  if (s >= 0 && t >= 0 && s + t <= 1) return at(s, t);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  const e = sub(c, b), f = clamp(dot(sub(p, b), e) / (dot(e, e) || 1));
  return Math.min(at(clamp(d1 / (d00 || 1)), 0), at(0, clamp(d2 / (d11 || 1))), at(1 - f, f));
}

/** Smallest distance from sampled points on one mesh to the other mesh. */
function distance(a: Vec[], b: Triangle[], stop: number): number {
  let best = Infinity;
  for (const p of a) for (const t of b) { best = Math.min(best, pointToTriangle(p, t)); if (best < stop) return best; }
  return best;
}

export function cut(source: Triangle[], opts: CutOptions): { pieces: Piece[]; bonds: Bond[] } {
  const rnd = random(opts.seed ?? 1);
  const partCount = prepare(source);
  let parts = Array.from({ length: partCount }, (): Triangle[] => []);
  for (const t of source) parts[t.part].push(t);
  parts = parts.map((part) => {
    if (opts.decals?.has(part[0].mat)) return part;
    const { corners } = weld(part);
    const used = new Map<string, number>();
    corners.forEach((c) => c.forEach((a, k) => { const b = c[(k + 1) % 3], key = a < b ? `${a}_${b}` : `${b}_${a}`; used.set(key, (used.get(key) ?? 0) + 1); }));
    const closed = [...used.values()].every((x) => x % 2 === 0);
    return closed && !opts.hollow ? part : thicken(part, opts.wall, opts.inside);
  });

  // Small parts such as screws and knobs travel with the nearest larger part.
  let blocks: Triangle[][];
  if (opts.shared) blocks = [parts.flat()];
  else if (source.some((t) => t.group !== undefined)) blocks = [...Map.groupBy(parts.flat(), (t) => t.group ?? -1 - t.part).values()];
  else {
    const whole = Math.hypot(...bounds(source).size);
    const big = parts.filter((p) => Math.hypot(...bounds(p).size) > whole * 0.12);
    blocks = big.length ? big.map((p) => [...p]) : [parts.flat()];
    if (big.length) for (const part of parts) {
      if (big.includes(part)) continue;
      const points = samples(part, 12, rnd);
      const gaps = big.map((b) => distance(points, b, 1e-4));
      blocks[gaps.indexOf(Math.min(...gaps))].push(...part);
    }
  }

  const total = blocks.flat().reduce((s, t) => s + area(t), 0);
  const pieces: Piece[] = [];
  const home: { block: number; cell: number }[] = [];
  blocks.forEach((block, blockId) => {
    const { size } = bounds(block);
    const share = block.reduce((s, t) => s + area(t), 0) / total;
    const wanted = Math.max(Math.max(...size) > 0.25 ? 2 : 1, Math.round(share * opts.pieces));
    const stretch: Vec = [1, 1, 1];
    if (opts.grain) stretch[size.indexOf(Math.max(...size))] = 1 / 3.5;
    const scaled = (p: Vec): Vec => [p[0] * stretch[0], p[1] * stretch[1], p[2] * stretch[2]];
    const seeds: Vec[] = [];
    while (seeds.length < wanted) {
      const options = samples(block, 1 + seeds.length * 6, rnd).map(scaled);
      const score = (p: Vec) => Math.min(...seeds.map((s) => Math.hypot(...sub(p, s))), 1e9);
      seeds.push(options.reduce((a, b) => (score(b) > score(a) ? b : a)));
    }
    seeds.forEach((seed, cell) => {
      let tris = block;
      const others = seeds.map((s, j) => ({ s, j })).filter((o) => o.j !== cell)
        .sort((a, b) => Math.hypot(...sub(a.s, seed)) - Math.hypot(...sub(b.s, seed)));
      for (const { s, j } of others) {
        const n = sub(seed, s), mid: Vec = [(seed[0] + s[0]) / 2, (seed[1] + s[1]) / 2, (seed[2] + s[2]) / 2];
        tris = slice(tris, scaled(n), dot(n, mid), j, opts);
        if (!tris.length) return;
      }
      for (const chunk of tris[0].group === undefined ? chunks(tris) : [tris]) {
        pieces.push({ tris: chunk, volume: Math.abs(volume(chunk.filter((t) => !opts.decals?.has(t.mat)))), hull: hullPoints(chunk) });
        home.push({ block: blockId, cell });
      }
    });
  });
  return { pieces, bonds: bondsBetween(pieces, home, rnd) };
}

/** Splits a cell into chunks that do not touch, so far-apart bits never move as one. */
function chunks(tris: Triangle[]): Triangle[][] {
  const { corners, count } = weld(tris, 1e4, true);
  const groups = new Groups(count);
  corners.forEach((c) => { groups.join(c[0], c[1]); groups.join(c[1], c[2]); });
  const byRoot = new Map<number, Triangle[]>();
  tris.forEach((t, i) => { const r = groups.find(corners[i][0]); if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r)!.push(t); });
  const list = [...byRoot.values()].sort((a, b) => b.length - a.length);
  const out: Triangle[][] = [];
  const rnd = random(7);
  for (const part of list) {
    const points = samples(part, 24, rnd);
    const near = out.find((o) => distance(points, o, 0.004) < 0.004);
    if (near) near.push(...part); else out.push([...part]);
  }
  return out;
}

function bondsBetween(pieces: Piece[], home: { block: number; cell: number }[], rnd: () => number): Bond[] {
  const bonds: Bond[] = [];
  const boxes = pieces.map((p) => bounds(p.tris));
  const points = pieces.map((p) => samples(p.tris, 60, rnd));
  const middle = (t: Triangle) => [0, 1, 2].map((k) => (t.v[0][k] + t.v[1][k] + t.v[2][k]) / 3) as Vec;
  const gap = (a: number, b: number) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, boxes[a].min[k] - boxes[b].max[k], boxes[b].min[k] - boxes[a].max[k])));
  for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) {
    if (gap(a, b) > 0.008) continue;
    let size = 0;
    if (home[a].block === home[b].block) {
      if (home[a].cell === home[b].cell) continue;
      const mine = pieces[a].tris.filter((t) => t.cap === home[b].cell);
      const theirs = pieces[b].tris.filter((t) => t.cap === home[a].cell);
      for (const t of mine) if (theirs.some((o) => pointToTriangle(middle(t), o) < 1e-4)) size += area(t);
    } else if (Math.min(distance(points[a], pieces[b].tris, 0.004), distance(points[b], pieces[a].tris, 0.004)) < 0.008) {
      size = 4e-4; // a glued or screwed joint, about 2 x 2 cm
    }
    if (size > 0) bonds.push({ a, b, area: size });
  }
  // Nothing may float: tie any leftover group to its nearest neighbour.
  const groups = new Groups(pieces.length);
  for (const { a, b } of bonds) groups.join(a, b);
  for (;;) {
    let best: Bond & { gap: number } | undefined;
    for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) {
      if (groups.find(a) === groups.find(b)) continue;
      const g = gap(a, b);
      if (!best || g < best.gap) best = { a, b, area: 1e-4, gap: g };
    }
    if (!best) return bonds;
    bonds.push({ a: best.a, b: best.b, area: best.area });
    groups.join(best.a, best.b);
  }
}
