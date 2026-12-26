import { by, door, fuseBox, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 11.5, depth: 10.5, height: 3.2 }, wall = by(size), out = door('s', -4.2);
const TOP = 0.88; // of a lab bench
const panel = (x: number, z: number, name?: string): Place => ({ prop: 'light-panel', at: [x, 3.198, z], fixed: 22, name, ...(name ? {} : { lamp: { color: 0xc4dcff, power: 13, range: 8, at: [0, -0.45, 0] } }) });
const bench = (n: number, spot: Pick<Place, 'at' | 'turn'>, ...on: Omit<Place, 'in'>[]): Place[] => [{ prop: 'lab-bench', name: `bench ${n}`, ...spot }, ...on.map((p) => ({ ...p, in: `bench ${n}` }))];
const computer = (x: number): Omit<Place, 'in'>[] => [{ prop: 'monitor', at: [x, TOP, -0.12] }, { prop: 'keyboard', at: [x, TOP, 0.18] }, { prop: 'pc-tower', at: [x + 0.48, TOP, -0.05], turn: -0.25 }];

export const lab: RoomPlan = {
  id: 'lab', label: 'Tech Lab', size, echo: 0.5,
  floor: { surface: 'slab', tile: 1.2, kind: 'stone', color: 0x9aa2ab },
  walls: [
    { to: 0.9, surface: 'subway', tile: 0.5, color: 0x8fa3b8, kind: 'ceramic', tough: 45 },
    { to: size.height, surface: 'painted_plaster_wall', color: 0xcfdae6, tile: 2.2, kind: 'plaster', tough: 70 },
  ],
  ceiling: { surface: 'ceiling_interior', tile: 1.2, tiles: 1.2, gain: 2.4 },
  trim: { color: 0x3b4652 },
  holes: [out, { kind: 'window', wall: 'e', at: 1.4, width: 2.6, height: 1.5, sill: 1.1 }],
  start: { at: [-3.4, 4.2], yaw: -0.55 },
  key: { on: 'panel', at: [0, 3.1, -0.4], aim: [0, 0, -0.4], color: 0xdfeaff, power: 112, angle: 1.36 },
  fill: { color: 0x35d6ff, power: 3.4 },
  switches: [{ wall: 's', at: -3.5 }],
  sheets: [{ kind: 'board', wall: 's', at: 1.2, y: 1.65, width: 2.6, height: 1.2 }],
  things: [
    panel(0, -0.4, 'panel'), panel(-3.8, -2.2), panel(3.8, -2.2), panel(3.8, 2.4), panel(-3.8, 2.4), { ...panel(0, 3.6), lamp: undefined },
    // The coil, roped off by nothing at all
    { prop: 'tesla-coil', at: [0, 0.002, -1.2] },
    { prop: 'holo-table', at: [-2.4, 0.002, 1.2], lamp: { color: 0x35d6ff, power: 6, range: 5, at: [0, 1.3, 0] } },
    { prop: 'drone', at: [1.9, 1.75, 0.3] }, { prop: 'drone', at: [-3.6, 1.9, 2.9] },
    { prop: 'robot-arm', at: [2.9, 0.002, 1.2], turn: -0.6 },
    { prop: 'cardboard-box', at: [2.4, 0.012, 1.95], turn: 0.4 },
    // Tanks
    ...[-1.7, -0.6].map((x): Place => ({ prop: 'specimen-tank', ...wall('n', x, 0.002, 0.42) })), { prop: 'specimen-tank', ...wall('n', 0.5, 0.002, 0.42), lamp: { color: 0x4dff7a, power: 6, range: 5, at: [0, 1, 0.6] } },
    // Servers and batteries
    ...[-5.2, -4.55, -3.9, -3.25].map((x): Place => ({ prop: 'server-rack', ...wall('n', x, 0.002, 0.4) })),
    { prop: 'battery-rack', ...wall('w', -3.3, 0.002, 0.28) }, { prop: 'battery-rack', ...wall('w', -2.25, 0.002, 0.28) }, { prop: 'battery-rack', ...wall('n', 4.9, 0.002, 0.28) },
    ...[2.0, 2.3, 2.6, 2.9].map((x): Place => ({ prop: 'gas-bottle', ...wall('n', x, 0.002, 0.16) })),
    { prop: 'wall-screen', ...wall('n', 2.9, 2.1), fixed: 30 }, { prop: 'wall-screen', ...wall('w', 1.2, 1.95), fixed: 30 },
    // Benches
    ...bench(0, wall('w', 0.3, 0.002, 0.38), ...computer(-0.35), { prop: 'flask-row', at: [0.55, TOP, 0.1] }),
    ...bench(1, wall('w', 2.1, 0.002, 0.38), ...computer(-0.35), { prop: 'plasma-globe', at: [0.6, TOP, 0] }),
    ...bench(2, wall('e', -2.6, 0.002, 0.38), { prop: 'microscope', at: [-0.55, TOP, 0] }, { prop: 'flask-row', at: [-0.1, TOP, 0.12] }, { prop: 'oscilloscope', at: [0.5, TOP, -0.05] }, { prop: 'multimeter', at: [0.2, TOP, -0.1] }),
    ...bench(3, wall('e', -0.8, 0.002, 0.38), { prop: 'flask-row', at: [-0.45, TOP, 0.1] }, { prop: 'plasma-globe', at: [0, TOP, 0] }, { prop: 'microscope', at: [0.5, TOP, 0] }),
    ...bench(4, { at: [2.6, 0.002, -1.9], turn: 0 }, ...computer(-0.4), { prop: 'oscilloscope', at: [0.55, TOP, 0] }),
    ...bench(5, { at: [2.6, 0.002, -2.64], turn: PI }, { prop: 'flask-row', at: [-0.4, TOP, 0] }, { prop: 'flask-row', at: [0.3, TOP, 0.1] }, { prop: 'multimeter', at: [0.7, TOP, 0] }),
    ...bench(6, { at: [0.3, 0.002, 2.1], turn: 0 }, ...computer(-0.4), { prop: 'flask-row', at: [0.55, TOP, 0.1] }),
    ...bench(7, { at: [0.3, 0.002, 1.36], turn: PI }, { prop: 'oscilloscope', at: [-0.5, TOP, 0] }, { prop: 'microscope', at: [0, TOP, 0] }, { prop: 'plasma-globe', at: [0.55, TOP, 0] }),
    { prop: 'coolant', ...wall('w', -1.15, 0.002, 0.16) }, { prop: 'coolant', ...wall('e', 3.7, 0.002, 0.16) }, { prop: 'coolant', ...wall('n', 3.75, 0.002, 0.16) },
    { prop: 'specimen-tank', at: [-3.6, 0.002, -1.9] }, { prop: 'battery-rack', at: [-1.9, 0.002, -2.9], turn: 0.2 }, { prop: 'pc-tower', at: [-1.2, 0.002, 2.1], turn: 0.7 }, { prop: 'pc-tower', at: [-1.25, 0.442, 2.1], turn: 0.5 },
    ...([[0.2, 2.95], [-4.5, 0.3], [-4.5, 2.1], [4.4, -2.5], [4.4, -0.8], [2.4, -1.15]] as const).map(([x, z]): Place => ({ prop: 'lab-stool', at: [x, 0.002, z] })),
    // Desk under the board
    { prop: 'desk', name: 'desk', ...wall('s', 1.2, 0.002, 0.55) },
    { prop: 'laptop', in: 'desk', at: [0, 0.795, 0] }, { prop: 'mug', in: 'desk', at: [0.5, 0.795, 0.1] }, { prop: 'paper-stack', in: 'desk', at: [-0.6, 0.795, 0] }, { prop: 'desk-lamp', in: 'desk', at: [0.8, 0.885, -0.05], turn: 0.6 },
    { prop: 'office-chair', at: [1.1, 0.002, 3.7], turn: 0.2, slip: 0.06 },
    { prop: 'plant', at: [5.3, 0.002, 4.8] },
    { prop: 'pc-tower', at: [3.3, 0.002, 4.8], turn: PI }, { prop: 'pc-tower', at: [3.7, 0.002, 4.8], turn: PI + 0.2 }, { prop: 'cardboard-box', at: [4.4, 0.012, 4.8], turn: 0.1 },
    { prop: 'wall-clock', ...wall('s', 3.6, 2.2), fixed: 12 },
    ...fuseBox(size, 'w', 3.6),
    { prop: 'extinguisher', ...wall('s', -5.2, 0.002, 0.28) },
    wayOut(size, out, 'office-door'),
  ],
};
