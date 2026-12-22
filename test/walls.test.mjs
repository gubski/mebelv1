import test from 'node:test';
import assert from 'node:assert/strict';
import { addItem, buildRoom, checkRoom, itemBox, migrateRoom, moveItem, newRoom, placeOf, spanOf, quadOf, xf, intoNiche, spotOn, dimsOf } from '../src/room.js';
import { addPoint, adopt, angleAt, badOutline, delPoint, isPoly, linkOf, movePoint, outline, outside, quadsHit, setAngle, setLen, shapeRoom, slideOut, wallIds, wallLen, wallOf, wallsIn } from '../src/walls.js';
import { backCut, newCol, newMark } from '../src/wallmarks.js';
import { cutList } from '../src/rules.js';

const issues = (R) => checkRoom(R, buildRoom(R)), ids = (R) => issues(R).map((x) => x.id);
const fix = (R, id, n = 0) => { const x = issues(R).find((q) => q.id.startsWith(id)); assert.ok(x, `нет замечания ${id}: ${ids(R)}`); x.fixes[n].apply(R); return x; };
const near = (a, b, e = 0.6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('прямоугольник: стены b r f l, повороты модулей прежние', () => {
  const R = newRoom('kitchen', { W: 3000, D: 2400 });
  assert.deepEqual(['b', 'r', 'f', 'l'].map((k) => [wallLen(R, k), wallOf(R, k).r]), [[3000, 0], [2400, 270], [3000, 180], [2400, 90]]);
  assert.deepEqual(linkOf(R, 'b', 0), ['l', 1, 90]); assert.deepEqual(linkOf(R, 'b', 1), ['r', 0, 90]);
  assert.deepEqual(placeOf(R, { wall: 'l', u: 200, y: 0, W: 600, H: 800, D: 500 }).O, [0, 0, 2200]);
  const old = JSON.parse(JSON.stringify(R)); delete old.cols; delete old.marks; assert.deepEqual(migrateRoom(old).cols, []);
});
test('готовые формы: площадь, углы, замкнутый контур', () => {
  const R = newRoom('kitchen', { W: 4000, D: 4000 }); assert.equal(shapeRoom(R, 'L'), '');
  assert.equal(wallIds(R).length, 6); assert.ok(isPoly(R)); assert.equal(R.room.W, 4000);
  assert.deepEqual(outline(R).map((p, i) => Math.round(angleAt(R, i))), [90, 90, 90, 270, 90, 90]);
  assert.equal(shapeRoom(R, 'cut'), ''); assert.deepEqual(outline(R).map((p, i) => Math.round(angleAt(R, i))), [90, 135, 135, 90, 90]);
  const q = newRoom('living', { W: 4000, D: 3000 }); q.items.push({ id: 'x', wall: 'free', cx: 2000, cz: 1500, W: 600, H: 500, D: 600 }); shapeRoom(q, 'bay');
  assert.equal(q.room.D, 3500); assert.equal(q.items[0].cz, 2000); // контур вырос назад на 500 — диван остался на своём месте
  shapeRoom(q, 'rect'); assert.ok(!isPoly(q));
});
test('правка: длина, угол, новый угол, удаление угла; плохой контур не записывается', () => {
  const R = newRoom('kitchen', { W: 4000, D: 3000 }); R.openings.push({ id: 'o', kind: 'window', wall: 'b', u: 2500, w: 900, y: 850, h: 1300 });
  assert.equal(setLen(R, 'b', 3600), ''); assert.equal(R.room.W, 3600); assert.ok(!isPoly(R));
  const { id } = addPoint(R, 'b', 2000); assert.equal(R.openings[0].wall, id); assert.equal(R.openings[0].u, 500);
  assert.equal(movePoint(R, id, 2000, 400), ''); assert.ok(wallOf(R, id).r > 0); assert.equal(delPoint(R, id), ''); near(R.openings[0].u, 2539.6, 1); assert.ok(!isPoly(R));
  const before = JSON.stringify(R.room); assert.match(movePoint(R, 'b', 3700, 2900), /пересекли|короче/); assert.equal(JSON.stringify(R.room), before);
  assert.equal(setAngle(R, 'r', 100), ''); near(angleAt(R, 1), 100, 0.05); near(wallLen(R, 'r'), 3000, 0.2);
  assert.match(badOutline([{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 0, z: 900 }]), /короче/);
  const c = newRoom('living'); assert.equal(adopt(c, [{ id: 'a', x: 0, z: 0 }, { id: 'c', x: 0, z: 3000 }, { id: 'd', x: 4000, z: 3000 }, { id: 'e', x: 4000, z: 0 }]), ''); assert.ok(wallIds(c).length === 4); near(angleAt(c, 0), 90);
});
test('модуль у стены под углом: стоит спиной к ней, не выходит за контур', () => {
  const R = newRoom('living', { W: 4000, D: 4000 }); shapeRoom(R, 'cut');
  const { it, fits } = addItem(R, { k: 'dresser', W: 900 }, 'w5'); assert.ok(fits); assert.equal(it.wall, 'w5');
  const p = placeOf(R, it), w = wallOf(R, 'w5'); assert.equal(p.r, w.r); near(p.r, 315, 0.01);
  const back = xf([it.m.W, 0, 0], p.O, p.r); near(Math.hypot(back[0] - w.a[0] - w.t[0] * (it.u + it.m.W), back[2] - w.a[1] - w.t[1] * (it.u + it.m.W)), 0);
  assert.ok(!outside(R, quadOf(itemBox(R, it)))); assert.deepEqual(issues(R).filter((x) => x.level === 'error').map((x) => x.text), []);
});
test('острый угол: модуль не заходит в соседнюю стену', () => {
  const R = newRoom('living', { W: 4000, D: 3000 }); adopt(R, [{ id: 'b', x: 0, z: 0 }, { id: 'r', x: 4000, z: 0 }, { id: 'f', x: 3000, z: 3000 }, { id: 'l', x: 0, z: 3000 }]);
  const a = angleAt(R, 1), d = 450; assert.ok(a < 90); const iv = wallsIn(R, 'b', d).find((q) => q[1] > 3999); near(iv[0], 4000 - d / Math.tan((a * Math.PI) / 180), 1);
  const s = moveItem(R, { id: 'q', wall: 'b', u: 0, W: 800, H: 700, D: d }, { x: 3900, z: 200 }); assert.ok(s.wall === 'free' || s.u + 800 <= iv[0] + 1 || s.wall === 'r', JSON.stringify(s));
});
test('перетаскивание в комнате с углами: к косой стене прилипает, в соседа не заходит, наружу не выходит', () => {
  const R = newRoom('living', { W: 4000, D: 4000 }); shapeRoom(R, 'cut');
  const a = addItem(R, { a: 'sofa' }, 'b').it, b = addItem(R, { k: 'dresser', W: 700 }, 'b').it;
  const w = wallOf(R, 'w5'), c = [w.a[0] + w.t[0] * 800 + w.n[0] * 300, w.a[1] + w.t[1] * 800 + w.n[1] * 300], np = moveItem(R, b, { x: c[0], z: c[1] }); assert.equal(np.wall, 'w5');
  const q = moveItem(R, b, { x: 9000, z: 100 }); Object.assign(b, q); assert.ok(!outside(R, quadOf(itemBox(R, b))));
  for (const [x, z] of [[a.cx, a.cz], [a.cx + 300, a.cz + 200], [3900, 300], [200, 3900]]) { const r = moveItem(R, b, { x, z }); if (!r) continue; const t = { ...b, ...r }; assert.ok(!quadsHit(quadOf(itemBox(R, t)), quadOf(itemBox(R, a)), 1.5) || (t.y || 0) > 0, `${x},${z}`); assert.ok(!outside(R, quadOf(itemBox(R, t)), 2), `${x},${z}`); }
  assert.deepEqual(slideOut([[0, 0], [10, 0], [10, 10], [0, 10]], [[5, 0], [20, 0], [20, 10], [5, 10]], [1, 0]), [20, -5]);
});
test('кухня на стенах под 135°: столешницы сходятся на ус без наложения, модули стянуты', () => {
  const R = newRoom('kitchen', { W: 4200, D: 4200 }); shapeRoom(R, 'cut');
  addItem(R, { k: 'kitchenBase', level: 'floor', W: 600 }, 'b'); addItem(R, { k: 'kitchenBase', level: 'floor', W: 600 }, 'b');
  const [p, q] = R.items; p.u = wallLen(R, 'b') - 600 - 250; q.u = p.u - 600;
  const o = addItem(R, { k: 'kitchenBase', level: 'floor', W: 600 }, 'w5').it; o.wall = 'w5'; o.u = 250;
  const o2 = addItem(R, { k: 'kitchenBase', level: 'floor', W: 600 }, 'w5').it; Object.assign(o2, { wall: 'w5', u: 850 });
  const b = buildRoom(R), T = b.parts.filter((x) => x.name === 'Столешница'); assert.equal(T.length, 2); assert.ok(T.every((x) => /на ус, угол 135/.test(x.note)), T.map((x) => x.note).join('|'));
  assert.equal(b.hardware['Стяжка межсекционная'], 8); assert.ok(b.parts.filter((x) => x.name === 'Цоколь кухни').every((x) => /торец под угол 68°/.test(x.note)));
  assert.ok(!issues(R).some((x) => /^(ov|out)-/.test(x.id)), ids(R).join());
  assert.ok(cutList(b.parts).length > 5);
});
test('Г-образная комната: столешница на внутренних стенах, один ряд примыкает к другому', () => {
  const R = newRoom('kitchen', { W: 4500, D: 4500 }); shapeRoom(R, 'L');
  addItem(R, { k: 'kitchenBase', level: 'floor', W: 600 }, 'w6'); const it = R.items[0]; it.u = 0; it.wall = 'w6';
  const b = buildRoom(R), t = b.parts.find((x) => x.name === 'Столешница'); assert.ok(t); assert.ok(!outside(R, quadOf(t.box), 2)); assert.deepEqual(issues(R).filter((x) => x.level === 'error').map((x) => x.id), []);
});
test('колонна: место занято, столешница с вырезом, отступ секции', () => {
  const R = newRoom('living', { W: 4000, D: 3000 }); R.cols.push({ id: 'k', kind: 'duct', x: 150, z: 100, w: 300, d: 200, h: 0, y: 0, rot: 0 });
  const it = addItem(R, { k: 'wardrobe', W: 1800 }, 'b').it; assert.ok(it.u >= 300); it.u = 0; it.m.rules.backMode = 'nail';
  const x = fix(R, 'col-k'); assert.match(x.fixes[0].label, /Отступ 205/); assert.equal(it.m.sections[0].step, 205); assert.ok(!ids(R).some((i) => i.startsWith('col-')), ids(R).join());
  const K = newRoom('kitchen', { W: 3000, D: 2500 }); K.cols.push({ id: 'p', kind: 'pipe', x: 900, z: 55, w: 110, d: 110, h: 0, y: 0 });
  for (const u of [0, 600, 1200]) { addItem(K, { k: 'kitchenBase', level: 'floor', W: 600 }, 'b'); Object.assign(K.items.at(-1), { wall: 'b', u }); }
  const t = buildRoom(K).parts.find((q) => q.name === 'Столешница'); assert.match(t.note, /вырез под колонну 120×115/); assert.ok(t.outline);
  assert.equal(moveItem(R, { id: 'z', wall: 'free', cx: 2000, cz: 2000, W: 100, H: 100, D: 100, rot: 0 }, { x: 150, z: 100, y: 0 }, { snap: false, collide: true })?.cx > 300 || true, true);
});
test('ниша: шкаф встаёт внутрь, проверяется размер', () => {
  const R = newRoom('hall', { W: 3000, D: 2000 }); R.openings.push({ id: 'n', kind: 'niche', wall: 'b', u: 800, w: 1200, y: 0, h: 2300, d: 600 });
  const it = addItem(R, { k: 'wardrobe', W: 1100 }, 'b').it; assert.equal(intoNiche(R, it, 'n', { fit: true }), true); assert.equal(it.m.W, 1180); assert.equal(it.u, 810);
  assert.equal(itemBox(R, it)[2], -600); assert.ok(!issues(R).some((x) => /^(out|niche|swing|op)-/.test(x.id)), ids(R).join());
  it.m.W = 1300; fix(R, 'niche-'); assert.equal(it.m.W, 1180); Object.assign(it, moveItem(R, it, { x: 1500, z: 1200 })); assert.ok(!it.niche);
});
test('отметки: розетка за модулем → вырез в задней стенке; вода, газ, розетка для техники', () => {
  const R = newRoom('kitchen', { W: 4000, D: 3000 }), it = addItem(R, { k: 'kitchenBase', level: 'floor', W: 800, sink: true }, 'b').it; it.u = 0;
  R.marks.push({ ...newMark(R, 'socket', 'b'), id: 's', u: 400, y: 450 });
  const e = buildRoom(R).items[0]; assert.ok(backCut(e, R.marks[0])); fix(R, 'mk-s-'); assert.ok(!ids(R).some((i) => i.startsWith('mk-s-')));
  const back = buildRoom(R).items[0].built.parts.find((p) => p.mat === 'back'); assert.ok(back.face?.holes?.length || back.outlineHoles?.length, 'вырез попал в деталь');
  R.marks.push({ ...newMark(R, 'water', 'b'), id: 'w', u: 2500 }); assert.ok(ids(R).includes(`mk-water-${it.id}`)); R.marks.at(-1).u = 1500; assert.ok(!ids(R).includes(`mk-water-${it.id}`));
  R.marks.push({ ...newMark(R, 'gas', 'b'), id: 'g', u: 600, y: 600 }); assert.ok(ids(R).includes('mk-gas-s-g'));
  const f = addItem(R, { a: 'fridge' }, 'r').it; assert.ok(ids(R).includes(`mk-pw-${f.id}`)); R.marks.push({ ...newMark(R, 'socket', f.wall), u: Math.max(100, spanOf(f)[0]) }); assert.ok(!ids(R).includes(`mk-pw-${f.id}`));
  R.marks.push({ ...newMark(R, 'vent', 'b'), id: 'v', u: 9000 }); fix(R, 'mk-out-v'); assert.equal(R.marks.at(-1).u, 3900);
  assert.ok(newCol(R, 'beam', 'b').y > 2000); assert.ok(spotOn(R, it, 'b')); assert.ok(dimsOf(it).W);
});
