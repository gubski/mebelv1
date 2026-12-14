// Текстуры: бесшовность, одинаковый результат, древесные декоры с текстурой по умолчанию,
// и ни одна пара деталей не лежит гранью в грань (иначе в 3D мерцает — «z-fighting»).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAINTERS, TILE, BUMP, genMaps } from '../src/texgen.js';
import { DECORS, PRODUCTS, newProduct, exampleWardrobe, normalizeFree, effTex, joinFinish, splitFinish } from '../src/model.js';
import { build, decorInfo } from '../src/rules.js';
import { solve } from '../src/layout.js';
import { ROOM_TYPES, newRoom, addItem, buildRoom } from '../src/room.js';

test('у каждой текстуры есть размер куска и рельеф, карты бесшовные', () => {
  for (const k of Object.keys(PAINTERS)) {
    assert.ok(TILE[k] && BUMP[k] !== undefined, k);
    const N = 64, r = genMaps(k, N, 32);
    assert.equal(r.col.length, N * N * 4); assert.equal(r.rou.length, 32 * 32 * 4);
    if (k === 'parquet') continue; // на краю куска — стык досок, он и должен быть виден
    // перепад на шве (последний столбец → первый) не больше обычного перепада между соседями внутри
    const g = (x, y) => r.col[(y * N + x) * 4];
    let seam = 0, inner = 0;
    for (let y = 0; y < N; y++) { seam += Math.abs(g(N - 1, y) - g(0, y)); inner += Math.abs(g(N / 2, y) - g(N / 2 - 1, y)); }
    assert.ok(seam <= inner * 3 + N * 2, `${k}: шов ${seam} / внутри ${inner}`);
    let seamY = 0, innerY = 0;
    for (let x = 0; x < N; x++) { seamY += Math.abs(g(x, N - 1) - g(x, 0)); innerY += Math.abs(g(x, N / 2) - g(x, N / 2 - 1)); }
    assert.ok(seamY <= innerY * 3 + N * 2, `${k}: шов по y ${seamY} / ${innerY}`);
  }
});

test('одинаковые карты при каждом запуске', () => {
  const a = genMaps('oak', 32, 16), b = genMaps('oak', 32, 16);
  assert.deepEqual(a.col, b.col); assert.deepEqual(a.nor, b.nor);
});

test('древесные декоры — со своей текстурой, «гладкий» можно выбрать явно', () => {
  for (const [k, d] of Object.entries(DECORS)) if (d.tex) assert.ok(PAINTERS[d.tex], k);
  assert.equal(effTex('sonoma'), 'oak');
  assert.equal(decorInfo('sonoma').texture, 'oak');
  assert.equal(decorInfo('sonoma').name, 'Дуб сонома');
  assert.equal(decorInfo('walnut').texture, 'walnut');
  assert.equal(joinFinish('sonoma', 'none'), 'sonoma|none');
  assert.equal(effTex('sonoma|none'), null);
  assert.equal(decorInfo('sonoma|none').texture, undefined);
  assert.equal(decorInfo('sonoma|wood').texture, 'wood');
  assert.equal(joinFinish('white', 'none'), 'white');
  assert.equal(effTex('white'), null);
  assert.equal(splitFinish('#aabbcc|walnut').t, 'walnut');
});

// грани двух деталей в одной плоскости, смотрят в одну сторону и перекрываются (детали не пересекаются)
function zfight(ps) {
  const out = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i].box, c = ps[j].box;
    let vol = 1;
    for (let k = 0; k < 3; k++) vol *= Math.max(0, Math.min(a[k] + a[k + 3], c[k] + c[k + 3]) - Math.max(a[k], c[k]));
    if (vol > 1) continue; // пересечение — это другая ошибка, её ловят проверки
    for (let ax = 0; ax < 3; ax++) for (const side of [0, 1]) {
      if (Math.abs(a[ax] + side * a[ax + 3] - (c[ax] + side * c[ax + 3])) > 0.05) continue;
      let area = 1;
      for (let k = 0; k < 3; k++) if (k !== ax) area *= Math.max(0, Math.min(a[k] + a[k + 3], c[k] + c[k + 3]) - Math.max(a[k], c[k]));
      if (area > 1) out.push(`${ps[i].key} × ${ps[j].key}`);
    }
  }
  return out;
}

test('нет мерцающих граней ни в одном изделии', () => {
  for (const k of ['example', ...Object.keys(PRODUCTS)]) {
    const m = k === 'example' ? exampleWardrobe() : newProduct(k);
    if (m.type === 'free') normalizeFree(m);
    solve(m);
    assert.deepEqual(zfight(build(m).parts), [], k);
  }
});

test('нет мерцающих граней в заполненных помещениях', () => {
  for (const t of Object.keys(ROOM_TYPES)) {
    const R = newRoom(t);
    for (const c of Object.values(ROOM_TYPES[t].catalog).flat()) addItem(R, c, 'b');
    assert.deepEqual(zfight(buildRoom(R).parts), [], t);
  }
});

test('декоры EGGER: код, свой рисунок, пол того же рисунка, фото по коду в имени файла', async () => {
  const { BRAND_DECORS, BASE_DECORS, linkDecorPhotos, decorCodeIn } = await import('../src/model.js');
  const { roomFloor, eggerFloors } = await import('../src/room.js');
  assert.ok(BRAND_DECORS.length >= 40);
  assert.ok(!BASE_DECORS.includes('H3157'));
  for (const k of BRAND_DECORS) {
    const d = DECORS[k];
    assert.match(d.color, /^#[0-9a-f]{6}$/); assert.ok(PAINTERS[d.tex], k);
    for (const f of d.floors) assert.ok(PAINTERS[f[3]], f[0]);
  }
  assert.equal(decorInfo('H3157').name, 'H3157 ST12 Vicenza Oak');
  assert.equal(decorInfo('H3157').texture, 'oak');
  assert.equal(decorInfo('H1307').texture, 'walnut');
  assert.equal(decorInfo('F229').texture, 'marble');
  // пол: по фасадам, явный выбор, обычный
  const R = newRoom('kitchen');
  assert.equal(roomFloor(R).tex, 'parquet'); // белые фасады — обычный паркет
  R.decor.front = 'H1318';
  assert.equal(roomFloor(R).code, 'EDF200');
  R.decor.front = 'F186';
  assert.equal(roomFloor(R).tex, 'tiles');
  R.floor = 'EL2431'; assert.equal(roomFloor(R).name, 'EL2431 Light Bayford Oak');
  R.floor = 'plain'; assert.equal(roomFloor(R).code, null);
  assert.ok(Object.keys(eggerFloors()).length >= 40);
  // фото из «Загрузок»
  assert.equal(decorCodeIn('egger_H3157_ST12.jpg'), 'H3157');
  assert.equal(decorCodeIn('IMG_20231234.jpg'), null);
  assert.deepEqual(linkDecorPhotos([{ id: 'x1', kind: 'texture', name: 'Vicenza', files: [{ name: 'H3157_ST12.jpg' }] }, { id: 'x2', kind: 'model', name: 'H1318 стол', files: [] }]), ['H3157']);
  assert.equal(effTex('H3157'), 'lib:x1');
  assert.equal(decorInfo('H3157').color, '#ffffff'); // фото уже цветное
  assert.equal(effTex('H3157|oak'), 'oak');
  linkDecorPhotos([]);
  assert.equal(effTex('H3157'), 'oak');
});
