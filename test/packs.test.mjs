import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptPacks, assetById, packModels, packMaterials, byCat, texKey, matOfKey, assetRow, assetY, PACK } from '../src/packs.js';
import { newRoom, addItem, buildRoom, checkRoom, placeOf } from '../src/room.js';
import { splitFinish, texName } from '../src/model.js';

const pack = {
  format: 'mebel3d-pack', id: 'cc0', name: 'Пакет', base: 'masset://cc0/', items: [
    { id: 'ph:chair', kind: 'model', name: 'Стул', cat: 'Стулья', place: 'floor', dims: [450, 820, 500], file: 'models/chair one.glb', thumb: 'thumbs/chair.webp' },
    { id: 'ph:lamp', kind: 'model', name: 'Люстра', cat: 'Свет', place: 'ceiling', dims: [500, 400, 500], file: 'models/lamp.glb' },
    { id: 'ph:mirror', kind: 'model', name: 'Зеркало', cat: 'Декор', place: 'wall', dims: [600, 900, 40], file: 'models/m.glb' },
    { id: 'acg:Marble012', kind: 'material', name: 'Мрамор 12', cat: 'Мрамор', tile: [1200, 1200], maps: { color: 'materials/m/color.jpg', normal: 'materials/m/normal.jpg' }, thumb: 'thumbs/m.webp' },
    { id: 'bad', kind: 'virus' },
    { id: 'ph:chair', kind: 'model', name: 'Дубль' },
  ],
};

test('пакеты: принимаются только понятные записи, адреса файлов кодируются', () => {
  acceptPacks([pack, { format: 'other', items: [{ id: 'x', kind: 'model' }] }]);
  assert.equal(PACK.list.length, 4);
  assert.equal(packModels().length, 3);
  assert.equal(packMaterials().length, 1);
  assert.equal(assetById('ph:chair').name, 'Стул', 'дубль не заменяет первую запись');
  assert.equal(assetById('ph:chair').fileUrl, 'masset://cc0/models/chair%20one.glb');
  assert.equal(assetById('acg:Marble012').mapUrls.normal, 'masset://cc0/materials/m/normal.jpg');
  assert.deepEqual(byCat(packModels()).map(([c]) => c), ['Стулья', 'Свет', 'Декор']);
  assert.equal(assetById('bad'), null);
});

test('пакеты: фотоматериал как отделка «#ffffff|pk:…»', () => {
  acceptPacks([pack]);
  const e = assetById('acg:Marble012');
  const v = `#ffffff|${texKey(e)}`;
  assert.deepEqual(splitFinish(v), { c: '#ffffff', t: 'pk:acg:Marble012' });
  assert.equal(matOfKey('pk:acg:Marble012'), e);
  assert.equal(matOfKey('oak'), null);
  assert.equal(texName('pk:acg:Marble012'), 'Мрамор 12');
});

test('пакеты: высота установки моделей', () => {
  assert.equal(assetY('floor', 800, 2700), 0);
  assert.equal(assetY('ceiling', 400, 2700), 2300);
  assert.equal(assetY('top', 300, 2700), 910);
  assert.equal(assetY('wall', 900, 2700), 1050);
});

test('пакеты: модели встают в помещение и не мешают проверкам', () => {
  acceptPacks([pack]);
  const R = newRoom('living'); R.openings = [];
  for (const id of ['ph:chair', 'ph:lamp', 'ph:mirror']) {
    const { it } = addItem(R, assetRow(assetById(id)), 'b');
    assert.equal(it.asset, id);
    const e = assetById(id);
    assert.deepEqual([it.W, it.H, it.D], e.dims);
    assert.ok(placeOf(R, it), 'есть место в комнате');
  }
  const lamp = R.items.find((x) => x.asset === 'ph:lamp');
  assert.equal(lamp.y, R.room.H - 400, 'люстра под потолком');
  const mirror = R.items.find((x) => x.asset === 'ph:mirror');
  assert.equal(mirror.wall, 'b', 'зеркало на стене');
  const b = buildRoom(R);
  assert.ok(Array.isArray(b.parts));
  const bad = checkRoom(R, b).filter((i) => i.level === 'error');
  assert.deepEqual(bad.map((i) => i.id), []);
  // проект помещения сохраняет только ссылку на модель
  const saved = JSON.parse(JSON.stringify(R));
  assert.equal(saved.items.find((x) => x.asset === 'ph:chair').asset, 'ph:chair');
  assert.ok(!JSON.stringify(saved).includes('masset://'), 'адресов файлов в проекте нет');
});

test('пакеты: английские названия', () => {
  acceptPacks([{ ...pack, items: [{ ...pack.items[0], en: 'Chair' }] }], { en: true });
  assert.equal(assetById('ph:chair').name, 'Chair');
  acceptPacks([pack]);
});

test('пакеты: фотоматериал на столешнице помещения', async () => {
  const { decorInfo } = await import('../src/rules.js');
  acceptPacks([pack]);
  assert.deepEqual(decorInfo('#ffffff|pk:acg:Marble012'), { key: '#ffffff|pk:acg:Marble012', name: 'Мрамор 12', color: '#ffffff', texture: 'pk:acg:Marble012' });
  const R = newRoom('kitchen'); R.openings = []; R.decor.top = '#ffffff|pk:acg:Marble012';
  const { ROOM_TYPES } = await import('../src/room.js');
  const base = Object.values(ROOM_TYPES.kitchen.catalog).flat().find((c) => c.level === 'floor' && c.k);
  addItem(R, base, 'b');
  const top = buildRoom(R).parts.find((p) => p.mat === 'top');
  assert.equal(top.texture, 'pk:acg:Marble012');
  assert.equal(top.decorName, 'Мрамор 12');
});

test('пакеты: несколько моделей подряд не ставятся друг в друга', () => {
  acceptPacks([pack]);
  const R = newRoom('living'); R.openings = []; R.items = [];
  for (let i = 0; i < 6; i++) addItem(R, assetRow(assetById('ph:chair')), 'b');
  addItem(R, assetRow(assetById('ph:lamp')), 'b');
  const ov = checkRoom(R, buildRoom(R)).filter((i) => i.id.startsWith('ov-'));
  assert.deepEqual(ov.map((i) => i.text), []);
  assert.equal(R.items.find((x) => x.asset === 'ph:lamp').cx, R.room.W / 2, 'люстра в центре — под ней стулья не мешают');
});
