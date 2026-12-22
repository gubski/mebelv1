// Действия с целыми панелями: разрезать на части, соединить встык в одну, склеить в толщину. Чистая логика.
// Результат — детали, добавленные вручную (m.free): их дальше правят как обычные.
import polygonClipping from 'polygon-clipping';
import { area, bbox, faceAxes, isShaped, setNode, shapeTrace } from './shape.js';
import { opCenter, setCenter, sizeHV } from './machine.js';
import { thickAx } from './joints.js';
import { deleteParts, partOf, putPart, takePart } from './partops.js';

const R1 = (v) => Math.round(v * 100) / 100;
const clone = (o) => JSON.parse(JSON.stringify(o));
const curved = (sh) => (sh?.p || []).some((n) => n.r || n.h || n.k) || (sh?.c || []).some((q) => q?.t === 'round');
const no = (why) => ({ ids: [], why });
// контур детали в координатах изделия: две оси плоскости
function polyOf(m, p) {
  const ax = thickAx(p), [u, v] = faceAxes(ax), U = p.box[3 + u], V = p.box[3 + v], sh = m.shape?.[p.key], o = [p.box[u], p.box[v]];
  return (isShaped(sh) ? shapeTrace(sh, U, V, ax).pts : [[0, 0], [U, 0], [U, V], [0, V]]).map(([a, b]) => [a + o[0], b + o[1]]);
}
// контур → коробка и форма (форма не нужна, если вышел прямоугольник)
function toShape(pts, ax, th) {
  const [x0, y0, x1, y1] = bbox(pts), [u, v] = faceAxes(ax), box = [0, 0, 0, 0, 0, 0];
  box[ax] = th[0]; box[3 + ax] = th[1]; box[u] = R1(x0); box[v] = R1(y0); box[3 + u] = R1(x1 - x0); box[3 + v] = R1(y1 - y0);
  if (Math.abs(Math.abs(area(pts)) - (x1 - x0) * (y1 - y0)) < 1) return { box, shape: null };
  const [H, V] = sizeHV(ax, box);
  return { box, shape: { p: pts.map(([a, b]) => { const q = [a - x0, b - y0]; if (ax === 0) q.reverse(); return setNode({}, R1(q[0]), R1(q[1]), H, V); }) } };
}
// лишние точки на прямой и повтор первой точки — убрать
function tidy(ring) {
  let r = ring.slice(0, -1).map((q) => q.map(R1));
  r = r.filter((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return Math.abs((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0])) > 0.5; });
  return r;
}
// обработка детали в новой коробке: то, что осталось внутри; пазы обрезаются по новой длине
function moveOps(t, ax, A, B) {
  const [HA, VA] = sizeHV(ax, A), [HB, VB] = sizeHV(ax, B), dh = A[ax === 0 ? 2 : 0] - B[ax === 0 ? 2 : 0], dv = A[ax === 1 ? 2 : 1] - B[ax === 1 ? 2 : 1], len = { ops: [], fits: [], lost: 0 };
  const inB = (h, v) => h > -0.01 && h < HB + 0.01 && v > -0.01 && v < VB + 0.01;
  const put = (o) => { const c = clone(o), [h, v] = opCenter(o, HA, VA); setCenter(c, h + dh, v + dv, HB, VB); return [c, h + dh, v + dv]; };
  for (const o of t.ops) {
    if (o.t === 'edge') { // торец остался краем новой детали?
      const k = o.s[0] === 'v', far = o.s[1] === '1', e = k ? (far ? VA : 0) + dv : (far ? HA : 0) + dh, E = k ? (far ? VB : 0) : far ? HB : 0, L = k ? HA : VA, LB = k ? HB : VB;
      const u = (o.au === 2 ? L - o.u : o.au === 1 ? L / 2 + o.u : +o.u || 0) + (k ? dh : dv);
      if (Math.abs(e - E) < 0.1 && u > 0 && u < LB) len.ops.push({ ...clone(o), au: 0, u: R1(u) }); else len.lost++;
      continue;
    }
    if (o.t === 'groove') {
      const hz = o.dir !== 'v', L = hz ? HA : VA, LB = hz ? HB : VB, d = hz ? dh : dv, s0 = Math.max(0, (+o.a0 || 0) + d), s1 = Math.min(LB, L - (+o.a1 || 0) + d), [c, h, v] = put(o);
      if (s1 - s0 > 1 && (hz ? v > 0 && v < VB : h > 0 && h < HB)) {
        c.a0 = R1(s0); c.a1 = R1(LB - s1);
        if (typeof o.rebate === 'string') { const w = o.h / 2, q = hz ? [v, VB] : [h, HB]; if (Math.abs(q[0] - w) > 0.1 && Math.abs(q[1] - q[0] - w) > 0.1) c.rebate = true; }
        len.ops.push(c);
      } else len.lost += 0; // паз остался в другой части
      continue;
    }
    const [c, h, v] = put(o); if (inB(h, v)) len.ops.push(c);
  }
  for (const f of t.fits) { const [c, h, v] = put(f); if (inB(h, v)) len.fits.push(c); }
  return len;
}
function make(m, built, t, q, extra = {}) {
  const c = clone(t), A = t.fp.box, ax = 'xyz'.indexOf(t.fp.ax), mv = moveOps(t, ax, A, q.box);
  c.fp.box = q.box; Object.assign(c.fp, extra); c.shape = q.shape || null; c.ops = mv.ops; c.fits = mv.fits;
  const id = putPart(m, built, c, q.box);
  return id;
}

