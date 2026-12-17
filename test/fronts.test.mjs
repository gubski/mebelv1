import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, FRONT_STYLES, HANDLES, GOLA } from '../src/model.js';
import { build, cutList } from '../src/rules.js';
import { check } from '../src/checks.js';
import { nestGroups } from '../src/nesting.js';
import { billOfMaterials } from '../src/costs.js';
import { matName } from '../src/export.js';
import { drillMap } from '../src/drill.js';
import { solve } from '../src/layout.js';

const fronts = (b) => b.parts.filter((p) => p.name === 'Дверь' || p.name === 'Фасад ящика');
const make = (kind, front = 'flat', handle = 'bar128') => { const m = newProduct(kind); m.style = { ...m.style, front, handle }; solve(m); return m; };

test('фасады: каждый вид и каждая ручка строятся без замечаний', () => {
  for (const kind of ['wardrobe', 'kitchen4', 'wall', 'kitchenDrawerDoor']) for (const f of Object.keys(FRONT_STYLES)) for (const h of Object.keys(HANDLES)) {
    const m = make(kind, f, h);
    const iss = check(m, build(m), solve(m));
    assert.deepEqual(iss.map((i) => i.text), [], `${kind} ${f} ${h}`);
  }
});

test('фасады: МДФ с фрезеровкой — без кромки, на своих листах, с заметкой', () => {
  const m = make('wardrobe', 'shaker');
  const b = build(m), fr = fronts(b);
  assert.ok(fr.length);
  for (const p of fr) { assert.deepEqual(p.edges, [0, 0, 0, 0]); assert.equal(p.sheet, 'МДФ'); assert.match(p.note, /Шейкер/); }
  assert.equal(matName(fr[0]), 'МДФ фасад');
  const g = nestGroups(b.parts, m.rules);
  assert.ok(g.some((x) => x.sheet === 'МДФ'), 'фасады из МДФ — отдельная группа листов');
  assert.ok(g.every((x) => x.sheet !== 'МДФ' || x.items.every((it) => it.part.sheet === 'МДФ')));
  const bill = billOfMaterials(b.parts, b.hardware, m.rules);
  assert.ok(bill.find((x) => x.group === 'Плитные материалы').rows.some((r) => /^МДФ фасад/.test(r.name)));
  const flat = build(make('wardrobe', 'flat'));
  assert.ok(fronts(flat).every((p) => !p.sheet && p.edges.some(Boolean)), 'гладкий — как раньше');
});

test('фасады: стекло — только у дверей, площадь и уплотнитель', () => {
  const m = make('wardrobe', 'glass');
  const b = build(m);
  const A = b.hardware['Стекло прозрачное 4 мм для фасадов, м²'];
  const doors = b.parts.filter((p) => p.name === 'Дверь'), f = FRONT_STYLES.glass.frame;
  const want = doors.reduce((s, p) => s + ((p.box[3] - 2 * f + 16) * (p.box[4] - 2 * f + 16)) / 1e6, 0);
  assert.ok(Math.abs(A - want) < 0.02, `${A} ≈ ${want}`);
  assert.ok(b.hardware['Уплотнитель для стекла, мм'] > 0);
  const bill = billOfMaterials(b.parts, b.hardware, m.rules);
  const row = bill.flatMap((x) => x.rows).find((r) => /^Стекло/.test(r.name));
  assert.equal(row.unit, 'м²');
});

test('фасады: алюминиевая рамка — покупные, не в раскрое', () => {
  const m = make('wardrobe', 'alu');
  const b = build(m);
  assert.ok(fronts(b).every((p) => p.buy));
  assert.ok(nestGroups(b.parts, m.rules).every((g) => g.items.every((it) => !it.part.buy)));
  const bill = billOfMaterials(b.parts, b.hardware, m.rules);
  const g = bill.find((x) => x.group === 'Фасады покупные');
  assert.equal(g.rows.reduce((s, r) => s + r.qty, 0), fronts(b).length);
  assert.ok(cutList(b.parts).some((r) => r.buy && matName(r) === 'Фасад покупной'));
});

test('ручки: Gola — фасады ниже, профиль по рядам, без ручек и сверления', () => {
  const m0 = make('kitchen4', 'flat', 'bar128'), m = make('kitchen4', 'flat', 'gola');
  const a = fronts(build(m0)), b0 = build(m), b = fronts(b0);
  assert.equal(a.length, b.length);
  a.forEach((p, i) => { assert.equal(b[i].key, p.key, 'ключи не меняются'); assert.equal(Math.round(p.box[4] - b[i].box[4]), GOLA); assert.equal(b[i].box[1], p.box[1], 'низ на месте'); });
  assert.ok(b0.hardware['Профиль Gola L (под столешницу), мм'] > 0);
  assert.ok(b0.hardware['Профиль Gola C (между ящиками), мм'] > 0);
  assert.ok(!Object.keys(b0.hardware).some((k) => /^Ручка/.test(k)));
  const holes = [...drillMap(m, b0).values()].flat().filter((h) => /ручк|скоб/i.test(h.note || ''));
  assert.equal(holes.length, 0);
  // навесной — без Gola (открывается за низ)
  const w = make('wall', 'flat', 'gola');
  assert.ok(fronts(build(w)).every((p) => !p.gola));
});

test('помещение: стиль всех модулей — ручки всем, вид фасада кроме витрин', async () => {
  const { newRoom, addItem, applyRoomStyle, buildRoom } = await import('../src/room.js');
  const R = newRoom('kitchen'); R.openings = [];
  addItem(R, { k: 'kitchen4', level: 'floor' }, 'b');
  addItem(R, { k: 'wallGlass', level: 'wall' }, 'b');
  const st = { front: 'shaker', handle: 'gola', handleColor: '#b8955a' };
  R.items.forEach((x) => applyRoomStyle(x.m, st));
  const [base, wall] = R.items.map((x) => x.m);
  assert.deepEqual(base.style, st);
  assert.equal(wall.style.front, 'glass', 'у навесного со стеклом стекло остаётся');
  assert.equal(wall.style.handle, 'gola');
  R.style = st;
  addItem(R, { k: 'kitchen4', level: 'floor' }, 'b');
  assert.equal(R.items.at(-1).m.style.front, 'shaker', 'новый модуль сразу в стиле помещения');
  const b = buildRoom(R);
  assert.ok(b.parts.some((p) => p.sheet === 'МДФ'));
  assert.ok(b.parts.some((p) => p.gola));
});
