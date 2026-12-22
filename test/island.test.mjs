// Остров с круглым торцом: фигурные детали (контур в плане), гнутые двери, рифление, производство.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { build, cutList } from '../src/rules.js';
import { solve, cabW } from '../src/layout.js';
import { check } from '../src/checks.js';
import { toDXF } from '../src/export.js';
import { drawingSvg } from '../src/workshop.js';
import { area, bbox, bentProfile, flatProfile, slabOutline, halfDisc, perimeter } from '../src/shape.js';

const island = (over = {}) => { const m = newProduct('islandRound'); Object.assign(m.island, over); solve(m); return m; };

test('контуры: дуга, рифление, столешница — замкнуты, против часовой, нужного размера', () => {
  const half = halfDisc(0, 300, 280, 1);
  assert.ok(area(half) > 0);
  assert.ok(Math.abs(area(half) - (Math.PI * 280 * 280) / 2) < 900, 'площадь полукруга');
  const b = bbox(bentProfile(0, 300, 282, 300, -Math.PI / 2, 0, { rib: 30, gap: 0, dep: 8 }));
  assert.ok(b[2] > 300 && b[2] <= 308.01, 'рейки выступают на глубину');
  const flat = flatProfile(0, 1000, -18, 18, -1, { rib: 30, gap: 4, dep: 6 });
  assert.ok(area(flat) > 0);
  assert.ok(bbox(flat)[1] < -23.5 && bbox(flat)[3] === 0, 'рейки наружу (z меньше)');
  const slab = slabOutline(0, 2000, 0, 900, 'both');
  assert.ok(Math.abs(perimeter(slab) - (2 * 1100 + Math.PI * 900)) < 5, 'прямые участки + два полукруга');
});

test('остров: корпус, круглый торец, облицовка, столешница; проверка без замечаний', () => {
  const m = island();
  assert.equal(cabW(m), 2200);
  assert.equal(m.sections.reduce((a, s) => a + s.w, 0) + 5 * m.rules.t, 2200, 'секции по ширине корпуса');
  const b = build(m);
  const key = (k) => b.parts.find((p) => p.key === k);
  for (const k of ['er-bot', 'er-top', 'er-shelf1', 'er-door0', 'er-door1', 'clad-back', 'clad-l', 'countertop', 'plinth', 'er-plinth']) assert.ok(key(k), k);
  assert.equal(key('side-l').box[1], m.rules.plinth, 'боковины стоят на цоколе');
  // двери торца: петли у корпуса, открываются наружу
  assert.deepEqual(key('er-door0').pivot, [2200, 0]); assert.equal(key('er-door0').hinge, 'r');
  assert.deepEqual(key('er-door1').pivot.map(Math.round), [2200, 600]); assert.equal(key('er-door1').hinge, 'l');
  assert.ok(key('er-door0').bent.r === 300 && key('er-door0').note.includes('гнутый МДФ'));
  // столешница: круглый торец за корпусом, свес для сидения, вырез под варочную панель
  const top = key('countertop');
  assert.ok(top.box[2] < -300, 'свес для сидения');
  assert.equal(top.prism.holes.length, 1);
  assert.ok(b.extras.some((e) => e.type === 'hob') && b.extras.filter((e) => e.type === 'stool').length === 2);
  assert.equal(b.summary.doors, 2 + 2);
  assert.deepEqual(check(m, b).map((i) => i.text), []);
});

test('остров: варианты торцов и облицовки строятся без замечаний', () => {
  for (const over of [{ ends: 'both' }, { ends: 'l' }, { ends: 'none' }, { clad: 'flat' }, { endDoors: 0 }, { hob: false, stools: 0 }, { endShelves: 3 }]) {
    const m = island(over), b = build(m);
    // без круглых торцов корпус шире на 300 мм — широкие створки дают только предупреждение
    const issues = check(m, b).filter((i) => over.ends !== 'none' || i.level === 'error');
    assert.deepEqual(issues.map((i) => i.text), [], JSON.stringify(over));
    for (const p of b.parts.filter((x) => x.prism)) {
      assert.ok(p.prism.pts.length >= 3 && area(p.prism.pts) > 0, `${p.key}: контур`);
      const [x0, z0, x1, z1] = bbox(p.prism.pts);
      assert.ok(Math.abs(p.box[0] - x0) < 0.01 && Math.abs(p.box[3] - (x1 - x0)) < 0.01 && Math.abs(p.box[5] - (z1 - z0)) < 0.01, `${p.key}: box = охват контура`);
    }
  }
  const both = build(island({ ends: 'both' }));
  assert.ok(both.parts.some((p) => p.key === 'el-door0') && both.parts.some((p) => p.key === 'er-door0'));
  assert.ok(both.parts.find((p) => p.key === 's0-partition' || p.key === 'side-l').box[0] >= 300, 'слева круглый торец — корпус сдвинут');
});

test('производство: контур для ЧПУ в списке и DXF, вид сверху — настоящий контур', () => {
  const m = island(), b = build(m);
  const rows = cutList(b.parts);
  const layer = rows.find((r) => r.name === 'Дно торца');
  assert.ok(layer.outline?.length > 10 && layer.note.includes('ЧПУ'));
  assert.ok(Math.max(...layer.outline.map((p) => p[0])) <= layer.L + 0.01 && Math.max(...layer.outline.map((p) => p[1])) <= layer.Wd + 0.01, 'контур внутри размеров детали');
  const dxf = toDXF(m, b);
  const lines = dxf.split('\n').filter((l) => l === 'LINE').length;
  assert.ok(lines > 200, 'дуги — отрезками');
  assert.ok(drawingSvg(m, b, 'top').includes('<path d="M'), 'вид сверху: контур');
});
