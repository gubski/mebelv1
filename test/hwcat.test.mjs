import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, exampleWardrobe, migrate, HINGE_KINDS } from '../src/model.js';
import { build as make, thickAx } from '../src/rules.js';
import { solve } from '../src/layout.js';
import { drillMap, handleGeom } from '../src/drill.js';
import { check } from '../src/checks.js';
import { hardwarePlace } from '../src/hardware.js';
import { nestGroups } from '../src/nesting.js';
import { billOfMaterials } from '../src/costs.js';
import { fromPart, toPart, sizeHV } from '../src/machine.js';
import { catalogItems, filterHw, applyHw, setAllJoints, setJoint, setJointPoint, HW_TYPES } from '../src/hwcat.js';

const build = (m) => { solve(m); return make(m); };
const go = (f, k = 'wardrobe') => { const m = k === 'ex' ? exampleWardrobe() : newProduct(k); f?.(m); return { m, b: build(m) }; };
const sum = (hw, re) => Object.entries(hw).filter(([k]) => re.test(k)).reduce((a, [, v]) => a + v, 0);
const item = (id) => catalogItems().find((x) => x.id === id);
const holes = (m, b) => [...drillMap(m, b).values()].flat();

test('каталог: у каждой строки есть вид, название, картинка и действие; номера не повторяются', () => {
  const all = catalogItems();
  assert.ok(all.length > 80);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  for (const x of all) { assert.ok(HW_TYPES[x.type], x.id); assert.ok(x.name && x.spec && x.pic.startsWith('<svg'), x.id); assert.ok(Object.keys(x.do).length, x.id); }
});

test('каталог: поиск по названию, марке, размеру и цене', () => {
  const all = catalogItems(), P = { items: { 'hw|Конфирмат': 3, 'hw|Шкант 8×30': 9 } };
  assert.ok(filterHw(all, { text: 'петля blum' }).every((x) => x.brand === 'Blum' && x.type === 'hinge'));
  assert.equal(filterHw(all, { text: 'петля blum' }).length, 3);
  const r = filterHw(all, { type: 'slide', min: 450, max: 500 });
  assert.ok(r.length && r.every((x) => x.size >= 450 && x.size <= 500));
  assert.ok(filterHw(all, { price: 5 }, P).every((x) => x.spec === 'Конфирмат'));
  assert.equal(filterHw(all, { text: 'нет такого' }).length, 0);
  assert.ok(filterHw(all, { text: 'hinge' }, null, (s) => s.replace('Петля', 'Hinge')).length); // английский интерфейс
});

test('каталог: каждая строка-правило применяется, проверки не находят ошибок, 3D и список совпадают', () => {
  for (const it of catalogItems().filter((x) => !x.do.fit)) {
    const { m, b } = go((m) => applyHw(m, it), 'wardrobe');
    assert.deepEqual(check(m, b).filter((i) => i.level === 'error').map((i) => i.id), [], it.id);
    const n = {}; for (const h of hardwarePlace(m, b)) if (h.count !== false) n[h.name] = (n[h.name] || 0) + 1;
    for (const [k, v] of Object.entries(n)) if (/^(Конфирмат|Эксцентр|Шкант|Петля|Саморез 4×50|Уголок)/.test(k)) assert.equal(v, b.hardware[k], `${it.id}: ${k}`);
  }
});

test('замена крепежа: старые отверстия исчезают, новые — в обеих деталях каждого стыка', () => {
  const { m, b } = go((m) => setAllJoints(m, 'confirmat'), 'ex');
  assert.ok(holes(m, b).some((h) => h.d === 7));
  setAllJoints(m, 'cam');
  const c = build(m), H = holes(m, c);
  assert.equal(H.filter((h) => h.d === 7).length, 0);
  assert.equal(sum(c.hardware, /^Конфирмат/), 0);
  const D = drillMap(m, c);
  for (const j of c.joints) for (const [p, re] of [[j.end, /корпус эксцентрика|канал штока/], [j.face, /шток стяжки/]]) assert.ok((D.get(p.key) || []).some((h) => re.test(h.note)), `${j.id}: ${p.key}`);
});

