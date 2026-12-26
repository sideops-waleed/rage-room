import { by, door, fuseBox, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 11, depth: 9.5, height: 2.8 }, wall = by(size), out = door('e', 3.2);
const panel = (x: number, z: number, name?: string): Place => ({ prop: 'light-panel', at: [x, 2.798, z], fixed: 22, name, ...(name ? {} : { lamp: { color: 0xe4edff, power: 13, range: 8, at: [0, -0.45, 0] } }) });
/** A desk with its drawers and the usual clutter. `at` is where it stands. */
const desk = (name: string, x: number, z: number, extra: Place[]): Place[] => [
  { prop: 'desk', name, at: [x, 0.002, z] },
  { prop: 'desk-drawer', in: name, at: [0, 0, 0], slide: 0.4 },
  { prop: 'desk-drawer', in: name, at: [1.43, 0, 0], slide: 0.4 },
  { prop: 'desk-drawer', in: name, at: [0, -0.17, 0], slide: 0.4 },
  { prop: 'monitor', in: name, at: [0, 0.795, -0.12] },
  { prop: 'keyboard', in: name, at: [0, 0.795, 0.2] },
  ...extra.map((p) => ({ ...p, in: name })),
  { prop: 'office-chair', at: [x + 0.1, 0.002, z + 0.95], turn: PI + 0.3, slip: 0.06 },
];
const cabinet = (name: string, z: number, open = 0): Place[] => [
  { prop: 'filing-cabinet', name, ...wall('w', z, 0.002, 0.32) },
  ...[0.043, 0.353, 0.678, 1.003].map((y, i): Place => ({ prop: 'filing-drawer', in: name, at: [0, y, 0.296], slide: 0.42, open: i === 2 ? open : 0 })),
];

