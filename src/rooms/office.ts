import type { Place, RoomPlan } from './plan.ts';

const { PI } = Math;
const panel = (x: number, z: number, name?: string): Place => ({ prop: 'light-panel', at: [x, 2.698, z], fixed: 22, name, ...(name ? {} : { lamp: { color: 0xe4edff, power: 9, range: 7, at: [0, -0.45, 0] } }) });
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
  { prop: 'filing-cabinet', name, at: [-3.68, 0.002, z], turn: PI / 2 },
  ...[0.043, 0.353, 0.678, 1.003].map((y, i): Place => ({ prop: 'filing-drawer', in: name, at: [0, y, 0.296], slide: 0.42, open: i === 2 ? open : 0 })),
];

export const office: RoomPlan = {
  id: 'office', label: 'Office',
  size: { width: 8, depth: 6.6, height: 2.7 },
  floor: { surface: 'dirty_carpet', tile: 1.8, kind: 'fabric', color: 0xb9c6d6, gain: 2.2 },
  walls: [{ to: 2.7, surface: 'painted_plaster_wall', color: 0xe6eef2, gain: 1.35, tile: 2.2, kind: 'plaster', tough: 70 }],
  ceiling: { surface: 'ceiling_interior', tile: 1.2, tiles: 1.2, gain: 3 },
  trim: { color: 0xaab2b8 },
  holes: [
    { kind: 'door', wall: 'e', at: 2.2, width: 0.94, height: 2.06, sill: 0 },
    { kind: 'window', wall: 'n', at: -1.6, width: 2.1, height: 1.35, sill: 0.85 },
    { kind: 'window', wall: 'n', at: 1.4, width: 2.1, height: 1.35, sill: 0.85 },
  ],
  start: { at: [2.7, 2.5], yaw: 0.75 },
  key: { on: 'panel', at: [0, 2.6, 0], aim: [0, 0, 0], color: 0xf2f5ff, power: 74, angle: 1.32 },
  fill: { color: 0x7d9be0, power: 2.2 },
  switches: [{ wall: 'e', at: 1.5 }],
  sheets: [{ kind: 'board', wall: 's', at: -1.2, y: 1.5, width: 2.3, height: 1.3 }],
  things: [
    panel(0, 0, 'panel'), panel(-2.4, -1.5), panel(2.4, -1.5), panel(-2.4, 1.5), panel(2.4, 1.5),
    ...desk('desk-a', -1.55, -0.5, [
      { prop: 'mug', at: [0.5, 0.795, 0.15], turn: 1 }, { prop: 'paper-stack', at: [-0.62, 0.795, -0.05], turn: 0.1 }, { prop: 'pencil-cup', at: [0.62, 0.795, -0.2] },
      { prop: 'stapler', at: [-0.42, 0.81, 0.24], turn: 0.7 }, { prop: 'plant', at: [0.82, 0.795, -0.25] },
    ]),
    { prop: 'partition', at: [-0.28, 0.002, -0.5], turn: PI / 2 },
    ...desk('desk-b', 1.0, -0.5, [
      { prop: 'mug', at: [-0.5, 0.795, 0.22], turn: 3 }, { prop: 'binder', at: [0.55, 0.795, 0.1], turn: 0.4 }, { prop: 'paper-stack', at: [0.7, 0.795, -0.22], turn: -0.2 }, { prop: 'mug', at: [-0.66, 0.795, 0.02] },
    ]),
    { prop: 'server-rack', at: [-3.6, 0.002, -2.85] },
    { prop: 'water-cooler', name: 'cooler', at: [-3.78, 0.002, -1.75], turn: PI / 2 },
    { prop: 'water-bottle', in: 'cooler', at: [0, 1.012, 0] },
    ...cabinet('files-a', 0.35, 0.6), ...cabinet('files-b', 0.86),
    { prop: 'side-table', at: [3.45, 0.002, -2.9] },
    { prop: 'printer', at: [3.45, 0.558, -2.9] },
    { prop: 'paper-stack', at: [3.3, 0.38, -2.85] },
    { prop: 'table', at: [0.9, 0.002, 2.3] },
    { prop: 'laptop', at: [0.85, 0.805, 2.3], turn: 0.5 },
    { prop: 'mug', at: [0.5, 0.805, 2.15], turn: 1.8 },
    { prop: 'binder', at: [1.3, 0.805, 2.4], turn: -0.4 },
    { prop: 'office-chair', at: [0.1, 0.002, 2.35], turn: 1.7, slip: 0.06 },
    { prop: 'bin', at: [-2.8, 0.002, 0.1] },
    { prop: 'bin', at: [2.3, 0.002, -0.4] },
    { prop: 'plant', at: [-3.55, 0.002, 2.9] },
    { prop: 'extinguisher', at: [3.72, 0.002, 1.05], turn: -PI / 2 },
    { prop: 'fuse-box', name: 'fuse', at: [3.998, 1.45, 0.45], turn: -PI / 2, fixed: 90 },
    { prop: 'fuse-door', in: 'fuse', at: [-0.19, 0, 0.114], hinge: -1.9 },
    { prop: 'wall-clock', at: [3.997, 2.0, -0.8], turn: -PI / 2, fixed: 12 },
    { prop: 'picture-tall', at: [-3.997, 1.7, 2.2], turn: PI / 2, fixed: 20 },
    { prop: 'office-door', at: [4.005, 0.008, 1.76], turn: -PI / 2, hinge: -1.75, exit: true },
  ],
};
