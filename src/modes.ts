import { priceOf } from './catalog.ts';
import { PLANS } from './rooms/index.ts';
import { itemsOf } from './rooms/plan.ts';
import { CHALLENGES, type Challenge } from './scoring.ts';

export const TOOLS = ['Fists', 'Baseball bat', 'Crowbar', 'Sledgehammer', 'Axe', 'Katana', 'Golf club', 'Folding chair', 'Bowling ball'];
export const ROOMS = ['living', 'office', 'antiques', 'diner', 'store', 'greenhouse', 'lab', 'garage'];
/** Ranked never changes: these rooms, these tools. */
const SPRINT = ['living', 'office', 'antiques'], CLASSIC = [0, 1, 2, 3, 4, 5], ALL = TOOLS.map((_, i) => i);

export type Twists = { gravity?: number; tool?: number; porcelain?: boolean; dark?: boolean; ice?: boolean; frail?: number; bounce?: number; double?: boolean; seconds?: number };
export const MODIFIERS: { id: string; name: string; text: string; twist: (random: () => number) => Twists }[] = [
  { id: 'moon', name: 'Moon Day', text: 'Low gravity', twist: () => ({ gravity: -2.6 }) },
  { id: 'tool', name: 'One Tool', text: 'You only get one', twist: (r) => ({ tool: 1 + Math.floor(r() * (TOOLS.length - 1)) }) },
  { id: 'china', name: 'China Shop', text: 'Everything is porcelain', twist: () => ({ porcelain: true }) },
  { id: 'dark', name: 'Blackout', text: 'The power is out', twist: () => ({ dark: true }) },
  { id: 'ice', name: 'Black Ice', text: 'Nothing grips the floor', twist: () => ({ ice: true }) },
  { id: 'jaw', name: 'Glass Jaw', text: 'Everything breaks easily', twist: () => ({ frail: 3.5 }) },
  { id: 'rubber', name: 'Rubber Room', text: 'Everything bounces', twist: () => ({ bounce: 0.86 }) },
  { id: 'double', name: 'Handle With Care', text: 'Fragile things pay double', twist: () => ({ double: true }) },
  { id: 'rush', name: 'Rush Hour', text: '40 seconds a room', twist: () => ({ seconds: 40 }) },
];

/** What a run consists of. The same seed always gives the same run. */
export type Run = {
  mode: 'ranked' | 'daily' | 'marathon' | 'free' | Mini; board: string; rooms: string[]; seconds: number; twists: Twists; modifiers: typeof MODIFIERS; challenges: Challenge[]; tools: number[];
  /** Domino Run: how many blows there are. */
  swings?: number;
  /** Surgical Rage: the numbers of the things that may be broken. */
  marked?: number[];
  /** Speed Clear: the share of the room's value that has to go. */
  share?: number;
};

