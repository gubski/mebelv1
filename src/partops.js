// Действия с деталями: сдвиг, поворот, размер, отражение, копии, массивы, выравнивание, удаление, группы.
// Без экрана и без 3D: меняют только данные модели m. built — результат build(m) (где сейчас стоят детали).
// Деталь бывает двух видов:
//   «своя» (m.free) — меняется напрямую; в шкафу её грани привязаны к соседям (fp.rel);
//   «по правилам» — правка хранится отдельно (m.edit[key]) и переживает изменение размеров изделия.
//   Поворот и копия такой детали делают из неё свою.
import { rulesAt, setOwn } from './cfg.js';
import { freePart, newId } from './model.js';
import { makeRel } from './edits.js';
import { thickAx, pair } from './joints.js';
import { mirPt, opCenter, setCenter, sizeHV, atSide } from './machine.js';
import { isShaped } from './shape.js';
import { moveShelf } from './designer.js';

const R1 = (v) => Math.round(v * 100) / 100;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SHELF = /^(s\d+(?:-c\d+-s\d+)*)-shelf(\d+)$/;
export const isHand = (m, key) => (m.free || []).some((p) => p.id === key);
export const partOf = (built, key) => built.parts.find((p) => p.key === key);
const mid = (b, i) => b[i] + b[i + 3] / 2;
export function bounds(boxes) {
  const lo = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b[i]))), hi = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b[i] + b[i + 3])));
  return [...lo, ...hi.map((v, i) => v - lo[i])];
}
const bind = (m, built, fp) => { if (m.type !== 'free') fp.rel = makeRel(fp, built.parts, m); };

// ---------- место и размер ----------
export function setPartBox(m, built, key, box) {
  const p = partOf(built, key);
  if (!p || p.prism) return false;
  const b = box.map(R1);
  for (const i of [3, 4, 5]) if (!(b[i] >= 1)) return false;
  const fp = (m.free || []).find((x) => x.id === key);
  if (fp) { fp.box = b; if (fp.src) delete fp.src; bind(m, built, fp); return true; }
  const e = ((m.edit ||= {})[key] ||= {}), d = e.d || [0, 0, 0, 0, 0, 0];
  e.d = [0, 1, 2].map((i) => R1(d[i] + b[i] - p.box[i])).concat([0, 1, 2].map((i) => R1(d[i + 3] + b[i] + b[i + 3] - p.box[i] - p.box[i + 3])));
  if (e.d.every((v) => Math.abs(v) < 0.005)) delete e.d;
  if (!Object.keys(e).length) delete m.edit[key];
  return true;
}
export function moveParts(m, built, keys, d) {
  // одна полка строго вверх-вниз — двигаем вместе с отсеками (содержимое остаётся на месте)
  const s = keys.length === 1 && !d[0] && !d[2] && d[1] && m.type === 'cabinet' && !m.edit?.[keys[0]]?.d && SHELF.exec(keys[0]);
  if (s) { const p = partOf(built, keys[0]); if (p) { moveShelf(m, s[1], +s[2], p.box[1] + d[1]); return keys; } }
  for (const k of keys) { const p = partOf(built, k); if (p) setPartBox(m, built, k, p.box.map((v, i) => (i < 3 ? v + (d[i] || 0) : v))); }
  return keys;
}
// размер по оси: from — какая сторона стоит на месте: 0 — начало, 1 — середина, 2 — конец
export function resizePart(m, built, key, axis, size, from = 0) {
  const p = partOf(built, key);
  if (!p || !(size >= 1)) return false;
  if (axis === thickAx(p)) return setThickness(m, built, key, size, from);
  const b = [...p.box], d = size - b[3 + axis];
  b[axis] -= from === 2 ? d : from === 1 ? d / 2 : 0;
  b[3 + axis] = size;
  return setPartBox(m, built, key, b);
}
// Толщина: наружная пласть стоит на месте, соседи, которые упирались в другую пласть, подгоняются.
const resolveShelf = (m, key) => { const v = /-shelf\d+$/.test(key) ? rulesAt(m, key).tShelf : null; return v && v !== m.rules.t; };
export function setThickness(m, built, key, T, from = null) {
  const p = partOf(built, key);
  if (!p || !(T >= 1)) return false;
  // деталь каркаса шкафа: своя толщина — исключение на уровне детали, проёмы пересчитает раскладка
  if (m.type === 'cabinet' && !m.island && from == null && /^(side-[lr]|top|bottom)$|(-partition|-shelf\d+)$/.test(key) && !(m.free || []).some((f) => f.id === key)) {
    setOwn(m, key, 't', T === m.rules.t && !(m.own?.[key]?.t) && !resolveShelf(m, key) ? null : T);
    return true;
  }
  const i = thickAx(p), b = [...p.box], d = T - b[3 + i], B = bounds(built.parts.map((x) => x.box));
  const keepHi = from != null ? from === 2 : Math.abs(b[i] + b[i + 3] - B[i] - B[i + 3]) < 1 && Math.abs(b[i] - B[i]) > 1;
  const face = keepHi ? b[i] : b[i] + b[i + 3], to = keepHi ? face - d : face + d; // какая пласть двигается и куда
  for (const q of built.parts) {
    if (q.key === key || q.prism || thickAx(q) === i || (q.name === 'Дверь' || q.name === 'Фасад ящика')) continue;
    const over = [0, 1, 2].every((a) => a === i || Math.min(q.box[a] + q.box[a + 3], b[a] + b[a + 3]) - Math.max(q.box[a], b[a]) > 1);
    if (!over) continue;
    const c = [...q.box];
    if (!keepHi && Math.abs(c[i] - face) < 0.6) { c[i] = to; c[3 + i] -= d; } else if (keepHi && Math.abs(c[i] + c[i + 3] - face) < 0.6) c[3 + i] -= d; else continue;
    if (c[3 + i] > 1) setPartBox(m, built, q.key, c);
  }
  // ящики рядом с этой пластью: зазор под направляющие не меняется — короб становится уже
  if (i === 0) for (const sd of built.parts.filter((q) => q.name === 'Бок ящика' && q.key !== key)) {
    const gap = keepHi ? face - sd.box[0] - sd.box[3] : sd.box[0] - face, pre = sd.key.replace(/side-[lr]$/, '');
    if (gap < -0.6 || gap > 60 || !sd.key.endsWith(keepHi ? 'side-r' : 'side-l') || [1, 2].some((a) => Math.min(sd.box[a] + sd.box[a + 3], b[a] + b[a + 3]) - Math.max(sd.box[a], b[a]) < 1)) continue;
    for (const q of built.parts) {
      if (!q.key.startsWith(pre) || q.name === 'Фасад ящика' || (q.name === 'Бок ящика' && q !== sd)) continue;
      const c = [...q.box];
      if (q === sd) c[0] += keepHi ? -d : d; else { if (!keepHi) c[0] += d; c[3] -= d; }
      setPartBox(m, built, q.key, c);
    }
  }
  if (keepHi) b[i] = to;
  b[3 + i] = T;
  return setPartBox(m, built, key, b);
}
// «С нуля»: новый общий размер — растягиваем посередине: то, что за серединой, сдвигается, сквозные детали удлиняются
export function stretchFree(m, axis, size) {
  const fs = m.free || [], d = size - Math.max(...fs.map((p) => p.box[axis] + p.box[axis + 3]));
  if (!fs.length || !(size > 50)) return false;
  const c = (size - d) / 2, t = (p) => 'xyz'.indexOf(p.ax) === axis;
  for (const p of fs) {
    const a = p.box[axis], z = a + p.box[axis + 3];
    if (t(p)) p.box[axis] = R1(a + (mid(p.box, axis) > c + 1 ? d : Math.abs(mid(p.box, axis) - c) <= 1 ? d / 2 : 0));
    else { const na = a > c ? a + d : a, nz = z > c ? z + d : z; if (nz - na > 1) { p.box[axis] = R1(na); p.box[axis + 3] = R1(nz - na); } }
  }
  return true;
}

