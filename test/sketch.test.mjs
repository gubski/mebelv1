import { test } from 'node:test';
import assert from 'node:assert/strict';
import { binarize, detectVerticals, detectHorizontals, toModel } from '../src/sketch.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';

// Рисуем «эскиз» шкафа 1800×2700 в масштабе 1 px = 3 мм: рамка, перегородка, стык створок, цоколь, полки, ящики.
function drawing() {
  const w = 700, h = 1000, rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const dot = (x, y) => { const i = (y * w + x) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 20; };
  const hl = (y, x0, x1) => { for (let x = x0; x <= x1; x++) for (let k = 0; k < 2; k++) dot(x, y + k); };
  const vl = (x, y0, y1) => { for (let y = y0; y <= y1; y++) for (let k = 0; k < 2; k++) dot(x + k, y); };
  const crop = { x: 50, y: 50, w: 600, h: 900 }; // 600 px = 1800 мм, 900 px = 2700 мм
  hl(50, 50, 650); hl(949, 50, 650); vl(50, 50, 950); vl(649, 50, 950);
  vl(350, 50, 950); // перегородка
  vl(200, 80, 700); // стык створок в левой секции (неполная высота)
  hl(920, 50, 650); // цоколь 90 мм
  hl(300, 50, 350); // полка слева
  for (let y = 50; y <= 950; y++) dot(500, y); // тонкая размерная линия на всю высоту — не перегородка
  for (let x = 50; x <= 650; x++) dot(x, 150); // тонкая горизонтальная размерная линия — не полка
  hl(860, 350, 650); hl(780, 350, 650); hl(700, 350, 650); // ящики справа: шаг 240 мм
  return { w, h, rgba, crop };
}

test('эскиз: перегородка, створки, цоколь, полки и ящики находятся и дают модель', () => {
  const { w, h, rgba, crop } = drawing();
  const bin = binarize(rgba, w, h);
  const v = detectVerticals(bin, w, crop);
  assert.deepEqual(v.map((l) => l.type).sort(), ['leaf', 'off', 'part']);
  const hs = detectHorizontals(bin, w, crop, v, 3);
  assert.equal(hs.filter((l) => l.type === 'plinth').length, 2);
  assert.equal(hs.filter((l) => l.type === 'drawer').length, 2);
  assert.equal(hs.filter((l) => l.type === 'shelf').length, 2); // полка слева и верх ящиков справа
  const m = toModel(crop, v, hs, { W: 1800, H: 2700, D: 600, kind: 'wardrobe', base: 'auto' });
  assert.equal(m.rules.base, 'plinth');
  assert.ok(Math.abs(m.rules.plinth - 90) < 15);
  assert.equal(m.sections.length, 2);
  assert.equal(m.sections[0].leaves, 2);
  assert.equal(m.sections[1].comps[0].fill, 'drawers');
  assert.equal(m.sections[1].comps[0].drawers, 3);
  assert.deepEqual(solve(m), []);
  const b = build(m);
  assert.equal(b.parts.filter((p) => p.name === 'Перегородка').length, 1);
  assert.ok(b.parts.length > 15);
});
