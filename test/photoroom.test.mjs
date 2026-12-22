// Комната по фото: камера и размеры по линиям на снимке, один настоящий размер — масштаб.
import test from 'node:test';
import assert from 'node:assert/strict';
import { camOf, hit, missing, onWall, project, snapLine, solveRoom, wire } from '../src/phroom.js';
import { fitSides, groupColors, photoToRoom, rowsToSection, softMeasures } from '../src/photo2room.js';
import { buildRoom, dimsOf } from '../src/room.js';
import { PHOTO_SCHEMA, cleanPhoto, photoRequest } from '../src/ai.js';

const W = 1500, H = 1000;
const near = (a, b, d, t) => assert.ok(Math.abs(a - b) <= d, `${t || ''} ${a} ≠ ${b} ± ${d}`);
// камера в комнате 3,6 × 2,7 м; линии обрезаны краями снимка
const CAM = camOf([Math.log(0.72), -0.12, 0.05, 0.01, 1.9, 1.45, 4.6, 2.7, 3.6], W, H);
function marksOf(cam) {
  const out = [];
  for (const s of wire(cam)) {
    let a = 0, b = 1; const [x, y] = s.a, dx = s.b[0] - x, dy = s.b[1] - y;
    for (const [p, q] of [[-dx, x], [dx, W - x], [-dy, y], [dy, H - y]]) { if (Math.abs(p) < 1e-9) { if (q < 0) b = -1; continue; } const r = q / p; if (p < 0) a = Math.max(a, r); else b = Math.min(b, r); }
    if (b - a > 0.02) out.push({ e: s.e, x1: x + dx * a, y1: y + dy * a, x2: x + dx * b, y2: y + dy * b });
  }
  return out;
}
const quadB = (cam, x, w, y, h, d) => [[x, y + h], [x + w, y + h], [x + w, y], [x, y]].flatMap(([a, b]) => project(cam, [a / 1000, b / 1000, d / 1000]));

test('камера: точка → снимок → та же точка', () => {
  const p = project(CAM, [1.2, 0.9, 0.58]), q = hit(CAM, p, 2, 0.58);
  near(q[0], 1.2, 1e-6); near(q[1], 0.9, 1e-6);
  const w = onWall(CAM, 'r', [[0.9, 2.1], [2.1, 2.1], [2.1, 0.8], [0.9, 0.8]].flatMap(([z, y]) => [project(CAM, [3.6, y, z])]), 0, 4000);
  near(w.u, 900, 0.01); near(w.w, 1200, 0.01); near(w.y, 800, 0.01); near(w.h, 1300, 0.01);
});

test('комната по линиям и высоте потолка: ширина ± 1 %', () => {
  const marks = marksOf(CAM); assert.ok(marks.length >= 6); assert.deepEqual(missing(marks), []);
  let k = 0; const jit = (v) => v + [1, -1, 0.5, -0.5, 1.2][k++ % 5]; // отметки неточны на точку-другую
  const s = solveRoom({ w: W, h: H, marks: marks.map((m) => ({ ...m, x1: jit(m.x1), y1: jit(m.y1), x2: jit(m.x2), y2: jit(m.y2) })), measures: [{ t: 'H', v: 2.7 }] });
  near(s.W, 3600, 36, 'W'); near(s.H, 2700, 5, 'H'); assert.ok(s.okW && s.scaled && !s.off && s.err < 3);
  // вместо потолка — отрезок известной длины на стене
  const a = project(CAM, [0.5, 1.2, 0]), b = project(CAM, [2, 1.2, 0]);
  const t = solveRoom({ w: W, h: H, marks, measures: [{ t: 'seg', v: 1.5, wall: 'b', d: 0, a, b }] }); near(t.W, 3600, 36); near(t.H, 2700, 30);
  // числа, которые спорят между собой, — предупреждение, а не тихая середина
  assert.ok(solveRoom({ w: W, h: H, marks, measures: [{ t: 'H', v: 2.7 }, { t: 'W', v: 5 }] }).off);
  assert.ok(!solveRoom({ w: W, h: H, marks, measures: [] }).scaled);
});