// ---------- повороты (кватернионы [x, y, z, w]) ----------
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const qax = (axis, deg) => { const r = (deg * Math.PI) / 360, q = [0, 0, 0, Math.cos(r)]; q[axis] = Math.sin(r); return q; };
export const qrot = (q, v) => { const r = qmul(qmul(q, [...v, 0]), qinv(q)); return [r[0], r[1], r[2]]; };
export const tiltQ = (t) => (!t ? [0, 0, 0, 1] : t.q ? t.q : qax('xyz'.indexOf(t.ax || 'x'), +t.deg || 0));
const QUARTERS = (() => {
  const out = [];
  for (const a of [0, 90, 180, 270]) for (const b of [0, 90, 180, 270]) for (const c of [0, 90, 180, 270]) {
    const q = qmul(qax(2, c), qmul(qax(1, b), qax(0, a)));
    if (!out.some((p) => Math.abs(p.reduce((s, v, i) => s + v * q[i], 0)) > 0.999)) out.push(q);
  }
  return out;
})();
// q = наклон ∘ четверть-обороты: четверти меняют саму коробку, остаток хранится как наклон
export function splitQ(q) {
  let best = QUARTERS[0], bd = -1;
  for (const g of QUARTERS) { const d = Math.abs(g.reduce((s, v, i) => s + v * q[i], 0)); if (d > bd + 1e-9) { bd = d; best = g; } }
  let r = qmul(q, qinv(best)); if (r[3] < 0) r = r.map((v) => -v);
  const deg = (2 * Math.acos(Math.min(1, r[3])) * 180) / Math.PI;
  if (deg < 0.02) return { g: best, tilt: null };
  const s = Math.hypot(r[0], r[1], r[2]), n = r.slice(0, 3).map((v) => v / s), ax = n.findIndex((v) => Math.abs(v) > 0.9999);
  return { g: best, tilt: ax >= 0 ? { ax: 'xyz'[ax], deg: Math.round(deg * Math.sign(n[ax]) * 100) / 100 } : { ax: 'x', deg: 0, q: r.map((v) => Math.round(v * 1e6) / 1e6) } };
}
const axisOf = (v) => v.findIndex((x) => Math.abs(x) > 0.5);

