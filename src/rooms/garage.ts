import { by, door, fuseBox, type Place, type RoomPlan, wayOut } from './plan.ts';

const { PI } = Math, size = { width: 11, depth: 10, height: 3.1 }, wall = by(size), out = door('s', 3.6);
const pendant = (x: number, z: number, name?: string): Place => ({ prop: 'pendant', name, at: [x, 0, z], hang: [0.6, 0.21], ...(name ? {} : { lamp: { color: 0xffc98a, power: 13, range: 8, at: [0, 0.02, 0] } }) });
const crates = (x: number, z: number, turn = 0): Place[] => [{ prop: 'table', name: `table ${x}`, at: [x, 0.002, z], turn }, ...[-0.37, 0, 0.37].map((s): Place => ({ prop: 'record-crate', in: `table ${x}`, at: [s, 0.803, 0] }))];

export const garage: RoomPlan = {
  id: 'garage', label: 'Garage Band', size, echo: 0.46,
  floor: { surface: 'concrete', tile: 2.4, kind: 'stone', color: 0xc4beb4 },
  walls: [
    { to: 1.02, surface: 'dark_paneled_wood', tile: 2.04, gain: 2.4, kind: 'wood', tough: 110 },
    { to: size.height, surface: 'painted_plaster_wall', color: 0x8c93b8, tile: 2.2, kind: 'plaster', tough: 70 },
  ],
  ceiling: { surface: 'painted_plaster_wall', tile: 2.4, color: 0xb9b4ac },
  trim: { color: 0x2a2622 },
  holes: [out, { kind: 'window', wall: 'w', at: 1.4, width: 2.2, height: 1.2, sill: 1.3 }],
  rug: { at: [0, -2.7], size: [5.4, 3.4], surface: 'quatrefoil_jacquard_fabric', tile: 0.8, color: 0x8a2f38 },
  start: { at: [2.4, 4], yaw: 0.35 },
  key: { on: 'main', at: [0, 2.4, -0.4], aim: [0, 0, -1.2], color: 0xffd6a0, power: 105, angle: 1.36 },
  fill: { color: 0x9a5aff, power: 3.6 },
  switches: [{ wall: 's', at: 2.9 }],
  sheets: [{ kind: 'mirror', wall: 'w', at: -1.4, y: 1.8, width: 1.2, height: 1.3 }],
  things: [
    pendant(0, -0.4, 'main'), pendant(-3.4, 2.4), pendant(3.4, 1.8), pendant(0, 3.4),
    { prop: 'neon-rock', ...wall('n', 0, 2.35), fixed: 18, lamp: { color: 0xff4df0, power: 9, range: 7, at: [0, 0, 0.5] } },
    { prop: 'disco-ball', at: [0, 0, -2.6], hang: [0.25, 0.44] },
    // Drums
    { prop: 'kick-drum', at: [0, 0.016, -3.5] }, { prop: 'snare', at: [0.5, 0.016, -3.75] }, { prop: 'floor-tom', at: [-0.65, 0.016, -3.8] }, { prop: 'hi-hat', at: [0.95, 0.016, -3.6], turn: 1 },
    { prop: 'cymbal', at: [-0.75, 0.016, -3.2] }, { prop: 'cymbal', at: [0.7, 0.016, -3.05], turn: 2 }, { prop: 'diner-stool', at: [0, 0.016, -4.2] },
    // The band
    { prop: 'amp', name: 'amp a', ...wall('n', -2.1, 0.002, 0.25) }, { prop: 'amp', name: 'amp b', ...wall('n', 2.1, 0.002, 0.25) }, { prop: 'amp', in: 'amp a', at: [0, 0.772, 0], turn: 0.04 },
    { prop: 'speaker', ...wall('n', -3, 0.002, 0.28) }, { prop: 'speaker', ...wall('n', 3, 0.002, 0.28) }, { prop: 'speaker', name: 'stack', ...wall('n', -3.6, 0.002, 0.28) }, { prop: 'speaker', in: 'stack', at: [0, 1.052, 0] },
    { prop: 'guitar', at: [-1.7, 0.016, -2.9], turn: 0.3 }, { prop: 'guitar-blue', at: [1.7, 0.016, -2.9], turn: -0.3 }, { prop: 'bass', at: [2.3, 0.016, -2.5], turn: -0.5 }, { prop: 'guitar', at: [-2.4, 0.002, -2.5], turn: 0.5 },
    { prop: 'mic-stand', at: [0, 0.016, -1.9] }, { prop: 'mic-stand', at: [-1.2, 0.016, -2], turn: 0.4 }, { prop: 'mic-stand', at: [1.2, 0.016, -2], turn: -0.4 },
    { prop: 'synth', at: [-2.9, 0.002, -1.5], turn: 0.9 }, { prop: 'ukulele', ...wall('e', -0.8, 1.7), fixed: 8 }, { prop: 'ukulele', ...wall('e', -1.05, 1.7), fixed: 8 }, { prop: 'guitar-blue', at: [2.6, 0.002, 0.6], turn: -0.8 }, { prop: 'amp', at: [2.0, 0.002, 0.3], turn: -0.6 }, { prop: 'speaker', at: [-4.9, 0.002, -1.9], turn: 1.2 }, { prop: 'boombox', at: [-4.3, 0.002, -2.6], turn: 1.1 },
    { prop: 'piano', name: 'piano', ...wall('e', -2.3, 0.002, 0.32) }, { prop: 'photo-frame', in: 'piano', at: [0.4, 1.225, 0], turn: -PI / 2 }, { prop: 'megaphone', in: 'piano', at: [-0.3, 1.225, 0], turn: -0.5 }, { prop: 'diner-stool', at: [4.4, 0.002, -2.3] },
    // Records
    ...crates(-3.2, 1.3, 0.1), ...crates(-1.6, 1.5, -0.1), { prop: 'record-crate', at: [-3.9, 0.002, 0.4], turn: 0.3 },
    ...[0, 1, 2, 3, 4].map((i): Place => ({ prop: 'vinyl', at: [-5.05 + (i % 2) * 0.02, 0.805 + i * 0.006, 2.5] })), { prop: 'table', ...wall('w', 2.6, 0.002, 0.42) }, { prop: 'record-crate', at: [-0.7, 0.002, 1.5], turn: 1.4 },
    ...[-4.6, -3.95].flatMap((x): Place[] => [{ prop: 'gold-record', ...wall('n', x, 1.95), fixed: 14 }]), { prop: 'gold-record', ...wall('n', 4, 1.95), fixed: 14 }, { prop: 'gold-record', ...wall('n', 4.65, 1.95), fixed: 14 },
    { prop: 'poster', ...wall('e', -3.3, 2.1), fixed: 12 }, { prop: 'poster', ...wall('e', -1.6, 2.1), fixed: 12 }, { prop: 'poster', ...wall('s', -1.4, 2.0), fixed: 12 },
    // Workshop
    { prop: 'workbench', name: 'work', ...wall('e', 1.3, 0.002, 0.37) },
    { prop: 'toolbox', in: 'work', at: [-0.6, 0.902, 0] }, { prop: 'paint-can', in: 'work', at: [-0.15, 0.902, 0] }, { prop: 'paint-can', in: 'work', at: [0.08, 0.902, 0.05], turn: 1 }, { prop: 'paint-can', in: 'work', at: [-0.03, 1.105, 0.02], turn: 2 }, { prop: 'multimeter', in: 'work', at: [0.4, 0.902, 0.1] },
    { prop: 'steel-shelf', name: 'store', ...wall('e', 2.75, 0.002, 0.27) },
    { prop: 'paint-can', in: 'store', at: [-0.15, 0.65, 0] }, { prop: 'paint-can', in: 'store', at: [0.12, 0.65, 0] }, { prop: 'gallon', in: 'store', at: [0, 1.155, 0] }, { prop: 'alarm-clock', in: 'store', at: [0, 1.655, 0] }, { prop: 'toolbox', in: 'store', at: [0, 0.14, 0] },
    { prop: 'tyres', at: [5, 0.002, 3.6] }, { prop: 'tyres', at: [4.95, 0.002, 4.4], turn: 1 },
    ...[0, 1, 2].map((i): Place => ({ prop: 'baseball', at: [4.2, 0.04, 3.2 + i * 0.12] })), { prop: 'ceiling-fan', at: [2.9, 0, -0.9], hang: [0.12, 0] },
    ...fuseBox(size, 'e', 0),
    // Break corner
    { prop: 'sofa', ...wall('s', -3.2, 0.002, 0.52) }, { prop: 'cushion', at: [-3.6, 0.44, 4.45], turn: PI + 0.2 }, { prop: 'cushion', at: [-2.7, 0.44, 4.45], turn: PI - 0.2 },
    { prop: 'coffee-table', at: [-3.2, 0.002, 3.4] }, { prop: 'glass-top', at: [-3.2, 0.405, 3.4] }, { prop: 'bottle-red', at: [-3.5, 0.42, 3.4] }, { prop: 'can-row', at: [-3.05, 0.42, 3.4], turn: 0.3 },
    { prop: 'mini-fridge', name: 'cold', ...wall('s', -1.5, 0.002, 0.3) }, { prop: 'tv', in: 'cold', at: [0, 0.825, 0] },
    { prop: 'bin', at: [-0.8, 0.002, 4.6] }, { prop: 'cardboard-box', at: [-5, 0.012, -3.4], turn: 0.3 }, { prop: 'cardboard-box', at: [-5, 0.36, -3.4], turn: 0.1 },
    { prop: 'extinguisher', ...wall('s', 4.6, 0.002, 0.28) },
    wayOut(size, out),
  ],
};
