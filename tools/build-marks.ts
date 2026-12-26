// Draws the marks that blows and spills leave on the room: eight tiles, four across and two down.
import sharp from 'sharp';

const S = 512, W = S * 4, H = S * 2;
const colour = Buffer.alloc(W * H * 4), rough = Buffer.alloc(W * H * 3), height = new Float32Array(W * H);

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const cloud = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.08;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Texel = { r: number; g: number; b: number; a: number; height: number; rough: number };
const tile = (index: number, paint: (x: number, y: number, fade: number) => Texel) => {
  const ox = (index % 4) * S, oy = Math.floor(index / 4) * S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i / S) * 2 - 1, y = (j / S) * 2 - 1, at = (oy + j) * W + ox + i;
    // Bent coordinates keep every outline ragged.
    const bx = x + (cloud(x * 5 + index * 9, y * 5) - 0.5) * 0.16, by = y + (cloud(x * 5, y * 5 + index * 13) - 0.5) * 0.16;
    const t = paint(bx, by, 1 - smooth(0.86, 0.98, Math.max(Math.abs(x), Math.abs(y))));
    colour.set([t.r, t.g, t.b, t.a * 255].map((v) => Math.max(0, Math.min(255, v))), at * 4);
    rough.set([255, Math.max(0, Math.min(255, t.rough * 255)), 0], at * 3);
    height[at] = t.height;
  }
};

/** Broken lines running out from the middle, each with a few side branches. */
function cracks(count: number, start: number, reach: number) {
  const lines: [number, number, number, number, number][] = [];
  const run = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    for (let gone = 0; gone < length;) {
      const step = 0.03 + random() * 0.05, nx = x + Math.cos(angle) * step, ny = y + Math.sin(angle) * step;
      lines.push([x, y, nx, ny, width * (1 - gone / length)]);
      x = nx; y = ny; gone += step; angle += (random() - 0.5) * 0.9;
      if (depth && random() < 0.2) run(x, y, angle + (random() < 0.5 ? 1 : -1) * (0.5 + random() * 0.6), (length - gone) * 0.6, width * 0.6, depth - 1);
    }
  };
  for (let i = 0; i < count; i++) { const a = ((i + random() * 0.7) / count) * Math.PI * 2; run(Math.cos(a) * start, Math.sin(a) * start, a, reach * (0.5 + random() * 0.6), 0.013, 2); }
  return (x: number, y: number) => {
    let best = 0;
    for (const [ax, ay, bx, by, w] of lines) {
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      best = Math.max(best, 1 - smooth(w * 0.35, w, Math.hypot(x - ax - dx * t, y - ay - dy * t)));
    }
    return best;
  };
}

