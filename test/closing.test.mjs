// Закрывание дверей и ящиков: обычное, с доводчиком, от нажатия — у изделия и у каждой двери / ящика
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, PRODUCTS, actOf, setAct, handleOf } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';
import { check } from '../src/checks.js';
import { drillMap } from '../src/drill.js';
import { hardwarePlace, hwDrawnCount, hwInfo } from '../src/hardware.js';
import { holeClashes } from '../src/verify.js';
import { blumParts } from '../src/blum.js';

const make = (k, f = () => {}) => { const m = newProduct(k); f(m); const lw = solve(m), b = build(m); return { m, b, lw }; };
const n = (b, re) => Object.entries(b.hardware).filter(([k]) => re.test(k)).reduce((a, [, v]) => a + v, 0);

test('с доводчиком: у всего изделия и у одной двери', () => {
  const a = make('wardrobe'), hinges = n(a.b, /^Петля /), runs = n(a.b, /^Направляющие/); assert.ok(hinges && runs);
  assert.equal(n(a.b, /доводчик/), 0);
  const s = make('wardrobe', (m) => { m.rules.act = 'soft'; });
  assert.equal(n(s.b, /^Петля .*, с доводчиком$/), hinges); assert.equal(n(s.b, /^Направляющие .*, с доводчиком$/), runs);
  const door = a.b.parts.find((p) => p.name === 'Дверь'), one = make('wardrobe', (m) => setAct(m, door.key, 'soft'));
  assert.equal(n(one.b, /^Петля .*с доводчиком$/), door.hinges); assert.equal(n(one.b, /^Петля /), hinges);
  setAct(one.m, door.key, 'std'); assert.equal(one.m.doorCfg[door.key], undefined, 'вернули — следов нет');
});

test('от нажатия у одной двери: нет ручки, петли без пружины, толкатель с двумя отверстиями под крышей или полкой', () => {
  const a = make('wardrobe'), door = a.b.parts.find((p) => p.name === 'Дверь'), h0 = n(a.b, /^Ручка/);
  const { m, b } = make('wardrobe', (q) => setAct(q, door.key, 'push'));
  assert.equal(handleOf(m, door.key), 'push'); assert.equal(n(b, /^Ручка/), h0 - 1); assert.equal(n(b, /^Толкатель/), 1);
  assert.equal(n(b, /^Петля .*, без пружины$/), door.hinges);
  assert.equal([...drillMap(m, b).values()].flat().filter((h) => /толкатель/.test(h.note)).length, 2);
  assert.equal(hwDrawnCount(hardwarePlace(m, b))['Толкатель push-to-open'], 1);
  assert.match(hwInfo('Толкатель push-to-open').tip, /без пружины/);
  setAct(m, door.key, 'soft'); assert.equal(handleOf(m, door.key), m.style.handle); assert.equal(actOf(m, door.key), 'soft');
});

test('ящик от нажатия: механизм в направляющих, отдельного толкателя нет; роликовые — только с толкателем', () => {
  const k = make('dresser').b.parts.find((p) => p.name === 'Фасад ящика').key;
  const { b } = make('dresser', (m) => setAct(m, k, 'push'));
  assert.equal(n(b, /^Направляющие .*push-to-open$/), 1); assert.equal(n(b, /^Толкатель/), 0);
  const r = make('dresser', (m) => { m.rules.slide = 'roller'; m.rules.act = 'soft'; setAct(m, k, 'push'); });
  assert.equal(n(r.b, /^Направляющие.*(доводчик|push)/), 0); assert.equal(n(r.b, /^Толкатель/), 1);
});

test('Blum: от нажатия — петли без BLUMOTION и толкатель TIP-ON в заказе', () => {
  const k = make('wardrobe').b.parts.find((p) => p.name === 'Дверь').key;
  const { m, b } = make('wardrobe', (q) => { q.rules.hwSys = 'blum'; setAct(q, k, 'push'); }), P = blumParts(m, b);
  assert.ok(n(b, /Blum CLIP top 110°, без пружины/) > 0); assert.ok(P.rows.some((r) => /TIP-ON/.test(r.name) && r.by?.[k]));
  assert.equal(actOf(m, 'другая'), 'soft', 'у остальных доводчик встроен');
});

test('весь каталог от нажатия и с доводчиком: всё нарисованное есть в списке, отверстия не встречаются', () => {
  for (const k of Object.keys(PRODUCTS)) for (const v of ['push', 'soft']) {
    if (PRODUCTS[k].type !== 'cabinet' && PRODUCTS[k].type) continue;
    const { m, b } = make(k, (q) => { if (v === 'push') { if (q.style) q.style.handle = 'push'; } else q.rules.act = 'soft'; });
    const D = hwDrawnCount(hardwarePlace(m, b)); for (const [nm, c] of Object.entries(D)) if (/^(Петля|Направл|Толкатель)/.test(nm)) assert.ok(b.hardware[nm] >= c, `${k} ${v}: ${nm} ${b.hardware[nm]} < ${c}`);
    const H = drillMap(m, b); for (const p of b.parts) assert.deepEqual(holeClashes(p, H.get(p.key) || []).filter((h) => /толкатель/.test(JSON.stringify(h))), [], `${k} ${v} ${p.key}`);
  }
});
