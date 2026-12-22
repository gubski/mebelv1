import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THINGS, THING_CATS, FIXED, APPL_THING, clampDim, thingBody, thingBox, thingFlat, thingColors, slotColor, primsBox, LIM } from '../src/things.js';
import { libAllItems, libCounts, libFind, libItem, libRow, normMine, catsOf, similar, slotPalette } from '../src/lib3d.js';
import { productPrims } from '../src/prodprims.js';
import { newRoom, addItem, itemBox, checkRoom, buildRoom, ROOM_TYPES, isFlat } from '../src/room.js';
import { lang } from '../src/i18n.js';

test('каждая модель строится: стоит в своих габаритах, материалы известны', () => {
  assert.ok(Object.keys(THINGS).length >= 250); assert.ok(THING_CATS.length >= 20);
  for (const [id, t] of Object.entries(THINGS)) {
    for (const k of [1, 0.8, 1.3]) {
      const [W, H, D] = t.s.map((v) => Math.round(v * k)), pr = thingBody(id, W, H, D).prims, b = thingBox(id, W, H, D);
      assert.ok(pr.length && b.every(Number.isFinite), `${id} ×${k}: числа`);
      const out = [-b[0], -b[1], -b[2], b[3] - W, b[4] - H, b[5] - D].map(Math.round);
      if (!/^bath/.test(id)) assert.ok(Math.max(...out) <= 55, `${id} ×${k}: вылезает из габарита ${out}`); // у ванн выше борта — смеситель
      for (const q of pr) assert.ok(t.k[q.m] || FIXED[q.m] || q.m === 'leaf2', `${id}: материал ${q.m}`);
    }
    // крайние размеры: тоже строится
    for (const lim of [LIM.min, LIM.max]) { const s = t.s.map((v, i) => clampDim(id, i, v * lim)); assert.ok(thingBox(id, ...s).every((v, i) => Number.isFinite(v) && (/^bath/.test(id) || (i < 3 ? v >= -80 * lim : v <= s[i - 3] + 80 * lim))), `${id} крайний ×${lim}: ${thingBox(id, ...s).map(Math.round)} из ${s}`); }
    assert.equal(clampDim(id, 0, 1), Math.round(t.s[0] * LIM.min)); assert.equal(clampDim(id, 0, 1e6), Math.round(t.s[0] * LIM.max)); assert.equal(clampDim(id, 1, 'abc'), t.s[1]);
    // чертёж сверху и спереди: в пределах габарита, цвет есть
    for (const v of ['top', 'front']) {
      const l = thingFlat(id, ...t.s, v); assert.ok(l.length && l.length <= 70, `${id} ${v}: ${l.length} фигур`);
      for (const q of l) assert.match(slotColor(thingColors(id, {}), q.m), /^#[0-9a-f]{3,8}$/i, `${id} ${q.m}`);
    }
  }
});

test('цвета: своё значение заменяет исходное, остальные части не меняются', () => {
  const a = thingColors('sofa3', {}), b = thingColors('sofa3', { fab: '#112233|linen' });
  assert.equal(b.fab.v, '#112233|linen'); for (const k of Object.keys(a)) if (k !== 'fab') assert.deepEqual(a[k], b[k]);
  for (const [, t] of Object.entries(THINGS)) for (const k of Object.values(t.k)) assert.ok(slotPalette(k[1]).length >= 5, `палитра ${k[1]}`);
});

test('каталог: все записи в разделах, поиск, строки помещения, похожие', () => {
  const all = libAllItems(), ids = new Set(all.map((e) => e.id)), n = libCounts();
  assert.equal(ids.size, all.length, 'id не повторяются'); assert.ok(all.length >= 360, `${all.length}`);
  assert.equal(catsOf(n).flatMap(([, l]) => l).reduce((s, c) => s + n.by[c], 0), all.length, 'ни одна запись не потеряна из разделов');
  assert.equal(new Set(Object.values(THINGS).map((t) => t.n)).size, Object.keys(THINGS).length, 'названия не повторяются');
  for (const q of ['диван', 'лампа', 'шкаф', 'фикус', 'холодильник', 'ковер', 'телевизор', 'ванна', 'стул', 'зеркало']) assert.ok(libFind({ q }).length, q);
  assert.deepEqual(libFind({ q: 'ковёр' }).map((e) => e.id), libFind({ q: 'ковер' }).map((e) => e.id)); assert.equal(libFind({ q: 'щщщ' }).length, 0);
  assert.ok(libFind({ q: 'диван' })[0].name.startsWith('Диван'));
  const r = libRow(libItem('t:sofa3'), { s: [2600, 830, 950], c: { fab: '#224466|linen' } });
  assert.equal(r.thing, 'sofa3'); assert.equal(r.W, 2600); assert.equal(r.c.fab, '#224466|linen');
  assert.ok(similar(libItem('t:sofa3'), 9).length === 9 && !similar(libItem('t:sofa3'), 9).some((e) => e.id === 't:sofa3'));
  for (const id of Object.values(APPL_THING)) assert.ok(!id || THINGS[id], id);
});

test('свои варианты: мусор из хранилища не проходит', () => {
  const o = normMine({ fav: ['t:sofa3', 5, null], mine: [{ id: 'a', thing: 'нет' }, { id: 'b', ref: 'sofa3', name: 'x', s: [1, 1e9, 900], c: { fab: '<script>' } }, 7] });
  assert.ok(o.fav.every((x) => typeof x === 'string')); assert.ok(o.mine.every((x) => THINGS[x.ref] || THINGS[x.thing])); assert.ok(!JSON.stringify(o).includes('<script'));
  assert.deepEqual(normMine(null), { fav: [], mine: [] }); assert.deepEqual(normMine({ fav: 'x', mine: {} }), { fav: [], mine: [] });
});

test('корпусная мебель в каталоге показана настоящими деталями', () => {
  for (const e of libAllItems().filter((x) => x.src === 'product')) {
    const { prims, size } = productPrims(e.ref, null), b = primsBox(prims);
    assert.ok(prims.length > 2 && b.every(Number.isFinite), e.ref); assert.ok(size.every((v) => v > 0), e.ref);
  }
});

test('каждая вещь ставится в помещение; одна в большой комнате — без замечаний', () => {
  const R = newRoom('living'); Object.assign(R.room, { W: 9000, D: 9000, H: 3000 }); R.openings = [];
  for (const id of Object.keys(THINGS)) {
    R.items = []; const { it, fits } = addItem(R, libRow(libItem(`t:${id}`)), 'b'), b = itemBox(R, it);
    assert.ok(fits, `${id}: место есть`);
    assert.ok(b[0] >= -1 && b[2] >= -1 && b[1] >= -1 && b[0] + b[3] <= 9001 && b[2] + b[5] <= 9001 && b[1] + b[4] <= 3001, `${id}: внутри комнаты ${b}`);
    assert.deepEqual(checkRoom(R, buildRoom(R)).map((x) => x.text), [], `${id}: замечаний нет`);
  }
});

test('шторы встают на окно, лампа — на тумбу, ковёр не мешает мебели, стул задвигается под стол', () => {
  const R = newRoom('bedroom'); R.openings = [{ id: 'w', kind: 'window', wall: 'b', u: 1400, w: 1200, y: 850, h: 1400 }]; R.items = [];
  const add = (id) => addItem(R, libRow(libItem(`t:${id}`)), 'b').it;
  const c = add('curtain'), bl = add('blindRoll'); assert.deepEqual([c.wall, c.u, c.W], ['b', 1100, 1800]); assert.deepEqual([bl.u, bl.W, bl.y, bl.H], [1400, 1200, 850, 1400]);
  const cab = add('cabFile'), l = add('tableLamp'), a = itemBox(R, cab), b = itemBox(R, l);
  assert.equal(b[1], a[1] + a[4], 'лампа стоит на тумбе'); assert.ok(b[0] >= a[0] && b[0] + b[3] <= a[0] + a[3]);
  assert.ok(isFlat(add('rugRound'))); add('bedSoft');
  R.items = [R.items.find((x) => x.thing === 'rugRound')];
  const t = add('tableWood'), ch = add('chairPad'); Object.assign(ch, { cx: t.cx, cz: t.cz + 300 });
  assert.deepEqual(checkRoom(R, buildRoom(R)).filter((x) => /заход/.test(x.text)).map((x) => x.text), []);
});

test('старая техника «для плана» нарисована вещами библиотеки', () => {
  for (const T of Object.values(ROOM_TYPES)) for (const c of Object.values(T.catalog).flat()) if (c.a && !/^dishwasher(45|60)$/.test(c.a)) assert.ok(THINGS[APPL_THING[c.a]], c.a);
  assert.equal(lang, 'ru');
});
