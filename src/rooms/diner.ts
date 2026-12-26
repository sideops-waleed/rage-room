import { by, door, fuseBox, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 11, depth: 9.6, height: 3.1 }, wall = by(size), out = door('s', 4.1);
const TOP = 1.003; // height of the counters
const pendant = (x: number, z: number, lit = false): Place => ({ prop: 'pendant', at: [x, 0, z], hang: [0.85, 0.21], ...(lit ? { lamp: { color: 0xffd9a0, power: 13, range: 8, at: [0, 0.02, 0] } } : {}) });
/** Two benches facing each other over a laid table. */
const booth = (x: number, z: number, ...laid: Omit<Place, 'in'>[]): Place[] => [
  { prop: 'booth', at: [x, 0.002, z - 0.86] }, { prop: 'booth', at: [x, 0.002, z + 0.86], turn: PI }, { prop: 'diner-table', name: `table ${x} ${z}`, at: [x, 0.002, z] },
  { prop: 'sauce-set', in: `table ${x} ${z}`, at: [-0.4, 0.75, 0] }, ...laid.map((p) => ({ ...p, in: `table ${x} ${z}` })),
];
const shelf = (name: string, x: number): Place[] => [
  { prop: 'steel-shelf', name, ...wall('n', x, 0.002, 0.27) },
  ...[0.65, 1.155, 1.655].flatMap((y) => [-0.14, 0.14].map((side): Place => ({ prop: 'plate-stack', in: name, at: [side, y, 0], turn: y + side }))),
  { prop: 'pot', in: name, at: [0, 0.14, 0], turn: 0.4 }, { prop: 'jug', in: name, at: [0, 2.14, 0], turn: 1 },
];

