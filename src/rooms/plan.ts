/** What a room is made of. Plain data, so the scoreboard can check runs against the same list. Metres, Y up; north is -Z. */
export type Wall = 'n' | 's' | 'w' | 'e';
export type Spot = [number, number, number];

/** A strip of wall covering, from the one below up to `to`. */
export type Band = { to: number; surface: string; color?: number; tile: number; kind: 'plaster' | 'wood' | 'ceramic'; tough: number; /** Lifts a dark picture. */ gain?: number };
/** `at` is the middle of the opening along the wall: x for north and south, z for west and east. */
export type Hole = { kind: 'door' | 'window'; wall: Wall; at: number; width: number; height: number; sill: number };

export type Lamp = { color: number; power: number; range: number; /** Offset from the thing that carries it, or a place in the room. */ at: Spot };

export type Place = {
  prop: string;
  at: Spot;
  /** Radians around the vertical. */
  turn?: number;
  name?: string;
  /** Position and turn are relative to the thing with this name. */
  in?: string;
  /** Hangs from the ceiling on this much chain; the number after it is where the hook sits on the model. */
  hang?: [chain: number, hook: number];
  /** Fixed to the wall until something this strong (J) hits it. */
  fixed?: number;
  /** Swings on its own left edge by up to this angle. */
  hinge?: number;
  /** Slides out towards its front by this much. */
  slide?: number;
  /** Starts this far open, 0 to 1. */
  open?: number;
  lamp?: Lamp;
  /** Friction instead of the material's own, for things on wheels. */
  slip?: number;
  /** The door out. It stays shut until the time is up. */
  exit?: boolean;
};

export type RoomPlan = {
  id: string;
  label: string;
  size: { width: number; depth: number; height: number };
  floor: { surface: string; tile: number; kind: 'wood' | 'fabric' | 'stone'; color?: number; gain?: number };
  walls: Band[];
  /** `tiles` are loose panels of this size that can be knocked down; `glass` makes a roof of panes this size instead. */
  ceiling: { surface: string; tile: number; color?: number; tiles?: number; glass?: number; gain?: number };
  trim: { surface?: string; color: number };
  holes: Hole[];
  rug?: { at: [number, number]; size: [number, number]; surface: string; tile: number; color?: number };
  start: { at: [number, number]; yaw: number };
  /** The lamp that casts shadows, and the thing that carries it. */
  key: { on?: string; at: Spot; aim: Spot; color: number; power: number; angle: number };
  fill: { color: number; power: number };
  /** Light switches, on the wall at these places. */
  switches: { wall: Wall; at: number }[];
  /** Cracks from wherever it is hit: mirrors and the glass board. */
  sheets: { kind: 'mirror' | 'board'; wall: Wall; at: number; y: number; width: number; height: number }[];
  /** Ropes between the tops of named posts. */
  ropes?: [string, string][];
  things: Place[];
  /** How much the room rings, 0.3 for plaster walls. */
  echo?: number;
};

type Size = RoomPlan['size'];
/** Finds a spot by a wall: `along` is x for north and south and z for west and east, `out` the distance from the wall. */
export const by = ({ width, depth }: Size) => (wall: Wall, along: number, y = 0.002, out = 0.003): { at: Spot; turn: number } => ({
  n: { at: [along, y, out - depth / 2] as Spot, turn: 0 }, s: { at: [along, y, depth / 2 - out] as Spot, turn: Math.PI },
  w: { at: [out - width / 2, y, along] as Spot, turn: Math.PI / 2 }, e: { at: [width / 2 - out, y, along] as Spot, turn: -Math.PI / 2 },
}[wall]);
/** The way out, hung in its hole. */
export const wayOut = (size: Size, { wall, at }: Hole, prop = 'door'): Place => ({ prop, ...by(size)(wall, at + (wall === 's' || wall === 'w' ? 0.44 : -0.44), 0.008, -0.005), hinge: -1.75, exit: true });
export const door = (wall: Wall, at: number): Hole => ({ kind: 'door', wall, at, width: 0.94, height: 2.06, sill: 0 });
export const fuseBox = (size: Size, wall: Wall, at: number): Place[] => [
  { prop: 'fuse-box', name: 'fuse', ...by(size)(wall, at, 1.45, 0.002), fixed: 90 }, { prop: 'fuse-door', in: 'fuse', at: [-0.19, 0, 0.114], hinge: -1.9 },
];
/** Panes across and along in a glass roof. */
export const roofOf = ({ size, ceiling: { glass } }: RoomPlan): [number, number] => (glass ? [Math.round(size.width / glass), Math.round(size.depth / glass)] : [0, 0]);

/** Everything in a room that is on the bill, in the order the room is built. */
export const itemsOf = (plan: RoomPlan): string[] => [
  ...plan.things.map((t) => t.prop),
  ...plan.sheets.map((s) => `sheet-${s.kind}`),
  ...plan.holes.filter((h) => h.kind === 'window').flatMap(() => ['window', 'window']),
  ...Array<string>(roofOf(plan)[0] * roofOf(plan)[1]).fill('roof'),
];
