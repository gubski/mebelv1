import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, PRODUCTS, newProduct, HW_SYSTEMS } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { hardwarePlace, hwInfo, hwDrawnCount } from '../src/hardware.js';
import { drillMap } from '../src/drill.js';

const mk = (m) => { const sv = solve(m); const b = build(m); return { b, sv }; };
const sum = (o, re) => Object.entries(o).filter(([k]) => re.test(k)).reduce((a, [, v]) => a + v, 0);

test('системы фурнитуры: названия в спецификации, 3D совпадает со списком, справка со ссылкой', () => {
  for (const sys of Object.keys(HW_SYSTEMS)) {
    const m = exampleWardrobe(); m.rules.hwSys = sys;
    const { b, sv } = mk(m);
    assert.deepEqual(check(m, b, sv).filter((i) => i.level === 'error').map((i) => i.id), [], sys);
    const n = hwDrawnCount(hardwarePlace(m, b));
    assert.equal(sum(n, /^Петля накладная/), sum(b.hardware, /^Петля накладная/), `${sys}: петли`);
    assert.equal(sum(n, /^Направляющие/), sum(b.hardware, /^Направляющие/), `${sys}: направляющие`);
    if (sys === 'std') { assert.ok(b.hardware['Петля накладная']); continue; }
    const s = HW_SYSTEMS[sys];
    const hinge = Object.keys(b.hardware).find((k) => k.startsWith('Петля накладная'));
    assert.ok(hinge.includes(s.hinge), hinge);
    const run = Object.keys(b.hardware).find((k) => k.startsWith('Направляющие'));
    assert.ok(run.startsWith('Направляющие скрытые') && run.includes(s.runner), run);
    assert.equal(sum(n, /^Захваты/), sum(b.hardware, /^Захваты/));
    for (const k of [hinge, run]) { const i = hwInfo(k); assert.ok(i.what && i.sys && i.mat && /^https:\/\//.test(i.link), k); }
  }
});

test('скрытые направляющие: зазор 5 мм, дно ЛДСП утоплено на 13 мм между боками, без пересечений', () => {
  const m = exampleWardrobe(); m.rules.hwSys = 'blum';
  const { b } = mk(m);
  const bot = b.parts.find((p) => p.name === 'Дно ящика'), kd = bot.key.replace(/-bot$/, '');
  const sl = b.parts.find((p) => p.key === `${kd}-side-l`), sr = b.parts.find((p) => p.key === `${kd}-side-r`);
  assert.equal(bot.mat, 'box');
  assert.equal(bot.box[1], sl.box[1] + 13);
  assert.equal(bot.box[0], sl.box[0] + sl.box[3]);
  assert.equal(bot.box[0] + bot.box[3], sr.box[0]);
  assert.ok(bot.note.includes('13'));
  // зазор к корпусу 5 мм: стойка слева от бока ящика
  const vert = b.parts.filter((p) => p.group === 'Корпус' && p.box[3] === m.rules.t);
  assert.ok(vert.some((v) => Math.abs(v.box[0] + v.box[3] + 5 - sl.box[0]) < 0.01), 'зазор 5 мм');
  // дно не пересекается с другими деталями ящика
  const ov = (a, c) => [0, 1, 2].every((i) => a[i] < c[i] + c[i + 3] - 0.01 && c[i] < a[i] + a[i + 3] - 0.01);
  for (const p of b.parts.filter((p) => p.key.startsWith(kd + '-') && p !== bot)) assert.ok(!ov(bot.box, p.box), p.key);
  assert.ok([...drillMap(m, b).values()].flat().some((h) => h.note === 'скрытая направляющая'));
});

test('системы фурнитуры: каждое изделие каталога строится без ошибок', () => {
  for (const sys of ['blum', 'hettich']) for (const k of Object.keys(PRODUCTS)) {
    const m = newProduct(k); if (m.type !== 'cabinet') continue;
    m.rules.hwSys = sys;
    const { b, sv } = mk(m);
    assert.deepEqual(check(m, b, sv).map((i) => i.id), [], `${sys} ${k}`);
    assert.ok(Array.isArray(hardwarePlace(m, b)));
  }
});
