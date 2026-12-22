import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { blumHinges, blumParts, pickLift, pickRun, plateFor } from '../src/blum.js';
import { addedName, artsFor, orderCsv, orderRows, pricesFrom } from '../src/hworder.js';
import { supplierText } from '../src/prices.js';

const make = (kind, fn = () => {}) => { const m = newProduct(kind); m.rules.hwSys = 'blum'; fn(m); const sv = solve(m), b = build(m); return { m, b, is: check(m, b, sv) }; };
const arts = (x) => Object.fromEntries(blumParts(x.m, x.b).rows.map((r) => [r.art, r.n]));

test('число петель растёт с высотой и весом', () => {
  assert.deepEqual([700, 1400, 2000, 2400].map((h) => blumHinges(h, 3)), [2, 3, 4, 5]);
  assert.ok(blumHinges(700, 15) > 2);
});
test('шкаф с ящиками: петли, планки, направляющие и замки с артикулами', () => {
  const x = make('wardrobe2'), a = arts(x), dr = Object.values(x.b.parts).filter((p) => /-[di]\d+-side-l$/.test(p.key)).length;
  assert.equal(a['760H5000S'], dr); assert.equal(a['T51.7601'], dr);
  assert.equal(a['71B3550'], a['173L6100']);
  const h = Object.entries(x.b.hardware).filter(([k]) => /^Петля .*Blum/.test(k)).reduce((s, [, n]) => s + n, 0);
  assert.equal(a['71B3550'], h, 'петель столько же, сколько в спецификации');
});
test('TANDEM: другие артикулы и длина ящика на 10 мм короче направляющей', () => {
  const x = make('kitchenDrawers', (m) => { m.rules.blumRun = 'tandem'; });
  assert.deepEqual(arts(x), { '560H5500B': 3, 'T51.1700.04': 3 });
  assert.equal(x.b.parts.find((p) => /-d0-side-l$/.test(p.key)).L, 540);
});
test('нагрузка на ящик меняет направляющую, слишком большая — предупреждение', () => {
  const heavy = make('kitchenDrawers', (m) => { m.rules.drawerKg = 55; });
  assert.ok(Object.keys(arts(heavy)).some((k) => k.startsWith('766H')));
  const t = make('kitchenDrawers', (m) => { m.rules.blumRun = 'tandem'; m.rules.drawerKg = 45; });
  assert.ok(t.is.some((i) => i.id.startsWith('blum-')));
  assert.equal(pickRun({ fam: 'movento', len: 500, side: 16, kg: 20 }).art, '760H5000S');
});
test('подъёмник: по весу, высоте и глубине; не подходит — причина', () => {
  assert.equal(pickLift({ h: 400, w: 600, d: 300, kg: 3 }).ok, true);
  const no = pickLift({ h: 900, w: 600, d: 300, kg: 6 }); assert.equal(no.ok, false); assert.ok(no.why);
  assert.ok(plateFor('full', 16));
});
test('артикулы одной двери, а не всего шкафа', () => {
  const x = make('wardrobe2'), bp = blumParts(x.m, x.b), name = Object.keys(x.b.hardware).find((k) => /^Петля .*Blum/.test(k));
  const all = artsFor(bp, name), one = artsFor(bp, name, x.b.parts.find((p) => p.hinges).key);
  assert.ok(all[0].n > one[0].n && one[0].n > 0);
});
test('список фурнитуры: каждая строка спецификации попала в заказ один раз', () => {
  const x = make('wardrobe2'), rows = orderRows([{ m: x.m, built: x.b, title: 'Шкаф' }]);
  const spec = new Set(rows.map((r) => r.spec)), names = Object.keys(x.b.hardware);
  assert.deepEqual(names.filter((n) => !spec.has(n)), []);
  assert.equal(rows.find((r) => r.art === '71B3550').n, arts(x)['71B3550']);
  const two = orderRows([{ m: x.m, built: x.b, title: 'A' }, { m: x.m, built: x.b, title: 'B' }]).find((r) => r.art === '71B3550');
  assert.equal(two.n, 2 * arts(x)['71B3550']); assert.deepEqual(two.where, ['A', 'B']);
  const csv = orderCsv(rows); assert.ok(csv.startsWith('\uFEFF№;Артикул')); assert.equal(csv.split('\r\n').length, rows.length + 1);
});
test('добавленное из каталога — в спецификации, заказе и сообщении поставщику', () => {
  const add = { id: 'h1', art: 'AB-100', name: 'Петля тестовая', n: 3 };
  const x = make('wardrobe2', (m) => { m.hwAdd = [add]; });
  assert.equal(x.b.hardware[addedName(add)], 3);
  assert.equal(orderRows([{ m: x.m, built: x.b }]).find((r) => r.art === 'AB-100').n, 3);
  const t = supplierText([{ group: 'Фурнитура', rows: [{ name: 'Петля', qty: 2, unit: 'шт' }] }], { arts: () => [{ art: '71B3550', n: 2 }] });
  assert.match(t, /71B3550 × 2/);
});
test('цена строки собирается из цен её артикулов; без одной цены строка не меняется', () => {
  const x = make('wardrobe2'), ps = [{ m: x.m, built: x.b }], book = (l) => [{ items: l.map(([art, price]) => ({ art, price })) }];
  const name = Object.keys(x.b.hardware).find((k) => /^Петля .*Blum/.test(k));
  assert.equal(pricesFrom(ps, book([['71B3550', 3], ['173L6100', 1.5]])).set[`hw|${name}`], 4.5);
  const r = pricesFrom(ps, book([['71B3550', 3]])); assert.equal(r.set[`hw|${name}`], undefined); assert.ok(r.miss.includes('173L6100'));
});
