import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, INNER_SLOT } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { check } from '../src/checks.js';
import { compRects } from '../src/designer.js';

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
