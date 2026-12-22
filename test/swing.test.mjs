import test from 'node:test';
import assert from 'node:assert/strict';
import { hingeNeed, doorKg } from '../src/hinges.js';
import { slideOver, slideBlocked } from '../src/swing.js';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { newRoom, addItem, buildRoom, checkRoom, stripOf } from '../src/room.js';

const cab = (o = {}) => { const m = newProduct('wardrobe'); Object.assign(m, o); return m; };
const run = (m) => { const w = solve(m); const b = build(m); return { b, issues: check(m, b, w) }; };

test('петли: берётся большее из высоты и веса (тест 6)', () => {
  const kg = doorKg(1500, 600, 18);
  assert.equal(Math.round(kg * 100) / 100, 12.15);
  assert.deepEqual(hingeNeed(1500, kg), { n: 4, byH: 3, byKg: 4 });
  assert.equal(hingeNeed(1500, 8).n, 3);
  assert.equal(hingeNeed(700, 5).n, 2);
});
test('дверь 1500 × 600 в изделии: 4 петли в детали и в списке; вручную 3 — замечание с исправлением', () => {
  const m = cab({ W: 639, H: 1500 + 3 + 100, D: 560 }); m.rules.plinth = 100; m.sections = [{ ...m.sections[0], leaves: 1 }];
  m.sections[0].comps = [{ ...m.sections[0].comps[0], front: 'door', drawers: 0, h: 1000 }];
  let { b, issues } = run(m); const d = b.parts.find((p) => p.name === 'Дверь');
  assert.ok(Math.abs(d.kg - (d.L * d.Wd * 18 * 750) / 1e9) < 0.01);
  assert.equal(d.hinges, d.need); assert.equal(d.need, 4); assert.equal(d.byH, 3);
  assert.equal(b.hardware['Петля накладная'], 4);
  m.doorCfg = { [d.key]: { hn: 3 } };
  ({ b, issues } = run(m)); const q = issues.find((x) => x.id === `hinge-few-${d.key}`);
  assert.ok(q && /по высоте|По высоте/.test(q.why)); q.fixes[0].apply(m);
  ({ issues } = run(m)); assert.ok(!issues.some((x) => x.id.startsWith('hinge-few')));
});
test('купе: сколько не хватает для выхода ящика', () => {
  assert.equal(slideOver(2000, 1015, [1, 1], 0, 985), 0);
  assert.equal(slideOver(2000, 1015, [1, 1], 0, 991), 6);
  assert.equal(slideOver(2000, 1015, [1, 1], 700, 1300), 315);
});
test('купе 2000: ящик посередине не выйдет — исправления рабочие (тест 2)', () => {
  const m = cab({ W: 2000, H: 2400, D: 650 }); m.rules.doors = 'slide'; m.rules.slideN = 2;
  const s = m.sections[0], c = { ...s.comps[0], front: 'door', drawers: 0, inner: 0, fill: 'none', h: 700 };
  const sec = (w, inner) => ({ ...JSON.parse(JSON.stringify(s)), leaves: 1, w, fixed: true, comps: [{ ...c, inner }, { ...c }] });
  m.sections = [sec(600, 0), sec(728, 2), sec(600, 0)];
  const { b, issues } = run(m), q = issues.find((x) => x.id.startsWith('slide-inner')); assert.ok(q);
  assert.match(q.text, /Секция 2/); assert.ok(q.keys.every((k) => k.includes('-i')));
  assert.ok(q.fixes.some((f) => /Перенести/.test(f.label)));
  for (const f of q.fixes) { const t = JSON.parse(JSON.stringify(m)); f.apply(t); solve(t); assert.equal(slideBlocked(t, build(t).parts).length, 0, f.label); }
});

