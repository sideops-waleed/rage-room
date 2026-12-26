import type { Standing } from '../worker/board.ts';
import { save, saved } from './save.ts';
import type { Entry } from './scoring.ts';

export type Ticket = { board: string; seed: string; ticket: string };
export type Sent = { key: string; name: string; ticket: string; log: Entry[] };
const QUEUE = 8; // finished runs kept while the scoreboard is away

let server = '';
export const connect = (url: string) => { server = url; };

async function call<T>(what: string, body: object, wait = 10_000): Promise<T> {
  // Sent as plain text, which spares the browser from asking permission first.
  const res = await fetch(`${server}/api/${what}`, { method: 'POST', body: JSON.stringify({ key: saved.key, ...body }), signal: AbortSignal.timeout(wait) });
  if (!res.ok) throw Object.assign(new Error(`Scoreboard answered ${res.status}`), { status: res.status });
  return res.json();
}

/** Asks for a ticket. Without one the run is still played, just not ranked. */
export async function ticket(mode: 'ranked' | 'daily'): Promise<Ticket | undefined> {
  if (!saved.key) save({ key: crypto.randomUUID().replaceAll('-', '') });
  try { return await call<Ticket>('start', { mode }, 2500); } catch { return undefined; }
}

/** Sends a finished run. 'later' means it is kept on this device and tried again. */
export async function finish(ticket: string, log: Entry[]): Promise<Standing | 'later' | 'refused'> {
  save({ pending: [...saved.pending, { key: saved.key, name: saved.name, ticket, log }].slice(-QUEUE) });
  return (await flush()).get(ticket) ?? 'later';
}

let sending: Promise<Map<string, Standing | 'refused'>> | undefined;
/** Sends everything still waiting, oldest first, and stops at the first sign of trouble. */
export async function flush(): Promise<Map<string, Standing | 'refused'>> {
  await sending;
  return (sending ??= send().finally(() => { sending = undefined; }));
}
async function send() {
  const results = new Map<string, Standing | 'refused'>();
  for (const run of [...saved.pending]) {
    try { results.set(run.ticket, await call<Standing>('finish', run)); } catch (err) {
      const { status = 0 } = err as { status?: number };
      if (status < 400 || status >= 500 || status === 429) break;
      results.set(run.ticket, 'refused');
    }
    save({ pending: saved.pending.filter((p) => p.ticket !== run.ticket) });
  }
  return results;
}

/** This player's standing on today's boards, or undefined if there is nothing to show. */
export async function mine(): Promise<Record<string, Standing | null> | undefined> {
  if (!saved.key) return undefined;
  try { return await call('me', {}); } catch { return undefined; }
}

/** Removes the name and scores from the server first, so a failure leaves the key that can still delete them. */
export async function forget() {
  await sending;
  if (saved.key) await call('forget', {});
  save({ key: '', name: '', best: {}, lifetime: 0, pending: [] });
}

/** The save code is the player's secret key plus the lifetime damage that unlocks toys. */
export function saveCode() {
  if (!saved.key) save({ key: crypto.randomUUID().replaceAll('-', '') });
  return `RAGE-${saved.key}-${Math.round(saved.lifetime).toString(36)}`;
}
export function restore(code: string): boolean {
  const parts = /^RAGE-([0-9a-f]{32})-([0-9a-z]{1,9})$/i.exec(code.trim());
  if (!parts) return false;
  save({ key: parts[1].toLowerCase(), lifetime: Math.max(saved.lifetime, parseInt(parts[2], 36)), best: {} });
  return true;
}
