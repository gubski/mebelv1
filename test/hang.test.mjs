// Навесные шкафы: сколько навесов по весу, где стоят, окна в задней стенке, шина
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { drillMap } from '../src/drill.js';
import { hardwarePlace, hwDrawnCount } from '../src/hardware.js';

const make = (k, f = () => {}) => { const m = newProduct(k); f(m); solve(m); return { m, b: build(m) }; };
const holes = (m, b, re) => [...drillMap(m, b).values()].flat().filter((h) => re.test(h.note));

test('обычный навесной шкаф: два навеса под крышей у стены, окна под крючки, 4 самореза, планки и дюбели', () => {
  const { m, b } = make('wallOne'), H = b.hang, top = b.parts.find((p) => p.key === 'top').box[1];
  assert.equal(H.items.length, 2); assert.equal(b.hardware['Навес мебельный (пара)'], 1); assert.equal(b.hardware['Планка навеса на стену'], 2); assert.equal(b.hardware['Дюбель 8×50 с шурупом'], 4);
  assert.equal(holes(m, b, /^навес$/).length, 4);
  const cuts = b.parts.filter((p) => p.mat === 'back').flatMap((p) => p.outlineHoles || []); assert.equal(cuts.length, 2);
  for (const q of H.items) assert.equal(q.y, top);
  assert.ok(holes(m, b, /^навес$/).every((h) => h.depth < 16));
});

test('тяжелее груз — больше креплений; не держит — предупреждение', () => {
  const a = make('wall').b.hang, b = make('wall', (m) => { m.rules.hangLoad = 5; }).b.hang, c = make('wall', (m) => { m.rules.hangLoad = 200; }).b;
  assert.ok(b.brackets.length < a.brackets.length || a.brackets.length === 0); assert.ok(b.all < a.all);
  assert.ok(c.hang.short && c.warnings.some((w) => /крепления держат/.test(w)));
  const strong = make('wall', (m) => { m.rules.hangKg = 100; }).b.hang; assert.equal(strong.held, 200); assert.equal(strong.brackets.length, 0);
});

test('шина: одна на всю ширину; ушки, когда под крышей ящик; своё крепление — ничего', () => {
  const r = make('wallOne', (m) => { m.rules.hang = 'rail'; }).b; assert.equal(r.hardware['Шина монтажная для навесов, мм'], 390); assert.equal(r.hardware['Планка навеса на стену'], undefined);
  const e = make('hallConsole'); assert.ok(e.b.hang.items.every((q) => q.flat)); assert.equal(e.b.hardware['Навес плоский (ушко)'], 2);
  const eh = holes(e.m, e.b, /ушко/); assert.equal(eh.length, 4); assert.ok(eh.every((h) => /^E/.test(h.face)));
  const o = make('wallOne', (m) => { m.rules.hang = 'own'; }).b; assert.equal(o.hang, null); assert.ok(!Object.keys(o.hardware).some((k) => /авес|Дюбель/.test(k)));
  assert.equal(make('dresser').b.hang, null, 'на полу — навесов нет');
});

test('угловой со стенками из плиты: дюбели насквозь, по два на каждой стене', () => {
  const { m, b } = make('wallCorner'); assert.equal(b.hang.thru.length, 4); assert.equal(b.hardware['Дюбель 10×80 с шурупом, сквозь стенку'], 4);
  assert.equal(holes(m, b, /к стене/).length, 4);
});

test('в 3D нарисовано ровно столько, сколько в списке', () => {
  for (const k of ['wallOne', 'wall', 'wallCorner', 'hallConsole', 'tvWall3', 'kwEndSkew']) { const { m, b } = make(k), D = hwDrawnCount(hardwarePlace(m, b));
    for (const n of ['Навес мебельный (пара)', 'Планка навеса на стену', 'Навес плоский (ушко)', 'Уголок усиленный к стене', 'Дюбель 10×80 с шурупом, сквозь стенку']) assert.equal(D[n] || 0, b.hardware[n] || 0, `${k}: ${n}`); }
});
