// Материалы деталей, пильный размер, волокна в раскрое, замена A → B, деление секций.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, newProduct, migrate } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { nestGroups } from '../src/nesting.js';
import { billOfMaterials } from '../src/costs.js';
import { estimate, defaultPrices } from '../src/prices.js';
import { setMaterial, usedMaterials, replaceMaterial, useId, cutSize, normMat, priceKey } from '../src/materials.js';
import { parseSplit, divide, spliceSections, shareSections } from '../src/divide.js';
import { toCSV } from '../src/export.js';

const mk = (f) => { const m = exampleWardrobe(); f?.(m); migrate(m); solve(m); return [m, build(m)]; };
const part = (b, k) => b.parts.find((p) => p.key === k);

test('пильный размер: минус кромка по торцам, раскрой берёт его', () => {
  const [m, b] = mk((m) => { m.edit = { 's0-shelf1': { edges: [2, 0.4, 1, 1] } }; });
  const p = part(b, 's0-shelf1');
  assert.equal(p.cutL, Math.round((p.L - 2) * 10) / 10);
  assert.equal(p.cutWd, Math.round((p.Wd - 2.4) * 10) / 10);
  const it = nestGroups(b.parts, m.rules).flatMap((g) => g.items).find((x) => x.part.key === p.key);
  assert.deepEqual([it.L, it.W], [p.cutL, p.cutWd]);
  const row = cutList(b.parts).find((r) => r.keys.includes(p.key));
  assert.deepEqual([row.L, row.cutL, row.cutWd], [Math.round(p.L * 10) / 10, p.cutL, p.cutWd]);
  assert.match(toCSV(m, b), /Длина пильная/);
  assert.deepEqual(cutSize({ L: 600, Wd: 400, edges: [0, 0, 0, 0] }), { L: 600, W: 400 });
});

test('фанера — свой лист, стекло и камень — заказ в размер, без кромки и крепежа', () => {
  const [m, b] = mk((m) => { setMaterial(m, '@body', 'ply'); setMaterial(m, 's0-shelf1', 'glass'); });
  const g = nestGroups(b.parts, m.rules), ply = g.find((x) => x.mk === 'ply');
  assert.deepEqual(ply.size, [2440, 1220]);
  assert.ok(ply.sheets.length && !ply.items.some((x) => x.part.key === 's0-shelf1'));
  assert.ok(ply.unplaced.some((u) => u.part.key === 'side-l'), 'боковина 2694 не входит в лист 2440');
  assert.ok(b.warnings.some((w) => /2440×1220/.test(w)));
  const gl = part(b, 's0-shelf1');
  assert.ok(gl.order && gl.edges.every((e) => !e) && !b.joints.some((j) => j.end.key === gl.key));
  const bill = billOfMaterials(b.parts, b.hardware, m.rules);
  const ord = bill.find((x) => x.group === 'Заказ в размер').rows[0];
  assert.equal(ord.qty, Math.round((gl.L * gl.Wd) / 1e4) / 100);
  assert.ok(bill[0].rows.some((r) => r.name.startsWith('Фанера') && r.note.startsWith('2440 × 1220')));
});

test('волокна: дерево не поворачивается, «поперёк» ложится боком', () => {
  const [m, b] = mk((m) => { m.decor.body = '#caa472|oak'; m.edit = { 's0-shelf1': { grain: 'w' } }; });
  const items = nestGroups(b.parts, m.rules).filter((g) => /oak/.test(g.decor || ''));
  assert.ok(items.length);
  for (const g of items) for (const sh of g.sheets) for (const p of sh.placed) assert.ok(!p.rot, 'деталь с волокнами повёрнута');
  const it = items.flatMap((g) => g.items).find((x) => x.part.key === 's0-shelf1');
  assert.ok(it.across && it.L === it.part.cutWd && it.W === it.part.cutL);
  assert.ok(cutList(b.parts).find((r) => r.keys.includes('s0-shelf1')).across);
});

