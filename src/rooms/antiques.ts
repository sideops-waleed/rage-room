import { by, door, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 10, depth: 10.5, height: 3.4 }, wall = by(size), out = door('w', -2.9);
const post = (name: string, x: number, z: number): Place => ({ prop: 'stanchion', name, at: [x, 0.002, z] });
const shown = (x: number, z: number, ...what: Omit<Place, 'at'>[]): Place[] => [{ prop: 'plinth', at: [x, 0.002, z] }, ...what.map((w): Place => ({ ...w, at: [x, 0.945, z] }))];
const chandelier = (x: number, z: number): Place => ({ prop: 'chandelier', at: [x, 0, z], hang: [0.4, 0.91], lamp: { color: 0xffd2a0, power: 10, range: 8, at: [0, 0.42, 0] } });

export const antiques: RoomPlan = {
  id: 'antiques', label: 'Antiques', size,
  floor: { surface: 'marble_tiles', tile: 5, kind: 'stone' },
  walls: [
    { to: 1.02, surface: 'dark_paneled_wood', tile: 2.04, gain: 2.6, kind: 'wood', tough: 110 },
    { to: size.height, surface: 'quatrefoil_jacquard_fabric', color: 0xd08a78, gain: 1.5, tile: 0.9, kind: 'plaster', tough: 70 },
  ],
  ceiling: { surface: 'painted_plaster_wall', tile: 2.4, color: 0xe9dfca },
  trim: { surface: 'walnut_veneer', color: 0x8c5a3c },
  holes: [
    out,
    { kind: 'window', wall: 'e', at: -2.6, width: 1.8, height: 1.85, sill: 0.8 },
    { kind: 'window', wall: 'e', at: 0.8, width: 1.8, height: 1.85, sill: 0.8 },
  ],
  rug: { at: [0, 2.9], size: [4.6, 2.6], surface: 'quatrefoil_jacquard_fabric', tile: 0.8, color: 0x9a4038 },
  start: { at: [0.2, 4.1], yaw: 0 },
  key: { on: 'lantern', at: [0, 2.2, -0.8], aim: [0, 0, -0.8], color: 0xffcf94, power: 96, angle: 1.35 },
  fill: { color: 0x7d9be0, power: 3 },
  switches: [{ wall: 'w', at: -2.2 }],
  sheets: [{ kind: 'mirror', wall: 'w', at: 0.6, y: 1.8, width: 1.3, height: 1.4 }],
  ropes: [['post-a', 'post-b'], ['post-b', 'post-c'], ['post-c', 'post-d'], ['post-d', 'post-a']],
  things: [
    { prop: 'chandelier-carved', name: 'lantern', at: [0, 0, -0.8], hang: [0.38, 0], lamp: { color: 0xffb46a, power: 12, range: 8, at: [0, -0.4, 0] } },
    chandelier(-2.7, 2.6), chandelier(2.7, 2.6), chandelier(2.7, -3.4),
    // The centrepiece
    ...shown(0, -0.8, { prop: 'vase-antique' }, { prop: 'display-case' }),
    post('post-a', -1.05, -1.85), post('post-b', 1.05, -1.85), post('post-c', 1.05, 0.25), post('post-d', -1.05, 0.25),
    // On show
    ...shown(-3.2, 2.2, { prop: 'bust', turn: 2.3 }), ...shown(3.2, 2.2, { prop: 'horse-head', turn: -2.4 }), ...shown(3.4, -1.0, { prop: 'vase-tall' }),
    ...shown(-2.9, -0.4, { prop: 'egg' }, { prop: 'display-case' }), ...shown(4.1, 3.9, { prop: 'whale', turn: -2.2 }), ...shown(-2.6, -2.7, { prop: 'bull-head', turn: 0.8 }), ...shown(2.2, -2.5, { prop: 'egg' }, { prop: 'display-case' }),
    { prop: 'amphora', at: [-4.5, 0.002, -1.5] },
    { prop: 'amphora', at: [4.5, 0.002, -4.7] },
    // North wall
    { prop: 'chinese-screen', at: [-4.2, 0.002, -4.55], turn: 0.5 },
    { prop: 'commode', name: 'commode', at: [-1.9, 0.002, -4.94] },
    { prop: 'commode-drawer-top', in: 'commode', at: [0, 0, 0], slide: 0.3 },
    { prop: 'commode-drawer', in: 'commode', at: [0, 0, 0], slide: 0.3 },
    { prop: 'commode-drawer', in: 'commode', at: [0, -0.31, 0], slide: 0.3, open: 0.5 },
    { prop: 'mantel-clock', in: 'commode', at: [0, 1.228, -0.02] },
    { prop: 'vase-tall', in: 'commode', at: [-0.43, 1.228, 0] },
    { prop: 'horse-statue', in: 'commode', at: [0.4, 1.228, 0], turn: 0.5 },
    { prop: 'painting', ...wall('n', 0.1, 2.05), fixed: 45 },
    { prop: 'brass-pot', at: [-0.45, 0.012, -4.9] },
    { prop: 'grandfather-clock', at: [1.5, 0.002, -5.03] },
    { prop: 'chinese-armchair', at: [2.5, 0.002, -4.7], turn: 0.1 },
    { prop: 'jug', at: [3.12, 0.56, -4.9], turn: 0.4 },
    { prop: 'side-table', at: [3.12, 0.002, -4.9] },
    { prop: 'chinese-armchair', at: [3.75, 0.002, -4.7], turn: -0.1 },
    { prop: 'painting', ...wall('n', 3.12, 2.15), fixed: 45 },
    // South wall
    { prop: 'console', name: 'console', ...wall('s', 0.2, 0.002, 0.28), fixed: 60 },
    { prop: 'vase-antique', in: 'console', at: [-0.52, 0.955, 0] },
    { prop: 'vase-brass', in: 'console', at: [0.5, 0.955, 0], turn: 0.6 },
    { prop: 'plate', in: 'console', at: [0.05, 0.955, 0.02] },
    { prop: 'vase-round', in: 'console', at: [-0.2, 0.955, -0.05] },
    { prop: 'painting', ...wall('s', 0.2, 2.05), fixed: 45 },
    { prop: 'nightstand', name: 'stand', ...wall('s', -2, 0.002, 0.23) },
    { prop: 'vase-white', in: 'stand', at: [-0.1, 0.705, 0] },
    { prop: 'jug', in: 'stand', at: [0.14, 0.705, 0.02] },
    { prop: 'picture-wide', ...wall('s', -2, 1.9), fixed: 20 },
    { prop: 'grandfather-clock', ...wall('s', 2.5, 0.002, 0.22) },
    // West and east walls
    { prop: 'piano', name: 'piano', ...wall('w', 3.1, 0.002, 0.32) },
    { prop: 'vase-tall', in: 'piano', at: [-0.5, 1.225, -0.1] },
    { prop: 'horse-statue', in: 'piano', at: [0, 1.225, -0.1], turn: -0.4 },
    { prop: 'photo-frame', in: 'piano', at: [0.45, 1.225, -0.1], turn: -PI / 2 },
    { prop: 'ottoman', at: [-3.75, 0.002, 3.1], turn: PI / 2 },
    { prop: 'globe', at: [-4.5, 0.002, 4.75] },
    { prop: 'console', name: 'console-east', ...wall('e', 3, 0.002, 0.28), fixed: 60 },
    { prop: 'egg', in: 'console-east', at: [0.2, 0.955, 0] },
    { prop: 'brass-pot', in: 'console-east', at: [-0.4, 0.96, 0] },
    { prop: 'mirror', ...wall('e', 3, 1.9), fixed: 25 },
    { prop: 'picture-wide', ...wall('w', 3.1, 2), fixed: 20 },
    { prop: 'extinguisher', ...wall('w', -0.7, 0.002, 0.3) },
    wayOut(size, out),
  ],
};