export const office: RoomPlan = {
  id: 'office', label: 'Office', size,
  floor: { surface: 'dirty_carpet', tile: 1.8, kind: 'fabric', color: 0xb9c6d6, gain: 2.2 },
  walls: [{ to: size.height, surface: 'painted_plaster_wall', color: 0xe6eef2, gain: 1.35, tile: 2.2, kind: 'plaster', tough: 70 }],
  ceiling: { surface: 'ceiling_interior', tile: 1.2, tiles: 1.2, gain: 3 },
  trim: { color: 0xaab2b8 },
  holes: [
    out,
    { kind: 'window', wall: 'n', at: -3.2, width: 2.3, height: 1.45, sill: 0.85 },
    { kind: 'window', wall: 'n', at: 0, width: 2.3, height: 1.45, sill: 0.85 },
    { kind: 'window', wall: 'n', at: 3.2, width: 2.3, height: 1.45, sill: 0.85 },
  ],
  start: { at: [4.3, 3.7], yaw: 0.85 },
  key: { on: 'panel', at: [0, 2.7, -0.6], aim: [0, 0, -0.6], color: 0xf2f5ff, power: 112, angle: 1.35 },
  fill: { color: 0x7d9be0, power: 2.8 },
  switches: [{ wall: 'e', at: 2.5 }],
  sheets: [{ kind: 'board', wall: 's', at: -1.6, y: 1.55, width: 2.6, height: 1.3 }],
  things: [
    panel(0, -0.6, 'panel'), panel(-3.67, -1.78), panel(3.67, -1.78), panel(-3.67, 1.78), panel(3.67, 1.78), panel(0, 2.97), panel(0, -2.97),
    // Six desks in two rows
    ...desk('desk-a', -2.9, -2.5, [
      { prop: 'mug', at: [0.5, 0.795, 0.15], turn: 1 }, { prop: 'paper-stack', at: [-0.62, 0.795, -0.05], turn: 0.1 }, { prop: 'pencil-cup', at: [0.62, 0.795, -0.2] },
      { prop: 'stapler', at: [-0.42, 0.81, 0.24], turn: 0.7 }, { prop: 'plant', at: [0.82, 0.795, -0.25] },
    ]),
    { prop: 'partition', at: [-1.62, 0.002, -2.5], turn: PI / 2 },
    ...desk('desk-b', -0.35, -2.5, [
      { prop: 'mug', at: [-0.5, 0.795, 0.22], turn: 3 }, { prop: 'binder', at: [0.55, 0.795, 0.1], turn: 0.4 }, { prop: 'paper-stack', at: [0.7, 0.795, -0.22], turn: -0.2 }, { prop: 'desk-lamp', at: [-0.75, 0.885, -0.1], turn: 0.8 },
    ]),
    { prop: 'partition', at: [0.93, 0.002, -2.5], turn: PI / 2 },
    ...desk('desk-c', 2.2, -2.5, [{ prop: 'mug', at: [0.5, 0.795, 0.2] }, { prop: 'photo-frame', at: [-0.6, 0.795, -0.1], turn: -PI / 2 }, { prop: 'paper-stack', at: [-0.7, 0.795, 0.2], turn: 0.3 }]),
    ...desk('desk-d', -2.9, 0.3, [{ prop: 'mug', at: [-0.5, 0.795, 0.2], turn: 2 }, { prop: 'pencil-cup', at: [0.6, 0.795, -0.1] }, { prop: 'binder', at: [0.62, 0.795, 0.2], turn: -0.3 }, { prop: 'megaphone', at: [-0.7, 0.795, -0.15], turn: 0.6 }]),
    { prop: 'partition', at: [-1.62, 0.002, 0.3], turn: PI / 2 },
    ...desk('desk-e', -0.35, 0.3, [{ prop: 'mug', at: [0.48, 0.795, 0.2], turn: 0.4 }, { prop: 'paper-stack', at: [-0.66, 0.795, 0], turn: -0.1 }, { prop: 'stapler', at: [0.6, 0.81, -0.1], turn: 2 }]),
    // Servers, water and snacks
    { prop: 'server-rack', at: [-5.1, 0.002, -4.3] },
    { prop: 'server-rack', at: [-4.42, 0.002, -4.3] },
    { prop: 'water-cooler', name: 'cooler', ...wall('w', -2.75, 0.002, 0.22) },
    { prop: 'water-bottle', in: 'cooler', at: [0, 1.012, 0] },
    { prop: 'wet-floor-sign', at: [-4.5, 0.002, -2.5], turn: 0.9 },
    { prop: 'vending', ...wall('w', -1.4, 0.002, 0.42) },
    ...cabinet('files-a', 0.3, 0.6), ...cabinet('files-b', 0.81), ...cabinet('files-c', 1.32),
    // Copier corner
    { prop: 'photo-copier', ...wall('e', -0.4, 0.002, 0.34) },
    { prop: 'drawer-cabinet', name: 'shelves', ...wall('e', -2.4, 0.002, 0.27) },
    ...[0, -0.17, -0.35, -0.52].map((y, i): Place => ({ prop: 'cabinet-tray', in: 'shelves', at: [0, y, 0], slide: 0.24, open: i === 1 ? 0.5 : 0 })),
    { prop: 'binder', in: 'shelves', at: [-0.28, 1.14, 0], turn: 0.1 },
    { prop: 'paper-stack', in: 'shelves', at: [0.3, 1.14, 0] },
    { prop: 'paper-stack', in: 'shelves', at: [-0.3, 1.46, 0] },
    { prop: 'binder', in: 'shelves', at: [0.2, 1.46, 0] },
    { prop: 'plant', in: 'shelves', at: [0.25, 1.77, 0] },
    { prop: 'side-table', at: [5.0, 0.002, -4.3] },
    { prop: 'printer', at: [5.0, 0.558, -4.32] },
    { prop: 'cardboard-box', at: [4.2, 0.012, -4.35], turn: 0.2 },
    { prop: 'cardboard-box', at: [4.22, 0.36, -4.36], turn: -0.15 },
    // Meeting
    { prop: 'table', name: 'meeting', at: [2.3, 0.002, 2.6] },
    { prop: 'laptop', in: 'meeting', at: [-0.05, 0.803, 0], turn: 0.5 },
    { prop: 'mug', in: 'meeting', at: [-0.4, 0.803, -0.15], turn: 1.8 },
    { prop: 'mug', in: 'meeting', at: [0.4, 0.803, -0.18], turn: 0.3 },
    { prop: 'binder', in: 'meeting', at: [0.4, 0.803, 0.1], turn: -0.4 },
    { prop: 'office-chair', at: [1.35, 0.002, 2.65], turn: 1.7, slip: 0.06 },
    { prop: 'office-chair', at: [2.35, 0.002, 1.75], turn: 0.1, slip: 0.06 },
    { prop: 'office-chair', at: [2.2, 0.002, 3.5], turn: PI - 0.2, slip: 0.06 },
    // Under the board
    { prop: 'sofa', ...wall('s', -3.9, 0.002, 0.52) },
    { prop: 'cushion', at: [-4.3, 0.44, 4.2], turn: PI + 0.2 },
    { prop: 'side-table', at: [-2.6, 0.002, 4.42] },
    { prop: 'alarm-clock', at: [-2.7, 0.557, 4.4], turn: PI },
    { prop: 'plant', at: [-2.5, 0.557, 4.45] },
    { prop: 'bin', at: [-4.0, 0.002, 0.95] },
    { prop: 'bin', at: [1.15, 0.002, -1.6] },
    { prop: 'plant', at: [-5.1, 0.002, 4.3] },
    { prop: 'plant', at: [5.1, 0.002, 4.35] },
    { prop: 'extinguisher', ...wall('e', 1.7, 0.002, 0.28) },
    ...fuseBox(size, 'e', 0.75),
    { prop: 'wall-clock', ...wall('e', -0.9, 2.1), fixed: 12 },
    { prop: 'picture-tall', ...wall('w', 2.6, 1.7), fixed: 20 },
    { prop: 'picture-tall', ...wall('w', 3.5, 1.7), fixed: 20 },
    wayOut(size, out, 'office-door'),
  ],
};
