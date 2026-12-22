// Свой контур детали и редактор стыка (Этап 2, проверки 4 и 5): точные числа, 3D, раскрой, DXF, кромка, проверки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, migrate, freePart } from '../src/model.js';
import { build, cutList } from '../src/rules.js';
import { solve } from '../src/layout.js';
import { check } from '../src/checks.js';
import { toDXF } from '../src/export.js';
import { drillMap } from '../src/drill.js';
import { verify } from '../src/verify.js';
import { billOfMaterials } from '../src/costs.js';
import { panelSvg } from '../src/partdraw.js';
import { area, arcH, arcR, bbox, edgeMm, nodeAt, tracePath } from '../src/shape.js';
import { preset, OUT_PRESETS } from '../src/outlineui.js';
import { JOINTS, jointPts } from '../src/joints.js';
import { places, scopeJoints, setJoints, setPlaces, spreadJoint } from '../src/jointset.js';
import { mirrorParts, rotateParts } from '../src/partops.js';

const near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, `${t || ''} ${a} ≠ ${b}`);
// деталь 800 × 600 «С нуля»: вырез 100 × 50 слева внизу, напротив — скругление R150
function panel(shape, ax = 'z') {
  const m = newProduct('free'); m.free = [freePart({ id: 'p', name: 'Панель', mat: 'body', ax, box: ax === 'z' ? [0, 0, 0, 800, 600, 16] : [0, 0, 0, 16, 600, 800], edges: [1, 1, 1, 1] })];
  m.shape = { p: shape }; solve(m); return { m, b: build(m) };
}
const T4 = [{ x: 0, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 0 }, { x: 0, y: 0, ax: 2 }, { x: 0, y: 0, ax: 2, ay: 2, r: 150 }, { x: 0, y: 0, ay: 2 }];

