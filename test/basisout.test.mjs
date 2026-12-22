// Экспорт в Базис: каждую панель собираем заново по байтам файла (контур, пазы, поворот) и сравниваем с моделью —
// место, габарит и объём. Читалка здесь своя, чтобы не проверять код им самим.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProduct, PRODUCTS, freePart, toFree, normalizeFree, fromBasis } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build, cutList } from '../src/rules.js';
import { readB3D, modelToB3D, decodeContour, b3dToParts, encodeTree } from '../src/basis.js';
import { segsOf } from '../src/b3dgeom.js';
import { solidsOf, ringAt } from '../src/solid.js';
import { ROOM_TYPES, newRoom, addItem, buildRoom } from '../src/room.js';

const kid = (n, k) => n.c.find((c) => c.n === k), val = (n, k) => kid(n, k)?.v;
const mul = (a, b) => { const [x, y, z, w] = a, [X, Y, Z, W] = b; return [w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z]; };
const rot = (q, [x, y, z]) => mul(mul(q, [x, y, z, 0]), [-q[0], -q[1], -q[2], q[3]]).slice(0, 3);
const shoe = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function loops(els) { // цепочки элементов → многоугольники (дуги мелко)
  const out = []; let cur = null;
  for (const e of els) {
    if (e.k === 'C') { out.push(Array.from({ length: 180 }, (_, i) => [e.cx + e.r * Math.cos((i * Math.PI) / 90), e.cy + e.r * Math.sin((i * Math.PI) / 90)])); cur = null; continue; }
    const pts = [[e.x1, e.y1]];
    if (e.k === 'A') { let a = Math.atan2(e.y1 - e.cy, e.x1 - e.cx), b = Math.atan2(e.y2 - e.cy, e.x2 - e.cx); const r = Math.hypot(e.x1 - e.cx, e.y1 - e.cy); if (e.dir) while (b <= a) b += 2 * Math.PI; else while (b >= a) b -= 2 * Math.PI; for (let i = 1; i < 60; i++) pts.push([e.cx + r * Math.cos(a + ((b - a) * i) / 60), e.cy + r * Math.sin(a + ((b - a) * i) / 60)]); }
    if (cur && Math.hypot(cur.end[0] - e.x1, cur.end[1] - e.y1) < 0.02) cur.push(...pts); else { cur = pts; out.push(cur); }
    cur.end = [e.x2, e.y2];
    if (Math.hypot(cur[0][0] - e.x2, cur[0][1] - e.y2) < 0.02) { cur.closed = true; cur = null; }
  }
  return out;
}
function solids(file) { // тела файла: { name, box, vol, th, cuts, butts, tex, closed }
  const out = [];
  (function walk(n, P, Q, path) {
    for (const o of n.c.filter((c) => c.n === 'Obj')) {
      const t = kid(o, 'Trans'), p = ['X', 'Y', 'Z'].map((k) => val(t, k)), q = ['Rx', 'Ry', 'Rz', 'Rw'].map((k) => val(t, k)), p1 = rot(Q, p).map((v, i) => v + P[i]), q1 = mul(Q, q), ty = val(o, 'Type');
      const sub = kid(o, 'Objs'); if (sub) walk(sub, p1, q1, [...path, val(o, 'Name')]);
      if (ty !== 4002 && !(ty === 2004 && val(o, 'Name') !== 'Штанга')) continue;
      const th = val(o, 'Thick') ?? val(o, 'Thickness'), els = decodeContour(val(o, 'Contour')), L = loops(els), A = L.map((l) => Math.abs(shoe(l))), main = A.indexOf(Math.max(...A));
      let vol = (A[main] * 2 - A.reduce((a, b) => a + b, 0)) * th;
      const cuts = (kid(o, 'Cuts')?.c || []).map((c) => { const path = decodeContour(val(c, 'Trajectory')), prof = Math.abs(shoe(loops(decodeContour(val(c, 'Contour')))[0])), e = path[0], len = e.k === 'C' ? 2 * Math.PI * e.r : Math.hypot(e.x2 - e.x1, e.y2 - e.y1); return { name: val(c, 'Name'), vol: prof * len }; });
      vol -= cuts.reduce((a, c) => a + c.vol, 0);
      const pts = L.flatMap((l) => l.flatMap(([x, y]) => [0, th].map((z) => rot(q1, [x, y, z]).map((v, i) => v + p1[i]))));
      const lo = [0, 1, 2].map((i) => Math.min(...pts.map((v) => v[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((v) => v[i])));
      out.push({ name: val(o, 'Name'), art: val(o, 'ArtPos'), mat: val(o, 'Mat'), ty, th, box: [...lo, ...hi], vol, cuts, els, butts: (kid(o, 'Butts')?.c || []).map((b) => ({ e: val(b, 'Thick'), i: val(b, 'Elem'), clip: val(b, 'Clip') })), tex: val(o, 'TexDir'), closed: L.every((l) => l.closed || l.length === 180), path });
    }
  })(kid(readB3D(file).doc, 'Model'), [0, 0, 0], [0, 0, 0, 1], []);
  return out;
}
const want = (p) => { // то же по модели; скошенный торец — численно
  const S = solidsOf(p), pts = S.flatMap((s) => [...ringAt(s, s.pts, s.n0), ...ringAt(s, s.pts, s.n1)]);
  const ar = (s, n) => { const f = (l) => { if (!s.bev) return Math.abs(shoe(l)); const r = ringAt({ ...s, rot: null, at: null }, l, n), k = [0, 1, 2].filter((i) => i !== s.ax); return Math.abs(shoe(r.map((w) => [w[k[0]], w[k[1]]]))); }; return f(s.pts) - s.holes.reduce((a, h) => a + f(h), 0); };
  const vol = S.reduce((a, s) => a + ((ar(s, s.n0) + 4 * ar(s, (s.n0 + s.n1) / 2) + ar(s, s.n1)) / 6) * (s.n1 - s.n0), 0);
  return { box: [0, 1, 2].map((i) => Math.min(...pts.map((v) => v[i]))).concat([0, 1, 2].map((i) => Math.max(...pts.map((v) => v[i])))), vol };
};
// parts модели против тел файла: пары — по месту
export function compare(title, parts, file, sh = null) { // sh — на сколько модель сдвинули к нулю при открытии
  const real = parts.filter((p) => p.box && p.box.slice(3).every((v) => v > 0.05)), got = solids(file), bad = [];
  if (real.length !== got.length) bad.push(`${title}: деталей ${real.length}, в файле ${got.length}`);
  for (const p of real) {
    const w0 = want(p), w = { ...w0, box: w0.box.map((v, i) => v - (sh?.[i % 3] || 0)) }, g = got.map((s) => [Math.max(...s.box.map((v, i) => Math.abs(v - w.box[i]))) + (s.name === (p.label || p.name) ? 0 : 0.5), s]).sort((a, b) => a[0] - b[0])[0];
    if (!g || g[0] > (p.tilt && p.face?.bev ? 12 /* клин срезан пазом, габарит заготовки больше */ : p.prism ? 0.4 : p.face || p.tilt || p.at ? 0.3 : sh ? 0.12 /* при чтении — до 0,1 мм */ : 0.01)) { bad.push(`${title} «${p.name}» ${p.key}: место отличается на ${g?.[0].toFixed(2)} мм`); continue; }
    if (Math.abs(g[1].vol - w.vol) > Math.max(60, w.vol * (p.prism ? 0.008 : /скат/.test(title) ? 0.012 /* скошенный торец при чтении остаётся прямым — об этом говорит сообщение */ : 0.004)) /* дуги в файле точные, у нас — ломаные */) bad.push(`${title} «${p.name}» ${p.key}: объём ${Math.round(g[1].vol)} вместо ${Math.round(w.vol)}`);
    if (!g[1].closed) bad.push(`${title} «${p.name}» ${p.key}: контур не замкнут`);
  }
  return bad;
}
const make = (m) => { if (m.type === 'free') normalizeFree(m); solve(m); return build(m); };
const send = (m, b, o = {}) => modelToB3D(m, b, { cutRows: cutList(b.parts), ...o });

test('весь каталог: каждая деталь в файле Базиса на своём месте, того же размера и объёма', () => {
  const bad = [];
  for (const k of Object.keys(PRODUCTS)) { const m = newProduct(k), b = make(m); bad.push(...compare(k, b.parts, send(m, b))); }
  assert.deepEqual(bad, []);
});

const lenOf = (e) => (e.k === 'L' ? Math.hypot(e.x2 - e.x1, e.y2 - e.y1) : e.k === 'C' ? 2 * Math.PI * e.r : (() => { let a = Math.atan2(e.y1 - e.cy, e.x1 - e.cx), b = Math.atan2(e.y2 - e.cy, e.x2 - e.cx); if (e.dir) while (b <= a) b += 2 * Math.PI; else while (b >= a) b -= 2 * Math.PI; return Math.abs(b - a) * Math.hypot(e.x1 - e.cx, e.y1 - e.cy); })());
const edgeSum = (list) => list.reduce((o, [e, l]) => { o[e] = Math.round(((o[e] || 0) + l) * 10) / 10; return o; }, {});

test('кромка: та же толщина на тех же метрах, подрезка включена, номер элемента — на внешнем контуре', () => {
  for (const k of ['wardrobe', 'chest', 'kitchenBase', 'desk'].filter((x) => PRODUCTS[x])) {
    const m = newProduct(k), b = make(m), got = solids(send(m, b));
    const ours = edgeSum(b.parts.flatMap((p) => p.edges.map((e, i) => [e, i < 2 ? p.L : p.Wd]).filter(([e]) => e))), file = edgeSum(got.flatMap((g) => g.butts.map((t) => { assert.ok(t.clip && g.els[t.i]); return [t.e, lenOf(g.els[t.i])]; })));
    assert.deepEqual(file, ours, k);
  }
});

test('задняя стенка в паз и в четверть: в деталях корпуса — настоящие пазы', () => {
  for (const mode of ['groove', 'rebate']) {
    const m = newProduct('wardrobe'); m.rules.backMode = mode; const b = make(m), f = send(m, b), s = solids(f);
    assert.deepEqual(compare(mode, b.parts, f), []);
    assert.ok(s.filter((p) => p.cuts.length).length >= 3, 'пазы в боках, крыше и дне');
  }
});

test('форма и обработка: скругления — дугами, вырезы — внутри контура, карманы и отверстия — пазами', () => {
  const m = toFreeOne(), rep = {}; m.shape = { a: { c: [{ t: 'round', a: 100 }, { t: 'cut', a: 80, b: 60 }, null, { t: 'round', a: 50 }] } };
  m.ops = { a: [
    { id: '1', t: 'hole', x: 200, y: 200, d: 60, depth: 0 }, { id: '2', t: 'hole', x: 400, y: 200, d: 8, depth: 10, side: '+' }, { id: '3', t: 'rect', x: 600, y: 200, w: 120, h: 60, r: 0, depth: 0 },
    { id: '4', t: 'groove', dir: 'h', x: 0, y: 330, h: 4, depth: 8, side: '-', a0: 0, a1: 0 },
  ] };
  const b = make(m), p = b.parts[0], f = send(m, b, { report: rep }), [g] = solids(f);
  assert.deepEqual(compare('форма', b.parts, f), []);
  assert.equal(g.els.filter((e) => e.k === 'A').length, 2, 'две дуги, а не ломаная');
  const c = g.els.filter((e) => e.k === 'C'); assert.equal(c.length, 1); assert.ok(Math.abs(c[0].r - 30) < 0.01);
  assert.equal(g.cuts.length, 2, 'глухое отверстие и паз'); assert.deepEqual(rep.lost, []);
  assert.ok(p.face && b3dToParts(readB3D(f)).parts.length === 1);
});
const toFreeOne = () => { const m = newProduct('wardrobe'); m.type = 'free'; m.sections = []; m.free = [freePart({ id: 'a', name: 'Щит', mat: 'body', ax: 'z', box: [0, 0, 0, 800, 400, 18] })]; m.paint = {}; return m; };

test('наклонная деталь, скошенный торец, скошенная крыша, купе, ниша со ступенькой', () => {
  const bad = [];
  for (const [ax, deg] of [['x', 20], ['y', -35], ['z', 12]]) { const m = toFreeOne(); m.shape = { a: { tilt: { ax, deg } } }; const b = make(m); bad.push(...compare(`наклон ${ax}`, b.parts, send(m, b))); }
  for (const bev of [{ h0: 30 }, { h1: -45 }, { v0: 20, v1: 20 }]) for (const ax of ['x', 'y', 'z']) { const m = toFreeOne(); m.free[0].ax = ax; m.free[0].box = { x: [0, 0, 0, 18, 400, 800], y: [0, 0, 0, 800, 18, 400], z: [0, 0, 0, 800, 400, 18] }[ax]; m.shape = { a: { bev } }; const b = make(m); assert.ok(b.parts[0].face?.bev); bad.push(...compare(`торец ${ax} ${JSON.stringify(bev)}`, b.parts, send(m, b))); }
  const s = newProduct('wardrobe'); s.slope = { side: 'l', h: 1700 }; const sb = make(s); assert.ok(sb.parts.some((p) => p.tilt)); bad.push(...compare('скос', sb.parts, send(s, sb)));
  const st = newProduct('wardrobe'); st.sections[0].step = 150; const stb = make(st); bad.push(...compare('ступенька', stb.parts, send(st, stb)));
  const fr = toFree(newProduct('chest'), make(newProduct('chest'))), fb = make(fr); bad.push(...compare('своё', fb.parts, send(fr, fb)));
  assert.deepEqual(bad, []);
});

test('помещение целиком: модули, столешница и цоколь на местах, каждый модуль своей группой', () => {
  const bad = [];
  for (const t of Object.keys(ROOM_TYPES)) {
    const R = newRoom(t), rows = Object.values(ROOM_TYPES[t].catalog).flat().filter((r) => r?.k).slice(0, 14);
    rows.forEach((r, i) => addItem(R, r, ['b', 'l', 'r'][i % 3]));
    const rb = buildRoom(R), f = modelToB3D({ name: t, W: R.room.W, H: R.room.H, D: R.room.D }, rb, { cutRows: cutList(rb.parts) });
    assert.ok(rb.parts.length > 10, t); bad.push(...compare(t, rb.parts, f));
    const s = solids(f), it = rb.items.find((e) => e.m); assert.ok(s.some((x) => x.path.length > 1), t);
  }
  assert.deepEqual(bad, []);
});

test('ломаная → дуги: прямоугольник и шестиугольник остаются прямыми, круг — окружность', () => {
  const ring = (n, r) => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);
  assert.deepEqual(segsOf([[0, 0], [100, 0], [100, 50], [0, 50]]).map((e) => e.k), ['L', 'L', 'L', 'L']);
  assert.ok(segsOf(ring(6, 100)).every((e) => e.k === 'L')); const c = segsOf(ring(40, 25)); assert.equal(c.length, 1); assert.ok(Math.abs(c[0].r - 25) < 1e-6);
});

// туда и обратно: файл → «С нуля» → те же тела; без правок — тот же файл деталь в деталь; с правкой — правка на месте
const again = (m, b, title) => {
  const f1 = send(m, b), m2 = fromBasis(b3dToParts(readB3D(f1))), b2 = make(m2), f2 = send(m2, b2);
  const s1 = solids(f1).filter((s) => s.ty === 4002), s2 = solids(f2), bad = compare(`${title}${m.slope ? ' (скат)' : ''}: чтение`, b2.parts, f2, m2.b3dShift || [0, 0, 0]), k = (s) => JSON.stringify([s.name, s.box.map((v) => Math.round(v * 10) / 10), Math.round(s.vol / 100), s.cuts.length, s.butts.length, s.els.length]);
  if (JSON.stringify(s1.map(k).sort()) !== JSON.stringify(s2.map(k).sort())) bad.push(`${title}: второй файл отличается от первого`);
  return bad;
};
test('из Базиса обратно к нам: форма, вырезы, пазы, наклон и кромка читаются, весь каталог — туда и обратно', () => {
  const bad = [];
  for (const k of Object.keys(PRODUCTS)) { const m = newProduct(k), b = make(m); bad.push(...again(m, b, k)); }
  const g = newProduct('wardrobe'); g.rules.backMode = 'groove'; bad.push(...again(g, make(g), 'паз'));
  const s = newProduct('wardrobe'); s.slope = { side: 'r', h: 1700 }; bad.push(...again(s, make(s), 'скос'));
  const m = toFreeOne(); m.shape = { a: { c: [{ t: 'round', a: 100 }, { t: 'cut', a: 80, b: 60 }, null, null], tilt: { ax: 'y', deg: 25 } } };
  m.ops = { a: [{ id: '1', t: 'hole', x: 200, y: 200, d: 60, depth: 0 }, { id: '2', t: 'hole', x: 400, y: 200, d: 8, depth: 10, side: '+' }, { id: '3', t: 'rect', x: 600, y: 200, w: 120, h: 60, r: 10, depth: 0 }, { id: '4', t: 'rect', x: 300, y: 100, w: 90, h: 20, r: 0, depth: 6, side: '-', rot: 30 }] };
  bad.push(...again(m, make(m), 'форма'));
  assert.deepEqual(bad, []);
  const m2 = fromBasis(b3dToParts(readB3D(send(m, make(m))))), id = m2.free[0].id;
  assert.equal(m2.shape[id].tilt.deg, 25); assert.deepEqual(m2.ops[id].map((o) => o.t).sort(), ['hole', 'hole', 'poly', 'rect']);
  const p = make(m2).parts[0]; assert.ok(Math.abs(want(p).vol - want(make(m).parts[0]).vol) < 400);
  // правка: передвинули отверстие — остальное не потерялось
  m2.ops[id].find((o) => o.t === 'hole' && !o.depth).x = 250; const b3 = make(m2); assert.deepEqual(compare('правка', b3.parts, send(m2, b3), m2.b3dShift || [0, 0, 0]), []);
});