// Разрезать: dir 'h' — вертикальными резами (части слева направо), 'v' — горизонтальными; at — места резов от начала, мм; или n равных частей
export function splitPanel(m, built, key, { dir = 'h', at = null, n = 2 } = {}) {
  const p = partOf(built, key), t = p && takePart(m, built, key);
  if (!t || p.tilt) return no('Эту деталь разрезать нельзя.');
  if (curved(m.shape?.[key])) return no('У детали есть дуги или скругления. Сначала разрежьте, потом скругляйте.');
  const ax = thickAx(p), hv = dir === 'h' ? (ax === 0 ? 2 : 0) : ax === 1 ? 2 : 1, [u] = faceAxes(ax), k = hv === u ? 0 : 1, a0 = p.box[hv], len = p.box[3 + hv];
  const cuts = [...new Set((at?.length ? at : Array.from({ length: Math.max(1, Math.min(20, n | 0) - 1) }, (_, i) => (len * (i + 1)) / Math.max(2, n | 0))).map(R1))].filter((v) => v > 10 && v < len - 10).sort((x, y) => x - y);
  if (!cuts.length) return no(`Место реза — от 10 до ${Math.round(len - 10)} мм.`);
  const lim = [0, ...cuts, len], P = polyOf(m, p), ids = [], th = [p.box[ax], p.box[3 + ax]], other = bbox(P);
  for (let i = 0; i + 1 < lim.length; i++) {
    const s = [a0 + lim[i], a0 + lim[i + 1]], r = k === 0 ? [[s[0], other[1] - 1], [s[1], other[1] - 1], [s[1], other[3] + 1], [s[0], other[3] + 1]] : [[other[0] - 1, s[0]], [other[2] + 1, s[0]], [other[2] + 1, s[1]], [other[0] - 1, s[1]]];
    for (const poly of polygonClipping.intersection([P], [r])) {
      const q = toShape(tidy(poly[0]), ax, th), e = [...t.fp.edges];
      ids.push(make(m, built, t, q, { name: `${t.fp.name} ${ids.length + 1}`, edges: e }));
    }
  }
  // на резах кромки нет — кроме тех сторон, что были краем детали
  for (const id of ids) { const fp = m.free.find((x) => x.id === id), b = fp.box, long = sideOf(p, hv), lo = Math.abs(b[hv] - a0) > 0.1, hi = Math.abs(b[hv] + b[3 + hv] - a0 - len) > 0.1; if (lo) fp.edges[long[0]] = 0; if (hi) fp.edges[long[1]] = 0; fixEdges(fp, p); }
  deleteParts(m, [key]);
  return { ids };
}
// номера кромок у начала и у конца оси мира: [0] y=Wd, [1] y=0, [2] x=0, [3] x=L (x — вдоль длины)
function sideOf(p, axis) { return longAxis(p) === axis ? [2, 3] : [1, 0]; }
function longAxis(p) { const [a, b] = faceAxes(thickAx(p)); return Math.abs(p.box[3 + a] - p.L) < Math.abs(p.box[3 + b] - p.L) - 0.01 ? a : Math.abs(p.box[3 + a] - p.box[3 + b]) < 0.01 && /^Дверь/.test(p.name) ? b : Math.abs(p.box[3 + a] - p.L) < 0.01 ? a : b; }
// длинная сторона новой части может идти поперёк прежней — кромка едет вместе со стороной
function fixEdges(fp, p) {
  const ax = 'xyz'.indexOf(fp.ax), [a, b] = faceAxes(ax), was = longAxis(p), now = fp.box[3 + a] >= fp.box[3 + b] ? a : b;
  if (was !== now) fp.edges = [fp.edges[3], fp.edges[2], fp.edges[1], fp.edges[0]];
}

