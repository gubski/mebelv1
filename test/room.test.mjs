import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_TYPES, newRoom, addItem, buildRoom, checkRoom, itemBox, migrateRoom, wallLen, dimsOf } from '../src/room.js';
import { overlap } from '../src/rules.js';

const cat = (t, name) => Object.values(ROOM_TYPES[t].catalog).flat().find((c) => c.name === name || c.a === name || c.k === name);

test('помещения: каждый элемент каталога в пустой комнате строится без замечаний', () => {
  assert.ok(!('toilet' in ROOM_TYPES), 'туалетов нет');
  for (const [t, T] of Object.entries(ROOM_TYPES)) for (const c of Object.values(T.catalog).flat()) {
    const R = newRoom(t); R.openings = [];
    const { fits } = addItem(R, c, 'b');
    assert.ok(fits, `${t}: ${c.name || c.k || c.a} помещается`);
    const iss = checkRoom(R, buildRoom(R)).filter((i) => i.id !== 'no-sink' && !i.id.startsWith('hob-edge'));
    assert.deepEqual(iss.map((i) => i.text), [], `${t}: ${c.name || c.k || c.a}`);
  }
});

test('кухня: ряд у стены, общая столешница с вырезами, цоколь, без замечаний', () => {
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под мойку', 'dishwasher60', 'Ящики', 'Под варочную', 'Шкаф с дверцей']) addItem(R, cat('kitchen', n), 'b');
  const b = buildRoom(R);
  const us = R.items.map((x) => [x.u, x.u + dimsOf(x).W]);
  for (let i = 1; i < us.length; i++) assert.equal(us[i][0], us[i - 1][1], 'вплотную друг к другу');
  const tops = b.parts.filter((p) => p.mat === 'top');
  assert.equal(tops.length, 1, 'одна столешница на весь ряд');
  assert.equal(tops[0].L, 800 + 600 + 600 + 600 + 600);
  assert.match(JSON.stringify(tops[0]), /мойк/i);
  assert.ok(b.parts.some((p) => /цоколь/i.test(p.name)), 'цоколь');
  assert.ok(b.parts.some((p) => /посудомо/i.test(p.module) && /фасад/i.test(p.name)), 'фасад посудомойки');
  assert.equal(new Set(b.parts.map((p) => p.id)).size, b.parts.length, 'ключи деталей уникальны');
  assert.deepEqual(checkRoom(R, b).map((i) => i.text), []);
});

test('кухня: варочная у пенала и далеко от мойки — замечания', () => {
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под мойку', 'Ящики', 'Ящики', 'Пенал', 'Под варочную']) addItem(R, cat('kitchen', n), 'b');
  const iss = checkRoom(R, buildRoom(R)).map((i) => i.id);
  assert.ok(iss.some((i) => i.startsWith('hob-tall')), iss.join(','));
  assert.ok(iss.some((i) => i.startsWith('hob-sink')) === false, 'мойка далеко — это не «слишком близко»');
});

test('расстановка: не хватило стены — модуль идёт на соседнюю, оставляя проход', () => {
  const R = newRoom('kitchen'); R.openings = [];
  for (let i = 0; i < 6; i++) addItem(R, cat('kitchen', 'Ящики'), 'b');
  const { it } = addItem(R, cat('kitchen', 'fridge'), 'b');
  assert.notEqual(it.wall, 'b');
  const b = buildRoom(R);
  const all = b.items.map((e) => e.box);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.equal(overlap(all[i], all[j], 1), null, `${i}/${j}`);
  assert.deepEqual(checkRoom(R, b).filter((i) => i.id !== 'no-sink').map((i) => i.text), []);
});

