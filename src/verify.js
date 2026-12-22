// Проверки готовности к производству — по готовым деталям, стыкам и карте присадки (чистая логика, без экрана):
//   столкновения деталей (и наклонных), отверстия, которые встречаются или выходят насквозь, стыки без крепежа,
//   видимые края без кромки, обработка мимо детали. Список показывает checks.js.
import { drillMap } from './drill.js';
import polygonClipping from 'polygon-clipping';
import { thickAx, contact } from './joints.js';
import { inside } from './machine.js';
import { tiltQ } from './partops.js';
import { noEdgeMat } from './materials.js';
import { SEEN_TOP } from './rules.js';

const isFront = (p) => /^Дверь|^Фасад/.test(p.name) || p.mat === 'front';

// ---------- Столкновения: коробки с поворотом (теорема о разделяющей оси) ----------
const rot = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)]; return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]]; };
const obb = (p) => { const b = p.box, q = tiltQ(p.tilt); return { c: [0, 1, 2].map((i) => b[i] + b[i + 3] / 2), h: [b[3] / 2, b[4] / 2, b[5] / 2], a: [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => (p.tilt ? rot(q, v) : v)) }; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// → глубина захода, мм (0 — не пересекаются)
export function hitDepth(p, q) {
  if (!p.tilt && !q.tilt) {
    const o = [0, 1, 2].map((i) => Math.min(p.box[i] + p.box[i + 3], q.box[i] + q.box[i + 3]) - Math.max(p.box[i], q.box[i]));
    return Math.max(0, Math.min(...o));
  }
  const A = obb(p), B = obb(q), d = [0, 1, 2].map((i) => B.c[i] - A.c[i]);
  const axes = [...A.a, ...B.a, ...A.a.flatMap((u) => B.a.map((v) => crossV(u, v)))];
  let best = Infinity;
  for (const x of axes) {
    const n = Math.hypot(...x); if (n < 1e-6) continue;
    const u = x.map((v) => v / n), ra = A.h.reduce((s, h, i) => s + h * Math.abs(dot(A.a[i], u)), 0), rb = B.h.reduce((s, h, i) => s + h * Math.abs(dot(B.a[i], u)), 0);
    const o = ra + rb - Math.abs(dot(d, u));
    if (o <= 0) return 0;
    best = Math.min(best, o);
  }
  return best;
}
// Фигурная деталь (Г-образная полка, скошенный бок): коробки могут пересекаться, а сами детали — нет.
// Вторую деталь проецируем на пласть первой и меряем, насколько проекция заходит в контур.
const hull = (P) => {
  const S = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const r = []; for (const p of L) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], p) <= 1e-9) r.pop(); r.push(p); } r.pop(); return r; };
  return [...half(S), ...half(S.reverse())];
};
const minWidth = (P) => { let best = Infinity; const H = hull(P); H.forEach((a, i) => { const b = H[(i + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-6) best = Math.min(best, Math.max(...H.map((p) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l))); }); return best === Infinity ? 0 : best; };
function shadowHit(p, q) {
  if (!p.outline || !p.face?.pts || p.tilt) return Infinity;
  const t = thickAx(p), [u, v] = [0, 1, 2].filter((i) => i !== t), B = obb(q), P = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) { const w = [0, 1, 2].map((i) => B.c[i] + a * B.h[0] * B.a[0][i] + b * B.h[1] * B.a[1][i] + c * B.h[2] * B.a[2][i]); P.push([w[u] - p.box[u], w[v] - p.box[v]]); }
  let S = [hull(P)];
  if (q.outline && q.face?.pts && !q.tilt && thickAx(q) === t) S = [q.face.pts.map(([x, y]) => [x + q.box[u] - p.box[u], y + q.box[v] - p.box[v]])];
  try { const r = polygonClipping.intersection([p.face.pts, ...(p.face.holes || [])], S); return Math.max(0, ...r.map((g) => minWidth(g[0]))); } catch { return Infinity; }
}
// задняя стенка в своём пазу или четверти, стекло в рамке, распорки — так и задумано
const planned = (a, b) => {
  for (const [x, y] of [[a, b], [b, a]]) {
    if (x.key === 'back' && y.auto) return true;
    if (x.mat === 'back' && y.auto?.some((o) => o.src === 'back')) return true;
  }
  return false;
};
// tol — допуск, мм. → [{ a, b, by }]
export function collisions(parts, tol = 1) {
  const P = parts.filter((p) => !p.prism && !p.fake && p.box && p.box.slice(3).every((v) => v > 0)), out = [];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    let by = hitDepth(P[i], P[j]);
    if (by > tol && (P[i].outline || P[j].outline)) by = Math.min(by, shadowHit(P[i], P[j]), shadowHit(P[j], P[i]));
    if (by > tol && !planned(P[i], P[j]) && !((P[i].slope && P[j].under) || (P[j].slope && P[i].under))) out.push({ a: P[i], b: P[j], by });
  }
  return out;
}

