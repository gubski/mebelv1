import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleWardrobe } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, decorInfo } from '../src/rules.js';
import { packSheets, nestGroups } from '../src/nesting.js';
import { drillMap } from '../src/drill.js';

const built = (m) => { solve(m); return build(m); };

test('раскрой: детали не пересекаются и лежат внутри листа', () => {
  const m = exampleWardrobe(), b = built(m);
  const groups = nestGroups(b.parts, m.rules);
  let placed = 0;
  for (const g of groups) {
    assert.equal(g.unplaced.length, 0);
    for (const sh of g.sheets) {
      for (const p of sh.placed) {
        assert.ok(p.x >= 10 && p.y >= 10 && p.x + p.w <= m.rules.sheetL - 10 + 0.01 && p.y + p.h <= m.rules.sheetW - 10 + 0.01);
        for (const q of sh.placed) if (q !== p) assert.ok(p.x + p.w + 4 <= q.x + 0.01 || q.x + q.w + 4 <= p.x + 0.01 || p.y + p.h + 4 <= q.y + 0.01 || q.y + q.h + 4 <= p.y + 0.01, 'пересечение');
        placed++;
      }
      assert.ok(sh.util > 0 && sh.util <= 1);
    }
  }
  assert.equal(placed, b.parts.length);
});

test('раскрой: деталь больше листа не кладётся, учёт текстуры запрещает поворот', () => {
  assert.equal(packSheets([{ L: 3000, W: 500 }]).unplaced.length, 1);
  const r = packSheets([{ L: 2000, W: 2100, grain: true }]);
  assert.equal(r.unplaced.length, 1);
  assert.equal(packSheets([{ L: 2000, W: 2100 }]).sheets[0].placed[0].rot, true);
});

test('присадка: конфирматы, петли и направляющие на примере 30605977', () => {
  const m = exampleWardrobe(); m.style.handle = 'bar128';
  const b = built(m), h = drillMap(m, b);
  const side = h.get('side-l');
  assert.ok(side.filter((x) => x.d === 7).length >= 8); // крыша, дно, полки
  const cups = [...h.values()].flat().filter((x) => x.d === 35).length;
  assert.equal(cups, b.hardware['Петля накладная']);
  const plates = [...h.values()].flat().filter((x) => x.note === 'планка петли').length;
  assert.equal(plates, cups * 2);
  assert.ok([...h.values()].flat().filter((x) => x.note === 'направляющая').length >= 6 * 2 * 2);
  assert.equal(b.hardware['Ручка-скоба 128 мм'], 10);
  for (const [k, list] of h) { const p = b.parts.find((x) => x.key === k); for (const x of list) assert.ok(x.x >= -0.1 && x.x <= p.L + 0.1 && x.y >= -0.1 && x.y <= p.Wd + 0.1, `${k} ${x.note} ${x.x},${x.y}`); }
});

test('текстура: «цвет|текстура» разбирается и разделяет детали в раскрое', () => {
  assert.equal(decorInfo('#a0522d|wood').texture, 'wood');
  assert.equal(decorInfo('sonoma|marble').color, '#d8bf96');
  assert.equal(decorInfo('sonoma').texture, 'oak'); // у древесного декора своя текстура по умолчанию
  const m = exampleWardrobe(); m.paint['s0-door1-0'] = 'white|wood';
  const g = nestGroups(built(m).parts, m.rules);
  assert.ok(g.some((x) => x.decor === 'white|wood'));
});