test('расстановка: на всех четырёх стенах модуль внутри комнаты, лицом в комнату', () => {
  for (const w of ['b', 'l', 'r', 'f']) {
    const R = newRoom('living'); R.openings = [];
    const { it } = addItem(R, cat('living', 'chest'), w);
    const [x, y, z, W, H, D] = itemBox(R, it);
    assert.ok(x >= 0 && z >= 0 && x + W <= R.room.W + 0.5 && z + D <= R.room.D + 0.5 && y >= 0, `${w}: ${[x, z, W, D]}`);
    const touches = { b: z < 1, f: Math.abs(z + D - R.room.D) < 1, l: x < 1, r: Math.abs(x + W - R.room.W) < 1 }[w];
    assert.ok(touches, `${w} у своей стены`);
  }
});

test('проверки: наложение находится и исправляется кнопкой', () => {
  const R = newRoom('bedroom'); R.openings = [];
  const a = addItem(R, cat('bedroom', 'chest'), 'b').it;
  const c = addItem(R, cat('bedroom', 'chest'), 'b').it;
  c.u = a.u + 100;
  const iss = checkRoom(R, buildRoom(R));
  const ov = iss.find((i) => i.level === 'error');
  assert.ok(ov, 'наложение');
  ov.fixes[0].apply(R);
  assert.equal(checkRoom(R, buildRoom(R)).filter((i) => i.level === 'error').length, 0);
});

test('проверки: проём, потолок и стена', () => {
  const R = newRoom('hall');
  R.openings = [{ id: 'o1', wall: 'b', kind: 'door', u: 0, w: 900, y: 0, h: 2100 }];
  const { it } = addItem(R, cat('hall', 'shoeCab'), 'b');
  assert.ok(it.u >= 900, 'не ставим в дверь');
  it.u = 100;
  assert.ok(checkRoom(R, buildRoom(R)).some((i) => i.id.startsWith('op-')));
  it.u = wallLen(R, 'b') - 100;
  assert.ok(checkRoom(R, buildRoom(R)).some((i) => i.level === 'error'), 'вышел за стену');
});

test('сохранение: migrateRoom восстанавливает старые и неполные записи', () => {
  const R = newRoom('kitchen');
  addItem(R, cat('kitchen', 'Под мойку'), 'b');
  const back = migrateRoom(JSON.parse(JSON.stringify(R)));
  assert.equal(back.items.length, 1);
  assert.equal(buildRoom(back).parts.length, buildRoom(R).parts.length);
  const bare = migrateRoom({ roomType: 'office', items: [] });
  assert.ok(bare.room.W > 0 && bare.rules && bare.decor);
});

test('вытяжка встаёт над варочной', () => {
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под мойку', 'Ящики', 'Под варочную', 'Навесной']) addItem(R, cat('kitchen', n), 'b');
  const hob = R.items.find((x) => x.hob);
  const { it } = addItem(R, cat('kitchen', 'hood'), 'b');
  assert.equal(it.wall, hob.wall);
  assert.equal(it.u, hob.u);
  assert.equal(checkRoom(R, buildRoom(R)).filter((i) => i.id.startsWith('hob-up')).length, 0);
});

test('стоимость: ведомость количеств для помещения (листы, столешница, кромка, фурнитура)', async () => {
  const { billOfMaterials, billCSV } = await import('../src/costs.js');
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под мойку', 'Ящики', 'Под варочную']) addItem(R, cat('kitchen', n), 'b');
  const b = buildRoom(R);
  const bill = billOfMaterials(b.parts, b.hardware, R.rules);
  const g = Object.fromEntries(bill.map((x) => [x.group, x.rows]));
  assert.ok(g['Плитные материалы'].every((r) => r.qty >= 1 && r.unit === 'лист'));
  assert.equal(g['Столешница'][0].qty, 2, '800+600+600 мм = 2 м');
  assert.ok(g['Кромка'].length >= 1);
  assert.ok(g['Фурнитура'].some((r) => /мойк/i.test(r.name)));
  const csv = billCSV(bill, 'Кухня');
  assert.match(csv, /Цена за ед\./);
  assert.doesNotMatch(csv, /\d\.\d/, 'дробные — через запятую');
});

