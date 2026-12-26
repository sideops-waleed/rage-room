import { FRAGILE, labelOf, priceOf, SCREENS } from './catalog.ts';

/**
 * The rules, with no drawing or sound in them: the page scores a run as it happens, and the scoreboard replays the same
 * list to check the total. Each entry is [milliseconds played, what happened, which one, what did it].
 * crack / wreck: item number in the room. wall: plaster knocked off. event: a chain reaction. rage: slow motion starts. room: the next room begins.
 */
export type Entry = [t: number, what: 'crack' | 'wreck' | 'wall' | 'event' | 'rage' | 'room', which: number | string, how: string];

export const COMBO_GAP = 2500, RAGE_TIME = 5000, CHALLENGE = 1500, MOST_WALLS = 40;
const STEP = 0.1, MOST_STEPS = 20;
export const EVENTS: Record<string, [label: string, value: number]> = {
  blackout: ['Blew the fuses', 500], rocket: ['Rocket extinguisher', 300], short: ['Short circuit', 750], clock: ['Stopped the clock', 250],
  avalanche: ['Plate avalanche', 600], domino: ['Domino aisle', 800], cans: ['Shook up the drinks', 300], scanner: ['Upset the checkout', 250], rain: ['Glass rain', 900], cascade: ['Power cascade', 900], feedback: ['Blew an amp', 400],
};

export type Challenge = { id: string; text: string; goal: number; /** Needs this tool to be possible. */ needs?: string; /** Only offered where the rooms hold enough of these. */ among?: (id: string) => boolean; count: (e: Entry, id: string, tally: Tally) => number };
const broke = (e: Entry) => e[1] === 'crack', wrecked = (e: Entry) => e[1] === 'wreck', yes = (b: boolean) => (b ? 1 : 0);
export const CHALLENGES: Challenge[] = [
  { id: 'throw', text: 'Break 4 things by throwing', goal: 4, count: (e) => yes(broke(e) && e[3] === 'Throw') },
  { id: 'kick', text: 'Break 3 things with a kick', goal: 3, count: (e) => yes(broke(e) && e[3] === 'Kick') },
  { id: 'fists', text: 'Break 5 things bare-handed', goal: 5, needs: 'Fists', count: (e) => yes(broke(e) && e[3] === 'Fists') },
  { id: 'bat', text: 'Wreck 5 things with the bat', goal: 5, needs: 'Baseball bat', count: (e) => yes(wrecked(e) && e[3] === 'Baseball bat') },
  { id: 'axe', text: 'Wreck 4 things with the axe', goal: 4, needs: 'Axe', count: (e) => yes(wrecked(e) && e[3] === 'Axe') },
  { id: 'sledge', text: 'Wreck 5 things with the sledgehammer', goal: 5, needs: 'Sledgehammer', count: (e) => yes(wrecked(e) && e[3] === 'Sledgehammer') },
  { id: 'golf', text: 'Break 6 things with the golf club', goal: 6, needs: 'Golf club', count: (e) => yes(broke(e) && e[3] === 'Golf club') },
  { id: 'bowl', text: 'Break 4 things with the bowling ball', goal: 4, needs: 'Bowling ball', count: (e) => yes(broke(e) && e[3] === 'Bowling ball') },
  { id: 'katana', text: 'Break 6 things with the katana', goal: 6, needs: 'Katana', count: (e) => yes(broke(e) && e[3] === 'Katana') },
  { id: 'glass', text: 'Break 12 fragile things', goal: 12, among: (id) => FRAGILE.has(id), count: (e, id) => yes(broke(e) && FRAGILE.has(id)) },
  { id: 'screens', text: 'Break 4 screens', goal: 4, among: (id) => SCREENS.has(id), count: (e, id) => yes(broke(e) && SCREENS.has(id)) },
  { id: 'walls', text: 'Knock plaster off 10 times', goal: 10, count: (e) => yes(e[1] === 'wall') },
  { id: 'fuses', text: 'Black out a room', goal: 1, among: (id) => id === 'fuse-box', count: (e) => yes(e[2] === 'blackout') },
  { id: 'chain', text: 'Break 5 things in a chain reaction', goal: 5, count: (e) => yes(broke(e) && e[3] === 'Knock-on') },
  { id: 'combo', text: 'Reach a 2x combo', goal: 1, count: (_, __, t) => yes(t.multiplier >= 2) },
  { id: 'rage', text: 'Unleash rage twice', goal: 2, count: (e) => yes(e[1] === 'rage') },
  { id: 'big', text: 'Wreck 3 things worth over $1,000', goal: 3, among: (id) => priceOf(id) > 1000, count: (e, id) => yes(wrecked(e) && priceOf(id) > 1000) },
];