// Обработка и фурнитура детали после поворота или отражения. dir — как переходят направления (векторы осей).
export function mapOp(o, axA, boxA, axB, boxB, dir) {
  const c = clone(o), hv = (ax) => [ax === 0 ? 2 : 0, ax === 1 ? 2 : 1], e = (i, s = 1) => { const v = [0, 0, 0]; v[i] = s; return v; };
  const [hA, vA] = hv(axA), [hB, vB] = hv(axB), H = dir(e(hA)), V = dir(e(vA)), N = dir(e(axA)), flat = (w) => [w[hB], w[vB]];
  if (o.t === 'edge') { // торец: куда смотрел, вдоль чего идёт отсчёт, в какую сторону толщина
    const k = o.s[0] === 'v' ? 1 : 0, out = dir(e(k ? vA : hA, o.s[1] === '1' ? 1 : -1)), run = dir(e(k ? hA : vA)), i = axisOf(out), r = axisOf(run), nn = dir(e(axA));
    c.s = `${i === vB ? 'v' : 'h'}${out[i] > 0 ? 1 : 0}`;
    if (run[r] < 0) { if (o.n > 1) c.s2 = -(+o.s2 || 32); if (o.au === 1) c.u = -o.u; else c.au = o.au === 2 ? 0 : 2; }
    if (nn[axB] < 0 && o.z) c.z = -o.z;
    return c;
  }
  const h2 = flat(H), v2 = flat(V), [HA, VA] = sizeHV(axA, boxA), [HB, VB] = sizeHV(axB, boxB);
  const [cx, cy] = opCenter(o, HA, VA), x = cx - HA / 2, y = cy - VA / 2;
  const nx = x * h2[0] + y * v2[0] + HB / 2, ny = x * h2[1] + y * v2[1] + VB / 2, swap = Math.abs(h2[0]) < 0.5;
  const anc = (src, sg) => (src === 1 ? 1 : (src === 2) !== sg < 0 ? 2 : 0), aH = o.ax ?? 0, aV = o.ay ?? 0;
  c.ax = swap ? anc(aV, v2[0]) : anc(aH, h2[0]); c.ay = swap ? anc(aH, h2[1]) : anc(aV, v2[1]);
  setCenter(c, nx, ny, HB, VB);
  if ((o.side || '+') === '-' !== N[axB] < 0) c.side = '-'; else if (o.side || N[axB] < 0) c.side = '+';
  if (o.t === 'hole' && o.n > 1) { const now = flat(o.dir === 'v' ? V : H), k = Math.abs(now[0]) > 0.5 ? 0 : 1; c.dir = k ? 'v' : 'h'; if (now[k] < 0) c.s = -(+o.s || 32); }
  if (o.t === 'groove') {
    const old = o.dir === 'v' ? V : H, now = flat(old), k = Math.abs(now[0]) > 0.5 ? 0 : 1;
    c.dir = k ? 'v' : 'h';
    if (now[k] < 0) { c.a0 = o.a1 || 0; c.a1 = o.a0 || 0; }
    if (atSide(o)) c.rebate = k ? `h${+(nx > HB / 2)}` : `v${+(ny > VB / 2)}`;
    return c;
  }
  const flip = h2[0] * v2[1] - h2[1] * v2[0] < 0;
  if (o.pts && flip) c.pts = o.pts.map((q) => mirPt(q, true));
  let rot = (Math.atan2(v2[1], v2[0]) * 180) / Math.PI - 90 + (flip ? -1 : 1) * (+o.rot || 0);
  rot = ((Math.round(rot * 100) / 100) % 360 + 540) % 360 - 180;
  if (['rect', 'slot', 'hole'].includes(o.t)) { rot = ((rot % 180) + 180) % 180; if (Math.abs(rot - 90) < 0.01 && o.t !== 'hole') { [c.w, c.h] = [o.h, o.w]; rot = 0; } }
  if (rot && o.t !== 'hole') c.rot = rot; else delete c.rot;
  return c;
}
// свой контур: каждая точка — как обработка, усы кривых поворачиваются как направления
function mapNodes(list, axA, boxA, axB, boxB, dir) {
  const hv = (ax) => [ax === 0 ? 2 : 0, ax === 1 ? 2 : 1], [hA, vA] = hv(axA), [hB, vB] = hv(axB), e = (i) => [0, 1, 2].map((q) => (q === i ? 1 : 0)), H = dir(e(hA)), V = dir(e(vA)), w = (a, b) => [a * H[hB] + b * V[hB], a * H[vB] + b * V[vB]];
  return list.map((n) => { const { x, y, ax, ay } = mapOp({ t: 'node', x: n.x, y: n.y, ax: n.ax || 0, ay: n.ay || 0 }, axA, boxA, axB, boxB, dir); return { ...n, x, y, ax, ay, ...(n.k ? { k: [...w(n.k[0], n.k[1]), ...w(n.k[2], n.k[3])] } : {}) }; });
}
const mapShape = (sh, axA, boxA, axB, boxB, dir) => { if (sh.c) sh.c = mapCorners(sh.c, axA, axB, dir); if (sh.p) sh.p = mapNodes(sh.p, axA, boxA, axB, boxB, dir); if (sh.bev) sh.bev = mapBev(sh.bev, axA, axB, dir); };
// угол торцов едет вместе со стороной; пласть перевернулась — меняется знак
function mapBev(b, axA, axB, dir) {
  const out = {}, e = (i, s) => [0, 1, 2].map((q) => (q === i ? s : 0)), hv = (ax) => [ax === 0 ? 2 : 0, ax === 1 ? 2 : 1], N = dir(e(axA, 1))[axB] < 0 ? -1 : 1;
  for (const [k, v] of Object.entries(b)) { const w = dir(e(hv(axA)[k[0] === 'v' ? 1 : 0], k[1] === '1' ? 1 : -1)), i = axisOf(w); out[`${i === hv(axB)[1] ? 'v' : 'h'}${w[i] > 0 ? 1 : 0}`] = v * N; }
  return out;
}
// форма углов: [0 (0,0), 1 (U,0), 2 (U,V), 3 (0,V)] в осях детали
function mapCorners(cs, axA, axB, dir) {
  if (!cs?.some((q) => q)) return cs;
  const pl = (ax) => [0, 1, 2].filter((i) => i !== ax), [ua, va] = pl(axA), [ub, vb] = pl(axB), S = [[-1, -1], [1, -1], [1, 1], [-1, 1]], out = [null, null, null, null];
  cs.forEach((q, i) => {
    if (!q) return;
    const v = [0, 0, 0]; v[ua] = S[i][0]; v[va] = S[i][1];
    const w = dir(v), j = S.findIndex(([a, b]) => a === Math.sign(Math.round(w[ub])) && b === Math.sign(Math.round(w[vb])));
    const u = [0, 0, 0]; u[ua] = 1; const sw = axisOf(dir(u)) !== ub;
    out[j] = sw && q.t === 'cut' ? { ...q, a: q.b || q.a, b: q.a } : { ...q };
  });
  return out;
}

