// Вторая часть каталога (catalog.js): каждое изделие строится, проходит проверки и годится в производство
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, CATEGORIES, SECTION_PRESETS, newProduct, presetSection, migrate } from '../src/model.js';
import { parseSpec, NEW_CATEGORIES } from '../src/catalog.js';
import { FRAMES, frameOf } from '../src/frames.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { productThumb } from '../src/thumb.js';
import { KINDS } from '../src/aiprompt.js';

const EXT = Object.keys(PRODUCTS).filter((k) => PRODUCTS[k].ext);
const make = (k, f = () => {}) => { const m = newProduct(k); f(m); const lw = solve(m), b = build(m); return { m, b, issues: check(m, b, lw).map((i) => i.text) }; };

test('каталог: больше 300 новых изделий, без повторов, у каждого группа и картинка', () => {
  assert.ok(EXT.length >= 300, `новых ${EXT.length}`);
  const names = Object.values(PRODUCTS).map((p) => p.name);
  assert.equal(new Set(names).size, names.length, 'названия не повторяются');
  for (const c of NEW_CATEGORIES) assert.ok(CATEGORIES.includes(c), c);
  for (const k of EXT) assert.match(productThumb(k, 80), /^<svg/, k);
  // запрос к ИИ не растёт вместе с каталогом
  assert.ok(!EXT.some((k) => JSON.stringify(KINDS).includes(`"${k}"`)));
});

test('каталог: изделия отличаются делом — деталями, а не только названием', () => {
  const sig = new Map();
  for (const k of EXT) { const { m, b } = make(k), s = [m.W, m.H, m.D, m.style?.front, m.style?.handle, m.rules.doors, ...b.parts.map((p) => `${p.name}${p.box.map(Math.round)}${p.look || ''}${p.outline ? p.outline.length : ''}`), ...Object.keys(b.hardware)].join('|'); assert.ok(!sig.has(s), `${k} = ${sig.get(s)}`); sig.set(s, k); }
});

test('рамная мебель: крайние значения каждой настройки строятся без пустых деталей и столкновений', () => {
  for (const k of EXT.filter((x) => PRODUCTS[x].frame)) {
    const F = FRAMES[PRODUCTS[k].frame.k];
    for (const [q, o] of Object.entries(F.opts)) for (const v of o.flag ? [0, 1] : o.list ? Object.keys(o.list) : [o.a, o.b]) {
      const { b, issues } = make(k, (m) => { m.frame[q] = v; });
      assert.ok(b.parts.length, `${k} ${q}=${v}`);
      for (const p of b.parts) assert.ok(p.box.every(Number.isFinite) && Math.min(...p.box.slice(3)) > 0, `${k} ${q}=${v} ${p.key}`);
      assert.deepEqual(issues.filter((t) => /заходят друг в друга|Ни к чему/.test(t)), [], `${k} ${q}=${v}`);
    }
  }
});

test('кровать 160 × 200: место под матрас, рейки, ламели; выкатные ящики на колёсах', () => {
  const { b, m } = make('bed160p'), P = (k) => b.parts.find((p) => p.key === k);
  assert.equal(P('rail-r').box[0] - (P('rail-l').box[0] + 18), 1606, 'между царгами 1600 + 6');
  assert.equal(P('foot').box[2] - 18, 2006, 'длина 2000 + 6');
  assert.ok(P('beam'), 'средняя опора');
  assert.ok(Object.keys(b.hardware).some((n) => /ламел/.test(n)));
  assert.ok(b.parts.every((p) => p.L > 0 && p.Wd > 0));
  assert.equal(frameOf(m).rail, 340);
  assert.equal(Object.entries(make('bed160box').b.hardware).find(([n]) => /Колесо/.test(n))[1], 16);
});

test('секция без дна: место для ног — перегородка до пола, цоколь и дно только рядом', () => {
  const { b } = make('vanity2'), at = (r) => b.parts.filter((p) => r.test(p.key));
  assert.equal(at(/^bottom/).length, 2); assert.equal(at(/^plinth\d*$/).length, 2);
  const gap = [at(/^bottom/)[0], at(/^bottom/)[1]].map((p) => p.box).sort((a, c) => a[0] - c[0]), free = gap[1][0] - gap[0][0] - gap[0][3];
  assert.ok(free > 600, `проём ${free}`);
  assert.ok(at(/partition$/).every((p) => p.box[1] === 0), 'перегородки стоят на полу');
  // включить и выключить вручную
  const m = newProduct('wardrobe'); m.sections[0].knee = true; solve(m); assert.ok(build(m).parts.every((p) => !(p.key.startsWith('plinth') && p.box[0] < 100)));
  const s = presetSection('kneeDrawer'); assert.equal(s.knee, true); assert.equal(s.comps.length, 2); assert.ok(SECTION_PRESETS.knee.knee);
  assert.equal(migrate(JSON.parse(JSON.stringify(newProduct('vanity2')))).sections[1].knee, true, 'сохраняется в проекте');
});

test('строка отсеков каталога', () => {
  const C = (h, fill, fixed, o) => ({ h, fill, fixed, ...o }), { knee, comps } = parseSpec('K d200:!,^ D480/3 r1500:mirror o300:x2', C);
  assert.equal(knee, true);
  assert.deepEqual(comps.map((c) => [c.h, c.fill, c.front, c.fixed]), [[200, 'none', 'door', true], [480, 'drawers', 'drawer', false], [1500, 'rail', 'door', false], [300, 'none', 'open', false], [300, 'none', 'open', false]]);
  assert.equal(comps[1].drawers, 3); assert.deepEqual(comps[2].acc, ['mirror']); assert.equal(comps[0].split, true);
  assert.throws(() => parseSpec('x12', C));
});