test('проверка 4: площадь, длина и кромка точные — углами и своим контуром', () => {
  for (const sh of [{ c: [{ t: 'notch', a: 100, b: 50 }, null, { t: 'round', a: 150 }, null] }, { p: T4 }]) {
    const { b } = panel(sh), p = b.parts[0];
    near(p.flat.area, 480000 - 5000 - 22500 * (1 - Math.PI / 4), 0.01, 'площадь'); near(p.flat.len, 2500 + 75 * Math.PI, 0.01, 'контур');
    near(p.flat.area, 470171.46, 0.01); near(p.flat.len, 2735.62, 0.01);
    near(edgeMm(p)[1], 2735.62, 0.01, 'кромка');
    const e = billOfMaterials(b.parts, b.hardware, {}).find((g) => g.group.startsWith('Кромк')).rows[0]; near(e.raw, 2.7, 0.05, 'в смете');
  }
});
test('проверка 4: тот же контур в 3D, раскрое, DXF (дуга настоящая) и на чертеже; переживает сохранение', () => {
  const { m, b } = panel({ p: T4 }), p = b.parts[0], bb = bbox(p.face.pts);
  assert.deepEqual(bb.map(Math.round), [0, 0, 800, 600]);
  near(area(p.face.pts), 470171.46, 12, 'ломаная для 3D'); near(Math.abs(area(cutList(b.parts)[0].outline)), 470171.46, 12, 'раскрой');
  const dxf = toDXF(m, b, drillMap(m, b)); assert.equal(dxf.split('\nARC\n').length - 1, 1); assert.match(dxf, /\n40\n150\.00\n50\n0\.0000\n51\n90\.0000/);
  assert.match(panelSvg(p, []), />R150</);
  const again = migrate(JSON.parse(JSON.stringify(m))); solve(again); near(build(again).parts[0].flat.area, p.flat.area, 1e-6);
  // деталь стала шире — вырез и скругление остаются у своих углов
  again.free[0].box[3] = 1000; solve(again); near(build(again).parts[0].flat.area, 470171.46 + 200 * 600, 0.01);
});
test('контур у детали, стоящей боком: та же площадь, вырез внизу сзади', () => {
  const p = panel({ p: T4 }, 'x').b.parts[0];
  near(p.flat.area, 470171.46, 0.01);
  assert.ok(!p.face.pts.some(([u, v]) => u < 49 && v < 99), 'угол (y 0, z 0) вырезан');
});
test('отверстие за контуром попадает в проверку, исправление его убирает', () => {
  const { m } = panel({ p: T4 });
  m.ops = { p: [{ id: 'a', t: 'hole', x: 30, y: 25, d: 8, depth: 0 }, { id: 'b', t: 'hole', x: 790, y: 590, d: 5, depth: 10 }, { id: 'c', t: 'hole', x: 400, y: 300, d: 8, depth: 10 }] };
  let b = build(m); const is = check(m, b);
  assert.ok(is.some((i) => i.id === 'off-p'), 'оба — мимо детали'); assert.equal(b.parts[0].opsOff, 2);
  m.ops.p = [{ id: 'd', t: 'hole', x: 101, y: 25, d: 10, depth: 10 }]; b = build(m);
  const h = check(m, b).find((i) => i.id === 'offhole-p'); assert.equal(h.level, 'error');
  h.fixes[0].apply(m); b = build(m); assert.ok(!check(m, b).some((i) => i.id === 'offhole-p'));
});
test('дуги, кривые, заготовки формы; пересечение контура — ошибка', () => {
  near(arcR(200, arcH(200, 130)), 130, 1e-9); near(arcH(200, 50), 100, 1e-9);
  const c = tracePath(preset('oval', 400, 400, [])); near(c.area, Math.PI * 200 ** 2, 1e-6); near(c.len, 2 * Math.PI * 200, 1e-6);
  near(tracePath(preset('oval', 600, 400, [])).area, Math.PI * 300 * 200, 60);
  const R = [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 600 }, { x: 0, y: 600 }];
  for (const [k] of OUT_PRESETS) for (const corner of [0, 1, 2, 3]) {
    const t = tracePath(preset(k, 800, 600, R, { corner, a: 100, b: 50, r: 150 })), q = bbox(t.pts);
    assert.ok(!t.cross && t.area > 0 && t.area < 480001 && q[0] > -0.01 && q[1] > -0.01 && q[2] < 800.01 && q[3] < 600.01, `${k} ${corner}`);
    if (k === 'notch') near(t.area, 475000, 1e-6, `вырез ${corner}`); if (k === 'cut') near(t.area, 477500, 1e-6, `срез ${corner}`);
  }
  const { m, b } = panel({ p: [{ x: 0, y: 0 }, { x: 800, y: 600 }, { x: 800, y: 0 }, { x: 0, y: 600 }] });
  const i = check(m, b).find((x) => x.id === 'cross-p'); assert.ok(i); i.fixes[0].apply(m); assert.ok(!build(m).parts[0].face);
});
test('контур отражается и поворачивается вместе с деталью', () => {
  const N = [{ x: 0, y: 0 }, { x: 800, y: 0, k: [0, 100, 50, -80] }, { x: 700, y: 600, r: 40 }, { x: 0, y: 600, h: -30 }];
  const { m, b } = panel({ p: N }), a0 = b.parts[0].flat;
  const [id] = mirrorParts(m, b, ['p'], 0, 1000, true); solve(m); let q = build(m).parts.find((p) => p.key === id);
  near(q.flat.area, a0.area, 0.5); near(q.flat.len, a0.len, 0.1); assert.ok(q.face.pts.every(([u]) => u > -0.01));
  const [r] = rotateParts(m, build(m), ['p'], 2, 90); solve(m); q = build(m).parts.find((p) => p.key === r); near(q.flat.area, a0.area, 0.5); assert.equal(Math.round(q.box[3]), 600);
  const s = rotateParts(m, build(m), [r], 1, 90); solve(m); near(build(m).parts.find((p) => p.key === s[0]).flat.area, a0.area, 0.5);
});

