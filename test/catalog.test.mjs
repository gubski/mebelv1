import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, CATEGORIES, newProduct, toFree, normalizeFree, freePart, productOptions } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, contact } from '../src/rules.js';
import { check } from '../src/checks.js';

const run = (m) => { if (m.type === 'free') normalizeFree(m); const lw = solve(m); const b = build(m); return { b, issues: check(m, b, lw) }; };

test('каталог: каждое изделие строится без ошибок и замечаний', () => {
  for (const k of Object.keys(PRODUCTS)) {
    const { b, issues } = run(newProduct(k));
    assert.ok(b.parts.length > 0, k);
    assert.deepEqual(issues.map((x) => x.text), [], k);
    assert.ok(CATEGORIES.includes(PRODUCTS[k].cat), `${k}: группа`);
  }
  const html = productOptions('coupe');
  assert.match(html, /<optgroup label="Кухня: нижние">/);
  assert.match(html, /value="coupe" selected/);
  assert.doesNotMatch(productOptions('', 'cabinet'), /value="desk"/);
});

test('каталог: особые изделия — купе, подъёмная дверь, зеркало, стекло', () => {
  assert.ok(run(newProduct('coupe')).b.parts.some((p) => p.name === 'Дверь-купе'));
  assert.equal(run(newProduct('wallLift')).b.parts.find((p) => p.name === 'Дверь').mech, 'lift');
  assert.ok(run(newProduct('bathMirror')).b.parts.filter((p) => p.name === 'Дверь').every((p) => p.mirror));
  assert.equal(newProduct('showcase').style.front, 'glass');
  assert.equal(run(newProduct('sinkBase')).b.parts.some((p) => p.mat === 'back'), false);
});

test('с нуля: коробка — 5 деталей, крепёж по стыкам, габарит по деталям', () => {
  const m = newProduct('free', { W: 700, H: 800, D: 350 });
  const { b, issues } = run(m);
  assert.equal(b.parts.length, 5);
  assert.deepEqual([m.W, m.H, m.D], [700, 800, 350]);
  assert.equal(b.hardware['Конфирмат (по стыкам)'], 8); // 4 угла × 2
  assert.ok(b.hardware['Саморез для задней стенки'] > 0);
  assert.equal(issues.length, 0);
  m.hwFree.push({ name: 'Ручка-кнопка', n: 2 });
  assert.equal(build(m).hardware['Ручка-кнопка'], 2);
});

test('с нуля: наложение и висящая деталь — замечания с исправлением', () => {
  const m = newProduct('free', { W: 800, H: 720, D: 400 });
  const shelf = freePart({ name: 'Полка', ax: 'y', box: [0, 300, 4, 400, 18, 396] }); // заходит в левый бок
  m.free.push(shelf);
  let { issues } = run(m);
  const ovl = issues.find((x) => x.id.startsWith('free-ovl'));
  assert.ok(ovl && ovl.level === 'error');
  ovl.fixes[0].apply(m);
  ({ issues } = run(m));
  assert.equal(issues.filter((x) => x.id.startsWith('free-ovl')).length, 0);
  // полка висит отдельно справа от коробки
  const lone = freePart({ name: 'Полка', ax: 'y', box: [1000, 500, 0, 300, 18, 300] });
  m.free.push(lone);
  ({ issues } = run(m));
  const fl = issues.find((x) => x.id === `free-float-${lone.id}`);
  assert.ok(fl);
  fl.fixes[0].apply(m);
  assert.equal(m.free.find((p) => p.id === lone.id).box[1], 0);
});

test('с нуля: детали за пределами нуля сдвигаются, касание считается', () => {
  const m = newProduct('free', { empty: true });
  m.free.push(freePart({ ax: 'x', box: [-50, -100, -10, 18, 600, 400] }), freePart({ ax: 'y', box: [-32, -100, -10, 400, 18, 400] }));
  normalizeFree(m);
  assert.deepEqual(m.free[0].box.slice(0, 3), [0, 0, 0]);
  assert.equal(m.W, 418);
  assert.ok(contact(m.free[0].box, m.free[1].box) > 0);
});

test('разобрать изделие в детали: те же детали, покраска сохранена, без ошибок', () => {
  const m = newProduct('wardrobe');
  solve(m);
  const b = build(m);
  const door = b.parts.find((p) => p.name === 'Дверь');
  m.paint[door.key] = 'walnut';
  const f = toFree(m, b);
  const r = run(f);
  assert.equal(r.b.parts.length, b.parts.length);
  assert.equal(r.issues.filter((x) => x.level === 'error').length, 0);
  assert.equal(r.b.parts.filter((p) => p.name === 'Дверь' && p.hinge).length, b.parts.filter((p) => p.name === 'Дверь').length);
  assert.ok(r.b.parts.some((p) => p.decor === 'walnut'));
  assert.ok(f.hwFree.some((h) => /Направляющ/.test(h.name)));
});

test('с нуля: полка поперёк перегородки — «Разрезать на две»', () => {
  const m = newProduct('free', { W: 800, H: 720, D: 400 });
  m.free.push(freePart({ name: 'Полка', ax: 'y', box: [18, 300, 4, 764, 18, 396] }));
  m.free.push(freePart({ name: 'Перегородка', ax: 'x', box: [391, 18, 4, 18, 684, 396] }));
  let { issues } = run(m);
  const x = issues.find((i) => i.id.startsWith('free-ovl'));
  assert.match(x.fixes[0].label, /Разрезать «Полка»/);
  x.fixes[0].apply(m);
  ({ issues } = run(m));
  assert.equal(issues.filter((i) => i.level === 'error').length, 0);
  assert.deepEqual(m.free.filter((p) => p.name === 'Полка').map((p) => p.box[3]).sort(), [373, 373]);
});
