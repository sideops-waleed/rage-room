/** What a room is made of. Plain data, so the scoreboard can check runs against the same list. Metres, Y up; north is -Z. */
export type Wall = 'n' | 's' | 'w' | 'e';
export type Spot = [number, number, number];

/** A strip of wall covering, from the one below up to `to`. */
export type Band = { to: number; surface: string; color?: number; tile: number; kind: 'plaster' | 'wood'; tough: number; /** Lifts a dark picture. */ gain?: number };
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
  /** `tiles` are loose panels of this size that can be knocked down. */
  ceiling: { surface: string; tile: number; color?: number; tiles?: number; gain?: number };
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
};

/** Everything in a room that is on the bill, in the order the room is built. */
export const itemsOf = (plan: RoomPlan): string[] => [
  ...plan.things.map((t) => t.prop),
  ...plan.sheets.map((s) => `sheet-${s.kind}`),
  ...plan.holes.filter((h) => h.kind === 'window').flatMap(() => ['window', 'window']),
];