test('мебель и окно встают на свои места с размерами', () => {
  const lines = marksOf(CAM), it = (ref, x, w, y, h, d, rows = []) => ({ ref, name: '', wall: 'b', q: quadB(CAM, x, w, y, h, d), rows, color: '#445566' });
  const dr = [{ kind: 'drawer', h: 40, n: 1 }, { kind: 'drawer', h: 40, n: 1 }, { kind: 'drawer', h: 20, n: 1 }];
  const data = { roomType: 'kitchen', lines, openings: [{ kind: 'window', wall: 'r', q: [[0.9, 2.1], [2.1, 2.1], [2.1, 0.8], [0.9, 0.8]].flatMap(([z, y]) => project(CAM, [3.6, y, z])) }],
    items: [it('k:kitchenPencil', 0, 600, 0, 2200, 578), it('k:sinkBase', 604, 796, 0, 812, 578), it('k:kitchenDrawers', 1400, 505, 0, 812, 578, dr), it('k:ovenBase', 1905, 595, 0, 812, 578), it('k:wall', 600, 800, 1450, 720, 338)] };
  const s = solveRoom({ w: W, h: H, marks: lines, measures: [{ t: 'H', v: 2.7 }, ...softMeasures(data)] }), map = [], R = photoToRoom(data, s, { D: 4000, colors: true, map });
  near(R.room.W, 3600, 20); assert.equal(R.room.D, 4000);
  assert.deepEqual(R.items.filter((x) => x.wall === 'b' && !x.y).map((x) => [x.u, dimsOf(x).W]), [[0, 600], [600, 800], [1400, 500], [1900, 600]]);
  const up = map[4]; near(up.u, 600, 10); near(up.y, 1450, 25); near(up.m.H, 720, 30);
  assert.equal(map[2].m.sections[0].comps[0].drawers, 3); assert.equal(R.decor.front, '#445566');
  const o = R.openings[0]; near(o.u, 900, 25); near(o.w, 1200, 25); near(o.y, 800, 20); near(o.h, 1300, 25);
  assert.ok(buildRoom(R).parts.length > 40);
  // без масштаба: духовка и столешница дают примерный размер
  const e = solveRoom({ w: W, h: H, marks: lines, measures: softMeasures(data) }); near(e.H, 2700, 160); assert.ok(!e.scaled);
});

test('боковой стены нет на снимке — комната кончается за последним предметом', () => {
  const lines = marksOf(CAM).filter((m) => !['br', 'rc', 'rf'].includes(m.e)).map((m) => (m.e === 'bc' ? { ...m, x2: project(CAM, [2, 2.7, 0])[0], y2: project(CAM, [2, 2.7, 0])[1] } : m.e === 'bf' ? { ...m, x2: project(CAM, [2, 0, 0])[0], y2: project(CAM, [2, 0, 0])[1] } : m));
  const data = { roomType: 'kitchen', lines, items: [{ ref: 'k:kitchenBase', wall: 'b', q: quadB(CAM, 2400, 600, 0, 812, 578) }] };
  const s = fitSides(solveRoom({ w: W, h: H, marks: lines, measures: [{ t: 'H', v: 2.7 }] }), data); assert.ok(!s.okW); near(s.W, 3000, 45);
});

test('линия подтягивается к границе рядом', () => {
  const g = { w: 100, h: 100, d: new Float32Array(1e4) }; for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) g.d[y * 100 + x] = y > 50 ? 200 : 60;
  const m = snapLine(g, { e: 'bf', x1: 10, y1: 46, x2: 90, y2: 55 }, 8); near(m.y1, 50.5, 2); near(m.y2, 50.5, 2);
  const f = { e: 'bf', x1: 10, y1: 20, x2: 90, y2: 20 }; assert.deepEqual(snapLine(g, f, 6), f);
});

test('ответ ИИ: только точки, мусор отбрасывается', () => {
  const strict = (s) => { if (s.type === 'object') { assert.equal(s.additionalProperties, false); assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort()); Object.values(s.properties).forEach(strict); } if (s.type === 'array') strict(s.items); }; strict(PHOTO_SCHEMA);
  const q = { x1: 10, y1: 10, x2: 110, y2: 10, x3: 110, y3: 210, x4: 10, y4: 210 };
  const d = cleanPhoto({ roomType: '??', lines: [{ edge: 'bc', x1: 0, y1: 10, x2: 500, y2: 10 }, { edge: 'zz', x1: 0, y1: 1, x2: 2, y2: 2 }], openings: [{ kind: 'x', wall: 'b', ...q }],
    items: [{ ref: 'k:kitchenBase', wall: 'q', name: 'А', bottomSeen: false, rows: [{ kind: '?', h: -1, n: 9 }], ...q }, { ref: 'k:nope', ...q }, { ref: 'k:kitchenBase', wall: 'b', ...q, x3: 1e9 }] }, 2, 1000, 800);
  assert.equal(d.roomType, 'kitchen'); assert.equal(d.lines.length, 1); assert.equal(d.lines[0].x2, 1000); assert.equal(d.openings.length, 0); assert.equal(d.items.length, 1);
  assert.deepEqual(d.items[0].rows, [{ kind: 'door', h: 1, n: 3 }]); assert.equal(d.items[0].wall, 'b'); assert.equal(d.items[0].q[2], 220); assert.ok(d.items[0].top);
  assert.match(photoRequest({ w: 1200, h: 900, type: 'bath', H: 2600 }), /1200 × 900[\s\S]*Ванная[\s\S]*2600/);
});

test('цвета в тени и на свету — один материал; ряды фасада → отсеки', () => {
  const g = groupColors(['#8a725a', '#967e66', '#a28a72', '#406080']); assert.equal(new Set(g.of).size, 2); assert.equal(g.of[0], g.main); assert.equal(g.of[3], '#406080');
  const s = rowsToSection([{ kind: 'drawer', h: 30, n: 1 }, { kind: 'drawer', h: 30, n: 1 }, { kind: 'door', h: 60, n: 2 }], 800, 600);
  assert.equal(s.comps.length, 2); assert.equal(s.comps[0].drawers, 2); assert.equal(s.leaves, 2); near(s.comps[0].h, 400, 1);
});
