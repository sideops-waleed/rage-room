// More objects modelled from simple shapes: fittings for the diner, shop, greenhouse, laboratory and garage, and extras for the first three rooms.
import type { Build, Look } from './shapes.ts';

type V3 = [number, number, number];
const { PI, sin, cos } = Math;
const walnut: Look = { name: '~walnut_veneer', tile: 1.2, rough: 0.55 }, oak: Look = { name: '~grey_oak_veneer_01', tile: 1.2, rough: 0.6 }, stone: Look = { name: '~marble_01', tile: 1.1, rough: 0.35 };
const steel: Look = { name: '~metal_plate', color: 0xb9bcc0, metal: 1, rough: 0.5, tile: 0.8 }, chrome: Look = { name: 'chrome', color: 0xd8dadd, metal: 1, rough: 0.16 }, brass: Look = { name: 'brass', color: 0xd9a441, metal: 1, rough: 0.2 };
const black: Look = { name: 'black', color: 0x101113, rough: 0.42 }, dark: Look = { name: 'dark', color: 0x24262a, rough: 0.5 }, white: Look = { name: 'white', color: 0xe9e9e6, rough: 0.4 }, cream: Look = { name: 'cream', color: 0xeadfc6, rough: 0.35 };
const red: Look = { name: 'red', color: 0xb3171b, rough: 0.3 }, vinyl: Look = { name: 'vinyl', color: 0xa81a20, rough: 0.36 }, yellow: Look = { name: 'yellow', color: 0xe3a816, rough: 0.35 }, green: Look = { name: 'green', color: 0x2f5b34, rough: 0.55 }, blue: Look = { name: 'blue', color: 0x1f4f9c, rough: 0.35 };
const rubber: Look = { name: 'rubber', color: 0x17181a, rough: 0.92 }, clay: Look = { name: 'clay', color: 0xb5633c, rough: 0.9 }, china: Look = { name: 'china', color: 0xf4f1ea, rough: 0.12 }, glass: Look = { name: 'glass', color: 0xa8c4c0 }, soil: Look = { name: 'soil', color: 0x2c1d12, rough: 1 }, leaf: Look = { name: 'leaf', color: 0x3c7031, rough: 0.6 };
const paint = (color: number, rough = 0.4, metal = 0): Look => ({ name: `paint-${color.toString(16)}`, color, rough, metal });
const led = (color: number, glow = 3): Look => ({ name: `glow-${color.toString(16)}-${glow}`, color, glow });
const HALF: V3 = [PI / 2, 0, 0], SIDE: V3 = [0, 0, PI / 2];
const ring = (r: number, count: number, y = 0, from = 0, to = PI * 2): V3[] => Array.from({ length: count + 1 }, (_, i): V3 => { const a = from + ((to - from) * i) / count; return [sin(a) * r, y, cos(a) * r]; });
const hoop = (r: number, count: number, z: number, from = 0, to = PI * 2, lift = 0): V3[] => ring(r, count, 0, from, to).map(([x, , c]) => [x, c + lift, z]);
/** Things on a shelf or in a crate that fall one by one. */
const each = (b: Build, count: number, make: (i: number) => void) => { for (let i = 0; i < count; i++) b.lump(() => make(i)); };

/** Letters as single strokes in a box 0.6 wide and 1 high, for bent glass tubes. */
const STROKES: Record<string, [number, number][][]> = {
  A: [[[0, 0], [0.3, 1], [0.6, 0]], [[0.12, 0.36], [0.48, 0.36]]], C: [[[0.6, 0.85], [0.42, 1], [0.15, 1], [0, 0.8], [0, 0.2], [0.15, 0], [0.42, 0], [0.6, 0.15]]], E: [[[0.55, 1], [0, 1], [0, 0], [0.55, 0]], [[0, 0.52], [0.42, 0.52]]],
  H: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.52], [0.6, 0.52]]], K: [[[0, 0], [0, 1]], [[0.55, 1], [0.02, 0.45]], [[0.18, 0.6], [0.6, 0]]], N: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]],
  O: [[[0.3, 1], [0.1, 0.9], [0, 0.7], [0, 0.3], [0.1, 0.1], [0.3, 0], [0.5, 0.1], [0.6, 0.3], [0.6, 0.7], [0.5, 0.9], [0.3, 1]]], P: [[[0, 0], [0, 1], [0.4, 1], [0.58, 0.88], [0.58, 0.62], [0.4, 0.48], [0, 0.48]]],
  R: [[[0, 0], [0, 1], [0.4, 1], [0.58, 0.88], [0.58, 0.64], [0.4, 0.5], [0, 0.5]], [[0.3, 0.5], [0.6, 0]]], S: [[[0.58, 0.86], [0.42, 1], [0.16, 1], [0.02, 0.84], [0.06, 0.62], [0.52, 0.4], [0.58, 0.18], [0.42, 0], [0.16, 0], [0, 0.14]]], T: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]],
  2: [[[0.02, 0.8], [0.16, 1], [0.42, 1], [0.58, 0.82], [0.54, 0.6], [0, 0], [0.6, 0]]], 4: [[[0.45, 0], [0.45, 1], [0, 0.3], [0.6, 0.3]]],
};
/** A neon sign on a dark back plate, hung by its middle. */
function neon(b: Build, words: [text: string, color: number, y: number, size: number][], [w, h]: [number, number], frame?: number) {
  b.box(black, [w, h, 0.02], [0, 0, 0.012], { r: 0.006 });
  for (const [text, color, y, size] of words) {
    const step = 0.84 * size, look = led(color, 7);
    [...text].forEach((letter, i) => b.lump(() => { for (const line of STROKES[letter] ?? []) b.tube(look, line.map(([u, v]): V3 => [(i - (text.length - 1) / 2) * step + (u - 0.3) * size, y + (v - 0.5) * size, 0.052]), size * 0.045 + 0.003, 7); }));
  }
  if (frame) { const [x, y] = [w / 2 - 0.035, h / 2 - 0.035], c = 0.05; b.tube(led(frame, 5), [[-x + c, -y, 0.045], [x - c, -y, 0.045], [x, -y + c, 0.045], [x, y - c, 0.045], [x - c, y, 0.045], [-x + c, y, 0.045], [-x, y - c, 0.045], [-x, -y + c, 0.045], [-x + c, -y, 0.045]], 0.007, 7); }
}
/** Seat, back and four legs. */
const legs = (b: Build, look: Look, x: number, z: number, h: number, r: number) => { for (const s of [-1, 1]) for (const t of [-1, 1]) b.rod(look, r, h, [s * x, h / 2, t * z]); };
const can = (b: Build, color: number, at: V3, r = 0.033, h = 0.115) => {
  b.lathe({ ...paint(color, 0.28, 0.6) }, [[0, 0], [r * 0.8, 0], [r, 0.008], [r, h - 0.012], [r * 0.82, h - 0.002]], at, { sides: 16 });
  b.lathe(chrome, [[r * 0.82, h - 0.002], [r * 0.8, h], [r * 0.74, h - 0.004], [0, h - 0.004]], at, { sides: 16 });
  b.lathe(white, [[r + 0.0004, h * 0.42], [r + 0.0008, h * 0.45], [r + 0.0008, h * 0.6], [r + 0.0004, h * 0.63]], at, { sides: 16 });
};
const drumShell = (b: Build, look: Look, r: number, h: number, at: V3, turn: V3 = [0, 0, 0]) => {
  b.lathe(look, [[r, -h / 2], [r, h / 2]], at, { turn, sides: 32 });
  b.lathe({ name: 'skin', color: 0xe8e6df, rough: 0.55 }, [[0, h / 2 + 0.002], [r - 0.004, h / 2 + 0.002], [r, h / 2]], at, { turn, sides: 32 });
  b.lathe({ name: 'skin', color: 0xe8e6df, rough: 0.55 }, [[r, -h / 2], [r - 0.004, -h / 2 - 0.002], [0, -h / 2 - 0.002]], at, { turn, sides: 32 });
  for (const s of [-1, 1]) b.lathe(chrome, [[r, s * h / 2 - 0.014], [r + 0.011, s * h / 2 - 0.014], [r + 0.011, s * h / 2 + 0.01], [r - 0.002, s * h / 2 + 0.01]], at, { turn, sides: 32 });
};
const cymbal = (b: Build, r: number, y: number, stand: Look = chrome) => {
  b.lathe({ name: 'bronze', color: 0xd0a040, metal: 1, rough: 0.24 }, [[0, 0.028], [0.03, 0.024], [0.045, 0.008], [r, -0.012], [r, -0.0145], [0.045, 0.005], [0, 0.022]], [0, y, 0], { sides: 36 });
  b.rod(stand, 0.011, y - 0.16, [0, 0.16 + (y - 0.16) / 2, 0]);
  b.rod(black, 0.014, 0.03, [0, y + 0.04, 0]);
  for (const a of [0.5, 2.6, 4.7]) b.tube(stand, [[0, 0.3, 0], [sin(a) * 0.12, 0.16, cos(a) * 0.12], [sin(a) * 0.26, 0.01, cos(a) * 0.26]], 0.009, 8);
};
function guitar(b: Build, body: Look, long: number) {
  // On its own stand, leaning back a little.
  const lean: V3 = [-0.14, 0, 0], at = (x: number, y: number, z: number): V3 => [x, y * cos(0.14) + z * sin(0.14) + 0.12, z * cos(0.14) - y * sin(0.14)];
  const outline: [number, number][] = [[0, -0.005], [0.1, 0.004], [0.158, 0.05], [0.166, 0.11], [0.128, 0.175], [0.118, 0.225], [0.146, 0.285], [0.15, 0.35], [0.108, 0.362], [0.07, 0.315], [0.034, 0.308], [-0.034, 0.312], [-0.066, 0.335], [-0.098, 0.395], [-0.145, 0.412], [-0.156, 0.345], [-0.128, 0.255], [-0.125, 0.19], [-0.166, 0.12], [-0.155, 0.045], [-0.095, 0.003]];
  b.extrude(body, outline, 0.042, at(0, 0, 0), lean);
  b.extrude(white, outline.slice(2, 15).map(([x, y]): [number, number] => [x * 0.74 + 0.012, y * 0.74 + 0.05]), 0.004, at(0, 0, 0.023), lean);
  b.box(walnut, [0.046, long, 0.022], at(0, 0.31 + long / 2, 0.017), { turn: lean, r: 0.005 });
  for (let i = 1; i < 15; i++) b.box(chrome, [0.044, 0.002, 0.002], at(0, 0.31 + long * (1 - 0.943 ** i), 0.0285), { turn: lean, r: 0.0005 });
  b.extrude(body, [[-0.024, 0], [0.024, 0], [0.032, 0.05], [0.026, 0.15], [-0.03, 0.17], [-0.036, 0.05]], 0.016, at(0, 0.31 + long, 0.011), lean);
  for (let i = 0; i < 6; i++) { b.rod(chrome, 0.005, 0.026, at(-0.042, 0.33 + long + i * 0.022, 0.01), { turn: [0, 0, PI / 2 + 0.05], sides: 8 }); b.tube(chrome, [at(-0.015 + i * 0.006, 0.08, 0.033), at(-0.015 + i * 0.006, 0.33 + long, 0.031)], 0.0007, 4); }
  for (const y of [0.13, 0.2, 0.265]) b.box(black, [0.075, 0.018, 0.012], at(0, y, 0.03), { turn: lean, r: 0.003 });
  b.box(chrome, [0.08, 0.02, 0.014], at(0, 0.085, 0.028), { turn: lean });
  for (const [x, y] of [[0.09, 0.075], [0.112, 0.11]]) b.rod(cream, 0.012, 0.012, at(x, y, 0.032), { turn: [PI / 2 - 0.14, 0, 0] });
  b.lump(() => {
    for (const s of [-1, 1]) { b.tube(rubber, [[s * 0.05, 0.26, -0.1], [s * 0.13, 0.1, 0], [s * 0.14, 0.012, 0.11]], 0.009, 8); b.tube(rubber, [[s * 0.09, 0.115, -0.02], [s * 0.09, 0.115, 0.05], [s * 0.09, 0.14, 0.06]], 0.008, 8); }
    b.tube(rubber, [[-0.05, 0.26, -0.1], [0, 0.62, -0.14], [0.05, 0.26, -0.1], [0, 0.012, -0.22]], 0.009, 8);
  });
}
const cube = (b: Build, look: Look, [w, h, d]: V3, y = 0, t = 0.018) => {
  for (const s of [-1, 1]) b.box(look, [t, h, d], [s * (w - t) / 2, y + h / 2, 0]);
  for (const v of [t / 2, h - t / 2]) b.box(look, [w - t * 2, t, d], [0, y + v, 0]);
  b.box(look, [w - t * 2, h - t * 2, t * 0.6], [0, y + h / 2, -d / 2 + t * 0.4]);
};
const pane = (b: Build, size: V3, at: V3) => b.box(glass, size, at, { r: 0.001 });
const bunch = (b: Build, count: number, r: number, h: number, y: number, look: Look = leaf) => { for (let i = 0; i < count; i++) { const a = i * 2.4, s = 0.35 + (i % 5) * 0.16; b.tube(look, [[0, y, 0], [sin(a) * r * s * 0.5, y + h * 0.6, cos(a) * r * s * 0.5], [sin(a) * r * s, y + h * (1 - s * 0.35), cos(a) * r * s]], 0.005, 5); b.pillow(look, [0.05, h * 0.42, 0.006], [sin(a) * r * s, y + h * (1 - s * 0.3), cos(a) * r * s], { turn: [0.5 * cos(a), a, 0], sides: 8, rings: 5 }); } };

