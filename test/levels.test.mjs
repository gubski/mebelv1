// Уровни «изделие › секция › отсек › ящик › деталь»: выбор щелчком и двойным щелчком, рамка, вложенные отсеки
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { solve, openings, setNodeSize } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { splitOpening, joinOpening } from '../src/divide.js';
import { moveShelf, moveComp } from '../src/designer.js';
import { innerDims } from '../src/dims.js';
import { sectionAt, compAt } from '../src/cfg.js';
import { applyHw } from '../src/hwcat.js';
import { sectionTpl, insertSection } from '../src/templates.js';
import { boxOf, emptyIn, exists, keepOf, nid, nkey, parentOf, partsOf, pathAt, pathOf, pick } from '../src/levels.js';

const mk = (m) => { const w = solve(m); return { m, w, b: build(m) }; };
const two = () => { const m = newProduct('wardrobe', { W: 1800, H: 2400, D: 600 }); return m; };
const P = (x, k) => x.b.parts.find((p) => p.key === k);

test('щелчок и двойной щелчок ведут по уровням, Esc — назад', () => {
  const { m, b } = mk(two()), d = b.parts.find((p) => /-d0-front$/.test(p.key)), path = pathAt(m, d);
  assert.equal(path[0], ''); assert.equal(path[path.length - 1], d.key); assert.equal(path.length, 5); // изделие, секция, отсек, ящик, фасад
  let cur = '', seen = [];
  for (let i = 0; i < 5; i++) { cur = pick(pathOf(m, cur), path, true); seen.push(cur); }
  assert.deepEqual(seen, [path[1], path[2], path[3], path[4], path[4]]);
  // обычный щелчок: сначала изделие, потом сосед того же уровня
  assert.equal(pick([''], path, false), '');
  const other = b.parts.find((p) => p.key.startsWith('s1-c0-d1'));
  if (other) assert.equal(pick(pathOf(m, 's0'), pathAt(m, other), false), 's1');
  assert.equal(parentOf(m, path[4]), path[3]); assert.equal(parentOf(m, 's0'), ''); assert.equal(parentOf(m, ''), null);
  for (const k of ['', 's0', 's1-c0', 's0-c1-s0']) assert.equal(nkey(nid(k)), k);
});
test('дверь: отсек берётся под курсором', () => {
  const { m, b } = mk(two()), door = b.parts.find((p) => p.name === 'Дверь'), o = openings(m).filter((q) => q.sec === 's0').pop();
  const path = pathAt(m, door, [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2]);
  assert.ok(path.includes(o.node)); assert.equal(path.at(-1), door.key);
});
test('вложенные секции: размеры, полки, пустые места, рамка, удаление', () => {
  const m = two(); solve(m); const k = openings(m).find((o) => o.sec === 's0' && o.ci === m.sections[0].comps.length - 1).node;
  Object.assign(compAt(m, k), { fill: 'none', drawers: 0, front: 'open' }); delete compAt(m, k).adj;
  assert.ok(!splitOpening(m, k, 'v', '2').err);
  let x = mk(m); const kids = compAt(m, k).sub; assert.equal(kids.length, 2); assert.ok(Math.abs(kids[0].w - kids[1].w) < 0.02);
  setNodeSize(m, `${k}-s0`, 200); x = mk(m);
  assert.equal(sectionAt(m, `${k}-s0`).w, 200); assert.ok(Math.abs(200 + 16 + kids[1].w - m.sections[0].w) < 3.1, `${kids[1].w} ${m.sections[0].w}`);
  assert.equal(emptyIn(m, k).length, 2); assert.equal(emptyIn(m, '').length, 0);
  const bx = boxOf(m, x.b, `${k}-s0`); assert.equal(bx[3], 200);
  assert.ok(exists(m, x.b, `${k}-s1-c0`)); assert.ok(!exists(m, x.b, `${k}-s5`));
  const keep = keepOf(m, x.b, k); assert.ok([...keep].every((q) => !/^s1/.test(q) || /partition/.test(q)));
  // полка внутри вложенной секции двигается сама по себе
  splitOpening(m, `${k}-s1-c0`, 'h', '2'); x = mk(m);
  const sh = P(x, `${k}-s1-shelf0`); assert.ok(sh);
  moveShelf(m, `${k}-s1`, 0, sh.box[1] - 40); x = mk(m); assert.ok(Math.abs(P(x, `${k}-s1-shelf0`).box[1] - (sh.box[1] - 40)) < 0.6);
  assert.ok(innerDims(m).some((d) => d.node === `${k}-s0`)); assert.ok(partsOf(m, x.b, `${k}-s1`).length >= 1);
  joinOpening(m, k); assert.ok(!compAt(m, k).sub);
});
test('ящики не помещаются — ошибка с размером, сами ящики остаются', () => {
  const m = two(); solve(m); const o = openings(m).find((q) => q.c.fill === 'drawers');
  setNodeSize(m, o.sec, 120); const x = mk(m), is = check(m, x.b, x.w), e = is.find((q) => q.id === `drw-narrow-${o.node}`);
  assert.ok(e, is.map((q) => q.id).join()); assert.equal(e.level, 'error'); assert.equal(compAt(m, o.node).fill, 'drawers');
  e.fixes[0].apply(m); const y = mk(m); assert.ok(!check(m, y.b, y.w).some((q) => q.id === e.id));
});
test('каталог: петля одной двери и направляющие одного ящика — исключения, остальное как было', () => {
  const m = two(); const x = mk(m), door = x.b.parts.find((p) => p.name === 'Дверь'), sys = m.rules.hwSys;
  applyHw(m, { do: { hinge: 'over', sys: 'blum' } }, { keys: [door.key], all: false });
  assert.equal(m.rules.hwSys, sys); assert.equal(m.own[door.key].hwSys, 'blum');
  const d = x.b.parts.find((p) => /-d0-front$/.test(p.key)).key;
  applyHw(m, { do: { slide: 'under', len: 500, sys: 'hettich' } }, { keys: [d], all: false });
  const u = d.replace(/-front$/, ''); assert.deepEqual([m.own[u].slide, m.own[u].slideLen], ['under', 500]); assert.ok(m.rules.slide !== 'under');
});
test('шаблон секции берёт с собой исключения, а связи «как у другой» — новые номера', () => {
  const m = two(); solve(m); m.own = { s0: { shelfSetback: 40 } };
  const c = m.sections[0].comps; if (c.length > 1) c[1].sz = { m: 'link', to: c[0].id };
  const t = sectionTpl(m, 0), n = two(); insertSection(n, t);
  const at = n.sections.length - 1; assert.equal(n.own[`s${at}`].shelfSetback, 40);
  if (c.length > 1) assert.equal(n.sections[at].comps[1].sz.to, n.sections[at].comps[0].id);
});
test('перестановка отсеков работает и со списком вложенных секций', () => {
  const m = two(); solve(m); const a = m.sections[0].comps.map((c) => c.id); if (a.length < 2) return;
  moveComp(m, 0, 0, 0, 1); assert.equal(m.sections[0].comps[1].id, a[0]);
});
