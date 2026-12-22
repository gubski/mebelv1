import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, priceOf, normPrices, defaultPrices, loadPrices, savePrices, supplierText, quoteHtml, money } from '../src/prices.js';
import { billOfMaterials, billCSV } from '../src/costs.js';
import { newRoom, addItem, buildRoom, ROOM_TYPES } from '../src/room.js';

const bill = [
  { group: 'Плитные материалы', rows: [{ name: 'ЛДСП 16 мм · Белый', qty: 2, unit: 'лист', key: 'sheet|ldsp|16|white', note: '' }, { name: 'ХДФ 4 мм', qty: 1, unit: 'лист', key: 'sheet|hdf|4|', note: '' }] },
  { group: 'Кромка', rows: [{ name: 'Кромка 2 мм', qty: 11, unit: 'м', key: 'edge|2', raw: 10, note: '' }] },
  { group: 'Фурнитура', rows: [{ name: 'Петля', qty: 4, unit: 'шт', key: 'hw|Петля', note: '' }] },
];

test('расчёт: материалы, работа, наценка; без цены — считается отдельно', () => {
  const p = defaultPrices();
  Object.assign(p.items, { 'sheet|ldsp|16|': 5000, 'edge|2': 30, 'hw|Петля': 250 });
  Object.assign(p.work, { cut: 400, edge: 40, drill: 8, asm: 10, deliv: 1500 });
  p.markup = 20;
  const e = estimate(bill, { holes: 50 }, p);
  // ЛДСП — по цене «любой декор»; ХДФ без цены
  assert.equal(e.groups[0].rows[0].price, 5000);
  assert.equal(e.groups[0].rows[0].guess, true);
  assert.equal(e.groups[0].rows[1].sum, null);
  assert.equal(e.missing, 1);
  assert.equal(e.mat, 2 * 5000 + 11 * 30 + 4 * 250); // 11330
  const w = Object.fromEntries(e.work.map((x) => [x.id, x.sum]));
  assert.equal(w.cut, 3 * 400, 'распил — по всем листам');
  assert.equal(w.edge, 10 * 40, 'кромление — без запаса');
  assert.equal(w.drill, 50 * 8);
  assert.equal(w.asm, 1133);
  assert.equal(w.deliv, 1500);
  assert.equal(e.cost, 11330 + 1200 + 400 + 400 + 1133 + 1500);
  assert.equal(e.client, Math.round(e.cost * 1.2));
  // точная цена важнее общей
  p.items['sheet|ldsp|16|white'] = 4000;
  assert.equal(priceOf(p, 'sheet|ldsp|16|white').v, 4000);
});

test('прайс: из файла берутся только известные поля; хранится между запусками', () => {
  const p = normPrices({ cur: '€', items: { a: '12.5', b: -3, c: 'x' }, work: { cut: 100, evil: 5 }, markup: '25', firm: { name: 'Мастерская', extra: 1 }, hack: 1 });
  assert.deepEqual(p.items, { a: 12.5 });
  assert.deepEqual(p.work, { cut: 100 });
  assert.equal(p.markup, 25);
  assert.equal(p.cur, '€');
  assert.equal(p.hack, undefined);
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  savePrices(p, store);
  assert.deepEqual(loadPrices(store), p);
  assert.equal(money(62519, '₽'), '62\u00a0519\u00a0₽');
  assert.equal(money(1234.5), '1\u00a0234,50');
});

test('заказ поставщику и предложение клиенту: без себестоимости и наценки', () => {
  const t = supplierText(bill, { title: 'Шкаф', groups: ['Кромка', 'Фурнитура'] });
  assert.match(t, /Кромка 2 мм — 11 м/);
  assert.doesNotMatch(t, /ЛДСП/);
  const p = defaultPrices(); p.firm.name = 'Мастерская <Дуб>';
  const h = quoteHtml({ title: 'Шкаф', size: '1800 × 2400 × 600 мм', materials: ['ЛДСП'], includes: ['Сборка'], total: 62519, prices: p });
  assert.match(h, /62\u00a0519\u00a0₽/);
  assert.match(h, /Мастерская &lt;Дуб&gt;/);
  assert.doesNotMatch(h, /Себестоимость|Наценка/);
});

test('кухня: ведомость с ценами и выгрузка для Excel с итогами', () => {
  const R = newRoom('kitchen'); R.openings = [];
  const rows = Object.values(ROOM_TYPES.kitchen.catalog).flat();
  for (const n of ['Под мойку', 'Ящики']) addItem(R, rows.find((x) => x.name === n), 'b');
  const b = buildRoom(R);
  const bl = billOfMaterials(b.parts, b.hardware, R.rules);
  const p = defaultPrices();
  for (const g of bl) for (const r of g.rows) p.items[r.key] = 100;
  const e = estimate(bl, { holes: 0 }, p);
  assert.equal(e.missing, 0);
  assert.ok(e.mat > 0);
  const csv = billCSV(bl, 'Кухня', e, '₽');
  assert.match(csv, /Цена для клиента/);
  assert.doesNotMatch(csv, /\d\.\d/);
});
