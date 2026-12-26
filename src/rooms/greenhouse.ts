import { by, door, type Hole, type Place, type RoomPlan, type Wall, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 10, depth: 12, height: 3.6 }, wall = by(size), out = door('s', 3.4);
const glazing = (side: Wall, ...spots: number[]): Hole[] => spots.map((at) => ({ kind: 'window', wall: side, at, width: 2.5, height: 2.3, sill: 0.8 }));
const TOP = 0.89; // of a potting bench
const bench = (n: number, spot: Pick<Place, 'at' | 'turn'>, ...on: Omit<Place, 'in'>[]): Place[] => [{ prop: 'potting-bench', name: `bench ${n}`, ...spot }, ...on.map((p) => ({ ...p, in: `bench ${n}` }))];
const basket = (x: number, z: number): Place => ({ prop: 'hanging-basket', at: [x, 0, z], hang: [0.45, 0.62] });
const grow = (x: number, z: number): Place => ({ prop: 'grow-light', at: [x, 0, z], hang: [0.75, 0.42], turn: PI / 2, lamp: { color: 0xff9ae0, power: 12, range: 7, at: [0, -0.15, 0] } });
const standing = (prop: string, ...spots: [x: number, z: number][]): Place[] => spots.map(([x, z], i) => ({ prop, at: [x, 0.002, z], turn: i * 1.7 }));