// ---------- копии ----------
const FIT_DROP = ['id', 'key'];
// Всё, что относится к детали, одним куском: для копий и буфера обмена
export function takePart(m, built, key) {
  const p = partOf(built, key);
  if (!p || p.prism) return null;
  const sh = m.shape?.[key];
  return clone({
    fp: { name: p.label || p.name, mat: p.mat, ax: 'xyz'[thickAx(p)], box: p.box, edges: p.edges, role: p.name === 'Дверь' && p.hinge ? 'door' : 'panel', ...(p.hinge ? { hinge: p.hinge } : {}), ...(p.grain ? { grain: p.grain } : {}), ...(p.matName ? { matName: p.matName } : {}), ...(p.matK ? { matK: p.matK } : {}), ...(p.ply ? { ply: p.ply } : {}) },
    paint: m.paint?.[key] || (p.mat === 'front' || p.mat === 'body' ? p.decor : null) || null, shape: sh || null, ops: m.ops?.[key] || [],
    sides: m.sides?.[key] || (p.mat === 'front' ? m.sides?.['@front'] : null) || null,
    fits: (m.fit || []).filter((f) => f.key === key).map((f) => { const c = { ...f }; FIT_DROP.forEach((k) => delete c[k]); return c; }),
  });
}
export function putPart(m, built, t, box = t.fp.box) {
  const c = clone(t), fp = freePart({ ...c.fp, box: box.map(R1) });
  fp.id = newId('f');
  (m.free ||= []).push(fp);
  bind(m, built, fp);
  if (c.paint) m.paint[fp.id] = c.paint;
  if (c.sides) (m.sides ||= {})[fp.id] = c.sides;
  if (c.shape && (isShaped(c.shape) || c.shape.tilt || c.shape.bev)) (m.shape ||= {})[fp.id] = c.shape;
  if (c.ops.length) (m.ops ||= {})[fp.id] = c.ops.map((o) => ({ ...o, id: newId('o') }));
  for (const f of c.fits) (m.fit ||= []).push({ ...f, id: newId('h'), key: fp.id });
  return fp.id;
}
export function copyParts(m, built, keys, d = [0, 0, 0]) {
  return keys.map((k) => takePart(m, built, k)).filter(Boolean).map((t) => putPart(m, built, t, t.fp.box.map((v, i) => (i < 3 ? v + d[i] : v))));
}
export const toClip = (m, built, keys) => { const items = keys.map((k) => takePart(m, built, k)).filter(Boolean); return items.length ? { format: 'mebel3d-clip', items } : null; };
// вставка из буфера: at — куда поставить левый нижний задний угол (или рядом с оригиналом)
export function pasteClip(m, built, clip, at = null) {
  if (clip?.format !== 'mebel3d-clip' || !clip.items?.length) return [];
  const B = bounds(clip.items.map((t) => t.fp.box)), d = at ? [0, 1, 2].map((i) => at[i] - B[i]) : [0, 0, 0];
  return clip.items.map((t) => putPart(m, built, t, t.fp.box.map((v, i) => (i < 3 ? v + d[i] : v))));
}
// ряд, сетка: n[i] штук с шагом step[i] по каждой оси (вместе с оригиналом)
export function arrayGrid(m, built, keys, n, step) {
  const ids = [];
  for (let x = 0; x < Math.max(1, n[0] | 0); x++) for (let y = 0; y < Math.max(1, n[1] | 0); y++) for (let z = 0; z < Math.max(1, n[2] | 0); z++) if ((x || y || z) && ids.length < 500) ids.push(...copyParts(m, built, keys, [x * step[0], y * step[1], z * step[2]]));
  return ids;
}
// по кругу: n штук вместе с оригиналом, вокруг оси через точку c, на угол total (360 — полный круг)
export function arrayCircle(m, built, keys, n, axis, c, total = 360, turn = true) {
  const ids = [], full = Math.abs(total) >= 359.99, st = total / (full ? n : Math.max(1, n - 1));
  for (let i = 1; i < Math.min(200, n | 0); i++) for (const t of keys.map((k) => takePart(m, built, k)).filter(Boolean)) {
    const id = putPart(m, built, t);
    rotateHand(m, built, id, qax(axis, st * i), c, turn);
    ids.push(id);
  }
  return ids;
}

