import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, slideCount } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { check } from '../src/checks.js';

const built = (m) => { solve(m); return build(m); };
const doorsOf = (b) => b.parts.filter((p) => p.name === 'Дверь');

test('сторона петель: чашки переезжают на другой край двери', () => {
  const m = exampleWardrobe();
  const key = doorsOf(built(m))[0].key;
  m.doorCfg = { [key]: { hinge: 'r' } };
  const b = built(m), d = b.parts.find((p) => p.key === key);
  assert.equal(d.hinge, 'r');
  const cups = drillMap(m, b).get(key).filter((h) => h.note === 'чашка петли');
  assert.ok(cups.length >= 2 && cups.every((h) => Math.abs(h.y - (d.Wd - 22.5)) < 0.01));
  // петли у левой створки справа — посреди секции, это ошибка с исправлением
  // у левой створки из двух петли справа — посреди секции: проверка это ловит
  assert.ok(check(m, b).some((x) => x.id === `hinge-mid-${key}`));
  // у одной большой створки любая сторона допустима
  m.sections[0].leaves = 1;
  const k1 = doorsOf(built(m))[0].key;
  m.doorCfg = { [k1]: { hinge: 'r' } };
  assert.ok(!check(m, built(m)).some((x) => x.id.startsWith('hinge-mid')));
});

test('петли второй створки слева — посреди секции: ошибка, исправление возвращает', () => {
  const m = exampleWardrobe();
  const key = doorsOf(built(m)).find((p) => p.key.endsWith('-1')).key;
  m.doorCfg = { [key]: { hinge: 'l' } };
  const iss = check(m, built(m)).find((x) => x.id === `hinge-mid-${key}`);
  assert.equal(iss.level, 'error');
  iss.fixes[0].apply(m);
  assert.ok(!check(m, built(m)).some((x) => x.id.startsWith('hinge-mid')));
});

test('подъёмная и откидная двери: механизм в фурнитуре, ручка горизонтально, высокая подъёмная — ошибка', () => {
  const m = exampleWardrobe();
  const ds = doorsOf(built(m));
  m.doorCfg = { [ds[0].key]: { mech: 'lift' }, [ds[1].key]: { mech: 'flap', handle: 'v' } };
  const b = built(m);
  assert.equal(b.hardware['Подъёмный механизм (пара)'], 1);
  assert.equal(b.hardware['Механизм откидной двери (пара)'], 1);
  const lift = b.parts.find((p) => p.key === ds[0].key);
  const holes = drillMap(m, b).get(lift.key);
  assert.ok(holes.filter((h) => h.note === 'чашка петли').every((h) => Math.abs(h.x - (lift.L - 22.5)) < 0.01), 'чашки по верхнему краю');
  // ручка горизонтальная: дырки на одной высоте (x одинаковый), разные y
  const hh = holes.filter((h) => /ручка/i.test(h.note));
  if (hh.length > 1) assert.ok(hh.every((h) => h.x === hh[0].x) && hh[0].y !== hh[1].y);
  assert.ok(check(m, b).some((x) => x.id === `lift-tall-${lift.key}` && x.level === 'error'));
});

test('двери друг над другом: split делит общую дверь на отдельные', () => {
  const m = exampleWardrobe();
  const n0 = doorsOf(built(m)).length;
  const cs = m.sections[0].comps;
  cs.forEach((c, i) => { if (i > 1 && c.front === 'door') c.split = true; });
  const b = built(m);
  assert.ok(doorsOf(b).length > n0);
  for (const d of doorsOf(b).filter((p) => p.sec === 0)) assert.equal(d.comps[0], d.comps[1]);
});

test('купе: двери на всю ширину с нахлёстом, ящики — ошибка, исправление делает их внутренними', () => {
  const m = exampleWardrobe();
  m.rules.doors = 'slide';
  let b = built(m);
  assert.equal(doorsOf(b).length, 0);
  const sl = b.parts.filter((p) => p.name === 'Дверь-купе');
  assert.equal(sl.length, slideCount(m));
  assert.ok(sl[0].box[0] + sl[0].box[3] > sl[1].box[0], 'нахлёст');
  assert.ok(b.hardware['Направляющая купе верхняя, мм'] > 0);
  const iss = check(m, b).find((x) => x.id === 'slide-drawers');
  assert.equal(iss.level, 'error');
  iss.fixes[0].apply(m);
  b = built(m);
  assert.ok(!check(m, b).some((x) => x.id === 'slide-drawers'));
  assert.ok(b.parts.some((p) => p.name === 'Фасад внутр. ящика'));
});

test('гармошка: две половины, петли между ними, ручка только на второй', () => {
  const m = exampleWardrobe();
  const key = doorsOf(built(m))[0].key;
  m.doorCfg = { [key]: { mech: 'fold' } };
  const b = built(m);
  const a = b.parts.find((p) => p.key === key), c = b.parts.find((p) => p.key === `${key}b`);
  assert.ok(a && c && a.fold === 1 && c.fold === 2 && c.foldOf === key);
  assert.ok(Math.abs(a.Wd + c.Wd + m.rules.gap - 2 * a.Wd - m.rules.gap) < 1);
  assert.ok(b.hardware['Петля для складной двери'] >= 2);
  const holes = drillMap(m, b);
  assert.ok(!holes.get(key).some((h) => /ручка|скоба|кноб/i.test(h.note)));
});

test('одна дверь на две секции: створки во всю ширину, несовпадение по высоте — замечание', () => {
  const m = exampleWardrobe();
  m.sections[0].joinNext = true;
  m.sections[0].leaves = 3;
  let b = built(m);
  const joint = doorsOf(b).filter((p) => p.secs?.length === 2);
  assert.ok(joint.length >= 3);
  const span = joint.filter((p) => p.comps[0] === joint[0].comps[0]);
  const x0 = Math.min(...span.map((p) => p.box[0])), x1 = Math.max(...span.map((p) => p.box[0] + p.box[3]));
  assert.ok(x1 - x0 > m.W - 10, 'общая дверь перекрывает обе секции');
  assert.ok(!check(m, b).some((x) => x.id === 'join-0'));
  // разные полки — объединить нельзя
  m.sections[1].comps.forEach((c) => { c.split = true; });
  b = built(m);
  const iss = check(m, b).find((x) => x.id === 'join-0');
  assert.ok(iss);
  iss.fixes[0].apply(m);
  assert.equal(m.sections[0].joinNext, false);
});
