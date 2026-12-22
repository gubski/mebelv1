import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { bookCsv, bookFromTable, bookJson, csvRows, isArt, itemTitle, mergeRows, newBook, normBook, pageRows, searchBooks, toNum, xlsxRows } from '../src/hwbook.js';

test('артикул отличается от размера и обычного слова', () => {
  for (const a of ['71B3550', '760H5000S', 'T51.7601']) assert.ok(isArt(a), a);
  for (const a of ['500', 'Hinge', '16 mm', 'RAL 9006', '2024/2025']) assert.ok(!isArt(a), a);
});
test('числа с запятой и точкой', () => { assert.equal(toNum('1 234,50 ₽'), 1234.5); assert.equal(toNum('12.5'), 12.5); assert.equal(toNum('нет'), null); });
test('страница PDF: артикулы получают номер страницы', () => {
  const page = [[40, 780, 200, 'Test runners'], [40, 700, 60, 'Length'], [140, 700, 60, 'Part no.'], [40, 680, 40, '450 mm'], [140, 680, 60, '990X4500T'], [40, 660, 40, '500 mm'], [140, 660, 60, '990X5000T']];
  const it = mergeRows(pageRows(page, 7));
  assert.deepEqual(it.map((i) => i.art).sort(), ['990X4500T', '990X5000T']); assert.ok(it.every((i) => i.page === 7));
});
test('прайс CSV: шапка найдена сама, кавычки и запятые в цене', () => {
  const it = bookFromTable(csvRows('Прайс от поставщика;;\nАртикул;Наименование;Цена\n990X4500T;"Направляющая ""Т""; 450";1 250,50\n990X5000T;Направляющая 500;1300\n'));
  assert.equal(it.length, 2); assert.equal(it[0].price, 1250.5); assert.match(itemTitle(it[0]), /Направляющая "Т"; 450/);
});
test('прайс Excel', () => {
  const x = zipSync({ 'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="A" sheetId="1" r:id="r1"/></sheets></workbook>'),
    'xl/sharedStrings.xml': strToU8('<sst><si><t>Артикул</t></si><si><t>Название</t></si><si><t>Цена</t></si><si><t>990X4500T</t></si><si><t>Петля &amp; планка</t></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><v>99.5</v></c></row></sheetData></worksheet>') });
  const [i] = bookFromTable(xlsxRows(x)); assert.equal(i.art, '990X4500T'); assert.equal(i.name, 'Петля & планка'); assert.equal(i.price, 99.5);
});
test('каталог сохраняется, находится и выгружается', () => {
  const b = newBook('Мой', 'p.csv', [{ art: '990X4500T', name: 'Направляющая лёгкая', size: '450' }, { art: 'ZZ10', name: 'Ручка' }]);
  const back = normBook(JSON.parse(bookJson(b))); assert.equal(back.items.length, 2);
  back.id = 'b1';
  assert.equal(searchBooks([back], '990x45').total, 1); assert.equal(searchBooks([back], 'легкая 450').total, 1); assert.equal(searchBooks([back], 'ничего').total, 0);
  assert.equal(bookCsv(back).split('\r\n').length, 3); assert.equal(normBook({ format: 'другое' }), null);
});