// ---------- поворот ----------
function rotateHand(m, built, id, q, pivot, turn = true) {
  const fp = m.free.find((p) => p.id === id), b = fp.box, c = [0, 1, 2].map((i) => mid(b, i)), nc = qrot(q, c.map((v, i) => v - pivot[i])).map((v, i) => v + pivot[i]);
  if (!turn) { [0, 1, 2].forEach((i) => { b[i] = R1(nc[i] - b[i + 3] / 2); }); bind(m, built, fp); return; }
  const sh = ((m.shape ||= {})[id] ||= {}), { g, tilt } = splitQ(qmul(q, tiltQ(sh.tilt))), dir = (v) => qrot(g, v).map((x) => Math.round(x));
  const axA = 'xyz'.indexOf(fp.ax), axB = axisOf(dir([0, 1, 2].map((i) => (i === axA ? 1 : 0)))), size = [0, 0, 0], old = [...b];
  for (let i = 0; i < 3; i++) size[axisOf(dir([0, 1, 2].map((k) => (k === i ? 1 : 0))))] = b[3 + i];
  fp.box = [...nc.map((v, i) => R1(v - size[i] / 2)), ...size];
  if (m.ops?.[id]) m.ops[id] = m.ops[id].map((o) => mapOp(o, axA, old, axB, fp.box, dir));
  if (m.fit) m.fit = m.fit.map((f) => (f.key === id ? mapOp(f, axA, old, axB, fp.box, dir) : f));
  mapShape(sh, axA, old, axB, fp.box, dir);
  fp.ax = 'xyz'[axB];
  if (tilt) sh.tilt = tilt; else delete sh.tilt;
  if (!sh.tilt && !isShaped(sh) && !sh.bev) delete m.shape[id];
  if (tilt) delete fp.rel; else bind(m, built, fp);
}
// Деталь «по правилам» → своя: правило её больше не строит
export function detach(m, built, key) {
  if (isHand(m, key)) return key;
  const t = takePart(m, built, key);
  if (!t) return null;
  const id = putPart(m, built, t);
  dropKey(m, key); (m.edit ||= {})[key] = { off: true };
  for (const g of m.groups || []) g.keys = g.keys.map((k) => (k === key ? id : k));
  return id;
}
export function rotateParts(m, built, keys, axis, deg, pivot = null) {
  const c = pivot || (() => { const b = bounds(keys.map((k) => partOf(built, k)?.box).filter(Boolean)); return [0, 1, 2].map((i) => mid(b, i)); })();
  if (!deg) return keys;
  return keys.map((k) => { const id = detach(m, built, k); if (id) rotateHand(m, built, id, qax(axis, deg), c); return id; }).filter(Boolean);
}

// ---------- отражение ----------
// плоскость поперёк оси axis на координате at. copy — оставить оригинал. Если на месте отражения уже стоит такая же деталь
// (левый и правый бок) — новая не нужна: обработка переносится на неё.
export function mirrorParts(m, built, keys, axis, at, copy = true) {
  const dir = (v) => v.map((x, i) => (i === axis ? -x : x)), out = [];
  for (const key of keys) {
    const p = partOf(built, key);
    if (!p || p.prism) continue;
    const ax = thickAx(p), b = [...p.box], nb = [...b]; nb[axis] = R1(2 * at - b[axis] - b[axis + 3]);
    const flip = (o) => mapOp(o, ax, b, ax, nb, dir);
    const twin = copy && built.parts.find((q) => q.key !== key && q.box.every((v, i) => Math.abs(v - nb[i]) < 1));
    if (twin) {
      (m.ops ||= {})[twin.key] = (m.ops[key] || []).map((o) => ({ ...flip(o), id: newId('o') }));
      m.fit = (m.fit || []).filter((f) => f.key !== twin.key).concat((m.fit || []).filter((f) => f.key === key).map((f) => ({ ...flip(f), id: newId('h'), key: twin.key })));
      if (isShaped(m.shape?.[key]) || m.shape?.[key]?.bev) { const s = m.shape[twin.key] = { ...(m.shape[twin.key]?.tilt ? { tilt: m.shape[twin.key].tilt } : {}), ...clone({ ...m.shape[key], tilt: undefined }) }; mapShape(s, ax, b, ax, nb, dir); }
      out.push(twin.key);
      continue;
    }
    let id = key;
    if (copy) { const t = takePart(m, built, key); id = putPart(m, built, t, nb); } else setPartBox(m, built, key, nb);
    if (m.ops?.[id]) m.ops[id] = m.ops[id].map(flip);
    if (m.fit) m.fit = m.fit.map((f) => (f.key === id ? flip(f) : f));
    const sh = m.shape?.[id];
    if (sh) mapShape(sh, ax, b, ax, nb, dir);
    if (sh?.tilt) { const q = tiltQ(sh.tilt), r = q.map((v, i) => (i === 3 || i === axis ? v : -v)), s = splitQ(r); if (s.tilt) sh.tilt = s.tilt; }
    const fp = m.free.find((x) => x.id === id);
    if (fp && axis === 0 && fp.role === 'door') fp.hinge = fp.hinge === 'r' ? 'l' : 'r';
    else if (!fp && axis === 0 && p.hinge) ((m.doorCfg ||= {})[key] ||= {}).hinge = p.hinge === 'r' ? 'l' : 'r';
    out.push(id);
  }
  return out;
}