// 0 and 1: plaster knocked out down to its rough core. 2: a light hit that only cracks the paint.
for (const [index, size, count] of [[0, 0.42, 8], [1, 0.34, 6], [2, 0.05, 7]]) {
  const line = cracks(count, size * 0.8, 0.62), k = index * 17.3;
  tile(index, (x, y, fade) => {
    const angle = Math.atan2(y, x), edge = size * (0.72 + 0.55 * cloud(Math.cos(angle) * 1.7 + k, Math.sin(angle) * 1.7 + k) + 0.16 * noise(Math.cos(angle) * 7 + k, Math.sin(angle) * 7));
    const d = Math.hypot(x, y), inside = 1 - smooth(edge - 0.018, edge, d), c = line(x, y) * (1 - inside);
    const grain = cloud(x * 9 + k, y * 9), step = 0.55 + 0.45 * smooth(edge * 0.35, edge * 0.7, d + (grain - 0.5) * 0.25);
    const dust = 0.3 * smooth(size * 2.1, size * 0.9, d) * cloud(x * 5, y * 5 + k) * 1.6;
    const shade = inside ? 168 + grain * 70 - (1 - step) * 30 - 60 * smooth(edge - 0.07, edge, d) : 210;
    const dark = c > 0.05;
    return { r: dark ? 52 : shade, g: dark ? 45 : shade * 0.95, b: dark ? 39 : shade * 0.87, a: Math.max(inside, c * 0.9, dust) * fade, height: -inside * (0.75 - step * 0.35 + (grain - 0.5) * 0.5) - c * 0.35, rough: 0.96 };
  });
}
// 3: raw wood torn open along the grain.
tile(3, (x, y, fade) => {
  const tear = cloud(x * 3, y * 26) - 0.5, d = Math.hypot(x * 1.15 + tear * 0.35, y * 3.4 + tear * 1.3), inside = 1 - smooth(0.62, 0.74, d), fibre = cloud(x * 5, y * 60);
  return { r: 150 + fibre * 85, g: 104 + fibre * 72, b: 58 + fibre * 52, a: inside * fade, height: -inside * (0.35 + fibre * 0.5) * (1 - d * 0.6), rough: 0.92 };
});
// 4 and 5: a splash with thrown drops. White, so each spill can bring its own colour. 7: single drops.
for (const [index, core, drops, spread] of [[4, 0.3, 46, 0.6], [5, 0.22, 60, 0.68], [7, 0, 7, 0.5]]) {
  const blobs = Array.from({ length: drops }, () => {
    const a = random() * Math.PI * 2, far = core * 0.6 + random() ** 0.7 * spread, size = (index === 7 ? 0.05 : 0.02) + random() ** 3 * 0.085 * (1.2 - far);
    return { x: Math.cos(a) * far, y: Math.sin(a) * far, cos: Math.cos(a), sin: Math.sin(a), size, long: 1 + random() * 2.4 };
  });
  tile(index, (x, y, fade) => {
    const angle = Math.atan2(y, x), edge = core * (0.7 + 0.8 * cloud(Math.cos(angle) * 2.6 + index, Math.sin(angle) * 2.6) + 0.35 * noise(Math.cos(angle) * 9, Math.sin(angle) * 9 + index));
    let depth = core ? 1 - Math.hypot(x, y) / edge : -1;
    for (const b of blobs) { const u = (x - b.x) * b.cos + (y - b.y) * b.sin, v = -(x - b.x) * b.sin + (y - b.y) * b.cos; depth = Math.max(depth, 1 - Math.hypot(u / b.long, v) / b.size); }
    const a = smooth(0, 0.06, depth), rim = 1 - 0.3 * smooth(0, 0.25, depth);
    return { r: 255 * rim, g: 255 * rim, b: 255 * rim, a: a * 0.93 * fade, height: a * 0.12 + smooth(0, 0.35, depth) * 0.12, rough: 0.12 };
  });
}
// 6: a burn.
tile(6, (x, y, fade) => {
  const d = Math.hypot(x, y) + (cloud(x * 4, y * 4) - 0.5) * 0.7, soot = 1 - smooth(0.15, 0.85, d), grain = cloud(x * 14, y * 14) * 22;
  return { r: 14 + grain, g: 12 + grain, b: 11 + grain, a: soot ** 1.4 * 0.92 * fade, height: (cloud(x * 20, y * 20) - 0.5) * 0.12 * soot, rough: 0.95 };
});

const normal = Buffer.alloc(W * H * 3);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const h = (a: number, b: number) => height[Math.max(0, Math.min(H - 1, b)) * W + Math.max(0, Math.min(W - 1, a))];
  const n = [(h(i - 1, j) - h(i + 1, j)) * 7, -(h(i, j - 1) - h(i, j + 1)) * 7, 1], l = Math.hypot(...n);
  normal.set(n.map((v) => (v / l) * 127.5 + 127.5), (j * W + i) * 3);
}
const save = async (name: string, data: Buffer, channels: 3 | 4) => {
  const { size } = await sharp(data, { raw: { width: W, height: H, channels } }).webp({ quality: 86, alphaQuality: 90 }).toFile(`worker/assets/textures/marks-${name}.webp`);
  console.log(`marks-${name}: ${(size / 1024).toFixed(0)} KB`);
};
await Promise.all([save('diffuse', colour, 4), save('nor_gl', normal, 3), save('arm', rough, 3)]);