export const greenhouse: RoomPlan = {
  id: 'greenhouse', label: 'Penthouse Greenhouse', size, echo: 0.36,
  floor: { surface: 'marble_tiles', tile: 5, kind: 'stone', color: 0xe8efe6 },
  walls: [{ to: size.height, surface: 'painted_plaster_wall', color: 0xe9f0e4, tile: 2.2, kind: 'plaster', tough: 70 }],
  ceiling: { surface: 'painted_plaster_wall', tile: 2.4, glass: 2 },
  trim: { color: 0x2d4a3a },
  holes: [out, ...glazing('n', -3, 0, 3), ...glazing('w', -4, -1.1, 1.8, 4.6), ...glazing('e', -4, -1.1, 1.8, 4.6), ...glazing('s', -2.9, 0.1)],
  rug: { at: [2.6, 2.9], size: [2.6, 2.6], surface: 'quatrefoil_jacquard_fabric', tile: 0.8, color: 0x7fa08a },
  start: { at: [2.4, 5.1], yaw: 0.3 },
  key: { at: [2.4, 3.5, -2.2], aim: [-0.3, 0, 0.2], color: 0xc3d6ff, power: 150, angle: 1.36 },
  fill: { color: 0x8fb0ff, power: 4.5 },
  switches: [{ wall: 's', at: 2.7 }],
  sheets: [],
  things: [
    grow(-3.6, -2.4), grow(3.6, -2.4), { ...grow(-3.6, 2.6) },
    { prop: 'chandelier', at: [2.6, 0, 2.9], hang: [0.5, 0.91], lamp: { color: 0xffd2a0, power: 10, range: 7, at: [0, 0.42, 0] } },
    basket(-1.5, -2.6), basket(1.5, -2.6), basket(-1.5, 1.2), basket(1.2, 1.0), basket(-1.5, 4.2), basket(0, -4.6),
    { prop: 'fountain', at: [0, 0.002, -0.9] },
    // Benches along the glass
    ...bench(0, wall('w', -3.6, 0.002, 0.42), { prop: 'terrarium', at: [-0.4, TOP, 0.02] }, { prop: 'cloche', at: [0.05, TOP, 0] }, { prop: 'cloche', at: [0.42, TOP, 0.05] }, { prop: 'pot-stack', at: [0.2, 0.272, 0] }, { prop: 'watering-can', at: [-0.3, 0.272, 0], turn: 1.5 }, { prop: 'clay-pot', at: [0.23, 1.175, -0.22] }),
    ...bench(1, wall('w', -1.9, 0.002, 0.42), { prop: 'orchid', at: [-0.4, TOP, 0] }, { prop: 'orchid', at: [0.05, TOP, 0.05] }, { prop: 'orchid', at: [0.48, TOP, 0] }, { prop: 'pot-stack', at: [-0.2, 0.272, 0] }, { prop: 'big-pot', at: [0.35, 0.272, 0] }),
    ...bench(2, wall('e', -3.6, 0.002, 0.42), { prop: 'cloche', at: [-0.45, TOP, 0] }, { prop: 'terrarium', at: [0.1, TOP, 0.02] }, { prop: 'orchid', at: [0.5, TOP, 0] }, { prop: 'pot-stack', at: [0, 0.272, 0] }, { prop: 'clay-pot', at: [-0.2, 1.175, -0.22] }, { prop: 'clay-pot', at: [0.45, 1.175, -0.22] }),
    ...bench(3, wall('e', -1.9, 0.002, 0.42), { prop: 'plant', at: [-0.45, TOP, 0] }, { prop: 'cloche', at: [0, TOP, 0.05] }, { prop: 'plant', at: [0.45, TOP, 0] }, { prop: 'watering-can', at: [0.2, 0.272, 0], turn: 0.6 }, { prop: 'pot-stack', at: [-0.3, 0.272, 0] }),
    ...bench(4, wall('w', 2.6, 0.002, 0.42), { prop: 'terrarium', at: [-0.1, TOP, 0.02] }, { prop: 'cloche', at: [-0.5, TOP, 0] }, { prop: 'plant', at: [0.42, TOP, 0] }, { prop: 'pot-stack', at: [0.1, 0.272, 0] }),
    ...bench(5, wall('n', 0, 0.002, 0.42), { prop: 'orchid', at: [-0.45, TOP, 0] }, { prop: 'terrarium', at: [0.05, TOP, 0.02] }, { prop: 'cloche', at: [0.5, TOP, 0.02] }, { prop: 'pot-stack', at: [0, 0.272, 0] }),
    // Big planters and garden figures
    ...standing('palm', [-4.05, -5.1], [4.05, -5.1], [-4.1, 0.35], [4.1, 0], [-4.1, 4.9], [-1.9, -5.05], [1.9, 5.05]),
    ...standing('fern', [-3, -5.4], [3.1, -5.4], [-1.5, 0.9], [1.45, 0.75], [-1.5, -2.5], [1.5, -2.5], [4.4, 2.6], [-0.9, 3.2], [-3.4, 0.6]),
    ...standing('plant', [-2.6, -2.2], [2.6, -2.2], [-2.7, 1.9], [0.7, 3.9], [4.4, 3.6], [-0.6, -3.4], [0.7, -3.4]),
    ...standing('big-pot', [-3.2, 2.3], [3.3, 1.1], [-2.4, 3.7]),
    { prop: 'garden-table', name: 'party', at: [-2.6, 0.002, -0.6] }, { prop: 'champagne-tower', in: 'party', at: [0, 0.727, 0] },
    { prop: 'cactus', at: [-2.4, 0.002, -3.9] }, { prop: 'cactus', at: [2.1, 0.002, -5.4], turn: 1 }, { prop: 'cactus', at: [4.4, 0.002, 1.4], turn: 2 },
    { prop: 'gnome', at: [-1.1, 0.002, 0.4], turn: 0.4 }, { prop: 'gnome', at: [1.1, 0.002, 0.3], turn: -0.5 }, { prop: 'gnome', at: [-3.3, 0.002, 4.9], turn: 2.2 }, { prop: 'gnome', at: [0.9, 0.002, 5.5], turn: PI },
    { prop: 'whale', at: [-2.4, 0.002, 0.9], turn: 0.7 },
    { prop: 'plinth', at: [0.1, 0.002, 5.45] }, { prop: 'bust', at: [0.1, 0.945, 5.45], turn: PI },
    { prop: 'plastic-crate', at: [-2.4, 0.002, 5.3] }, { prop: 'melon', at: [-1.8, 0.002, 5.35], turn: 2 },
    { prop: 'amphora', at: [-0.9, 0.002, 5.5] },
    // Tea under the chandelier
    { prop: 'garden-table', name: 'tea', at: [2.6, 0.014, 2.9] },
    { prop: 'jug', in: 'tea', at: [0, 0.727, 0.02] }, { prop: 'coffee-cup', in: 'tea', at: [-0.2, 0.727, -0.12] }, { prop: 'coffee-cup', in: 'tea', at: [0.22, 0.727, 0.08], turn: 2 }, { prop: 'cake-stand', in: 'tea', at: [0.02, 0.727, -0.22] },
    { prop: 'garden-chair', at: [2.6, 0.014, 2.2] }, { prop: 'garden-chair', at: [1.92, 0.014, 3.05], turn: PI / 2 }, { prop: 'garden-chair', at: [3.28, 0.014, 2.9], turn: -PI / 2 },
    { prop: 'extinguisher', at: [4.65, 0.002, 5.6], turn: PI },
    wayOut(size, out),
  ],
};
