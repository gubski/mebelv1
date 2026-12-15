import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, splitImport, guessUnit, guessCat, niceName, newEntry, filterLib, libAll, libPut, libDel } from '../src/library.js';
import { splitFinish, texName, LIB_TEX_NAMES } from '../src/model.js';
import { decorInfo } from '../src/rules.js';
import { newRoom, addItem, buildRoom, itemBox } from '../src/room.js';

test('библиотека: какие файлы что значат', () => {
  assert.equal(classify([{ name: 'chair.FBX' }]).kind, 'model');
  assert.equal(classify([{ name: 'a.obj' }, { name: 'a.mtl' }, { name: 'wood.jpg' }]).main, 'a.obj');
  assert.equal(classify([{ name: 'oak.jpg' }, { name: 'oak2.png' }]).kind, 'texture');
  // BIM: Revit, SketchUp, 3ds Max, AutoCAD — коробка с картинкой; IFC и ArchiCAD — настоящая форма
  for (const n of ['sofa.skp', 'sofa.rfa', 'pod.max', 'chair.dwg', 'club.rvt', 'chair.gsm', 'house.ifc']) assert.equal(classify([{ name: n }]).kind, 'model', n);
  const mat = classify([{ name: 'materials.mat' }]);
  assert.equal(mat.kind, null); assert.match(mat.why, /3ds Max/);
  // один предмет в нескольких форматах — один набор; четыре дивана .rfa — четыре записи
  assert.equal(splitImport([{ name: 'a.gsm' }, { name: 'a.rfa' }, { name: 'a_2D.dwg' }, { name: 'a_3D.dwg' }]).length, 1);
  assert.equal(splitImport([{ name: 'a.rfa' }, { name: 'b.rfa' }, { name: 'c.rfa' }, { name: 'd.rfa' }]).length, 4);
  assert.equal(splitImport([{ name: 'oak.jpg' }, { name: 'ash.jpg' }]).length, 2);
  assert.equal(splitImport([{ name: 'a.obj' }, { name: 'a.mtl' }, { name: 'wood.jpg' }]).length, 1);
  assert.equal(classify([{ name: 'x.docx' }]).kind, null);
});

test('библиотека: единицы, раздел, имя', () => {
  assert.equal(guessUnit(2.1), 1000, 'метры');
  assert.equal(guessUnit(120), 10, 'сантиметры');
  assert.equal(guessUnit(1800), 1, 'миллиметры');
  assert.equal(guessCat('Wardrobe_PAX'), 'Шкафы и стеллажи');
  assert.equal(guessCat('Стол обеденный'), 'Столы');
  assert.equal(guessCat('xyz'), 'Прочее');
  assert.equal(guessCat('Alameda - sofá 2 piezas'), 'Диваны');
  assert.equal(guessCat('Seating-LAMMHULTS-Aperi-Easychair'), 'Стулья и кресла');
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
