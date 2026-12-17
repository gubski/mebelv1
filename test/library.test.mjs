import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, NO_MODELS, niceName, newEntry, filterLib, libAll, libPut, libDel } from '../src/library.js';
import { splitFinish, texName, LIB_TEX_NAMES } from '../src/model.js';
import { decorInfo } from '../src/rules.js';
import { newRoom, addItem, buildRoom, itemBox } from '../src/room.js';

test('библиотека: только цвета и текстуры, 3D-модели — понятный отказ', () => {
  assert.equal(classify([{ name: 'oak.jpg' }]).kind, 'texture');
  assert.equal(classify([{ name: 'oak.WEBP' }]).kind, 'texture');
  for (const n of ['chair.FBX', 'a.obj', 'sofa.skp', 'sofa.rfa', 'pod.max', 'chair.dwg', 'club.rvt', 'chair.gsm', 'house.ifc', 'materials.mat']) {
    const c = classify([{ name: n }]);
    assert.equal(c.kind, null, n); assert.equal(c.why, NO_MODELS, n);
  }
  assert.equal(classify([{ name: 'x.docx' }]).kind, null);
  assert.equal(niceName('folder/H3157_oak-scan.jpg'), 'H3157 oak scan');
});

test('библиотека: хранение и поиск', async () => {
  const a = newEntry({ name: 'Ткань букле', cat: 'Ткань', maker: 'Фабрика', added: '2026-01-01' });
  const b = newEntry({ name: 'Орех скан', cat: 'Декор', added: '2026-02-01' });
  const old = newEntry({ kind: 'model', name: 'Диван (старая модель)', added: '2026-03-01' });
  await libPut(a); await libPut(b); await libPut(old);
  const all = await libAll();
  assert.equal(all.length, 3);
  assert.equal(a.kind, 'texture');
  assert.deepEqual(filterLib(all).map((e) => e.id), [b.id, a.id], 'новые сверху, старые модели не показываются');
  assert.deepEqual(filterLib(all, { q: 'фабр' }).map((e) => e.id), [a.id]);
  assert.deepEqual(filterLib(all, { cat: 'Декор' }).map((e) => e.id), [b.id]);
  await libDel(a.id); await libDel(old.id);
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

test('старая модель из библиотеки в помещении (из прежних проектов): габариты, без деталей', () => {
  const R = newRoom('living');
  const { it } = addItem(R, { lib: 'l9', name: 'Стол', W: 1200.4, H: 760, D: 700 }, 'b');
  assert.equal(it.lib, 'l9'); assert.equal(it.W, 1200);
  const b = buildRoom(R);
  assert.equal(b.parts.filter((p) => p.item === it.id).length, 0, 'не изготавливается');
  assert.deepEqual(itemBox(R, it).slice(3), [1200, 760, 700]);
});

test('фото декоров EGGER: размер куска из имени и пропорций, код, кромки, свои декоры по фото', async () => {
  const { texMeta } = await import('../src/library.js');
  const { DECORS, BRAND_DECORS, linkDecorPhotos, effTex } = await import('../src/model.js');
  const { decorInfo } = await import('../src/rules.js');
  let t = texMeta('H1210_1300x2800_10DE_fur.jpg', 1500, 3231);
  assert.deepEqual([t.code, t.tile, t.src, t.name], ['H1210', [1300, 2800], 'name', 'H1210']);
  t = texMeta('H3157 ST12 Vicenza Oak.jpg', 1000, 2154);
  assert.deepEqual([t.tile, t.src, t.name], [[1300, 2800], 'board', 'H3157 ST12 Vicenza Oak']);
  t = texMeta('U702 TM - Cashmere Grey.jpg', 1000, 1414);
  assert.deepEqual([t.code, t.tile, t.name], ['U702', [297, 420], 'U702 TM Cashmere Grey']);
  t = texMeta('Q1180 RO Natural Halifax Oak.jpg', 2000, 176);
  assert.equal(t.cat, 'Кромка');
  t = texMeta('Q1384_400x430_Rapport_150dpi.jpg', 1000, 108);
  assert.equal(t.cat, 'Кромка');
  const n0 = BRAND_DECORS.length;
  const ents = [
    { id: 'a', kind: 'texture', name: 'H1210', src: 'name', avg: '#8a8580', cat: 'Декор', files: [{ name: 'H1210_1300x2800_10DE_fur.jpg' }] },
    { id: 'b', kind: 'texture', name: 'U702 TM Cashmere Grey', src: 'a3', avg: '#d0c8bc', cat: 'Декор', files: [] },
    { id: 'c', kind: 'texture', name: 'H3157 ST12 Vicenza Oak', src: 'board', avg: '#c9a77c', cat: 'Декор', files: [] },
    { id: 'd', kind: 'texture', name: 'Q1180 RO', cat: 'Кромка', files: [] },
  ];
  linkDecorPhotos(ents);
  assert.equal(BRAND_DECORS.length, n0 + 2);
  assert.match(DECORS.H1210.name, /^H1210 ST33/);
  assert.equal(effTex('H1210'), 'lib:a');
  assert.equal(DECORS.U702.color, '#d0c8bc'); assert.equal(effTex('U702'), null); // однотонный — только цвет
  assert.equal(effTex('H3157'), 'lib:c');
  assert.equal(decorInfo('U702').color, '#d0c8bc');
  linkDecorPhotos([]);
  assert.equal(BRAND_DECORS.length, n0); assert.equal(DECORS.H1210, undefined); assert.equal(effTex('H3157'), 'oak');
});