// ---------- выравнивание ----------
// side: 0 — по началу (лево, низ, зад), 1 — по середине, 2 — по концу. Опорная деталь — первая выбранная.
export function alignParts(m, built, keys, axis, side) {
  const ref = partOf(built, keys[0])?.box;
  if (!ref) return keys;
  const at = (b) => b[axis] + (b[axis + 3] * side) / 2;
  for (const k of keys.slice(1)) { const p = partOf(built, k); if (p) { const d = [0, 0, 0]; d[axis] = at(ref) - at(p.box); moveParts(m, built, [k], d); } }
  return keys;
}
export function distributeParts(m, built, keys, axis) {
  const ps = keys.map((k) => partOf(built, k)).filter(Boolean).sort((a, b) => a.box[axis] - b.box[axis]);
  if (ps.length < 3) return false;
  const a = ps[0].box[axis], z = Math.max(...ps.map((p) => p.box[axis] + p.box[axis + 3])), gap = (z - a - ps.reduce((s, p) => s + p.box[axis + 3], 0)) / (ps.length - 1);
  let c = a;
  for (const p of ps) { const d = c - p.box[axis]; if (Math.abs(d) > 0.005) setPartBox(m, built, p.key, p.box.map((v, i) => (i === axis ? v + d : v))); c += p.box[axis + 3] + gap; }
  return Math.round(gap * 10) / 10;
}

// ---------- удаление ----------
function dropKey(m, key) {
  for (const f of ['paint', 'sides', 'shape', 'ops', 'edit', 'doorCfg', 'own']) if (m[f]) delete m[f][key];
  if (m.fit) m.fit = m.fit.filter((f) => f.key !== key);
  for (const j of Object.keys(m.joints || {})) if (j.split('|').includes(key)) delete m.joints[j];
}
export function deleteParts(m, keys) {
  for (const key of keys) {
    const hand = isHand(m, key);
    dropKey(m, key);
    if (hand) m.free = m.free.filter((p) => p.id !== key); else (m.edit ||= {})[key] = { off: true };
  }
  for (const g of m.groups || []) g.keys = g.keys.filter((k) => !keys.includes(k));
  m.groups = (m.groups || []).filter((g) => g.keys.length > 1);
}
export const removedKeys = (m) => Object.keys(m.edit || {}).filter((k) => m.edit[k].off);
export function restoreParts(m, keys = removedKeys(m)) { for (const k of keys) if (m.edit?.[k]?.off) delete m.edit[k]; }

// ---------- группы ----------
export function groupParts(m, keys, name = '') {
  const ks = [...new Set(keys)];
  if (ks.length < 2) return null;
  // деталь состоит в одной группе: из прежних уходит
  for (const g of m.groups ||= []) g.keys = g.keys.filter((k) => !ks.includes(k));
  m.groups = m.groups.filter((g) => g.keys.length > 1);
  const g = { id: newId('g'), name: name || `Группа ${m.groups.length + 1}`, keys: ks };
  m.groups.push(g);
  return g;
}
export const groupOf = (m, key) => (m.groups || []).find((g) => g.keys.includes(key)) || null;
export const ungroup = (m, id) => { m.groups = (m.groups || []).filter((g) => g.id !== id); };

