// Кухни: угловые модули, столешница с вырезами, набор, стяжки, Gola, зазор у техники.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_TYPES, addItem, buildRoom, checkRoom, newRoom } from '../src/room.js';
import { PRODUCTS, newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { sourceOf } from '../src/cfg.js';
import { applySet, kitOf, ownOf, planSet } from '../src/roomset.js';
import { TIE } from '../src/kitchen.js';

const cat = Object.values(ROOM_TYPES.kitchen.catalog).flat(), row = (n) => cat.find((c) => c.name === n || c.a === n);
const near = (a, b, d = 1) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
function kitchen(kind, side) {
  const R = newRoom('kitchen', { W: 3000, D: 2600 }), put = (n, w, W) => addItem(R, { ...row(n), ...(W ? { W } : {}) }, w).it;
  put(kind, 'b'); put('Под мойку', 'b', 800); put('dishwasher60', 'b'); put('Ящики', 'b', 700); put('Под духовку', side, 600); put('Шкаф с дверцей', side, 500);
  return { R, b: buildRoom(R) };
}

test('угловые изделия чистые при любом крепеже и с любой стороны', () => {
  const ks = Object.keys(PRODUCTS).filter((k) => PRODUCTS[k].type === 'corner'); assert.ok(ks.length >= 6);
  for (const k of ks) for (const j of ['confirmat', 'cam', 'mix']) for (const side of ['l', 'r']) {
    const m = newProduct(k); m.rules.joint = j; m.corner.side = side; solve(m); assert.deepEqual(check(m, build(m)).map((i) => i.text), [], `${k} ${j} ${side}`);
  }
});

test('Г-образная кухня: столешницы, вырез мойки, цоколь, фасады на одной высоте', () => {
  const { R, b } = kitchen('Угловой', 'l'), own = b.parts.filter((p) => !p.item), tops = own.filter((p) => p.mat === 'top' && p.L > 1000).sort((a, c) => c.L - a.L);
  near(tops[0].L, 3000); near(tops[0].Wd, 600); near(tops[1].L, 1400); near(tops[1].Wd, 600);
  const h = tops[0].outlineHoles[0], x = h.map((q) => q[0]), y = h.map((q) => q[1]); near(Math.max(...x) - Math.min(...x), 560); near(Math.max(...y) - Math.min(...y), 490); near((Math.max(...x) + Math.min(...x)) / 2, 1300);
  const pl = own.filter((p) => /^Цоколь/.test(p.name)).map((p) => p.L).sort((a, c) => c - a); near(pl[0], 2506); near(pl[1], 1490);
  const f = b.parts.filter((p) => p.mat === 'front' && p.name !== 'Планка доборная' && !p.tilt).map((p) => p.box[1] + p.box[4]); near(Math.max(...f), 810.5, 0.1);
  assert.deepEqual(checkRoom(R, b).map((i) => i.text), []);
  assert.ok(Object.keys(b.hardware).some((x) => x.startsWith(TIE.name)));
});

test('диагональный и глухой углы, левый и правый: нет наложений', () => {
  for (const k of ['Угловой диагональный', 'Угловой глухой', 'Угловой']) for (const s of ['l', 'r']) { const { R, b } = kitchen(k, s); assert.deepEqual(checkRoom(R, b).filter((i) => !/^hob-edge/.test(i.id)).map((i) => i.id), [], `${k} ${s}`); }
});

test('общий размер набора: меняет всех, кроме заданных вручную; новые модули наследуют', () => {
  const R = newRoom('kitchen', { W: 3600, D: 2600 }); for (const n of ['Угловой', 'Под мойку', 'Ящики']) addItem(R, row(n), 'b');
  const m1 = R.items[1].m; m1.who = { H: 'user' }; m1.H = 700;
  const plan = planSet(R, 'kitchen', 'baseH', 900); assert.ok(plan); applySet(R, 'kitchen', 'baseH', 900);
  assert.equal(kitOf(R).baseH, 900); assert.equal(R.items[0].m.H, 862); assert.equal(R.items[2].m.H, 862); assert.equal(m1.H, 700); assert.equal(ownOf(R, 'kitchen').length, 1);
  assert.equal(addItem(R, row('Ящики'), 'b').it.m.H, 862); assert.equal(sourceOf(R.items[0].m, 'H').k, 'inherit');
});

test('Gola: вырезы под профиль во всех кухонных модулях без замечаний', () => {
  for (const k of Object.keys(PRODUCTS).filter((x) => /^Кухня/.test(PRODUCTS[x].cat || ''))) { const m = newProduct(k); m.style.handle = 'gola'; solve(m); assert.deepEqual(check(m, build(m)).map((i) => i.text), [], k); }
});

test('за встроенной техникой остаётся воздух', () => {
  const m = newProduct('ovenTall'); solve(m); const b = build(m); assert.equal(m.rules.ventGap ?? 50, 50); assert.ok(b.parts.some((p) => /зазор 50 мм/i.test(p.note || '')));
});
