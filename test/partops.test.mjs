import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, freePart, toFree, migrate, exampleWardrobe } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import * as P from '../src/partops.js';
import { opCenter, sizeHV } from '../src/machine.js';

const cab = () => { const m = newProduct('wardrobe'); solve(m); return m; };
const near = (a, b, e = 0.6) => a.every((v, i) => Math.abs(v - b[i]) < e);
const box = (m, k) => build(m).parts.find((p) => p.key === k)?.box;

test('сдвиг и размер детали шкафа переживают изменение ширины', () => {
  const m = cab(); let b = build(m);
  const p = b.parts.find((q) => q.key === 'top');
  P.moveParts(m, b, ['top'], [0, -10, 0]);
  assert.ok(near(box(m, 'top'), [p.box[0], p.box[1] - 10, ...p.box.slice(2)]));
  m.W += 200; solve(m);
  const q = box(m, 'top');
  assert.equal(Math.round(q[3] - p.box[3]), 200); assert.equal(Math.round(q[1] - p.box[1]), -10);
});
test('толщина: сосед подгоняется, наружная пласть на месте', () => {
  const m = cab(); let b = build(m); const s = b.parts.find((q) => q.key === 'side-r'), t = b.parts.find((q) => q.key === 'top');
  P.setThickness(m, b, 'side-r', 25); b = build(m);
  const s2 = b.parts.find((q) => q.key === 'side-r'), t2 = b.parts.find((q) => q.key === 'top');
  assert.equal(s2.T, 25); assert.equal(s2.box[0] + 25, s.box[0] + s.box[3]); assert.equal(t.box[3] - t2.box[3], 7);
});
test('поворот на 90° переносит отверстия вместе с деталью, 4 поворота — как было', () => {
  for (const axis of [0, 1, 2]) {
    const m = newProduct('wardrobe'); m.type = 'free'; const fp = freePart({ ax: 'x', box: [100, 200, 50, 18, 600, 400] }); m.free = [fp];
    m.ops = { [fp.id]: [{ id: 'o1', t: 'hole', d: 8, x: 60, y: 40, ax: 0, ay: 0, depth: 12 }, { id: 'o2', t: 'rect', w: 100, h: 50, x: 10, y: 20, ax: 2, ay: 2, depth: 0 }, { id: 'o3', t: 'groove', dir: 'v', h: 4, x: 30, y: 0, ax: 0, ay: 0, a0: 20, a1: 0, depth: 8, side: '-' }] };
    // где отверстие в мм изделия
    const world = (o) => { const f = m.free[0], a = 'xyz'.indexOf(f.ax), hv = [a === 0 ? 2 : 0, a === 1 ? 2 : 1], [H, V] = sizeHV(a, f.box), c = opCenter(o, H, V), w = [0, 0, 0]; w[a] = f.box[a] + (o.side === '-' ? 0 : f.box[3 + a]); w[hv[0]] = f.box[hv[0]] + c[0]; w[hv[1]] = f.box[hv[1]] + c[1]; return w; };
    const o0 = structuredClone(m.ops[fp.id]), w0 = o0.slice(0, 2).map(world), piv = [100, 200, 50], box0 = [...fp.box];
    P.rotateParts(m, build(m), [fp.id], axis, 90, piv);
    const w1 = m.ops[fp.id].slice(0, 2).map(world), q = P.qax(axis, 90);
    w0.forEach((w, i) => assert.ok(near(w1[i], P.qrot(q, w.map((v, k) => v - piv[k])).map((v, k) => v + piv[k])), `ось ${axis}: ${w1[i]}`));
    for (let i = 0; i < 3; i++) P.rotateParts(m, build(m), [fp.id], axis, 90, piv);
    assert.ok(near(m.free[0].box, box0)); assert.ok(!m.shape?.[fp.id]);
    m.ops[fp.id].slice(0, 2).forEach((o, i) => assert.ok(near(world(o), w0[i])));
    const g = m.ops[fp.id][2]; assert.equal(g.a0, 20); assert.equal(g.a1 || 0, 0); assert.equal(g.side, '-');
  }
});
test('произвольный угол: наклон складывается, обратный поворот возвращает деталь', () => {
  const m = newProduct('wardrobe'); m.type = 'free'; const fp = freePart({ ax: 'y', box: [0, 100, 0, 600, 18, 300] }); m.free = [fp]; const b0 = [...fp.box];
  P.rotateParts(m, build(m), [fp.id], 0, 30); P.rotateParts(m, build(m), [fp.id], 1, 40);
  assert.ok(m.shape[fp.id].tilt.q); assert.ok(build(m).parts[0].tilt.q);
  P.rotateParts(m, build(m), [fp.id], 1, -40); assert.equal(Math.round(m.shape[fp.id].tilt.deg), 30);
  P.rotateParts(m, build(m), [fp.id], 0, -30); assert.ok(near(m.free[0].box, b0)); assert.ok(!m.shape[fp.id]);
});
test('отражение бока: обработка переходит на второй бок зеркально', () => {
  const m = cab(); let b = build(m); m.ops = { 'side-l': [{ id: 'a', t: 'hole', d: 5, x: 37, y: 300, ax: 0, ay: 0, depth: 12, side: '+' }] };
  b = build(m);
  const r = P.mirrorParts(m, b, ['side-l'], 0, m.W / 2);
  assert.deepEqual(r, ['side-r']); assert.equal(m.free?.length || 0, 0);
  const o = m.ops['side-r'][0]; assert.equal(o.side, '-');
  const d = drillMap(m, build(m)), f = (k) => d.get(k).find((h) => h.d === 5 && h.note === 'по заказу');
  assert.ok(f('side-l') && f('side-r')); assert.equal(f('side-l').x, f('side-r').x); assert.equal(f('side-l').y, f('side-r').y);
});
test('копия, массив и круг: новые детали с обработкой, крепёж пересчитан', () => {
  const m = cab(); let b = build(m); const key = b.parts.find((p) => /^s0-shelf/.test(p.key) || p.name === 'Полка')?.key || 'top';
  m.ops = { [key]: [{ id: 'a', t: 'hole', d: 60, x: 100, y: 100, ax: 0, ay: 0, depth: 0 }] };
  b = build(m); const ids = P.arrayGrid(m, b, [key], [1, 3, 1], [0, -40, 0]);
  assert.equal(ids.length, 2); assert.ok(ids.every((k) => m.ops[k].length === 1));
  const b2 = build(m); assert.ok(b2.joints.length > b.joints.length);
  const c = P.arrayCircle(m, b2, [key], 6, 1, [m.W / 2, 0, m.D / 2]); assert.equal(c.length, 5);
});
test('буфер обмена: вставка в другой проект', () => {
  const a = cab(), clip = P.toClip(a, build(a), ['top', 'bottom']), m = newProduct('wardrobe'); m.type = 'free'; m.free = [freePart({})];
  const ids = P.pasteClip(m, build(m), JSON.parse(JSON.stringify(clip)), [0, 0, 0]);
  assert.equal(ids.length, 2); assert.equal(build(m).parts.length, 3);
});
test('выравнивание и равные промежутки', () => {
  const m = newProduct('wardrobe'); m.type = 'free'; m.free = [0, 100, 250, 700].map((x, i) => freePart({ box: [x, i * 10, 0, 18, 500, 300] }));
  const ks = m.free.map((p) => p.id); P.alignParts(m, build(m), ks, 1, 0); assert.ok(m.free.every((p) => p.box[1] === 0));
  P.distributeParts(m, build(m), ks, 0); const xs = m.free.map((p) => p.box[0]); assert.ok(Math.abs(xs[1] - xs[0] - (xs[2] - xs[1])) < 0.1);
});
test('удаление и возврат детали; фурнитура уходит с дверью', () => {
  const m = newProduct('wardrobe'); solve(m); const b = build(m), d = b.parts.find((p) => p.name === 'Дверь');
  const cnt = (x) => Object.entries(x.hardware).filter(([k]) => /^Петля/.test(k)).reduce((s, [, n]) => s + n, 0);
  P.deleteParts(m, [d.key]); const b2 = build(m); assert.ok(!b2.parts.some((p) => p.key === d.key)); assert.equal(cnt(b) - cnt(b2), d.hinges);
  P.restoreParts(m); assert.equal(build(m).parts.length, b.parts.length);
});
test('панель в проём: касанием, держится за соседей при смене размера и толщины', () => {
  const m = cab(); let b = build(m); m.sections.forEach((s) => s.comps.forEach((q) => { q.fill = 'empty'; }));
  b = build(m); const sh = b.parts.find((p) => p.key === 'bottom').box, op = P.openingAt(m, b, [sh[0] + 60, sh[1] + 100, 300]);
  assert.ok(op); const id = P.addPanel(m, b, 'v', op, [sh[0] + 60, 0, 0]);
  const p = build(m).parts.find((q) => q.key === id); assert.equal(p.box[1], sh[1] + sh[4]);
  assert.ok(build(m).joints.some((j) => j.end.key === id && j.face.key === 'bottom'));
  m.H += 100; solve(m); m.rules.t = 22; solve(m); const q = build(m).parts.find((x) => x.key === id), bt = build(m).parts.find((x) => x.key === 'bottom');
  assert.equal(q.box[1], bt.box[1] + bt.box[4]);
});
test('кто кого перекрывает: крыша поверх боков и обратно', () => {
  const m = cab(); const b = build(m), j = b.joints.find((x) => x.id === 'top|side-l'); assert.ok(j);
  P.flipJoint(m, j); const b2 = build(m), top = b2.parts.find((p) => p.key === 'top'), l = b2.parts.find((p) => p.key === 'side-l');
  assert.equal(top.box[0], 0); assert.equal(l.box[4], b.parts.find((p) => p.key === 'side-l').box[4] - top.T);
  const j2 = b2.joints.find((x) => x.id === 'side-l|top'); assert.ok(j2?.flip); P.flipJoint(m, j2); assert.ok(!m.flip['top|side-l']);
});
test('числа: дробные, единицы, выражения', () => {
  for (const [s, v] of [['600,5', 600.5], ['60 см', 600], ['1.2м', 1200], ['600/2', 300], ['18*2+4', 40], ['abc', null], ['5/0', null]]) assert.equal(P.parseLen(s), v);
  assert.equal(P.parseLen('60', 'cm'), 600);
});
test('измерение: расстояние, угол, площадь; отступы до соседей', () => {
  const r = P.measure([[0, 0, 0], [100, 0, 0], [100, 200, 0]]); assert.equal(r.dist, 200); assert.equal(Math.round(r.angle), 90); assert.equal(r.area, 0.01);
  const m = newProduct('wardrobe'); m.type = 'free'; m.W = 1000; m.H = 500; m.D = 300; m.free = [freePart({ box: [0, 0, 0, 18, 500, 300] }), freePart({ box: [400, 0, 0, 18, 500, 300] })];
  const g = P.gapsOf(m, build(m), m.free[1].id); assert.equal(g[0].d, 382); P.setGap(m, build(m), m.free[1].id, 0, 300.5); assert.equal(m.free[1].box[0], 318.5);
});
test('прилипание к краю соседа и сетке', () => {
  const r = P.snapDelta([[0, 0, 0, 18, 100, 100]], [95, 0, 0], [[118, 0, 0, 18, 100, 100]], { axes: [0] }); assert.equal(r.d[0], 100); assert.equal(r.hints[0].kind, 'край');
});
const ex = () => { const m = migrate(exampleWardrobe()); solve(m); return m; };
test('толщина одной боковины: полки и короба ящиков рядом становятся уже, зазор под направляющие прежний', () => {
  const m = ex(), b = build(m);
  P.setThickness(m, b, 'side-l', 22);
  const b2 = build(m), g = (x, k) => x.parts.find((p) => p.key === k).box;
  const sd = b.parts.find((p) => p.name === 'Бок ящика' && p.key.startsWith('s0-') && p.key.endsWith('side-l')).key;
  assert.equal(g(b2, sd)[0] - 22, g(b, sd)[0] - 18);
  assert.equal(g(b2, 's0-shelf0')[0], 22);
});

test('щелчок по торцу — отверстие в торце; зеркало переносит его на другую сторону', () => {
  const m = ex(), b = build(m), p = b.parts.find((q) => q.key === 'side-r'), B = p.box;
  m.ops = { 'side-r': P.drillOps(p, { at: [B[0] + 9, 700, B[2] + B[5]], f: 5 }, { d: 8, depth: 30, n: 3, step: 32 }) };
  const b2 = build(m), e = drillMap(m, b2).get('side-r').filter((h) => h.own);
  assert.equal(e.length, 3); assert.ok(e.every((h) => /^E\d$/.test(h.face) && h.depth === 30));
  P.mirrorParts(m, b2, ['side-r'], 0, m.W / 2, true);
  const l = drillMap(m, build(m)).get('side-l').filter((h) => h.own);
  assert.deepEqual(l.map((h) => h.x), e.map((h) => h.x));
});
