import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe } from '../src/model.js';
import { solve, setSectionWidth, setCompHeight, innerHeight } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';

const fresh = () => { const m = exampleWardrobe(); solve(m); return m; };
const count = (b, name) => b.parts.filter((p) => p.name === name).length;

test('пример: 4 двери, 6 ящиков, 2 секции', () => {
  const b = build(fresh());
  assert.equal(count(b, 'Дверь'), 4);
  assert.equal(count(b, 'Фасад ящика'), 6);
  assert.equal(count(b, 'Перегородка'), 1);
  assert.deepEqual(b.warnings, []);
});

test('отсеки заполняют высоту секции точно', () => {
  const m = fresh();
  for (const s of m.sections) assert.equal(s.comps.reduce((a, c) => a + c.h, 0), innerHeight(m, s));
});

test('при изменении высоты фиксированные отсеки не меняются', () => {
  const m = fresh();
  const before = m.sections[0].comps.map((c) => c.h);
  m.H = 2400; solve(m);
  m.sections[0].comps.forEach((c, i) => { if (c.fixed) assert.equal(c.h, before[i]); });
  assert.ok(m.sections[0].comps[2].h < before[2]);
});

test('связанный режим: ширина секции не меняет габарит', () => {
  const m = fresh();
  setSectionWidth(m, 0, 700);
  assert.equal(m.W, 1800);
  assert.equal(m.sections[0].w, 700);
  assert.equal(m.sections[1].w, 1800 - 3 * 18 - 700);
});

test('несвязанный режим: высота отсека меняет габарит', () => {
  const m = fresh(); m.linked = false;
  const h0 = m.H, c = m.sections[0].comps[3].h;
  setCompHeight(m, 0, 3, c + 100);
  assert.equal(m.H, h0 + 100);
});

test('убрать дверь: отсек открыт, дверей меньше', () => {
  const m = fresh();
  m.sections[1].comps.slice(1).forEach((c) => { c.front = 'open'; });
  assert.equal(count(build(m), 'Дверь'), 2);
});

test('одна створка вместо двух', () => {
  const m = fresh(); m.sections[0].leaves = 1;
  const b = build(m);
  assert.equal(count(b, 'Дверь'), 3);
  assert.ok(b.warnings.some((w) => w.includes('шире 600')));
});

test('фасады не выходят за габарит', () => {
  const m = fresh(); const b = build(m);
  for (const p of b.parts.filter((p) => p.mat === 'front')) {
    const [x, y, , w, h] = p.box;
    assert.ok(x >= 0 && x + w <= m.W + 1e-6 && y >= 0 && y + h <= m.H + 1e-6, p.name);
  }
});

test('карта раскроя группирует одинаковые детали', () => {
  const cl = cutList(build(fresh()).parts);
  assert.equal(cl.find((r) => r.name === 'Полка').qty, 8);
});

import { newProduct, PRODUCTS, SECTION_PRESETS, presetSection, migrate } from '../src/model.js';

test('каждый вид изделия строится без ошибок и с деталями', () => {
  for (const kind of Object.keys(PRODUCTS)) {
    const m = newProduct(kind); solve(m);
    const b = build(m);
    assert.ok(b.parts.length > (PRODUCTS[kind].frame ? 0 : 2), kind); // у стола на металлических опорах из плиты только столешница
    for (const p of b.parts) assert.ok(p.L > 0 && p.Wd > 0 && p.T > 0, `${kind}: ${p.name}`);
  }
});

test('каждый шаблон секции укладывается в высоту шкафа', () => {
  for (const key of Object.keys(SECTION_PRESETS)) {
    const m = fresh(); m.sections[1] = presetSection(key); solve(m);
    assert.equal(m.sections[1].comps.reduce((a, c) => a + c.h, 0), innerHeight(m, m.sections[1]), key);
  }
});

test('ключи деталей не меняются при изменении размеров (покраска сохраняется)', () => {
  const m = fresh();
  const k1 = build(m).parts.map((p) => p.key);
  m.W = 2000; m.H = 2500; solve(m);
  assert.deepEqual(build(m).parts.map((p) => p.key), k1);
  assert.equal(new Set(k1).size, k1.length);
});

test('покраска меняет декор детали и разделяет строки раскроя', () => {
  const m = fresh();
  m.paint['s0-door1-0'] = 'sonoma';
  const b = build(m);
  assert.equal(b.parts.find((p) => p.key === 's0-door1-0').decorName, 'Дуб сонома');
  assert.equal(cutList(b.parts).filter((r) => r.name === 'Дверь').length, 2);
});

test('комод на опорах: боковины стоят на дне, опор 6', () => {
  const m = newProduct('chest'); solve(m);
  const b = build(m);
  assert.equal(b.hardware['Опора регулируемая'], 6);
  assert.equal(b.parts.find((p) => p.key === 'side-l').box[1], m.rules.legH);
  assert.ok(!b.parts.some((p) => p.name === 'Цоколь'));
});

