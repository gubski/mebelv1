import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, guessUnit, guessCat, niceName, newEntry, filterLib, libAll, libPut, libDel } from '../src/library.js';
import { splitFinish, texName, LIB_TEX_NAMES } from '../src/model.js';
import { decorInfo } from '../src/rules.js';
import { newRoom, addItem, buildRoom, itemBox } from '../src/room.js';

test('библиотека: какие файлы что значат', () => {
  assert.equal(classify([{ name: 'chair.FBX' }]).kind, 'model');
  assert.equal(classify([{ name: 'a.obj' }, { name: 'a.mtl' }, { name: 'wood.jpg' }]).main, 'a.obj');
  assert.equal(classify([{ name: 'oak.jpg' }, { name: 'oak2.png' }]).kind, 'texture');
  const skp = classify([{ name: 'sofa.skp' }]);
  assert.equal(skp.kind, null); assert.match(skp.why, /SketchUp/);
  assert.equal(classify([{ name: 'x.docx' }]).kind, null);
});

test('библиотека: единицы, раздел, имя', () => {
  assert.equal(guessUnit(2.1), 1000, 'метры');
  assert.equal(guessUnit(120), 10, 'сантиметры');
  assert.equal(guessUnit(1800), 1, 'миллиметры');
  assert.equal(guessCat('Wardrobe_PAX'), 'Шкафы и стеллажи');
  assert.equal(guessCat('Стол обеденный'), 'Столы');
  assert.equal(guessCat('xyz'), 'Прочее');
  assert.equal(niceName('folder/IKEA_PAX-wardrobe.fbx'), 'IKEA PAX wardrobe');
});

test('библиотека: хранение и поиск', async () => {
  const a = newEntry({ name: 'Диван Б', cat: 'Диваны', maker: 'Фабрика', added: '2026-01-01' });
  const b = newEntry({ kind: 'texture', name: 'Орех скан', cat: 'Декор', added: '2026-02-01' });
  await libPut(a); await libPut(b);
  const all = await libAll();
  assert.equal(all.length, 2);
  assert.deepEqual(filterLib(all, { kind: 'texture' }).map((e) => e.id), [b.id]);
  assert.deepEqual(filterLib(all, { q: 'фабр' }).map((e) => e.id), [a.id]);
  assert.equal(filterLib(all)[0].id, b.id, 'новые сверху');
  await libDel(a.id);
  assert.equal((await libAll()).length, 1);
});

test('текстура из библиотеки в отделке: ключ lib:, имя', () => {
  assert.equal(splitFinish('#ffffff|lib:l1').t, 'lib:l1');
  assert.equal(splitFinish('white|nonsense').t, null);
  LIB_TEX_NAMES['lib:l1'] = 'Орех скан';
  assert.equal(texName('lib:l1'), 'Орех скан');
  assert.match(decorInfo('#ffffff|lib:l1').name, /орех скан/);
  assert.equal(decorInfo('#ffffff|lib:l1').texture, 'lib:l1');
  assert.match(decorInfo('#ffffff|lib:unknown').name, /библиотеки/);
});

test('модель из библиотеки в помещении: габариты, без деталей', () => {
  const R = newRoom('living');
  const { it } = addItem(R, { lib: 'l9', name: 'Стол', W: 1200.4, H: 760, D: 700 }, 'b');
  assert.equal(it.lib, 'l9'); assert.equal(it.W, 1200);
  const b = buildRoom(R);
  assert.equal(b.parts.filter((p) => p.item === it.id).length, 0, 'не изготавливается');
  assert.deepEqual(itemBox(R, it).slice(3), [1200, 760, 700]);
});
