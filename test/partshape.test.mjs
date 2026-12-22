// Форма любой детали: срезанные и скруглённые углы, косой торец, наклон в «С нуля».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, toFree } from '../src/model.js';
import { build, cutList } from '../src/rules.js';
import { solve } from '../src/layout.js';
import { check } from '../src/checks.js';
import { toDXF } from '../src/export.js';
import { drawingSvg } from '../src/workshop.js';
import { panelOutline, area, bbox, perimeter } from '../src/shape.js';

test('контур детали: срез, скругление, косой торец, слишком большие срезы урезаются', () => {
  const cut = panelOutline(600, 400, [{ t: 'cut', a: 100, b: 50 }, null, null, null]);
  assert.deepEqual(cut.pts[0], [0, 50]); assert.deepEqual(cut.pts[1], [100, 0]);
  assert.equal(area(cut.pts), 600 * 400 - (100 * 50) / 2);
  const rnd = panelOutline(600, 400, [null, null, { t: 'round', a: 80 }, null]);
  assert.ok(Math.abs(area(rnd.pts) - (600 * 400 - 80 * 80 * (1 - Math.PI / 4))) < 60, 'площадь со скруглением');
  // срез на всю высоту справа — трапеция (косой торец)
  const slant = panelOutline(600, 400, [null, { t: 'cut', a: 200, b: 400 }, null, null]);
  assert.deepEqual(slant.pts, [[0, 0], [400, 0], [600, 400], [0, 400]]);
  const big = panelOutline(600, 400, [{ t: 'round', a: 400 }, { t: 'round', a: 400 }, null, null]);
  assert.ok(big.fixed && area(big.pts) > 0);
  assert.deepEqual(bbox(big.pts), [0, 0, 600, 400]);
  assert.ok(perimeter(rnd.pts) < 2 * (600 + 400));
});

test('шкаф: косой бок и скруглённая полка — в 3D, раскрое, DXF и на чертеже', () => {
  const m = newProduct('wardrobe'); solve(m);
  m.shape = { 'side-r': { c: [null, null, { t: 'cut', a: 300, b: 400 }, null] } };
  const b = build(m);
  const side = b.parts.find((p) => p.key === 'side-r');
  assert.equal(side.face.ax, 0, 'бок: толщина по x');
  assert.ok(side.outline.length === 5 && side.note.includes('Фигурная'));
  // контур для раскроя лежит в размерах детали
  const [, , u1, v1] = bbox(side.outline);
  assert.ok(Math.abs(u1 - side.L) < 0.01 && Math.abs(v1 - side.Wd) < 0.01);
  const rows = cutList(b.parts);
  const sides = rows.filter((r) => r.keys.includes('side-r') || r.keys.includes('side-l'));
  assert.equal(sides.length, 2, 'фигурный бок — отдельной строкой');
  assert.ok(toDXF(m, b).includes('LINE'));
  assert.ok(drawingSvg(m, b, 'side').includes('<path d="M'), 'вид сбоку: контур');
  // срез пришёлся на верхнюю петлю — об этом и говорит проверка, другого нет
  assert.deepEqual(check(m, b).filter((i) => i.level === 'error').map((i) => i.id), ['offhole-side-r']);
  // слишком большой срез — предупреждение, деталь не ломается
  m.shape['side-r'].c[1] = { t: 'cut', a: 400, b: 2000 };
  const b2 = build(m);
  assert.ok(b2.warnings.some((w) => w.includes('уменьшены')));
});

test('«С нуля»: форма переезжает с деталью, наклон отключает проверку наложения', () => {
  const m = newProduct('wardrobe'); solve(m);
  m.shape = { 's0-shelf0': { c: [{ t: 'round', a: 40 }, null, null, null] } };
  const b = build(m);
  const f = toFree(m, b);
  const id = f.free[b.parts.findIndex((p) => p.key === 's0-shelf0')].id;
  assert.ok(f.shape[id], 'форма у новой детали');
  solve(f);
  const fb = build(f);
  assert.ok(fb.parts.find((p) => p.key === id).face);
  // наклонить полку: она теперь заходит в бока — это задумано, проверка не ругается
  const sh = f.free.find((p) => p.id === id);
  sh.box[3] += 40;
  const ovl = () => check(f, build(f)).filter((i) => i.id.startsWith('free-ovl') && i.keys.includes(id));
  assert.ok(ovl().length, 'без наклона — наложение');
  f.shape[id].tilt = { ax: 'z', deg: 15 };
  assert.equal(ovl().length, 0);
  assert.equal(build(f).parts.find((p) => p.key === id).tilt.deg, 15);
});
