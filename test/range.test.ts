import assert from 'node:assert/strict';
import test from 'node:test';
import { ranged } from '../worker/range.ts';

const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const ask = (range?: string) => ranged(new Request('http://x/audio/a.m4a', range ? { headers: { Range: range } } : {}), new Response(bytes, { headers: { 'Content-Type': 'audio/mp4' } }));

for (const [range, from, to] of [['bytes=100-199', 100, 199], ['bytes=0-1', 0, 1], ['bytes=900-', 900, 999], ['bytes=-50', 950, 999], ['bytes=990-5000', 990, 999]] as const) {
  test(`${range} returns exactly that part`, async () => {
    const res = await ask(range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('Content-Range'), `bytes ${from}-${to}/1000`);
    assert.equal(res.headers.get('Content-Length'), String(to - from + 1));
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes.slice(from, to + 1));
  });
}
test('no range returns the whole file and offers ranges', async () => {
  const res = await ask();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Accept-Ranges'), 'bytes');
  assert.equal((await res.arrayBuffer()).byteLength, 1000);
});
test('a range past the end is refused', async () => {
  const res = await ask('bytes=2000-');
  assert.equal(res.status, 416);
  assert.equal(res.headers.get('Content-Range'), 'bytes */1000');
});
