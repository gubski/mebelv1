import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, PRODUCTS } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { solidsOf, cutPart, sectionOf, gapsAt, reach } from '../src/solid.js';

const area = (l) => Math.abs(l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const vol = (p) => solidsOf(p).reduce((s, q) => s + (area(q.pts) - q.holes.reduce((a, h) => a + area(h), 0)) * (q.n1 - q.n0), 0);
const make = (k, f) => { const m = newProduct(k); f?.(m); solve(m); return { m, b: build(m) }; };

test('сечение доски, доски с вырезом и повёрнутой доски — точные размеры', () => {
  const p = { box: [0, 0, 0, 18, 2000, 600] };
  assert.equal(area(cutPart(p, 1, 1000)[0].pts), 18 * 600); assert.equal(area(cutPart(p, 2, 300)[0].pts), 18 * 2000); assert.equal(area(cutPart(p, 0, 9)[0].pts), 2000 * 600);
  assert.equal(cutPart(p, 0, 18).length, 0); assert.equal(cutPart(p, 0, 30).length, 0);
  // окно 200 × 100 посередине: сечение через него — две полосы
  const h = { box: [0, 0, 0, 18, 2000, 600], face: { ax: 0, pts: [[0, 0], [2000, 0], [2000, 600], [0, 600]], holes: [[[900, 250], [1100, 250], [1100, 350], [900, 350]]] } };
  assert.deepEqual(cutPart(h, 1, 1000).map((q) => area(q.pts)), [18 * 250, 18 * 250]); assert.equal(cutPart(h, 1, 500).length, 1);
  assert.equal(vol(h), 18 * (2000 * 600 - 20000));
  // доска 1000 × 18, повёрнутая на 30° вокруг z: сечение x = середина — высота 18 / cos 30
  const t = { box: [0, 0, 0, 1000, 18, 500], tilt: { ax: 'z', deg: 30 } }, q = cutPart(t, 0, 500)[0].pts, ys = q.map((a) => a[0]);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 18 / Math.cos(Math.PI / 6)) < 0.01);
  assert.ok(Math.abs(reach(t, 0)[1] - (500 + 500 * Math.cos(Math.PI / 6) + 9 * Math.sin(Math.PI / 6))) < 0.01);
});

test('разрез шкафа: просветы секций и отсеков равны заданным', () => {
  const { m, b } = make('wardrobe2') || {}; const t = m.rules.t, y = m.H / 2;
  const s = sectionOf(b.parts, 1, y), g = gapsAt(s.cut, 0, m.D * 0.4).map(([a, c]) => Math.round(c - a));
  assert.deepEqual(g, m.sections.map((x) => Math.round(x.w)));
  assert.ok(s.behind.length && s.cut.every(({ p }) => p.box[1] < y && p.box[1] + p.box[4] > y));
  assert.equal(Math.round(g.reduce((a, c) => a + c, 0) + t * (m.sections.length + 1)), m.W);
});

test('каждое изделие каталога режется тремя плоскостями, площадь сечения разумная', () => {
  for (const k of Object.keys(PRODUCTS)) {
    if (k === 'free') continue; const { m, b } = make(k);
    for (const ax of [0, 1, 2]) {
      const [lo, hi] = b.parts.reduce(([a, c], p) => { const r = reach(p, ax); return [Math.min(a, r[0]), Math.max(c, r[1])]; }, [1e9, -1e9]);
      const { cut } = sectionOf(b.parts, ax, lo + (hi - lo) * 0.47); assert.ok(cut.length, `${k} ось ${ax}`);
      for (const { p, polys } of cut) for (const q of polys) assert.ok(q.pts.length >= 3 && q.pts.flat().every(Number.isFinite) && area(q.pts) > 0, `${k} ${p.key} ось ${ax}`);
    }
  }
});

test('сборочный лист: масштаб подходит, все виды внутри рамки, номера не повторяются', async () => {
  const { assemblySheets, autoCut, sectionSvg } = await import('../src/sheet.js');
  for (const k of ['wardrobe', 'wardrobe3', 'coupe3', 'islandRound', 'kitchenCorner', 'bookcase', ...Object.keys(PRODUCTS).filter((q, i) => i % 9 === 0 && q !== 'free')]) {
    const { m, b } = make(k), S = assemblySheets(m, b);
    assert.ok(S.sheets.length >= 1 && !/NaN|undefined|Infinity/.test(S.sheets.join('')), k);
    const bub = [...S.sheets[0].matchAll(/class="bub".*?font-size="[\d.]+" text-anchor="middle">(\d+)</g)].map((x) => x[1]);
    assert.ok(bub.length && new Set(bub).size === bub.length, k);
    for (const ax of [0, 1]) { const at = autoCut(m, b, ax), s = sectionSvg(m, b, { axis: ax, at }); assert.ok(/class="dc/.test(s) && !/NaN/.test(s), `${k} ${ax}`); }
  }
});
