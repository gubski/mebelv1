import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, fromBasis, normalizeFree, exampleWardrobe } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { encodeTree, decodeTree, readB3D, writeB3D, b3dToParts, modelToB3D, placement, edgeMm, encodeRect, decodeContour, packSide, unpackSide } from '../src/basis.js';

const built = (m) => { if (m.type === 'free') normalizeFree(m); solve(m); return build(m); };
const sortBoxes = (bs) => bs.map((b) => b.map((v) => Math.round(v))).map(String).sort();

test('базис: дерево всех типов кодируется и читается без потерь', () => {
  const root = { n: 'Document', t: 0, v: null, c: [
    { n: 'B', t: 1, v: true, c: [] }, { n: 'C', t: 2, v: false, c: [] }, { n: 'Byte', t: 3, v: 200, c: [] },
    { n: 'Int', t: 4, v: -123456, c: [] }, { n: 'Dbl', t: 5, v: 0.1 + 0.2, c: [] }, { n: 'Str', t: 6, v: 'Фасад\rU705 \ud800', c: [] },
    { n: 'Bin', t: 7, v: new Uint8Array([1, 2, 255]), c: [] }, { n: 'Empty', t: 8, v: new Uint8Array(0), c: [] }, { n: 'Date', t: 9, v: 45000.5, c: [] },
    { n: null, t: 0, v: null, c: [{ n: 'Name', t: 6, v: 'без имени', c: [] }] },
  ] };
  const bytes = encodeTree(root);
  const back = decodeTree(bytes).root;
  assert.deepEqual(back, root);
  assert.deepEqual(encodeTree(back), bytes);
});

test('базис: расстановка как в файлах Базиса (бок, полка, фасад)', () => {
  // числа из настоящего файла Базиса: бок 18 мм, X=18, поворот −90° вокруг Y, контур 580 × 2616
  const S = Math.SQRT1_2;
  assert.deepEqual(placement([0, 0, 0, 18, 2616, 580], 'x'), { a: 580, b: 2616, T: 18, p: [18, 0, 0], q: [0, -S, 0, S] });
  assert.deepEqual(placement([18, 50, 0, 964, 18, 580], 'y').q, [-S, 0, 0, S]);
  assert.deepEqual(placement([18, 0, 561, 964, 50, 18], 'z'), { a: 964, b: 50, T: 18, p: [18, 0, 561], q: [0, 0, 0, 1] });
  assert.deepEqual(decodeContour(encodeRect(964, 50)).map((e) => [e.x1, e.y1, e.x2, e.y2]), [[0, 0, 964, 0], [964, 0, 964, 50], [964, 50, 0, 50], [0, 50, 0, 0]]);
  assert.deepEqual([edgeMm('U705 ST9 0,4/23'), edgeMm('0,8*23 орех'), edgeMm('2/23'), edgeMm('', 'Кромка ПВХ 1 мм')], [0.4, 0.8, 2, 1]);
});

test('базис: шкаф → .b3d → обратно: те же детали, размеры, кромки и двери', () => {
  const m = exampleWardrobe();
  const b = built(m);
  const file = modelToB3D(m, b, { cutRows: cutList(b.parts) });
  assert.equal(String.fromCharCode(...file.slice(0, 4)), 'BZ85');
  const r = b3dToParts(readB3D(file));
  assert.equal(r.name, m.name);
  assert.equal(r.parts.length, b.parts.length);
  assert.deepEqual(sortBoxes(r.parts.map((p) => p.box)), sortBoxes(b.parts.map((p) => p.box)));
  const edgeSum = (ps) => ps.reduce((a, p) => a + p.edges.filter(Boolean).length, 0);
  assert.equal(edgeSum(r.parts), edgeSum(b.parts));
  assert.equal(r.parts.filter((p) => p.mat === 'front').length, b.parts.filter((p) => p.mat === 'front').length);
  assert.ok(r.parts.every((p) => p.art), 'номер позиции у каждой детали');
  // заголовок: список материалов и картинка
  const { header } = readB3D(file);
  assert.ok(JSON.stringify(header).includes('ЛДСП'));
});

test('базис: из Базиса в «своё» и обратно — материалы, позиции и кромки сохраняются', () => {
  const m0 = newProduct('chest');
  const b0 = built(m0);
  const r1 = b3dToParts(readB3D(modelToB3D(m0, b0, { cutRows: cutList(b0.parts) })));
  const m1 = fromBasis(r1);
  const b1 = built(m1);
  assert.equal(b1.parts.length, b0.parts.length);
  assert.ok(b1.parts.every((p) => p.matName && p.decorName === p.matName));
  const r2 = b3dToParts(readB3D(modelToB3D(m1, b1)));
  assert.deepEqual(sortBoxes(r2.parts.map((p) => p.box)), sortBoxes(r1.parts.map((p) => p.box)));
  assert.deepEqual(r2.parts.map((p) => p.art).sort(), r1.parts.map((p) => p.art).sort());
  assert.deepEqual(r2.parts.map((p) => p.edges.join()).sort(), r1.parts.map((p) => p.edges.join()).sort());
  assert.equal(b1.hardware['Конфирмат (по стыкам)'], undefined, 'фурнитура из файла не задваивается');
});