// ---------- новая панель ----------
// Пустой проём вокруг точки: от неё в каждую сторону до ближайшей детали (или до края изделия).
export function openingAt(m, built, pt) {
  const dim = [m.W, m.H, m.D], b = [0, 0, 0, ...dim], P = built.parts.filter((p) => !p.prism && !p.tilt && !(p.hinge && p.name === 'Дверь') && p.name !== 'Фасад ящика' && p.name !== 'Дверь-купе');
  if (pt.some((v, i) => v < 0 || v > dim[i])) return null;
  const inn = (p, i) => pt[i] > p.box[i] && pt[i] < p.box[i] + p.box[i + 3];
  if (P.some((p) => [0, 1, 2].every((i) => inn(p, i)))) return null;
  const lo = [0, 0, 0], hi = [...dim];
  for (const i of [1, 0, 2]) for (const p of P) {
    const [a, c] = [0, 1, 2].filter((q) => q !== i);
    if (!inn(p, a) || !inn(p, c)) continue;
    const s = p.box[i], e = s + p.box[i + 3];
    if (e <= pt[i] && e > lo[i]) lo[i] = e;
    if (s >= pt[i] && s < hi[i]) hi[i] = s;
  }
  for (let i = 0; i < 3; i++) { b[i] = lo[i]; b[i + 3] = hi[i] - lo[i]; }
  return b.every((v, i) => i < 3 || v > 20) ? b : null;
}
export const PANEL_KINDS = { v: 'Вертикальная', h: 'Горизонтальная', f: 'Фронтальная' };
// kind v | h | f — в проём op (по точке pt встаёт середина панели); setback — отступ от переднего края
export function addPanel(m, built, kind, op, pt, { t = m.rules.t || 18, setback = 0 } = {}) {
  const i = kind === 'v' ? 0 : kind === 'h' ? 1 : 2, b = [...op];
  b[3 + i] = t;
  if (i === 2) b[2] = op[2] + op[5] - t; // фронтальная — заподлицо с передним краем проёма
  else { b[i] = Math.max(op[i], Math.min(op[i] + op[3 + i] - t, pt[i] - t / 2)); if (setback > 0 && op[5] > setback + 50) b[5] -= setback; }
  const ev = m.rules.edgeVisible || 2, fp = freePart({ name: kind === 'v' ? 'Стойка' : kind === 'h' ? 'Полка' : 'Панель', mat: 'body', ax: 'xyz'[i], box: b.map(R1), edges: i === 2 ? [ev, ev, ev, ev] : [ev, 0, 0, 0] });
  (m.free ||= []).push(fp);
  bind(m, built, fp);
  return fp.id;
}
// Расстояния от граней детали до ближайшего соседа (или края изделия): [лево, низ, зад, право, верх, перед]
export function gapsOf(m, built, key) {
  const p = partOf(built, key), b = p.box, dim = [m.W, m.H, m.D], out = [];
  for (const s of [0, 1]) for (let i = 0; i < 3; i++) {
    const v = s ? b[i] + b[i + 3] : b[i], [o1, o2] = [0, 1, 2].filter((q) => q !== i);
    let d = s ? dim[i] - v : v, who = '';
    for (const q of built.parts) {
      if (q.key === key || q.prism || [o1, o2].some((a) => Math.min(q.box[a] + q.box[a + 3], b[a] + b[a + 3]) - Math.max(q.box[a], b[a]) < 1)) continue;
      const g = s ? q.box[i] - v : v - q.box[i] - q.box[i + 3];
      if (g > -0.6 && g < d + 0.01) { d = g; who = q.key; }
    }
    out.push({ d: R1(d), who });
  }
  return out;
}
// Отступ грани face (0–5, как в gapsOf) — точным числом: двигается только эта грань
export function setGap(m, built, key, face, v) {
  const p = partOf(built, key), g = gapsOf(m, built, key)[face].d, i = face % 3, b = [...p.box], d = v - g;
  if (i === thickAx(p)) b[i] += face < 3 ? d : -d; // поперёк толщины деталь сдвигается целиком
  else if (face < 3) { b[i] += d; b[i + 3] -= d; } else b[i + 3] -= d;
  return setPartBox(m, built, key, b);
}

// Отверстие (или ряд) по щелчку в 3D: at — точка в мм изделия, f — грань коробки 0–5. q = { d, depth, n, step, dir: 'v' | 'h' }
export function drillOps(p, { at, f }, q) {
  const ax = thickAx(p), b = p.box, hv = [ax === 0 ? 2 : 0, ax === 1 ? 2 : 1], [H, V] = sizeHV(ax, b), T = b[3 + ax], step = q.step || 32;
  const row = (from, len) => { const n = Math.min(Math.max(1, q.n | 0), Math.floor((step > 0 ? len - from : from) / Math.abs(step) + 1e-6) + 1); return Math.max(1, n); };
  if (f % 3 === ax) {
    const x = at[hv[0]] - b[hv[0]], y = at[hv[1]] - b[hv[1]], n = q.dir === 'h' ? row(x, H) : row(y, V);
    return [setCenter({ id: newId('o'), t: 'hole', d: q.d, depth: q.depth > 0 && q.depth < T ? q.depth : 0, x: 0, y: 0, ax: x > H / 2 ? 2 : 0, ay: y > V / 2 ? 2 : 0, side: f < 3 ? '-' : '+', ...(n > 1 ? { n, s: step, dir: q.dir === 'h' ? 'h' : 'v' } : {}) }, x, y, H, V)];
  }
  const k = f % 3 === hv[0] ? 0 : 1, r = hv[1 - k], len = b[3 + r], u = at[r] - b[r], z = Math.round(at[ax] - b[ax] - T / 2), n = row(u, len), far = u > len / 2;
  return [{ id: newId('o'), t: 'edge', s: `${k ? 'v' : 'h'}${f < 3 ? 0 : 1}`, au: far ? 2 : 0, u: R1(far ? len - u : u), z: Math.abs(z) < 4 ? 0 : z, d: Math.min(q.d, T - 4), depth: q.depth > 0 ? q.depth : 30, ...(n > 1 ? { n, s2: step } : {}) }];
}