test('тумба со столешницей: общая высота включает столешницу', () => {
  const m = newProduct('kitchenBase'); solve(m);
  const b = build(m);
  const top = b.parts.find((p) => p.key === 'countertop');
  assert.equal(top.box[1] + top.T, m.H);
});

test('стол: столешница, две опоры, царга', () => {
  const m = newProduct('desk'); solve(m);
  const b = build(m);
  assert.deepEqual(b.parts.map((p) => p.name).sort(), ['Опора', 'Опора', 'Столешница', 'Царга']);
});

test('старый проект открывается', () => {
  const old = fresh(); delete old.type; delete old.kind; delete old.paint; old.version = 1;
  const m = migrate(JSON.parse(JSON.stringify(old))); solve(m);
  assert.equal(build(m).parts.filter((p) => p.name === 'Дверь').length, 4);
});

test('задняя стенка «в паз»: одна на корпус, перегородки и полки перед ней, без гвоздей', async () => {
  const { PRODUCTS, newProduct, exampleWardrobe } = await import('../src/model.js');
  const { solve } = await import('../src/layout.js');
  const { check } = await import('../src/checks.js');
  const { overlap } = await import('../src/rules.js');
  const m = exampleWardrobe(); m.rules.backMode = 'groove'; solve(m);
  const b = build(m);
  const backs = b.parts.filter((p) => p.mat === 'back' && p.name === 'Задняя стенка');
  assert.equal(backs.length, 1);
  assert.equal(backs[0].key, 'back');
  assert.ok(!b.hardware['Гвоздь для ХДФ']);
  assert.match(backs[0].note, /паз/);
  for (const p of b.parts) if (p !== backs[0] && !/^side|^top$|^bottom$/.test(p.key)) assert.equal(overlap(p.box, backs[0].box, 0.5), null, p.key);
  for (const k of Object.keys(PRODUCTS)) {
    const x = newProduct(k);
    if (x.type !== 'cabinet' || !x.rules.back) continue;
    x.rules.backMode = 'groove';
    const lw = solve(x), bx = build(x);
    assert.deepEqual(check(x, bx, lw).filter((i) => i.level === 'error').map((i) => i.text), [], k);
  }
});

test('крепёж: эксцентрик + шкант вместо конфирмата, отверстия в присадке', async () => {
  const { drillMap } = await import('../src/drill.js');
  const m = fresh(); m.rules.joint = 'cam'; const b = build(m);
  assert.ok(!b.hardware['Конфирмат']);
  // столько же точек крепления, сколько было: где раньше стоял конфирмат — теперь стяжка + шкант
  const b0 = build(fresh()), pts = (x) => x.joints.reduce((s, j) => s + j.pts.length, 0);
  // (кроме узкого цоколя: двум парам «стяжка + шкант» там тесно, с каждого бока остаётся одна)
  assert.equal(pts(b), pts(b0) - 2);
  assert.equal(b.joints.filter((j) => j.end.key === 'plinth' && j.pts.length === 1).length, 2);
  assert.equal(b.hardware['Эксцентриковая стяжка (минификс)'], pts(b));
  assert.equal(b.hardware['Шкант 8×30'], pts(b));
  const h = drillMap(m, b);
  const bottom = h.get('bottom');
  assert.ok(bottom.some((x) => x.d === 15 && /^корпус эксцентрика/.test(x.note)));
  assert.ok(bottom.some((x) => x.d === 8 && /^шкант/.test(x.note)));
  assert.ok(!bottom.some((x) => /конфирмат/.test(x.note)));
});

test('длинные детали: составные из частей, ключи key~N, предупреждение с исправлением', async () => {
  const { check } = await import('../src/checks.js');
  const m = fresh(); m.W = 3200; solve(m);
  let b = build(m);
  const iss = check(m, b).find((i) => /не помещается на лист/.test(i.text));
  assert.ok(iss && iss.fixes.length, 'предупреждение с кнопкой');
  iss.fixes[0].apply(m); solve(m); b = build(m);
  const tops = b.parts.filter((p) => p.splitOf === 'top');
  assert.equal(tops.length, 2);
  assert.deepEqual(tops.map((p) => p.key), ['top~1', 'top~2']);
  assert.ok(Math.abs(tops[0].L + tops[1].L - (3200 - 2 * m.rules.t)) < 0.5);
  assert.equal(tops[0].box[0] + tops[0].box[3], tops[1].box[0], 'части встык');
  assert.ok(!check(m, b).some((i) => /не помещается на лист/.test(i.text)));
  assert.ok(b.hardware['Шкант 8×30'] > 0);
});
