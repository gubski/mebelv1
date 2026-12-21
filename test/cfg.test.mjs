// Тесты этапа 1 из constructor-specification.md: точные размеры и поведение уровней, исключений, замков и совместимости.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, migrate, section, compartment } from '../src/model.js';
import { solve, setMode, openings, innerWidth } from '../src/layout.js';
import { build, cutList, sameParts } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { hardwarePlace } from '../src/hardware.js';
import { check } from '../src/checks.js';
import { verify } from '../src/verify.js';
import { chain, resolve, setOwn, stamp, values, sourceOf, resetPath, setLock, lockedValues, brokenLocks, scopes, partPatch, spreadPatch, summary, nodeName } from '../src/cfg.js';
import { applyOps } from '../src/aicmd.js';
import { setThickness } from '../src/partops.js';
import { fits, choices, nearest, mismatches, HINGES } from '../src/compat.js';
import { spliceSections, splitOpening, joinOpening } from '../src/divide.js';
import { calc } from '../src/formula.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const S = (w, comps) => ({ ...section(w, comps, 2), id: `s${Math.random()}` });
// 2000 × 2400 × 600, плита 18, бока накрывают крышу и дно, перегородка посередине, 4 накладные двери
const spec = () => {
  const c = () => [compartment(700, 'none', false, { front: 'door', shelf: 'adj' }), compartment(700, 'none', false, { front: 'door' })];
  const m = migrate({ ...newProduct('wardrobe', { W: 2000, H: 2400, D: 600 }), sections: [S(1, c()), S(1, c())] });
  Object.assign(m.rules, { t: 18, gap: 3, edgeVisible: 1, fronts: 'overlay', doors: 'hinged' });
  return m;
};
const mk = (m) => { const w = solve(m); return { m, w, b: build(m), g(k) { return this.b.parts.find((p) => p.key === k); } }; };
const issues = (x) => check(x.m, x.b, x.w);

test('точные размеры: шкаф 2000 × 2400 × 600', () => {
  const m = spec(); let x = mk(m);
  near(x.g('bottom').L, 1964); // 2000 − 2 × 18
  near(m.sections[0].w, 973); near(m.sections[1].w, 973);
  const doors = x.b.parts.filter((p) => p.name === 'Дверь');
  assert.equal(doors.length, 4); doors.forEach((d) => near(d.Wd, 497));
  near(doors[0].box[0], 1.5); near(doors[3].box[0] + 497, 1998.5);
  for (let i = 1; i < 4; i++) near(doors[i].box[0] - doors[i - 1].box[0] - 497, 3);
  near(x.g('s0-shelf0').L, 971); // съёмная полка: по 1 мм с каждой стороны
  // полка глубиной 500 с кромкой 1 мм спереди → пилим 499
  setOwn(m, 's0-shelf0', 'shelfSetback', 100); x = mk(m);
  near(x.g('s0-shelf0').Wd, 500); near(x.g('s0-shelf0').cutWd, 499);
  m.rules.t = 16; x = mk(m);
  near(m.sections[0].w, 976); near(m.sections[1].w, 976); near(x.g('side-l').box[3], 16); near(m.W, 2000);
});

test('ширина 2200: фиксированная секция 973 не меняется, остальное пересчитывается', () => {
  const m = spec(); let x = mk(m); const b0 = x.b;
  m.sections[0].fixed = true; m.W = 2200; x = mk(m);
  near(m.sections[0].w, 973); near(m.sections[1].w, 1173); assert.deepEqual([...x.w], []);
  const d = x.b.parts.filter((p) => p.name === 'Дверь');
  near(d.reduce((a, p) => a + p.Wd, 0) + 4 * 3, 2200);
  const s = summary(b0, x.b); assert.ok(s.changed.includes('bottom') && s.changed.includes('s1-door0-0') && !s.changed.includes('s0-shelf0') && !s.changed.includes('side-l'));
});

test('исключение: полка 25 мм остаётся, когда меняют плиту шкафа, и видно, что она исключение', () => {
  const m = spec(); let x = mk(m); const free = x.b;
  assert.equal(setThickness(m, free, 's1-shelf0', 25), true); x = mk(m);
  near(x.g('s1-shelf0').T, 25); near(m.sections[1].comps.reduce((a, c) => a + c.h, 0) + 25, m.sections[0].comps.reduce((a, c) => a + c.h, 0) + 18);
  for (const t of [16, 22]) { m.rules.t = t; x = mk(m); near(x.g('s1-shelf0').T, 25); near(x.g('s0-shelf0').T, t); }
  assert.deepEqual(resolve(m, 's1-shelf0', 't'), { v: 25, own: true, from: 's1-shelf0', src: 'user', path: 'own.s1-shelf0.t' });
  assert.equal(resolve(m, 's0-shelf0', 't').own, false);
  assert.ok(!issues(x).some((i) => i.level === 'error'), JSON.stringify(issues(x).map((i) => i.text)));
  resetPath(m, 'own.s1-shelf0.t'); x = mk(m); near(x.g('s1-shelf0').T, 22);
});

