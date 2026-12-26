import { by, door, fuseBox, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 12, depth: 10, height: 3 }, wall = by(size), out = door('s', 4.6);
const GOODS = ['can-row', 'cereal-row', 'soda-row', 'crisps-row', 'jar-row'];
const panel = (x: number, z: number, name?: string): Place => ({ prop: 'light-panel', at: [x, 2.998, z], fixed: 22, name, ...(name ? {} : { lamp: { color: 0xe9f2ff, power: 9, range: 8, at: [0, -0.45, 0] } }) });
let unit = 0;
/** A shelf unit filled two packs to a shelf. */
const shelves = (at: Pick<Place, 'at' | 'turn'>): Place[] => {
  const name = `unit ${unit++}`, n = unit;
  return [{ prop: 'gondola', name, ...at }, ...[0.531, 0.871, 1.191].flatMap((y, row) => [-0.295, 0.295].map((x, k): Place => ({ prop: GOODS[(n + row * 2 + k) % GOODS.length], in: name, at: [x, y, 0] })))];
};
const cooler = (n: number, z: number): Place[] => {
  const name = `cooler ${n}`;
  return [
    { prop: 'shop-fridge', name, ...wall('w', z, 0.002, 0.37) },
    ...[-0.605, 0.003].map((x, i): Place => ({ prop: 'shop-fridge-door', in: name, at: [x, 0.215, 0.365], hinge: -1.7, open: n === 1 && i ? 0.4 : 0 })),
    ...[0.63, 1.01, 1.37].flatMap((y, row) => [-0.3, 0.3].map((x, k): Place => ({ prop: (row + k + n) % 2 ? 'soda-row' : 'can-row', in: name, at: [x, y, 0.02] }))),
    { prop: 'soda-row', in: name, at: [0, 0.23, 0] },
  ];
};

