import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoomCommand as P, ROOM_EX, nameScore, bestBy } from '../src/roomcmd.js';
import { applyRoomCmd, insertBeside, findItem } from '../src/roomops.js';
import { newRoom, addItem, ROOM_TYPES, APPLIANCES, dimsOf, buildRoom, checkRoom, spanOf } from '../src/room.js';
import { PRODUCTS, DECORS } from '../src/model.js';
import { EN } from '../src/lang-en.js';

const rowsOf = (t) => [...Object.values(ROOM_TYPES[t].catalog).flat().map((c) => ({ c, name: c.name || PRODUCTS[c.k]?.name || APPLIANCES[c.a]?.name })),
  ...Object.entries(APPLIANCES).map(([k, a]) => ({ c: { a: k }, name: a.name })), ...Object.entries(PRODUCTS).filter(([, p]) => p.type !== 'free').map(([k, p]) => ({ c: { k, level: 'floor' }, name: p.name }))];
const run = (R, text, sel) => { const c = P(text); assert.ok(c, text); return applyRoomCmd(R, c, { sel, rows: rowsOf(R.roomType), decors: DECORS }); };

test('фразы разбираются', () => {
  assert.deepEqual(P('комната 4000 x 3000'), { t: 'room', W: 4000, D: 3000 });
  assert.deepEqual(P('потолок 2600'), { t: 'room', H: 2600 });
  assert.deepEqual(P('ширина комнаты 4200'), { t: 'room', W: 4200 });
  assert.deepEqual(P('Поставь посудомойку справа от мойки'), { t: 'add', q: 'посудомойку', W: null, wall: null, side: 'r', ref: 'мойки' });
  assert.deepEqual(P('добавь ящики 600 к левой стене'), { t: 'add', q: 'ящики', W: 600, wall: 'l', side: null, ref: null });
  assert.deepEqual(P('сдвинь мойку влево на 100'), { t: 'move', q: 'мойку', du: -100, dy: 0 });
  assert.deepEqual(P('подними навесной на 50 мм'), { t: 'move', q: 'навесной', du: 0, dy: 50 });
  assert.deepEqual(P('переставь пенал к правой стене'), { t: 'move', q: 'пенал', wall: 'r' });
  assert.deepEqual(P('ширина мойки 800'), { t: 'dim', k: 'W', v: 800, rel: 0, q: 'мойки' });
  assert.deepEqual(P('шире на 100'), { t: 'dim', k: 'W', v: 100, rel: 1, q: null });
  assert.deepEqual(P('удали'), { t: 'del', q: null });
  assert.deepEqual(P('открой двери'), { t: 'open', on: true });
  assert.deepEqual(P('открой мойку'), { t: 'edit', q: 'мойку' });
  assert.deepEqual(P('фасады дуб'), { t: 'color', who: 'front', q: 'дуб' });
  assert.deepEqual(P('put the dishwasher to the right of the sink'), { t: 'add', q: 'dishwasher', W: null, wall: null, side: 'r', ref: 'sink' });
  assert.deepEqual(P('move the sink left by 100'), { t: 'move', q: 'sink', du: -100, dy: 0 });
  assert.deepEqual(P('move the pantry to the right wall'), { t: 'move', q: 'pantry', wall: 'r' });
  assert.equal(P('сделай красиво'), null);
  for (const t of ROOM_EX) { assert.ok(P(t), t); const e = EN[t]; if (e) assert.equal(P(e)?.t, P(t).t, `${t} → ${e}`); }
});

test('имена находятся по словам', () => {
  const L = ['Посудомойка 60 (встраиваемая)', 'Под мойку', 'Холодильник', 'Пенал под холодильник', 'Ящики', 'Ящик и дверь'];
  const f = (q) => bestBy(q, L, (x) => [x]);
  assert.equal(f('мойку'), 'Под мойку');
  assert.equal(f('посудомойку'), L[0]);
  assert.equal(f('холодильник'), 'Холодильник');
  assert.equal(f('пенал под холодильник'), 'Пенал под холодильник');
  assert.equal(f('ящики'), 'Ящики');
  assert.equal(f('рояль'), null);
  assert.equal(nameScore('', ['а']), 0);
});

test('кухня собирается командами, рядом ставит вплотную и сдвигает соседей', () => {
  const R = newRoom('kitchen');
  const a = run(R, 'поставь мойку'); assert.ok(a.sel);
  const sink = R.items.find((x) => x.sink); assert.ok(sink);
  run(R, 'поставь ящики 600 справа от мойки');
  const d = R.items.at(-1);
  assert.equal(d.u, spanOf(sink)[1]);
  const dw = run(R, 'поставь посудомойку 60 справа от мойки');
  const w = R.items.find((x) => x.id === dw.sel);
  assert.equal(w.a, 'dishwasher60');
  assert.equal(w.u, spanOf(sink)[1]);
  assert.equal(d.u, spanOf(w)[1], 'ящики подвинулись');
  assert.equal(checkRoom(R, buildRoom(R)).filter((x) => x.level === 'error').length, 0);
  // места нет: 3600 − (800+600+600) = 1600
  run(R, 'добавь холодильник');
  const before = JSON.stringify(R.items.map((x) => x.u));
  assert.equal(insertBeside(R, { ...JSON.parse(JSON.stringify(d)), id: 'zz', m: { ...d.m, W: 2500 } }, sink, 'r'), false);
  assert.equal(JSON.stringify(R.items.map((x) => x.u)), before, 'неудача ничего не меняет');
});

test('сдвиг, размер, стена, удаление, цвет', () => {
  const R = newRoom('kitchen');
  addItem(R, ROOM_TYPES.kitchen.catalog['Нижние модули'].find((c) => c.sink));
  const it = R.items[0];
  assert.equal(run(R, 'сдвинь мойку вправо на 100').sel, it.id); assert.equal(it.u, 100);
  assert.ok(run(R, 'сдвинь влево на 5000', it.id).sel); assert.equal(it.u, 0);
  assert.ok(run(R, 'сдвинь влево на 50', it.id).err);
  run(R, 'ширина мойки 600'); assert.equal(dimsOf(it).W, 600);
  run(R, 'шире на 100', it.id); assert.equal(dimsOf(it).W, 700);
  run(R, 'переставь мойку к левой стене'); assert.equal(it.wall, 'l');
  run(R, 'поверни мойку'); assert.equal(it.wall, 'free'); assert.equal(it.rot, 180);
  run(R, 'фасады дуб'); assert.equal(it.m.decor.front, R.decor.front); assert.match(DECORS[R.decor.front].name, /[Дд]уб/);
  run(R, 'скопируй мойку'); assert.equal(R.items.length, 2);
  assert.ok(run(R, 'убери рояль').err); assert.ok(run(R, 'удали').err);
  run(R, 'убери мойку'); assert.equal(R.items.length, 1);
  assert.equal(findItem(R, 'мойку')?.sink, true);
  assert.ok(run(R, 'комната 40 x 30').err);
  run(R, 'комната 4000 x 3200'); assert.deepEqual([R.room.W, R.room.D], [4000, 3200]);
});
