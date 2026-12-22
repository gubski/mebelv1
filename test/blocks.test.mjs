import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { spliceSections, splitOpening, fresh } from '../src/divide.js';
import { canLink, copiesOf, detach, fillTpl, linkBlock, makeBlock, pushBlock, settle, strayed, swapFill, syncBlocks } from '../src/blocks.js';

const drawers = (m) => { solve(m); return build(m).parts.filter((p) => p.name === 'Фасад ящика').length; };
const four = () => {
  const m = newProduct('wardrobe'); Object.assign(m, { W: 2400, H: 800, D: 500 }); m.rules.joint = 'confirmat';
  const s = m.sections[0], c = { ...s.comps[0], fill: 'drawers', drawers: 3, front: 'drawer' };
  m.sections = [0, 1, 2, 3].map((i) => ({ ...JSON.parse(JSON.stringify(s)), id: `q${i}`, w: 500, fixed: false, leaves: 1, comps: [{ ...c, id: `k${i}`, ...(i ? { fill: 'none', drawers: 0, front: 'open' } : {}) }] }));
  solve(m); return m;
};
test('блок в 4 отсеках: 12 → 16 → отвязали одну и вернули 3 → 13 ящиков (тест 7)', () => {
  const m = four(), b = makeBlock(m, 's0-c0', { name: 'Три ящика', open: ['size', 'paint'] });
  for (const i of [1, 2, 3]) assert.ok(linkBlock(m, `s${i}-c0`, b.id));
  assert.equal(drawers(m), 12); assert.deepEqual(strayed(m), []);
  m.sections[0].comps[0].drawers = 4; assert.equal(strayed(m).length, 1);
  pushBlock(m, 's0-c0'); assert.equal(drawers(m), 16);
  detach(m, 's3-c0'); m.sections[1].comps[0].drawers = 3; settle(m, 'all');
  assert.equal(drawers(m), 13); assert.equal(copiesOf(m, b.id).length, 3);
  assert.equal(m.sections[3].comps[0].drawers, 4);
  const w = solve(m); assert.deepEqual(check(m, build(m), w).filter((x) => x.level === 'error'), []);
});
test('открыт только цвет: цвет копии остаётся своим, остальное закрыто', () => {
  const m = four(), b = makeBlock(m, 's0-c0', { open: ['size', 'paint'] }); linkBlock(m, 's1-c0', b.id); linkBlock(m, 's2-c0', b.id);
  (m.paint ||= {})['s1-c0-d0-front'] = 'black'; assert.deepEqual(strayed(m), []);
  m.doorCfg = { 's1-c0-d0-front': { hm: 'knob' } };
  assert.deepEqual(strayed(m).map((x) => [x.node, x.groups]), [['s1-c0', ['door']]]);
  settle(m, 'off'); assert.deepEqual(copiesOf(m, b.id), ['s0-c0', 's2-c0']);
  m.sections[0].comps[0].drawers = 2; settle(m, 'all');
  assert.equal(m.paint['s1-c0-d0-front'], 'black'); assert.equal(m.sections[1].comps[0].drawers, 3); assert.equal(m.sections[2].comps[0].drawers, 2);
});
test('цвет закрыт — переносится на все копии вместе с ключами деталей', () => {
  const m = four(), b = makeBlock(m, 's0-c0', { open: ['size'] }); linkBlock(m, 's2-c0', b.id);
  (m.paint ||= {})['s0-c0-d1-front'] = 'oak'; pushBlock(m, 's0-c0'); assert.equal(m.paint['s2-c0-d1-front'], 'oak');
});
test('связь переживает добавление секции слева и пересчёт размеров', () => {
  const m = four(), b = makeBlock(m, 's0-c0'); linkBlock(m, 's1-c0', b.id);
  const n = JSON.parse(JSON.stringify(m.sections[3])); n.id = 'zz'; fresh(n); spliceSections(m, 0, 0, n); m.W = 3000; solve(m); m.H = 900; solve(m);
  assert.deepEqual(copiesOf(m, b.id), ['s1-c0', 's2-c0']); assert.deepEqual(strayed(m), []);
});
test('блок с перегородкой внутри: размеры вложенных секций считаются по месту', () => {
  const m = four(); splitOpening(m, 's0-c0', 'v', '2'); const b = makeBlock(m, 's0-c0'); linkBlock(m, 's1-c0', b.id);
  m.sections[1].w = 700; m.sections[1].fixed = true; solve(m); solve(m);
  assert.deepEqual(strayed(m), []); assert.equal(m.sections[1].comps[0].sub.length, 2);
  assert.equal(canLink(m, 's0-c0-s0-c0', b.id), false);
  const ids = []; for (const s of m.sections) for (const c of s.comps) for (const q of c.sub || []) ids.push(q.id); assert.equal(new Set(ids).size, ids.length);
});
test('вложенные связанные блоки не зацикливаются', () => {
  const m = four(); splitOpening(m, 's0-c0', 'v', '2');
  const a = makeBlock(m, 's0-c0-s0-c0', { name: 'внутренний' }), b = makeBlock(m, 's0-c0', { name: 'внешний' }); linkBlock(m, 's1-c0', b.id);
  assert.equal(copiesOf(m, a.id).length, 2);
  m.sections[0].comps[0].sub[0].comps[0].drawers = 2; settle(m, 'all'); solve(m); assert.deepEqual(strayed(m), []);
  assert.equal(m.sections[1].comps[0].sub[0].comps[0].drawers, 2); assert.equal(syncBlocks(m), 0);
});
test('замена на месте: размер и цвет остаются, наполнение новое (TPL-8)', () => {
  const m = four(); (m.paint ||= {})['s0-c0-d0-front'] = 'oak'; const w = m.sections[0].w, h = m.sections[0].comps[0].h, t = fillTpl(m, 's0-c0');
  t.g.fill.drawers = 2; assert.ok(swapFill(m, 's0-c0', t.g)); solve(m);
  assert.equal(m.sections[0].comps[0].drawers, 2); assert.equal(m.paint['s0-c0-d0-front'], 'oak'); assert.equal(m.sections[0].w, w); assert.equal(m.sections[0].comps[0].h, h);
});
