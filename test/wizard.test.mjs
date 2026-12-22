import test from 'node:test';
import assert from 'node:assert/strict';
import { WIZ0, wizardCabinet } from '../src/wizard.js';

const count = (r) => { const o = { long: 0, short: 0, drawer: 0 }; for (const s of r.m.sections) for (const c of s.comps) { if (c.fill === 'rail') o[c.h >= 1400 ? 'long' : 'short']++; o.drawer += (c.drawers && c.fill === 'drawers' ? c.drawers : 0) + (c.inner || 0); } return o; };
test('ответы по умолчанию дают шкаф ровно по запросу и без замечаний', () => {
  const r = wizardCabinet({}); assert.deepEqual([r.m.W, r.m.H, r.m.D], [1800, 2400, 600]);
  assert.deepEqual(r.left, {}); assert.deepEqual(r.issues.map((x) => x.text), []);
  const n = count(r); assert.equal(n.drawer, 3); assert.equal(n.long + n.short, 3);
});
test('разные ответы: без ошибок, всё на месте или честно названо лишним', () => {
  const bad = [];
  for (const doors of ['hinged', 'slide', 'none']) for (const W of [800, 1200, 1800, 2600]) for (const H of [2000, 2400, 2700]) for (const drawer of [0, 3, 6]) for (const inn of [false, true]) {
    const r = wizardCabinet({ W, H, doors, drawersIn: inn, need: { drawer } }), at = `${doors} ${W}×${H} ящиков ${drawer} ${inn}`;
    for (const x of r.issues) bad.push(`${at}: ${x.level} ${x.text}`);
    assert.equal(count(r).drawer, drawer - (r.left.drawer || 0), at);
    if (Object.keys(r.left).length) assert.ok(r.needW > W, at);
  }
  assert.deepEqual(bad, []);
});
test('ниша: размер по самому узкому месту и с подъёмом под потолок', () => {
  const r = wizardCabinet({ place: 'niche', niche: { w: [1810, 1800, 1805], h: [2500, 2495, 2500] } });
  assert.equal(r.m.W, 1780); assert.equal(r.m.H, Math.floor(Math.min(2475, Math.sqrt(2495 ** 2 - 600 ** 2) - 2)));
  assert.ok(!r.issues.some((x) => x.id.startsWith('niche'))); assert.ok(r.m.niche);
});
test('не влезло — говорим, какая ширина нужна', () => {
  const r = wizardCabinet({ W: 800, need: { long: 3, short: 2 } }); assert.ok(Object.keys(r.left).length); assert.ok(r.needW > 800);
  assert.deepEqual(wizardCabinet({ W: r.needW, need: { long: 3, short: 2 } }).left, {});
});