const room = (uDoor, hinge) => {
  const R = newRoom('living', { W: 4000, D: 4000 }); R.openings = [];
  const m = cab({ W: 600, H: 2000, D: 560 }); m.sections = [{ ...m.sections[0], leaves: 1, comps: [{ ...m.sections[0].comps[0], front: 'door', drawers: 0, h: 1500 }] }];
  const n = cab({ W: 900, H: 2000, D: 560 });
  addItem(R, { m, level: 'floor', name: 'Шкаф у угла' }, 'b'); addItem(R, { m: n, level: 'floor', name: 'Сосед' }, 'l');
  const [a, c] = R.items; a.wall = 'b'; a.u = uDoor; c.wall = 'l'; c.u = 4000 - 560 - 18 - 400 - 900; // на 400 мм впереди
  a.m.doorCfg = { 's0-door0-0': { hinge } };
  return R;
};
test('дверь 600 в углу упирается в шкаф в 400 мм: оба названы, петли с другой стороны помогают (тест 10)', () => {
  const R = room(500, 'l'), is = checkRoom(R, buildRoom(R)), q = is.find((x) => x.id.startsWith(`swing-${R.items[0].id}`));
  assert.ok(q, is.map((x) => x.id).join()); assert.match(q.text, /Шкаф у угла.*Сосед/); assert.deepEqual(q.items, [R.items[0].id, R.items[1].id]);
  const f = q.fixes.find((x) => /Петли/.test(x.label)), p = q.fixes.find((x) => /Отодвинуть/.test(x.label)); assert.ok(f && p);
  const R1 = JSON.parse(JSON.stringify(R)); f.apply(R1);
  assert.ok(!checkRoom(R1, buildRoom(R1)).some((x) => x.id.startsWith(`swing-${R.items[0].id}`)));
  const R2 = JSON.parse(JSON.stringify(R)); p.apply(R2); const b2 = buildRoom(R2);
  assert.ok(!checkRoom(R2, b2).some((x) => x.id.startsWith(`swing-${R.items[0].id}`)));
  assert.ok(!/планку/.test(p.label)); assert.equal(stripOf(R2, R2.items[0]), null); // щель до стены 500 мм — планка ни к чему
  // слева вплотную стоит другой модуль: после сдвига щель закрывает планка, и она есть в деталях
  const R3 = JSON.parse(JSON.stringify(R)), side = cab({ W: 500, H: 2000, D: 560 }); side.sections = [JSON.parse(JSON.stringify(R3.items[0].m.sections[0]))]; side.sections[0].leaves = 1; side.sections[0].comps[0].front = 'open';
  addItem(R3, { m: side, level: 'floor', name: 'Боковой' }, 'b'); Object.assign(R3.items[2], { wall: 'b', u: 0 });
  const q3 = checkRoom(R3, buildRoom(R3)).find((x) => x.id.startsWith(`swing-${R.items[0].id}`)), f3 = q3.fixes.find((x) => /планку/.test(x.label)); assert.ok(f3, q3.fixes.map((x) => x.label).join());
  f3.apply(R3); const b3 = buildRoom(R3), st = stripOf(R3, R3.items[0]); assert.equal(st.w, R3.items[0].u - 500);
  assert.equal(b3.parts.filter((x) => x.name === 'Планка доборная' && x.key.startsWith('room:strip')).length, 1);
  assert.ok(!checkRoom(R3, b3).some((x) => x.id.startsWith(`swing-${R.items[0].id}`)));
});
test('если сосед стоит прямо перед дверью, петли не помогут — их и не предлагаем', () => {
  const R = room(0, 'l'), q = checkRoom(R, buildRoom(R)).find((x) => x.id.startsWith(`swing-${R.items[0].id}`));
  assert.ok(q); assert.ok(!q.fixes.some((x) => /Петли/.test(x.label)));
});
test('дверь у стены открывается, свободная комната — без замечаний', () => {
  const R = room(0, 'l'); R.items.pop();
  assert.ok(!checkRoom(R, buildRoom(R)).some((x) => x.id.startsWith('swing')));
});
