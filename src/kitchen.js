// Соседние модули в помещении: межсекционные стяжки. Чистая логика: на входе — собранные элементы помещения (buildRoom).
import { drillMap } from './drill.js';
import { thickAx } from './joints.js';
import { SIDES, toPart } from './machine.js';
import { xf, xfBox } from './room.js';

export const TIE = { name: 'Стяжка межсекционная', d: 5 }; // винт с гайкой сквозь две боковины; диаметр — типовой
const R1 = (v) => Math.round(v * 10) / 10;
// боковины модуля, смотрящие наружу, в координатах помещения
function flanks(e) {
  const b = e.built.parts.filter((p) => p.group === 'Корпус' && p.mat === 'body' && !p.tilt && !p.prism && !p.outline && p.box[4] > 200 && thickAx(p) !== 1);
  return b.map((p) => ({ e, p, ax: thickAx(p), box: xfBox(p.box, e.O, e.r) }));
}
// модули у стены под углом: стык считаем в повёрнутых осях, где боковины снова стоят прямо
function turned(e) {
  const base = e.r % 90; if (!base) return e;
  const O = xf(e.O, [0, 0, 0], -base), r = Math.round(e.r - base);
  return { ...e, O, r, box: xfBox([0, 0, 0, e.m.W, e.m.H, e.m.D], O, r), base };
}
// Стенки двух модулей, стоящие вплотную пласть к пласти → [{ a, b, ax — ось в комнате, lo, hi — общее поле }]
export function flankPairs(items) {
  const F = items.filter((e) => e.built && ['cabinet', 'corner'].includes(e.m.type) && e.it.wall !== 'free').map((e) => flanks(turned(e))), out = [];
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    if ((F[i][0]?.e.base || 0) !== (F[j][0]?.e.base || 0) || !near(F[i][0]?.e.box, F[j][0]?.e.box)) continue;
    let best = null;
    for (const a of F[i]) for (const b of F[j]) for (const ax of [0, 2]) {
      const t = (q) => q.box[3 + ax] < 60 && q.box[3 + ax] === Math.min(q.box[3], q.box[4], q.box[5]);
      if (!t(a) || !t(b) || Math.min(Math.abs(a.box[ax] + a.box[3 + ax] - b.box[ax]), Math.abs(b.box[ax] + b.box[3 + ax] - a.box[ax])) > 1.5) continue;
      const o = 2 - ax, lo = [Math.max(a.box[o], b.box[o]), Math.max(a.box[1], b.box[1])], hi = [Math.min(a.box[o] + a.box[3 + o], b.box[o] + b.box[3 + o]), Math.min(a.box[1] + a.box[4], b.box[1] + b.box[4])];
      if (hi[0] - lo[0] < 200 || hi[1] - lo[1] < 200) continue;
      const S = (hi[0] - lo[0]) * (hi[1] - lo[1]);
      if (!best || S > best.S) best = { a, b, ax, o, lo, hi, S };
    }
    if (best) out.push(best);
  }
  return [...out, ...stackPairs(items)];
}
// Модуль стоит на модуле: крыша нижнего и дно верхнего → та же запись, ax = 1
export function stackPairs(items) {
  const E = items.filter((e) => e.built && e.m.type === 'cabinet').map(turned), out = [], flat = (e, k) => { const p = e.built.parts.find((q) => q.key === k); return p && !p.tilt && thickAx(p) === 1 ? { e, p, ax: 1, box: xfBox(p.box, e.O, e.r) } : null; };
  for (const L of E) for (const U of E) {
    if (L === U || (L.base || 0) !== (U.base || 0)) continue;
    const a = flat(L, 'top'), b = flat(U, 'bottom'); if (!a || !b || Math.abs(a.box[1] + a.box[4] - b.box[1]) > 1.5) continue;
    const lo = [0, 2].map((i) => Math.max(a.box[i], b.box[i])), hi = [0, 2].map((i) => Math.min(a.box[i] + a.box[i + 3], b.box[i] + b.box[i + 3]));
    if (hi[0] - lo[0] < 200 || hi[1] - lo[1] < 150) continue;
    out.push({ a, b, ax: 1, o: 0, o2: 2, lo, hi, S: (hi[0] - lo[0]) * (hi[1] - lo[1]) });
  }
  return out;
}
const near = (a, b) => a && b && [0, 2].every((i) => a[i] <= b[i] + b[i + 3] + 2 && b[i] <= a[i] + a[i + 3] + 2);
// Четыре стяжки на стык: у передней и задней кромки, вверху и внизу. Место сдвигается, если там уже есть отверстие.
export function connectors(items, hw) {
  const pairs = flankPairs(items), maps = new Map();
  if (!pairs.length) return [];
  const holesOf = (q) => { if (!maps.has(q.e)) maps.set(q.e, drillMap(q.e.m, q.e.built)); const M = maps.get(q.e); return (M.get ? M.get(q.p.key) : M[q.p.key]) || []; };
  const inv = (q, at) => { // точка комнаты → (u, v) детали
    const [x, , z] = [at[0] - q.e.O[0], 0, at[2] - q.e.O[2]], r = q.e.r, L = r === 90 ? [-z, x] : r === 180 ? [-x, -z] : r === 270 ? [z, -x] : [x, z], y = at[1] - q.e.O[1];
    const b = q.p.box; return q.ax === 1 ? [L[0] - b[0], L[1] - b[2]] : q.ax === 0 ? [y - b[1], L[1] - b[2]] : [L[0] - b[0], y - b[1]];
  };
  const out = [];
  for (const w of pairs) {
    const two = [w.a, w.b].map((q) => { const ax = q.ax, [U, V] = ax === 1 ? [q.p.box[3], q.p.box[5]] : ax === 0 ? [q.p.box[4], q.p.box[5]] : [q.p.box[3], q.p.box[4]]; return { q, loc: toPart(q.p, U, V), H: holesOf(q) }; });
    const free = (at) => two.every(({ q, loc, H }) => { const [x, y] = loc(inv(q, at)); return x > 20 && y > 20 && x < q.p.L - 20 && y < q.p.Wd - 20 && H.every((h) => {
      if (h.face?.[0] === 'E') { const e = +h.face[1], dp = +h.depth || 0, X = e === 1 ? [0, dp] : e === 2 ? [q.p.L - dp, q.p.L] : [h.x, h.x], Y = e === 3 ? [0, dp] : e === 4 ? [q.p.Wd - dp, q.p.Wd] : [h.y, h.y]; return Math.hypot(Math.max(X[0] - x, 0, x - X[1]), Math.max(Y[0] - y, 0, y - Y[1])) > h.d / 2 + 8; }
      return (h.all || [[h.x, h.y]]).every(([a, b]) => Math.hypot(a - x, b - y) > h.d / 2 + 8 + (h.len || 0) / 2);
    }); });
    const spot = (s0, y0, ds, dy) => { for (const i of [0, 1, 2, 3, 4, 5]) for (const k of [0, 1, 2, 3, 4, 5, 6]) { const at = [0, 0, 0]; at[w.ax] = w.a.box[w.ax] + (w.ax === 1 ? w.a.box[4] : 0); at[w.o] = s0 + ds * i * 12; at[w.o2 ?? 1] = y0 + dy * k * 16; if (free(at)) return at; } return null; };
    const pts = [];
    for (const [s0, ds] of [[w.lo[0] + 60, 1], [w.hi[0] - 60, -1]]) for (const [y0, dy] of [[w.lo[1] + 70, 1], [w.hi[1] - 70, -1]]) { const at = spot(s0, y0, ds, dy); if (at) pts.push(at); }
    for (const at of pts) for (const { q, loc, H } of two) {
      const [x, y] = loc(inv(q, at)), h = { x: R1(x), y: R1(y), d: TIE.d, depth: 'сквозное', face: 'A', side: SIDES[q.ax]['+'], note: 'межсекционная стяжка', tie: 1 };
      q.p.drills = [...(q.p.drills || []), h]; H.push(h);
    }
    if (pts.length) hw(TIE.name, pts.length);
    out.push({ a: w.a.e.it.id, b: w.b.e.it.id, n: pts.length, pts });
  }
  return out;
}
