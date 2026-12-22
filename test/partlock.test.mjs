// Замок на детали, «выбрать похожие», кромка на все видимые края, список горячих клавиш.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newProduct, PRODUCTS } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, similarParts } from '../src/rules.js';
import { brokenParts, isPartLocked, lockedParts, setPartLock } from '../src/cfg.js';
import { spliceList } from '../src/divide.js';
import { moveParts } from '../src/partops.js';
import { bandEdges, bareEdges } from '../src/verify.js';
import { KEY_GROUPS } from '../src/keysui.js';

const made = (k = 'wardrobe') => { const m = newProduct(k); solve(m); return { m, b: build(m) }; };
test('замок: своя правка и новая ширина задевают деталь, цвет — нет', () => {
  const { m, b } = made(), k = 's0-shelf1'; assert.ok(b.parts.some((p) => p.key === k)); setPartLock(m, [k], true); assert.ok(isPartLocked(m, k));
  const held = lockedParts(m, b.parts), again = (f) => { const c = structuredClone(m); f(c); solve(c); return brokenParts(c, held, build(c).parts).map((q) => q.key); };
  assert.deepEqual(again(() => {}), []); assert.deepEqual(again((c) => { c.paint[k] = 'u999'; }), []);
  assert.deepEqual(again((c) => moveParts(c, b, [k], [0, 40, 0])), [k]); assert.deepEqual(again((c) => { c.W += 200; }), [k]);
  assert.deepEqual(again((c) => { (c.ops ||= {})[k] = [{ id: 'h', t: 'hole', x: 50, y: 50, d: 8, depth: 0 }]; }), [k]); assert.deepEqual(again((c) => { (c.edit ||= {})[k] = { off: true }; }), [k]);
  assert.deepEqual(again((c) => { setPartLock(c, [k], false); c.W += 200; }), []); // замок снят этой же правкой
  setPartLock(m, [k], false); assert.equal(m.plock, undefined);
});
test('замок идёт за деталью, когда перед ней ставят секцию', () => {
  const { m, b } = made(); setPartLock(m, ['s1-shelf1'], true); const held = lockedParts(m, b.parts);
  spliceList(m, m.sections, '', 0, 0, structuredClone({ ...m.sections[0], id: 'new' })); assert.ok(isPartLocked(m, 's2-shelf1')); assert.ok(!isPartLocked(m, 's1-shelf1'));
  solve(m); assert.deepEqual(brokenParts(m, held, build(m).parts).map((q) => q.key), ['s1-shelf1']); // стала уже и сдвинулась
});
test('выбрать похожие: по виду, размеру и материалу', () => {
  const { b } = made(), d = b.parts.find((p) => p.name === 'Дверь'), s = b.parts.find((p) => p.name === 'Бок ящика');
  assert.equal(similarParts(b.parts, d, 'type').length, b.parts.filter((p) => p.name === 'Дверь').length);
  assert.ok(similarParts(b.parts, s, 'size').every((p) => [p.L, p.Wd].sort().join() === [s.L, s.Wd].sort().join() && p.T === s.T));
  const mat = similarParts(b.parts, d, 'mat'); assert.ok(mat.every((p) => p.mat === 'front')); assert.ok(mat.length > similarParts(b.parts, d, 'type').length);
});
test('кромка на все видимые края: снятая возвращается одним действием', () => {
  for (const k of Object.keys(PRODUCTS)) { const { m, b } = made(k); assert.equal(bareEdges(m, b.parts, m.rules.edgeVisible).filter((x) => x.p.group !== 'Ящики' || x.p.mat === 'front').length, 0, k); }
  const { m } = made('shelving'); m.edit = { 's0-shelf1': { edges: [0, null, null, null] }, 'side-l': { edges: [0.4, null, null, null] } }; solve(m); let b = build(m);
  const l = bareEdges(m, b.parts, 1).filter((x) => x.p.group !== 'Ящики'); assert.ok(l.length >= 2, String(l.length)); bandEdges(m, l, 1); b = build(m);
  assert.equal(b.parts.find((p) => p.key === 's0-shelf1').edges[0], 1); assert.equal(b.parts.find((p) => p.key === 'side-l').edges[0], 1);
});
test('в списке клавиш нет выдуманных: каждая буква обрабатывается', () => {
  const src = ['editui', 'partui', 'main'].map((f) => fs.readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8')).join('\n');
  for (const [, l] of KEY_GROUPS) for (const [k] of l) for (const x of k) if (/^[A-Z]$/.test(x)) assert.ok(new RegExp(`Key${x}\\b|=== '${x.toLowerCase()}'`).test(src), x);
});
