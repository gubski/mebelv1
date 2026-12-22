// Стандарты мастерской, наборы, копирование настроек, варианты
import test from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, newId, migrate, section, compartment } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { drillMap } from '../src/drill.js';
import { stamp, values, setLock, defaultOf } from '../src/cfg.js';
import { newStd, saveStd, applyStd, stdState, checkStd, setFrom, defaultSet, diffSets, sameSet, versionOf, PRESETS_BUILTIN, applyPreset, presetDiff, presetFrom, pricesFor } from '../src/standards.js';
import { facts, addVariant, openVariant, variantList, dropVariant, curName } from '../src/compare.js';
import { takeSettings, putSettings, targetsOf } from '../src/setcopy.js';
import { defaultPrices } from '../src/prices.js';

const mk = (m) => { const w = solve(m); return { m, w, b: build(m) }; };
// изделие из проверки владельца: 2000 × 2400 × 600, слева полка, справа три ящика и полка
const spec = () => migrate({ ...newProduct('wardrobe', { W: 2000, H: 2400, D: 600 }), sections: [
  { ...section(1, [compartment(1100, 'none', false, { front: 'door', adj: 1 })], 2), id: 'a' },
  { ...section(1, [compartment(700, 'drawers', false, { front: 'drawer', drawers: 3 }), compartment(1100, 'none', false, { front: 'door' })], 2), id: 'b' }] });
const edit = (m, fn, who = 'user') => { const v = values(m); fn(m); stamp(m, v, who); };
const P = (x, re) => x.b.parts.find((p) => re.test(p.key));
const A = { rules: { t: 18, tFront: 18, joint: 'confirmat', edgeVisible: 1, backMode: 'nail', plinth: 90, shelfGap: 1, pinFront: 37, pinBack: 50 } };
const B = { rules: { t: 16, tFront: 18, joint: 'cam', edgeVisible: 2, backMode: 'groove', plinth: 100, shelfGap: 1, pinFront: 37, pinBack: 50 } };