// ---------- Отверстия ----------
const R1 = (v) => Math.round(v * 10) / 10;
// паз под ламель или рейку — несколько цилиндров подряд
const along = (h) => { const n = Math.min(80, Math.max(2, Math.ceil(h.len / 14))), s = (h.len - h.d) / (n - 1); return Array.from({ length: n }, (_, i) => -(h.len - h.d) / 2 + i * s); };
// отверстие → цилиндр в системе детали: x вдоль L, y вдоль Wd, z поперёк пласти (0 — «минусовая» сторона)
function cyls(p, h) {
  if (h.len) return along(h).flatMap((d) => { const q = { ...h, len: 0, x: h.x + (h.dir === 'x' ? d : 0), y: h.y + (h.dir === 'y' ? d : 0) }; return cyls(p, q).map((c) => ({ ...c, h })); });
  const T = p.T, r = h.d / 2;
  if (h.face[0] === 'E') {
    const e = +h.face[1], z = h.z ?? T / 2, d = +h.depth || 0;
    const a = e === 1 ? [0, h.y] : e === 2 ? [p.L, h.y] : e === 3 ? [h.x, 0] : [h.x, p.Wd];
    const b = e === 1 ? [d, h.y] : e === 2 ? [p.L - d, h.y] : e === 3 ? [h.x, d] : [h.x, p.Wd - d];
    return [{ edge: true, r, z, a, b, h }];
  }
  const thr = !(+h.depth > 0) || +h.depth >= T - 0.01, minus = /слева|сзади|снизу|левая|внутр/.test(h.side || '');
  return (h.all || [[h.x, h.y]]).map(([x, y]) => ({ r, x, y, z0: thr ? 0 : minus ? 0 : T - h.depth, z1: thr ? T : minus ? h.depth : T, thr, h }));
}
const segPt = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); };
const segSeg = (p, q) => {
  const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (s(p.a, p.b, q.a) * s(p.a, p.b, q.b) < 0 && s(q.a, q.b, p.a) * s(q.a, q.b, p.b) < 0) return 0;
  return Math.min(segPt(p.a, p.b, ...q.a), segPt(p.a, p.b, ...q.b), segPt(q.a, q.b, ...p.a), segPt(q.a, q.b, ...p.b));
};
const sameHole = (a, b) => !a.edge && !b.edge && Math.hypot(a.x - b.x, a.y - b.y) < 0.6;
// Отверстия детали, которые встречаются (заход больше tol) или протыкают другую сторону. → [{ kind: 'meet'|'thin'|'out', a, b }]
export function holeClashes(p, holes, tol = 0.6) {
  const C = holes.flatMap((h) => cyls(p, h)), out = [];
  if (C.length > 1200) return out;
  for (const c of C) {
    const d = +c.h.depth;
    if (!c.edge && d > 0 && d < p.T - 0.01 && p.T - d < 1.5) out.push({ kind: 'thin', a: c.h, left: R1(p.T - d) });
    if (!c.edge && d >= p.T - 0.01 && c.h.depth !== 'сквозное' && !c.h.own) out.push({ kind: 'thin', a: c.h, left: 0 });
    if (c.edge && c.r * 2 > p.T - 3) out.push({ kind: 'out', a: c.h });
    if (c.edge && d > (c.h.face < 'E3' ? p.L : p.Wd) - 1) out.push({ kind: 'out', a: c.h });
  }
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    const a = C[i], b = C[j];
    if (a.h === b.h || (a.h.by && a.h.by === b.h.by)) continue; // одно крепление: шток входит в корпус стяжки — так и надо
    const rr = a.r + b.r - tol;
    if (a.edge && b.edge) { if (Math.abs(a.z - b.z) < rr && segSeg(a, b) < rr) out.push({ kind: 'meet', a: a.h, b: b.h }); continue; }
    if (!a.edge && !b.edge) {
      if (sameHole(a, b) || Math.hypot(a.x - b.x, a.y - b.y) >= rr) continue; // одна ось с двух сторон — одно сквозное отверстие
      if (Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > -0.5) out.push({ kind: 'meet', a: a.h, b: b.h });
      continue;
    }
    const e = a.edge ? a : b, f = a.edge ? b : a;
    if (f.z1 > e.z - e.r + tol && f.z0 < e.z + e.r - tol && segPt(e.a, e.b, f.x, f.y) < rr) out.push({ kind: 'meet', a: a.h, b: b.h });
  }
  return out;
}

