// Проверки готовности к производству: столкновения, отверстия, крепёж, кромка.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, exampleWardrobe, newProduct, migrate } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { verify, hitDepth, holeClashes } from '../src/verify.js';

const run = (m) => { migrate(m); const lw = solve(m), b = build(m); return { m, b, v: verify(m, b), iss: check(m, b, lw) }; };
const fix = (r, id) => { const i = r.iss.find((x) => x.id.startsWith(id)); assert.ok(i, `нет «${id}»: ${r.iss.map((x) => x.id)}`); assert.ok(i.fixes.length, id); i.fixes[0].apply(r.m); const n = run(r.m); assert.ok(!n.iss.some((x) => x.id === i.id), `«${i.id}» осталось`); return n; };

test('весь каталог с любым крепежом: отверстия нигде не встречаются, видимые края закрыты', () => {
  for (const kind of Object.keys(PRODUCTS)) for (const joint of ['confirmat', 'cam', 'mix']) {
    const m = newProduct(kind); m.rules.joint = joint;
    const { v } = run(m);
    assert.deepEqual([v.hits.length, v.holes.map((h) => `${h.p.key} ${h.a.note}|${h.b?.note}`), v.bare.length, v.bare2.map((e) => e.p.name)], [0, [], 0, []], `${kind} ${joint}`);
  }
});

test('столкновение: сдвинутая полка, наклонная деталь, «вернуть на место»', () => {
  const m = exampleWardrobe(); m.edit = { 's0-shelf1': { d: [30, 0, 0, 30, 0, 0] } };
  const r = run(m), h = r.iss.filter((x) => x.id.startsWith('hit-'));
  assert.ok(h.length && h[0].level === 'error' && /на 18 мм/.test(h[0].text));
  fix(r, 'hit-');
  const A = { box: [0, 0, 0, 1000, 18, 500] }, B = { box: [300, 10, 0, 400, 18, 500], tilt: { ax: 'z', deg: 45 } };
  assert.ok(hitDepth(A, B) > 10);
  assert.equal(hitDepth(A, { ...B, box: [300, 200, 0, 400, 18, 500] }), 0); // коробка повёрнута, но до полки не достаёт
});

test('отверстия: встречные, рядом в пласти, торец в пласть; одна ось с двух сторон — не ошибка', () => {
  const p = { T: 18, L: 600, Wd: 400 }, h = (x, y, d, depth, side, face = 'A') => ({ x, y, d, depth, side, face });
  const kinds = (...hs) => holeClashes(p, hs).map((c) => c.kind);
  assert.deepEqual(kinds(h(100, 100, 8, 12, 'сверху'), h(104, 100, 8, 12, 'снизу')), ['meet']);
  assert.deepEqual(kinds(h(100, 100, 8, 12, 'сверху'), h(100, 100, 8, 12, 'снизу')), []);
  assert.deepEqual(kinds(h(100, 100, 8, 5, 'сверху'), h(104, 100, 8, 5, 'снизу')), []);
  assert.deepEqual(kinds(h(0, 100, 5, 50, '', 'E1'), h(30, 102, 8, 12, 'сверху')), ['meet']);
  assert.deepEqual(kinds(h(0, 100, 5, 50, '', 'E1'), h(80, 102, 8, 12, 'сверху')), []);
  assert.deepEqual(kinds(h(100, 100, 8, 17, 'сверху')), ['thin']);
  assert.deepEqual(kinds(h(0, 100, 16, 30, '', 'E1')), ['out']);
});

test('своё отверстие поверх конфирмата: ошибка, и удаление помогает', () => {
  const m = exampleWardrobe(), r0 = run(m), j = r0.b.joints.find((x) => x.face.key === 'side-l' && x.end.key.startsWith('s0-shelf'));
  const y = j.mid, z = j.pts[0].at;
  m.ops = { 'side-l': [{ id: 'q1', t: 'hole', x: z + 4, y, ax: 0, ay: 0, d: 8, depth: 12, side: '+' }] };
  const r = run(m); assert.ok(r.iss.find((x) => x.id === 'hole-side-l')?.level === 'error', r.iss.map((x) => x.id).join());
  fix(r, 'hole-side-l'); assert.equal(m.ops['side-l'], undefined);
});

test('стык без крепежа и оторванная деталь', () => {
  const m = exampleWardrobe(), id = run(m).b.joints.find((x) => x.end.key === 's0-shelf1').id;
  m.joints = { [id]: { k: 'none' } };
  const r = fix(run(m), 'bare-joints'); assert.ok(r.b.joints.find((j) => j.id === id).pts.length);
  const m2 = exampleWardrobe(); m2.rules.joint = 'none';
  assert.ok(fix(run(m2), 'bare-joints').b.hardware['Конфирмат']);
  const m3 = exampleWardrobe(); m3.edit = { 's0-shelf1': { d: [5, 0, 0, -5, 0, 0] } };
  fix(run(m3), 'loose');
});

test('видимый край без кромки: полка со снятой кромкой, стекло и низ не считаются', () => {
  const m = newProduct('bookcase'); m.edit = { 's0-shelf1': { edges: [0, 0, 0, 0] } };
  const r = fix(run(m), 'bare-edge');
  assert.ok(r.b.parts.find((p) => p.key === 's0-shelf1').edges[0] > 0);
  m.edit = {}; m.mk = { 's0-shelf1': 'glass' };
  assert.ok(!run(m).iss.some((x) => x.id === 'bare-edge'));
});

test('обработка: отверстие осталось за краем после уменьшения', () => {
  const m = exampleWardrobe(); m.ops = { 's0-shelf1': [{ id: 'a', t: 'hole', x: 850, y: 100, ax: 0, ay: 0, d: 8, depth: 0, side: '+' }] };
  assert.ok(!run(m).iss.some((x) => x.id.startsWith('off-')));
  m.W = 1400; m.sections.forEach((s) => { s.fixed = false; });
  assert.ok(run(m).iss.some((x) => x.id === 'off-s0-shelf1'));
});

test('планка петли — на внутренней пласти стойки, и отверстия, и модель', async () => {
  const { PRODUCTS, newProduct } = await import('../src/model.js'), { solve } = await import('../src/layout.js'), { build } = await import('../src/rules.js');
  const { drillMap } = await import('../src/drill.js'), { hardwarePlace } = await import('../src/hardware.js');
  let n = 0;
  for (const k of Object.keys(PRODUCTS).filter((q) => PRODUCTS[q].type === 'cabinet')) {
    const m = newProduct(k); solve(m); const b = build(m), h = drillMap(m, b);
    for (const [key, want] of [['side-l', 'правая сторона'], ['side-r', 'левая сторона']]) {
      for (const x of (h.get(key) || []).filter((q) => q.note === 'планка петли')) { n++; assert.equal(x.side, want, `${k} ${key}`); }
    }
    const L = b.parts.find((p) => p.key === 'side-l'), R = b.parts.find((p) => p.key === 'side-r');
    if (L && R) for (const q of hardwarePlace(m, b).filter((x) => x.label === 'Плечо и планка петли')) for (const r of q.prims.filter((x) => x.box)) assert.ok(r.box[0] >= L.box[0] + L.box[3] - 0.5 && r.box[0] + r.box[3] <= R.box[0] + 0.5, `${k}: ${r.box}`);
  }
  assert.ok(n > 100);
});
