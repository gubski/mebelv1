import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, newProduct } from '../src/model.js';
import { solve, setSectionWidth } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';

const run = (m) => { const lw = solve(m); return check(m, build(m), lw); };

test('проверка: пример 30605977 без ошибок', () => {
  assert.equal(run(exampleWardrobe()).filter((x) => x.level === 'error').length, 0);
});

test('проверка: шкаф шириной 200 мм — ошибки, и исправление их убирает', () => {
  const m = exampleWardrobe(); m.W = 200;
  const iss = run(m);
  assert.equal(iss[0].level, 'error'); // ошибки идут первыми
  const many = iss.find((x) => x.id === 'too-many-sec');
  assert.ok(many);
  many.fixes.find((f) => f.label.startsWith('Ширина')).apply(m);
  assert.ok(!run(m).some((x) => x.id === 'too-many-sec'));
});

test('проверка: секция 1000 мм в шкафу 600 мм — «не поместилось» и исправление увеличивает шкаф', () => {
  const m = newProduct('wardrobe', { W: 600 }); m.linked = true;
  const lw = setSectionWidth(m, 0, 1000);
  const iss = check(m, build(m), lw);
  assert.ok(!iss.some((x) => x.id === 'sec-sum')); // секции поместились в габарит
  const e = iss.find((x) => x.id === 'asked-sec-0');
  assert.ok(e && e.level === 'error');
  e.fixes[0].apply(m);
  solve(m);
  assert.equal(Math.round(m.sections[0].w), 1000);
  assert.ok(m.W > 1000);
});

test('проверка: шкаф 150 мм с двумя секциями — секции шире шкафа', () => {
  const m = newProduct('wardrobe', { W: 150 });
  const e = run(m).find((x) => x.id === 'sec-sum');
  assert.ok(e && e.level === 'error');
  e.fixes[0].apply(m);
  assert.ok(!run(m).some((x) => x.id === 'sec-sum'));
});

test('проверка: ящики при глубине 200 и штанга при малой глубине', () => {
  const m = exampleWardrobe(); m.D = 200;
  const ids = run(m).map((x) => x.id);
  assert.ok(ids.some((i) => i.startsWith('drw-deep')));
  assert.ok(ids.some((i) => i.startsWith('rail-deep')));
});

test('проверка: широкая створка предлагает добавить створку', () => {
  const m = exampleWardrobe(); m.sections[0].leaves = 1;
  const x = run(m).find((i) => i.id === 'leaf-wide-0');
  assert.ok(x);
  x.fixes[0].apply(m);
  assert.equal(m.sections[0].leaves, 2);
  assert.ok(!run(m).some((i) => i.id === 'leaf-wide-0'));
});

test('проверка: много ящиков в низком отсеке', () => {
  const m = exampleWardrobe(); m.sections[0].comps[0].drawers = 12;
  const x = run(m).find((i) => i.id === 'drw-low-0-0');
  assert.ok(x && x.level === 'error');
  x.fixes[0].apply(m);
  assert.ok(!run(m).some((i) => i.id === 'drw-low-0-0'));
});

test('ниша: по ширине, высоте, подъём под потолок и неровные стены', () => {
  const m = newProduct('wardrobe2');
  solve(m);
  m.niche = { w: [m.W + 10, m.W + 30, m.W + 40], h: [0, 0, 0] };
  let iss = run(m);
  const w = iss.find((i) => i.id === 'niche-w');
  assert.ok(w && w.level === 'error', 'не входит по ширине');
  assert.ok(iss.find((i) => i.id === 'niche-skew-w'), 'разница 30 мм — нащельник');
  w.fixes[0].apply(m);
  assert.ok(!run(m).some((i) => i.id === 'niche-w'), 'после исправления входит');
  m.niche.h = [m.H + 40, 0, 0];
  iss = run(m);
  const t = iss.find((i) => i.id === 'niche-tilt');
  assert.ok(t, 'диагональ больше высоты ниши');
  t.fixes[0].apply(m);
  assert.ok(Math.hypot(m.H, m.D) < m.niche.h[0], 'ниже — поднимается');
  assert.ok(!run(m).some((i) => i.id.startsWith('niche-') && i.id !== 'niche-skew-w'));
});

test('уголки от опрокидывания: высокий шкаф и узкий комод с ящиками — да, навесной и тумба — нет', async () => {
  const { tipBrackets, TIP_HW } = await import('../src/rules.js');
  const hw = (k) => { const m = newProduct(k); solve(m); return [m, build(m).hardware[TIP_HW] || 0]; };
  const [w, n] = hw('wardrobe2');
  assert.equal(n, w.W > 1200 ? 3 : 2);
  const m = newProduct('wardrobe2'); m.rules.base = 'none'; solve(m);
  assert.equal(tipBrackets(m), 0, 'навесной');
  m.rules.base = 'plinth'; m.H = 800;
  assert.equal(tipBrackets(m), 0, 'низкий');
});