// ---------- Крепёж ----------
const fixable = (p) => !p.held && !p.prism && !p.tilt && !p.adjustable && !p.buy && !p.order && p.mat !== 'back' && p.mat !== 'glass' && !isFront(p) && p.group !== 'Ящики';
// → { bare: стыки без крепежа, loose: детали, которые ни к чему не прикручены }
export function looseJoints(m, built) {
  if (m.basisHw) return { bare: [], loose: [] };
  const J = built.joints || [], bare = J.filter((j) => !j.pts.length && !j.soft && !j.free), held = new Set(J.filter((j) => j.pts.length || j.free).flatMap((j) => [j.end.key, j.face.key]));
  const fit = new Set((m.fit || []).map((f) => f.key));
  const P = built.parts.filter(fixable), any = new Set(J.flatMap((j) => [j.end.key, j.face.key]));
  const loose = P.filter((p) => !held.has(p.key) && !any.has(p.key) && !fit.has(p.key) && P.length > 1);
  return { bare, loose };
}

// ---------- Кромка ----------
const EDGE_NAMES = ['front', 'back', 'left', 'right'];
// торцы детали: { i — номер в p.edges, ax — ось, s — ±1 }
export function edgeFaces(p) {
  const t = thickAx(p), [u, v] = [0, 1, 2].filter((i) => i !== t), b = p.box;
  const la = Math.abs(b[3 + u] - p.L) < 0.6 && !(Math.abs(b[3 + v] - p.L) < 0.6 && /^Дверь/.test(p.name)) ? u : v, wa = la === u ? v : u;
  return [{ i: 0, ax: wa, s: 1 }, { i: 1, ax: wa, s: -1 }, { i: 2, ax: la, s: -1 }, { i: 3, ax: la, s: 1 }];
}
// Какая доля торца открыта: точки на 3 мм перед торцом, не занятые другой деталью
export function openShare(p, f, parts) {
  const b = p.box, t = thickAx(p), run = 3 - f.ax - t, at = f.s > 0 ? b[f.ax] + b[f.ax + 3] + 3 : b[f.ax] - 3;
  let open = 0, n = 0;
  const near = parts.filter((q) => q !== p && !q.prism && at > q.box[f.ax] - 3 && at < q.box[f.ax] + q.box[f.ax + 3] + 3);
  for (let i = 0; i < 9; i++) {
    const c = [0, 0, 0]; c[f.ax] = at; c[t] = b[t] + b[t + 3] / 2; c[run] = b[run] + (b[run + 3] * (i + 0.5)) / 9; n++;
    if (!near.some((q) => [0, 1, 2].every((k) => c[k] > q.box[k] - (k === f.ax ? 3 : 0.5) && c[k] < q.box[k] + q.box[k + 3] + (k === f.ax ? 3 : 0.5)))) open++;
  }
  return open / n;
}
// Видимые края, где кромка тоньше need (по умолчанию — где её нет): спереди; с боков; сверху — если верх ниже глаз. Низ и зад не видны.
export function bareEdges(m, parts, need = 0.01) {
  const out = [];
  for (const p of parts) {
    if (p.prism || p.tilt || p.buy || p.order || p.sheet === 'МДФ' || p.mat === 'back' || p.mat === 'top' || noEdgeMat(p) || p.outline || /купе/.test(p.name) || /^(fascia-b|fill-[lr]-b)$/.test(p.key)) continue; // последние два — скрытые подкладки
    for (const f of edgeFaces(p)) {
      if (p.edges[f.i] >= need - 0.001 || p.hid?.includes(f.i)) continue;
      if (m.slope && p.key !== 'top' && (f.ax === 1 && f.s > 0 || f.ax === 0 && /shelf/.test(p.key))) continue; // под скатом край упирается в наклонную крышу
      const seen = f.ax === 2 ? f.s > 0 : f.ax === 0 ? true : f.s > 0 && p.box[1] + p.box[4] < SEEN_TOP && m.rules?.base !== 'none';
      if (seen && openShare(p, f, parts) > 0.34) out.push({ p, i: f.i, ax: f.ax, s: f.s });
    }
  }
  return out;
}
// «Кромка на все видимые края» одним действием: ставит толщину e там, где её нет или она тоньше. Вернёт число краёв
export function bandEdges(m, list, e) {
  for (const x of list) { const o = ((m.edit ||= {})[x.p.key] ||= {}); o.edges = [0, 1, 2, 3].map((i) => (i === x.i ? e : o.edges?.[i] ?? null)); }
  return list.length;
}
export { EDGE_NAMES };