// Соединить встык: одна толщина, одна плоскость, края касаются
export function joinPanels(m, built, keys) {
  const P = keys.map((k) => partOf(built, k)).filter(Boolean); if (P.length < 2) return no('Выберите две детали или больше.');
  const ax = thickAx(P[0]), th = [P[0].box[ax], P[0].box[3 + ax]];
  if (P.some((p) => p.prism || p.tilt || thickAx(p) !== ax || Math.abs(p.box[ax] - th[0]) > 0.1 || Math.abs(p.box[3 + ax] - th[1]) > 0.1)) return no('Детали должны лежать в одной плоскости и быть одной толщины.');
  if (P.some((p) => curved(m.shape?.[p.key]))) return no('У детали есть дуги или скругления. Сначала соедините, потом скругляйте.');
  const u = polygonClipping.union(...P.map((p) => [polyOf(m, p)]));
  if (u.length !== 1) return no('Детали не касаются краями — соединить нечего.');
  if (u[0].length > 1) return no('Внутри получилась бы дыра. Соединяйте детали без просвета.');
  const T = P.map((p) => takePart(m, built, p.key)), q = toShape(tidy(u[0][0]), ax, th), big = P.reduce((a, b) => (b.L * b.Wd > a.L * a.Wd ? b : a)), t = clone(T[P.indexOf(big)]);
  const id = make(m, built, { ...t, ops: [], fits: [] }, q, { name: t.fp.name, edges: [...t.fp.edges] });
  fixEdges(m.free.find((x) => x.id === id), big);
  for (const x of T) { const mv = moveOps(x, ax, x.fp.box, q.box); for (const o of mv.ops) ((m.ops ||= {})[id] ||= []).push({ ...o, id: `o${Math.random().toString(36).slice(2, 8)}` }); for (const f of mv.fits) (m.fit ||= []).push({ ...f, id: `h${Math.random().toString(36).slice(2, 8)}`, key: id }); }
  deleteParts(m, keys);
  return { ids: [id] };
}

// Склеить в толщину: одинаковый габарит, пласти касаются. В раскрой идут заготовки каждого слоя с припуском.
export function gluePanels(m, built, keys) {
  const P = keys.map((k) => partOf(built, k)).filter(Boolean); if (P.length < 2) return no('Выберите две детали или больше.');
  const ax = thickAx(P[0]), pl = faceAxes(ax);
  if (P.some((p) => p.prism || p.tilt || thickAx(p) !== ax || pl.some((i) => Math.abs(p.box[i] - P[0].box[i]) > 0.5 || Math.abs(p.box[3 + i] - P[0].box[3 + i]) > 0.5))) return no('Для склейки детали должны быть одного размера и лежать точно друг на друге.');
  P.sort((a, b) => a.box[ax] - b.box[ax]);
  if (P.some((p, i) => i && Math.abs(P[i - 1].box[ax] + P[i - 1].box[3 + ax] - p.box[ax]) > 0.3)) return no('Между деталями зазор: придвиньте их пластями друг к другу.');
  if (P.some((p) => p.mat !== P[0].mat || (p.mk || '') !== (P[0].mk || ''))) return no('Склеиваются детали из одного материала.');
  const T = P.map((p) => takePart(m, built, p.key)), t = clone(T[0]), box = [...P[0].box], last = P.length - 1; box[3 + ax] = R1(P.reduce((s, p) => s + p.box[3 + ax], 0));
  t.fp.box = box; t.fp.ply = P.flatMap((p) => p.ply || [p.box[3 + ax]]); t.shape = m.shape?.[P[0].key] ? clone(m.shape[P[0].key]) : null; t.ops = []; t.fits = [];
  let lost = 0;
  P.forEach((p, i) => {
    const h = p.box[3 + ax], out = i === 0 ? '-' : i === last ? '+' : '';
    for (const o of T[i].ops) { const thr = !(+o.depth > 0) || o.depth >= h; if (o.t === 'edge') t.ops.push({ ...o, z: R1((+o.z || 0) + p.box[ax] + h / 2 - box[ax] - box[3 + ax] / 2) }); else if (out && (thr || (o.side || '+') === out)) t.ops.push({ ...o, side: out, depth: thr ? h : o.depth }); else lost++; }
    for (const f of T[i].fits) if (out && (f.side === '-' ? '-' : '+') === out) t.fits.push(f); else lost++;
  });
  const id = putPart(m, built, t, box);
  deleteParts(m, keys);
  return { ids: [id], lost };
}