test('базис: не тот файл — понятная ошибка', () => {
  assert.throws(() => readB3D(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])), /BZ85/);
  const bad = writeB3D({ header: { n: 'Header', t: 0, v: null, c: [] }, doc: { n: 'Document', t: 0, v: null, c: [] } });
  assert.throws(() => b3dToParts(readB3D(bad)), /нет модели/);
});

test('базис: паз под тонкую стенку и стык «на ус» не считаются ошибкой, сквозной проход — считается', async () => {
  const { check } = await import('../src/checks.js');
  const mk = (free) => { const m = newProduct('free', { empty: true }); m.free = free; normalizeFree(m); return m; };
  const side = { id: 'a', name: 'Бок', mat: 'body', ax: 'x', box: [0, 0, 0, 18, 700, 400], src: 'b3d' };
  const back = { id: 'b', name: 'Задняя стенка', mat: 'back', ax: 'z', box: [10, 0, 10, 400, 700, 3], src: 'b3d' };
  const errs = (m) => check(m, build(m)).filter((i) => i.level === 'error' && /free-ovl/.test(i.id));
  assert.equal(errs(mk([side, back])).length, 0, 'задняя стенка в пазу бока — норма');
  const through = { id: 'c', name: 'Полка', mat: 'body', ax: 'y', box: [-50, 300, 0, 200, 18, 400], src: 'b3d' };
  assert.equal(errs(mk([side, through])).length, 1, 'полка насквозь через бок — ошибка');
  const own = [{ ...side, src: undefined }, { ...back, src: undefined }];
  assert.equal(errs(mk(own)).length, 1, 'свои детали проверяются строго');
});

test('базис: двери уходят в группах «Фасад Лев./Пр.» и возвращаются дверями с теми же петлями; штанги — профилями', () => {
  const m = exampleWardrobe();
  const b = built(m);
  const r = b3dToParts(readB3D(modelToB3D(m, b, { cutRows: cutList(b.parts) })));
  const doors = b.parts.filter((p) => p.name === 'Дверь');
  assert.equal(r.report.doors, doors.length);
  const hinge = (ps) => ps.map((p) => `${p.box.map(Math.round).join()}:${p.hinge}`).sort();
  assert.deepEqual(hinge(r.parts.filter((p) => p.role === 'door')), hinge(doors));
  const rails = b.extras.filter((e) => e.type === 'rail');
  assert.equal(r.report.profiles, rails.length);
  assert.ok(Object.keys(r.hardware).some((k) => /Штанга/.test(k)));
  assert.ok(r.parts.some((p) => p.b3d.group.some((g) => /^Секция 1#/.test(g))), 'детали разложены по секциям');
});

test('базис: всё остальное из файла (фурнитура, смета) возвращается на место; переставленная деталь — со сдвигом', () => {
  // исходник «как из Базиса»: шкаф + фурнитура в виде объектов
  const m0 = exampleWardrobe(); const b0 = built(m0);
  const file0 = readB3D(modelToB3D(m0, b0, { cutRows: cutList(b0.parts) }));
  const model = file0.doc.c.find((c) => c.n === 'Model');
  const N = (n, t, v = null, c = []) => ({ n, t, v, c });
  const hwObj = N('Obj', 0, null, [N('Type', 4, 3001), N('Name', 6, 'Петля\r1'), N('ID', 4, 9001), N('Trans', 0, null, ['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz', 'Rw'].map((k, i) => N(k, 5, [100, 200, 300, 0, 0, 0, 1][i]))), N('FastID', 4, 12345)]);
  model.c.find((c) => c.n === 'Obj' && c.c.some((x) => x.n === 'Name' && x.v === 'Корпус')).c.find((c) => c.n === 'Objs').c.push(hwObj);
  file0.doc.c.find((c) => c.n === 'Estimate').v = new TextEncoder().encode('<Estimate><Materials><Material><Article>A1</Article></Material></Materials></Estimate>');
  const r = b3dToParts(file0);
  assert.equal(r.extras.length, 2 + 1, 'две штанги и петля');
  const side = unpackSide(packSide(r));
  const m = fromBasis(r); const b = built(m);
  // переставим одну полку на 64 мм вверх
  const sh = m.free.find((p) => p.ax === 'y' && p.name === 'Полка'); sh.box[1] += 64; const b2 = built(m);
  const r2 = b3dToParts(readB3D(modelToB3D(m, b2, { side })));
  assert.match(r2.estimate, /A1/);
  assert.equal(r2.extras.length, 3);
  assert.ok(r2.hardware['Петля'] === 1);
  const moved = r2.parts.find((p) => p.art === sh.art && Math.abs(p.box[1] - sh.box[1]) < 0.01);
  assert.ok(moved, 'полка на новом месте');
  assert.equal(r2.parts.length, r.parts.length);
});
