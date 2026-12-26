import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG, priceOf } from '../src/catalog.ts';
import { daily, free, marathon, mini, ranked, ROOMS, TOOLS } from '../src/modes.ts';
import { PLANS } from '../src/rooms/index.ts';
import { itemsOf } from '../src/rooms/plan.ts';
import { CHALLENGE, CHALLENGES, type Entry, MOST_WALLS, Tally } from '../src/scoring.ts';

const rooms = Object.values(PLANS).map(itemsOf);
const run = (entries: Entry[], challenges = [] as typeof CHALLENGES, double = false) => { const t = new Tally(rooms, challenges, double); t.add([0, 'room', 0, '']); return { t, paid: entries.map((e) => t.add(e)) }; };
const tv = rooms[0].indexOf('tv-flat'), vase = rooms[0].indexOf('vase');

test('everything in the rooms has a price', () => assert.deepEqual([...new Set(rooms.flat())].filter((id) => !CATALOG[id]), []));

test('a thing pays 30% cracked and the rest when wrecked, once each and in order', () => {
  assert.deepEqual(run([[100, 'wreck', tv, 'Axe'], [100, 'crack', tv, 'Axe'], [100, 'crack', tv, 'Axe'], [9000, 'wreck', tv, 'Axe'], [20000, 'wreck', tv, 'Axe']]).paid, [0, 390, 0, 910, 0]);
});

test('combos grow, are capped, and lapse', () => {
  const { t, paid } = run(Array.from({ length: 30 }, (_, i): Entry => [i * 1000, 'wall', 0, 'Axe']));
  assert.deepEqual([paid[0], paid[1], paid[10], paid[29], t.longest], [35, 39, 70, 105, 30]);
  assert.equal(t.add([29000 + 2501, 'crack', vase, 'Axe']), 26);
});

test('plaster stops paying after a while', () => assert.equal(run(Array.from({ length: MOST_WALLS + 1 }, (_, i): Entry => [i * 3000, 'wall', 0, ''])).paid.at(-1), 0));

test('rage needs a full meter, then doubles for five seconds', () => {
  const { t } = run([[0, 'rage', 0, '']]);
  assert.equal(t.rageUntil, -1);
  for (let i = 0; i < 30; i++) t.add([i * 3000, 'wall', 0, '']);
  assert.equal(t.meter, 1);
  t.add([100000, 'rage', 0, '']);
  assert.deepEqual([t.add([104999, 'wall', 0, '']), t.add([108000, 'wall', 0, ''])], [70, 35]);
});

test('rage does not carry into the next room, where the clock has stood still', () => {
  const { t } = run([]);
  for (let i = 0; i < 30; i++) t.add([i * 2000, 'wall', 0, '']);
  t.add([59_000, 'rage', 0, '']);
  t.add([60_000, 'room', 1, '']);
  assert.equal(t.add([63_000, 'wall', 0, '']), 35);
});

test('challenges and events pay once', () => {
  const { t, paid } = run([[0, 'event', 'blackout', ''], [9000, 'event', 'blackout', ''], [9000, 'event', 'nonsense', '']], CHALLENGES.filter((c) => c.id === 'fuses'));
  assert.deepEqual(paid, [500 + CHALLENGE, 0, 0]);
  assert.equal(t.score, [...t.lines.values()].reduce((s, l) => s + l.total, 0));
});

test('fragile things can pay double', () => assert.equal(run([[0, 'crack', vase, '']], [], true).paid[0], 51));

test('a day is the same for everyone and days differ', () => {
  assert.deepEqual(daily('2026-12-25'), daily('2026-12-25'));
  const days = Array.from({ length: 200 }, (_, i) => daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)));
  assert.equal(new Set(days.flatMap((d) => d.rooms)).size, ROOMS.length);
  assert.ok(new Set(days.map((d) => d.modifiers.map((m) => m.id).sort().join())).size > 40);
  for (const d of days) {
    assert.equal(new Set(d.modifiers).size, 3);
    assert.equal(new Set(d.rooms).size, 3);
    assert.ok(d.rooms.every((id) => ROOMS.includes(id)));
    assert.equal(d.challenges.length, 3);
    if (d.twists.tool !== undefined) for (const { needs } of d.challenges) assert.ok(!needs || needs === TOOLS[d.twists.tool]);
    if (d.twists.dark) assert.ok(d.challenges.every((c) => c.id !== 'fuses'));
    const things = d.rooms.flatMap((id) => itemsOf(PLANS[id]));
    for (const { among, goal } of d.challenges) assert.ok(!among || things.filter(among).length >= goal);
  }
});

test('ranked is always the same three rooms and six tools; toys are earned', () => {
  for (const seed of 'abcdefghijklmnopqrstuvwxyz') {
    const { rooms, seconds, tools, challenges } = ranked(seed);
    assert.deepEqual([rooms, seconds, tools, challenges.length], [['living', 'office', 'antiques'], 60, [0, 1, 2, 3, 4, 5], 3]);
    assert.ok(challenges.every((c) => c.needs !== 'Golf club' && c.needs !== 'Bowling ball'));
  }
  assert.deepEqual([free('office', 0).tools.length, free('office', 60_000).tools.length, free('office', 160_000).tools.length, free('office', 0).rooms[0]], [9, 10, 11, 'office']);
  assert.deepEqual([...marathon('a').rooms].sort(), [...ROOMS].sort());
});

test('surgical: tagged things pay, anything else costs its price and the chain', () => {
  for (const room of ROOMS) {
    const { marked } = mini('surgical', room, 'a'), { things } = PLANS[room];
    assert.equal(new Set(marked).size, 10);
    for (const i of marked!) assert.ok(!things[i].exit && !things.some((t) => t.in && t.in === things[i].name));
  }
  const t = new Tally([['vase', 'mug', 'tv']], [], false, [0]);
  t.add([0, 'room', 0, '']);
  const paid = t.add([100, 'crack', 0, 'Axe']) + t.add([200, 'wreck', 0, 'Axe']);
  assert.equal(paid, t.score);
  assert.ok(paid >= priceOf('vase'));
  assert.equal(t.worth, priceOf('vase'));
  const lost = t.add([300, 'crack', 1, 'Axe']) + t.add([400, 'wreck', 1, 'Axe']);
  assert.deepEqual([lost, t.score, t.chain, t.worth], [-priceOf('mug'), paid - priceOf('mug'), 0, priceOf('vase')]);
  assert.equal(t.add([500, 'wall', 0, '']) + t.add([600, 'event', 'blackout', '']), 0);
  assert.equal(t.score, [...t.lines.values()].reduce((s, l) => s + l.total, 0));
});
