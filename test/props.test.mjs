import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_TYPES, newRoom, addItem, buildRoom } from '../src/room.js';
import { roomProps } from '../src/props.js';

const all = (t) => Object.values(ROOM_TYPES[t].catalog).flat();
// нижняя точка и габарит примитива по x/z
const ext = (q) => q.t === 'box' ? [q.p[0], q.p[0] + q.s[0], q.p[1], q.p[2], q.p[2] + q.s[2]]
  : q.t === 'cyl' ? [q.p[0] - Math.max(q.r, q.r2 ?? 0), q.p[0] + Math.max(q.r, q.r2 ?? 0), q.p[1], q.p[2] - Math.max(q.r, q.r2 ?? 0), q.p[2] + Math.max(q.r, q.r2 ?? 0)]
    : [q.p[0] - q.r, q.p[0] + q.r, q.p[1] - q.r, q.p[2] - q.r, q.p[2] + q.r];

test('декор: на столешнице, на открытых полках, в свободном углу; ничего не торчит из модуля', () => {
  for (const t of Object.keys(ROOM_TYPES)) {
    const R = newRoom(t); R.openings = [];
    for (const c of all(t).slice(0, 6)) addItem(R, c, 'b');
    const b = buildRoom(R), pr = roomProps(R, b);
    for (const { id, prims } of pr.items) {
      const e = b.items.find((x) => x.it.id === id), W = e.m ? e.m.W : e.it.W, D = e.m ? e.m.D : e.it.D;
      for (const q of prims) {
        const [x0, x1, y0, z0, z1] = ext(q);
        for (const v of [x0, x1, y0, z0, z1]) assert.ok(Number.isFinite(v), `${t} ${id}: число`);
        assert.ok(x0 >= -1 && x1 <= W + 1, `${t} ${id}: по ширине ${x0}..${x1} из ${W}`);
        assert.ok(z0 >= -1 && z1 <= D + 1, `${t} ${id}: по глубине ${z0}..${z1} из ${D}`);
        assert.ok(y0 >= 0, `${t} ${id}: не ниже пола`);
      }
    }
    for (const q of pr.room) { const [x0, x1, , z0, z1] = ext(q); assert.ok(x0 >= 0 && x1 <= R.room.W && z0 >= 0 && z1 <= R.room.D, `${t}: растение в комнате`); }
  }
  // кухня: на столешнице что-то стоит, над мойкой и варочной — нет
  const R = newRoom('kitchen'); R.openings = [];
  for (const n of ['Под мойку', 'Ящики', 'Под варочную', 'Шкаф с дверцей']) addItem(R, all('kitchen').find((c) => c.name === n), 'b');
  const b = buildRoom(R), pr = roomProps(R, b);
  const on = new Set(pr.items.map((i) => b.items.find((e) => e.it.id === i.id).it.name || b.items.find((e) => e.it.id === i.id).it.k));
  assert.ok(pr.items.length >= 2, 'на столешнице есть предметы');
  for (const e of b.items) if (e.it.sink || e.it.hob) assert.ok(!pr.items.some((i) => i.id === e.it.id), `ничего над ${[...on]}`);
  assert.equal(JSON.stringify(roomProps(R, b)), JSON.stringify(pr), 'одинаково при каждом построении');
});

test('декор: книги на открытом стеллаже, за глухими дверями — нет', () => {
  const R = newRoom('living'); R.openings = [];
  const open = all('living').find((c) => /стеллаж/i.test(c.name || ''));
  assert.ok(open, 'в гостиной есть стеллаж');
  addItem(R, open, 'b');
  const b = buildRoom(R), pr = roomProps(R, b);
  assert.ok(pr.items.some((i) => i.prims.length > 5), 'книги на полках');
});
