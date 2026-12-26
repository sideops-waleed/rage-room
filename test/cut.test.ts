import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, type BufferGeometry, SphereGeometry, TorusGeometry } from 'three';
import { area, cut, prepare, thicken, volume, type CutOptions, type Triangle } from '../tools/cut.ts';

function triangles(geometry: BufferGeometry): Triangle[] {
  const g = geometry.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const tris: Triangle[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const t: Triangle = { mat: 0, part: 0, cap: -1, v: [i, i + 1, i + 2].map((k) => [
      p.getX(k), p.getY(k), p.getZ(k), n.getX(k), n.getY(k), n.getZ(k), uv.getX(k), uv.getY(k), 0, 0, 0]) };
    if (area(t) > 1e-12) tris.push(t);
  }
  return tris;
}
const near = (a: number, b: number, share: number) => assert.ok(Math.abs(a - b) <= Math.abs(b) * share, `${a} is not within ${share * 100}% of ${b}`);
const sum = (list: { volume: number }[]) => list.reduce((s, p) => s + p.volume, 0);
const base: CutOptions = { pieces: 20, wall: 0.01, inside: 1, seed: 3 };

for (const [name, make] of Object.entries({
  box: () => new BoxGeometry(0.4, 0.7, 0.3), sphere: () => new SphereGeometry(0.3, 24, 16), ring: () => new TorusGeometry(0.3, 0.08, 12, 24),
})) {
  for (const grain of [false, true]) test(`${name} pieces add up to the whole${grain ? ', cut along the grain' : ''}`, () => {
    const whole = Math.abs(volume(triangles(make())));
    const { pieces } = cut(triangles(make()), { ...base, grain });
    assert.ok(pieces.length >= 20);
    near(sum(pieces), whole, 1e-6);
  });
}

test('a hollow object keeps its wall volume and stays hollow', () => {
  const shell = triangles(new SphereGeometry(0.3, 32, 20));
  prepare(shell);
  const wallVolume = Math.abs(volume(thicken(shell, 0.01, 1)));
  near(wallVolume, 4 * Math.PI * 0.3 ** 2 * 0.01, 0.05);
  const { pieces } = cut(triangles(new SphereGeometry(0.3, 32, 20)), { ...base, hollow: true });
  near(sum(pieces), wallVolume, 1e-6);
});

test('an open surface gets a wall and a rim', () => {
  const bowl = triangles(new SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  prepare(bowl);
  const wallVolume = Math.abs(volume(thicken(bowl, 0.01, 1)));
  near(wallVolume, 2 * Math.PI * 0.3 ** 2 * 0.01, 0.06);
  const { pieces } = cut(triangles(new SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), base);
  near(sum(pieces), wallVolume, 1e-6);
});

test('bonds tie every piece into one object', () => {
  const left = triangles(new BoxGeometry(0.1, 0.8, 0.1)), right = triangles(new BoxGeometry(0.1, 0.1, 0.8).translate(0.1, 0, 0));
  const { pieces, bonds } = cut([...left, ...right], { ...base, pieces: 8 });
  const seen = new Set([0]);
  for (let grew = true; grew;) { grew = false; for (const { a, b } of bonds) if (seen.has(a) !== seen.has(b)) { seen.add(a).add(b); grew = true; } }
  assert.equal(seen.size, pieces.length);
  assert.ok(bonds.every((b) => b.area > 0));
});
