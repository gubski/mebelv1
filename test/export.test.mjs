// Выгрузка (STEP, OBJ, Excel), закупка по поставщикам и история версий.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, PRODUCTS, freePart } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { facesOf, toSTEP } from '../src/step.js';
import { toOBJ, toXLSX } from '../src/export.js';
import { sheetNames, xlsx } from '../src/xlsx.js';
import { xlsxRows } from '../src/hwbook.js';
import { billOfMaterials, estXlsx } from '../src/costs.js';
import { defaultPrices, estimate, normPrices } from '../src/prices.js';
import { addSup, buyXlsx, bySupplier, dropSup, setGroupSup, setSup, supOf } from '../src/buy.js';
import { orderRows } from '../src/hworder.js';
import { AUTO_GAP, AUTO_KEEP, prune, verDrop, verDropAll, verList, verName, verRead, verSave } from '../src/versions.js';

const go = (m) => { solve(m); return build(m); };
// каждое ребро тела используется ровно двумя гранями в разные стороны — оболочка замкнута
function closed(text) {
  const D = new Map([...text.matchAll(/^#(\d+)=(.*);$/gm)].map((q) => [q[1], q[2]])), refs = (s) => [...s.matchAll(/#(\d+)/g)].map((q) => q[1]); let bad = 0, n = 0;
  for (const v of D.values()) if (v.startsWith('CLOSED_SHELL')) {
    n++; const use = new Map();
    for (const f of refs(v)) for (const b of refs(D.get(f).match(/\(([^()]*)\)/)[1])) for (const o of refs(D.get(refs(D.get(b))[0]))) { const q = D.get(o), k = refs(q)[0], a = use.get(k) || [0, 0]; a[q.endsWith('.T.)') ? 0 : 1]++; use.set(k, a); }
    for (const [a, b] of use.values()) if (a !== 1 || b !== 1) bad++;
  }
  return { bad, n };
}
test('STEP: у каждой детали каталога замкнутое тело, все отверстия на месте', () => {
  for (const k of Object.keys(PRODUCTS).filter((x) => x !== 'free').filter((_, i) => i % 6 === 0 || ['islandRound', 'kitchenCornerDiag'].includes(_))) {
    const m = newProduct(k), b = go(m), r = toSTEP(m.name, b.parts, { holes: drillMap(m, b) }), c = closed(r.text);
    assert.equal(c.bad, 0, k); assert.equal(c.n, r.solids, k); assert.equal(r.skipped, 0, k); assert.doesNotMatch(r.text, /NaN|undefined|Infinity/, k); assert.match(r.text, /^ISO-10303-21;[\s\S]*END-ISO-10303-21;\n$/);
  }
});
test('STEP: карман, четверть по краю, паз на весь край и круглые отверстия — одно тело', () => {
  const m = newProduct('wardrobe'); m.type = 'free'; const fp = freePart({ ax: 'y', box: [0, 100, 0, 800, 18, 600] }); fp.id = 'p'; m.free = [fp];
  m.ops = { p: [{ id: 'a', t: 'rect', x: 400, y: 0, w: 300, h: 60, r: 0, depth: 9, side: '+' }, { id: 'b', t: 'groove', dir: 'h', y: 300, x: 400, h: 4, depth: 8, side: '-' }, { id: 'c', t: 'hole', x: 60, y: 100, d: 35, depth: 12, side: '+' }, { id: 'd', t: 'rect', x: 600, y: 450, w: 100, h: 80, r: 12, depth: 6, side: '+' }] };
  const b = go(m), r = toSTEP('п', b.parts, { holes: drillMap(m, b) }); assert.equal(r.solids, 1); assert.equal(r.holes, 1); assert.deepEqual(closed(r.text), { bad: 0, n: 1 });
  assert.match(r.text, /CYLINDRICAL_SURFACE\('',#\d+,17\.5\)/); assert.equal(facesOf(b.parts[0]).length, 1);
});
test('STEP: любой вырез на любой оси, скос и наклон — оболочка замкнута', () => {
  const cases = [{ ops: [{ id: 'a', t: 'rect', x: 400, y: 300, w: 200, h: 100, r: 10, depth: 8, side: '+' }, { id: 'b', t: 'hole', x: 400, y: 300, d: 20, depth: 0 }] }, { ops: [{ id: 'a', t: 'figure', fig: 'heart', x: 500, y: 300, w: 160, h: 80, depth: 6, side: '-' }, { id: 'b', t: 'groove', dir: 'v', y: 300, x: 505, h: 6, w: 6, depth: 7, side: '+' }] }, { ops: [{ id: 'a', t: 'perf', x: 400, y: 300, w: 300, h: 200, d: 10, s: 32, shape: 'round', stagger: true, depth: 0 }] }, { shape: { bev: { v1: 45 } } }, { shape: { c: [{ t: 'round', a: 80 }, { t: 'cut', a: 100, b: 60 }, null, null] } }, { shape: { tilt: { ax: 'z', deg: 30 } } }];
  for (const ax of [0, 1, 2]) cases.forEach((c, i) => {
    const m = newProduct('wardrobe'); m.type = 'free'; const fp = freePart({ ax: 'xyz'[ax], box: [[0, 0, 0, 18, 600, 800], [0, 0, 0, 800, 18, 600], [0, 0, 0, 800, 600, 18]][ax] }); fp.id = 'p'; m.free = [fp]; if (c.ops) m.ops = { p: c.ops }; if (c.shape) m.shape = { p: c.shape };
    const b = go(m), r = toSTEP('п', b.parts, { holes: drillMap(m, b) }); assert.deepEqual(closed(r.text), { bad: 0, n: 1 }, `${ax}/${i}`); assert.equal(r.skipped, 0, `${ax}/${i}`);
  });
});
test('OBJ повторяет контур детали, а не коробку', () => {
  const m = newProduct('islandRound'), b = go(m), t = toOBJ(m, b), nv = (t.match(/^v /gm) || []).length;
  assert.ok(nv > b.parts.length * 8 * 1.5); let max = 0; for (const q of t.matchAll(/^f (.*)$/gm)) for (const i of q[1].split(' ')) max = Math.max(max, +i); assert.ok(max <= nv); assert.doesNotMatch(t, /NaN/);
});
test('Excel: листы читаются обратно, числа остаются числами', () => {
  assert.deepEqual(sheetNames(['A/B', 'A B', 'a b']), ['A B', 'A B 2', 'a b 3']);
  assert.deepEqual(xlsxRows(xlsx([{ name: 'Лист', head: ['Имя', 'Кол'], rows: [['a & <b>', 2.5], ['', 3]] }])), [['Имя', 'Кол'], ['a & <b>', '2.5'], ['', '3']]);
  const m = newProduct('wardrobe2'), b = go(m), bill = billOfMaterials(b.parts, b.hardware, m.rules), r = xlsxRows(toXLSX({ parts: b.parts, bill, order: orderRows([{ m, built: b }]) }));
  assert.equal(r[0][1], 'Деталь'); assert.equal(r.slice(1).reduce((a, x) => a + +x[10], 0), b.parts.filter((p) => !p.fake).length);
  assert.ok(estXlsx(estimate(bill, { holes: 1 }, defaultPrices()), '₽').length > 1000);
});
test('Закупка: раздел одному, строка другому; своих цен поставщик не видит', () => {
  const m = newProduct('wardrobe2'), b = go(m), bill = billOfMaterials(b.parts, b.hardware, m.rules), p = defaultPrices(), a = addSup(p, 'Плиты'), f = addSup(p, 'Метизы');
  assert.equal(addSup(p, 'плиты'), a); assert.equal(addSup(p, '  '), null);
  setGroupSup(p, bill, 'Фурнитура', f.id); setSup(p, 'hw|Конфирмат', a.id, 'Фурнитура'); setSup(p, 'hw|Гвоздь для ХДФ', '', 'Фурнитура'); p.items['hw|Конфирмат'] = 2.5;
  const est = estimate(bill, { holes: 0 }, p), l = bySupplier(est, p), by = Object.fromEntries(l.map((x) => [x.name, x])), n = est.groups.flatMap((g) => g.rows).length;
  assert.equal(l.reduce((s, x) => s + x.rows.length, 0), n); assert.deepEqual(by['Плиты'].rows.map((r) => r.name), ['Конфирмат']); assert.ok(by['Без поставщика'].rows.some((r) => r.name === 'Гвоздь для ХДФ'));
  assert.equal(by['Плиты'].sum, Math.round(b.hardware['Конфирмат'] * 2.5 * 100) / 100);
  assert.ok(!xlsxRows(buyXlsx([by['Плиты']]))[0].some((x) => /Цена|Сумма/.test(x))); assert.equal(xlsxRows(buyXlsx(l, { money: true, cur: '₽' }))[0][3], 'Сумма, ₽');
  const q = normPrices(JSON.parse(JSON.stringify({ ...p, supOf: { ...p.supOf, x: 'нет такого' } }))); assert.deepEqual(q.sup, p.sup); assert.ok(!('x' in q.supOf)); assert.equal(supOf(q, 'hw|Гвоздь для ХДФ', 'Фурнитура'), '');
  setGroupSup(p, bill, 'Фурнитура', a.id); assert.equal(supOf(p, 'hw|Конфирмат', 'Фурнитура'), a.id); dropSup(p, a.id); assert.equal(supOf(p, 'hw|Конфирмат', 'Фурнитура'), '');
});
test('Версии: сами — не чаще 10 минут и только при изменениях, с именем — всегда', async () => {
  const d = { pid: 'v1', name: 'Шкаф', W: 1000 }, t = 1e12, later = (n) => t + n * AUTO_GAP + n;
  assert.ok(await verSave(d, { auto: true, at: t })); assert.equal(await verSave({ ...d, W: 1100 }, { auto: true, at: t + 1000 }), null); assert.equal(await verSave({ ...d, saved: 5, thumb: 'x' }, { auto: true, at: later(1) }), null);
  assert.ok(await verSave({ ...d, W: 1100 }, { auto: true, at: later(2) }));
  const n = await verSave({ ...d, W: 1100 }, { name: 'Клиенту', at: later(3) }); assert.equal(n.name, 'Клиенту'); let l = await verList('v1'); assert.equal(l.length, 2); assert.ok(!('text' in l[0]));
  assert.equal((await verRead(l[1])).W, 1000); await verName(l[1], 'Начало'); assert.equal((await verList('v1'))[1].name, 'Начало'); assert.equal((await verRead(l[1])).W, 1000);
  await verDrop(l[1]); assert.equal((await verList('v1')).length, 1); await verSave({ ...d, pid: 'v2' }); await verDropAll('v1'); assert.equal((await verList('v1')).length, 0); assert.equal((await verList('v2')).length, 1);
  // прореживание: 20 последних, по одной за день; с именем остаются все
  const day = 864e5, many = Array.from({ length: 200 }, (_, i) => ({ id: `a${i}`, at: t - i * day / 4, name: i === 199 ? 'важная' : '' })), drop = new Set(prune(many).map((v) => v.id)), keep = many.filter((v) => !drop.has(v.id));
  assert.ok(!drop.has('a199')); assert.ok(many.slice(0, AUTO_KEEP).every((v) => !drop.has(v.id))); assert.ok(keep.length > AUTO_KEEP && keep.length < 60);
});
