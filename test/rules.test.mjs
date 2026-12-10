import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe } from '../src/model.js';
import { solve, setSectionWidth, setCompHeight, innerHeight } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';

const fresh = () => { const m = exampleWardrobe(); solve(m); return m; };
const count = (b, name) => b.parts.filter((p) => p.name === name).length;

test('пример: 4 двери, 6 ящиков, 2 секции', () => {
  const b = build(fresh());
  assert.equal(count(b, 'Дверь'), 4);
  assert.equal(count(b, 'Фасад ящика'), 6);
  assert.equal(count(b, 'Перегородка'), 1);
  assert.deepEqual(b.warnings, []);
});

test('отсеки заполняют высоту секции точно', () => {
  const m = fresh();
  for (const s of m.sections) assert.equal(s.comps.reduce((a, c) => a + c.h, 0), innerHeight(m, s));
});

test('при изменении высоты фиксированные отсеки не меняются', () => {
  const m = fresh();
  const before = m.sections[0].comps.map((c) => c.h);
  m.H = 2400; solve(m);
  m.sections[0].comps.forEach((c, i) => { if (c.fixed) assert.equal(c.h, before[i]); });
  assert.ok(m.sections[0].comps[2].h < before[2]);
});

test('связанный режим: ширина секции не меняет габарит', () => {
  const m = fresh();
  setSectionWidth(m, 0, 700);
  assert.equal(m.W, 1800);
  assert.equal(m.sections[0].w, 700);
  assert.equal(m.sections[1].w, 1800 - 3 * 18 - 700);
});

test('несвязанный режим: высота отсека меняет габарит', () => {
  const m = fresh(); m.linked = false;
  const h0 = m.H, c = m.sections[0].comps[3].h;
  setCompHeight(m, 0, 3, c + 100);
  assert.equal(m.H, h0 + 100);
});

test('убрать дверь: отсек открыт, дверей меньше', () => {
  const m = fresh();
  m.sections[1].comps.slice(1).forEach((c) => { c.front = 'open'; });
  assert.equal(count(build(m), 'Дверь'), 2);
});

test('одна створка вместо двух', () => {
  const m = fresh(); m.sections[0].leaves = 1;
  const b = build(m);
  assert.equal(count(b, 'Дверь'), 3);
  assert.ok(b.warnings.some((w) => w.includes('шире 600')));
});

test('фасады не выходят за габарит', () => {
  const m = fresh(); const b = build(m);
  for (const p of b.parts.filter((p) => p.mat === 'front')) {
    const [x, y, , w, h] = p.box;
    assert.ok(x >= 0 && x + w <= m.W + 1e-6 && y >= 0 && y + h <= m.H + 1e-6, p.name);
  }
});

test('карта раскроя группирует одинаковые детали', () => {
  const cl = cutList(build(fresh()).parts);
  assert.equal(cl.find((r) => r.name === 'Полка').qty, 8);
});