export function dice(seed: string): () => number {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const draw = <T>(list: readonly T[], count: number, random: () => number): T[] => {
  const left = [...list];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
};

const challengesFor = (random: () => number, twists: Twists, rooms: string[], tools: number[]) => {
  const things = rooms.flatMap((id) => itemsOf(PLANS[id]));
  return draw(CHALLENGES.filter(({ id, needs, among, goal }) => (!needs || tools.some((i) => TOOLS[i] === needs)) && (!among || things.filter(among).length >= goal) && !(id === 'fuses' && twists.dark)), 3, random);
};

export function ranked(seed: string): Run {
  return { mode: 'ranked', board: 'sprint-2', rooms: SPRINT, seconds: 60, twists: {}, modifiers: [], challenges: challengesFor(dice(seed), {}, SPRINT, CLASSIC), tools: CLASSIC };
}

export const today = (now = new Date()) => now.toISOString().slice(0, 10);
export function daily(date = today()): Run {
  const random = dice(`daily ${date}`), modifiers = draw(MODIFIERS, 3, random), twists: Twists = Object.assign({}, ...modifiers.map((m) => m.twist(random)));
  const rooms = draw(ROOMS, 3, random), tools = twists.tool === undefined ? ALL : [twists.tool];
  return { mode: 'daily', board: `daily-${date}`, rooms, seconds: twists.seconds ?? 60, twists, modifiers, challenges: challengesFor(random, twists, rooms, tools), tools };
}

/** Every room once, in a new order each time. The best is kept on the device. */
export function marathon(seed: string): Run {
  const random = dice(seed), rooms = draw(ROOMS, ROOMS.length, random);
  return { mode: 'marathon', board: 'marathon', rooms, seconds: 45, twists: {}, modifiers: [], challenges: challengesFor(random, {}, rooms, ALL), tools: ALL };
}

export type Mini = 'domino' | 'surgical' | 'brawl' | 'speed';
/** Short games in one room. Bests are kept on the device, one per game and room. */
export const MINIS: { id: Mini; name: string; text: string }[] = [
  { id: 'domino', name: 'Domino Run', text: 'Eight blows. Most damage wins.' },
  { id: 'surgical', name: 'Surgical Rage', text: 'Break only what has a red tag.' },
  { id: 'brawl', name: 'No-Tool Brawl', text: 'Fists, kicks and throws for a minute.' },
  { id: 'speed', name: 'Speed Clear', text: 'Wreck 80% of the value, fast.' },
];
const TAGS = 10, CHEAP = 60; // red tags in a room, and the price below which a thing is not worth one
export function mini(mode: Mini, room: string, seed: string): Run {
  const run: Run = { mode, board: `${mode}-${room}`, rooms: [room], seconds: Infinity, twists: {}, modifiers: [], challenges: [], tools: mode === 'brawl' ? [0] : ALL };
  if (mode === 'domino') return { ...run, swings: 8 };
  if (mode === 'speed') return { ...run, share: 0.8 };
  if (mode === 'brawl') return { ...run, seconds: 60 };
  // Never something that carries other things: breaking it would drop them.
  const { things } = PLANS[room], carriers = new Set(things.map((t) => t.in));
  const fit = things.flatMap((t, i) => (t.exit || (t.name && carriers.has(t.name)) || priceOf(t.prop) < CHEAP ? [] : [i]));
  return { ...run, seconds: 90, marked: draw(fit, TAGS, dice(seed)) };
}

/** What lifetime damage earns. `key` switches a power on in Free Rage; `skin` is a new look for that tool; `tool` a toy to swing. */
export const UNLOCKS: { id: string; name: string; price: number; key?: string; skin?: number; tool?: number }[] = [
  { id: 'photo', name: 'Photo Mode', price: 10_000, key: 'P' },
  { id: 'chrome', name: 'Chrome bat', price: 25_000, skin: 1 },
  { id: 'mallet', name: 'Giant mallet', price: 50_000, tool: 9 },
  { id: 'tape', name: 'Duct-taped crowbar', price: 75_000, skin: 2 },
  { id: 'pulse', name: 'Gravity Pulse', price: 100_000, key: 'Q' },
  { id: 'cannon', name: 'Bowling cannon', price: 150_000, tool: 10 },
  { id: 'freeze', name: 'Time Freeze', price: 200_000, key: 'T' },
  { id: 'gold', name: 'Golden sledge', price: 300_000, skin: 3 },
  { id: 'moon', name: 'Low gravity', price: 400_000, key: 'G' },
  { id: 'neon', name: 'Neon katana', price: 550_000, skin: 5 },
  { id: 'rewind', name: 'Time Rewind', price: 700_000, key: 'Z' },
];
export const NAMES: Record<Run['mode'], string> = { ranked: 'Ranked Sprint', daily: 'Daily Demolition', marathon: 'Marathon', free: 'Free Rage', ...Object.fromEntries(MINIS.map((m) => [m.id, m.name])) as Record<Mini, string> };

export function free(room: string, lifetime: number): Run {
  const toys = UNLOCKS.flatMap((u) => (u.tool && lifetime >= u.price ? [u.tool] : []));
  return { mode: 'free', board: '', rooms: [room, ...ROOMS.filter((r) => r !== room)], seconds: Infinity, twists: {}, modifiers: [], challenges: [], tools: [...ALL, ...toys] };
}