test('замена одного стыка и одной точки не трогает остальные', () => {
  const { m, b } = go(null, 'ex'), id = b.joints[0].id, n = b.joints[0].pts.length;
  setJointPoint(m, id, 0, 'dowel');
  let c = build(m);
  assert.deepEqual(c.joints.find((j) => j.id === id).pts.map((p) => p.k), ['dowel', ...Array(n - 1).fill('confirmat')]);
  setJoint(m, id, 'screw'); c = build(m);
  assert.ok(c.joints.find((j) => j.id === id).pts.every((p) => p.k === 'screw'));
  assert.ok(c.joints.filter((j) => j.id !== id && j.kind !== 'none').every((j) => j.kind === 'confirmat'));
});

test('фасады вкладные: внутри корпуса, петли вкладные, без ошибок', () => {
  const { m, b } = go((m) => { m.rules.fronts = 'inset'; }, 'ex');
  assert.deepEqual(check(m, b).filter((i) => i.level === 'error'), []);
  for (const p of b.parts.filter((x) => ['Дверь', 'Фасад ящика'].includes(x.name))) {
    assert.ok(p.box[2] + p.box[5] <= m.D + 0.01, p.key);
    assert.ok(p.box[0] >= m.rules.t && p.box[0] + p.box[3] <= m.W - m.rules.t, p.key);
  }
  assert.ok(sum(b.hardware, /^Петля вкладная/) > 0); assert.equal(sum(b.hardware, /^Петля (накл|полу)/), 0);
});

test('петли: вид, число и высоты — у одной двери; отверстия идут за ними', () => {
  const { m, b } = go(null, 'ex'), d = b.parts.find((p) => p.name === 'Дверь');
  for (const k of Object.keys(HINGE_KINDS)) { m.doorCfg = { [d.key]: { hk: k } }; assert.ok(sum(build(m).hardware, new RegExp(`^Петля ${HINGE_KINDS[k].toLowerCase()}`)) >= d.hinges); }
  m.doorCfg = { [d.key]: { hn: 6 } }; let c = build(m);
  assert.equal(drillMap(m, c).get(d.key).filter((h) => h.d === 35).length, 6);
  m.doorCfg = { [d.key]: { hy: [150, 700] } }; c = build(m);
  assert.deepEqual(drillMap(m, c).get(d.key).filter((h) => h.d === 35).map((h) => Math.round(h.x)).sort((a, b) => a - b), [150, 700]);
});

test('ручка: место, межцентровое и своя модель у одной двери', () => {
  const { m, b } = go((m) => { m.style.handle = 'bar128'; }, 'ex'), d = b.parts.find((p) => p.name === 'Дверь');
  m.doorCfg = { [d.key]: { hp: { x: 1000, ax: 0, y: 60, ay: 0, cc: 160 } } };
  let c = build(m), g = handleGeom(m, c.parts.find((p) => p.key === d.key));
  assert.equal(Math.round(g.x), 1000); assert.equal(Math.round(g.y), 60);
  assert.equal(g.h.holes[1] - g.h.holes[0], 160);
  m.doorCfg[d.key].hp.x = 99999; c = build(m); g = handleGeom(m, c.parts.find((p) => p.key === d.key)); // за край не выходит
  assert.ok(g.x + 80 < d.L);
  const before = sum(c.hardware, /^Ручка/);
  m.doorCfg = { [d.key]: { hm: 'bar192' } }; c = build(m);
  assert.equal(sum(c.hardware, /^Ручка/), before);
  assert.ok(Object.keys(c.hardware).filter((k) => /^Ручка/.test(k)).length === 2);
});

test('направляющие: вид и длина; роликовые и скрытые ставят свои отверстия', () => {
  for (const s of ['ball', 'roller', 'under']) {
    const { m, b } = go((m) => { m.rules.slide = s; m.rules.slideLen = 400; }, 'ex');
    assert.equal(sum(b.hardware, /^Направляющие .*400 мм/), 6, s);
    assert.ok(holes(m, b).some((h) => /направляющ/.test(h.note)), s);
    assert.deepEqual(check(m, b).filter((i) => i.level === 'error'), [], s);
  }
});

