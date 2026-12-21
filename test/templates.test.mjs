import test from 'node:test';
import assert from 'node:assert';
import { newProduct, migrate } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { pieceTpl, sectionTpl, blockTpl, pieceFrom, insertSection, insertBlock, tplParts, checkTpl } from '../src/templates.js';
import { anchor, addDim, delDim, manualDims, innerDims } from '../src/dims.js';
import { packHist, histUse, KEEP } from '../src/recover.js';
import { variantsOf, panelSvg } from '../src/partdraw.js';
import { drillMap } from '../src/drill.js';
import { cutList } from '../src/rules.js';
import { newRoom, addItem } from '../src/room.js';

const mk = (k = 'wardrobe', o = {}) => { const m = newProduct(k, o); solve(m); return m; };
const go = (m) => { solve(m); return build(m); };
const J = (x) => JSON.parse(JSON.stringify(x));

test('шаблон изделия: файл туда и обратно даёт то же самое', () => {
  const m = mk(); m.paint['side-l'] = 'oak'; m.pid = 'x';
  const t = J(pieceTpl(m)), n = pieceFrom(t);
  assert.ok(checkTpl(t)); assert.ok(!n.pid);
  assert.deepStrictEqual(go(n).parts.map((p) => [p.key, p.L, p.Wd, p.decor]), go(m).parts.map((p) => [p.key, p.L, p.Wd, p.decor]));
  const w = pieceFrom(t, { W: m.W + 200 }); go(w); assert.equal(w.W, m.W + 200);
});

test('шаблон секции: содержимое, краска и отверстия переезжают в другой шкаф', () => {
  const m = mk(), b = go(m), si = m.sections.length - 1, key = b.parts.find((p) => p.key.startsWith(`s${si}-`) && p.key.includes('shelf')).key;
  m.paint[key] = 'oak'; (m.ops ||= {})[key] = [{ id: 'o1', t: 'hole', x: 100, y: 100, d: 8, depth: 0, n: 1, s: 32, dir: 'h', f: 'a' }];
  const t = J(sectionTpl(m, si));
  assert.deepStrictEqual(Object.keys(t.keep.paint), [key.replace(`s${si}-`, 's0-')]);
  const n = mk('chest'), W = n.W, cnt = n.sections.length, linked = n.linked, h = n.H;
  const at = insertSection(n, t), nb = go(n);
  assert.equal(n.sections.length, cnt + 1); assert.equal(n.H, h);
  if (!linked) assert.ok(n.W > W);
  const k2 = key.replace(`s${si}-`, `s${at}-`), p = nb.parts.find((x) => x.key === k2);
  assert.ok(p, k2); assert.equal(n.paint[k2], 'oak'); assert.equal(n.ops[k2].length, 1);
});

test('шаблон блока: детали встают рядом, картинка строится', () => {
  const m = mk(), b = go(m), t = J(blockTpl(m, b, ['side-l', 'bottom'].filter((k) => b.parts.some((p) => p.key === k)).concat(b.parts.filter((p) => /shelf/.test(p.key)).slice(0, 1).map((p) => p.key))));
  assert.ok(checkTpl(t));
  const ids = insertBlock(m, b, t), nb = go(m);
  assert.equal(ids.length, t.clip.items.length);
  assert.ok(ids.every((id) => nb.parts.find((p) => p.key === id).box[0] >= m.W));
  for (const q of [t, J(pieceTpl(m)), J(sectionTpl(m, 0))]) { const r = tplParts(q); assert.ok(r.parts.length > 0 && r.W > 0); }
  assert.ok(!checkTpl({ kind: 'block' }) && !checkTpl(null));
});

test('шаблон изделия ставится в помещение', () => {
  const m = mk('chest'); m.paint.top = 'oak';
  const R = newRoom('bedroom'), { it } = addItem(R, { m: J(m), name: 'Мой комод' }, 'b');
  assert.equal(it.name, 'Мой комод'); assert.equal(it.m.paint.top, 'oak'); assert.ok(it.m !== m);
});

test('ручной размер привязан к деталям и меняется с изделием', () => {
  const m = mk(); m.linked = true;
  let b = go(m);
  const L = b.parts.find((p) => p.key === 'side-l'), R = b.parts.find((p) => p.key === 'side-r');
  const d = addDim(m, anchor(L, [L.box[0], 0, 0]), anchor(R, [R.box[0] + R.box[3], 0, 0]));
  assert.equal(manualDims(m, b.parts)[0].v, m.W);
  m.W += 137; b = go(m);
  assert.equal(manualDims(m, b.parts)[0].v, m.W);
  assert.equal(migrate(J(m)).dims.length, 1);
  delDim(m, d.id); assert.ok(!m.dims);
  const inn = innerDims(m).filter((q) => q.kind === 'w');
  assert.ok(Math.abs(inn.reduce((s, q) => s + q.v, 0) + (m.sections.length + 1) * m.rules.t - m.W) < 0.5);
});

test('история отмены: возвращается только к тому же проекту', () => {
  const h = { undo: Array.from({ length: KEEP + 20 }, (_, i) => `u${i}`), redo: ['r'] }, r = packHist('furn', 'p1', 'cur', h, 10000);
  assert.equal(r.undo.length, KEEP); assert.equal(r.undo.at(-1), h.undo.at(-1));
  assert.equal(histUse(r, 'p1', 'cur', 10000), 'hist');
  assert.equal(histUse(r, 'p1', 'old', 5000), 'state');
  assert.equal(histUse(r, 'p1', 'newer', 20000), 'late');
  assert.equal(histUse(r, 'p2', 'x', 0), null);
  assert.equal(histUse(null, 'p1', 'x', 0), null);
});

test('чертёж детали: паз задней стенки, отверстия и размеры; варианты с буквами', () => {
  const m = mk(); m.rules.backMode = 'groove';
  const b = go(m), h = drillMap(m, b), rows = cutList(b.parts), H = (k) => (h.get ? h.get(k) : h[k]) || [];
  const side = b.parts.find((p) => p.key === 'side-l'), svg = panelSvg(side, H('side-l'));
  assert.ok(side.mill?.length, 'паз на боковине'); assert.match(svg, /<svg/);
  for (const v of [side.L, side.Wd]) assert.ok(svg.includes(`>${Math.round(v)}<`), `размер ${v}`);
  const all = rows.map((r) => variantsOf(r, h));
  assert.equal(all.flat().reduce((s, v) => s + v.keys.length, 0), b.parts.filter((p) => rows.some((r) => variantsOf(r, h).some((v) => v.keys.includes(p.key)))).length);
  for (const v of all) if (v.length > 1) assert.equal(new Set(v.map((q) => q.letter)).size, v.length); else assert.equal(v[0].letter, '');
});
