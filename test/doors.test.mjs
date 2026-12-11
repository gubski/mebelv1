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
