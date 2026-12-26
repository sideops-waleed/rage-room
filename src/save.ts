import type { Sent } from './api.ts';

/** Kept on this device. Only the name, the player key and finished ranked runs are ever sent, by api.ts. */
const KEY = 'rage-room';
const fresh = { name: '', key: '', pending: [] as Sent[], best: {} as Record<string, number>, lifetime: 0, volume: 0.8, music: 0.6, track: 'auto', language: '', shake: true, flashes: true, shots: true, skins: [] as string[] };
export type Saved = typeof fresh;

function read(): Saved {
  try { return { ...structuredClone(fresh), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return structuredClone(fresh); }
}
export const saved: Saved = read();
/** Private windows may refuse to store anything; the game still works, it just forgets. */
export function save(change: Partial<Saved>) {
  Object.assign(saved, change);
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* nothing to be done */ }
}
