// Objects the scanned library doesn't have, modelled from simple shapes.
import { Build, type Look } from './shapes.ts';

type V3 = [number, number, number];
const walnut: Look = { name: '~walnut_veneer', tile: 1.2, rough: 0.55 }, oak: Look = { name: '~grey_oak_veneer_01', tile: 1.2, rough: 0.6 };
const steel: Look = { name: '~metal_plate', color: 0xb9bcc0, metal: 1, rough: 0.5, tile: 0.8 }, chrome: Look = { name: 'chrome', color: 0xd8dadd, metal: 1, rough: 0.16 };
const brass: Look = { name: 'brass', color: 0xd9a441, metal: 1, rough: 0.2 }, black: Look = { name: 'black', color: 0x101113, rough: 0.42 };
const dark: Look = { name: 'dark', color: 0x24262a, rough: 0.5 }, pale: Look = { name: 'pale', color: 0xc9cac6, rough: 0.5 }, white: Look = { name: 'white', color: 0xe9e9e6, rough: 0.45 };
const paper: Look = { name: 'paper', color: 0xe8e2d2, rough: 0.95 }, grey: Look = { name: 'grey', color: 0x84898f, rough: 0.45, metal: 0.3 };
const led = (color: number, glow = 3): Look => ({ name: `glow-${color.toString(16)}`, color, glow });

/** A hollow cabinet: sides, top, bottom, back and any shelves or uprights. Front is open. */
function carcass(b: Build, look: Look, [w, h, d]: V3, t: number, lift: number, { shelves = [] as number[], uprights = [] as number[] } = {}) {
  const mid = lift + h / 2;
  for (const s of [-1, 1]) b.box(look, [t, h, d], [s * (w - t) / 2, mid, 0]);
  for (const y of [lift + t / 2, lift + h - t / 2, ...shelves]) b.box(look, [w - t * 2, t, d - 0.004], [0, y, 0]);
  for (const x of uprights) b.box(look, [t, h - t * 2, d - 0.01], [x, mid, 0]);
  b.box(look, [w - t * 2, h - t * 2, 0.008], [0, mid, -d / 2 + 0.006], { r: 0.001 });
}
/** A drawer whose front sits at z = 0 with the box behind it. */
function drawer(b: Build, front: Look, inner: Look, [w, h, d]: V3, handle: () => void) {
  b.box(front, [w, h, 0.018], [0, h / 2, 0]);
  for (const s of [-1, 1]) b.box(inner, [0.01, h * 0.72, d], [s * (w / 2 - 0.022), h * 0.42, -d / 2 - 0.009], { r: 0.001 });
  b.box(inner, [w - 0.054, h * 0.72, 0.01], [0, h * 0.42, -d - 0.004], { r: 0.001 });
  b.box(inner, [w - 0.054, 0.008, d], [0, h * 0.08, -d / 2 - 0.009], { r: 0.001 });
  handle();
}
const bar = (b: Build, look: Look, w: number, y: number, z = 0.036) => b.tube(look, [[-w / 2, y, 0.006], [-w / 2, y, z - 0.006], [-w / 2 + 0.008, y, z], [w / 2 - 0.008, y, z], [w / 2, y, z - 0.006], [w / 2, y, 0.006]], 0.0055);