const drw = () => { const m = spec(); m.sections[1].comps[0] = compartment(700, 'drawers', false, { front: 'drawer', drawers: 3 }); return m; };
test('другие направляющие у одного ящика: короб и отверстия пересчитаны, старых нет, остальные ящики прежние', () => {
  const m = drw(); let x = mk(m); const kd = 's1-c0-d1', w0 = x.g(`${kd}-fr`).L, h0 = drillMap(m, x.b).get('s1-partition').length;
  setOwn(m, kd, 'hwSys', 'blum'); x = mk(m);
  near(x.g(`${kd}-fr`).L, w0 + 2 * (13 - 5)); near(x.g('s1-c0-d0-fr').L, w0);
  assert.equal(x.b.hardware[Object.keys(x.b.hardware).find((k) => /Blum MOVENTO/.test(k) && /^Направляющие/.test(k))], 1);
  assert.equal(x.b.hardware[Object.keys(x.b.hardware).find((k) => /^Направляющие \d+ мм \(пара\)$/.test(k))], 2);
  const hs = drillMap(m, x.b).get('s1-partition'); assert.equal(hs.length, h0);
  assert.equal(hs.filter((h) => /скрыт/.test(h.note)).length, 3);
  assert.equal(hardwarePlace(m, x.b).filter((h) => /скрытые/.test(h.name) && h.count !== false).length, 1);
  const f = x.g(`${kd}-front`); assert.ok(f);
});

test('отверстие, сделанное вручную, остаётся при смене крепежа', () => {
  const m = spec(); m.ops['side-l'] = [{ id: 'o1', t: 'hole', x: 300, y: 1000, d: 20, depth: 10, side: '+' }];
  const own = (x) => (drillMap(x.m, x.b).get('side-l') || []).filter((h) => h.own).map((h) => [h.x, h.y, h.d]);
  let x = mk(m); const a = own(x), n = x.b.joints.length; assert.equal(a.length, 1);
  m.rules.joint = 'cam'; x = mk(m);
  assert.deepEqual(own(x), a); assert.equal(x.b.joints.length, n);
  assert.ok(!Object.keys(x.b.hardware).some((k) => /онфирмат/.test(k)));
});

test('охват: одна дверь → все такие в изделии, число деталей известно до применения', () => {
  const m = spec(); const x = mk(m), p = x.g('s0-door0-0'), v0 = values(m);
  setOwn(m, p.key, 'hinge', 'wide'); const paths = stamp(m, v0);
  assert.deepEqual(paths, ['own.s0-door0-0.hinge']);
  const sc = scopes(m, x.b, p, sameParts(x.b.parts, p));
  assert.deepEqual(sc.map((q) => [q.id, q.keys.length]), [['one', 1], ['same', 4], ['sec', 2]]);
  assert.equal(spreadPatch(m, partPatch(paths, m, p.key), sc[1].keys), 4);
  const y = mk(m); assert.equal(y.b.parts.filter((q) => q.hm === 'wide').length, 4);
  assert.ok(Object.keys(y.b.hardware).some((k) => /165°/.test(k)));
});

test('петля не подходит к двери: причина и замена', () => {
  assert.equal(fits('hinge', 'std', { T: 18 }).ok, true);
  const f = fits('hinge', 'thick', { T: 16 }); assert.equal(f.ok, false); assert.match(f.why, /от 18 до 32 мм, сейчас 16 мм/);
  const m = spec(); m.rules.tFront = 10; let x = mk(m);
  const i = issues(x).find((q) => q.id.startsWith('fit-hinge')); assert.ok(i && i.level === 'error'); assert.equal(i.keys.length, 4);
  i.fixes[0].apply(m); x = mk(m); assert.ok(!issues(x).some((q) => q.id.startsWith('fit-hinge')));
  assert.ok(!drillMap(m, x.b).get('s0-door0-0').some((h) => h.d === 35), 'у петли без чашки нет отверстия 35 мм');
  assert.equal(choices('hinge', { T: 10 }).filter((c) => c.ok).length, 1); assert.equal(nearest('hinge', 'std', { T: 30 }).id, 'thick');
  assert.equal(mismatches(spec(), mk(spec()).b).length, 0);
});