// Какая деталь перекрывает другую в углу. Хранится как m.flip['end|face'] и применяется при построении (rules.js).
export function flipJoint(m, joint) {
  const id = joint.flip || joint.id;
  m.flip ||= {};
  if (m.flip[id]) delete m.flip[id]; else m.flip[id] = true;
}

// ---------- прилипание в 3D ----------
// boxes — что тянем (исходные места), d — сдвиг, others — остальные детали, thr — радиус, мм.
// Возвращает уточнённый сдвиг и подсказки: { axis, at, kind: 'край' | 'середина' | 'сетка' }
export function snapDelta(boxes, d, others, { thr = 12, grid = 0, axes = [0, 1, 2] } = {}) {
  const B = bounds(boxes), out = [...d], hints = [];
  for (const i of axes) {
    const pts = [[B[i], 'e'], [B[i] + B[i + 3] / 2, 'm'], [B[i] + B[i + 3], 'e']];
    let best = null;
    for (const o of others) for (const [t, k] of [[o[i], 'e'], [o[i] + o[i + 3] / 2, 'm'], [o[i] + o[i + 3], 'e']]) for (const [v, kv] of pts) {
      if (k !== kv && !(k === 'm' && kv === 'm')) { if (k === 'm' || kv === 'm') continue; }
      const q = t - v - d[i];
      if (Math.abs(q) <= thr && (!best || Math.abs(q) < Math.abs(best.q) - 1e-6)) best = { q, at: t, kind: o.nm || (k === 'm' ? 'середина' : 'край') };
    }
    if (best) { out[i] = d[i] + best.q; hints.push({ axis: i, at: best.at, kind: best.kind }); }
    else if (grid > 0) { out[i] = Math.round((B[i] + d[i]) / grid) * grid - B[i]; if (d[i]) hints.push({ axis: i, at: B[i] + out[i], kind: 'сетка' }); }
  }
  return { d: out, hints };
}
// измерения: расстояние, угол, площадь по точкам [x, y, z]
export function measure(pts) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const r = {};
  if (pts.length >= 2) { const d = sub(pts[pts.length - 1], pts[pts.length - 2]); r.dist = len(d); r.dx = d.map(Math.abs); }
  if (pts.length >= 3) {
    const n = pts.length, a = sub(pts[n - 3], pts[n - 2]), b = sub(pts[n - 1], pts[n - 2]);
    r.angle = (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (len(a) * len(b) || 1)))) * 180) / Math.PI;
    const s = [0, 0, 0];
    for (let i = 1; i < n - 1; i++) { const u = sub(pts[i], pts[0]), v = sub(pts[i + 1], pts[0]); s[0] += u[1] * v[2] - u[2] * v[1]; s[1] += u[2] * v[0] - u[0] * v[2]; s[2] += u[0] * v[1] - u[1] * v[0]; }
    r.area = len(s) / 2 / 1e6; r.path = pts.slice(1).reduce((q, p, i) => q + len(sub(p, pts[i])), 0);
  }
  return r;
}
// «600», «60 см», «1,2 м», «+35», «600/2», «18*2+4» → мм; null — не число
export function parseLen(s, unit = 'mm') {
  let t = String(s ?? '').toLowerCase().replace(/,/g, '.').replace(/\s+/g, '').replace(/×|х/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const U = { мм: 1, mm: 1, см: 10, cm: 10, м: 1000, m: 1000 }, def = { mm: 1, cm: 10, m: 1000, in: 25.4 }[unit] || 1;
  let any = false;
  t = t.replace(/(\d*\.?\d+)(мм|mm|см|cm|м|m)/g, (_, n, u) => { any = true; return `(${n}*${U[u]})`; });
  if (!t || !/^[\d.+\-*/()]+$/.test(t)) return null;
  // разбор выражения без eval
  let i = 0;
  const num = () => { const r = /^\d*\.?\d+/.exec(t.slice(i)); if (!r) return NaN; i += r[0].length; return +r[0]; };
  const atom = () => { if (t[i] === '-') { i++; return -atom(); } if (t[i] === '+') { i++; return atom(); } if (t[i] === '(') { i++; const v = sum(); if (t[i] !== ')') return NaN; i++; return v; } return num(); };
  const mul = () => { let v = atom(); while (t[i] === '*' || t[i] === '/') { const op = t[i++], w = atom(); v = op === '*' ? v * w : v / w; } return v; };
  const sum = () => { let v = mul(); while (t[i] === '+' || t[i] === '-') { const op = t[i++], w = mul(); v = op === '+' ? v + w : v - w; } return v; };
  const v = sum();
  if (i !== t.length || !Number.isFinite(v)) return null;
  return Math.round(v * (any ? 1 : def) * 1000) / 1000;
}
export { pair };
