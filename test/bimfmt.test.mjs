// BIM-форматы: только самодельные данные (скачанные файлы производителей в репозиторий не кладём)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGdl, readGsm, readIfc, readDwg, readSkp, guessDims, dibToBmp, previewArea, groupsDims } from '../src/bimfmt.js';

// крошечная PNG-картинка 3×2 (только заголовок важен для размера)
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 3, 0, 0, 0, 2, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const cat = (...a) => { const out = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { out.set(x, p); p += x.length; } return out; };
const le32 = (v) => Uint8Array.from([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);

const GDL = `
MATERIAL "Fabric"
BLOCK 0.8, 0.6, 0.4
ADDZ 0.4
GOSUB 100
DEL 1
END
100:
  ROTZ 90
  MATERIAL "Metal - Black"
  BRICK 0.1, 0.1, 0.5
  DEL 1
RETURN
`;

test('GDL: BLOCK + подпрограмма, метры → мм, оси программы', () => {
  const r = runGdl(GDL);
  assert.equal(Object.keys(r.skipped).length, 0);
  assert.equal(r.groups.length, 2, 'два материала — две группы');
  const [W, H, D] = groupsDims(r.groups);
  assert.equal(Math.round(W), 900, 'ножка, повёрнутая на 90°, выступает на 0,1 м влево'); assert.equal(Math.round(H), 900, 'высота: 0,4 + 0,5 м'); assert.equal(Math.round(D), 600);
  assert.equal(r.groups[0].pos.length % 9, 0, 'треугольники');
});

test('GDL: IF, FOR и параметры A/B/ZZYZX', () => {
  const r = runGdl('FOR i = 1 TO 3\n ADDX A\n IF i = 2 THEN BLOCK A, B, ZZYZX\nNEXT i\nDEL TOP', { params: { a: 0.5, b: 0.3, zzyzx: 0.7 } });
  const [W, H, D] = groupsDims(r.groups);
  assert.deepEqual([W, H, D].map(Math.round), [500, 700, 300]);
});

test('GSM: разделы, 3D-скрипт и картинка', () => {
  const body = (sig, data) => cat(ascii(sig), ascii('WW'), Uint8Array.from([1, 0]), le32(16 + data.length), le32(1), data);
  const csd3 = body('CSD3', cat(Uint8Array.from([0xef, 0xbb, 0xbf]), ascii('BLOCK 1, 1, 1\n')));
  const ffig = body('FFIG', cat(ascii('image/png\0'), PNG));
  const dirAt = 128, dir = new Uint8Array(32), base = dirAt + 32;
  dir.set(ascii('CSD3'), 0); dir.set(le32(base), 4); dir.set(le32(csd3.length), 8);
  dir.set(ascii('FFIG'), 16); dir.set(le32(base + csd3.length), 20); dir.set(le32(ffig.length), 24);
  const head = new Uint8Array(dirAt); head.set(ascii('WW'));
  const r = readGsm(cat(head, dir, csd3, ffig));
  assert.deepEqual(groupsDims(r.groups).map(Math.round), [1000, 1000, 1000]);
  assert.equal(r.preview.mime, 'image/png');
  assert.equal(previewArea(r.preview), 6);
  assert.throws(() => readGsm(ascii('PK..')), /ArchiCAD/);
});

const IFC = `ISO-10303-21;
HEADER;FILE_DESCRIPTION((''),'2;1');FILE_NAME('','',(''),(''),'','','');FILE_SCHEMA(('IFC4'));ENDSEC;
DATA;
#1=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#2=IFCUNITASSIGNMENT((#1));
#3=IFCPROJECT('p',$,'Test',$,$,$,$,$,#2);
#10=IFCCARTESIANPOINT((0.,0.,0.));
#11=IFCAXIS2PLACEMENT3D(#10,$,$);
#12=IFCLOCALPLACEMENT($,#11);
#20=IFCCARTESIANPOINT((0.,0.));
#21=IFCAXIS2PLACEMENT2D(#20,$);
#22=IFCRECTANGLEPROFILEDEF(.AREA.,$,#21,1200.,600.);
#23=IFCDIRECTION((0.,0.,1.));
#24=IFCEXTRUDEDAREASOLID(#22,#11,#23,750.);
#30=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#11,$);
#31=IFCSHAPEREPRESENTATION(#30,'Body','SweptSolid',(#24));
#32=IFCPRODUCTDEFINITIONSHAPE($,$,(#31));
#33=IFCFURNITURE('f',$,'Desk \\X2\\0421\\X0\\',$,$,#12,#32,$,$);
ENDSEC;
END-ISO-10303-21;`;

test('IFC: вытянутый прямоугольник, мм, название', () => {
  const r = readIfc(IFC);
  assert.ok(r.groups.length);
  const d = groupsDims(r.groups).map(Math.round);
  assert.deepEqual(d, [1200, 750, 600], 'IFC: z вверх → у нас y вверх');
  assert.match(r.name, /Desk С/);
  assert.throws(() => readIfc('hello'), /IFC/);
});

test('DWG: версия и картинка из заголовка', () => {
  const at = 0x40, sentinel = new Uint8Array(16);
  const entry = cat(Uint8Array.from([6]), le32(at + 21 + 9), le32(PNG.length));
  const head = new Uint8Array(at); head.set(ascii('AC1018')); head.set(le32(at), 0x0d);
  const u8 = cat(head, sentinel, le32(9 + PNG.length), Uint8Array.from([1]), entry, PNG);
  const r = readDwg(u8);
  assert.equal(r.version, 'AutoCAD 2004'); assert.equal(r.proxy, true);
  assert.equal(r.preview.mime, 'image/png');
  assert.throws(() => readDwg(ascii('nothing here')), /AutoCAD/);
});

test('SKP: версия и картинка', () => {
  const head = new Uint8Array([0xff, 0xfe, 0xff, 0x0e, ...[...'SketchUp Model'].flatMap((c) => [c.charCodeAt(0), 0]), ...[...'{24.0.484}'].flatMap((c) => [c.charCodeAt(0), 0])]);
  const r = readSkp(cat(head, new Uint8Array(20), PNG, new Uint8Array(10)));
  assert.equal(r.version, 'SketchUp 2024');
  assert.equal(previewArea(r.preview), 6);
});

test('картинка DIB → BMP и примерные размеры по названию', () => {
  const dib = new Uint8Array(40 + 4 * 2 * 3); dib.set(le32(40)); dib.set(le32(4), 4); dib.set(le32(2), 8); dib[12] = 1; dib[14] = 24;
  const bmp = dibToBmp(dib);
  assert.equal(String.fromCharCode(bmp[0], bmp[1]), 'BM');
  assert.equal(previewArea({ mime: 'image/bmp', bytes: bmp }), 8);
  assert.deepEqual(guessDims('Alameda - sofá 3 piezas'), [2200, 850, 950]);
  assert.deepEqual(guessDims('Alameda - sofá rinconera'), [2600, 850, 2600]);
  assert.deepEqual(guessDims('Aperi easychair'), [800, 800, 800]);
  assert.deepEqual(guessDims('Framery One'), [1000, 2250, 1000]);
  assert.equal(guessDims('xyz'), null);
});