test('запертая ширина: ИИ не меняет её, а объясняет; пересчёт её не трогает', () => {
  const m = spec(); mk(m); const id = m.sections[0].id;
  setLock(m, `w.${id}`, true); assert.equal(m.sections[0].fixed, true);
  const op = (o) => ({ op: '', si: -1, key: '', value: '', W: 0, H: 0, D: 0, w: 0, leaves: 0, comps: [], ...o });
  const r = applyOps(m, [op({ op: 'section', si: 0, w: 1200 }), op({ op: 'rule', key: 'gap', value: '4' })]);
  near(r.m.sections[0].w, 973); assert.match(r.skipped.join(), /заперто/); assert.equal(r.m.rules.gap, 4); assert.equal(r.done.length, 1);
  m.W = 2300; mk(m); near(m.sections[0].w, 973);
  const before = lockedValues(m); m.sections[0].w = 800; assert.deepEqual(brokenLocks(m, before), [`w.${id}`]);
});

test('сдвинули перегородку: ящик не помещается — предупреждение, ящик остаётся', () => {
  const m = drw(); mk(m); m.sections[1].w = 120; m.sections[1].fixed = true; m.sections[0].w = 1826;
  const x = mk(m); assert.equal(x.b.parts.filter((p) => /^s1-c0-d\d-front$/.test(p.key)).length, 3);
  assert.ok(issues(x).some((i) => i.keys.some((k) => k.startsWith('s1-'))));
});

test('откуда значение: стандарт, шаблон, ИИ, вы, рассчитано, предположение; сброс к верхнему уровню', () => {
  const m = migrate(newProduct('wardrobe')); mk(m);
  assert.equal(sourceOf(m, 'rules.gap').k, 'std'); assert.equal(sourceOf(m, `w.${m.sections[0].id}`).k, 'calc');
  const v = values(m); m.rules.gap = 4; m.decor.body = 'graphite'; stamp(m, v, 'ai');
  assert.equal(sourceOf(m, 'rules.gap').k, 'ai');
  const v2 = values(m); m.rules.t = 22; stamp(m, v2); assert.equal(sourceOf(m, 'rules.t').k, 'user');
  resetPath(m, 'rules.gap'); assert.equal(m.rules.gap, 3); assert.equal(sourceOf(m, 'rules.gap').k, 'std');
  const own = Object.keys(m.who); JSON.parse(JSON.stringify(m)); assert.deepEqual(own, Object.keys(m.who));
});

test('настройки секций переезжают вместе с секциями', () => {
  const m = spec(); setOwn(m, 's1', 'tShelf', 22); setLock(m, 'part.s1-door0-0', true); m.who = { 'own.s1.tShelf': 'user' };
  spliceSections(m, 0, 0, S(300, [compartment(1, 'none')]));
  assert.deepEqual(m.own, { s2: { tShelf: 22 } }); assert.deepEqual(m.lock, { 'part.s2-door0-0': 1 }); assert.deepEqual(m.who, { 'own.s2.tShelf': 'user' });
  spliceSections(m, 2, 1); assert.equal(Object.keys(m.own).length, 0);
});

test('способы задать размер: доля, процент, остаток, границы, ряд, как у другой, формула', () => {
  const m = spec(); const w = () => { const r = solve(m); return [m.sections.map((s) => s.w), r]; }, IN = 1964 - 36;
  m.sections.push(S(1, [compartment(700, 'none')])); const [a, b, c] = m.sections;
  setMode(a, 'share', { v: 1 }); setMode(b, 'share', { v: 2 }); setMode(c, 'share', { v: 1 });
  let [r] = w(); near(innerWidth(m), IN); near(r[0], IN / 4); near(r[1], IN / 2); near(r[0] + r[1] + r[2], IN);
  setMode(a, 'pct', { v: 25 }); setMode(b, 'fix'); b.w = 600; setMode(c, 'fill'); [r] = w(); near(r[0], IN * 0.25); near(r[1], 600); near(r[2], IN - 600 - IN * 0.25);
  setMode(a, 'fill', { max: 400 }); setMode(b, 'fill'); setMode(c, 'fill'); [r] = w(); near(r[0], 400); near(r[1], (IN - 400) / 2);
  setMode(a, 'fill', { max: '', ser: [300, 400, 450, 600] }); [r] = w(); near(r[0], 600); near(r[1], (IN - 600) / 2);
  setMode(a, 'link', { to: c.id, ser: [] }); setMode(b, 'fix'); b.w = 500; [r] = w(); near(r[0], r[2]); near(r[0], (IN - 500) / 2);
  setMode(a, 'f', { f: '(W - 2 * t) / 4' }); [r] = w(); near(r[0], 491); near(r[2], IN - 500 - 491);
  setMode(a, 'link', { to: c.id }); setMode(c, 'link', { to: a.id }); [r] = w(); near(r.reduce((q, v) => q + v, 0), IN, 0.05); // круг не зависает
  assert.deepEqual(calc('sideHeight - plinth - 2 * t', { sideHeight: 2400, plinth: 90, t: 18 }), { v: 2274 });
  assert.match(calc('W + кот', { W: 1 }).err, /кот|лишний/); assert.ok(calc('constructor', {}).err); assert.ok(calc('1/0').err);
});