export const ROOM_MODELS: Record<string, (b: Build) => void> = {
  // ---- extras for the living room, office and antiques
  piano: (b) => {
    const lacquer: Look = { name: 'lacquer', color: 0x0c0a09, rough: 0.12 };
    b.box(lacquer, [1.48, 1.18, 0.3], [0, 0.6, -0.14], { r: 0.008 });
    b.box(lacquer, [1.52, 0.03, 0.36], [0, 1.205, -0.12], { r: 0.008 });
    for (const s of [-1, 1]) { b.box(lacquer, [0.05, 0.22, 0.3], [s * 0.735, 0.72, 0.15], { r: 0.01 }); b.lathe(lacquer, [[0, 0], [0.024, 0], [0.034, 0.05], [0.026, 0.32], [0.04, 0.56], [0.04, 0.61], [0, 0.61]], [s * 0.7, 0, 0.24], { sides: 16 }); }
    b.box(lacquer, [1.44, 0.04, 0.3], [0, 0.63, 0.15]);
    b.box(red, [1.36, 0.004, 0.012], [0, 0.673, 0.018], { r: 0.0005 });
    for (let o = 0; o < 7; o++) b.lump(() => {
      for (let i = 0; i < 7; i++) { const x = -0.665 + (o * 7 + i) * 0.0272; b.box(cream, [0.0255, 0.018, 0.145], [x, 0.664, 0.1], { r: 0.0015 }); if (i !== 2 && i !== 6) b.box(black, [0.014, 0.014, 0.09], [x + 0.0136, 0.678, 0.075], { r: 0.002 }); }
    });
    b.box(lacquer, [1.3, 0.3, 0.012], [0, 0.93, 0.014], { r: 0.01 });
    b.box(brass, [0.2, 0.012, 0.004], [0, 0.83, 0.022]);
    for (const x of [-0.07, 0, 0.07]) b.box(brass, [0.035, 0.012, 0.1], [x, 0.07, 0.05], { r: 0.005 });
  },
  aquarium: (b) => {
    const [w, h, d] = [1.0, 0.5, 0.4];
    b.box(black, [w + 0.02, 0.05, d + 0.02], [0, 0.025, 0]);
    for (const s of [-1, 1]) { pane(b, [w, h, 0.01], [0, 0.05 + h / 2, s * (d / 2 - 0.005)]); pane(b, [0.01, h, d - 0.02], [s * (w / 2 - 0.005), 0.05 + h / 2, 0]); }
    b.box({ name: 'drink-tank', color: 0x3b8fb0 }, [w - 0.03, h - 0.07, d - 0.03], [0, 0.05 + (h - 0.07) / 2 + 0.005, 0], { r: 0.002 });
    b.box(black, [w + 0.02, 0.05, d + 0.02], [0, 0.05 + h + 0.025, 0], { r: 0.01 });
    b.box(led(0x9fdcff, 4), [w - 0.1, 0.006, 0.08], [0, 0.05 + h - 0.004, 0.08]);
  },
  globe: (b) => {
    b.lathe(walnut, [[0, 0], [0.17, 0], [0.17, 0.02], [0.05, 0.05], [0.03, 0.12], [0.03, 0.3], [0.05, 0.36], [0, 0.37]], [0, 0, 0]);
    b.lathe(paint(0x2f5f77, 0.35), Array.from({ length: 17 }, (_, i): [number, number] => { const a = (i / 16 - 0.5) * PI; return [i % 16 ? cos(a) * 0.2 : 0, sin(a) * 0.2]; }), [0, 0.62, 0], { turn: [0, 0, 0.41], sides: 30 });
    for (let i = 0; i < 9; i++) { const a = i * 2.2, v = sin(i * 1.7) * 0.6, r = cos(v) * 0.2; b.pillow(paint([0x8a8a4a, 0xb08d4f, 0x5f7a3c][i % 3], 0.6), [0.13 + (i % 3) * 0.04, 0.1, 0.012], [sin(a) * r, 0.62 + sin(v) * 0.2, cos(a) * r], { turn: [-v, a, 0.4 * i], sides: 9, rings: 4 }); }
    b.tube(brass, hoop(0.222, 18, 0, -0.41, PI - 0.41, 0.62), 0.006, 6);
  },
  'photo-copier': (b) => {
    b.box(white, [0.62, 0.86, 0.6], [0, 0.46, 0], { r: 0.014 });
    for (const y of [0.16, 0.32, 0.48]) { b.box(cream, [0.56, 0.13, 0.02], [0, y, 0.302], { r: 0.006 }); b.box(dark, [0.18, 0.02, 0.012], [0, y + 0.03, 0.314]); }
    b.box(dark, [0.62, 0.05, 0.6], [0, 0.915, 0], { r: 0.008 });
    b.box(white, [0.62, 0.09, 0.54], [0, 0.99, -0.03], { r: 0.02 });
    b.box(dark, [0.34, 0.014, 0.12], [-0.06, 0.965, 0.32], { turn: [0.45, 0, 0] });
    b.sheet({ name: 'screen', color: 0xffffff, rough: 0.2 }, [0.16, 0.08, 0.003], [-0.11, 0.976, 0.322], [-1.12, 0, 0]);
    b.box(led(0x35e07a, 4), [0.022, 0.006, 0.022], [0.07, 0.976, 0.322], { turn: [0.45, 0, 0] });
    b.box(cream, [0.05, 0.02, 0.34], [0.36, 0.68, 0]);
    b.box(cream, [0.26, 0.012, 0.34], [0.44, 0.665, 0], { turn: [0, 0, 0.18] });
  },
  vending: (b) => {
    const [w, h, d] = [0.95, 1.83, 0.75], shell = paint(0xb3171b, 0.3);
    for (const s of [-1, 1]) b.box(shell, [0.03, h, d], [s * (w - 0.03) / 2, h / 2, 0], { r: 0.01 });
    for (const y of [0.05, h - 0.06]) b.box(shell, [w - 0.06, y < 1 ? 0.1 : 0.12, d], [0, y, 0]);
    b.box(shell, [w - 0.06, h - 0.2, 0.02], [0, h / 2, -d / 2 + 0.02]);
    b.box(shell, [w - 0.06, 0.32, 0.05], [0, 0.26, d / 2 - 0.03]);
    b.box(black, [0.5, 0.15, 0.02], [-0.1, 0.26, d / 2 - 0.004]);
    b.box(shell, [0.2, 1.3, 0.05], [0.345, 1.07, d / 2 - 0.03]);
    pane(b, [0.66, 1.28, 0.008], [-0.1, 1.07, d / 2 - 0.02]);
    b.box(led(0xfff2dc, 3), [0.6, 0.02, 0.03], [-0.1, 1.68, d / 2 - 0.08]);
    b.box(black, [0.14, 0.2, 0.012], [0.345, 1.32, d / 2 + 0.002]);
    for (let i = 0; i < 9; i++) b.box(chrome, [0.026, 0.026, 0.008], [0.31 + (i % 3) * 0.035, 1.37 - Math.floor(i / 3) * 0.036, d / 2 + 0.01], { r: 0.003 });
    b.box(led(0x35e07a, 3), [0.09, 0.022, 0.004], [0.345, 1.44, d / 2 - 0.002]);
    b.box(chrome, [0.05, 0.09, 0.012], [0.345, 1.12, d / 2 + 0.002]);
    for (const [k, y] of [0.5, 0.75, 1.0, 1.25, 1.48].entries()) { b.box(steel, [0.64, 0.012, 0.4], [-0.1, y, 0.1]); each(b, 7, (i) => can(b, [0xc21f26, 0x1f4f9c, 0x2f8f4a, 0xe3a816, 0x6b2a86][(i + k * 2) % 5], [-0.37 + i * 0.09, y + 0.007, 0.24], 0.034, 0.12)); }
  },
  amphora: (b) => {
    const band: Look = { name: 'band', color: 0x17110d, rough: 0.5 };
    b.lathe(clay, [[0, 0], [0.07, 0], [0.075, 0.02], [0.045, 0.05], [0.1, 0.16], [0.16, 0.32], [0.165, 0.42], [0.12, 0.54], [0.055, 0.6], [0.045, 0.7], [0.075, 0.73], [0.075, 0.745], [0.06, 0.745], [0.035, 0.7], [0.045, 0.6], [0.11, 0.53], [0.15, 0.42], [0.145, 0.32], [0.09, 0.17], [0, 0.06]], [0, 0, 0], { sides: 34 });
    for (const [r, y] of [[0.164, 0.34], [0.168, 0.44], [0.106, 0.17]]) b.lathe(band, [[r - 0.004, y - 0.012], [r + 0.0015, y], [r - 0.004, y + 0.012]], [0, 0, 0], { sides: 34 });
    for (const s of [-1, 1]) b.tube(clay, [[s * 0.05, 0.69, 0], [s * 0.12, 0.7, 0], [s * 0.15, 0.62, 0], [s * 0.125, 0.52, 0]], 0.011, 9);
  },
  egg: (b) => {
    const enamel: Look = { name: 'enamel', color: 0x0f4a63, rough: 0.1 };
    b.lathe(brass, [[0, 0], [0.05, 0], [0.055, 0.008], [0.02, 0.03], [0.016, 0.06], [0.04, 0.085], [0.03, 0.09], [0, 0.09]], [0, 0, 0]);
    b.lathe(enamel, Array.from({ length: 15 }, (_, i): [number, number] => { const a = (i / 14 - 0.5) * PI; return [i % 14 ? cos(a) * (0.062 - sin(a) * 0.008) : 0, 0.165 + sin(a) * 0.085]; }), [0, 0, 0], { sides: 30 });
    for (const y of [0.14, 0.195]) b.tube(brass, ring(0.0635 - (y - 0.14) * 0.09, 24, y), 0.003, 6);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.lathe(led(0xff3558, 0.5), [[0, -0.006], [0.007, 0], [0, 0.006]], [sin(a) * 0.066, 0.167, cos(a) * 0.066], { turn: [PI / 2, a, 0], sides: 6 }); }
  },

  // ---- diner
  'diner-counter': (b) => {
    b.box(red, [1.2, 0.86, 0.5], [0, 0.53, -0.03], { r: 0.004 });
    for (let i = 0; i < 9; i++) b.rod(chrome, 0.012, 0.78, [-0.56 + i * 0.14, 0.53, 0.225], { sides: 10 });
    b.box(black, [1.2, 0.1, 0.44], [0, 0.05, -0.05]);
    b.box(white, [1.22, 0.04, 0.64], [0, 0.98, 0.0], { r: 0.012 });
    b.box(chrome, [1.224, 0.034, 0.006], [0, 0.98, 0.32], { r: 0.002 });
    b.tube(chrome, [[-0.58, 0.18, 0.32], [0.58, 0.18, 0.32]], 0.018, 12);
    for (const x of [-0.45, 0.45]) b.tube(chrome, [[x, 0.18, 0.32], [x, 0.14, 0.2]], 0.012);
  },
  'diner-stool': (b) => {
    b.lathe(chrome, [[0, 0], [0.2, 0], [0.205, 0.01], [0.17, 0.03], [0.045, 0.06], [0.036, 0.1], [0.036, 0.62], [0.12, 0.66], [0, 0.66]], [0, 0, 0], { sides: 30 });
    b.tube(chrome, ring(0.15, 22, 0.25), 0.011, 8);
    for (const a of [0, PI / 2, PI, PI * 1.5]) b.tube(chrome, [[0, 0.25, 0], [sin(a) * 0.15, 0.25, cos(a) * 0.15]], 0.008, 6);
    b.lathe(chrome, [[0.17, 0.655], [0.186, 0.66], [0.186, 0.7], [0.17, 0.705]], [0, 0, 0], { sides: 34 });
    b.lathe(vinyl, [[0, 0.66], [0.18, 0.662], [0.184, 0.7], [0.176, 0.73], [0.14, 0.75], [0, 0.752]], [0, 0, 0], { sides: 34 });
  },
  booth: (b) => {
    b.box(black, [1.2, 0.1, 0.52], [0, 0.05, 0]);
    b.box(red, [1.22, 0.26, 0.58], [0, 0.23, 0.01], { r: 0.01 });
    b.box(vinyl, [1.2, 0.13, 0.54], [0, 0.42, 0.04], { r: 0.05 });
    b.box(red, [1.22, 0.76, 0.08], [0, 0.72, -0.27], { r: 0.02 });
    for (let i = 0; i < 6; i++) b.pillow(i % 2 ? cream : vinyl, [0.205, 0.56, 0.12], [-0.5 + i * 0.2, 0.78, -0.2], { turn: [-0.07, 0, 0], sides: 14, rings: 8 });
    b.box(chrome, [1.22, 0.02, 0.09], [0, 1.105, -0.27], { r: 0.006 });
  },
  'diner-table': (b) => {
    b.lathe(chrome, [[0, 0], [0.24, 0], [0.245, 0.012], [0.05, 0.05], [0.038, 0.09], [0.038, 0.68], [0.12, 0.715], [0, 0.715]], [0, 0, 0], { sides: 28 });
    b.box(white, [1.05, 0.032, 0.66], [0, 0.732, 0], { r: 0.012 });
    for (const z of [-1, 1]) b.box(chrome, [1.04, 0.026, 0.005], [0, 0.732, z * 0.3315]);
    for (const x of [-1, 1]) b.box(chrome, [0.005, 0.026, 0.65], [x * 0.5265, 0.732, 0]);
  },
  jukebox: (b) => {
    const arch = (r: number, y0: number, top: number): [number, number][] => [[r, y0], ...Array.from({ length: 15 }, (_, i): [number, number] => { const a = (i / 14) * PI; return [cos(a) * r, top + sin(a) * r]; }), [-r, y0]];
    b.extrude(walnut, arch(0.42, 0.04, 1.08), 0.44, [0, 0, -0.06]);
    b.extrude(paint(0x5d1a12, 0.3), arch(0.34, 0.1, 1.06), 0.03, [0, 0, 0.17]);
    for (const [r, color] of [[0.385, 0xff7a1f], [0.352, 0xff2d55], [0.322, 0x3fd3ff]] as const) b.lump(() => b.tube(led(color, 3.4), arch(r, 0.16, 1.06).map(([x, y]): V3 => [x, y, 0.18]), 0.016, 9));
    b.box(black, [0.5, 0.26, 0.02], [0, 1.0, 0.19]);
    b.box(led(0xffe0a8, 1.4), [0.46, 0.1, 0.01], [0, 1.06, 0.2]);
    for (let i = 0; i < 10; i++) b.box(i % 2 ? red : cream, [0.04, 0.03, 0.02], [-0.2 + i * 0.0445, 0.93, 0.205], { r: 0.004 });
    b.box(chrome, [0.46, 0.36, 0.01], [0, 0.42, 0.188], { r: 0.004 });
    for (let i = 0; i < 7; i++) b.box(black, [0.42, 0.018, 0.012], [0, 0.29 + i * 0.044, 0.192]);
    b.lathe(paint(0x111111, 0.2), [[0, 0], [0.13, 0], [0.13, 0.006], [0, 0.006]], [0, 1.24, 0.15], { turn: [PI / 2 - 0.35, 0, 0], sides: 30 });
    b.rod(red, 0.045, 0.008, [0, 1.243, 0.158], { turn: [PI / 2 - 0.35, 0, 0] });
    for (const s of [-1, 1]) b.rod(black, 0.03, 0.04, [s * 0.32, 0.02, 0.08]);
  },
  'plate-stack': (b) => each(b, 8, (i) => b.lathe(china, [[0, 0], [0.07, 0], [0.075, 0.006], [0.125, 0.018], [0.127, 0.021], [0.122, 0.021], [0.072, 0.0095], [0, 0.008]], [0, i * 0.0128, 0], { turn: [0, i, 0], sides: 30 })),
  'coffee-cup': (b) => {
    b.lathe(china, [[0, 0], [0.045, 0], [0.074, 0.013], [0.073, 0.016], [0.044, 0.005], [0, 0.005]], [0, 0, 0], { sides: 26 });
    b.lathe(china, [[0, 0.006], [0.025, 0.006], [0.042, 0.03], [0.045, 0.065], [0.043, 0.067], [0.04, 0.032], [0, 0.012]], [0, 0, 0], { sides: 26 });
    b.lathe({ name: 'coffee', color: 0x2a140a, rough: 0.1 }, [[0, 0.055], [0.042, 0.055]], [0, 0, 0]);
    b.tube(china, [[0.043, 0.056, 0], [0.066, 0.054, 0], [0.066, 0.03, 0], [0.041, 0.025, 0]], 0.0042, 7);
  },
  milkshake: (b) => {
    b.lathe(glass, [[0, 0], [0.036, 0], [0.038, 0.008], [0.012, 0.02], [0.012, 0.03], [0.03, 0.05], [0.042, 0.17], [0.044, 0.172], [0.04, 0.17], [0.028, 0.055], [0, 0.04]], [0, 0, 0], { sides: 22 });
    b.lathe({ name: 'drink-shake', color: 0xe08aa0 }, [[0, 0.046], [0.027, 0.056], [0.038, 0.165], [0, 0.168]], [0, 0, 0], { sides: 22 });
    b.lathe(white, [[0.038, 0.168], [0.04, 0.18], [0.03, 0.195], [0.022, 0.2], [0.018, 0.212], [0.006, 0.225], [0, 0.226]], [0, 0, 0], { sides: 18 });
    b.lathe(red, [[0, -0.011], [0.0105, -0.004], [0.0105, 0.004], [0, 0.011]], [0.004, 0.234, 0], { sides: 12 });
    b.tube(paint(0xd42a35), [[-0.012, 0.1, 0], [-0.03, 0.27, 0.01]], 0.0035, 8);
  },
  'sauce-set': (b) => {
    for (const [x, color] of [[-0.034, 0xb3171b], [0.034, 0xe3a816]] as const) b.lump(() => { const look = paint(color, 0.4); b.lathe(look, [[0, 0], [0.026, 0], [0.028, 0.006], [0.028, 0.13], [0.02, 0.15], [0.014, 0.156], [0.004, 0.205], [0, 0.205]], [x, 0, 0], { sides: 18 }); });
    b.lump(() => { b.box(chrome, [0.1, 0.11, 0.07], [0, 0.055, -0.075], { r: 0.008 }); b.box(white, [0.078, 0.07, 0.004], [0, 0.058, -0.039], { r: 0.001 }); });
  },
  'coffee-maker': (b) => {
    b.box(steel, [0.36, 0.09, 0.4], [0, 0.045, 0], { r: 0.008 });
    b.box(steel, [0.36, 0.46, 0.15], [0, 0.31, -0.12], { r: 0.008 });
    b.box(black, [0.36, 0.13, 0.36], [0, 0.505, 0.0], { r: 0.012 });
    b.rod(led(0xff5a20, 3), 0.007, 0.006, [0.13, 0.5, 0.183], { turn: HALF });
    for (const s of [-1, 1]) b.lump(() => {
      b.lathe(glass, [[0, 0], [0.066, 0], [0.074, 0.03], [0.062, 0.1], [0.04, 0.125], [0.043, 0.14], [0.038, 0.125], [0.058, 0.098], [0.069, 0.03], [0, 0.004]], [s * 0.088, 0.093, 0.08], { sides: 24 });
      b.lathe({ name: 'drink-coffee', color: 0x3a1c0d }, [[0, 0.006], [0.063, 0.006], [0.067, 0.03], [0.062, 0.07], [0, 0.07]], [s * 0.088, 0.093, 0.08], { sides: 24 });
      b.tube(black, [[s * 0.088, 0.21, 0.13], [s * 0.088, 0.21, 0.175], [s * 0.088, 0.12, 0.17], [s * 0.088, 0.12, 0.148]], 0.008, 8);
    });
  },
  'cake-stand': (b) => {
    b.lathe(china, [[0, 0], [0.075, 0], [0.08, 0.008], [0.02, 0.03], [0.018, 0.08], [0.14, 0.098], [0.15, 0.108], [0, 0.108]], [0, 0, 0], { sides: 34 });
    b.lathe(glass, [[0.137, 0.109], [0.137, 0.2], [0.12, 0.25], [0.07, 0.285], [0, 0.295], [0, 0.291], [0.068, 0.281], [0.117, 0.247], [0.133, 0.199], [0.133, 0.109]], [0, 0, 0], { sides: 34 });
    b.lathe(glass, [[0, 0], [0.012, 0.004], [0.016, 0.018], [0, 0.03]], [0, 0.294, 0], { sides: 14 });
    each(b, 6, (i) => { const a = (i / 6) * PI * 2 + 0.2; b.extrude(paint(0x5a2a16, 0.8), [[0, 0], [0.105, -0.05], [0.105, 0.05]], 0.055, [cos(a) * 0.006, 0.138, -sin(a) * 0.006], [-PI / 2, 0, a]); b.extrude(paint(0xf0d9df, 0.5), [[0, 0], [0.107, -0.051], [0.107, 0.051]], 0.012, [cos(a) * 0.006, 0.172, -sin(a) * 0.006], [-PI / 2, 0, a]); });
  },
  'neon-eat': (b) => neon(b, [['EAT', 0xff2a4a, 0.09, 0.36], ['HERE', 0x35d6ff, -0.23, 0.17]], [1.1, 0.72], 0xffb02e),
  'neon-open': (b) => neon(b, [['OPEN', 0xff2a4a, 0.07, 0.24], ['24 H', 0x3dff9a, -0.15, 0.13]], [0.96, 0.5], 0x3a7bff),
  'neon-rock': (b) => neon(b, [['ROCK', 0xff3df0, 0, 0.36]], [1.4, 0.6], 0x35d6ff),
  'menu-board': (b) => {
    b.box(walnut, [1.3, 0.05, 0.035], [0, 0.425, 0.018]); b.box(walnut, [1.3, 0.05, 0.035], [0, -0.425, 0.018]);
    for (const s of [-1, 1]) b.box(walnut, [0.05, 0.8, 0.035], [s * 0.625, 0, 0.018]);
    b.sheet({ name: 'menu_canvas', color: 0x1f2a26, rough: 0.9 }, [1.2, 0.8, 0.012], [0, 0, 0.012]);
  },
  fridge: (b) => {
    const enamel = paint(0x7fb9b2, 0.25);
    b.box(enamel, [0.66, 1.1, 0.6], [0, 0.6, -0.03], { r: 0.05 }); b.box(enamel, [0.66, 0.4, 0.6], [0, 1.38, -0.03], { r: 0.05 });
    b.box(enamel, [0.64, 1.06, 0.06], [0, 0.6, 0.3], { r: 0.028 }); b.box(enamel, [0.64, 0.36, 0.06], [0, 1.38, 0.3], { r: 0.028 });
    for (const [y, l] of [[0.95, 0.22], [1.36, 0.14]]) b.tube(chrome, [[-0.26, y - l / 2, 0.325], [-0.26, y - l / 2 + 0.02, 0.37], [-0.26, y + l / 2 - 0.02, 0.37], [-0.26, y + l / 2, 0.325]], 0.011, 10);
    b.box(chrome, [0.16, 0.028, 0.008], [0.16, 1.44, 0.332]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.rod(chrome, 0.02, 0.05, [x * 0.27, 0.025, z * 0.22]);
  },

  pendant: (b) => {
    const shade = paint(0x20352f, 0.35, 0.4);
    b.lathe(shade, [[0.2, 0], [0.21, 0.004], [0.17, 0.09], [0.06, 0.15], [0.05, 0.21], [0, 0.215]], [0, 0, 0], { sides: 32 });
    b.lathe(cream, [[0, 0.2], [0.045, 0.2], [0.055, 0.145], [0.165, 0.085], [0.2, 0]], [0, 0, 0], { sides: 32 });
    b.lathe({ name: 'bulb', color: 0xffdcae, glow: 7 }, [[0, 0.03], [0.022, 0.036], [0.034, 0.06], [0.022, 0.1], [0, 0.12]], [0, 0, 0], { sides: 16 });
  },

  // ---- fillers: tall plants, coolant and party glass
  palm: (b) => {
    const bark = paint(0x7a5c3a, 0.95), frond = paint(0x3f7f35, 0.6);
    b.lathe(paint(0x23262b, 0.35), [[0, 0], [0.2, 0], [0.25, 0.36], [0.255, 0.38], [0.23, 0.38], [0.19, 0.06], [0, 0.05]], [0, 0, 0], { sides: 30 }); b.lathe(soil, [[0, 0.33], [0.232, 0.33]], [0, 0, 0]);
    for (let i = 0; i < 9; i++) b.lathe(bark, [[0, 0], [0.05 - i * 0.002, 0], [0.062 - i * 0.002, 0.13], [0, 0.13]], [Math.sin(i * 0.35) * 0.03, 0.33 + i * 0.125, 0], { sides: 12 });
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, long = 0.56 + (i % 3) * 0.1, rise = i < 5 ? 0.42 : 0.14, spots = Array.from({ length: 6 }, (_, k): V3 => { const t = k / 5; return [sin(a) * long * t, 1.46 + rise * Math.sin(t * 2.3) - t * t * (i < 5 ? 0.3 : 0.55), cos(a) * long * t]; });
      b.lump(() => {
        b.tube(frond, spots, 0.007, 5);
        for (let k = 1; k < 6; k++) for (const s of [-1, 1]) { const [x, y, z] = spots[k], w = 0.24 * (1.15 - k * 0.13); b.pillow(frond, [w, 0.006, 0.075], [x + cos(a) * s * w * 0.46, y - 0.03, z - sin(a) * s * w * 0.46], { turn: [0, a + s * 0.45, s * -0.32], sides: 8, rings: 3 }); }
      });
    }
  },
  fern: (b) => {
    b.lathe(paint(0xe6ddcb, 0.5), [[0, 0], [0.15, 0], [0.2, 0.2], [0.19, 0.3], [0.17, 0.3], [0.18, 0.2], [0.13, 0.03], [0, 0.03]], [0, 0, 0], { sides: 28 }); b.lathe(soil, [[0, 0.27], [0.175, 0.27]], [0, 0, 0]);
    for (let i = 0; i < 7; i++) b.lump(() => { for (let k = 0; k < 4; k++) { const a = i * 0.9 + k * 0.26, s = 0.4 + ((i * 3 + k) % 5) * 0.15, [x, z] = [sin(a) * 0.46 * s, cos(a) * 0.46 * s]; b.tube(leaf, [[0, 0.26, 0], [x * 0.5, 0.6, z * 0.5], [x, 0.82 - s * 0.22, z]], 0.005, 5); b.pillow(leaf, [0.085, 0.34, 0.006], [x * 0.95, 0.76 - s * 0.24, z * 0.95], { turn: [0.75 * cos(a), a, 0], sides: 8, rings: 5 }); } });
  },
  'champagne-tower': (b) => {
    const wine: Look = { name: 'drink-champagne', color: 0xf0c65a };
    b.rod(brass, 0.33, 0.016, [0, 0.008, 0], { sides: 40, bevel: 0.004 });
    const rows = [4, 3, 2, 1], gap = 0.108;
    rows.forEach((n, tier) => { for (let i = 0; i < n; i++) for (let k = 0; k < n - i; k++) {
      const at: V3 = [(i + k / 2 - (n - 1) / 2) * gap, 0.017 + tier * 0.137, (k - (n - 1) / 3) * gap * 0.866];
      b.lump(() => { b.lathe(glass, [[0, 0], [0.03, 0.001], [0.004, 0.008], [0.0035, 0.085], [0.03, 0.098], [0.05, 0.115], [0.053, 0.136], [0.0515, 0.136], [0.048, 0.117], [0.028, 0.101], [0, 0.097]], at, { sides: 18 }); b.lathe(wine, [[0, 0.1], [0.028, 0.103], [0.047, 0.119], [0.0495, 0.128], [0, 0.128]], at, { sides: 16 }); });
    } });
  },
  coolant: (b) => {
    const frame = paint(0x2a3038, 0.4, 0.6);
    for (const y of [0.09, 1.86]) b.box(frame, [1.04, 0.14, 0.26], [0, y, 0], { r: 0.012 });
    for (const s of [-1, 1]) b.box(frame, [0.05, 1.7, 0.07], [s * 0.495, 0.97, -0.06]);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.185, hue = i % 2 ? 0xff3aa8 : 0x2ad0ff;
      b.lump(() => { b.rod(glass, 0.062, 1.62, [x, 0.975, 0.02], { sides: 20 }); b.rod({ ...led(hue, 2.2), name: `drink-coolant-${i % 2}` }, 0.05, 1.6, [x, 0.975, 0.02], { sides: 16 }); });
      for (const y of [0.175, 1.775]) b.rod(chrome, 0.07, 0.035, [x, y, 0.02], { sides: 20 });
    }
    b.tube(rubber, [[-0.4, 1.93, 0], [-0.4, 2.03, 0], [0.4, 2.03, 0], [0.4, 1.93, 0]], 0.028, 10);
    b.box(led(0x4dff7a, 3), [0.05, 0.02, 0.004], [0.4, 0.1, 0.131]);
  },
  'pot-rack': (b) => {
    const copper: Look = { name: 'copper', color: 0xc8703c, metal: 1, rough: 0.24 };
    for (const z of [-0.2, 0.2]) b.rod(black, 0.012, 1.3, [0, 0.5, z], { turn: SIDE });
    for (const x of [-0.62, 0, 0.62]) b.rod(black, 0.012, 0.42, [x, 0.5, 0], { turn: HALF });
    for (const s of [-1, 1]) b.tube(chrome, [[s * 0.55, 0.5, 0], [0, 0.95, 0]], 0.004, 5);
    ([[-0.5, -0.2, 0.13, copper], [-0.18, 0.2, 0.1, chrome], [0.12, -0.2, 0.11, copper], [0.38, 0.2, 0.14, dark], [0.56, -0.2, 0.09, chrome]] as [number, number, number, Look][]).forEach(([x, z, r, look]) => b.lump(() => {
      b.box(black, [0.02, 0.2, 0.008], [x, 0.39, z]);
      b.lathe(look, [[0, 0], [r * 0.86, 0], [r, 0.05], [r, 0.09], [r * 0.95, 0.09], [r * 0.95, 0.05], [r * 0.8, 0.008], [0, 0.008]], [x, 0.29 - r, z - 0.04], { turn: HALF, sides: 26 });
    }));
  },

  // ---- shop
  gondola: (b) => {
    b.box(white, [1.2, 1.42, 0.03], [0, 0.73, -0.2]);
    b.box(dark, [1.2, 0.12, 0.42], [0, 0.06, 0]);
    for (const s of [-1, 1]) b.box(dark, [0.03, 1.48, 0.05], [s * 0.6, 0.74, -0.2]);
    for (const y of [0.14, 0.52, 0.86, 1.18]) { const d = y < 0.2 ? 0.4 : 0.34; b.box(white, [1.18, 0.018, d], [0, y, -0.185 + d / 2]); b.box(red, [1.18, 0.034, 0.006], [0, y - 0.002, -0.185 + d + 0.002]); }
  },
  'can-row': (b) => each(b, 12, (i) => can(b, [0xc21f26, 0x1f4f9c, 0x2f8f4a, 0xe3a816][Math.floor(i / 3)], [-0.2475 + Math.floor(i / 2) * 0.099, i % 2 && i > 5 ? 0 : 0, i % 2 ? -0.045 : 0.045], 0.036, 0.122)),
  'cereal-row': (b) => each(b, 6, (i) => { const color = [0xe3631a, 0x1f4f9c, 0x8a1f5a, 0x2f8f4a, 0xe3a816, 0xc21f26][i], x = -0.25 + i * 0.1; b.box(paint(color, 0.7), [0.092, 0.27 + (i % 2) * 0.02, 0.06], [x, 0.135 + (i % 2) * 0.01, 0], { r: 0.001 }); b.pillow(cream, [0.062, 0.07, 0.008], [x, 0.1, 0.031], { sides: 14, rings: 5 }); b.box(white, [0.074, 0.03, 0.001], [x, 0.21, 0.0306], { r: 0.0003 }); }),
  'crisps-row': (b) => each(b, 5, (i) => { const color = [0xc21f26, 0xe3a816, 0x2a7fb8, 0x2f8f4a, 0x6b2a86][i], x = -0.22 + i * 0.11; b.pillow(paint(color, 0.25, 0.3), [0.15, 0.22, 0.075], [x, 0.11, (i % 2) * 0.02], { turn: [-0.12, 0.1 * (i % 3) - 0.1, 0], sides: 18, rings: 9 }); b.pillow(yellow, [0.07, 0.07, 0.01], [x, 0.1, 0.034 + (i % 2) * 0.02], { sides: 12, rings: 4 }); }),
  'soda-row': (b) => each(b, 6, (i) => { const x = -0.25 + i * 0.1, drink: Look = { name: `drink-${i % 3}`, color: [0x3a120a, 0xd96a10, 0x2f9a3c][i % 3] }; b.lathe({ name: 'glass-pet', color: 0xcfe6ea }, [[0, 0], [0.036, 0], [0.042, 0.012], [0.042, 0.2], [0.03, 0.25], [0.013, 0.275], [0.013, 0.29]], [x, 0, 0], { sides: 18 }); b.lathe(drink, [[0, 0.004], [0.039, 0.013], [0.039, 0.198], [0.026, 0.245], [0, 0.245]], [x, 0, 0], { sides: 18 }); b.rod(red, 0.016, 0.018, [x, 0.297, 0]); b.lathe(paint([0xc21f26, 0xf0e6d0, 0xe3a816][i % 3]), [[0.0425, 0.08], [0.043, 0.082], [0.043, 0.16], [0.0425, 0.162]], [x, 0, 0], { sides: 18 }); }),
  'jar-row': (b) => each(b, 6, (i) => { const x = -0.25 + i * 0.1; b.lathe(glass, [[0, 0], [0.036, 0], [0.04, 0.008], [0.04, 0.09], [0.032, 0.105], [0.032, 0.115]], [x, 0, 0], { sides: 18 }); b.lathe({ name: `jam-${i % 3}`, color: [0x7a0d18, 0xc4620e, 0x3a1030][i % 3], rough: 0.15 }, [[0, 0.004], [0.036, 0.008], [0.036, 0.088], [0, 0.09]], [x, 0, 0], { sides: 18 }); b.rod(paint([0xc21f26, 0xf0e6d0][i % 2]), 0.035, 0.016, [x, 0.12, 0]); }),
  'shop-fridge': (b) => {
    const [w, h, d] = [1.3, 1.95, 0.7];
    for (const s of [-1, 1]) b.box(white, [0.04, h, d], [s * (w - 0.04) / 2, h / 2, 0], { r: 0.008 });
    b.box(white, [w - 0.08, 0.2, d], [0, 0.1, 0]); b.box(white, [w - 0.08, 0.2, d], [0, h - 0.1, 0]); b.box(white, [w - 0.08, h - 0.4, 0.03], [0, h / 2, -d / 2 + 0.02]);
    b.box(led(0x35a8ff, 2.4), [w - 0.16, 0.11, 0.006], [0, h - 0.1, d / 2 + 0.002]);
    b.box(led(0xf3fbff, 3.5), [w - 0.12, 0.02, 0.03], [0, h - 0.215, d / 2 - 0.09]);
    b.box(black, [w - 0.16, 0.07, 0.006], [0, 0.1, d / 2 + 0.001]);
    for (const y of [0.22, 0.62, 1.0, 1.36]) b.box(chrome, [w - 0.09, 0.012, d - 0.16], [0, y, -0.04]);
    b.box(white, [0.04, h - 0.4, 0.03], [0, h / 2, d / 2 - 0.03]);
  },
  'shop-fridge-door': (b) => {
    pane(b, [0.54, 1.46, 0.008], [0.3, 0.76, 0]);
    for (const x of [0.018, 0.582]) b.box(black, [0.034, 1.52, 0.028], [x, 0.76, 0]);
    for (const y of [0.017, 1.503]) b.box(black, [0.53, 0.034, 0.028], [0.3, y, 0]);
    b.tube(chrome, [[0.56, 0.5, 0.014], [0.56, 0.52, 0.05], [0.56, 1.0, 0.05], [0.56, 1.02, 0.014]], 0.01, 9);
  },
  checkout: (b) => {
    b.box(blue, [1.9, 0.8, 0.62], [0, 0.45, 0], { r: 0.008 }); b.box(black, [1.9, 0.06, 0.6], [0, 0.03, 0]);
    b.box(steel, [1.96, 0.04, 0.7], [0, 0.87, 0], { r: 0.008 });
    b.box(rubber, [0.98, 0.012, 0.46], [-0.42, 0.893, 0.04], { r: 0.004 });
    b.box(yellow, [1.904, 0.09, 0.008], [0, 0.62, 0.312]);
    b.lump(() => { b.box(black, [0.3, 0.02, 0.3], [0.28, 0.9, 0.04]); b.box(led(0xff2020, 3), [0.18, 0.004, 0.012], [0.28, 0.912, 0.04], { r: 0.001 }); });
    b.lump(() => { b.rod(black, 0.016, 0.34, [0.82, 1.06, -0.22]); b.box(black, [0.16, 0.1, 0.03], [0.82, 1.25, -0.2], { turn: [-0.3, 0, 0], r: 0.006 }); b.box(led(0x9fe8ff, 1.6), [0.13, 0.07, 0.002], [0.82, 1.255, -0.183], { turn: [-0.3, 0, 0], r: 0.0008 }); });
  },
  atm: (b) => {
    b.box(blue, [0.56, 1.5, 0.52], [0, 0.75, -0.03], { r: 0.02 });
    b.box(dark, [0.48, 0.44, 0.04], [0, 1.18, 0.23], { turn: [-0.16, 0, 0], r: 0.01 });
    b.sheet({ name: 'screen', color: 0xffffff, rough: 0.2 }, [0.34, 0.24, 0.004], [0, 1.21, 0.255], [-0.16, 0, 0]);
    b.box(steel, [0.48, 0.03, 0.2], [0, 0.9, 0.3], { turn: [0.2, 0, 0] });
    for (let i = 0; i < 12; i++) b.box(i > 8 ? [red, yellow, green][i - 9] : chrome, [0.034, 0.012, 0.026], [-0.09 + (i % 3) * 0.045, 0.925 - Math.floor(i / 3) * 0.008, 0.25 + Math.floor(i / 3) * 0.034], { turn: [0.2, 0, 0], r: 0.003 });
    b.box(black, [0.3, 0.024, 0.02], [0, 0.72, 0.232]); b.box(led(0x35e07a, 4), [0.3, 0.005, 0.004], [0, 0.745, 0.234]);
    b.box(led(0x2f8bff, 2.4), [0.5, 0.14, 0.01], [0, 1.43, 0.234]);
  },
  'slush-machine': (b) => {
    b.box(steel, [0.62, 0.2, 0.48], [0, 0.1, 0], { r: 0.01 }); b.box(steel, [0.62, 0.52, 0.12], [0, 0.46, -0.18], { r: 0.01 }); b.box(black, [0.56, 0.02, 0.12], [0, 0.2, 0.2]);
    for (const [s, color] of [[-1, 0xd6122a], [0, 0x1a6fe0], [1, 0x35c04a]] as const) b.lump(() => {
      b.box({ name: 'glass-slush', color: 0xdfeff5 }, [0.18, 0.34, 0.3], [s * 0.2, 0.42, 0.03], { r: 0.03 });
      b.box({ name: `drink-slush-${color}`, color }, [0.165, 0.27, 0.285], [s * 0.2, 0.39, 0.03], { r: 0.03 });
      b.box(black, [0.19, 0.03, 0.31], [s * 0.2, 0.605, 0.03], { r: 0.012 });
      b.box(white, [0.03, 0.06, 0.05], [s * 0.2, 0.28, 0.2]); b.rod(red, 0.01, 0.06, [s * 0.2, 0.34, 0.22], { turn: [0.5, 0, 0] });
    });
  },
  gumballs: (b) => {
    b.lathe(red, [[0, 0], [0.16, 0], [0.165, 0.015], [0.05, 0.05], [0.036, 0.09], [0.036, 0.58], [0.1, 0.62], [0.12, 0.64], [0.12, 0.8], [0.13, 0.82], [0, 0.82]], [0, 0, 0], { sides: 28 });
    b.lathe(glass, Array.from({ length: 13 }, (_, i): [number, number] => { const a = -1.05 + (i / 12) * 2.1; return [cos(a) * 0.19, 1.0 + sin(a) * 0.19]; }), [0, 0, 0], { sides: 30 });
    b.lathe(red, [[0.1, 1.16], [0.105, 1.18], [0.06, 1.2], [0, 1.205]], [0, 0, 0]);
    for (let g = 0; g < 5; g++) b.lump(() => { for (let i = 0; i < 13; i++) { const n = g * 13 + i, a = n * 2.4, y = 0.845 + (n / 65) * 0.2, r = Math.sqrt((n * 0.618) % 1) * Math.min(0.155, 0.1 + (y - 0.84) * 0.8); b.lathe(paint([0xe8262f, 0xf2b01e, 0x2f8bd8, 0x35b04a, 0xef6fb0][n % 5], 0.15), [[0, -0.018], [0.0128, -0.0128], [0.018, 0], [0.0128, 0.0128], [0, 0.018]], [sin(a) * r, y, cos(a) * r], { sides: 9 }); } });
    b.box(chrome, [0.09, 0.09, 0.02], [0, 0.72, 0.118]); b.rod(chrome, 0.018, 0.03, [0, 0.735, 0.14], { turn: HALF });
  },
  'magazine-rack': (b) => {
    for (const s of [-1, 1]) b.box(black, [0.02, 1.3, 0.3], [s * 0.4, 0.65, 0]);
    for (const [k, y] of [0.12, 0.5, 0.88].entries()) { b.box(black, [0.78, 0.012, 0.16], [0, y, 0.03 - k * 0.05]); b.box(black, [0.78, 0.05, 0.008], [0, y + 0.03, 0.11 - k * 0.05]); each(b, 4, (i) => b.box(paint([0xe8262f, 0x2f8bd8, 0xf2b01e, 0x6b2a86, 0x2f8f4a][(i + k * 2) % 5], 0.35), [0.17, 0.25, 0.012], [-0.285 + i * 0.19, y + 0.135, 0.05 - k * 0.05], { r: 0.0008, turn: [-0.2, 0, 0] })); }
  },
  basket: (b) => {
    for (const s of [-1, 1]) { b.box(red, [0.4, 0.2, 0.008], [0, 0.11, s * 0.13], { turn: [s * 0.1, 0, 0] }); b.box(red, [0.008, 0.2, 0.26], [s * 0.2, 0.11, 0], { turn: [0, 0, -s * 0.1] }); }
    b.box(red, [0.38, 0.008, 0.25], [0, 0.012, 0]);
    b.tube(black, [[-0.2, 0.2, 0], [-0.17, 0.33, 0], [0.17, 0.33, 0], [0.2, 0.2, 0]], 0.008, 8);
  },

  // ---- greenhouse
  terrarium: (b) => {
    const s = 0.2;
    b.box(brass, [0.44, 0.02, 0.44], [0, 0.01, 0]); b.box(soil, [0.4, 0.07, 0.4], [0, 0.055, 0], { r: 0.01 });
    for (const [x, z, w, d] of [[0, s, 0.4, 0.005], [0, -s, 0.4, 0.005], [s, 0, 0.005, 0.4], [-s, 0, 0.005, 0.4]]) pane(b, [w, 0.4, d], [x, 0.22, z]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.box(brass, [0.012, 0.42, 0.012], [x * s, 0.22, z * s]); b.tube(brass, [[x * s, 0.42, z * s], [0, 0.6, 0]], 0.006, 6); }
    for (const [a, look] of [[0, glass], [PI / 2, glass], [PI, glass], [PI * 1.5, glass]] as const) b.extrude(look, [[-0.195, 0], [0.195, 0], [0, 0.262]], 0.004, [sin(a) * 0.2, 0.425, cos(a) * 0.2], [-0.84, a, 0]);
    bunch(b, 11, 0.17, 0.24, 0.08);
  },
  cloche: (b) => {
    b.lathe(walnut, [[0, 0], [0.13, 0], [0.135, 0.008], [0.13, 0.022], [0, 0.022]], [0, 0, 0]);
    b.lathe(glass, [[0.108, 0.023], [0.108, 0.26], [0.09, 0.315], [0.05, 0.345], [0, 0.352], [0, 0.348], [0.048, 0.341], [0.087, 0.312], [0.1045, 0.259], [0.1045, 0.023]], [0, 0, 0], { sides: 32 });
    b.lathe(glass, [[0, 0], [0.01, 0.004], [0.014, 0.016], [0, 0.028]], [0, 0.35, 0], { sides: 12 });
    b.tube(green, [[0, 0.02, 0], [0.01, 0.12, 0], [-0.004, 0.22, 0.01]], 0.004, 6);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; b.pillow(red, [0.045, 0.06, 0.01], [-0.004 + sin(a) * 0.018, 0.24, 0.01 + cos(a) * 0.018], { turn: [0.5, a, 0], sides: 9, rings: 5 }); }
    for (const [y, a] of [[0.09, 1], [0.14, 3.6]]) b.pillow(leaf, [0.03, 0.07, 0.004], [sin(a) * 0.03, y, cos(a) * 0.03], { turn: [0.8, a, 0], sides: 8, rings: 4 });
  },
  orchid: (b) => {
    b.lathe(china, [[0, 0], [0.05, 0], [0.066, 0.1], [0.07, 0.104], [0.062, 0.1], [0.046, 0.01], [0, 0.008]], [0, 0, 0], { sides: 26 }); b.rod(soil, 0.06, 0.02, [0, 0.085, 0]);
    for (const a of [0.4, 2.5, 4.4]) b.pillow(leaf, [0.05, 0.2, 0.008], [sin(a) * 0.06, 0.14, cos(a) * 0.06], { turn: [0.9 * cos(a), 0, -0.9 * sin(a)], sides: 9, rings: 6 });
    for (const s of [-1, 1]) b.lump(() => { b.tube(green, [[s * 0.01, 0.09, 0], [s * 0.03, 0.35, 0.01], [s * 0.1, 0.5, 0.03], [s * 0.19, 0.5, 0.06]], 0.0035, 6); for (let i = 0; i < 4; i++) { const x = s * (0.07 + i * 0.04), y = 0.46 + (i === 1 ? 0.045 : 0.02 + (i % 2) * 0.012); for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; b.pillow(paint(s > 0 ? 0xd45fa8 : 0xf3e9f4, 0.5), [0.03, 0.036, 0.005], [x + sin(a) * 0.018, y + cos(a) * 0.018, 0.045 + i * 0.006], { turn: [0, 0, -a], sides: 8, rings: 3 }); } b.rod(yellow, 0.005, 0.008, [x, y, 0.05 + i * 0.006], { turn: HALF, sides: 8 }); } });
  },
  cactus: (b) => {
    b.lathe(clay, [[0, 0], [0.09, 0], [0.12, 0.16], [0.135, 0.165], [0.135, 0.2], [0.12, 0.2], [0.115, 0.17], [0, 0.16]], [0, 0, 0], { sides: 28 }); b.rod(soil, 0.113, 0.02, [0, 0.175, 0]);
    const rib = (r: number, h: number, at: V3, turn: V3 = [0, 0, 0]) => { b.lathe(paint(0x3f7a44, 0.7), [[r * 0.8, 0], [r, h * 0.2], [r, h * 0.8], [r * 0.7, h * 0.95], [0, h]], at, { turn, sides: 11 }); };
    rib(0.075, 0.75, [0, 0.17, 0]);
    b.lump(() => { b.tube(paint(0x3f7a44, 0.7), [[0.05, 0.48, 0], [0.15, 0.48, 0], [0.18, 0.52, 0]], 0.036, 10); rib(0.042, 0.28, [0.18, 0.5, 0]); }); b.lump(() => { b.tube(paint(0x3f7a44, 0.7), [[-0.05, 0.38, 0], [-0.13, 0.38, 0], [-0.16, 0.42, 0]], 0.034, 10); rib(0.04, 0.22, [-0.16, 0.4, 0]); });
    b.pillow(paint(0xe84a7a, 0.6), [0.08, 0.05, 0.08], [0, 0.93, 0], { sides: 10, rings: 6 });
  },
  melon: (b) => {
    const shape = (r: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * PI; return [i % 12 ? cos(a) * r : 0, sin(a) * r * 1.12]; });
    b.lathe(paint(0x2f6b2c, 0.35), shape(0.13), [0, 0.13, 0], { turn: SIDE, sides: 26 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.tube(paint(0x86b356, 0.4), Array.from({ length: 9 }, (_, k): V3 => { const t = (k / 8 - 0.5) * 2.7; return [sin(t) * 0.1465, 0.13 + cos(a) * cos(t) * 0.1295, sin(a) * cos(t) * 0.1295]; }), 0.0032, 5); }
    b.lathe(paint(0xc9242e, 0.6), shape(0.112), [0, 0.13, 0], { turn: SIDE, sides: 20 });
  },
  fountain: (b) => {
    b.lathe(stone, [[0, 0], [0.55, 0], [0.57, 0.03], [0.57, 0.28], [0.62, 0.31], [0.62, 0.36], [0.53, 0.36], [0.51, 0.31], [0.5, 0.06], [0, 0.05]], [0, 0, 0], { sides: 36 });
    b.lathe(stone, [[0.12, 0.05], [0.09, 0.12], [0.075, 0.5], [0.1, 0.62], [0.06, 0.66]], [0, 0, 0], { sides: 24 });
    b.lathe(stone, [[0.06, 0.64], [0.28, 0.72], [0.32, 0.76], [0.3, 0.775], [0.26, 0.75], [0.05, 0.7]], [0, 0, 0], { sides: 32 });
    b.lathe(stone, [[0.05, 0.69], [0.035, 0.8], [0.05, 0.92], [0.02, 0.98], [0, 1.0]], [0, 0, 0], { sides: 18 });
    b.lathe({ name: 'drink-pool', color: 0x3b8fa0 }, [[0, 0.27], [0.505, 0.27]], [0, 0, 0], { sides: 36 }); b.lathe({ name: 'drink-pool', color: 0x3b8fa0 }, [[0.045, 0.745], [0.265, 0.758]], [0, 0, 0], { sides: 32 });
  },
  'potting-bench': (b) => {
    legs(b, oak, 0.66, 0.26, 0.86, 0.032);
    for (let i = 0; i < 5; i++) b.box(oak, [1.44, 0.028, 0.124], [0, 0.874, -0.258 + i * 0.129], { r: 0.004 });
    for (let i = 0; i < 4; i++) b.box(oak, [1.36, 0.02, 0.13], [0, 0.26, -0.21 + i * 0.14]);
    for (const x of [-1, 1]) b.box(oak, [0.05, 0.62, 0.04], [x * 0.68, 1.18, -0.3]);
    b.box(oak, [1.42, 0.1, 0.022], [0, 1.42, -0.29]); b.box(oak, [1.42, 0.022, 0.16], [0, 1.16, -0.23]);
  },
  'pot-stack': (b) => { for (const [x, n] of [[-0.1, 5], [0.11, 3]] as const) each(b, n, (i) => b.lathe(clay, [[0, 0], [0.05, 0], [0.072, 0.11], [0.082, 0.112], [0.084, 0.142], [0.074, 0.142], [0.066, 0.112], [0.046, 0.01], [0, 0.008]], [x, i * 0.036, 0], { turn: [0, i, 0], sides: 24 })); },
  'grow-light': (b) => {
    b.box(white, [1.2, 0.06, 0.24], [0, 0.06, 0], { r: 0.012 });
    for (const [i, z] of [-0.07, 0, 0.07].entries()) b.box(led(i === 1 ? 0xffe9d0 : 0xff4fd8, 4), [1.1, 0.014, 0.03], [0, 0.024, z], { r: 0.005 });
    for (const s of [-1, 1]) b.tube(chrome, [[s * 0.4, 0.09, 0], [0, 0.42, 0]], 0.004, 6);
  },
  'hanging-basket': (b) => {
    b.lathe(paint(0x6a4a2a, 0.95), [[0, 0], [0.09, 0.015], [0.17, 0.08], [0.2, 0.17], [0.19, 0.17], [0.15, 0.08], [0, 0.03]], [0, 0, 0], { sides: 26 }); b.lathe(soil, [[0, 0.155], [0.185, 0.155]], [0, 0, 0]);
    bunch(b, 14, 0.3, 0.2, 0.15); for (let i = 0; i < 9; i++) { const a = i * 2.4; b.pillow(paint([0xe84a7a, 0xf2b01e, 0xf3e9f4][i % 3], 0.6), [0.055, 0.055, 0.02], [sin(a) * (0.1 + (i % 3) * 0.05), 0.28 + (i % 4) * 0.02, cos(a) * (0.1 + (i % 3) * 0.05)], { turn: [0.9, a, 0], sides: 9, rings: 4 }); }
    for (const a of [0, 2.1, 4.2]) b.tube(chrome, [[sin(a) * 0.195, 0.17, cos(a) * 0.195], [0, 0.62, 0]], 0.003, 5);
  },
  'garden-chair': (b) => {
    const iron = paint(0xe4e6e2, 0.4, 0.3);
    b.lathe(iron, [[0, 0.44], [0.2, 0.44], [0.205, 0.45], [0.2, 0.46], [0, 0.46]], [0, 0, 0], { sides: 26 });
    for (const a of [0.7, 2.4, 3.9, 5.6]) b.tube(iron, [[sin(a) * 0.17, 0.44, cos(a) * 0.17], [sin(a) * 0.16, 0.22, cos(a) * 0.16], [sin(a) * 0.23, 0, cos(a) * 0.23]], 0.01, 8);
    b.tube(iron, [[-0.18, 0.45, -0.08], [-0.2, 0.7, -0.16], [-0.12, 0.9, -0.2], [0, 0.95, -0.21], [0.12, 0.9, -0.2], [0.2, 0.7, -0.16], [0.18, 0.45, -0.08]], 0.011, 8);
    for (const x of [-0.07, 0, 0.07]) b.tube(iron, [[x, 0.46, -0.17], [x * 1.4, 0.7, -0.18], [x, 0.93, -0.205]], 0.006, 7);
  },
  'garden-table': (b) => {
    const iron = paint(0xe4e6e2, 0.4, 0.3);
    b.lathe(iron, [[0, 0.7], [0.38, 0.7], [0.39, 0.712], [0.38, 0.724], [0, 0.724]], [0, 0, 0], { sides: 36 }); b.rod(iron, 0.02, 0.6, [0, 0.4, 0]);
    for (const a of [0, 2.1, 4.2]) b.tube(iron, [[0, 0.34, 0], [sin(a) * 0.14, 0.2, cos(a) * 0.14], [sin(a) * 0.3, 0.012, cos(a) * 0.3]], 0.013, 8);
  },

  // ---- laboratory
  'pc-tower': (b) => {
    b.box(black, [0.02, 0.46, 0.44], [-0.1, 0.24, 0]); for (const y of [0.02, 0.46]) b.box(black, [0.22, 0.02, 0.44], [0, y, 0]); b.box(black, [0.2, 0.42, 0.01], [0, 0.24, -0.215]); b.box(black, [0.2, 0.42, 0.012], [0, 0.24, 0.214]);
    pane(b, [0.006, 0.42, 0.42], [0.105, 0.24, 0]);
    b.box(paint(0x14321f, 0.5), [0.004, 0.34, 0.3], [-0.085, 0.26, -0.03]); b.box(dark, [0.12, 0.045, 0.27], [-0.02, 0.2, -0.05]); b.box(led(0x35a8ff, 4), [0.1, 0.006, 0.2], [-0.02, 0.226, -0.05]);
    for (const [i, color] of [0xff2d7a, 0x7a3dff, 0x35d6ff].entries()) { b.lathe(led(color, 5), [[0.05, -0.004], [0.057, 0], [0.05, 0.004]], [0, 0.1 + i * 0.135, 0.223], { turn: HALF, sides: 22 }); for (let k = 0; k < 5; k++) b.box(dark, [0.018, 0.045, 0.003], [sin(k * 1.257) * 0.025, 0.1 + i * 0.135 + cos(k * 1.257) * 0.025, 0.222], { turn: [0, 0.4, -k * 1.257], r: 0.001 }); }
    b.lathe(led(0xff2d7a, 5), [[0.032, -0.004], [0.038, 0], [0.032, 0.004]], [-0.05, 0.34, -0.03], { turn: SIDE, sides: 20 });
    for (let i = 0; i < 4; i++) b.box(led([0xff2d7a, 0x7a3dff, 0x35d6ff, 0x3dff9a][i], 4), [0.03, 0.12, 0.005], [-0.07, 0.34, 0.05 + i * 0.012], { r: 0.001 });
  },
  'battery-rack': (b) => {
    const [w, h, d] = [0.9, 1.5, 0.5];
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(yellow, [0.04, h, 0.04], [x * (w / 2 - 0.02), h / 2, z * (d / 2 - 0.02)]);
    for (const [k, y] of [0.12, 0.58, 1.04].entries()) { b.box(yellow, [w - 0.02, 0.03, d - 0.02], [0, y, 0]); each(b, 4, (i) => { const x = -0.315 + i * 0.21; b.box(black, [0.18, 0.28, 0.34], [x, y + 0.156, 0], { r: 0.01 }); b.box(paint(0x2f8bd8), [0.18, 0.05, 0.344], [x, y + 0.26, 0], { r: 0.006 }); for (const s of [-1, 1]) b.rod(s < 0 ? red : black, 0.014, 0.03, [x + s * 0.05, y + 0.31, 0.08]); b.box(led((i + k) % 5 === 3 ? 0xff8a1f : 0x3dff9a, 5), [0.1, 0.012, 0.004], [x, y + 0.12, 0.172], { r: 0.001 }); }); }
    b.box(yellow, [w, 0.03, d], [0, h, 0]);
  },
  'specimen-tank': (b) => {
    b.lathe(steel, [[0, 0], [0.34, 0], [0.35, 0.02], [0.35, 0.18], [0.3, 0.22], [0, 0.22]], [0, 0, 0], { sides: 34 }); b.lathe(steel, [[0, 1.62], [0.3, 1.62], [0.35, 1.66], [0.35, 1.8], [0.28, 1.86], [0, 1.86]], [0, 0, 0], { sides: 34 });
    b.lathe(glass, [[0.285, 0.21], [0.285, 1.63], [0.277, 1.63], [0.277, 0.21]], [0, 0, 0], { sides: 34 });
    b.lathe({ name: 'drink-serum', color: 0x2fd65a }, [[0, 0.222], [0.27, 0.222], [0.27, 1.5], [0, 1.5]], [0, 0, 0], { sides: 30 });
    b.tube(led(0x5dff8a, 6), ring(0.3, 26, 0.235), 0.008, 6); b.tube(led(0x5dff8a, 6), ring(0.3, 26, 1.61), 0.008, 6);
    for (const a of [0.4, 2.5, 4.6]) b.tube(black, [[sin(a) * 0.2, 1.85, cos(a) * 0.2], [sin(a) * 0.32, 1.95, cos(a) * 0.32], [sin(a) * 0.36, 1.7, cos(a) * 0.36]], 0.018, 8);
    b.box(black, [0.18, 0.1, 0.02], [0, 0.1, 0.35]); b.box(led(0x35a8ff, 3), [0.14, 0.05, 0.004], [0, 0.11, 0.362], { r: 0.001 });
  },
  'plasma-globe': (b) => {
    b.lathe(black, [[0, 0], [0.11, 0], [0.115, 0.01], [0.08, 0.1], [0.06, 0.12], [0, 0.12]], [0, 0, 0], { sides: 28 });
    b.lathe(glass, Array.from({ length: 15 }, (_, i): [number, number] => { const a = -1.15 + (i / 14) * (1.15 + PI / 2); return [i === 14 ? 0 : cos(a) * 0.15, 0.25 + sin(a) * 0.15]; }), [0, 0, 0], { sides: 32 });
    b.lathe(led(0xff7ae0, 8), [[0, -0.028], [0.02, -0.02], [0.028, 0], [0.02, 0.02], [0, 0.028]], [0, 0.25, 0], { sides: 14 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, v = sin(i * 1.9) * 1.1, p = (r: number, w: number): V3 => [sin(a + w) * cos(v) * r, 0.25 + sin(v + w) * r, cos(a + w) * cos(v) * r]; b.tube(led(0xa45cff, 7), [p(0.025, 0), p(0.06, 0.2), p(0.1, -0.12), p(0.143, 0.1)], 0.0022, 5); }
  },
  'robot-arm': (b) => {
    const shell = paint(0xe8641a, 0.35);
    b.lathe(dark, [[0, 0], [0.24, 0], [0.24, 0.05], [0.18, 0.08], [0, 0.08]], [0, 0, 0], { sides: 30 }); b.rod(shell, 0.15, 0.22, [0, 0.19, 0], { sides: 26, bevel: 0.02 });
    b.rod(dark, 0.09, 0.28, [0, 0.36, 0], { turn: SIDE, sides: 22, bevel: 0.01 });
    b.lump(() => { b.box(shell, [0.13, 0.6, 0.15], [0, 0.64, 0.05], { turn: [0.18, 0, 0], r: 0.03 }); b.rod(dark, 0.075, 0.22, [0, 0.93, 0.105], { turn: SIDE, sides: 22, bevel: 0.01 }); });
    b.lump(() => { b.box(shell, [0.1, 0.1, 0.55], [0, 1.0, 0.36], { turn: [0.12, 0, 0], r: 0.025 }); b.rod(dark, 0.05, 0.1, [0, 0.965, 0.66], { turn: [PI / 2 + 0.12, 0, 0], sides: 18 }); });
    b.lump(() => { b.box(dark, [0.14, 0.05, 0.05], [0, 0.955, 0.73]); for (const s of [-1, 1]) b.box(chrome, [0.018, 0.035, 0.13], [s * 0.055, 0.945, 0.8], { turn: [0, -s * 0.16, 0] }); });
    b.tube(black, [[0.07, 0.3, -0.1], [0.1, 0.7, -0.03], [0.07, 1.02, 0.1], [0.06, 1.08, 0.4]], 0.013, 8); b.rod(led(0x3dff9a, 5), 0.012, 0.01, [0, 0.26, 0.15], { turn: HALF });
  },
  'lab-bench': (b) => {
    b.box(white, [1.7, 0.78, 0.6], [0, 0.45, -0.02], { r: 0.006 }); b.box(dark, [1.66, 0.08, 0.54], [0, 0.04, -0.03]);
    b.box({ name: 'resin', color: 0x1a1c1f, rough: 0.25 }, [1.76, 0.035, 0.72], [0, 0.86, 0], { r: 0.006 });
    for (let i = 0; i < 4; i++) { b.box(cream, [0.4, 0.68, 0.014], [-0.63 + i * 0.42, 0.46, 0.284], { r: 0.004 }); b.box(chrome, [0.12, 0.012, 0.018], [-0.63 + i * 0.42, 0.74, 0.3]); }
  },
  'holo-table': (b) => {
    b.lathe(dark, [[0, 0], [0.42, 0], [0.43, 0.03], [0.2, 0.12], [0.16, 0.2], [0.16, 0.6], [0.36, 0.76], [0.55, 0.8], [0.56, 0.86], [0, 0.86]], [0, 0, 0], { sides: 40 });
    b.tube(led(0x35d6ff, 6), ring(0.52, 36, 0.864), 0.008, 6); b.tube(led(0x35d6ff, 5), ring(0.165, 24, 0.4), 0.007, 6);
    b.lathe(glass, [[0, 0.862], [0.49, 0.862], [0.49, 0.87], [0, 0.87]], [0, 0, 0], { sides: 40 });
    b.lump(() => { for (const v of [-1, -0.5, 0, 0.5, 1]) b.tube(led(0x35d6ff, 4), ring(cos(v) * 0.24, 24, 1.2 + sin(v) * 0.24), 0.0022, 4); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI; b.tube(led(0x35d6ff, 4), Array.from({ length: 21 }, (_, k): V3 => { const t = (k / 20) * PI * 2; return [sin(t) * cos(a) * 0.24, 1.2 + cos(t) * 0.24, sin(t) * sin(a) * 0.24]; }), 0.0022, 4); } });
  },
  'tesla-coil': (b) => {
    b.box(black, [0.5, 0.16, 0.5], [0, 0.08, 0], { r: 0.012 }); for (let i = 0; i < 6; i++) b.tube(paint(0xc8743a, 0.25, 1), ring(0.21 - i * 0.012, 28, 0.19 + i * 0.025), 0.008, 7);
    b.lathe(paint(0xb5602c, 0.35, 0.9), [[0.07, 0.16], [0.07, 1.12]], [0, 0, 0], { sides: 26 }); for (let i = 0; i < 24; i++) b.tube(paint(0xd98a4a, 0.3, 1), ring(0.071, 20, 0.2 + i * 0.038), 0.003, 4);
    b.lathe(chrome, Array.from({ length: 17 }, (_, i): [number, number] => { const a = (i / 16) * PI * 2 - PI / 2; return [0.19 + cos(a) * 0.075, 1.2 + sin(a) * 0.075]; }), [0, 0, 0], { sides: 36 }); b.rod(chrome, 0.12, 0.012, [0, 1.2, 0]);
    b.lathe(chrome, [[0, -0.035], [0.025, -0.025], [0.035, 0], [0.025, 0.025], [0, 0.035]], [0, 1.31, 0], { sides: 18 });
  },
  'flask-row': (b) => each(b, 5, (i) => { const x = -0.26 + i * 0.13, color = [0x2fd65a, 0xe05a1a, 0x2f8bff, 0xd6289a, 0xf0c81e][i]; b.lathe(glass, i % 2 ? [[0, 0], [0.05, 0], [0.053, 0.008], [0.02, 0.095], [0.018, 0.15], [0.022, 0.154], [0.016, 0.15], [0.017, 0.094], [0.049, 0.009], [0, 0.003]] : [[0, 0], [0.024, 0.003], [0.045, 0.03], [0.047, 0.05], [0.038, 0.076], [0.016, 0.095], [0.015, 0.16], [0.02, 0.164], [0.013, 0.16], [0.014, 0.094], [0.035, 0.074], [0.044, 0.05], [0, 0.004]], [x, 0, 0], { sides: 22 }); b.lathe({ name: `drink-lab-${i}`, color }, i % 2 ? [[0, 0.004], [0.047, 0.009], [0.032, 0.05], [0, 0.05]] : [[0, 0.005], [0.022, 0.006], [0.043, 0.032], [0.043, 0.052], [0, 0.052]], [x, 0, 0], { sides: 22 }); }),
  oscilloscope: (b) => {
    b.box(grey(0x9aa39a), [0.4, 0.22, 0.32], [0, 0.12, 0], { r: 0.012 }); b.box(black, [0.2, 0.17, 0.012], [-0.08, 0.125, 0.16], { r: 0.008 });
    b.sheet({ name: 'screen', color: 0xffffff, rough: 0.2 }, [0.17, 0.13, 0.004], [-0.08, 0.13, 0.168]);
    for (let i = 0; i < 9; i++) b.rod(i % 4 ? black : chrome, 0.012, 0.018, [0.075 + (i % 3) * 0.045, 0.19 - Math.floor(i / 3) * 0.055, 0.168], { turn: HALF, sides: 12 });
    b.tube(black, [[-0.19, 0.2, 0.05], [-0.19, 0.27, 0.05], [0.19, 0.27, 0.05], [0.19, 0.2, 0.05]], 0.009, 8);
  },
  'wall-screen': (b) => {
    b.box(black, [1.9, 1.08, 0.05], [0, 0, 0.03], { r: 0.008 }); b.sheet({ name: 'screen', color: 0xffffff, rough: 0.14 }, [1.86, 1.04, 0.004], [0, 0, 0.0575]); b.box(led(0x35d6ff, 4), [1.7, 0.008, 0.006], [0, -0.548, 0.04]);
  },
  'gas-bottle': (b) => {
    b.lathe(paint(0x2f8f4a, 0.4), [[0, 0], [0.1, 0], [0.108, 0.012], [0.108, 0.86], [0.09, 0.95], [0.04, 1.0], [0, 1.0]], [0, 0, 0], { sides: 26 }); b.lathe(white, [[0.1085, 0.5], [0.109, 0.502], [0.109, 0.66], [0.1085, 0.662]], [0, 0, 0], { sides: 26 });
    b.rod(brass, 0.022, 0.07, [0, 1.03, 0]); b.rod(brass, 0.012, 0.09, [0.03, 1.045, 0], { turn: SIDE }); b.rod(black, 0.036, 0.016, [0, 1.075, 0]);
  },
  drone: (b) => {
    b.box(dark, [0.16, 0.06, 0.2], [0, 0.09, 0], { r: 0.02 }); b.rod(black, 0.022, 0.03, [0, 0.07, 0.11], { turn: HALF }); b.rod(led(0xff2020, 6), 0.009, 0.004, [0, 0.07, 0.127], { turn: HALF });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.lump(() => { b.tube(dark, [[x * 0.06, 0.1, z * 0.07], [x * 0.2, 0.115, z * 0.2]], 0.01, 8); b.rod(black, 0.02, 0.04, [x * 0.2, 0.125, z * 0.2]); b.box(white, [0.21, 0.003, 0.02], [x * 0.2, 0.149, z * 0.2], { turn: [0, x * z * 0.8, 0], r: 0.001 }); b.tube(black, [[x * 0.09, 0.07, z * 0.09], [x * 0.1, 0.0, z * 0.1]], 0.006, 6); });
  },
  'lab-stool': (b) => { b.lathe(chrome, [[0, 0.02], [0.03, 0.02], [0.03, 0.6], [0, 0.6]], [0, 0, 0], { sides: 18 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; b.box(chrome, [0.035, 0.025, 0.24], [sin(a) * 0.12, 0.06, cos(a) * 0.12], { turn: [0, a, 0], r: 0.008 }); b.rod(rubber, 0.024, 0.03, [sin(a) * 0.235, 0.025, cos(a) * 0.235], { turn: [0, a, PI / 2] }); } b.lathe(paint(0x2f8bd8, 0.5), [[0, 0.6], [0.16, 0.6], [0.175, 0.62], [0.17, 0.655], [0.13, 0.67], [0, 0.668]], [0, 0, 0], { sides: 30 }); },

  // ---- garage
  guitar: (b) => guitar(b, paint(0xb3171b, 0.12), 0.46), 'guitar-blue': (b) => guitar(b, paint(0x14507a, 0.12), 0.46), bass: (b) => guitar(b, paint(0x1a1512, 0.14), 0.62),
  'kick-drum': (b) => {
    const shell = paint(0x7a1420, 0.15); drumShell(b, shell, 0.28, 0.42, [0, 0.3, 0], HALF);
    b.rod(paint(0x101010, 0.6), 0.12, 0.004, [0, 0.3, 0.216], { turn: HALF, sides: 26 }); for (const s of [-1, 1]) b.tube(chrome, [[s * 0.2, 0.42, 0.1], [s * 0.34, 0.012, 0.2]], 0.01, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2; b.tube(chrome, [[sin(a) * 0.292, 0.3 + cos(a) * 0.292, -0.2], [sin(a) * 0.292, 0.3 + cos(a) * 0.292, 0.2]], 0.005, 6); }
  },
  snare: (b) => { drumShell(b, chrome, 0.18, 0.15, [0, 0.66, 0]); b.rod(chrome, 0.014, 0.42, [0, 0.36, 0]); for (const a of [0.3, 2.4, 4.5]) { b.tube(chrome, [[0, 0.26, 0], [sin(a) * 0.24, 0.012, cos(a) * 0.24]], 0.009, 8); b.tube(chrome, [[0, 0.54, 0], [sin(a) * 0.17, 0.585, cos(a) * 0.17]], 0.008, 6); } },
  'floor-tom': (b) => { drumShell(b, paint(0x7a1420, 0.15), 0.21, 0.38, [0, 0.42, 0]); for (const a of [0.3, 2.4, 4.5]) b.tube(chrome, [[sin(a) * 0.225, 0.5, cos(a) * 0.225], [sin(a) * 0.225, 0.06, cos(a) * 0.225], [sin(a) * 0.27, 0.01, cos(a) * 0.27]], 0.009, 8); },
  cymbal: (b) => cymbal(b, 0.23, 1.15), 'hi-hat': (b) => { cymbal(b, 0.18, 0.86); b.lathe({ name: 'bronze', color: 0xd0a040, metal: 1, rough: 0.24 }, [[0, -0.028], [0.045, -0.008], [0.18, 0.012], [0.18, 0.0145], [0, -0.022]], [0, 0.832, 0], { sides: 36 }); },
  amp: (b) => {
    cube(b, { name: '~brown_leather', color: 0x2c2826, tile: 0.4, rough: 0.9 }, [0.72, 0.72, 0.3], 0, 0.03); b.box({ name: '~denim_fabric', color: 0x5f5a52, tile: 0.25, rough: 1 }, [0.66, 0.5, 0.012], [0, 0.29, 0.12]); b.box(black, [0.66, 0.12, 0.03], [0, 0.62, 0.12]);
    for (let i = 0; i < 8; i++) b.rod(i === 7 ? chrome : cream, 0.015, 0.02, [-0.26 + i * 0.066, 0.62, 0.143], { turn: HALF, sides: 14 }); b.rod(led(0xff2a20, 6), 0.01, 0.01, [0.29, 0.62, 0.142], { turn: HALF });
    for (const x of [-1, 1]) for (const y of [0.035, 0.685]) b.box(chrome, [0.05, 0.05, 0.31], [x * 0.337, y, 0], { r: 0.012 }); b.tube(rubber, [[-0.13, 0.725, 0], [-0.1, 0.76, 0], [0.1, 0.76, 0], [0.13, 0.725, 0]], 0.012, 8); b.box(white, [0.14, 0.03, 0.006], [-0.22, 0.48, 0.129], { r: 0.002 });
  },
  speaker: (b) => {
    cube(b, paint(0x1b1c1e, 0.7), [0.52, 1.05, 0.44], 0, 0.02); b.box(paint(0x1b1c1e, 0.7), [0.48, 1.0, 0.016], [0, 0.525, 0.19]);
    for (const [y, r] of [[0.33, 0.19], [0.72, 0.13]]) b.lump(() => { b.lathe(chrome, [[r, 0], [r + 0.02, 0], [r + 0.02, 0.01], [r, 0.012]], [0, y, 0.2], { turn: HALF, sides: 34 }); b.lathe(rubber, [[r, 0.01], [r * 0.9, 0.022], [r * 0.8, 0.008], [r * 0.3, -0.03], [r * 0.28, -0.012], [0, 0.0]], [0, y, 0.2], { turn: HALF, sides: 34 }); }); b.box(black, [0.3, 0.09, 0.02], [0, 0.94, 0.2], { r: 0.012 });
  },
  synth: (b) => {
    for (const s of [-1, 1]) { b.tube(black, [[s * 0.42, 0.02, 0.18], [-s * 0.42, 0.78, -0.02]], 0.014, 8); b.tube(black, [[s * 0.42, 0.02, 0.2], [s * 0.42, 0.02, -0.2]], 0.014, 8); }
    b.box(dark, [1.02, 0.08, 0.32], [0, 0.835, 0], { r: 0.012 }); each(b, 5, (o) => { for (let i = 0; i < 7; i++) { const x = -0.472 + (o * 7 + i) * 0.0272; b.box(cream, [0.0255, 0.016, 0.13], [x, 0.884, 0.09], { r: 0.0015 }); if (i !== 2 && i !== 6) b.box(black, [0.014, 0.012, 0.08], [x + 0.0136, 0.897, 0.066], { r: 0.002 }); } });
    b.box(led(0x35d6ff, 2.4), [0.16, 0.004, 0.05], [-0.3, 0.877, -0.09], { r: 0.001 }); for (let i = 0; i < 10; i++) b.rod(i % 3 ? chrome : red, 0.011, 0.018, [-0.13 + i * 0.058, 0.884, -0.09], { sides: 12 });
  },
  'mic-stand': (b) => { b.lathe(black, [[0, 0], [0.15, 0], [0.155, 0.012], [0.02, 0.035], [0, 0.035]], [0, 0, 0], { sides: 28 }); b.rod(chrome, 0.011, 1.44, [0, 0.75, 0]); b.lump(() => { b.rod(black, 0.016, 0.16, [0, 1.52, 0.05], { turn: [1.05, 0, 0] }); b.lathe(chrome, [[0, -0.028], [0.022, -0.02], [0.028, 0], [0.022, 0.02], [0, 0.028]], [0, 1.565, 0.135], { sides: 16 }); }); },
  'record-crate': (b) => { for (const s of [-1, 1]) { b.box(oak, [0.36, 0.3, 0.014], [0, 0.15, s * 0.21]); b.box(oak, [0.014, 0.3, 0.41], [s * 0.173, 0.15, 0]); } b.box(oak, [0.34, 0.014, 0.41], [0, 0.012, 0]); each(b, 14, (i) => b.box(paint([0xe8262f, 0x2f8bd8, 0xf2b01e, 0x171717, 0xe9e4d6, 0x6b2a86, 0x2f8f4a][i % 7], 0.55), [0.312, 0.312, 0.005], [0, 0.178, -0.175 + i * 0.025], { r: 0.0008, turn: [-0.1, 0, 0] })); },
  vinyl: (b) => { b.lathe(black, [[0, 0], [0.15, 0], [0.152, 0.002], [0.15, 0.004], [0, 0.004]], [0, 0, 0], { sides: 40 }); b.lathe(red, [[0, 0.0042], [0.05, 0.0042], [0.05, 0.0046], [0, 0.0046]], [0, 0, 0], { sides: 28 }); },
  'gold-record': (b) => { b.box(black, [0.52, 0.62, 0.03], [0, 0, 0.016], { r: 0.005 }); b.box(paint(0x3a0f14, 0.9), [0.46, 0.56, 0.004], [0, 0, 0.032], { r: 0.001 }); b.lump(() => { b.lathe({ name: 'gold', color: 0xf0b93a, metal: 1, rough: 0.16 }, [[0, 0], [0.15, 0], [0.152, 0.003], [0.15, 0.006], [0.055, 0.004], [0, 0.004]], [0, 0.06, 0.035], { turn: HALF, sides: 44 }); b.rod(cream, 0.045, 0.003, [0, 0.06, 0.041], { turn: HALF, sides: 26 }); }); b.box(brass, [0.2, 0.05, 0.004], [0, -0.19, 0.036]); },
  'disco-ball': (b) => { const tile: Look = { name: 'mirror-tile', color: 0xf2f4f6, metal: 1, rough: 0.05 }; for (let i = 0; i < 13; i++) { const v = ((i + 0.5) / 13 - 0.5) * PI, n = Math.max(4, Math.round(cos(v) * 26)); b.lump(() => { for (let k = 0; k < n; k++) { const a = (k / n) * PI * 2 + i * 0.1; b.sheet(tile, [0.045, 0.045, 0.006], [sin(a) * cos(v) * 0.2, 0.2 + sin(v) * 0.2, cos(a) * cos(v) * 0.2], [0, a, 0]); } }); } b.rod(chrome, 0.03, 0.05, [0, 0.42, 0]); b.lathe(black, Array.from({ length: 11 }, (_, i): [number, number] => { const a = (i / 10 - 0.5) * PI; return [i % 10 ? cos(a) * 0.192 : 0, sin(a) * 0.192]; }), [0, 0.2, 0], { sides: 18 }); },
  workbench: (b) => { legs(b, walnut, 0.8, 0.28, 0.84, 0.04); b.box(walnut, [1.8, 0.06, 0.7], [0, 0.87, 0], { r: 0.006 }); b.box(walnut, [1.64, 0.025, 0.56], [0, 0.24, 0]); for (const z of [-1, 1]) b.box(walnut, [1.6, 0.09, 0.025], [0, 0.78, z * 0.28]); },
  'paint-can': (b) => { b.lathe(chrome, [[0, 0], [0.085, 0], [0.088, 0.006], [0.088, 0.19], [0.092, 0.196], [0.088, 0.202], [0.078, 0.196], [0, 0.196]], [0, 0, 0], { sides: 28 }); b.lathe(paint(0x1f7a8c, 0.5), [[0.0885, 0.03], [0.089, 0.032], [0.089, 0.16], [0.0885, 0.162]], [0, 0, 0], { sides: 28 }); b.lathe({ name: 'drink-paint', color: 0x1f7a8c }, [[0, 0.006], [0.082, 0.006], [0.082, 0.17], [0, 0.17]], [0, 0, 0], { sides: 26 }); b.tube(chrome, hoop(0.09, 12, 0, PI * 0.5, PI * 1.5, 0.17), 0.002, 5); },
  tyres: (b) => each(b, 3, (i) => b.lathe(rubber, [[0.17, 0], [0.26, 0], [0.3, 0.03], [0.312, 0.06], [0.312, 0.13], [0.3, 0.16], [0.26, 0.19], [0.17, 0.19], [0.19, 0.17], [0.26, 0.15], [0.26, 0.04], [0.19, 0.02], [0.17, 0]], [(i % 2) * 0.03, i * 0.191, (i % 3) * 0.02], { sides: 34 })),
  poster: (b) => { b.box(black, [0.72, 0.56, 0.018], [0, 0, 0.01], { r: 0.003 }); b.sheet({ name: 'poster_canvas', color: 0xb8442c, rough: 0.7 }, [0.68, 0.52, 0.004], [0, 0, 0.0205]); },
  'mini-fridge': (b) => { const shell = paint(0x1c1d20, 0.35); b.box(shell, [0.5, 0.8, 0.46], [0, 0.42, -0.02], { r: 0.02 }); b.box(red, [0.49, 0.76, 0.045], [0, 0.42, 0.236], { r: 0.02 }); b.box(chrome, [0.02, 0.2, 0.03], [-0.2, 0.55, 0.27], { r: 0.008 }); b.box(white, [0.2, 0.06, 0.004], [0.06, 0.66, 0.26], { r: 0.001 }); },

  // ---- tools that are only for fun
  'golf-club': (b) => { b.rod(rubber, 0.0135, 0.27, [0, 0.135, 0], { bevel: 0.005 }); for (let i = 0; i < 6; i++) b.rod(red, 0.0139, 0.003, [0, 0.03 + i * 0.04, 0]); b.lathe(chrome, [[0.0085, 0.26], [0.0055, 1.0]], [0, 0, 0], { sides: 14 }); b.pillow(black, [0.13, 0.062, 0.1], [0.045, 1.02, 0], { sides: 26, rings: 14 }); b.box(chrome, [0.006, 0.046, 0.076], [0.107, 1.02, 0], { r: 0.002 }); },
  'folding-chair': (b) => { const frame = paint(0x5a6068, 0.35, 0.7); for (const s of [-1, 1]) { b.tube(frame, [[s * 0.2, 0, 0], [s * 0.21, 0.5, 0], [s * 0.2, 0.88, 0]], 0.0125, 10); b.tube(frame, [[s * 0.18, 0.02, -0.03], [s * 0.185, 0.6, -0.03]], 0.0115, 10); } b.tube(frame, [[-0.2, 0.88, 0], [-0.17, 0.92, 0], [0.17, 0.92, 0], [0.2, 0.88, 0]], 0.0125, 10); for (const y of [0.05, 0.3]) b.tube(frame, [[-0.18, y, -0.03], [0.18, y, -0.03]], 0.01, 8); b.box(frame, [0.38, 0.2, 0.014], [0, 0.77, 0], { r: 0.006 }); b.box(frame, [0.37, 0.36, 0.018], [0, 0.4, -0.012], { r: 0.008 }); },
};
function grey(color: number): Look { return { name: `case-${color.toString(16)}`, color, rough: 0.5, metal: 0.2 }; }
