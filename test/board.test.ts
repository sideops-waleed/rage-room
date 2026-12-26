import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, test } from 'node:test';
import * as api from '../src/api.ts';
import { daily, type Run, ranked } from '../src/modes.ts';
import { tallyOf } from '../src/rooms/index.ts';
import { save, saved } from '../src/save.ts';
import type { Entry } from '../src/scoring.ts';
import { type Db, scoreboard } from '../worker/board.ts';

/** The real schema on Node's own SQLite, behind the few calls of Cloudflare's database that the scoreboard uses. */
function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  const prepare = (text: string, values: never[] = []): any => ({
    bind: (...v: never[]) => prepare(text, v),
    first: async () => sql.prepare(text).get(...values) ?? null,
    run: () => sql.prepare(text).run(...values),
  });
  const db = {
    prepare,
    batch: async (list: { run(): void }[]) => { sql.exec('BEGIN'); try { list.forEach((s) => s.run()); sql.exec('COMMIT'); } catch (err) { sql.exec('ROLLBACK'); throw err; } },
  } as unknown as Db;
  return { sql, db };
}

const PAGE = 'https://sideops-waleed.github.io', NOON = Date.UTC(2026, 11, 25, 12);
let sql: DatabaseSync, db: Db, now: number, down = false;
const said: string[] = [];
const post = async (what: string, body: unknown, origin = PAGE) => {
  const res = await scoreboard(new Request(`https://x/api/${what}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { Origin: origin } }), db, now), text = await res.text();
  said.push(text);
  return { status: res.status, ...JSON.parse(text) };
};
beforeEach(() => {
  ({ sql, db } = database());
  now = NOON;
  down = false;
  said.length = 0;
  save({ key: '', name: '', best: {}, lifetime: 0, pending: [] });
  api.connect('https://x');
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (down) throw new TypeError('Failed to fetch');
    return scoreboard(new Request(url, { ...init, headers: { Origin: PAGE } }), db, now);
  }) as typeof fetch;
});

const player = (n: number) => n.toString(16).padStart(32, '0');
/** A believable run: something breaks every `gap` ms in each room. */
const play = (count = 5, gap = 1000, rooms = 3): Entry[] => Array.from({ length: rooms }, (_, r) => [[r * 60_000, 'room', r, ''] as Entry, ...Array.from({ length: count }, (_, i): Entry => [r * 60_000 + (i + 1) * gap, 'crack', i, 'Axe'])]).flat();
const worth = (run: Run, log: Entry[]) => { const t = tallyOf(run); log.forEach((e) => t.add(e)); return t.score; };
const go = async (key: string, log: unknown, { mode = 'ranked', name = 'Ann', wait = 200_000 } = {}) => {
  const started = await post('start', { key, mode });
  now += wait;
  return { ...started, ...await post('finish', { key, name, ticket: started.ticket, log }) };
};

test('two players get the same total as the game, their own rank, and nobody else', async () => {
  const a = await go(player(1), play(5), { name: 'Secret Ann' }), b = await go(player(2), play(12), { name: 'Hidden Bob' });
  assert.deepEqual([a.score, a.rank, a.total], [worth(ranked(a.seed), play(5)), 1, 1]);
  assert.deepEqual([b.score, b.rank, b.total], [worth(ranked(b.seed), play(12)), 1, 2]);
  const mine = await post('me', { key: player(1) });
  assert.deepEqual(mine['sprint-2'], { best: a.score, rank: 2, total: 2 });
  assert.equal(mine['daily-2026-12-25'], null);
  assert.doesNotMatch(said.join(), /Ann|Bob/);
  assert.ok(!JSON.stringify(mine).includes(String(b.score)));
  assert.deepEqual(sql.prepare('SELECT name FROM players ORDER BY name').all().map((r) => r.name), ['Hidden Bob', 'Secret Ann']);
});

test('a retry counts once, a worse run keeps the best, a used ticket cannot carry another score', async () => {
  const key = player(1), first = await go(key, play(8));
  const again = await post('finish', { key, name: 'Ann', ticket: first.ticket, log: play(8) });
  assert.deepEqual([again.status, again.best, again.total], [200, first.best, 1]);
  assert.equal((await post('finish', { key, name: 'Ann', ticket: first.ticket, log: play(14) })).status, 409);
  const worse = await go(key, play(2));
  assert.deepEqual([worse.best, worse.total], [first.best, 1]);
  assert.ok(worse.score < worse.best);
  const better = await go(key, play(14));
  assert.ok(better.best > first.best);
  assert.deepEqual([better.rank, better.total], [1, 1]);
});

test('impossible runs are refused', async () => {
  const key = player(1), cases: [string, unknown, number?][] = [
    ['faster than the clock', play(), 30_000],
    ['past the end of a room', [[0, 'room', 0, ''], [61_000, 'crack', 1, 'Axe']]],
    ['rooms out of order', [[0, 'room', 1, ''], [500, 'crack', 1, 'Axe']]],
    ['a fourth room', [...play(), [180_000, 'room', 3, '']]],
    ['no room at all', [[500, 'crack', 1, 'Axe']]],
    ['time running backwards', [[0, 'room', 0, ''], [900, 'crack', 1, 'Axe'], [500, 'crack', 2, 'Axe']]],
    ['everything at once', [[0, 'room', 0, ''], ...Array.from({ length: 260 }, (_, i) => [500, 'crack', i, 'Axe'])]],
    ['a tool that is not in the run', [[0, 'room', 0, ''], [500, 'crack', 1, 'Cannon']]],
    ['an event from the language itself', [[0, 'room', 0, ''], [500, 'event', 'constructor', '']]],
    ['nothing broken', [[0, 'room', 0, '']]], ['not a list', { length: 3 }], ['holes', [null]], ['text for time', [['0', 'room', 0, '']]], ['too many entries', Array(3001).fill([0, 'wall', 0, ''])],
  ];
  for (const [why, log, wait] of cases) assert.equal((await go(key, log, { wait })).status, 400, why);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM scores').get()!.n, 0);
});

test('tickets cannot be forged, borrowed, moved to another board or kept forever', async () => {
  const { ticket } = await post('start', { key: player(1), mode: 'ranked' }), send = (t: string, key = player(1)) => post('finish', { key, name: 'Ann', ticket: t, log: play() });
  now += 200_000;
  assert.equal((await send(ticket, player(2))).status, 400);
  assert.equal((await send(ticket.replace('sprint-2', 'daily-2026-12-25'))).status, 400);
  assert.equal((await send(ticket.replace(/.$/, (c: string) => (c === '0' ? '1' : '0')))).status, 400);
  assert.equal((await send('nonsense')).status, 400);
  now += 3 * 86_400_000;
  assert.equal((await send(ticket)).status, 400);
});

test('bad requests and other websites are turned away', async () => {
  assert.equal((await post('start', { key: player(1), mode: 'ranked' }, 'https://evil.example')).status, 403);
  assert.equal((await post('start', { key: player(1), mode: 'ranked' }, 'https://sideops-waleed.github.io.evil.example')).status, 403);
  assert.equal((await post('start', { key: player(1), mode: 'ranked' }, 'http://192.168.1.20:5173')).status, 200);
  assert.deepEqual([(await post('start', { key: 'x', mode: 'ranked' })).status, (await post('start', { key: player(1), mode: 'free' })).status, (await post('start', '{')).status, (await post('start', 'null')).status, (await post('names', { key: player(1) })).status, (await post('start', ' '.repeat(100_001))).status], [400, 400, 400, 400, 404, 413]);
});

test('the daily board follows the day the run started, on the server clock', async () => {
  now = Date.UTC(2026, 11, 25, 23, 59);
  const log = play(3, 1000), late = await go(player(1), log, { mode: 'daily' });
  assert.equal(late.board, 'daily-2026-12-25');
  assert.equal(late.score, worth(daily('2026-12-25'), log));
  assert.equal((await post('me', { key: player(1) }))['daily-2026-12-26'], null);
});

test('deleting removes the name and scores and closes the gap in the ranks', async () => {
  await go(player(1), play(4));
  await go(player(2), play(12), { name: 'Bob' });
  await post('forget', { key: player(2) });
  assert.deepEqual((await post('me', { key: player(1) }))['sprint-2'].rank, 1);
  assert.deepEqual((await post('me', { key: player(1) }))['sprint-2'].total, 1);
  assert.deepEqual(sql.prepare('SELECT name FROM players').all().map((r) => r.name), ['Ann']);
});

test('ranks from the bands match a plain count, ties included', async () => {
  const add = sql.prepare('INSERT INTO scores VALUES (?, ?, ?, 0) ON CONFLICT DO UPDATE SET score = excluded.score');
  for (let i = 0; i < 4000; i++) add.run(`p${i % 1500}`, 'sprint-2', (i * 7919) % 90_000 - ((i * 7919) % 90_000) % 25);
  for (const n of [1, 5, 9, 14]) {
    const { best, rank, total } = await go(player(n), play(n)), above = sql.prepare("SELECT count(*) AS n FROM scores WHERE board = 'sprint-2' AND score > ?").get(best)!.n;
    assert.deepEqual([rank, total], [Number(above) + 1, sql.prepare('SELECT count(*) AS n FROM scores').get()!.n]);
  }
});

test('the page keeps a run while the scoreboard is away and sends it once later', async () => {
  save({ name: 'Ann' });
  const pass = (await api.ticket('ranked'))!;
  now += 200_000;
  down = true;
  assert.equal(await api.ticket('daily'), undefined);
  assert.equal(await api.finish(pass.ticket, play()), 'later');
  assert.equal(await api.mine(), undefined);
  await assert.rejects(api.forget());
  assert.equal(saved.pending.length, 1);
  down = false;
  const [sent] = await Promise.all([api.flush(), api.flush()]);
  assert.deepEqual([(sent.get(pass.ticket) as { rank: number }).rank, saved.pending.length], [1, 0]);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM runs').get()!.n, 1);
  assert.equal(await api.finish('made.up.ticket.0', play()), 'refused');
  assert.equal(saved.pending.length, 0);
});

test('a save code moves the player to another device', async () => {
  save({ name: 'Ann', lifetime: 123_456 });
  const pass = (await api.ticket('ranked'))!, code = api.saveCode();
  now += 200_000;
  const { best } = await api.finish(pass.ticket, play()) as { best: number };
  save({ key: '', lifetime: 0 });
  assert.deepEqual([api.restore('RAGE-short-1'), api.restore(` ${code}\n`)], [false, true]);
  assert.deepEqual([(await api.mine())!['sprint-2'], saved.lifetime], [{ best, rank: 1, total: 1 }, 123_456]);
  await api.forget();
  assert.deepEqual([saved.key, saved.name, sql.prepare('SELECT count(*) AS n FROM players').get()!.n], ['', '', 0]);
});