test('свой материал: толщина, лист и цена доезжают до сметы и до проекта', () => {
  const x = normMat({ name: 'Дуб мой', kind: 'chip', fin: 'sonoma', L: '2500', W: 1830, T: '22', price: '95,5' });
  const [m, b] = mk((m) => { setMaterial(m, '@body', x.id, { mine: [x] }); });
  assert.equal(m.rules.t, 22);
  assert.equal(part(b, 'side-l').T, 22);
  const again = JSON.parse(JSON.stringify(m)); migrate(again); solve(again);
  assert.deepEqual(nestGroups(build(again).parts, again.rules).find((g) => g.mk === x.id).size, [2500, 1830]);
  const pr = defaultPrices(); pr.items[priceKey(x)] = x.price;
  const row = estimate(billOfMaterials(b.parts, b.hardware, m.rules), { holes: 0 }, pr).groups[0].rows.find((r) => r.name.startsWith('Дуб мой'));
  assert.equal(row.price, 95.5); assert.ok(row.sum >= 95.5);
  setMaterial(m, '@body', '');
  assert.equal(m.myMats, undefined); assert.equal(m.mk, undefined);
});

test('заменить A на B: и роль, и покрашенные отдельно', () => {
  const [m, b] = mk((m) => { m.decor.front = 'sonoma'; m.paint['s0-shelf1'] = 'sonoma'; });
  const from = useId(part(b, 's0-shelf1')), u = usedMaterials(b.parts).find((x) => x.id === from);
  assert.ok(u.n > 5);
  const n = replaceMaterial(m, b.parts, from, { fin: 'graphite', mk: 'mdf' });
  assert.equal(n, u.n);
  const b2 = build(m);
  assert.equal(usedMaterials(b2.parts).find((x) => x.id === from), undefined);
  assert.equal(b2.parts.filter((p) => p.mk === 'mdf').length, u.n);
  assert.equal(m.decor.front, 'graphite');
});

test('деление: доли, размеры с остатком, поровну; настройки соседей не сбиваются', () => {
  assert.deepEqual(parseSplit('1:2:1', 1000), [250, 500, 250]);
  assert.deepEqual(parseSplit('600; *', 1000), [600, 400]);
  assert.deepEqual(parseSplit('450,5; *', 1000), [450.5, 549.5]);
  assert.deepEqual(parseSplit('4', 1000), [250, 250, 250, 250]);
  assert.deepEqual(parseSplit('25%; *', 1000), [250, 750]);
  assert.equal(parseSplit('600; 600', 1000), null);
  assert.equal(parseSplit('абв', 1000), null);
  const [m] = mk((m) => { m.paint['s1-shelf1'] = 'graphite'; m.joints = { 's1-shelf1|side-r': { k: 'cam' } }; });
  const w = m.sections[0].w, r = divide(m, 0, null, '1:2');
  assert.equal(r.err, undefined);
  assert.equal(m.sections.length, 3);
  assert.ok(Math.abs(m.sections[0].w * 2 - m.sections[1].w) < 0.1);
  assert.ok(Math.abs(m.sections[0].w + m.sections[1].w + m.rules.t - w) < 0.1);
  assert.equal(m.paint['s2-shelf1'], 'graphite'); assert.equal(m.paint['s1-shelf1'], undefined);
  assert.ok(m.joints['s2-shelf1|side-r']);
  const b = build(m); assert.equal(b.parts.filter((p) => p.name === 'Перегородка').length, 2);
  spliceSections(m, 0, 1);
  assert.equal(m.paint['s1-shelf1'], 'graphite');
  assert.ok(shareSections(m, '1:3').sizes && Math.abs(m.sections[0].w * 3 - m.sections[1].w) < 0.2);
  assert.ok(shareSections(m, '1:2:3').err);
  const n = m.sections[0].comps.length, h = m.sections[0].comps[0].h;
  assert.ok(divide(m, 0, 0, '3').sizes);
  assert.equal(m.sections[0].comps.length, n + 2);
  assert.ok(Math.abs(m.sections[0].comps.slice(0, 3).reduce((a, c) => a + c.h, 0) + 2 * m.rules.t - h) < 0.2);
  assert.ok(divide(m, 0, 0, '20').err);
});

test('волокна фасадов вертикально: фасад ящика кроится поперёк, дверь — вдоль', () => {
  const [m, b] = mk((m) => { m.decor.front = 'sonoma'; m.rules.frontGrain = 'v'; });
  const it = nestGroups(b.parts, m.rules).flatMap((g) => g.items);
  assert.ok(it.filter((x) => x.part.name === 'Фасад ящика').every((x) => x.across));
  assert.ok(it.filter((x) => x.part.name === 'Дверь').every((x) => !x.across));
});
