// Шкаф под скатом потолка и секции с отступом от стены.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, newProduct, normalizeFree, toFree } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { check } from '../src/checks.js';
import { hardwarePlace } from '../src/hardware.js';
import { clipTop, slopeLine } from '../src/slope.js';
import { drawingSvg } from '../src/workshop.js';
import { assemblySvg } from '../src/assembly.js';

const near = (a, b, d = 0.05) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const wardrobe = (side = 'r', back = 'nail') => { const m = newProduct('wardrobe'); Object.assign(m, { W: 1000, H: 2400, D: 600 }); m.rules.backMode = back; m.slope = { side, h: 1800 }; solve(m); return m; };

test('скат 2400 → 1800 на ширине 1000: 30,96°, 1166,19 мм', () => {
  for (const side of ['l', 'r']) {
    const m = wardrobe(side), b = build(m), P = (k) => b.parts.find((p) => p.key === k), S = slopeLine(m, 18), top = P('top');
    near(S.deg, 30.9638, 0.001); near(S.len, 1166.19, 0.01); near(Math.abs(top.tilt.deg), 30.9638, 0.001); assert.equal(Math.sign(top.tilt.deg), side === 'r' ? -1 : 1);
    near(top.L, 1166.19 + 18 * 0.6, 0.1);
    const v = 18 / Math.cos(S.a), hi = P(side === 'r' ? 'side-l' : 'side-r'), lo = P(side === 'r' ? 'side-r' : 'side-l');
    near(hi.L, 2400 - v, 0.02); near(lo.L, 1800 - v + 18 * 0.6, 0.02); // длина по длинной пласти
    assert.ok(hi.bevel?.some((x) => Math.abs(x.deg - 30.96) < 0.01));
    // двери: четырёхугольники, петли — в пределах своей стороны
    const ds = b.parts.filter((p) => p.name === 'Дверь'); assert.ok(ds.length >= 2);
    for (const d of ds) { assert.ok(d.outline?.length >= 4, d.key); const pts = d.face.pts, x = d.hinge === 'r' ? d.box[3] : 0, h = Math.max(...pts.filter((q) => Math.abs(q[0] - x) < 0.2).map((q) => q[1])); assert.ok(d.hy.every((y) => y > 30 && y < h - 30)); for (const [u, w] of pts) assert.ok(d.box[1] + w <= S.Y(d.box[0] + u) + 0.2); }
    // фурнитура в 3D и в списке — поровну
    const n = {}; for (const h of hardwarePlace(m, b)) if (h.count !== false) n[h.name] = (n[h.name] || 0) + 1;
    for (const k of ['Уголок мебельный 30×30', 'Петля накладная', 'Петля полунакладная']) assert.equal(n[k], b.hardware[k], k);
    assert.ok(cutList(b.parts).length > 5); assert.ok(!/NaN/.test(drawingSvg(m, b, 'front', true) + assemblySvg(m, b)));
  }
});

test('скат с любой задней стенкой: ошибок нет', () => {
  for (const s of ['l', 'r']) for (const back of ['nail', 'groove', 'rebate']) { const m = wardrobe(s, back); assert.deepEqual(check(m, build(m)).filter((i) => i.level === 'error').map((i) => i.text), [], `${s} ${back}`); }
});

test('высокие шкафы каталога под скатом: детали не заходят друг в друга', () => {
  let n = 0;
  for (const k of Object.keys(PRODUCTS)) {
    const m = newProduct(k); if (m.type !== 'cabinet' || m.island || m.H < 1900 || m.rules.top === 'countertop' || m.rules.doors === 'slide') continue;
    n++; m.slope = { side: 'r', h: Math.round(m.H * 0.8) }; solve(m); const b = build(m);
    assert.deepEqual(check(m, b).filter((i) => /^(hit|hole)-/.test(i.id)).map((i) => i.text), [], k);
  }
  assert.ok(n > 8, String(n));
});

test('скат: с купе и столешницей — честный отказ, низкая сторона выше — замечание', () => {
  const m = wardrobe(); m.rules.doors = 'slide'; solve(m); const b = build(m); assert.ok(!b.parts.find((p) => p.key === 'top').tilt); assert.ok(b.warnings.some((w) => /Скат потолка не построен/.test(w)));
  const q = wardrobe(); q.slope.h = 2500; assert.ok(check(q, build(q)).some((i) => i.id === 'slope-h'));
});

test('скат переживает превращение в свободную модель', () => {
  const m = wardrobe(), f = toFree(m, build(m)); normalizeFree(f); const b = build(f), t = b.parts.find((p) => p.name === 'Крыша'); near(t.tilt.deg, -30.9638, 0.01); assert.ok(b.parts.filter((p) => p.name === 'Дверь').every((p) => p.outline));
});

test('срез прямоугольника линией', () => {
  assert.equal(clipTop(100, 50, () => 60).length, 4); assert.equal(clipTop(100, 50, (x) => 120 - x).length, 5); assert.equal(clipTop(100, 50, (x) => 40 - x).length, 3);
});

test('отступ секции от стены: вырез в дне и крыше, ящики короче, ошибок нет', () => {
  const m = newProduct('wardrobe'); m.rules.backMode = 'nail'; const last = m.sections.length - 1; m.sections[last].step = 200; solve(m); const b = build(m), P = (k) => b.parts.find((p) => p.key === k);
  assert.equal(P('side-r').box[2], 200); assert.equal(P('side-r').box[5], m.D - 200); assert.equal(P('side-l').box[5], m.D); assert.equal(P(`s${last}-partition`).box[5], m.D);
  assert.equal(P('top').outline.length, 6); assert.equal(P('bottom').outline.length, 6); assert.equal(P(`s${last}-back`).box[2], 200 - m.rules.tBack);
  for (const p of b.parts) if (p.key.startsWith(`s${last}-`) && !/partition|back/.test(p.key)) assert.ok(p.box[2] >= 200 - 0.01, p.key);
  assert.deepEqual(check(m, b).filter((i) => i.level === 'error').map((i) => i.text), []);
  const tip = hardwarePlace(m, b).filter((h) => /опрокидыв/.test(h.name)); assert.equal(tip.length, b.hardware['Уголок крепления к стене (от опрокидывания)']); for (const h of tip) assert.ok(h.prims[0].box[0] + 40 <= P(`s${last}-partition`).box[0] && h.prims[0].box[2] < 10);
  const q = newProduct('wardrobe'); q.rules.backMode = 'groove'; q.sections[0].step = 100; solve(q); assert.ok(build(q).warnings.some((w) => /накладной/.test(w)));
  // все секции мельче — вырезов нет, просто мельче корпус
  const a = newProduct('wardrobe'); a.rules.backMode = 'nail'; a.sections.forEach((s) => { s.step = 100; }); solve(a); const ab = build(a); assert.ok(!ab.parts.find((p) => p.key === 'top').outline); assert.deepEqual(check(a, ab).filter((i) => i.level === 'error').map((i) => i.text), []);
});
test('скат: сколько петель нужно, считается по срезанной двери — без ложных замечаний', () => {
  for (const side of ['l', 'r']) { const m = newProduct('wardrobe'); Object.assign(m, { W: 1000, H: 2400, D: 600 }); m.slope = { side, h: 1800 }; solve(m); const b = build(m);
    assert.deepEqual(check(m, b).filter((i) => i.id.startsWith('hinge-few')).map((i) => i.id), []); assert.ok(b.parts.filter((p) => p.name === 'Дверь').every((p) => p.hinges === p.need)); }
});
