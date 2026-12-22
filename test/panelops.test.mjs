// Панели: разрезать, соединить, склеить; четверть, зенковка, косые торцы, профиль вдоль края, сохранённая присадка
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, migrate, normalizeFree } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { splitPanel, joinPanels, gluePanels } from '../src/panelops.js';
import { toClip, pasteClip } from '../src/partops.js';
import { nestGroups } from '../src/nesting.js';
import { opsTpl, applyOpsTpl, checkTpl, tplParts } from '../src/templates.js';
import { opNote, opRings, mirrorOp } from '../src/machine.js';
import { newFit } from '../src/fittings.js';
import { drillMap } from '../src/drill.js';
import { billOfMaterials } from '../src/costs.js';
import { toDXF } from '../src/export.js';

const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const panel = (id, box, x = {}) => ({ id, name: 'Панель', mat: 'body', ax: 'z', box, edges: [1, 2, 0.4, 0.8], role: 'panel', ...x });
const free = (list, extra = {}) => { const m = migrate({ name: 'Т', type: 'free', kind: 'free', W: 800, H: 600, D: 18, sections: [], free: list, decor: { body: 'white', front: 'white' }, paint: {}, ...extra }); normalizeFree(m); return m; };
const P = (m) => build(m).parts;

test('разрезать: размеры, кромка, отверстия уходят в свою часть', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])], { ops: { a: [{ id: '1', t: 'hole', d: 5, depth: 12, x: 100, y: 100 }, { id: '2', t: 'hole', d: 8, x: 50, y: 100, ax: 2 }, { id: '3', t: 'groove', dir: 'h', h: 4, depth: 8, x: 0, y: 300, a0: 0, a1: 0 }] } });
  const r = splitPanel(m, build(m), 'a', { dir: 'h', at: [300] });
  assert.equal(r.ids.length, 2);
  const [a, b] = r.ids.map((k) => P(m).find((p) => p.key === k));
  assert.deepEqual([a.box[0], a.box[3], b.box[0], b.box[3]], [0, 300, 300, 500]);
  assert.equal(m.ops[a.key].filter((o) => o.t === 'hole').length, 1);
  assert.equal(m.ops[b.key].filter((o) => o.t === 'hole').length, 1);
  assert.equal(m.ops[a.key].filter((o) => o.t === 'groove').length, 1);
  assert.equal(m.ops[b.key].filter((o) => o.t === 'groove').length, 1);
  assert.equal(m.free.length, 2);
  // суммарная кромка: по 800 мм сверху и снизу, левый и правый торец; на резе — нет
  const mm = {}; for (const p of [a, b]) p.edges.forEach((e, i) => { if (e) mm[e] = (mm[e] || 0) + (i < 2 ? p.L : p.Wd); });
  assert.deepEqual(mm, { 1: 800, 2: 800, 0.4: 600, 0.8: 600 });
});
test('разрезать на равные части и отказ, если место реза негодное', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])]);
  assert.match(splitPanel(m, build(m), 'a', { dir: 'v', at: [600] }).why, /Место реза/);
  const r = splitPanel(m, build(m), 'a', { dir: 'v', n: 3 });
  assert.deepEqual(r.ids.map((k) => P(m).find((p) => p.key === k).box[4]), [200, 200, 200]);
});
test('разрезать деталь шкафа: правило заменяется двумя деталями', () => {
  const m = newProduct('wardrobe'); solve(m); const b = build(m), n = b.parts.length, k = b.parts.find((p) => p.key === 'side-l');
  const r = splitPanel(m, b, 'side-l', { dir: 'v', at: [1000] }), q = P(m);
  assert.equal(q.length, n + 1); assert.ok(!q.some((p) => p.key === 'side-l'));
  near(r.ids.reduce((s, id) => s + q.find((p) => p.key === id).box[4], 0), k.box[4]);
});
test('соединить: разрезанная деталь собирается обратно, буквой Г — свой контур', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])], { ops: { a: [{ id: '1', t: 'hole', d: 5, depth: 12, x: 700, y: 100 }] } });
  const s = splitPanel(m, build(m), 'a', { dir: 'h', at: [300] }), j = joinPanels(m, build(m), s.ids), p = P(m)[0];
  assert.equal(P(m).length, 1); assert.deepEqual(p.box, [0, 0, 0, 800, 600, 18]); assert.ok(!m.shape?.[j.ids[0]]);
  assert.deepEqual([m.ops[p.key][0].x, m.ops[p.key][0].y], [700, 100]);
  const g = free([panel('a', [0, 0, 0, 800, 200, 18]), panel('b', [0, 200, 0, 200, 400, 18])]);
  joinPanels(g, build(g), ['a', 'b']); const q = P(g)[0];
  assert.deepEqual(q.box.slice(3), [800, 600, 18]); assert.ok(q.outline?.length >= 6);
  const f = free([panel('a', [0, 0, 0, 100, 100, 18]), panel('b', [200, 0, 0, 100, 100, 18])]);
  assert.match(joinPanels(f, build(f), ['a', 'b']).why, /не касаются/); assert.equal(f.free.length, 2);
});
test('склеить: толщина складывается, в раскрое — слои с припуском', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 16]), panel('b', [0, 0, 16, 800, 600, 16])]);
  const r = gluePanels(m, build(m), ['a', 'b']), b = build(m), p = b.parts[0];
  assert.equal(r.ids.length, 1); assert.equal(p.T, 32); assert.deepEqual(p.ply, [16, 16]);
  const it = nestGroups(b.parts, m.rules).flatMap((g) => g.items.map((i) => [i.L, i.W, g.T]));
  // кромка 0,4 / 0,8 / 1 / 2 мм вычтена, припуск по 10 мм на сторону
  assert.equal(it.length, 2);
  for (const i of it) { near(i[0], 820, 4); near(i[1], 620, 4); assert.equal(i[2], 16); }
  assert.match(cutList(b.parts)[0].note, /16\+16/);
});
test('четверть: держится за край и отражается', () => {
  const o = { t: 'groove', rebate: 'h1', dir: 'v', h: 10, depth: 8, a0: 0, a1: 0 };
  assert.equal(mirrorOp(o, 'h').rebate, 'h0'); assert.equal(mirrorOp(o, 'v').rebate, 'h1');
  assert.match(opNote(o), /четверть/);
  const xs = opRings(o, 800, 600)[0].pts.map((q) => q[0]); near(Math.min(...xs), 790); assert.ok(Math.max(...xs) >= 800);
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])], { ops: { a: [{ id: '1', ...o }] } }), c = toClip(m, build(m), ['a']);
  assert.ok(c); assert.ok(P(m)[0].face.layers.length >= 2);
});
test('зенковка: в примечании, карте присадки и DXF', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])], { ops: { a: [{ id: '1', t: 'hole', d: 5, depth: 0, cs: 10, x: 100, y: 100 }] } }), b = build(m);
  assert.match(opNote(m.ops.a[0]), /зенковка Ø10/);
  const h = drillMap(m, b); const all = [...(h.values ? h.values() : Object.values(h))].flat(2).flatMap((x) => x.holes || x);
  assert.ok(all.some((x) => x?.cs === 10)); assert.match(toDXF(m, b, h), /CSINK/);
});
test('косой торец 45°: контур прежний, примечание и отдельная строка раскроя', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18]), panel('b', [0, 0, 100, 800, 600, 18])], { shape: { a: { bev: { v1: 45 } } } }), b = build(m), a = b.parts.find((p) => p.key === 'a');
  assert.deepEqual(a.face.bev, [0, 0, 0, 45]); assert.match(a.note, /45°/); assert.equal(cutList(b.parts).length, 2);
});
test('карниз вдоль края: в списке метрами, длина — вся сторона', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18])]); m.fit = [{ ...newFit('trim', 'a', { p: { at: 'v1' } }), id: 'f1' }];
  const b = build(m), hw = Object.entries(b.hardware).find(([k]) => /^Карниз/.test(k)) || []; assert.match(hw[0], /, мм$/); assert.equal(hw[1], 800);
  const row = billOfMaterials(b.parts, b.hardware, m.rules).flatMap((g) => g.rows).find((r) => /^Карниз/.test(r.name)); near(row.qty, 0.8);
});
test('присадка как шаблон: на другую деталь', () => {
  const m = free([panel('a', [0, 0, 0, 800, 600, 18]), panel('b', [0, 0, 100, 400, 300, 18])], { ops: { a: [{ id: '1', t: 'hole', d: 5, depth: 12, x: 50, y: 40, ax: 2 }] } }), b = build(m);
  const t = JSON.parse(JSON.stringify(opsTpl(m, 'a', b.parts.find((p) => p.key === 'a')))); assert.ok(checkTpl(t)); assert.ok(tplParts(t).parts.length);
  applyOpsTpl(m, ['b'], t); assert.equal(m.ops.b.length, 1); assert.notEqual(m.ops.b[0].id, '1'); assert.equal(opsTpl(m, 'zz', b.parts[0]), null);
});
