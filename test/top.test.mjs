// Верх изделия, доборы, ступень спереди, стыки и вырезы столешницы, посадка направляющих, антресоль на шкафу, линии разметки
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, topJoints } from '../src/rules.js';
import { check } from '../src/checks.js';
import { slopeWhy } from '../src/slope.js';
import { newRoom, addItem, buildRoom, checkRoom, stackOn, stackWhy } from '../src/room.js';
import { stackPairs, connectors } from '../src/kitchen.js';
import { addGuide, setGuide, delGuide, guideMarks, guideBoxes, snapAlong } from '../src/guides.js';
import { snapDelta } from '../src/partops.js';

const make = (k, f = () => {}) => { const m = newProduct(k); f(m); solve(m); const b = build(m); return { m, b, p: (key) => b.parts.find((x) => x.key === key), is: check(m, b) }; };
const ids = (r) => r.is.map((x) => x.id);

test('секция мельче спереди: фасад и полки отступают, замечаний нет', () => {
  const a = make('wardrobe3'), r = make('wardrobe3', (m) => { m.sections[1].stepF = 150; });
  assert.deepEqual(ids(r), []);
  const z = (q, si) => Math.max(...q.b.parts.filter((p) => p.name === 'Дверь' && p.key.startsWith(`s${si}-`)).map((p) => p.box[2]));
  assert.equal(z(a, 1) - z(r, 1), 150); assert.equal(z(a, 0), z(r, 0));
  assert.ok(r.p('bottom').outline, 'дно вырезано ступенью');
  assert.ok(slopeWhy(r.m), 'скат со ступенью не строится');
});
test('карниз и планка до потолка входят в общую высоту', () => {
  for (const top of ['cornice', 'fascia']) {
    const r = make('wardrobe', (m) => { m.rules.top = top; m.rules.fasciaH = 100; m.H = 2500; });
    assert.deepEqual(ids(r), []);
    assert.equal(Math.round(Math.max(...r.b.parts.map((p) => p.box[1] + p.box[4]))), Math.round(r.m.H));
    assert.ok(r.p(top)); if (top === 'fascia') assert.ok(Math.abs(r.p('fascia').box[4] - 100) <= 1);
  }
});
test('боковые планки стоят снаружи корпуса', () => {
  const r = make('wardrobe', (m) => { m.rules.fillL = 40; m.rules.fillR = 15; });
  assert.deepEqual(ids(r), []);
  assert.equal(r.p('fill-l').box[0], -40); assert.equal(r.p('fill-r').box[0] + r.p('fill-r').box[3], r.m.W + 15);
});
test('столешница длиннее плиты делится, вырез и стык проверяются', () => {
  const f = (m) => { m.W = 3600; m.rules.top = 'countertop'; }, r = make('chest', f), L = r.b.parts.filter((p) => /^countertop\d*$/.test(p.key));
  assert.equal(L.length, 2); assert.ok(L.every((p) => Math.max(p.L, p.Wd) <= r.m.rules.topMax));
  assert.ok(Math.abs(L.reduce((s, p) => s + p.box[3], 0) - 3600) < 1);
  assert.equal([...(r.b.hardware instanceof Map ? r.b.hardware : Object.entries(r.b.hardware))].find(([n]) => n === 'Стяжка для столешницы')?.[1], 3);
  const own = make('chest', (m) => { f(m); m.topJoin = [1200, 2400]; }); assert.deepEqual(topJoints(own.m).slice(1, -1), [1200, 2400]);
  const bad = make('chest', (m) => { f(m); m.topJoin = [1200]; m.topCut = [{ id: 'a', k: 'sink', x: 1100, z: 270, w: 560, h: 480 }]; });
  assert.ok(ids(bad).some((i) => /^top-(join|post)-/.test(i)), ids(bad).join());
});
test('вырез в секции со ступенью и над ящиком — замечания', () => {
  const r = make('chest', (m) => { m.W = 1800; m.rules.top = 'countertop'; m.rules.fillL = 40; m.sections[0].stepF = 100; m.topCut = [{ id: 'a', k: 'sink', x: 455, z: 235, w: 560, h: 370 }]; });
  assert.ok(ids(r).includes('top-cut-a') && ids(r).includes('top-drw-a'), ids(r).join());
  r.is.find((x) => x.id === 'top-cut-a').fixes[0].apply(r.m); solve(r.m); const q = r.m.topCut[0]; assert.ok(q.z + q.h / 2 <= 320, JSON.stringify(q));
  assert.ok(!check(r.m, build(r.m)).some((x) => x.id === 'top-cut-a'));
});
test('у скрытых подкладок кромки не просят', () => {
  const r = make('chest', (m) => { m.W = 1800; m.rules.top = 'fascia'; m.rules.fasciaH = 120; m.rules.fillL = 50; }); assert.deepEqual(ids(r), []);
});
test('направляющие длиннее глубины — замечание с исправлением', () => {
  const r = make('chest', (m) => { m.sections[0].stepF = 200; m.rules.slideLen = 500; }), x = r.is.find((q) => /^run-/.test(q.id));
  assert.ok(x, ids(r).join()); assert.ok(x.fixes.length);
  x.fixes[0].apply(r.m); solve(r.m); assert.ok(!check(r.m, build(r.m)).some((q) => q.id === x.id), 'после исправления замечания нет');
});
test('антресоль на шкафу: размеры, место и болты', () => {
  const R = newRoom('living'); R.openings = []; const { it } = addItem(R, { k: 'wardrobe', W: 1200, level: 'floor' }, 'b'); it.m.H = 2000; solve(it.m);
  assert.equal(stackWhy(R, it), null); const n = stackOn(R, it.id);
  assert.deepEqual([n.y, n.m.W, n.m.D, n.u], [2000, 1200, it.m.D, it.u]); assert.ok(n.y + n.m.H <= R.room.H);
  assert.ok(stackWhy(R, it), 'вторую поставить нельзя');
  const b = buildRoom(R); assert.equal(stackPairs(b.items).length, 1);
  assert.ok(!checkRoom(R, b).some((x) => /hit|overlap|cross/.test(x.id)));
});
test('линии разметки: прилипание, перенос, удаление', () => {
  const m = {}, g = addGuide(m, 'plane', 0, 700), l = addGuide(m, 'line', 1, 300, 200);
  assert.deepEqual(guideMarks(m).map((q) => [q.ax, q.at]), [[0, 700], [0, 300], [2, 200]]);
  const s = snapDelta([[100, 0, 0, 18, 500, 500]], [575, 0, 0], guideBoxes(m), { axes: [0] }); assert.equal(s.d[0], 582); assert.equal(s.hints[0].kind, 'разметка');
  assert.equal(snapAlong(m, [100, 0, 0, 18, 500, 500], 0, 598), 600); assert.equal(snapAlong(m, [100, 0, 0, 18, 500, 500], 1, 50), null);
  setGuide(m, g.id, 'at', 650.04); assert.equal(m.guides[0].at, 650); delGuide(m, l.id); assert.equal(m.guides.length, 1); delGuide(m); assert.equal(m.guides, undefined);
});