export const store: RoomPlan = {
  id: 'store', label: 'Corner Shop', size, echo: 0.42,
  floor: { surface: 'slab', tile: 0.6, kind: 'stone', color: 0xc3c8ce },
  walls: [
    { to: 0.5, surface: 'subway', tile: 0.5, kind: 'ceramic', tough: 45 },
    { to: size.height, surface: 'painted_plaster_wall', color: 0xf2f0e4, tile: 2.2, kind: 'plaster', tough: 70 },
  ],
  ceiling: { surface: 'ceiling_interior', tile: 1.2, tiles: 1.2, gain: 3 },
  trim: { color: 0x2b5aa0 },
  holes: [
    out,
    { kind: 'window', wall: 's', at: 1.8, width: 2.8, height: 1.7, sill: 0.7 },
    { kind: 'window', wall: 's', at: -1.8, width: 2.8, height: 1.7, sill: 0.7 },
  ],
  start: { at: [4.6, 3.9], yaw: 0.5 },
  key: { on: 'panel', at: [0, 2.9, -0.5], aim: [0, 0, -0.5], color: 0xf2f7ff, power: 74, angle: 1.35 },
  fill: { color: 0x5a8bff, power: 3.4 },
  switches: [{ wall: 's', at: 3.8 }],
  sheets: [{ kind: 'mirror', wall: 'n', at: 4.9, y: 2.1, width: 1.2, height: 0.9 }],
  things: [
    panel(0, -0.5, 'panel'), panel(-3.6, -2), panel(3.6, -2), panel(-3.6, 2.4), panel(3.6, 2.4), { ...panel(0, 3.5), lamp: undefined }, { ...panel(0, -3.5), lamp: undefined },
    // Five rows, close enough for one to bring down the next
    ...[-2.9, -1.6, -0.3, 1.0, 2.3].flatMap((x) => [-1.9, -0.68, 0.54].flatMap((z) => shelves({ at: [x, 0.002, z], turn: PI / 2 }))),
    ...[-2.6, -1.38, 0.1, 1.32, 2.54].flatMap((x) => shelves(wall('n', x, 0.002, 0.25))),
    ...cooler(0, -2.6), ...cooler(1, -1.25), ...cooler(2, 0.1),
    // The till
    { prop: 'checkout', name: 'till', at: [4.4, 0.002, 1.2], turn: -PI / 2 },
    { prop: 'cash-register', in: 'till', at: [0.55, 0.895, -0.02], turn: PI },
    { prop: 'can-row', in: 'till', at: [-0.35, 0.902, 0.02] },
    { prop: 'melon', in: 'till', at: [-0.75, 0.902, 0.02] },
    { prop: 'magazine-rack', ...wall('e', 3.3, 0.002, 0.18) },
    { prop: 'gumballs', at: [3.4, 0.002, 2.7] },
    { prop: 'lab-stool', at: [5.3, 0.002, 1.2] },
    { prop: 'steel-shelf', name: 'smokes', ...wall('e', 0.9, 0.002, 0.27) },
    ...[0.65, 1.155, 1.655].flatMap((y) => [-0.2, -0.07, 0.07, 0.2].map((x): Place => ({ prop: 'bottle-red', in: 'smokes', at: [x, y, 0], turn: x * 20 }))),
    ...fuseBox(size, 'e', 2.1),
    // Machines
    { prop: 'atm', ...wall('e', -2.2, 0.002, 0.32) },
    { prop: 'workbench', name: 'bar', ...wall('e', -3.9, 0.002, 0.37) },
    { prop: 'slush-machine', in: 'bar', at: [-0.45, 0.902, 0] }, { prop: 'coffee-maker', in: 'bar', at: [0.2, 0.902, 0] }, { prop: 'mug', in: 'bar', at: [0.55, 0.902, 0.1] }, { prop: 'mug', in: 'bar', at: [0.7, 0.902, -0.05], turn: 2 },
    // Household goods
    { prop: 'steel-shelf', name: 'home', ...wall('w', 1.6, 0.002, 0.27) },
    ...[0.65, 1.155, 1.655].flatMap((y, row) => [-0.2, -0.07, 0.07, 0.2].map((x, k): Place => ({ prop: (row + k) % 2 ? 'cleaner' : 'bleach', in: 'home', at: [x, y, 0], turn: k }))),
    { prop: 'gallon', in: 'home', at: [-0.12, 0.14, 0] }, { prop: 'gallon', in: 'home', at: [0.12, 0.14, 0], turn: 0.4 },
    { prop: 'table', name: 'fruit', at: [-3.6, 0.002, 3.2] }, ...[-0.42, -0.14, 0.14, 0.42].flatMap((x) => [-0.16, 0.16].map((z): Place => ({ prop: 'melon', in: 'fruit', at: [x, 0.805, z], turn: x * 9 + z }))),
    { prop: 'plastic-crate', at: [-5.4, 0.002, 3] }, { prop: 'jug', at: [-5.4, 0.03, 3] },
    { prop: 'plastic-crate', at: [-5.4, 0.002, 3.6] }, { prop: 'plastic-crate', at: [-5.4, 0.256, 3.6], turn: 0.08 },
    { prop: 'cardboard-box', at: [-4.7, 0.012, 4.4], turn: 0.3 }, { prop: 'cardboard-box', at: [-5.3, 0.012, 4.5] }, { prop: 'cardboard-box', at: [-5.28, 0.36, 4.48], turn: 0.2 },
    { prop: 'basket', at: [3.2, 0.002, 4.3] }, { prop: 'basket', at: [2.7, 0.002, 4.35], turn: 0.2 }, { prop: 'basket', at: [-0.2, 0.002, 1.9], turn: 1.2 },
    { prop: 'table', name: 'offers', at: [0.6, 0.002, 3.1] }, ...[-0.29, 0.29].flatMap((x): Place[] => [{ prop: 'jar-row', in: 'offers', at: [x, 0.805, -0.15] }, { prop: 'can-row', in: 'offers', at: [x, 0.805, 0.15] }]),
    { prop: 'wet-floor-sign', at: [-3.4, 0.002, 1.3], turn: 1 },
    { prop: 'neon-open', ...wall('e', -2.2, 2.3), fixed: 18, lamp: { color: 0xff4a6a, power: 5, range: 5, at: [0, 0, 0.5] } },
    { prop: 'poster', ...wall('w', 3.4, 1.9), fixed: 12 },
    { prop: 'wall-clock', ...wall('n', 3.6, 2.3), fixed: 12 },
    { prop: 'extinguisher', ...wall('e', 4.4, 0.002, 0.28) },
    wayOut(size, out),
  ],
};