export const MODELS: Record<string, (b: Build) => void> = {
  'tv-flat': (b) => {
    b.box(black, [1.23, 0.71, 0.024], [0, 0.435, 0], { r: 0.005 });
    b.box(dark, [0.86, 0.42, 0.034], [0, 0.35, -0.028], { r: 0.012 });
    b.sheet({ name: 'screen', color: 0xffffff, rough: 0.14 }, [1.206, 0.682, 0.003], [0, 0.438, 0.0135]);
    for (const s of [-1, 1]) { b.box(dark, [0.026, 0.09, 0.03], [s * 0.42, 0.05, -0.004]); b.box(dark, [0.026, 0.012, 0.26], [s * 0.42, 0.006, 0]); }
    b.box(led(0xff3020, 2), [0.008, 0.003, 0.002], [0, 0.084, 0.0125], { r: 0.0005 });
  },
  'coffee-table': (b) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(walnut, [0.05, 0.4, 0.05], [x * 0.5, 0.2, z * 0.27], { r: 0.008 });
    for (const z of [-1, 1]) b.box(walnut, [0.95, 0.05, 0.026], [0, 0.375, z * 0.27]);
    for (const x of [-1, 1]) b.box(walnut, [0.026, 0.05, 0.49], [x * 0.5, 0.375, 0]);
    b.box(walnut, [0.95, 0.018, 0.5], [0, 0.12, 0]);
  },
  'glass-top': (b) => b.box({ name: 'glass', color: 0x9fc4b8 }, [1.16, 0.012, 0.68], [0, 0.006, 0], { r: 0.003 }),
  'robot-vacuum': (b) => {
    b.lathe(dark, [[0, 0.012], [0.156, 0.012], [0.168, 0.02], [0.17, 0.036], [0.17, 0.07], [0.163, 0.082], [0.15, 0.086], [0, 0.086]], [0, 0, 0], { sides: 40 });
    b.lathe(black, [[0, 0], [0.042, 0], [0.042, 0.016], [0.037, 0.02], [0, 0.02]], [0, 0.085, -0.05]);
    b.rod(led(0x35e07a), 0.01, 0.003, [0, 0.087, 0.06]);
    b.tube(pale, Array.from({ length: 13 }, (_, i): V3 => { const a = ((i / 12) - 0.5) * 2.7; return [Math.sin(a) * 0.172, 0.046, Math.cos(a) * 0.172]; }), 0.006, 6);
    for (const s of [-1, 1]) b.rod(black, 0.03, 0.02, [s * 0.11, 0.028, 0], { turn: [0, 0, Math.PI / 2] });
  },
  'fuse-box': (b) => {
    const [w, h, d, t] = [0.38, 0.52, 0.11, 0.006];
    b.box(grey, [w, h, t], [0, 0, t / 2]);
    for (const s of [-1, 1]) { b.box(grey, [t, h, d], [s * (w - t) / 2, 0, d / 2]); b.box(grey, [w - t * 2, t, d], [0, s * (h - t) / 2, d / 2]); }
    b.box(dark, [w - 0.03, h - 0.03, 0.004], [0, 0, 0.055]);
    for (const row of [0.12, -0.02, -0.16]) b.lump(() => {
      b.box(white, [0.29, 0.075, 0.028], [0, row, 0.071]);
      for (let i = 0; i < 8; i++) b.box(i === 5 && row < 0 ? led(0xd02818, 0.4) : black, [0.012, 0.026, 0.02], [-0.122 + i * 0.035, row + 0.004, 0.092], { r: 0.002, turn: [-0.35, 0, 0] });
    });
    b.tube(dark, [[0.1, 0.25, 0.05], [0.1, 0.3, 0.05]], 0.014);
  },
  'fuse-door': (b) => {
    b.box(grey, [0.38, 0.52, 0.006], [0.19, 0, 0]);
    b.box(led(0xe8b70c, 0.05), [0.1, 0.1, 0.002], [0.19, 0.12, 0.004], { r: 0.001, turn: [0, 0, Math.PI / 4] });
    b.extrude(black, [[0.012, 0.05], [-0.022, -0.004], [0.002, -0.004], [-0.012, -0.05], [0.022, 0.008], [-0.002, 0.008]], 0.002, [0.19, 0.12, 0.0058]);
    for (let i = 0; i < 4; i++) b.box(dark, [0.14, 0.006, 0.002], [0.19, -0.14 - i * 0.02, 0.0038], { r: 0.001 });
    b.box(black, [0.02, 0.05, 0.02], [0.35, 0, 0.012]);
  },
  'tv-cabinet': (b) => {
    carcass(b, walnut, [1.7, 0.42, 0.44], 0.022, 0.12, { uprights: [-0.28, 0.28] });
    b.box(walnut, [0.536, 0.016, 0.4], [0, 0.33, -0.01]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.lathe(black, [[0, 0], [0.012, 0], [0.02, 0.122], [0, 0.122]], [x * 0.76, 0, z * 0.16], { sides: 14 });
  },
  'cabinet-drawer': (b) => drawer(b, walnut, oak, [0.536, 0.182, 0.36], () => bar(b, brass, 0.14, 0.12)),
  'cabinet-door': (b) => {
    b.box(walnut, [0.536, 0.37, 0.018], [0.268, 0.185, 0]);
    b.box(walnut, [0.42, 0.26, 0.006], [0.268, 0.185, 0.0115]);
    b.lathe(brass, [[0, 0], [0.006, 0], [0.006, 0.014], [0.014, 0.022], [0.012, 0.03], [0, 0.032]], [0.486, 0.2, 0.009], { turn: [Math.PI / 2, 0, 0], sides: 16 });
  },
  'book-row': (b) => {
    const covers = [0x6b1f1c, 0x1f3a52, 0x2f4a34, 0x7a5a2b, 0x3a2a44, 0x8a8172, 0x27282c, 0x9c4a24, 0x16474a];
    let x = -0.235;
    covers.forEach((color, i) => b.lump(() => {
      const t = [0.034, 0.052, 0.028, 0.06, 0.04, 0.03, 0.055, 0.036, 0.047][i], h = [0.23, 0.26, 0.21, 0.27, 0.225, 0.24, 0.255, 0.2, 0.245][i], d = [0.16, 0.18, 0.15, 0.19, 0.16, 0.17, 0.18, 0.14, 0.17][i];
      const look: Look = { name: `cover-${i}`, color, rough: 0.7 }, z = (0.19 - d) / 2;
      for (const s of [-1, 1]) b.box(look, [0.003, h, d], [x + t / 2 + (s * (t - 0.003)) / 2, h / 2, z], { r: 0.001 });
      b.box(look, [t, h, 0.004], [x + t / 2, h / 2, z + d / 2], { r: 0.0015 });
      b.box(paper, [t - 0.006, h - 0.01, d - 0.008], [x + t / 2, h / 2, z - 0.001], { r: 0.0005 });
      for (const y of [0.72, 0.8]) b.box(brass, [t * 0.9, 0.003, 0.001], [x + t / 2, h * y, z + d / 2 + 0.0022], { r: 0.0003 });
      x += t + 0.002;
    }));
  },
  'floor-lamp': (b) => {
    for (const a of [0, 2.1, 4.2]) b.tube(walnut, [[Math.sin(a) * 0.03, 1.12, Math.cos(a) * 0.03], [Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25]], 0.014, 10);
    b.rod(brass, 0.045, 0.05, [0, 1.13, 0]);
    b.rod(brass, 0.009, 0.2, [0, 1.24, 0]);
    b.rod({ name: 'glow-bulb', color: 0xffd9a0, glow: 12 }, 0.028, 0.08, [0, 1.36, 0], { bevel: 0.02 });
    b.lathe({ name: 'glow-shade', color: 0xf3dfba, glow: 1.5, rough: 0.95 }, [[0.225, 1.2], [0.18, 1.52]], [0, 0, 0], { sides: 36 });
  },
  cushion: (b) => b.pillow({ name: '~quatrefoil_jacquard_fabric', color: 0xd98a52, tile: 0.5, rough: 1 }, [0.46, 0.46, 0.17], [0, 0.23, 0]),
  door: (b) => {
    const [w, h] = [0.88, 2.04];
    for (const x of [0.06, w - 0.06]) b.box(walnut, [0.12, h, 0.042], [x, h / 2, 0]);
    for (const [y, t] of [[0.11, 0.22], [0.95, 0.16], [h - 0.07, 0.14]]) b.box(walnut, [w - 0.24, t, 0.042], [w / 2, y, 0]);
    for (const [lo, hi] of [[0.22, 0.87], [1.03, h - 0.14]]) { b.box(walnut, [w - 0.24, hi - lo, 0.014], [w / 2, (lo + hi) / 2, 0]); b.box(walnut, [w - 0.36, hi - lo - 0.12, 0.03], [w / 2, (lo + hi) / 2, 0], { r: 0.012 }); }
    for (const s of [-1, 1]) {
      b.box(brass, [0.036, 0.16, 0.006], [w - 0.06, 1, s * 0.0235]);
      b.tube(brass, [[w - 0.06, 1.02, s * 0.024], [w - 0.06, 1.02, s * 0.062], [w - 0.075, 1.02, s * 0.07], [w - 0.18, 1.02, s * 0.07]], 0.0095, 10);
    }
  },
  'office-door': (b) => {
    const [w, h] = [0.88, 2.04], steelPlate = steel;
    b.box(oak, [w, h, 0.042], [w / 2, h / 2, 0]);
    for (const s of [-1, 1]) {
      b.box(steelPlate, [w - 0.08, 0.2, 0.002], [w / 2, 0.14, s * 0.0218], { r: 0.0005 });
      b.box(dark, [0.17, 0.72, 0.004], [w - 0.24, 1.46, s * 0.0215], { r: 0.001 });
      b.tube(chrome, [[w - 0.07, 1.02, s * 0.02], [w - 0.07, 1.02, s * 0.058], [w - 0.085, 1.02, s * 0.066], [w - 0.19, 1.02, s * 0.066]], 0.01, 10);
    }
  },
  monitor: (b) => {
    b.box(black, [0.6, 0.355, 0.022], [0, 0.34, 0], { r: 0.006 });
    b.box(dark, [0.26, 0.18, 0.03], [0, 0.34, -0.024], { r: 0.01 });
    b.sheet({ name: 'screen', color: 0xffffff, rough: 0.2 }, [0.58, 0.326, 0.002], [0, 0.345, 0.0115]);
    b.box(steel, [0.06, 0.25, 0.018], [0, 0.17, -0.045], { turn: [0.08, 0, 0] });
    b.box(steel, [0.24, 0.012, 0.2], [0, 0.006, -0.02], { r: 0.005 });
  },
  keyboard: (b) => {
    b.box(dark, [0.44, 0.014, 0.145], [0, 0.009, 0], { r: 0.004, turn: [0.05, 0, 0] });
    for (let row = 0; row < 5; row++) b.lump(() => {
      const wide = row === 4, count = wide ? 7 : 15, step = 0.42 / count;
      for (let i = 0; i < count; i++) b.box(black, [step - 0.003, 0.008, 0.022], [-0.21 + step * (i + 0.5), 0.0215 - row * 0.0013, -0.052 + row * 0.026], { r: 0.002, turn: [0.05, 0, 0] });
    });
  },
  mug: (b) => {
    const glaze: Look = { name: 'glaze', color: 0x2f5d73, rough: 0.18 };
    b.lathe(glaze, [[0, 0], [0.034, 0], [0.039, 0.004], [0.041, 0.02], [0.041, 0.095], [0.0395, 0.097], [0.0375, 0.095], [0.0375, 0.01], [0, 0.008]], [0, 0, 0], { sides: 26 });
    b.tube(glaze, Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI; return [0.039 + Math.sin(a) * 0.027, 0.05 + Math.cos(a) * 0.028, 0]; }), 0.0052, 8);
  },
  printer: (b) => {
    b.box(pale, [0.52, 0.3, 0.44], [0, 0.16, 0], { r: 0.014 });
    b.box(dark, [0.5, 0.06, 0.42], [0, 0.345, -0.005], { r: 0.01 });
    b.box(pale, [0.52, 0.045, 0.45], [0, 0.4, 0], { r: 0.014 });
    b.box(black, [0.36, 0.05, 0.02], [-0.03, 0.27, 0.212], { r: 0.002 });
    b.box(dark, [0.4, 0.085, 0.02], [0, 0.07, 0.216], { r: 0.004 });
    b.box(dark, [0.34, 0.01, 0.13], [-0.03, 0.245, 0.27], { r: 0.003, turn: [-0.12, 0, 0] });
    b.box(paper, [0.21, 0.012, 0.13], [-0.03, 0.257, 0.265], { r: 0.0005, turn: [-0.12, 0, 0] });
    b.box(dark, [0.15, 0.012, 0.075], [0.16, 0.42, 0.18], { r: 0.003, turn: [0.5, 0, 0] });
    b.box(led(0x67c8ff, 1.6), [0.07, 0.004, 0.036], [0.145, 0.427, 0.183], { r: 0.001, turn: [0.5, 0, 0] });
    b.box(led(0x35e07a, 3), [0.01, 0.004, 0.01], [0.21, 0.427, 0.183], { r: 0.001, turn: [0.5, 0, 0] });
  },
  'water-cooler': (b) => {
    b.box(white, [0.32, 0.98, 0.32], [0, 0.49, 0], { r: 0.018 });
    b.box(dark, [0.22, 0.24, 0.012], [0, 0.74, 0.157], { r: 0.006 });
    b.box(grey, [0.22, 0.02, 0.09], [0, 0.61, 0.19], { r: 0.005 });
    for (const [x, color] of [[-0.05, 0x2b6fd6], [0.05, 0xc93a2c]] as const) { b.box(white, [0.03, 0.03, 0.05], [x, 0.79, 0.185]); b.box({ name: `tap-${color}`, color, rough: 0.4 }, [0.026, 0.012, 0.03], [x, 0.812, 0.2]); }
    b.lathe(white, [[0, 0.98], [0.11, 0.98], [0.12, 0.985], [0.105, 1.01], [0.05, 1.012], [0, 1.0]], [0, 0, 0]);
  },
  'water-bottle': (b) => {
    const blue: Look = { name: 'glass-blue', color: 0x6fb0e0 };
    b.lathe(blue, [[0.03, 0], [0.03, 0.05], [0.06, 0.075], [0.125, 0.11], [0.136, 0.13], [0.136, 0.2], [0.13, 0.21], [0.136, 0.22], [0.136, 0.29], [0.13, 0.3], [0.136, 0.31], [0.136, 0.38], [0.12, 0.405], [0, 0.41]], [0, 0, 0], { sides: 32 });
    b.lathe({ name: 'drink-water', color: 0x4f88b8 }, [[0, 0.004], [0.026, 0.004], [0.027, 0.052], [0.057, 0.079], [0.12, 0.114], [0.129, 0.135], [0.129, 0.3], [0, 0.3]], [0, 0, 0], { sides: 32 });
  },
  'server-rack': (b) => {
    const [w, h, d] = [0.6, 1.3, 0.7];
    for (const s of [-1, 1]) b.box(black, [0.02, h, d], [s * (w - 0.02) / 2, h / 2 + 0.06, 0]);
    for (const y of [0.075, h + 0.05]) b.box(black, [w - 0.04, 0.024, d], [0, y, 0]);
    b.box(black, [w - 0.04, h - 0.05, 0.01], [0, h / 2 + 0.06, -d / 2 + 0.008]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.rod(dark, 0.03, 0.03, [x * 0.24, 0.032, z * 0.28], { turn: [0, 0, Math.PI / 2] });
    for (let u = 0; u < 7; u++) b.lump(() => {
      const y = 0.18 + u * 0.168, tall = u % 3 !== 2;
      b.box(u % 2 ? dark : grey, [0.53, tall ? 0.15 : 0.09, 0.58], [0, y, 0.02], { r: 0.004 });
      for (const s of [-1, 1]) b.box(steel, [0.016, 0.07, 0.02], [s * 0.255, y, 0.32]);
      if (tall) for (let i = 0; i < 6; i++) { b.box(black, [0.068, 0.12, 0.012], [-0.19 + i * 0.076, y, 0.314], { r: 0.002 }); b.box(led(i % 4 === 3 ? 0xffa52a : 0x38f08a, 4), [0.006, 0.006, 0.003], [-0.17 + i * 0.076, y - 0.05, 0.3215], { r: 0.001 }); }
      else for (let i = 0; i < 9; i++) { b.box(black, [0.03, 0.03, 0.006], [-0.2 + i * 0.045, y, 0.312], { r: 0.001 }); b.box(led(0x3aa8ff, 4), [0.006, 0.004, 0.003], [-0.2 + i * 0.045, y + 0.024, 0.311], { r: 0.001 }); }
    });
  },
  partition: (b) => {
    const [w, h] = [1.5, 1.3];
    for (const s of [-1, 1]) b.box(steel, [0.035, h, 0.05], [s * (w - 0.035) / 2, h / 2 + 0.03, 0]);
    for (const y of [0.05, h + 0.012]) b.box(steel, [w - 0.07, 0.035, 0.05], [0, y, 0]);
    b.box({ name: '~denim_fabric', color: 0x9fb4c8, tile: 0.7, rough: 1 }, [w - 0.07, h - 0.06, 0.036], [0, h / 2 + 0.03, 0]);
    for (const s of [-1, 1]) b.box(steel, [0.05, 0.03, 0.42], [s * (w / 2 - 0.05), 0.015, 0]);
  },
  'office-chair': (b) => {
    const cloth: Look = { name: '~denim_fabric', color: 0x3f454d, tile: 0.4, rough: 1 };
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      b.box(black, [0.045, 0.03, 0.29], [x * 0.155, 0.085, z * 0.155], { turn: [0.09, a, 0], r: 0.008 });
      b.rod(dark, 0.028, 0.045, [x * 0.285, 0.028, z * 0.285], { turn: [0, a, Math.PI / 2] });
      b.rod(black, 0.009, 0.05, [x * 0.285, 0.06, z * 0.285]);
    }
    b.rod(black, 0.032, 0.2, [0, 0.19, 0]);
    b.rod(chrome, 0.018, 0.16, [0, 0.35, 0]);
    b.box(black, [0.22, 0.03, 0.22], [0, 0.435, 0]);
    b.box(cloth, [0.5, 0.085, 0.48], [0, 0.49, 0.02], { r: 0.035 });
    b.box(black, [0.06, 0.4, 0.02], [0, 0.6, -0.25], { turn: [-0.08, 0, 0] });
    b.box(cloth, [0.46, 0.56, 0.075], [0, 0.88, -0.255], { r: 0.032, turn: [-0.1, 0, 0] });
    for (const s of [-1, 1]) { b.tube(black, [[s * 0.21, 0.44, 0], [s * 0.29, 0.46, 0], [s * 0.295, 0.5, 0], [s * 0.295, 0.68, 0]], 0.013); b.box(black, [0.065, 0.028, 0.27], [s * 0.295, 0.69, 0.02], { r: 0.012 }); }
  },
  'filing-cabinet': (b) => {
    const [w, h, d, t] = [0.47, 1.33, 0.6, 0.01];
    for (const s of [-1, 1]) b.box(grey, [t, h, d], [s * (w - t) / 2, h / 2, 0]);
    for (const y of [0.02, 0.345, 0.67, 0.995, h - t / 2]) b.box(grey, [w - t * 2, y === 0.02 ? 0.04 : t, d - 0.004], [0, y, 0]);
    b.box(grey, [w - t * 2, h, t], [0, h / 2, -d / 2 + t / 2]);
  },
  'filing-drawer': (b) => drawer(b, grey, dark, [0.444, 0.306, 0.52], () => {
    bar(b, chrome, 0.12, 0.17, 0.034);
    b.box(paper, [0.08, 0.035, 0.002], [0, 0.23, 0.01], { r: 0.0005 });
    for (let i = 0; i < 9; i++) b.box(i % 3 ? paper : { name: 'folder', color: 0xc08a3a, rough: 0.9 }, [0.36, 0.23, 0.012], [0, 0.145, -0.09 - i * 0.045], { r: 0.0005, turn: [-0.12, 0, 0] });
  }),
  bin: (b) => b.lathe(dark, [[0, 0.004], [0.105, 0.004], [0.11, 0.01], [0.145, 0.33], [0.152, 0.335]], [0, 0, 0], { sides: 30 }),
  'paper-stack': (b) => { for (let i = 0; i < 6; i++) b.lump(() => b.box(paper, [0.21, 0.016, 0.297], [((i * 7) % 5) * 0.002 - 0.004, 0.008 + i * 0.0162, 0], { r: 0.0004, turn: [0, ((i * 3) % 4) * 0.02 - 0.03, 0] })); },
  'light-panel': (b) => {
    b.box(white, [1.24, 0.05, 0.3], [0, -0.025, 0], { r: 0.004 });
    b.box({ name: 'glow-panel', color: 0xf2f6ff, glow: 5 }, [1.18, 0.012, 0.25], [0, -0.054, 0], { r: 0.003 });
  },
  plinth: (b) => {
    const stone: Look = { name: '~marble_01', tile: 1.1, rough: 0.35 };
    for (const [w, h, y] of [[0.5, 0.08, 0.04], [0.45, 0.03, 0.095], [0.38, 0.74, 0.48], [0.43, 0.03, 0.865], [0.5, 0.06, 0.91]]) b.box(stone, [w, h, w], [0, y, 0], { r: 0.006 });
  },
  'display-case': (b) => {
    const pane: Look = { name: 'glass', color: 0xa8c4c0 }, [w, h] = [0.44, 0.5];
    for (const s of [-1, 1]) { b.box(pane, [w, h, 0.005], [0, h / 2, s * (w / 2 - 0.003)], { r: 0.001 }); b.box(pane, [0.005, h, w - 0.012], [s * (w / 2 - 0.003), h / 2, 0], { r: 0.001 }); }
    b.box(pane, [w, 0.006, w], [0, h + 0.003, 0], { r: 0.001 });
  },
  stanchion: (b) => {
    b.lathe(brass, [[0, 0], [0.155, 0], [0.16, 0.008], [0.15, 0.022], [0.07, 0.04], [0.028, 0.055], [0.023, 0.08], [0.023, 0.86], [0.032, 0.868], [0.032, 0.9], [0.023, 0.908], [0.014, 0.925], [0.03, 0.945], [0.036, 0.968], [0.03, 0.992], [0.012, 1.004], [0, 1.006]], [0, 0, 0], { sides: 28 });
  },
  mallet: (b) => {
    const band: Look = { name: 'band', color: 0xc8291c, rough: 0.35 };
    b.rod(walnut, 0.021, 0.98, [0, 0.49, 0], { bevel: 0.008 });
    for (let i = 0; i < 6; i++) b.rod(black, 0.0235, 0.022, [0, 0.05 + i * 0.034, 0]);
    b.lathe(walnut, [[0, -0.23], [0.13, -0.23], [0.15, -0.21], [0.162, -0.1], [0.165, 0], [0.162, 0.1], [0.15, 0.21], [0.13, 0.23], [0, 0.23]], [0, 0.95, 0], { turn: [0, 0, Math.PI / 2], sides: 40 });
    for (const s of [-1, 1]) b.lathe(band, [[0.1, -0.022], [0.17, -0.022], [0.172, 0], [0.17, 0.022], [0.1, 0.022]], [s * 0.15, 0.95, 0], { turn: [0, 0, Math.PI / 2], sides: 40 });
  },
  launcher: (b) => {
    // Points along +Y, held at the origin.
    b.lathe({ name: 'enamel', color: 0x3d4b40, metal: 0.25, rough: 0.42 }, [[0.121, -0.3], [0.13, -0.3], [0.132, -0.28], [0.132, 0.5], [0.146, 0.52], [0.146, 0.58], [0.121, 0.58], [0.119, 0.56], [0.119, -0.28], [0.121, -0.3]], [0, 0, -0.17], { sides: 36 });
    b.lathe(black, [[0, 0], [0.128, 0], [0.13, 0.02], [0, 0.02]], [0, -0.31, -0.17]);
    for (const y of [-0.2, 0.08, 0.36]) b.lathe(brass, [[0.128, -0.014], [0.139, -0.014], [0.139, 0.014], [0.128, 0.014]], [0, y, -0.17], { sides: 36 });
    b.box(black, [0.036, 0.05, 0.12], [0, 0, 0], { r: 0.01 });
    b.box(black, [0.034, 0.045, 0.11], [0, 0.26, 0], { r: 0.01 });
  },
  'bowling-ball': (b) => {
    b.lathe({ name: 'ball', color: 0x14213f, rough: 0.08 }, Array.from({ length: 19 }, (_, i): [number, number] => { const a = (i / 18 - 0.5) * Math.PI; return [i % 18 ? Math.cos(a) * 0.108 : 0, Math.sin(a) * 0.108]; }), [0, 0, 0], { sides: 32 });
    for (const [x, z] of [[-0.016, 0], [0.016, 0], [0, -0.036]]) b.rod(black, 0.011, 0.004, [x, 0.1045, z]);
  },
};