test('основание: колёса и цоколь на клипсах', () => {
  const w = go((m) => { m.rules.base = 'wheels'; m.rules.legH = 75; }, 'ex');
  assert.ok(sum(w.b.hardware, /^Колесо мебельное/) >= 4); assert.ok(!w.b.parts.some((p) => /Цоколь/.test(p.name)));
  const c = go((m) => { m.rules.base = 'clip'; m.rules.legH = 100; }, 'ex');
  assert.ok(sum(c.b.hardware, /^Клипса цоколя/) >= 2); assert.ok(sum(c.b.hardware, /^Опора/) >= 4); assert.ok(c.b.parts.some((p) => /Цоколь/.test(p.name)));
});

test('ящики: заданные высоты фасадов сохраняются, остаток делится поровну', () => {
  const { m, b } = go((m) => { const c = m.sections[0].comps.find((x) => x.fill === 'drawers'); c.dh = [120, 0, 0]; }, 'ex');
  const ci = m.sections[0].comps.findIndex((x) => x.fill === 'drawers'), F = b.parts.filter((p) => p.name === 'Фасад ящика' && p.key.startsWith(`s0-c${ci}-`));
  assert.equal(Math.round(F[0].box[4]), 120); assert.ok(Math.abs(F[1].box[4] - F[2].box[4]) < 0.1 && F[1].box[4] > 120);
});

test('стеклянная полка: не в раскрое плиты, отдельной строкой в ведомости', () => {
  const { m, b } = go((m) => { m.sections[0].comps[0].shelf = 'glass'; m.sections[1].comps[0].shelf = 'adj'; }, 'ex');
  const g = b.parts.filter((p) => p.mat === 'glass');
  assert.equal(g.length, 1); assert.ok(g[0].edges.every((e) => !e));
  assert.ok(!nestGroups(b.parts, m.rules).some((x) => x.mat === 'glass'));
  assert.ok(billOfMaterials(b.parts, b.hardware, m.rules).some((x) => x.group === 'Стекло' && x.rows[0].qty > 0));
  assert.ok(sum(b.hardware, /^Полкодержатель/) >= 8);
});

test('ряд отверстий: одна операция — много отверстий, лишние за краем не сверлятся', () => {
  const { m } = go((m) => { m.ops = { 'side-l': [{ id: 'r', t: 'hole', d: 5, depth: 12, x: 37, ax: 0, y: 200, ay: 0, n: 10, s: 32, dir: 'v', side: '+' }] }; }, 'ex');
  const own = () => drillMap(m, build(m)).get('side-l').filter((h) => h.op).flatMap((h) => h.all || [0]);
  assert.equal(own().length, 10);
  m.ops['side-l'][0].y = m.H - 100; assert.ok(own().length < 10);
});

test('координаты чертежа и станка обратимы у всех положений детали', () => {
  const { b } = go(null, 'ex'), seen = new Set();
  for (const p of b.parts) {
    const ax = thickAx(p), [H, V] = sizeHV(ax, p.box), [U, W] = ax === 0 ? [V, H] : [H, V], to = toPart(p, U, W), back = fromPart(p, ax, p.box);
    seen.add(ax);
    for (const [h, v] of [[0, 0], [H, V], [H / 3, V / 5]]) { const r = back(to(ax === 0 ? [v, h] : [h, v])); assert.ok(Math.abs(r[0] - h) < 0.01 && Math.abs(r[1] - v) < 0.01, p.key); }
  }
  assert.equal(seen.size, 3);
});

test('старый проект открывается: новых полей нет — правила прежние', () => {
  const m = exampleWardrobe(), a = build(m), o = JSON.parse(JSON.stringify(m)); for (const k of ['fronts', 'slide', 'slideLen', 'hingeKind', 'tGlass']) delete o.rules[k]; delete o.ops; delete o.fit; delete o.joints;
  assert.deepEqual(build(migrate(o)).parts.map((p) => [p.key, p.box]), a.parts.map((p) => [p.key, p.box]));
});
