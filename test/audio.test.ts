import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pick, tone, type Track, wave } from '../src/audio.ts';

const run = (energy: number, seconds: number, at: { speed: number; swing: number; combo: number }) => { for (let t = 0; t < seconds; t += 1 / 60) energy = wave(energy, { dt: 1 / 60, ...at }); return energy; };
const busy = { speed: 1, swing: 0.6, combo: 8 }, idle = { speed: 0, swing: 0, combo: 0 };

test('rises within a second and sinks over several', () => {
  const up = run(0.15, 1, busy);
  assert.ok(up > 0.95, String(up));
  assert.ok(run(up, 1, idle) > 0.6);
  assert.ok(run(up, 4, idle) < 0.35);
});

test('opens up steadily through three levels', () => {
  assert.deepEqual([tone(0), tone(0.35), tone(1)].map((x) => ({ ...x, cutoff: Math.round(x.cutoff) })), [{ cutoff: 650, gain: 0.78 }, { cutoff: 1000, gain: 0.95 }, { cutoff: 20000, gain: 1.06 }]);
  for (let e = 0.01; e <= 1; e += 0.01) assert.ok(tone(e).cutoff > tone(e - 0.01).cutoff);
});

test('the track fits the scene, and keeps playing while it still fits', () => {
  const t = (id: string, ...scenes: string[]): Track => ({ id, scenes, title: '', file: '', languages: [], mood: '', license: '' });
  const [menu, living, office, both] = [t('menu', 'menu'), t('a', 'living'), t('b', 'office'), t('c', 'living', 'office')], all = [menu, living, office, both];
  assert.equal(pick(all, ['menu'])!.id, 'menu');
  assert.equal(pick(all, ['office'], both), both);
  assert.ok(['b', 'c'].includes(pick(all, ['office'], living)!.id));
  assert.ok(pick(all, ['nowhere']));
  assert.equal(pick([], ['menu']), undefined);
});

test('every listed track is there and names its source', () => {
  const list: Track[] = JSON.parse(readFileSync(new URL('../worker/assets/audio/tracks.json', import.meta.url), 'utf8'));
  assert.ok(list.length);
  for (const { id, file, license } of list) { assert.equal(file, `/audio/${id}.m4a`); assert.ok(license); assert.ok(existsSync(new URL(`../worker/assets${file}`, import.meta.url))); }
});