// Отверстия, которые оказались за контуром детали или в её вырезе (целиком или краем): [{ kind: 'off', a }]
export function holesOff(p, holes) {
  const base = p.base || [[0, 0], [p.L, 0], [p.L, p.Wd], [0, p.Wd]], cut = (p.outlineHoles || []).filter((_, i) => !p.outlineCirc?.[i]?.drill), out = [], RING = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  const ok = (x, y) => (p.base ? inside(base, [x, y]) : x > -0.01 && y > -0.01 && x < p.L + 0.01 && y < p.Wd + 0.01) && !cut.some((c) => inside(c, [x, y]));
  for (const h of holes) {
    const C = cyls(p, h);
    if (h.open || C.length > 400) continue; // open — корпус полкодержателя выходит в торец нарочно
    const bad = C.some((c) => (c.edge ? [0.08, 0.5].some((k) => !ok(c.a[0] + (c.b[0] - c.a[0]) * k, c.a[1] + (c.b[1] - c.a[1]) * k)) : RING.some(([a, b]) => !ok(c.x + a * (c.r - 0.3), c.y + b * (c.r - 0.3)))));
    if (bad) out.push({ kind: 'off', a: h });
  }
  return out;
}

export function verify(m, built) {
  const map = drillMap(m, built), holes = [];
  for (const p of built.parts) { const h = map.get(p.key); if (h?.length) for (const c of [...holeClashes(p, h), ...(p.prism ? [] : holesOff(p, h))]) holes.push({ p, ...c }); }
  return { hits: collisions(built.parts), holes, ...looseJoints(m, built), bare2: bareEdges(m, built.parts) };
}