export class Tally {
  score = 0;
  chain = 0;
  /** Fills with every break; slow motion can start at 1. */
  meter = 0;
  rageUntil = -1;
  longest = 0;
  /** Price of everything wrecked so far, without bonuses. */
  worth = 0;
  lines = new Map<string, { count: number; total: number }>();
  best?: { id: string; price: number };
  challenges: { rule: Challenge; have: number; done: boolean }[];
  private items: string[] = [];
  private stages: number[] = [];
  private walls = 0;
  private seen = new Set<string>();
  private last = -Infinity;
  private rooms: string[][];
  private double: boolean;
  /** When set, only these item numbers pay. Breaking anything else costs its price. */
  private marked?: Set<number>;

  /** `rooms` lists what is on the bill in each room of the run. */
  constructor(rooms: string[][], challenges: Challenge[], double = false, marked?: number[]) {
    this.rooms = rooms;
    this.double = double;
    this.marked = marked && new Set(marked);
    this.challenges = challenges.map((rule) => ({ rule, have: 0, done: false }));
  }

  get multiplier() { return 1 + Math.min(MOST_STEPS, Math.max(0, this.chain - 1)) * STEP; }
  raging(t: number) { return t < this.rageUntil; }
  /** The chain is lost once nothing has broken for a while. */
  lapse(t: number) { if (t - this.last > COMBO_GAP) this.chain = 0; }

  /** Applies one entry and returns what it paid. Anything impossible pays nothing. */
  add(e: Entry): number {
    const [t, what, which] = e;
    this.lapse(t);
    let base = 0, id = '', label = '';
    if (what === 'room') {
      this.items = this.rooms[which as number] ?? [];
      this.stages = this.items.map(() => 0);
      this.walls = 0;
      this.rageUntil = -1; // the clock stands still between rooms, so rage would carry over
      this.seen.clear();
      return 0;
    }
    if (what === 'rage') {
      if (this.meter < 1) return 0;
      this.meter = 0;
      this.rageUntil = t + RAGE_TIME;
    } else if (what === 'crack' || what === 'wreck') {
      const i = which as number, stage = what === 'crack' ? 1 : 2;
      id = this.items[i];
      if (!id || this.stages[i] !== stage - 1) return 0;
      this.stages[i] = stage;
      const price = priceOf(id) * (this.double && FRAGILE.has(id) ? 2 : 1);
      base = stage === 1 ? Math.round(price * 0.3) : price - Math.round(price * 0.3);
      label = labelOf(id);
      if (this.marked && !this.marked.has(i)) {
        this.chain = 0;
        this.score -= base;
        this.line(`Not tagged: ${label}`, -base, stage === 1);
        return -base;
      }
      this.worth += base;
      if (stage === 2 && price > (this.best?.price ?? 0)) this.best = { id, price };
    } else if (this.marked) {
      return 0;
    } else if (what === 'wall') {
      if (++this.walls > MOST_WALLS) return 0;
      base = priceOf('wall');
      label = labelOf('wall');
    } else {
      const known = EVENTS[which as string];
      if (!known || this.seen.has(which as string)) return 0;
      this.seen.add(which as string);
      [label, base] = known;
    }
    if (base) {
      this.chain++;
      this.last = t;
      this.longest = Math.max(this.longest, this.chain);
      if (!this.raging(t)) this.meter = Math.min(1, this.meter + 0.035 + Math.min(0.08, base / 14000));
    }
    let paid = Math.round(base * this.multiplier * (this.raging(t) ? 2 : 1));
    if (paid) this.line(label, paid, what !== 'wreck');
    for (const c of this.challenges) {
      if (c.done) continue;
      c.have += c.rule.count(e, id, this);
      if (c.have < c.rule.goal) continue;
      c.done = true;
      this.line(`Challenge: ${c.rule.text}`, CHALLENGE);
      paid += CHALLENGE;
    }
    this.score += paid;
    return paid;
  }

  private line(label: string, amount: number, another = true) {
    const line = this.lines.get(label) ?? { count: 0, total: 0 };
    if (another) line.count++;
    line.total += amount;
    this.lines.set(label, line);
  }
}