test('moveItem: тянем модуль в любую сторону — стена, свободно, высота, столкновения', async () => {
  const { newRoom, addItem, moveItem, placeOf, itemBox, ROOM_TYPES } = await import('../src/room.js');
  const R = newRoom('office');
  const c = Object.values(ROOM_TYPES.office.catalog).flat().find((x) => x.name === 'Шкаф книжный');
  const { it } = addItem(R, c, 'b');
  const D = itemBox(R, it)[5];
  // вдоль задней стены за край — упирается в 0
  let p = moveItem(R, it, { x: 100, z: D / 2 });
  assert.equal(p.wall, 'b'); assert.equal(p.u, 0);
  // к левой стене — переезжает на неё, поворот 90, внутри комнаты
  p = moveItem(R, it, { x: D / 2 + 50, z: 1500 });
  assert.equal(p.wall, 'l');
  Object.assign(it, p);
  assert.equal(placeOf(R, it).r, 90);
  const bx = itemBox(R, it);
  assert.ok(bx[0] >= 0 && bx[2] >= 0 && bx[2] + bx[5] <= R.room.D, 'внутри комнаты');
  // от стены дальше 20 см — стоит свободно, поворот сохраняется
  p = moveItem(R, it, { x: 1200, z: 1500 });
  assert.equal(p.wall, 'free'); assert.equal(p.rot, 90); assert.equal(p.cx, 1200);
  Object.assign(it, p);
  // вверх: можно поднять, но не выше потолка
  p = moveItem(R, it, { y: 300 });
  assert.equal(p.y, 300);
  p = moveItem(R, it, { y: 99999 });
  assert.equal(p.y + itemBox(R, it)[4], R.room.H);
  // свободный при столкновениях не выходит за стены; без столкновений — куда угодно
  p = moveItem(R, it, { x: -1000, z: 99999 });
  const b2 = itemBox(R, { ...it, ...p });
  assert.ok(b2[0] >= 0 && b2[2] + b2[5] <= R.room.D + 0.5);
  p = moveItem(R, it, { x: -1000, z: 1500 }, { collide: false, snap: false });
  assert.equal(p.cx, -1000);
  // второй модуль на месте первого — выталкивается вплотную; без столкновений встаёт внахлёст
  Object.assign(it, { wall: 'b', u: 0, y: 0 });
  const { it: it2 } = addItem(R, c, 'b');
  const W = itemBox(R, it)[3];
  p = moveItem(R, it2, { x: W / 2 + 100, z: D / 2 });
  const a = itemBox(R, it), b = itemBox(R, { ...it2, ...p });
  assert.ok(b[0] >= a[0] + a[3] - 0.5 || b[1] >= a[1] + a[4] - 0.5, 'не внахлёст');
  p = moveItem(R, it2, { x: W / 2 + 100, z: D / 2 }, { collide: false, snap: false });
  assert.equal(p.u, 100);
  R.rules.collide = false;
  assert.equal(moveItem(R, it2, { x: W / 2 + 100, z: D / 2 }, { snap: false }).u, 100, 'настройка комнаты');
});

test('варочная у края столешницы: замечание и исправление «поменять местами»', () => {
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под варочную', 'Ящики', 'Под мойку']) addItem(R, cat('kitchen', n), 'b');
  const hob = R.items.find((x) => x.hob);
  const sorted = R.items.filter((x) => x.wall === 'b').sort((a, b) => a.u - b.u);
  assert.equal(sorted[0], hob, 'варочная первая слева');
  const iss = checkRoom(R, buildRoom(R)).filter((i) => i.id.startsWith('hob-edge'));
  assert.equal(iss.length, 1, iss.map((i) => i.text).join('; '));
  assert.match(iss[0].text, /слева/);
  iss[0].fixes[0].apply(R);
  assert.equal(checkRoom(R, buildRoom(R)).filter((i) => i.id.startsWith('hob-edge')).length, 0, 'после обмена — с обеих сторон модули');
  const all = checkRoom(R, buildRoom(R)).filter((i) => i.id.startsWith('ov-'));
  assert.equal(all.length, 0, 'модули не заходят друг в друга');
});
