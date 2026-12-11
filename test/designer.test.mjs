import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, INNER_SLOT } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { check } from '../src/checks.js';
import { compRects, moveShelf, moveComp } from '../src/designer.js';
import { freeDragTo, freeAxes } from '../src/designfree.js';
import { newProduct, normalizeFree } from '../src/model.js';

const built = (m) => { solve(m); return build(m); };
// Отсек со штангой в первой секции примера (над ящиками).
const railComp = (m) => m.sections[0].comps.findIndex((c) => c.fill === 'rail');

test('без наполнения дизайнера шкаф строится как раньше', () => {
  const b = built(exampleWardrobe());
  assert.equal(b.parts.filter((p) => p.adjustable || p.name === 'Фасад внутр. ящика').length, 0);
  assert.ok(!Object.keys(b.hardware).some((k) => /Полкодержатель|Корзина|Блок питания/.test(k)));
  assert.ok(!b.parts.some((p) => p.mirror));
});

test('съёмные полки: детали по сетке 32 мм, полкодержатели и отверстия под них', () => {
  const m = exampleWardrobe(); const ci = railComp(m);
  m.sections[0].comps[ci].fill = 'none';
  m.sections[0].comps[ci].adj = 2;
  const b = built(m);
  const adj = b.parts.filter((p) => p.adjustable);
  assert.equal(adj.length, 2);
  const r = compRects(m).find((q) => q.si === 0 && q.ci === ci);
  for (const p of adj) assert.equal((p.box[1] - r.y0) % 32, 0);
  assert.equal(b.hardware['Полкодержатель'], 8);
  const pins = [...drillMap(m, b).values()].flat().filter((h) => h.note === 'полкодержатель');
  assert.equal(pins.length, 8);
  // съёмная полка не крепится конфирматами
  for (const p of adj) assert.equal(drillMap(m, b).get(p.key).length, 0);
});

test('внутренние ящики: детали, направляющие с проставками, лишние не помещаются', () => {
  const m = exampleWardrobe(); const ci = railComp(m);
  const c = m.sections[0].comps[ci];
  c.fill = 'none'; c.inner = 2;
  let b = built(m);
  assert.equal(b.parts.filter((p) => p.name === 'Фасад внутр. ящика').length, 2);
  assert.equal(b.hardware['Проставка под направляющие'], 4);
  const runnerHoles = [...drillMap(m, b).values()].flat().filter((h) => h.note === 'направляющая').length;
  const b0 = built(exampleWardrobe());
  const runner0 = [...drillMap(exampleWardrobe(), b0).values()].flat().filter((h) => h.note === 'направляющая').length;
  assert.ok(runnerHoles > runner0, 'у внутренних ящиков есть отверстия под направляющие');
  c.inner = 50;
  b = built(m);
  assert.equal(b.parts.filter((p) => p.name === 'Фасад внутр. ящика').length, Math.floor((c.h - 20) / INNER_SLOT));
  const iss = check(m, b).find((x) => x.id.startsWith('inner-fit'));
  assert.equal(iss.level, 'error');
  iss.fixes[0].apply(m);
  assert.ok(!check(m, built(m)).some((x) => x.id.startsWith('inner-fit')));
});

test('аксессуары: фурнитура, 3D-элементы, зеркало на двери и проверки', () => {
  const m = exampleWardrobe(); const ci = railComp(m);
  const c = m.sections[0].comps[ci];
  c.fill = 'none'; c.acc = ['basket', 'trousers', 'led', 'mirror'];
  let b = built(m);
  assert.equal(b.hardware['Корзина сетчатая выдвижная'], 1);
  assert.equal(b.hardware['Брючница выдвижная'], 1);
  assert.equal(b.hardware['Блок питания LED'], 1);
  assert.ok(b.extras.some((e) => e.type === 'basket' && e.slide > 0));
  assert.ok(b.parts.some((p) => p.name === 'Дверь' && p.mirror && p.key.startsWith('s0-')));
  assert.ok(!b.parts.some((p) => p.name === 'Дверь' && p.mirror && p.key.startsWith('s1-')));
  // пантограф в низком отсеке — ошибка с исправлением
  m.sections[0].comps[ci].acc = ['lift'];
  m.sections[0].comps[ci].h = 500; m.sections[0].comps[ci].fixed = true;
  b = built(m);
  const iss = check(m, b).find((x) => x.id.startsWith('acc-low-lift'));
  assert.equal(iss.level, 'error');
  iss.fixes[0].apply(m);
  assert.deepEqual(m.sections[0].comps[ci].acc, []);
});

