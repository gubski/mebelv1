// Чтение DXF: контуры, дуги, блоки, единицы; туда и обратно с нашей выгрузкой
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelsOf, readDXF } from '../src/dxfin.js';
import { partsFromDXF } from '../src/dxfui.js';
import { tracePath } from '../src/shape.js';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { toDXF } from '../src/export.js';

const E = (...rows) => ['0', 'SECTION', '2', 'ENTITIES', ...rows.flat().map(String), '0', 'ENDSEC', '0', 'EOF'].join('\n');
const H = (u, body) => ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', u, '0', 'ENDSEC'].join('\n') + '\n' + body;
const line = (a, b, l = '0') => [0, 'LINE', 8, l, 10, a[0], 20, a[1], 11, b[0], 21, b[1]];
const circ = (x, y, r, l = '0') => [0, 'CIRCLE', 8, l, 10, x, 20, y, 40, r];
const lw = (pts, l = '0', closed = 1) => [0, 'LWPOLYLINE', 8, l, 90, pts.length, 70, closed, ...pts.flatMap(([x, y, b]) => [10, x, 20, y, ...(b ? [42, b] : [])])];
const A = (p) => Math.abs(tracePath(p.nodes).area);
const near = (a, b, e = 0.5) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

test('отрезки вразнобой, круг и вырез внутри', () => {
  const r = panelsOf(E(line([100, 0], [700, 0]), line([700, 400], [700, 0]), line([100, 400], [100, 0.05]), line([100, 400], [700, 400]), circ(150, 50, 17.5), lw([[300, 100], [500, 100], [500, 200], [300, 200]]))), p = r.list[0];
  assert.equal(r.list.length, 1); assert.deepEqual([p.w, p.h, p.rect], [600, 400, true]);
  assert.deepEqual(p.ops.map((o) => [o.t, o.x, o.y, o.d || o.w, o.h]).sort(), [['hole', 50, 50, 35, undefined], ['rect', 300, 150, 200, 100]]);
});
test('дуги: ARC и выгиб полилинии в обе стороны обхода дают ту же площадь', () => {
  const full = 600 * 400 - (1 - Math.PI / 4) * 100 * 100; // один угол скруглён R100
  const arc = E(line([0, 0], [600, 0]), line([600, 0], [600, 300]), [0, 'ARC', 8, 0, 10, 500, 20, 300, 40, 100, 50, 0, 51, 90], line([500, 400], [0, 400]), line([0, 400], [0, 0]));
  const b = Math.tan(Math.PI / 8), pts = [[0, 0], [600, 0], [600, 300, b], [500, 400], [0, 400]], cw = [[0, 0], [0, 400], [500, 400, -b], [600, 300], [600, 0]];
  for (const t of [arc, E(lw(pts)), E(lw(cw))]) near(A(panelsOf(t).list[0]), full);
  near(A(panelsOf(E(lw([[0, 0, 1], [500, 0, 1]]))).list[0]), Math.PI * 250 ** 2, 1); near(A(panelsOf(E(lw([[0, 0, -1], [500, 0, -1]]))).list[0]), Math.PI * 250 ** 2, 1);
  near(A(panelsOf(E(circ(0, 0, 300))).list[0]), Math.PI * 300 ** 2, 10);
  // вогнутый вырез по дуге — внутрь
  near(A(panelsOf(E(lw([[0, 0], [600, 0], [600, 100, -1], [600, 300], [600, 400], [0, 400]]))).list[0]), 600 * 400 - (Math.PI * 100 ** 2) / 2, 1);
});
test('единицы файла и ручной выбор; блок с поворотом, масштабом и зеркалом', () => {
  const sq = lw([[0, 0], [20, 0], [20, 10], [0, 10]]);
  assert.deepEqual([panelsOf(H(1, E(sq))).list[0].w, panelsOf(H(5, E(sq))).list[0].w, panelsOf(E(lw([[0, 0], [2, 0], [2, 1], [0, 1]])), { k: 1000 }).list[0].w], [508, 200, 2000]);
  const b = Math.tan(Math.PI / 8), blk = ['0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '2', 'P', '10', '0', '20', '0', ...lw([[0, 0], [600, 0], [600, 300, b], [500, 400], [0, 400]]).map(String), '0', 'ENDBLK', '0', 'ENDSEC'].join('\n') + '\n';
  const r = panelsOf(blk + E([0, 'INSERT', 8, 0, 2, 'P', 10, 1000, 20, 0, 50, 90], [0, 'INSERT', 8, 0, 2, 'P', 10, 5000, 20, 0, 41, -1], [0, 'INSERT', 8, 0, 2, 'P', 10, 9000, 20, 0, 41, 2, 42, 2])), S0 = 240000 - (1 - Math.PI / 4) * 1e4;
  assert.deepEqual(r.list.map((p) => `${Math.round(p.w)}×${Math.round(p.h)}`).sort(), ['1200×800', '400×600', '600×400']);
  near(r.list.reduce((s, p) => s + A(p), 0), S0 * 6, 3); assert.equal(r.list.length, 3);
});
test('незамкнутое, мелкое и непонятное считаем и говорим; чужие файлы — понятная ошибка', () => {
  const r = panelsOf(E(line([0, 0], [500, 0]), line([500, 0], [500, 300]), circ(900, 0, 5), [0, 'HATCH', 8, 0], lw([[2000, 0], [2400, 0], [2400, 300], [2000, 300]])));
  assert.deepEqual([r.list.length, r.open, r.small, r.skip], [1, 1, 1, { HATCH: 1 }]);
  assert.throws(() => readDXF('AutoCAD Binary DXF\r\n'), /ASCII/); assert.throws(() => readDXF('AC1027abc'), /DWG/); assert.throws(() => readDXF('{"a":1}\nb'), /DXF/);
});
test('наша выгрузка читается назад: размеры, контуры и глубина карманов те же', () => {
  const m = newProduct('wardrobe'); m.shape = { 's0-shelf0': { c: [null, { t: 'round', a: 120 }, null, null] } }; m.ops = { side0: [] };
  solve(m); const b = build(m), key = b.parts[0].key; m.ops = { [key]: [{ id: 'a', t: 'rect', x: 300, y: 500, w: 120, h: 80, r: 0, depth: 8, side: '+' }, { id: 'b', t: 'hole', x: 200, y: 900, d: 60, depth: 0, side: '+' }] };
  const B = build(m), r = panelsOf(toDXF(m, B, drillMap(m, B)));
  const want = new Set(B.parts.map((p) => [p.L, p.Wd].map(Math.round).sort((x, y) => x - y).join('×'))), got = new Set(r.list.map((p) => [p.w, p.h].map(Math.round).sort((x, y) => x - y).join('×')));
  assert.deepEqual([...want].filter((x) => !got.has(x)), []); assert.equal(r.open, 0);
  assert.ok(r.list.some((p) => !p.rect && p.nodes.some((n) => n.h))); const side = r.list.find((p) => p.ops.some((o) => o.depth === 8)); assert.ok(side); assert.ok(side.ops.some((o) => o.t === 'hole' && Math.abs(o.d - 60) < 0.1 && !o.depth));
});
test('детали в изделии: габарит, площадь и отверстия — как на чертеже', () => {
  const b = Math.tan(Math.PI / 8), t = E(lw([[0, 0], [600, 0], [600, 300, b], [500, 400], [0, 400]]), circ(100, 100, 30), lw([[1000, 0], [1500, 0], [1500, 700], [1000, 700]]));
  const m = newProduct('free', { empty: true }), ids = partsFromDXF(m, panelsOf(t).list, { t: 16, mat: 'body' });
  solve(m); const B = build(m), [p, q] = ids.map((id) => B.parts.find((x) => x.key === id));
  assert.deepEqual([p.L, p.Wd].sort((x, y) => x - y), [400, 600]); assert.deepEqual([q.L, q.Wd, q.T], [700, 500, 16]); near(p.flat.area, 240000 - (1 - Math.PI / 4) * 1e4, 1);
  assert.equal(p.outlineHoles.length, 1); assert.ok(!q.outline); assert.deepEqual(B.warnings || [], []);
});