test('два стандарта на одном изделии: точные размеры', () => {
  const m = spec(), sa = newStd('Кухня', A), sb = newStd('Бюджет', B);
  applyStd(m, sa); let x = mk(m);
  assert.deepEqual(m.sections.map((s) => s.w), [973, 973]);
  const sh = () => P(x, /^s0-c0-adj0$/);
  assert.equal(sh().L, 971); assert.equal(P(x, /^side-l$/).T, 18); assert.ok(x.b.hardware['Конфирмат'] > 0); assert.ok(!x.b.hardware['Эксцентриковая стяжка (минификс)']);
  const pins = (x) => drillMap(m, x.b).get('side-l').filter((h) => h.note === 'полкодержатель').map((h) => h.y);
  assert.ok(pins(x).includes(P(x, /^side-l$/).Wd - 37), String(pins(x)));
  const r = applyStd(m, sb); x = mk(m);
  assert.deepEqual(r.kept, []); assert.deepEqual(m.sections.map((s) => s.w), [976, 976]); assert.equal(sh().L, 974);
  assert.ok(!x.b.hardware['Конфирмат']); assert.ok(x.b.hardware['Эксцентриковая стяжка (минификс)'] > 0);
  assert.equal(P(x, /^plinth/).box[4], 100); assert.ok(x.b.parts.some((p) => p.key === 'back')); assert.equal(m.std.name, 'Бюджет');
});
test('ширина реза полки 500: кромка 1 мм → 499, 2 мм → 498; купе 2000 на 2 двери → 1015', () => {
  for (const [std, cut] of [[A, 499], [B, 498]]) { const m = spec(); applyStd(m, newStd('X', std)); solve(m); m.own = { 's0-c0': { shelfSetback: m.D - m.rules.tBack - 500 } }; const x = mk(m), sh = x.b.parts.find((p) => /^s0-shelf|^s0-c0-adj0/.test(p.key)); assert.equal(Math.round((sh.Wd - sh.cutWd) * 100) / 100, 500 - cut); }
  const c = newProduct('coupe', { W: 2000, H: 2400, D: 650 }); c.rules.slideN = 2; assert.deepEqual(mk(c).b.parts.filter((p) => /^slide\d/.test(p.key)).map((p) => p.box[3]), [1015, 1015]);
});
test('новая версия не меняет изделие, пока не попросят; старая версия хранится', () => {
  let s = newStd('Кухня', B, '2026-12-01'); const m = spec(); applyStd(m, s); mk(m);
  const v2 = saveStd(s, { rules: { ...B.rules, plinth: 120 } }, { at: '2026-12-20' });
  assert.equal(v2.ver, 2); assert.equal(v2.hist.length, 1); assert.equal(versionOf(v2, 1).rules.plinth, 100);
  assert.equal(saveStd(v2, v2.set).ver, 2, 'без изменений версия та же');
  assert.equal(m.rules.plinth, 100); assert.deepEqual([stdState(m, [v2]).ver, stdState(m, [v2]).last, stdState(m, [v2]).old], [1, 2, true]);
  assert.deepEqual(applyStd(m, v2).set, ['rules.plinth']); assert.equal(m.rules.plinth, 120); assert.equal(stdState(m, [v2]).old, false);
  applyStd(m, v2, { ver: 1 }); assert.equal(m.rules.plinth, 100);
  assert.deepEqual(diffSets(v2.hist[0].set, v2.set).map((d) => [d.path, d.a, d.b]), [['rules.plinth', '100 мм', '120 мм']]);
});
test('своё и запертое стандарт не трогает; вид изделия важнее стандарта', () => {
  const m = spec(); edit(m, (m) => { m.rules.plinth = 70; }); setLock(m, 'rules.edgeVisible', true); const ev = m.rules.edgeVisible;
  const r = applyStd(m, newStd('X', { rules: { ...B.rules, edgeVisible: 0.8 } }));
  assert.deepEqual(r.kept.sort(), ['rules.edgeVisible', 'rules.plinth']); assert.equal(m.rules.plinth, 70); assert.equal(m.rules.edgeVisible, ev);
  assert.equal(applyStd(m, newStd('Y', { rules: { ...B.rules, edgeVisible: 0.8 } }), { force: true }).kept.join(), 'rules.edgeVisible'); assert.equal(m.rules.plinth, 100);
  const c = newProduct('coupe', {}); applyStd(c, newStd('Z', defaultSet())); assert.equal(c.rules.doors, 'slide');
  const w = newProduct('kitchenWall', {}); if (w?.rules?.base === 'none') { applyStd(w, newStd('Z', { rules: { base: 'plinth' } })); assert.equal(w.rules.base, 'none'); }
});
test('файл стандарта: лишнее отбрасывается, числа в границах', () => {
  const s = checkStd({ k: 'std', name: 'Чужой', ver: 3, set: { rules: { t: 999, joint: 'нет', evil: 1, plinth: '80' } }, hist: [{ ver: 2, set: { rules: { t: 16 } } }] });
  assert.deepEqual(s.set, { rules: { t: 40, plinth: 80 } }); assert.equal(s.hist[0].set.rules.t, 16);
  assert.equal(checkStd({ k: 'что', name: 'x' }), null); assert.ok(sameSet({ a: 1, b: 2 }, { b: 2, a: 1 }));
  assert.equal(pricesFor({ ...defaultPrices(), markup: 30 }, { std: { cost: { markup: 45 } } }).markup, 45);
  assert.ok(setFrom(spec()).rules.t);
});
test('наборы: каждый встроенный набор даёт изделие без ошибок', () => {
  for (const p of PRESETS_BUILTIN) for (const kind of ['wardrobe', 'coupe', 'chest', 'kitchenBase']) {
    const m = newProduct(kind, {}); if (!m) continue; applyPreset(m, p); const x = mk(m), e = check(m, x.b, x.w).filter((i) => i.level === 'error');
    assert.deepEqual(e.map((i) => i.text), [], `${p.name}/${kind}`); assert.deepEqual(presetDiff(m, p).set, []);
  }
  const m = spec(); setLock(m, 'rules.t', true); const d = applyPreset(m, { set: { rules: { t: 16 } } }); assert.deepEqual([d.set.length, d.kept.length, m.rules.t], [0, 1, 18]);
  const my = presetFrom(m, ['hw', 'style']); assert.ok(my.style.front && !my.decor);
});
test('копирование настроек: секция → другая, отсек → другой, изделие → изделие', () => {
  const m = spec(); solve(m); m.own = { 's0-c0': { shelfSetback: 40 } };
  const c = takeSettings(m, 's0'); assert.deepEqual(targetsOf(m, build(m), c), ['s0', 's1']);
  assert.deepEqual(putSettings(m, c, ['s1'], ['fill', 'own'], newId), { n: 1, kept: 0 });
  const x = mk(m); assert.equal(m.sections[1].comps.length, 1); assert.equal(m.own['s1-c0'].shelfSetback, 40);
  assert.equal(P(x, /^s1-c0-adj0$/).Wd, P(x, /^s0-c0-adj0$/).Wd); assert.notEqual(m.sections[1].comps[0].id, m.sections[0].comps[0].id);
  assert.equal(new Set(m.sections.flatMap((s) => [s.id, ...s.comps.map((q) => q.id)])).size, 4);
  // дверь: петли на всех дверях
  const n = spec(); solve(n); n.doorCfg = { 's0-door0-0': { mech: 'hinge', hn: 5 } }; n.own = { 's0-door0-0': { hinge: 'wide' } };
  const dc = takeSettings(n, 's0-door0-0'), ks = targetsOf(n, build(n), dc); assert.equal(ks.length, 4);
  putSettings(n, dc, ks, ['door', 'own'], newId); assert.ok(ks.every((k) => n.doorCfg[k].hn === 5 && n.own[k].hinge === 'wide'));
  // изделие: конструкция и цвета, габарит свой
  const a = spec(), b = newProduct('chest', {}), W = b.W; a.rules.t = 22; a.decor.body = 'white'; const pc = takeSettings(a, '');
  putSettings(b, pc, [''], ['body', 'decor'], newId); assert.equal(b.rules.t, 22); assert.equal(b.W, W);
  const l = spec(); solve(l); setLock(l, `w.${l.sections[1].id}`, true); assert.equal(putSettings(l, takeSettings(l, 's0'), ['s1'], ['size'], newId).kept, 1);
});
test('варианты: переключение туда и обратно ничего не теряет, сравнение считает', () => {
  let m = spec(); solve(m); m.name = 'Шкаф'; m.pid = 'p1'; const first = JSON.stringify(m.rules);
  addVariant(m, 'Дешёвый'); m.rules.t = 16; assert.equal(curName(m), 'Дешёвый'); assert.equal(variantList(m).length, 2);
  m = openVariant(m, m.vars[0].id); assert.equal(JSON.stringify(m.rules), first); assert.equal(curName(m), 'Вариант 1'); assert.equal(m.pid, 'p1');
  const [a, b] = variantList(m).map((v) => facts(v.data, defaultPrices()));
  assert.ok(a.kg > b.kg, `${a.kg} ${b.kg}`); assert.equal(a.size.join(), '2000,2400,600'); assert.ok(a.holes > 50 && a.sheets >= 2);
  dropVariant(m, m.vars[0].id); assert.ok(!m.vars);
});
