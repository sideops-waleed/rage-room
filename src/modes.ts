import { CHALLENGES, type Challenge } from './scoring.ts';

export const TOOLS = ['Fists', 'Baseball bat', 'Crowbar', 'Sledgehammer', 'Axe', 'Katana'];
export const ROOMS = ['living', 'office', 'antiques'];

export type Twists = { gravity?: number; tool?: number; porcelain?: boolean; dark?: boolean; ice?: boolean; frail?: number; bounce?: number; double?: boolean; seconds?: number };
export const MODIFIERS: { id: string; name: string; text: string; twist: (random: () => number) => Twists }[] = [
  { id: 'moon', name: 'Moon Day', text: 'Low gravity', twist: () => ({ gravity: -2.6 }) },
  { id: 'tool', name: 'One Tool', text: 'You only get one', twist: (r) => ({ tool: 1 + Math.floor(r() * 5) }) },
  { id: 'china', name: 'China Shop', text: 'Everything is porcelain', twist: () => ({ porcelain: true }) },
  { id: 'dark', name: 'Blackout', text: 'The power is out', twist: () => ({ dark: true }) },
  { id: 'ice', name: 'Black Ice', text: 'Nothing grips the floor', twist: () => ({ ice: true }) },
  { id: 'jaw', name: 'Glass Jaw', text: 'Everything breaks easily', twist: () => ({ frail: 3.5 }) },
  { id: 'rubber', name: 'Rubber Room', text: 'Everything bounces', twist: () => ({ bounce: 0.86 }) },
  { id: 'double', name: 'Handle With Care', text: 'Fragile things pay double', twist: () => ({ double: true }) },
  { id: 'rush', name: 'Rush Hour', text: '40 seconds a room', twist: () => ({ seconds: 40 }) },
];

/** What a run consists of. The same seed always gives the same run. */
export type Run = { mode: 'ranked' | 'daily' | 'free'; board: string; rooms: string[]; seconds: number; twists: Twists; modifiers: typeof MODIFIERS; challenges: Challenge[]; tools: number[] };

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

const challengesFor = (random: () => number, twists: Twists) =>
  draw(CHALLENGES.filter(({ needs }) => !needs || (needs === 'fuses' ? !twists.dark : twists.tool === undefined || needs === TOOLS[twists.tool])), 3, random);

export function ranked(seed: string): Run {
  return { mode: 'ranked', board: 'sprint-1', rooms: ROOMS, seconds: 60, twists: {}, modifiers: [], challenges: challengesFor(dice(seed), {}), tools: [0, 1, 2, 3, 4, 5] };
}

export const today = (now = new Date()) => now.toISOString().slice(0, 10);
export function daily(date = today()): Run {
  const random = dice(`daily ${date}`), modifiers = draw(MODIFIERS, 3, random), twists: Twists = Object.assign({}, ...modifiers.map((m) => m.twist(random)));
  return { mode: 'daily', board: `daily-${date}`, rooms: draw(ROOMS, 3, random), seconds: twists.seconds ?? 60, twists, modifiers, challenges: challengesFor(random, twists), tools: twists.tool === undefined ? [0, 1, 2, 3, 4, 5] : [twists.tool] };
}

/** Toys for Free Rage, and the lifetime damage that earns them. */
export const TOYS = [
  { id: 'mallet', name: 'Giant mallet', price: 50_000 },
  { id: 'cannon', name: 'Bowling cannon', price: 150_000 },
  { id: 'moon', name: 'Low gravity', price: 400_000 },
] as const;
export function free(room: string, lifetime: number): Run {
  const tools = [0, 1, 2, 3, 4, 5, ...(lifetime >= TOYS[0].price ? [6] : []), ...(lifetime >= TOYS[1].price ? [7] : [])];
  return { mode: 'free', board: '', rooms: [room, ...ROOMS.filter((r) => r !== room)], seconds: Infinity, twists: {}, modifiers: [], challenges: [], tools };
}