test('всё зафиксировано и не сходится: ошибка с точным размером, а не тихая правка', () => {
  const m = spec(); mk(m); m.sections.forEach((s) => { s.fixed = true; }); m.W = 2100;
  const x = mk(m), i = issues(x).find((q) => q.id === 'all-fixed'); assert.equal(i.level, 'error'); assert.match(i.text, /Лишних 100 мм/); assert.match(i.fixes[0].label, /2000/);
  i.fixes[0].apply(m); mk(m); near(m.sections[0].w, 973); near(m.sections[1].w, 973); near(m.W, 2000);
});

test('вложенные отсеки: секция → отсек → секции → отсеки, без ограничения глубины', () => {
  const m = spec(); m.sections[1].comps[1].front = 'open'; mk(m);
  assert.deepEqual(chain('s1-c1-s0-c2-d0-side-l'), ['s1', 's1-c1', 's1-c1-s0', 's1-c1-s0-c2', 's1-c1-s0-c2-d0', 's1-c1-s0-c2-d0-side-l']);
  assert.ok(splitOpening(m, 's1-c1', 'v', '1:1').sizes); assert.ok(splitOpening(m, 's1-c1-s1-c0', 'h', '2').sizes); assert.ok(splitOpening(m, 's1-c1-s1-c1', 'v', '2').sizes);
  let x = mk(m); const P = x.g('s1-c1-s1-partition'), D = x.g('s1-c1-s1-c1-s1-partition');
  near(P.box[0] - (2000 - 18 - 973), (973 - 18) / 2, 0.02); assert.ok(D && D.L < P.L);
  near(m.sections[1].comps[1].sub[0].w * 2 + 18, 973, 0.05);
  // дверь во вложенной секции висит на своей перегородке, ящик — на своих направляющих
  const sub = m.sections[1].comps[1].sub; sub[0].comps[0].front = 'door'; Object.assign(sub[1].comps[0], { fill: 'drawers', front: 'drawer', drawers: 2 }); x = mk(m);
  const d = x.g('s1-c1-s0-door0-0'); assert.ok(d); near(d.Wd, 973 / 2 - 9 + 9 + 9 - 3, 0.6);
  assert.equal(x.b.parts.filter((p) => /^s1-c1-s1-c0-d\d-front$/.test(p.key)).length, 2);
  const holes = drillMap(m, x.b); assert.ok(holes.get('s1-c1-s1-partition').some((h) => /направляющ/.test(h.note)), 'направляющие сверлят вложенную перегородку');
  assert.equal(x.b.joints.filter((j) => j.end.key === P.key).length, 2); // перегородка закреплена сверху и снизу
  const vf = verify(m, x.b); assert.deepEqual([vf.hits, vf.holes], [[], []]);
  assert.ok(!issues(x).some((i) => i.level === 'error'), JSON.stringify(issues(x).filter((i) => i.level === 'error').map((i) => i.text)));
  assert.equal(nodeName('s1-c1-s0'), 'Секция 2 › Отсек 2 › Секция 1');
  // за общей дверью вложенные ящики становятся внутренними
  m.sections[1].comps[1].front = 'door'; x = mk(m); assert.ok(!x.g('s1-c1-s0-door0-0') && x.g('s1-c1-s1-c0-i0-front'));
  assert.equal(openings(m).filter((o) => o.depth).length, 5); // 1 + 2 + 2
  joinOpening(m, 's1-c1'); x = mk(m); assert.ok(!x.b.parts.some((p) => p.key.startsWith('s1-c1-s')));
});