export const diner: RoomPlan = {
  id: 'diner', label: 'Diner', size, echo: 0.62,
  floor: { surface: 'checker', tile: 1, kind: 'stone' },
  walls: [
    { to: 1.2, surface: 'subway', tile: 0.5, kind: 'ceramic', tough: 45 },
    { to: size.height, surface: 'painted_plaster_wall', color: 0x9fd8cc, tile: 2.2, kind: 'plaster', tough: 70 },
  ],
  ceiling: { surface: 'painted_plaster_wall', tile: 2.4, color: 0xfff6e6 },
  trim: { color: 0xb3171b },
  holes: [
    out,
    { kind: 'window', wall: 'w', at: -0.5, width: 2.3, height: 1.4, sill: 1.24 },
    { kind: 'window', wall: 'w', at: 2.9, width: 2.3, height: 1.4, sill: 1.24 },
    { kind: 'window', wall: 's', at: 0.4, width: 2.6, height: 1.4, sill: 1.24 },
  ],
  start: { at: [3.3, 3.9], yaw: 0.45 },
  key: { on: 'main', at: [0.2, 2.3, 0.2], aim: [0, 0, 0], color: 0xffe0b4, power: 100, angle: 1.35 },
  fill: { color: 0xff5a7a, power: 3.4 },
  switches: [{ wall: 's', at: 3.4 }],
  sheets: [{ kind: 'mirror', wall: 'e', at: 2.9, y: 1.75, width: 1.6, height: 1 }],
  things: [
    { ...pendant(0.2, 0.2), name: 'main' }, pendant(-2.4, -1.9, true), pendant(2.4, -1.9, true), pendant(0, -1.9), pendant(-4, 2, true), pendant(-0.4, 3),
    { prop: 'neon-eat', ...wall('n', 0.1, 2.35), fixed: 18, lamp: { color: 0xff4a6a, power: 7, range: 6, at: [0, 0, 0.5] } },
    // The bar
    ...[-2.44, -1.22, 0, 1.22, 2.44].map((x, i): Place => ({ prop: 'diner-counter', name: `bar ${i}`, at: [x, 0.002, -1.9] })),
    ...[-2.6, -1.75, -0.9, -0.05, 0.8, 1.65, 2.5].map((x): Place => ({ prop: 'diner-stool', at: [x, 0.002, -1.12] })),
    { prop: 'cash-register', in: 'bar 4', at: [0.1, TOP, -0.1], turn: PI },
    { prop: 'cake-stand', in: 'bar 3', at: [0.2, TOP, 0] },
    { prop: 'cake-stand', in: 'bar 0', at: [-0.3, TOP, 0] },
    ...([[0, 0.25], [1, -0.3], [1, 0.35], [2, 0], [3, -0.35]] as const).map(([n, x]): Place => ({ prop: 'milkshake', in: `bar ${n}`, at: [x, TOP, 0.12] })),
    ...([[0, 0.05], [1, 0], [2, -0.35], [2, 0.4]] as const).map(([n, x]): Place => ({ prop: 'coffee-cup', in: `bar ${n}`, at: [x, TOP, 0.15], turn: x * 4 })),
    { prop: 'sauce-set', in: 'bar 1', at: [0.1, TOP, -0.12] }, { prop: 'sauce-set', in: 'bar 3', at: [-0.15, TOP, -0.1] },
    { prop: 'plate-stack', in: 'bar 2', at: [0.05, TOP, -0.15] }, { prop: 'plate-stack', in: 'bar 4', at: [-0.4, TOP, -0.1] },
    // The kitchen behind it
    ...shelf('shelf a', -4.9), ...shelf('shelf b', -4.25), ...shelf('shelf c', 4.95),
    ...[-3.2, -1.98, -0.76].map((x, i): Place => ({ prop: 'diner-counter', name: `back ${i}`, ...wall('n', x, 0.002, 0.34) })),
    { prop: 'coffee-maker', in: 'back 0', at: [-0.3, TOP, -0.05] },
    { prop: 'plate-stack', in: 'back 0', at: [0.1, TOP, 0] }, { prop: 'plate-stack', in: 'back 0', at: [0.4, TOP, 0] },
    { prop: 'microwave', in: 'back 1', at: [-0.25, TOP, 0] }, { prop: 'jug', in: 'back 1', at: [0.3, TOP, 0.05] },
    { prop: 'plate-stack', in: 'back 2', at: [-0.35, TOP, 0] }, { prop: 'plate-stack', in: 'back 2', at: [0, TOP, 0] }, { prop: 'plate-stack', in: 'back 2', at: [0.35, TOP, 0] },
    { prop: 'stove', name: 'stove a', ...wall('n', 0.32, 0.002, 0.33) }, { prop: 'stove', name: 'stove b', ...wall('n', 0.86, 0.002, 0.33) },
    { prop: 'pot', in: 'stove a', at: [-0.02, 0.862, 0.02] }, { prop: 'pan', in: 'stove b', at: [0.02, 0.862, 0.12], turn: 0.6 }, { prop: 'brass-pot', in: 'stove b', at: [0, 0.862, -0.1] },
    { prop: 'fridge', ...wall('n', 1.65, 0.002, 0.36) }, { prop: 'fridge', ...wall('n', 2.4, 0.002, 0.36) },
    { prop: 'menu-board', ...wall('n', -2.4, 2.05), fixed: 20 }, { prop: 'menu-board', ...wall('n', 2.6, 2.2), fixed: 20 },
    { prop: 'pot-rack', at: [-1.9, 0, -3.6], hang: [0.35, 0.95] }, { prop: 'jar-row', in: 'back 1', at: [0.25, TOP, -0.2] }, { prop: 'jar-row', in: 'back 0', at: [0.25, TOP, -0.22] },
    { prop: 'cardboard-box', ...wall('n', 3.3, 0.012, 0.35) }, { prop: 'plastic-crate', ...wall('n', 4.0, 0.002, 0.35) }, { prop: 'plastic-crate', ...wall('n', 4.0, 0.256, 0.36) },
    // Booths along the window and the south wall
    ...booth(-4.6, 0.6, { prop: 'milkshake', at: [0.1, 0.75, 0.15] }, { prop: 'coffee-cup', at: [0.3, 0.75, -0.15] }),
    ...booth(-4.6, 3.5, { prop: 'plate-stack', at: [0.2, 0.75, 0] }, { prop: 'coffee-cup', at: [-0.1, 0.75, 0.18] }),
    ...booth(-2.2, 3.5, { prop: 'milkshake', at: [0, 0.75, -0.15] }, { prop: 'milkshake', at: [0.25, 0.75, 0.15] }),
    ...booth(0.4, 3.5, { prop: 'coffee-cup', at: [0.1, 0.75, 0.15] }, { prop: 'cake-stand', at: [0.3, 0.75, 0] }),
    // Tables in the middle
    ...([[-1.6, 1.0], [1.9, 1.0]] as const).flatMap(([x, z]): Place[] => [
      { prop: 'diner-table', name: `middle ${x}`, at: [x, 0.002, z] }, { prop: 'plate-stack', in: `middle ${x}`, at: [-0.3, 0.75, 0] }, { prop: 'sauce-set', in: `middle ${x}`, at: [0, 0.75, 0.1] }, { prop: 'coffee-cup', in: `middle ${x}`, at: [0.3, 0.75, 0.12] }, { prop: 'milkshake', in: `middle ${x}`, at: [0.25, 0.75, -0.15] },
      { prop: 'dining-chair', at: [x - 0.25, 0.002, z - 0.62] }, { prop: 'dining-chair', at: [x + 0.25, 0.002, z + 0.62], turn: PI }, { prop: 'dining-chair', at: [x + 0.92, 0.002, z], turn: -PI / 2 }, { prop: 'dining-chair', at: [x - 0.92, 0.002, z], turn: PI / 2 },
    ]),
    // East wall
    { prop: 'jukebox', ...wall('e', 1.2, 0.002, 0.31), lamp: { color: 0xff7a3a, power: 5, range: 4, at: [0, 0.9, 0.6] } },
    { prop: 'gumballs', ...wall('e', 2.1, 0.002, 0.25) },
    { prop: 'vending', ...wall('e', -0.2, 0.002, 0.42) },
    { prop: 'neon-open', ...wall('e', -1.6, 2.1), fixed: 18 },
    ...fuseBox(size, 'e', -2.7),
    { prop: 'gold-record', ...wall('e', 0.55, 2.2), fixed: 14 },
    { prop: 'wall-clock', ...wall('s', 2.6, 2.2), fixed: 12 },
    { prop: 'extinguisher', ...wall('s', 5.05, 0.002, 0.28) },
    { prop: 'wet-floor-sign', at: [3.9, 0.002, 2.6], turn: 0.4 },
    wayOut(size, out),
  ],
};
