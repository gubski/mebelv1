import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../src/nav3d.js';
import { exampleWardrobe } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { coverOf, direct } from '../src/levels.js';

test('камера не уходит под пол', () => {
  for (const [y, d] of [[1300, 4000], [100, 3000], [0, 5000]]) {
    const a = N.maxPolar(y, d, 0);
    assert.ok(y + d * Math.cos(a) >= -1, `высота камеры ${y + d * Math.cos(a)}`);
  }
});
test('панель у выбранного остаётся на экране', () => {
  const view = { W: 1000, H: 700, t: 100 };
  for (const r of [[-50, -40, 30, 60], [900, 600, 1100, 760], [300, 200, 500, 400], [-200, -200, 1300, 900]]) {
    const q = N.barPlace(r, 400, 50, view), [x, y] = q;
    assert.ok(x >= 0 && x + 400 <= 1000 && y >= 0 && y + 50 <= 700, JSON.stringify(q));
  }
});
test('щелчок берёт сам предмет, ящик — целиком', () => {
  assert.equal(direct(null, ['', 's0', 's0-c1', 's0-shelf1']), 's0-shelf1');
  const dr = ['', 's0', 's0-c0', 's0-c0-d1', 's0-c0-d1-front'];
  assert.equal(direct(null, dr), 's0-c0-d1');
  assert.equal(direct('s0-c0-d1', dr), 's0-c0-d1-front');
  assert.equal(direct('s0-c0-d1-side', dr), 's0-c0-d1-front');
});
test('приглушаются только фасады перед выбранным', () => {
  const m = exampleWardrobe(); solve(m); const b = build(m), front = b.parts.filter((p) => p.group === 'Фасады');
  assert.equal(coverOf(m, b, '').size, 0);
  const sh = b.parts.find((p) => /-shelf\d+$/.test(p.key) && front.some((f) => p.box[1] > f.box[1] && p.box[1] < f.box[1] + f.box[4] && f.box[0] < p.box[0] + p.box[3] && f.box[0] + f.box[3] > p.box[0]));
  assert.ok(sh);
  const c = coverOf(m, b, sh.key); assert.ok(c.size > 0 && c.size < front.length);
  for (const k of c) assert.ok(front.some((f) => f.key === k));
  assert.equal(coverOf(m, b, front[0].key).size, 0);
});