test('раскрой: деловые остатки не пересекаются с деталями и друг с другом, пропил и обрезка из правил', async () => {
  const { packSheets, nestGroups } = await import('../src/nesting.js');
  const r = packSheets([{ L: 1000, W: 600 }, { L: 800, W: 500 }], { sheetL: 2800, sheetW: 2070, kerf: 4, trim: 10, offMin: 200 });
  const sh = r.sheets[0];
  assert.ok(sh.offcuts.length >= 1);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const o of sh.offcuts) {
    assert.ok(o.w >= 200 && o.h >= 200);
    assert.ok(o.x >= 10 && o.y >= 10 && o.x + o.w <= 2790 + 0.5 && o.y + o.h <= 2060 + 0.5, 'в пределах листа без обрезки');
    for (const p of sh.placed) assert.ok(!hit(o, p), 'не на детали');
    for (const q of sh.offcuts) if (q !== o) assert.ok(!hit(o, q), 'не друг на друге');
  }
  // большой кусок справа от деталей: 2780 - 1000 - 4 - 4 ≈ 1772 мм
  assert.ok(sh.offcuts.some((o) => Math.max(o.w, o.h) >= 1700));
  const parts = [{ L: 2700, Wd: 2000, mat: 'body', T: 18, edges: [] }];
  assert.equal(nestGroups(parts, { sheetL: 2800, sheetW: 2070, trim: 10 })[0].unplaced.length, 0);
  assert.equal(nestGroups(parts, { sheetL: 2800, sheetW: 2070, trim: 50 })[0].unplaced.length, 1, 'обрезка 50 мм — уже не влезает');
});

test('штрихкод Code 128: таблица, контрольная сумма, SVG', async () => {
  const { C128, code128Values, code128Svg } = await import('../src/barcode.js');
  assert.equal(C128.length, 107);
  C128.forEach((p, i) => assert.equal([...p].reduce((s, c) => s + +c, 0), i === 106 ? 13 : 11, `символ ${i}`));
  assert.equal(new Set(C128).size, 107, 'все узоры разные');
  // «PJJ123C»: 104 + 1·48 + 2·42 + 3·42 + 4·17 + 5·18 + 6·19 + 7·35 = 879; 879 mod 103 = 55
  const v = code128Values('PJJ123C');
  assert.equal(v[0], 104);
  assert.equal(v.at(-2), 55);
  assert.equal(v.at(-1), 106);
  assert.match(code128Svg('P3-12'), /<path d="M10 0h2v30h-2z/);
  assert.throws(() => code128Values('Полка'));
});

test('DXF R12: слои контуров и присадки, отверстия кружками', async () => {
  const { toDXF } = await import('../src/export.js');
  const m = exampleWardrobe(); solve(m); const b = build(m);
  const dxf = toDXF(m, b, drillMap(m, b));
  assert.match(dxf, /\$ACADVER\n1\nAC1009/);
  for (const l of ['CONTOUR_BODY', 'DRILL_A', 'DRILL_B', 'DRILL_EDGE', 'TEXT']) assert.match(dxf, new RegExp(`\\n2\\n${l}\\n`), l);
  const circles = dxf.split('\n0\nCIRCLE\n').length - 1;
  assert.ok(circles > 50, `кружков ${circles}`);
  assert.ok(!/LWPOLYLINE/.test(dxf));
  assert.ok(dxf.trim().endsWith('EOF'));
  assert.ok(/^[\x00-\x7f]*$/.test(dxf), 'только ASCII');
  assert.match(dxf, /\\U\+0411/, 'Б как \\U+0411');
});

test('схема сборки: изометрия с номерами всех позиций и порядок сборки', async () => {
  const { assemblySvg, assemblySteps } = await import('../src/assembly.js');
  const { cutList } = await import('../src/rules.js');
  const m = exampleWardrobe(); solve(m); const b = build(m);
  const svg = assemblySvg(m, b);
  assert.equal((svg.match(/class="as-p"/g) || []).length, b.parts.length);
  const nums = [...svg.matchAll(/class="as-n">(\d+)</g)].map((x) => +x[1]);
  assert.equal(new Set(nums).size, cutList(b.parts).length, 'каждая позиция подписана один раз');
  assert.doesNotMatch(svg, /NaN/);
  const steps = assemblySteps(m, b);
  assert.match(steps[0], /Корпус/);
  assert.ok(steps.some((x) => /Ящики/.test(x)) && steps.some((x) => /Двери/.test(x)));
});

test('схема сборки: кружки с номерами не налезают друг на друга', async () => {
  const { assemblySvg } = await import('../src/assembly.js');
  const m = exampleWardrobe(); solve(m); const b = build(m);
  const cs = [...assemblySvg(m, b).matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"/g)].map((x) => x.slice(1).map(Number));
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) assert.ok(Math.hypot(cs[i][0] - cs[j][0], cs[i][1] - cs[j][1]) >= cs[i][2] * 2 - 0.5, `${i}/${j}`);
});