test('геометрия отсеков дизайнера совпадает с полками из правил', () => {
  const m = exampleWardrobe(); const b = built(m);
  for (const r of compRects(m)) {
    const shelf = b.parts.find((p) => p.key === `s${r.si}-shelf${r.ci}`);
    if (shelf) assert.equal(shelf.box[1], r.y1);
  }
});

test('дизайнер: полку можно утащить на самый низ и под крышу — отсеков столько же, высота та же', () => {
  const m = exampleWardrobe(); solve(m);
  const s = m.sections[0], n = s.comps.length, H = m.H;
  const rs = compRects(m).filter((r) => r.si === 0);
  const sum = () => s.comps.reduce((a, c) => a + c.h, 0);
  const total = sum();
  // верхнюю полку — к самому дну
  moveShelf(m, 0, n - 2, rs[0].y0);
  assert.equal(s.comps.length, n);
  assert.ok(Math.abs(sum() - total) < 0.01, 'сумма высот отсеков не меняется');
  assert.ok(s.comps.every((c) => c.h >= 60));
  assert.equal(s.comps[0].h, 60, 'полка встала у дна (не ближе 60 мм)');
  // и обратно — под крышу
  const rs2 = compRects(m).filter((r) => r.si === 0);
  moveShelf(m, 0, 0, rs2[rs2.length - 1].y1);
  assert.equal(s.comps.length, n);
  assert.equal(s.comps[s.comps.length - 1].h, 60);
  const b = built(m);
  assert.equal(m.H, H);
  assert.equal(check(m, b).filter((i) => i.level === 'error').length, 0);
  // внутри соседних полок — просто меняются два отсека
  const a0 = s.comps[1].h, a1 = s.comps[2].h;
  const r = compRects(m).filter((q) => q.si === 0)[1];
  moveShelf(m, 0, 1, r.y1 - 32);
  assert.equal(s.comps[1].h, a0 - 32); assert.equal(s.comps[2].h, a1 + 32);
});

test('дизайнер: отсек с ящиками переставляется наверх, в другую секцию — обмен наполнением', () => {
  const m = exampleWardrobe(); solve(m);
  const s = m.sections[0], last = s.comps.length - 1;
  const di = s.comps.findIndex((c) => c.fill === 'drawers'), h = s.comps[di].h;
  moveComp(m, 0, di, 0, last);
  assert.equal(s.comps[last].fill, 'drawers'); assert.equal(s.comps[last].h, h);
  const b = built(m);
  assert.ok(b.parts.some((p) => p.key.startsWith(`s0-c${last}-d`) || (p.name === 'Фасад ящика' && p.sec === 0)));
  const other = m.sections[1].comps[0], hOther = other.h, fillOther = other.fill;
  moveComp(m, 0, last, 1, 0);
  assert.equal(m.sections[1].comps[0].fill, 'drawers'); assert.equal(m.sections[1].comps[0].h, hOther, 'высота остаётся на месте');
  assert.equal(s.comps[last].fill, fillOther);
});

test('дизайнер: штанга и съёмные полки — на своей высоте', () => {
  const m = exampleWardrobe(); solve(m);
  const ci = m.sections[0].comps.findIndex((c) => c.fill === 'rail'), c = m.sections[0].comps[ci];
  c.railY = 200; c.adj = 2; c.adjY = [100, 500];
  const b = built(m), r = compRects(m).find((q) => q.si === 0 && q.ci === ci);
  assert.equal(b.extras.find((e) => e.type === 'rail' && e.sec === 0).y, r.y1 - 200);
  const ys = b.parts.filter((p) => p.key.startsWith(`s0-c${ci}-adj`)).map((p) => p.box[1]).sort((a, z) => a - z);
  assert.deepEqual(ys, [r.y0 + 100, r.y0 + 500]);
});

test('дизайнер своего изделия: полка ходит только вверх-вниз, прилипает к краям и не выходит за габарит', () => {
  const m = newProduct('free', { W: 800, H: 720, D: 400 }); normalizeFree(m);
  const sh = m.free.find((p) => p.ax === 'y' && p.box[1] > 0) || m.free.find((p) => p.ax === 'y');
  assert.deepEqual(freeAxes(sh), [false, true]);
  const b = freeDragTo(m, sh.id, 300, -5000, 5, false);
  assert.equal(b[0], sh.box[0], 'вбок не двигается');
  assert.equal(b[1], Math.min(...m.free.map((p) => p.box[1])), 'не ниже низа изделия');
  const side = m.free.find((p) => p.ax === 'x');
  const s2 = freeDragTo(m, side.id, 3, 0, 5, false);
  assert.ok([0, side.box[0]].includes(s2[0]) || Math.abs(s2[0] - side.box[0] - 3) < 1e-9);
});
