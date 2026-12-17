import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe, PRODUCTS, newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { hardwarePlace, hwInfo, hwDrawnCount } from '../src/hardware.js';

const mk = (m) => { solve(m); return build(m); };

test('фурнитура в 3D: петли и направляющие совпадают со списком, всё внутри габарита', () => {
  const m = exampleWardrobe(), b = mk(m);
  const items = hardwarePlace(m, b), n = hwDrawnCount(items);
  assert.equal(n['Петля накладная'] || 0, b.hardware['Петля накладная'] || 0, 'петель столько же, сколько в списке');
  const runners = Object.entries(b.hardware).filter(([k]) => k.startsWith('Направляющие')).reduce((a, [, v]) => a + v, 0);
  const drawn = Object.entries(n).filter(([k]) => k.startsWith('Направляющие')).reduce((a, [, v]) => a + v, 0);
  assert.equal(drawn, runners, 'пар направляющих столько же');
  assert.ok(n['Конфирмат'] > 0, 'конфирматы нарисованы');
  for (const it of items) for (const p of it.prims) {
    const pts = p.t === 'cyl' ? [p.a, p.b] : [[p.box[0], p.box[1], p.box[2]], [p.box[0] + p.box[3], p.box[1] + p.box[4], p.box[2] + p.box[5]]];
    for (const q of pts) for (const v of q) assert.ok(Number.isFinite(v), `${it.name}: число`);
    for (const q of pts) assert.ok(q[0] > -60 && q[0] < m.W + 60 && q[1] > -60 && q[1] < m.H + 60 && q[2] > -60 && q[2] < m.D + 60, `${it.name} внутри габарита`);
  }
  // петли едут с дверью, планки стоят на корпусе
  assert.ok(items.filter((x) => x.name === 'Петля накладная').every((x) => b.parts.some((p) => p.key === x.key && p.name === 'Дверь')));
});

test('фурнитура: эксцентрики со шкантами при разборном соединении; справка есть для основной фурнитуры', () => {
  const m = exampleWardrobe(); m.rules.joint = 'cam';
  const items = hardwarePlace(m, mk(m)), n = hwDrawnCount(items);
  assert.ok(n['Эксцентриковая стяжка (минификс)'] > 0 && n['Шкант 8×30'] === n['Эксцентриковая стяжка (минификс)']);
  assert.ok(!n['Конфирмат']);
  for (const k of ['Конфирмат', 'Петля накладная', 'Направляющие 450 мм (пара)', 'Полкодержатель', 'Шкант 8×30', 'Эксцентриковая стяжка (минификс)', 'Штангодержатель', 'Опора регулируемая'])
    assert.ok(hwInfo(k)?.what, `справка: ${k}`);
});

test('фурнитура: каждое изделие каталога строится без ошибок', () => {
  for (const k of Object.keys(PRODUCTS)) {
    const m = newProduct(k);
    const items = hardwarePlace(m, mk(m));
    assert.ok(Array.isArray(items), k);
  }
});

test('петли у перегородки: планка на перегородке, а не на дальней боковине (и в присадке тоже)', async () => {
  const { drillMap } = await import('../src/drill.js');
  const m = exampleWardrobe(), b = mk(m);
  for (const it of hardwarePlace(m, b).filter((x) => x.name === 'Ответная планка петли')) {
    const door = b.parts.find((p) => p.name === 'Дверь' && Math.abs(p.box[1] - 0) >= 0 && it.prims[0].box[1] >= p.box[1] && it.prims[0].box[1] <= p.box[1] + p.box[4]);
    assert.ok(door);
  }
  for (const it of hardwarePlace(m, b)) for (const p of it.prims) if (p.t === 'box') assert.ok(Math.max(p.box[3], p.box[4]) < 120 || it.name.startsWith('Направ') || it.name.startsWith('Подъ'), `${it.name}: ${p.box}`);
  const holes = drillMap(m, b);
  const part = b.parts.find((p) => /partition/.test(p.key));
  assert.ok(part, 'есть перегородка');
  assert.ok(holes.get(part.key).some((h) => h.note === 'планка петли'), 'на перегородке есть отверстия под планки петель');
});
