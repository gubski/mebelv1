import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPid, projectData, roomData, isRoomProject, fromProject, summaryOf, sortProjects, projList, projRead, projWrite, projDelete, whenText } from '../src/projects.js';
import { exampleWardrobe, newProduct } from '../src/model.js';
import { newRoom, addItem } from '../src/room.js';

test('проекты: в файле изделие, помещение и миниатюра; обратно — то же самое', () => {
  const m = exampleWardrobe(); m.pid = newPid(); m.name = 'Шкаф Иванову';
  const R = newRoom('kitchen'); addItem(R, { a: 'fridge', name: 'Холодильник', W: 600, H: 2000, D: 650 }, 'b');
  const d = projectData(m, R, { thumb: 'data:image/jpeg;base64,AA', side: 'QUJD', saved: 5 });
  assert.equal(d.pid, m.pid); assert.equal(d.room.items.length, R.items.length); assert.equal(d.b3dSide, 'QUJD'); assert.equal(d.saved, 5);
  const r = fromProject(JSON.parse(JSON.stringify(d)));
  assert.equal(r.m.name, 'Шкаф Иванову'); assert.equal(r.m.pid, m.pid); assert.equal(r.m.W, m.W);
  assert.equal(r.RM.items.length, R.items.length); assert.equal(r.side, 'QUJD'); assert.equal(r.thumb, 'data:image/jpeg;base64,AA');
  assert.equal(r.m.room, undefined); assert.equal(r.m.thumb, undefined); // служебное не попадает в изделие
  // старый файл «Сохранить проект» (просто изделие) тоже открывается
  const old = fromProject(JSON.parse(JSON.stringify(exampleWardrobe())));
  assert.equal(old.RM, null); assert.equal(old.m.pid, undefined);
  assert.throws(() => fromProject({ hello: 1 }));
  const s = summaryOf(d);
  assert.equal(s.room.items, R.items.length); assert.equal(s.W, m.W); assert.equal(s.side, true);
});

test('проекты: запись, список, чтение, удаление (память вместо диска)', async () => {
  const a = newProduct('desk', {}); a.pid = newPid(); a.name = 'Стол';
  const b = exampleWardrobe(); b.pid = newPid(); b.name = 'Шкаф';
  await projWrite(projectData(a, null, { saved: 100 }));
  await projWrite(projectData(b, null, { saved: 200 }));
  let list = await projList();
  assert.deepEqual(sortProjects(list).map((p) => p.name), ['Шкаф', 'Стол']);
  assert.deepEqual(sortProjects(list, 'сто').map((p) => p.name), ['Стол']);
  a.name = 'Стол письменный';
  await projWrite(projectData(a, null, { saved: 300 })); // тот же номер — та же запись
  list = await projList();
  assert.equal(list.length, 2);
  assert.equal((await projRead(a.pid)).name, 'Стол письменный');
  await projDelete(b.pid);
  assert.deepEqual((await projList()).map((p) => p.name), ['Стол письменный']);
  await assert.rejects(() => projRead(b.pid));
  await assert.rejects(() => projWrite({ name: 'без номера' }));
});

test('проекты: дата словами', () => {
  const now = new Date(2026, 11, 15, 18, 0).getTime();
  assert.match(whenText(new Date(2026, 11, 15, 9, 5).getTime(), now), /^сегодня, 09:05$/);
  assert.match(whenText(new Date(2026, 11, 14, 23, 59).getTime(), now), /^вчера, 23:59$/);
  assert.match(whenText(new Date(2026, 10, 3, 12).getTime(), now), /3 ноября/);
  assert.match(whenText(new Date(2025, 10, 3, 12).getTime(), now), /2025/);
  assert.equal(whenText(0), '');
});

test('проекты: помещение — отдельный проект, изделие в нём не хранится', async () => {
  const R = newRoom('kitchen'); R.pid = newPid(); R.name = 'Кухня Петровых';
  addItem(R, { a: 'fridge', name: 'Холодильник', W: 600, H: 2000, D: 650 }, 'b');
  const d = roomData(R, { thumb: 'data:x', saved: 7 });
  assert.ok(isRoomProject(d)); assert.equal(d.rules, undefined); assert.equal(d.pid, R.pid); assert.equal(d.name, 'Кухня Петровых');
  const r = fromProject(JSON.parse(JSON.stringify(d)));
  assert.equal(r.m, null); assert.equal(r.RM.pid, R.pid); assert.equal(r.RM.items.length, R.items.length); assert.equal(r.thumb, 'data:x');
  const s = summaryOf(d);
  assert.equal(s.project, 'room'); assert.equal(s.room.items, R.items.length); assert.equal(s.kind, undefined);
  // изделие и помещение лежат рядом в одном списке, но это разные записи
  const m = exampleWardrobe(); m.pid = newPid();
  await projWrite(projectData(m, null, { saved: 8 }));
  await projWrite(d);
  const list = await projList();
  assert.ok(list.some((p) => p.pid === R.pid && p.project === 'room'));
  assert.ok(list.some((p) => p.pid === m.pid && !p.project && !p.room));
  assert.ok(isRoomProject(await projRead(R.pid)));
  assert.throws(() => fromProject({ project: 'room', room: { type: 'cabinet' } }));
});
