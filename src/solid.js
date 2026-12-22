// Тела деталей для разрезов и файла STEP: каждая деталь — одна или несколько призм (контур × толщина) в мм изделия.
// Глухие карманы — слоями (p.face.layers), поворот детали — отдельно (tilt вокруг середины коробки).
import { tiltQ, qrot } from './partops.js';

export const OTHER = [[1, 2], [0, 2], [0, 1]]; // оси плоскости детали: по порядку x → y → z
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
export function solidsOf(p) {
  if (p.at) return solidsOf({ ...p, box: p.at.box, at: null }).map((s) => ({ ...s, at: p.at })); // деталь модуля в комнате: своё место и поворот
  if (p.prism) { const q = p.prism; return [{ ax: 1, n0: q.y0, n1: q.y0 + q.h, pts: q.pts, holes: q.holes || [] }]; }
  const b = p.box, rot = p.tilt ? { q: tiltQ(p.tilt), c: [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2] } : null;
  if (!p.face) { const ax = [3, 4, 5].reduce((m, i) => (b[i] < b[m] ? i : m), 3) - 3, [i, j] = OTHER[ax]; return [{ ax, n0: b[ax], n1: b[ax] + b[ax + 3], pts: rect(b[i], b[j], b[i] + b[i + 3], b[j] + b[j + 3]), holes: [], rot }]; }
  const { ax } = p.face, [i, j] = OTHER[ax], mv = (l) => l.map(([u, v]) => [u + b[i], v + b[j]]), T = b[ax + 3];
  const L = p.face.layers?.length ? p.face.layers : [{ z0: 0, z1: T, polys: [{ pts: p.face.pts, holes: p.face.holes || [] }] }];
  const bev = p.face.bev?.some((d) => d) ? { d: p.face.bev, o: [b[i], b[j], b[i] + b[i + 3], b[j] + b[j + 3]], n: b[ax], T } : null;
  return L.flatMap((l) => l.polys.map((q) => ({ ax, n0: b[ax] + l.z0, n1: b[ax] + l.z1, pts: mv(q.pts), holes: (q.holes || []).map(mv), rot, bev })));
}
// углы призмы: [[x, y, z] низ…], [[x, y, z] верх…] — с учётом скоса торцов и поворота
export function ringAt(s, pts, n) {
  if (s.at) { const a = (s.at.r * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a), O = s.at.O; return ringAt({ ...s, at: null }, pts, n).map(([x, y, z]) => [O[0] + c * x + k * z, O[1] + y, O[2] - k * x + c * z]); }
  const [i, j] = OTHER[s.ax];
  return pts.map(([u, v]) => {
    let a = u, b = v;
    if (s.bev) { const z = n - s.bev.n, g = s.bev.d.map((d) => Math.tan((Math.abs(d) * Math.PI) / 180) * (d > 0 ? s.bev.T - z : z)), o = s.bev.o; a = Math.min(o[2] - g[1], Math.max(o[0] + g[0], a)); b = Math.min(o[3] - g[3], Math.max(o[1] + g[2], b)); }
    const w = [0, 0, 0]; w[s.ax] = n; w[i] = a; w[j] = b;
    if (!s.rot) return w;
    const r = qrot(s.rot.q, w.map((x, k) => x - s.rot.c[k])); return r.map((x, k) => x + s.rot.c[k]);
  });
}

// ---------- Разрез плоскостью «ось = at» ----------
const cross2 = (pts, k, at) => { // точки пересечения контура прямой: координата другой оси
  const out = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if ((a[k] <= at) !== (b[k] <= at)) out.push(a[1 - k] + ((at - a[k]) / (b[k] - a[k])) * (b[1 - k] - a[1 - k])); }); return out;
};
const hull = (P) => {
  const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-6) h.pop(); h.push(q); } h.pop(); return h; };
  return s.length < 3 ? s : [...half(s), ...half(s.reverse())];
};
// Контуры сечения детали: [{ pts: [[u, v]…], holes }] в осях OTHER[axis] (спереди — x, y; сбоку — y, z; сверху — x, z)
export function cutPart(p, axis, at) {
  const out = [], [i, j] = OTHER[axis];
  for (const s of solidsOf(p)) {
    if (!s.rot && s.ax === axis) { if (at > s.n0 && at < s.n1) out.push({ pts: s.bev ? ringAt(s, s.pts, at).map((w) => [w[i], w[j]]) : s.pts, holes: s.holes }); continue; }
    if (!s.rot) {
      // плоскость идёт поперёк листа: в сечении — полосы толщиной с деталь
      const k = OTHER[s.ax].indexOf(axis), run = OTHER[s.ax][1 - k], x = [s.pts, ...s.holes].flatMap((r) => cross2(r, k, at)).sort((a, b) => a - b);
      for (let q = 0; q + 1 < x.length; q += 2) {
        if (x[q + 1] - x[q] < 0.05) continue;
        const c = (n, u) => { const w = ringAt(s, [k === 0 ? [at, u] : [u, at]], n)[0]; return [w[i], w[j]]; };
        out.push({ pts: [c(s.n0, x[q]), c(s.n0, x[q + 1]), c(s.n1, x[q + 1]), c(s.n1, x[q])], holes: [], run });
      }
      continue;
    }
    // повёрнутая деталь: пересечения всех рёбер, выпуклый контур
    const A = ringAt(s, s.pts, s.n0), B = ringAt(s, s.pts, s.n1), P = [], ed = (a, b) => { if ((a[axis] <= at) !== (b[axis] <= at)) { const t = (at - a[axis]) / (b[axis] - a[axis]); P.push([a[i] + t * (b[i] - a[i]), a[j] + t * (b[j] - a[j])]); } };
    A.forEach((a, n) => { const m = (n + 1) % A.length; ed(a, A[m]); ed(B[n], B[m]); ed(a, B[n]); });
    const h = hull(P); if (h.length > 2) out.push({ pts: h, holes: [] });
  }
  return out;
}
// Крайние точки детали по оси
export function reach(p, axis) { const v = solidsOf(p).flatMap((s) => [...ringAt(s, s.pts, s.n0), ...ringAt(s, s.pts, s.n1)].map((w) => w[axis])); return [Math.min(...v), Math.max(...v)]; }
// Весь разрез: cut — рассечённые детали с контурами, behind — видимые за плоскостью (спереди и сверху — к меньшей координате,
// сбоку — вид слева: к большей)
export function sectionOf(parts, axis, at) {
  const cut = [], behind = [];
  for (const p of parts) { if (p.fake) continue; const polys = cutPart(p, axis, at); if (polys.length) cut.push({ p, polys }); else { const r = reach(p, axis); if (axis === 0 ? r[0] >= at - 0.01 : r[1] <= at + 0.01) behind.push(p); } }
  return { cut, behind };
}
// Свободные промежутки вдоль прямой (k = 0 — вдоль первой оси чертежа, 1 — вдоль второй) на уровне line
export function gapsAt(cut, k, line, min = 15) {
  const iv = cut.flatMap(({ polys }) => polys.flatMap(({ pts, holes }) => { const x = [pts, ...holes].flatMap((r) => cross2(r, 1 - k, line)).sort((a, b) => a - b), o = []; for (let q = 0; q + 1 < x.length; q += 2) o.push([x[q], x[q + 1]]); return o; })).sort((a, b) => a[0] - b[0]);
  const out = []; let e = null; for (const [a, b] of iv) { if (e !== null && a - e >= min) out.push([e, a]); e = e === null ? b : Math.max(e, b); } return out;
}
