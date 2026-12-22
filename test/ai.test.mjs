// ИИ: схемы ответов и сборка модели / помещения из ответа (без сети).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DESCRIBE_SCHEMA, PHOTO_SCHEMA, CHECK_SCHEMA, COMPARE_SCHEMA, KINDS, ROOM_REFS, aiToModel, describeRequest, photoRequest, remarksToIssues, DESCRIBE_SYSTEM, PHOTO_SYSTEM } from '../src/ai.js';
import { PRODUCTS } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { buildRoom } from '../src/room.js';

// строгие схемы: у каждого объекта все поля обязательны и лишних нет (так требует structured outputs)
function strict(s, path = '') {
  if (s.type === 'object') {
    assert.equal(s.additionalProperties, false, path);
    assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort(), path);
    for (const [k, v] of Object.entries(s.properties)) strict(v, `${path}.${k}`);
  }
  if (s.type === 'array') strict(s.items, `${path}[]`);
}

test('схемы ответов строгие', () => {
  for (const s of [DESCRIBE_SCHEMA, PHOTO_SCHEMA, CHECK_SCHEMA, COMPARE_SCHEMA]) strict(s);
  assert.ok(KINDS.includes('wardrobe') && KINDS.includes('dining') && !KINDS.includes('free'));
  assert.ok(ROOM_REFS.includes('k:kitchenBase') && ROOM_REFS.includes('a:fridge'));
  assert.match(DESCRIBE_SYSTEM, /wardrobe \(/);
  assert.match(PHOTO_SYSTEM, /a:hood/);
});

test('фото изделия → модель (секции из ответа или из каталога)', () => {
  const m = aiToModel({ seen: 'шкаф', kind: 'wardrobe', asCatalog: false, name: '', W: 1600, H: 2400, D: 600, base: 'plinth', doors: 'hinged', notes: '',
    sections: [{ w: 800, leaves: 2, comps: [{ h: 400, fill: 'drawers', drawers: 2, front: 'drawer' }, { h: 1900, fill: 'rail', drawers: 0, front: 'door' }] },
      { w: 800, leaves: 2, comps: [{ h: 2300, fill: 'none', drawers: 0, front: 'door' }] }] });
  assert.equal(m.W, 1600); assert.equal(m.sections.length, 2);
  solve(m); const b = build(m); assert.ok(b.parts.length > 10);
  const c = aiToModel({ seen: '', kind: 'chest', asCatalog: true, name: 'Комод', W: 1000, H: 900, D: 450, base: 'legs', doors: 'hinged', sections: [], notes: '' });
  assert.equal(c.kind, 'chest'); assert.equal(c.W, 1000); assert.equal(c.name, 'Комод');
  const t = aiToModel({ seen: '', kind: 'dining', asCatalog: true, name: '', W: 1400, H: 750, D: 800, base: 'none', doors: 'hinged', sections: [], notes: '' });
  assert.equal(PRODUCTS[t.kind].type, 'table'); solve(t); assert.ok(build(t).parts.length);
  // мусор в ответе не ломает сборку
  const z = aiToModel({ kind: 'nope', W: -5, H: 'x', D: 1e9, sections: [{ w: 1, leaves: 9, comps: [{ h: 1, fill: '?', front: '?' }] }] });
  solve(z); assert.ok(build(z).parts.length);
  assert.match(describeRequest({ W: 1200, comment: 'кухня' }), /ширина 1200[\s\S]*кухня/);
});


test('замечания ИИ → пункты проверки', () => {
  const m = aiToModel({ kind: 'wardrobe', asCatalog: true, W: 1200, H: 2200, D: 580 }); solve(m); const b = build(m);
  const iss = remarksToIssues({ overall: '', remarks: [{ level: 'warn', text: 'Мелко', why: '', keys: [b.parts[0].key, 'nope'], fix: { field: 'D', value: 600, label: '' } }] }, m, b);
  assert.equal(iss[0].keys.length, 1); iss[0].fixes[0].apply(m); assert.equal(m.D, 600);
});

test('план квартиры → помещение: стороны плана → стены, отсчёт проёмов', async () => {
  const { planRooms, planToRoom, PLAN_SCHEMA } = await import('../src/ai.js');
  const { wallLen } = await import('../src/room.js');
  assert.equal(PLAN_SCHEMA.additionalProperties, false);
  const d = { seen: 'план', notes: '', rooms: [
    { name: 'Кухня-гостиная', roomType: 'kitchen', W: 4200, D: 3000, shape: 'rect', note: '',
      openings: [{ kind: 'window', side: 'top', from: 1000, w: 1500 }, { kind: 'door', side: 'bottom', from: 300, w: 800 },
        { kind: 'door', side: 'left', from: 200, w: 900 }, { kind: 'arch', side: 'right', from: 2500, w: 1000 }] },
    { name: 'Кладовка', roomType: 'hall', W: 400, D: 900, shape: 'rect', note: '', openings: [] }] };
  const rooms = planRooms(d);
  assert.equal(rooms.length, 1, 'слишком маленькое отброшено');
  const R = planToRoom(rooms[0], { H: 2800 });
  assert.deepEqual([R.room.W, R.room.D, R.room.H], [4200, 3000, 2800]);
  assert.equal(R.name, 'Кухня-гостиная');
  const o = Object.fromEntries(R.openings.map((x) => [x.wall, x]));
  assert.equal(o.b.u, 1000); assert.equal(o.b.y, 850);
  assert.equal(o.f.u, 4200 - 300 - 800, 'низ плана: стена f смотрит в обратную сторону');
  assert.equal(o.l.u, 3000 - 200 - 900, 'левая: отсчёт снизу');
  assert.equal(o.r.u, 2000, 'правая: проём не вылезает за стену (2500+1000 > 3000)');
  for (const x of R.openings) assert.ok(x.u >= 0 && x.u + x.w <= wallLen(R, x.wall));
});
