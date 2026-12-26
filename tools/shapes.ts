// A small modelling kit for objects that don't exist in the scanned library. Everything is in metres, Y up, front facing +Z.
import { Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Triangle } from './cut.ts';

/**
 * A name starting with ~ borrows one of the room textures; `glass`, `screen`, `board` and `glow` get special treatment in the game.
 * `tile` is the texture size in metres.
 */
export type Look = { name: string; color?: number; rough?: number; metal?: number; glow?: number; tile?: number };
type V3 = [number, number, number];
type Extra = { r?: number; turn?: V3 };

export class Build {
  looks: Look[] = [];
  tris: Triangle[] = [];
  private bundle?: number;

  /** Everything made inside `make` breaks off as one lump. */
  lump(make: () => void) {
    this.bundle = (this.lumps += 1);
    make();
    this.bundle = undefined;
  }
  private lumps = 0;

  private add(look: Look, at: V3, turn: V3, corners: { p: V3; n: V3; uv: [number, number] }[]) {
    let mat = this.looks.indexOf(look);
    if (mat < 0) mat = this.looks.push(look) - 1;
    const m = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1));
    const v = corners.map(({ p, n, uv }) => [...new Vector3(...p).applyMatrix4(m), ...new Vector3(...n).transformDirection(m), ...uv, 0, 0, 0]);
    for (let i = 0; i < v.length; i += 3) this.tris.push({ v: [v[i], v[i + 1], v[i + 2]], mat, part: 0, cap: -1, group: this.bundle });
  }

  /** A box with its edges taken off, centred on `at`. The shading runs smoothly over the edges. */
  box(look: Look, size: V3, at: V3, { r = 0.003, turn = [0, 0, 0] }: Extra = {}) {
    const h = size.map((s) => s / 2) as V3, b = Math.min(r, ...h.map((x) => x * 0.9)), tile = look.tile ?? 1;
    const corner = (axis: number, s: V3, uvAxis = axis) => {
      const p = s.map((x, k) => x * (k === axis ? h[k] : h[k] - b)) as V3, n: V3 = [0, 0, 0];
      n[axis] = s[axis];
      const [i, j] = [0, 1, 2].filter((k) => k !== uvAxis), long = h[i] > h[j] ? [j, i] : [i, j]; // grain follows the longer side
      return { p, n, uv: [(p[long[0]] + at[long[0]]) / tile, (p[long[1]] + at[long[1]]) / tile] as [number, number] };
    };
    const out: ReturnType<typeof corner>[] = [];
    const face = (...c: ReturnType<typeof corner>[]) => {
      const mid = c.reduce((s, x) => s.add(new Vector3(...x.p)), new Vector3());
      const n = new Vector3(...c[1].p).sub(new Vector3(...c[0].p)).cross(new Vector3(...c[2].p).sub(new Vector3(...c[0].p)));
      const list = n.dot(mid) < 0 ? [...c].reverse() : c;
      for (let i = 2; i < list.length; i++) out.push(list[0], list[i - 1], list[i]);
    };
    const S = [1, -1];
    for (let a = 0; a < 3; a++) {
      const [i, j] = [0, 1, 2].filter((k) => k !== a), at3 = (sa: number, si: number, sj: number) => { const s: V3 = [0, 0, 0]; s[a] = sa; s[i] = si; s[j] = sj; return s; };
      for (const sa of S) {
        face(corner(a, at3(sa, 1, 1)), corner(a, at3(sa, -1, 1)), corner(a, at3(sa, -1, -1)), corner(a, at3(sa, 1, -1)));
        // The edge shared with the next face round.
        for (const si of S) if (a < i || i === 0) face(corner(a, at3(sa, si, 1)), corner(a, at3(sa, si, -1)), corner(i, at3(sa, si, -1), a), corner(i, at3(sa, si, 1), a));
      }
    }
    // Edges between axes 1 and 2 are not covered by the loop above.
    for (const sy of S) for (const sz of S) face(corner(1, [1, sy, sz]), corner(1, [-1, sy, sz]), corner(2, [-1, sy, sz], 1), corner(2, [1, sy, sz], 1));
    for (const x of S) for (const y of S) for (const z of S) face(corner(0, [x, y, z]), corner(1, [x, y, z], 0), corner(2, [x, y, z], 0));
    this.add(look, at, turn, out);
  }

  /** A thin sheet whose front shows a whole picture once. */
  sheet(look: Look, [w, h, d]: V3, at: V3, turn: V3 = [0, 0, 0]) {
    const c = (x: number, y: number, z: number, n: V3) => ({ p: [x * w / 2, y * h / 2, z * d / 2] as V3, n, uv: [(x + 1) / 2, (1 - y) / 2] as [number, number] });
    const out: ReturnType<typeof c>[] = [];
    for (const [n, list] of [
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
      [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]], [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
      [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]], [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    ] as [V3, V3[]][]) for (const i of [0, 1, 2, 0, 2, 3]) out.push(c(...list[i], n));
    this.add(look, at, turn, out);
  }

  /** Spins a profile of [radius, height] pairs, bottom to top, around the Y axis. */
  lathe(look: Look, profile: [number, number][], at: V3, { turn = [0, 0, 0] as V3, sides = 28 } = {}) {
    const tile = look.tile ?? 1, out: { p: V3; n: V3; uv: [number, number] }[] = [];
    const normals = profile.slice(1).map(([r, y], i) => { const [r0, y0] = profile[i], l = Math.hypot(r - r0, y - y0) || 1; return [(y - y0) / l, -(r - r0) / l]; });
    const wide = Math.max(...profile.map(([r]) => r)), round = Math.max(1, Math.round((wide * 2 * Math.PI) / tile));
    // Neighbouring segments share a normal unless they meet at a real corner.
    const normal = (seg: number, end: number) => {
      const other = normals[seg + (end ? 1 : -1)], mine = normals[seg];
      if (!other || other[0] * mine[0] + other[1] * mine[1] < 0.72) return mine;
      const s = [mine[0] + other[0], mine[1] + other[1]], l = Math.hypot(...s);
      return [s[0] / l, s[1] / l];
    };
    let along = 0;
    for (let s = 0; s < normals.length; s++) {
      const [a, b] = [profile[s], profile[s + 1]], step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < sides; k++) {
        const c = (end: number, side: number) => {
          const t = ((k + side) / sides) * Math.PI * 2, [r, y] = end ? b : a, n = normal(s, end), x = Math.sin(t), z = Math.cos(t);
          return { p: [x * r, y, z * r] as V3, n: [x * n[0], n[1], z * n[0]] as V3, uv: [((k + side) / sides) * round, (along + (end ? step : 0)) / tile] as [number, number] };
        };
        if (a[0] > 1e-6) out.push(c(0, 0), c(0, 1), c(1, 1));
        if (b[0] > 1e-6) out.push(c(0, 0), c(1, 1), c(1, 0));
      }
      along += step;
    }
    this.add(look, at, turn, out);
  }

  rod(look: Look, r: number, h: number, at: V3, { turn = [0, 0, 0] as V3, sides = 16, bevel = 0.002 } = {}) {
    const e = Math.min(bevel, r * 0.4, h * 0.4);
    this.lathe(look, [[0, -h / 2], [r - e, -h / 2], [r, -h / 2 + e], [r, h / 2 - e], [r - e, h / 2], [0, h / 2]], at, { turn, sides });
  }

  /** A round bar bent through the given points. */
  tube(look: Look, points: V3[], r: number, sides = 8) {
    const path = points.map((p) => new Vector3(...p)), out: { p: V3; n: V3; uv: [number, number] }[] = [];
    let side = new Vector3();
    const rings = path.map((p, i) => {
      const along = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      if (i === 0) side.copy(Math.abs(along.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
      side = side.addScaledVector(along, -side.dot(along)).normalize();
      const up = new Vector3().crossVectors(along, side);
      return Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        return { p: p.clone().addScaledVector(n, r).toArray() as V3, n: n.toArray() as V3, uv: [k / sides, i / 4] as [number, number] };
      });
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][(k + 1) % sides], rings[i][(k + 1) % sides], rings[i][k]];
      out.push(a, b, c, a, c, d);
    }
    for (const [end, flip] of [[0, true], [rings.length - 1, false]] as const) for (let k = 2; k < sides; k++) {
      const n = path[end].clone().sub(path[end ? end - 1 : 1]).normalize().toArray() as V3, f = [rings[end][0], rings[end][k - 1], rings[end][k]].map((c) => ({ ...c, n }));
      out.push(...(flip ? f.reverse() : f));
    }
    this.add(look, [0, 0, 0], [0, 0, 0], out);
  }

  /** Pushes a flat outline (counter-clockwise, X and Y) out along Z. */
  extrude(look: Look, outline: [number, number][], depth: number, at: V3, turn: V3 = [0, 0, 0]) {
    const tile = look.tile ?? 1, ring = outline.map(([x, y]) => new Vector2(x, y)), out: { p: V3; n: V3; uv: [number, number] }[] = [];
    const c = (p: Vector2, z: number, n: V3) => ({ p: [p.x, p.y, z] as V3, n, uv: [n[2] ? p.x / tile : z / tile, p.y / tile] as [number, number] });
    for (const f of ShapeUtils.triangulateShape(ring, [])) {
      out.push(...f.map((i) => c(ring[i], depth / 2, [0, 0, 1])), ...[...f].reverse().map((i) => c(ring[i], -depth / 2, [0, 0, -1])));
    }
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = a.distanceTo(b), n: V3 = [(b.y - a.y) / l, -(b.x - a.x) / l, 0];
      out.push(c(a, depth / 2, n), c(a, -depth / 2, n), c(b, -depth / 2, n), c(a, depth / 2, n), c(b, -depth / 2, n), c(b, depth / 2, n));
    });
    this.add(look, at, turn, out);
  }

  /** A soft cushion shape. */
  pillow(look: Look, [w, h, d]: V3, at: V3, { turn = [0, 0, 0] as V3, sides = 20, rings = 12 } = {}) {
    const power = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e, tile = look.tile ?? 1, out: { p: V3; n: V3; uv: [number, number] }[] = [];
    const c = (i: number, k: number) => {
      const a = (i / rings - 0.5) * Math.PI, b = (k / sides) * Math.PI * 2, x = power(Math.cos(a), 0.55) * power(Math.cos(b), 0.35), y = power(Math.cos(a), 0.55) * power(Math.sin(b), 0.35), z = power(Math.sin(a), 0.9);
      const p: V3 = [x * w / 2, y * h / 2, z * d / 2], n = new Vector3(x / w, y / h, (z * 1.4) / d).normalize().toArray() as V3;
      return { p, n, uv: [p[0] / tile, p[1] / tile] as [number, number] };
    };
    for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
      if (i > 0) out.push(c(i, k), c(i, k + 1), c(i + 1, k + 1));
      if (i < rings - 1) out.push(c(i, k), c(i + 1, k + 1), c(i + 1, k));
    }
    this.add(look, at, turn, out);
  }
}
