import { daily, ranked, type Run, TOOLS, today } from '../src/modes.ts';
import { tallyOf } from '../src/rooms/index.ts';
import { type Entry, EVENTS } from '../src/scoring.ts';

interface Statement { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null> }
export interface Db { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> }
export type Standing = { best: number; rank: number; total: number };

const BAND = 500; // matches the triggers in schema.sql
const LATEST = 3 * 86_400_000; // a run can still be sent this long after it started
const LONGEST = 100_000; // characters in a request; a real run is about 6,000
const BURST = 250; // breaks in one second; a porcelain shop falling over reaches about 75
const PAGES = /^(https:\/\/sideops-waleed\.github\.io|http:\/\/(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)(:\d+)?)$/;

class Refused extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const refuse = (message: string, status = 400): never => { throw new Refused(status, message); };

const text = new TextEncoder(), hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
let signer: { db: Db; key: Promise<CryptoKey> } | undefined;
function signingKey(db: Db) {
  if (signer?.db !== db) {
    const key = db.prepare('SELECT ticket_key FROM secrets').first<{ ticket_key: string }>()
      .then((row) => crypto.subtle.importKey('raw', text.encode(row!.ticket_key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']));
    signer = { db, key };
    key.catch(() => { signer = undefined; });
  }
  return signer.key;
}
const sign = async (db: Db, what: string) => hex(await crypto.subtle.sign('HMAC', await signingKey(db), text.encode(what)));

/** Plays the list back under the game's own rules. Refuses anything the clock or the room makes impossible. */
export function replay(run: Run, log: unknown, elapsed: number): number {
  if (!Array.isArray(log) || log.length > 3000) return refuse('Not a run');
  const tally = tallyOf(run), hows = new Set(['', 'Kick', 'Throw', 'Knock-on', 'Extinguisher', ...run.tools.map((i) => TOOLS[i])]);
  let room = -1, opened = 0, last = 0;
  log.forEach((entry: Entry, i) => {
    if (!Array.isArray(entry) || entry.length !== 4) refuse('Not a run');
    const [t, what, which, how] = entry;
    if (!Number.isInteger(t) || t < last || !hows.has(how)) refuse('Not a run');
    last = t;
    if (what === 'event' ? !Object.hasOwn(EVENTS, which) : !['crack', 'wreck', 'wall', 'rage', 'room'].includes(what) || !Number.isInteger(which)) refuse('Not a run');
    if (what === 'room') {
      if (which !== ++room || room >= run.rooms.length) refuse('Rooms out of order');
      opened = t;
    } else if (room < 0 || t - opened > run.seconds * 1000 + 200) refuse('Longer than the clock allows');
    if (i >= BURST && t - log[i - BURST][0] < 1000) refuse('Too much at once');
    tally.add(entry);
  });
  if (last > elapsed + 2000) refuse('Faster than the clock');
  return tally.score || refuse('Nothing broken');
}

/** Only this player's own numbers ever leave the database. */
async function standing(db: Db, player: string, board: string): Promise<Standing | null> {
  const own = await db.prepare('SELECT score FROM scores WHERE player = ? AND board = ?').bind(player, board).first<{ score: number }>();
  if (!own) return null;
  const band = Math.floor(own.score / BAND);
  const row = await db.prepare(`SELECT sum(players) AS total, coalesce(sum(CASE WHEN band > ?2 THEN players END), 0)
      + (SELECT count(*) FROM scores WHERE board = ?1 AND score > ?3 AND score < ?4) + 1 AS rank FROM bands WHERE board = ?1`)
    .bind(board, band, own.score, (band + 1) * BAND).first<{ total: number; rank: number }>();
  return { best: own.score, rank: row!.rank, total: row!.total };
}

async function answer(what: string, body: Record<string, unknown>, db: Db, now: number) {
  const { key } = body;
  if (typeof key !== 'string' || !/^[0-9a-f]{32}$/.test(key)) return refuse('No player key');
  const player = hex(await crypto.subtle.digest('SHA-256', text.encode(key))).slice(0, 32);

  if (what === 'start') {
    const board = body.mode === 'ranked' ? ranked('').board : body.mode === 'daily' ? `daily-${today(new Date(now))}` : refuse('No such board');
    const seed = crypto.randomUUID(), claim = [board, seed, now.toString(36)].join('.');
    return { board, seed, ticket: `${claim}.${await sign(db, `${claim}.${player}`)}` };
  }

  if (what === 'finish') {
    const [board, seed, started, mark] = String(body.ticket).split('.'), begun = parseInt(started, 36), elapsed = now - begun;
    if (mark !== await sign(db, `${board}.${seed}.${started}.${player}`)) refuse('Not our ticket');
    if (elapsed > LATEST) refuse('Too late');
    const score = replay(board.startsWith('daily-') ? daily(board.slice(6)) : ranked(seed), body.log, elapsed), run = `${started}-${seed}`;
    const name = String(body.name ?? '').replace(/\p{C}/gu, '').trim().slice(0, 24) || refuse('No name');
    // One transaction. A run sent twice changes nothing; the same ticket with another score is ignored and refused below.
    await db.batch([
      db.prepare('DELETE FROM runs WHERE id < ?').bind((now - LATEST).toString(36)),
      db.prepare('INSERT INTO runs VALUES (?, ?) ON CONFLICT DO NOTHING').bind(run, score),
      db.prepare('INSERT INTO players VALUES (?, ?) ON CONFLICT DO UPDATE SET name = excluded.name WHERE name <> excluded.name').bind(player, name),
      db.prepare(`INSERT INTO scores SELECT ?1, ?2, score, ?3 FROM runs WHERE id = ?4 AND score = ?5
        ON CONFLICT DO UPDATE SET score = excluded.score, at = excluded.at WHERE excluded.score > scores.score`).bind(player, board, now, run, score),
    ]);
    const used = await db.prepare('SELECT score FROM runs WHERE id = ?').bind(run).first<{ score: number }>();
    if (used?.score !== score) refuse('Ticket already used', 409);
    return { score, ...await standing(db, player, board) };
  }

  if (what === 'me') return Object.fromEntries(await Promise.all([ranked('').board, `daily-${today(new Date(now))}`].map(async (board) => [board, await standing(db, player, board)])));

  if (what === 'forget') {
    await db.batch([db.prepare('DELETE FROM scores WHERE player = ?').bind(player), db.prepare('DELETE FROM players WHERE id = ?').bind(player)]);
    return {};
  }
  return refuse('No such call', 404);
}

export async function scoreboard(request: Request, db: Db, now = Date.now()): Promise<Response> {
  const origin = request.headers.get('Origin') ?? '', headers = { 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (!PAGES.test(origin)) return Response.json({ error: 'Wrong page' }, { status: 403 });
  try {
    if (request.method !== 'POST') refuse('POST only', 405);
    if (Number(request.headers.get('Content-Length')) > LONGEST) refuse('Too long', 413);
    const sent = await request.text();
    if (sent.length > LONGEST) refuse('Too long', 413);
    let body: unknown;
    try { body = JSON.parse(sent); } catch { refuse('Not JSON'); }
    if (!body || typeof body !== 'object') refuse('Not JSON');
    return Response.json(await answer(new URL(request.url).pathname.slice('/api/'.length), body as Record<string, unknown>, db, now), { headers });
  } catch (err) {
    if (err instanceof Refused) return Response.json({ error: err.message }, { status: err.status, headers });
    // Over the free daily limit, or the database is away: the page keeps the run and tries again later.
    console.error(err);
    return Response.json({ error: 'Try again later' }, { status: 503, headers });
  }
}
