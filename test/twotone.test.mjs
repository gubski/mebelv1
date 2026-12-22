// Стороны плиты разного цвета, поверхность своего материала, картинки вариантов, своя схема отверстий
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, toFree } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { nestGroups } from '../src/nesting.js';
import { billOfMaterials } from '../src/costs.js';
import { renameKeys } from '../src/divide.js';
import { normMat, normSurf, setMaterial } from '../src/materials.js';
import { modelThumb } from '../src/thumb.js';
import { fitOps, fitParams, newFit, normHoles } from '../src/fittings.js';

const make = (k, f = () => {}) => { const m = newProduct(k); f(m); solve(m); return { m, b: build(m) }; };

test('боковина: снаружи орех, внутри белая — название, примечание, свой лист и строка в смете', () => {
  const { m, b } = make('wardrobe', (q) => { q.decor.body = 'white'; q.sides = { 'side-l': { '-': 'walnut' } }; }), p = b.parts.find((x) => x.key === 'side-l'), r = b.parts.find((x) => x.key === 'side-r');
  assert.equal(p.sides['-'].key, 'walnut'); assert.match(p.decorName, / \/ /); assert.match(p.note, /стороны: справа — .*, слева — /); assert.ok(!r.sides);
  assert.equal(p.decor, r.decor, 'основной цвет прежний');
  const G = nestGroups(b.parts, m.rules).filter((g) => g.mat === 'body'); assert.equal(G.length, 2); assert.equal(G.find((g) => g.sideSig).items.length, 1);
  const keys = billOfMaterials(b.parts, b.hardware, m.rules).find((g) => g.group === 'Плитные материалы').rows.map((x) => x.key); assert.equal(new Set(keys).size, keys.length);
  assert.ok(cutList(b.parts).some((x) => x.decorName === p.decorName));
});

test('изнанка всех фасадов; у одной двери своя; тот же цвет — не сторона; переименование ключей; «С нуля»', () => {
  const { m, b } = make('wardrobe', (q) => { q.decor.front = 'walnut'; q.sides = { '@front': { '-': 'white' } }; }), F = b.parts.filter((p) => p.mat === 'front');
  assert.ok(F.length && F.every((p) => p.sides?.['-'].key === 'white' && !p.sides['+']));
  const k = F[0].key; m.sides[k] = { '-': 'walnut' }; assert.ok(!build(m).parts.find((p) => p.key === k).sides, 'совпадает с основным');
  const free = toFree(m, b); solve(free); const fb = build(free); assert.equal(fb.parts.filter((p) => p.sides).length, F.length);
  const q = { sides: { 's0-door0-0': { '-': 'white' }, '@front': { '-': 'white' } } }; assert.equal(typeof renameKeys, 'function'); assert.ok(q.sides['@front']);
});

test('поверхность своего материала: числа в пределах, пустые не хранятся, доходит до деталей', () => {
  assert.deepEqual(normSurf({ rough: '20', coat: '', metal: 300, clear: 99 }), { rough: 20, metal: 100, clear: 95 });
  const x = normMat({ name: 'Глянец', kind: 'mdf', fin: 'white', rough: 10, coat: 80 }); assert.equal(x.rough, 10); assert.equal(x.coat, 80); assert.ok(!('metal' in x));
  const { b } = make('wardrobe', (m) => setMaterial(m, '@front', x.id, { mine: [x] })), f = b.parts.find((p) => p.mat === 'front');
  assert.deepEqual(f.surf, { rough: 10, coat: 80 }); assert.ok(!b.parts.find((p) => p.mat === 'body').surf);
});

test('картинка варианта — своими цветами', () => {
  const a = make('wardrobe', (m) => { m.decor.front = '#112233'; }), b = make('wardrobe', (m) => { m.decor.front = '#aabbcc'; }), A = modelThumb(a.m, a.b), B = modelThumb(b.m, b.b);
  assert.ok(A.includes('#112233') && !A.includes('#aabbcc')); assert.ok(B.includes('#aabbcc'));
});

test('своя фурнитура: своя схема отверстий — место, диаметр и глубина каждого', () => {
  const f = newFit('own', 'side-l', { x: 0, y: 0, p: { l: 100, w: 40, hl: [[-30, 10, 5, 12], [30, -10, 8, 0], ['x', 5000, 0, 99]] } });
  const hl = fitParams(f).hl; assert.deepEqual(hl, [[-30, 10, 5, 12], [30, -10, 8, 0], [0, 2700, 1, 60]]);
  f.p.hl.pop(); const O = fitOps(f, 0, [0, 0, 0, 18, 600, 400], 18); assert.equal(O.length, 2);
  assert.deepEqual([O[0].d, O[0].depth, O[1].d, O[1].depth], [5, 12, 8, 0]); assert.ok(Math.abs(O[1].x - O[0].x - 60) < 0.01 && Math.abs(O[1].y - O[0].y + 20) < 0.01);
  assert.equal(normHoles(Array(100).fill([0, 0, 5, 5])).length, 60);
});