// ---------- стыки ----------
test('проверка 5: стык 600 мм — 2, 3 и 5 креплений на точных местах', () => {
  for (const [pitch, at] of [[500, [50, 550]], [250, [50, 300, 550]], [160, [50, 175, 300, 425, 550]]]) assert.deepEqual(jointPts(600, { edge: 50, pitch }), at);
});
const cab = () => { const m = newProduct('wardrobe'); m.D = 616; m.rules.backMode = 'nail'; solve(m); return { m, b: build(m) }; };
test('редактор стыка: один, такие же, все; отверстия, фурнитура следуют; число названо заранее', () => {
  const { m, b } = cab(), J = b.joints.find((j) => j.end.key === 'bottom' && /side/.test(j.face.key) || /shelf/.test(j.end.key) && j.face.key === 'side-l');
  const n0 = b.hardware['Конфирмат'], like = scopeJoints(b, J, 'like').length, all = scopeJoints(b, J, 'all').length; assert.ok(like > 1 && all > like);
  assert.equal(setJoints(m, b, J.id, { pitch: 160 }, 'one'), 1);
  let c = build(m), Q = c.joints.find((j) => j.id === J.id); assert.equal(Q.pts.length, Math.ceil((J.hi - J.lo - 100) / 160 - 1e-6) + 1);
  assert.equal(c.hardware['Конфирмат'], n0 + Q.pts.length - J.pts.length, 'список фурнитуры');
  const cnt = (map, k) => map.get(k).filter((h) => h.by?.startsWith(`${J.id}#`)).length; const map = drillMap(m, c); assert.equal(cnt(map, J.end.key), Q.pts.length); assert.equal(cnt(map, J.face.key), Q.pts.length);
  assert.equal(setJoints(m, b, J.id, { pitch: 160 }, 'like'), like); c = build(m); for (const j of scopeJoints(c, c.joints.find((x) => x.id === J.id), 'like')) assert.equal(j.rule.pitch, 160);
  assert.equal(setJoints(m, c, J.id, { pitch: 300 }, 'all'), all); assert.equal(m.rules.jointPitch, 300); assert.ok(!m.joints[J.id]); c = build(m); assert.ok(c.joints.filter((j) => !j.soft).every((j) => j.rule.pitch === 300));
});
test('точное место крепежа, сторона, перенос настроек; из конца — от конца', () => {
  const { m, b } = cab(), J = b.joints.find((j) => /shelf/.test(j.end.key) && j.face.key === 'side-l'), len = J.hi - J.lo;
  setPlaces(m, J, [60, 200, len - 40]); let c = build(m), Q = c.joints.find((j) => j.id === J.id); assert.deepEqual(places(Q), [60, 200, len - 40].map((v) => Math.round(v * 10) / 10));
  m.D += 50; solve(m); c = build(m); Q = c.joints.find((j) => j.id === J.id); near(places(Q)[2], Q.hi - Q.lo - 40, 0.11, 'последний держится за край'); assert.equal(places(Q)[0], 60);
  setJoints(m, c, J.id, { k: 'cam' }, 'one'); const hole = () => drillMap(m, build(m)).get(J.end.key).find((h) => h.d === 15).side, s0 = hole(); setJoints(m, c, J.id, { side: 1 }, 'one'); assert.notEqual(hole(), s0);
  const n = spreadJoint(m, build(m), J.id, 'like'); assert.equal(n, scopeJoints(c, Q, 'like').length);
});
test('все виды крепежа: отверстия в обеих деталях, позиция в списке, рейка — в метрах', () => {
  for (const [k, d] of Object.entries(JOINTS)) {
    const { m } = cab(); m.rules.joint = k; const b = build(m), js = b.joints.filter((j) => j.kind === k);
    if (!d.hw.length) { assert.equal(verify(m, b).bare.length > 0, k === 'none'); continue; }
    assert.ok(js.length > 4, k); for (const [n] of d.hw) assert.ok(b.hardware[n] > 0, n);
    const map = drillMap(m, b), J = js[0]; for (const p of [J.end, J.face]) if (k !== 'pocket' || p === J.end) assert.ok(map.get(p.key).some((h) => h.by?.startsWith(`${J.id}#`)), `${k} ${p.key}`);
  }
});
test('крепёж не попадает в вырез полки, стык укорачивается у срезанного угла', () => {
  const { m, b } = cab(), J = b.joints.find((j) => /shelf/.test(j.end.key) && j.face.key === 'side-l'), S = J.end.key;
  m.shape = { [S]: { c: [{ t: 'notch', a: 80, b: 120 }, null, null, null] } }; let c = build(m), Q = c.joints.find((j) => j.id === J.id);
  near(Q.lo - J.lo, 120, 0.6); assert.equal(verify(m, c).holes.filter((h) => h.kind === 'off').length, 0);
  setPlaces(m, J, [60, 300]); c = build(m); // набрано в старых размерах — от нового начала
  assert.equal(verify(m, c).holes.filter((h) => h.kind === 'off').length, 0);
});
