// Стены помещения контуром: любое число углов, любые углы. Чистая геометрия, мм.
// R.room.pts = [{ id, x, z }] — углы по порядку (обход: задняя → правая → передняя → левая); id принадлежит стене,
// которая начинается в этом углу. Нет pts — обычный прямоугольник W × D со стенами b, r, f, l.
// У каждой стены своя система: u — вдоль стены от её ЛЕВОГО края (если стоять к ней лицом), v — от стены внутрь комнаты.
// W и D — всегда габариты контура, контур начинается от 0,0.
import { newId } from './model.js';

const RAD = Math.PI / 180, R1 = (v) => Math.round(v * 10) / 10, clean = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : v);
export const MIN_WALL = 100; // короче стену не делаем

export const isPoly = (R) => (R?.room?.pts?.length || 0) >= 3;
const rectPts = ({ W, D }) => [{ id: 'b', x: 0, z: 0 }, { id: 'r', x: W, z: 0 }, { id: 'f', x: W, z: D }, { id: 'l', x: 0, z: D }];
export const outline = (R) => (isPoly(R) ? R.room.pts : rectPts(R.room));
// порядок стен в списках и в расчёте рядов: задняя и передняя — «сквозные», остальные к ним примыкают
export const wallIds = (R) => (isPoly(R) ? R.room.pts.map((p) => p.id) : ['b', 'l', 'r', 'f']);
export const wallOrder = (R) => { const a = wallIds(R); return [...['b', 'f'].filter((k) => a.includes(k)), ...a.filter((k) => k !== 'b' && k !== 'f')]; };
const norm = (a) => ((a % 360) + 360) % 360;
// стена: начало a, конец b, длина, направление t, внутрь n, поворот r (как у модулей), i — номер
export function wallOf(R, id) {
  const P = outline(R); let i = P.findIndex((p) => p.id === id); if (i < 0) i = 0;
  const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = [(b.x - a.x) / len, (b.z - a.z) / len];
  let r = norm(Math.atan2(-t[1], t[0]) / RAD); if (Math.abs(r - Math.round(r / 90) * 90) < 1e-6) r = norm(Math.round(r / 90) * 90);
  return { id: P[i].id, i, a: [a.x, a.z], b: [b.x, b.z], len: clean(len), t, n: [-t[1], t[0]], r };
}
export const wallLen = (R, id) => (isPoly(R) ? wallOf(R, id).len : id === 'b' || id === 'f' ? R.room.W : R.room.D);
export const wallAt = (R, id, u, v = 0) => { const w = wallOf(R, id); return [w.a[0] + w.t[0] * u + w.n[0] * v, w.a[1] + w.t[1] * u + w.n[1] * v]; };
export const toWall = (w, x, z) => { const dx = x - w.a[0], dz = z - w.a[1]; return [dx * w.t[0] + dz * w.t[1], dx * w.n[0] + dz * w.n[1]]; };
// соседняя стена у конца end (0 — левый край, 1 — правый) → [id, её конец у этого угла, угол внутри комнаты в градусах]
export function linkOf(R, id, end) {
  const P = outline(R), n = P.length, i = wallOf(R, id).i, j = end ? (i + 1) % n : (i - 1 + n) % n;
  return [P[j].id, end ? 0 : 1, angleAt(R, end ? j : i)];
}
export function angleAt(R, i) {
  const P = outline(R), n = P.length, p = P[i], a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
  return norm((Math.atan2(a.z - p.z, a.x - p.x) - Math.atan2(b.z - p.z, b.x - p.x)) / RAD);
}
export const isRight = (deg) => Math.abs(deg - 90) < 0.6;

// ---------- многоугольники ----------
export function insidePoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; }
  return c;
}
export const areaOf = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p.x * q.z - q.x * p.z; }, 0) / 2;
// кусок отрезка p–q внутри выпуклого многоугольника Q (точки по кругу) → [t0, t1] или null
export function clipSeg(p, q, Q) {
  let t0 = 0, t1 = 1; const d = [q[0] - p[0], q[1] - p[1]], s = Math.sign(Q.reduce((a, c, i) => { const e = Q[(i + 1) % Q.length]; return a + c[0] * e[1] - e[0] * c[1]; }, 0)) || 1;
  for (let i = 0; i < Q.length; i++) {
    const a = Q[i], b = Q[(i + 1) % Q.length], nx = -(b[1] - a[1]) * s, nz = (b[0] - a[0]) * s, L = Math.hypot(nx, nz) || 1, k = (nx * d[0] + nz * d[1]) / L, c = (nx * (p[0] - a[0]) + nz * (p[1] - a[1])) / L - 0.5;
    if (Math.abs(k) < 1e-9) { if (c < 0) return null; continue; }
    const t = -c / k; if (k > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}
// отрезок u стены, который попадает в полосу v0…v1 (для выпуклого многоугольника Q в комнате) → [u0, u1] | null
export function spanIn(w, Q, v0, v1) {
  let P = Q.map(([x, z]) => toWall(w, x, z));
  for (const [lim, s] of [[v0, 1], [v1, -1]]) {
    const out = [];
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], da = (a[1] - lim) * s, db = (b[1] - lim) * s; if (da >= 0) out.push(a); if (da * db < 0) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, lim]); } });
    P = out; if (P.length < 3) return null;
  }
  const v = P.map((p) => p[1]); if (Math.max(...v) - Math.min(...v) < 1e-6) return null;
  const u = P.map((p) => p[0]); return [clean(Math.min(...u)), clean(Math.max(...u))];
}
// куда заходят другие стены в полосу глубиной v1 перед этой стеной: острые углы, выступы
export function wallsIn(R, id, v1) {
  if (!isPoly(R)) return [];
  const w = wallOf(R, id), out = [];
  for (const k of wallIds(R)) {
    if (k === id) continue;
    const q = wallOf(R, k), a = toWall(w, ...q.a), b = toWall(w, ...q.b), t = clipSeg(a, b, [[0, 0], [w.len, 0], [w.len, v1], [0, v1]]); if (!t) continue;
    const u = t.map((s) => a[0] + (b[0] - a[0]) * s), lo = Math.min(...u), hi = Math.max(...u);
    out.push([lo < 1.5 ? 0 : lo, hi > w.len - 1.5 ? w.len : hi]);
  }
  return out.filter(([a, b]) => b - a > 1);
}
// четырёхугольник предмета выходит за контур комнаты?
export function outside(R, Q, tol = 1) {
  const P = outline(R), c = [Q.reduce((s, p) => s + p[0], 0) / Q.length, Q.reduce((s, p) => s + p[1], 0) / Q.length];
  if (!insidePoly(P, ...c)) return true;
  const q = Q.map(([x, z]) => { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz) || 1, k = Math.max(0, l - tol * 1.5) / l; return [c[0] + dx * k, c[1] + dz * k]; });
  return P.some((p, i) => { const b = P[(i + 1) % P.length], t = clipSeg([p.x, p.z], [b.x, b.z], q); return t && (t[1] - t[0]) * Math.hypot(b.x - p.x, b.z - p.z) > 1; });
}
// ближайшая точка внутри контура
export function clampIn(R, x, z) {
  const P = outline(R); if (insidePoly(P, x, z)) return [x, z];
  let best = null;
  for (const k of wallIds(R)) { const w = wallOf(R, k), [u] = toWall(w, x, z), c = Math.max(0, Math.min(w.len, u)), p = [w.a[0] + w.t[0] * c, w.a[1] + w.t[1] * c], d = Math.hypot(p[0] - x, p[1] - z); if (!best || d < best.d) best = { d, p }; }
  return best.p;
}
// Разделяющие оси двух выпуклых четырёхугольников
const axesOf = (Q) => Q.map((a, i) => { const b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 1e-6 ? null : [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }).filter(Boolean);
const proj = (Q, e) => { const v = Q.map((p) => p[0] * e[0] + p[1] * e[1]); return [Math.min(...v), Math.max(...v)]; };
export const quadsHit = (A, B, tol = 1) => [...axesOf(A), ...axesOf(B)].every((e) => { const [a0, a1] = proj(A, e), [b0, b1] = proj(B, e); return a1 - b0 > tol && b1 - a0 > tol; });
// На сколько сдвинуть A вдоль направления d, чтобы выйти из B → [вперёд, назад]
export function slideOut(A, B, d) {
  let f = Infinity, b = -Infinity;
  for (const e of [...axesOf(A), ...axesOf(B)]) { const k = d[0] * e[0] + d[1] * e[1]; if (Math.abs(k) < 1e-6) continue; const [a0, a1] = proj(A, e), [b0, b1] = proj(B, e); for (const s of [(b1 - a0) / k, (b0 - a1) / k]) if (s >= 0) f = Math.min(f, s); else b = Math.max(b, s); }
  return [f, b];
}
export function quadGap(A, B) {
  const pt = (p, a, b) => { const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)); return Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[1] - a[1] - (b[1] - a[1]) * t); };
  if (quadsHit(A, B, 0)) return 0;
  let m = Infinity; for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) Q.forEach((a, i) => { m = Math.min(m, pt(p, a, Q[(i + 1) % Q.length])); }); return m;
}

// ---------- правка контура ----------
// Контур годится: углов ≥ 3, стены не короче MIN_WALL, не пересекают себя, обход в нужную сторону → '' или причина
export function badOutline(P) {
  if (P.length < 3) return 'Нужно хотя бы три стены.';
  const n = P.length;
  for (let i = 0; i < n; i++) if (Math.hypot(P[(i + 1) % n].x - P[i].x, P[(i + 1) % n].z - P[i].z) < MIN_WALL) return `Стена получилась бы короче ${MIN_WALL} мм.`;
  const o = (a, b, c) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if ((j + 1) % n === i || i + 1 === j) continue;
    const a = P[i], b = P[i + 1], c = P[j], d = P[(j + 1) % n];
    if (o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)) return 'Стены пересекли бы друг друга.';
  }
  if (areaOf(P) < 0.5e6) return 'Комната получилась бы меньше половины квадратного метра.';
  return '';
}
// Записать новый контур: сдвиг к нулю (вместе со свободно стоящими вещами), W и D — габариты; прямоугольник хранится просто размерами
export function setOutline(R, P) {
  const err = badOutline(P); if (err) return err;
  const x0 = Math.min(...P.map((p) => p.x)), z0 = Math.min(...P.map((p) => p.z)), Q = P.map((p) => ({ id: p.id, x: R1(p.x - x0), z: R1(p.z - z0) }));
  const W = Math.max(...Q.map((p) => p.x)), D = Math.max(...Q.map((p) => p.z));
  if (Math.abs(x0) > 0.05 || Math.abs(z0) > 0.05) {
    for (const it of R.items || []) if (it.wall === 'free') { it.cx = R1((it.cx ?? 0) - x0); it.cz = R1((it.cz ?? 0) - z0); }
    for (const c of R.cols || []) { c.x = R1(c.x - x0); c.z = R1(c.z - z0); }
    if (R.photo) delete R.photo; // камера снимка больше не совпадает с комнатой
  }
  const rect = Q.length === 4 && Q.map((p) => p.id).join('') === 'brfl' && rectPts({ W, D }).every((p, i) => Math.abs(p.x - Q[i].x) < 0.11 && Math.abs(p.z - Q[i].z) < 0.11);
  R.room.W = W; R.room.D = D;
  if (rect) delete R.room.pts; else R.room.pts = Q;
  return '';
}
const copy = (R) => outline(R).map((p) => ({ ...p }));
const cross = (a, ta, b, tb) => { const k = ta[0] * tb[1] - ta[1] * tb[0]; if (Math.abs(k) < 1e-6) return null; const s = ((b[0] - a[0]) * tb[1] - (b[1] - a[1]) * tb[0]) / k; return { x: a[0] + ta[0] * s, z: a[1] + ta[1] * s }; };
export function movePoint(R, id, x, z) { const P = copy(R), p = P.find((q) => q.id === id); if (!p) return 'Нет такого угла.'; p.x = x; p.z = z; return setOutline(R, P); }
// Сдвинуть стену параллельно на d внутрь (минус — наружу): соседние стены удлиняются или укорачиваются, их углы не меняются
export function moveWall(R, id, d) {
  const P = copy(R), n = P.length, w = wallOf(R, id), i = w.i, pr = wallOf(R, P[(i - 1 + n) % n].id), nx = wallOf(R, P[(i + 1) % n].id);
  const o = [w.a[0] + w.n[0] * d, w.a[1] + w.n[1] * d], a = cross(o, w.t, pr.a, pr.t), b = cross(o, w.t, nx.a, nx.t);
  Object.assign(P[i], a || { x: o[0], z: o[1] }); Object.assign(P[(i + 1) % n], b || { x: w.b[0] + w.n[0] * d, z: w.b[1] + w.n[1] * d });
  return setOutline(R, P);
}
// Длина стены: сдвигается стена за её правым концом, все углы остаются
export function setLen(R, id, len) {
  if (!(len >= MIN_WALL && len <= 30000)) return `Длина стены — от ${MIN_WALL} до 30 000 мм.`;
  const w = wallOf(R, id), [nx] = linkOf(R, id, 1), q = wallOf(R, nx), k = -(w.t[0] * q.n[0] + w.t[1] * q.n[1]);
  if (Math.abs(k) < 0.05) { const P = copy(R), p = P[(w.i + 1) % P.length]; p.x = w.a[0] + w.t[0] * len; p.z = w.a[1] + w.t[1] * len; return setOutline(R, P); }
  return moveWall(R, nx, -(len - w.len) * k);
}
// Угол в начале стены id: поворачивается сама стена, её длина остаётся
export function setAngle(R, id, deg) {
  if (!(deg >= 20 && deg <= 340) || Math.abs(deg - 180) < 1) return 'Угол — от 20 до 340°, кроме 180°.';
  const P = copy(R), w = wallOf(R, id), n = P.length, prev = P[(w.i - 1 + n) % n], back = Math.atan2(prev.z - w.a[1], prev.x - w.a[0]), a = back - deg * RAD, p = P[(w.i + 1) % n];
  p.x = w.a[0] + Math.cos(a) * w.len; p.z = w.a[1] + Math.sin(a) * w.len;
  return setOutline(R, P);
}
// Новый угол на стене (стена делится): всё, что стояло дальше, переходит на новую стену
export function addPoint(R, id, u) {
  const w = wallOf(R, id); if (!(u >= MIN_WALL && u <= w.len - MIN_WALL)) return { err: `От угла до угла нужно хотя бы ${MIN_WALL} мм.` };
  const P = copy(R), nid = newId('w'), at = wallAt(R, id, u); P.splice(w.i + 1, 0, { id: nid, x: at[0], z: at[1] });
  const err = setOutline(R, P); if (err) return { err };
  for (const o of onWall(R, id)) if ((o.u || 0) >= u - 0.5) { o.wall = nid; o.u = R1(o.u - u); }
  return { id: nid };
}
export const onWall = (R, id) => [...(R.items || []), ...(R.openings || []), ...(R.marks || [])].filter((o) => o.wall === id);
// Убрать угол: две стены становятся одной
export function delPoint(R, id) {
  const P = copy(R), n = P.length; if (n <= 3) return 'В комнате хотя бы три стены.';
  const i = P.findIndex((p) => p.id === id), prev = P[(i - 1 + n) % n].id, L = wallLen(R, prev), Q = P.filter((p) => p.id !== id);
  const list = onWall(R, id), err = setOutline(R, Q); if (err) return err;
  for (const o of list) { o.wall = prev; o.u = R1((o.u || 0) + L); }
  return '';
}
// Готовые формы от габаритов комнаты
export const SHAPES = { rect: 'Прямоугольная', L: 'Г-образная', cut: 'Со срезанным углом', bay: 'С эркером' };
export function shapeRoom(R, k) {
  const { W, D } = R.room, r = (v) => Math.round(v / 50) * 50;
  const P = { rect: rectPts({ W, D }),
    L: [{ id: 'b', x: 0, z: 0 }, { id: 'r', x: W, z: 0 }, { id: 'f', x: W, z: r(D * 0.55) }, { id: 'w5', x: r(W * 0.55), z: r(D * 0.55) }, { id: 'w6', x: r(W * 0.55), z: D }, { id: 'l', x: 0, z: D }],
    cut: [{ id: 'b', x: 0, z: 0 }, { id: 'w5', x: W - r(Math.min(W, D) * 0.3), z: 0 }, { id: 'r', x: W, z: r(Math.min(W, D) * 0.3) }, { id: 'f', x: W, z: D }, { id: 'l', x: 0, z: D }],
    bay: [{ id: 'b', x: 0, z: 0 }, { id: 'w5', x: r(W * 0.25), z: 0 }, { id: 'w6', x: r(W * 0.25) + 500, z: -500 }, { id: 'w7', x: W - r(W * 0.25) - 500, z: -500 }, { id: 'w8', x: W - r(W * 0.25), z: 0 }, { id: 'r', x: W, z: 0 }, { id: 'f', x: W, z: D }, { id: 'l', x: 0, z: D }] }[k];
  return P ? adopt(R, P) : 'Нет такой формы.';
}
// Новый контур целиком: предметы стен, которых больше нет, переходят на самую похожую стену
export function adopt(R, P) {
  if (areaOf(P) < 0) P = P.slice().reverse().map((p, i, a) => ({ x: p.x, z: p.z, id: a[(i + 1) % a.length].id })); // обход в другую сторону: стена принадлежит своему началу
  const old = new Map(wallIds(R).map((k) => [k, wallOf(R, k)])), err = setOutline(R, P); if (err) return err;
  const now = wallIds(R).map((k) => wallOf(R, k));
  for (const o of [...(R.items || []), ...(R.openings || []), ...(R.marks || [])]) {
    if (o.wall === 'free' || !old.has(o.wall)) continue;
    let w = now.find((q) => q.id === o.wall);
    if (!w) { const q = old.get(o.wall); w = now.slice().sort((a, b) => (b.n[0] * q.n[0] + b.n[1] * q.n[1]) * 1e5 + b.len - (a.n[0] * q.n[0] + a.n[1] * q.n[1]) * 1e5 - a.len)[0]; o.wall = w.id; }
    const s = o.m ? o.m.W : o.W ?? o.w ?? 0; o.u = Math.max(0, Math.min(w.len - s, o.u || 0));
  }
  return '';
}
// Соседний угол по той же линии: к чему прилипает угол при перетаскивании
export function snapPoint(R, id, x, z, { step = 50, near = 60, free = false } = {}) {
  if (free) return [Math.round(x), Math.round(z)];
  const P = outline(R), i = P.findIndex((p) => p.id === id), n = P.length; let X = Math.round(x / step) * step, Z = Math.round(z / step) * step;
  const by = [P[(i + 1) % n], P[(i - 1 + n) % n], ...P.filter((p) => p.id !== id)], a = by.find((p) => Math.abs(p.x - x) < near), b = by.find((p) => Math.abs(p.z - z) < near);
  if (a) X = a.x; if (b) Z = b.z; return [X, Z];
}
// Габарит комнаты числом: у контура двигается дальняя половина углов — форма и углы у них сохраняются
export function resizeRoom(R, k, v) {
  if (!isPoly(R)) { R.room[k] = v; return ''; }
  const a = k === 'W' ? 'x' : 'z', c = R.room[k], d = v - c; return setOutline(R, copy(R).map((p) => ({ ...p, [a]: p[a] > c / 2 ? p[a] + d : p[a] })));
}
// Нарисованный контур (просто точки) → углы с id: по обходу, без лишних точек на прямой; самые длинные стены
// на своих сторонах получают привычные имена (задняя, правая, передняя, левая)
export function drawn(pts) {
  let P = pts.map(([x, z]) => ({ x, z })); if (areaOf(P) < 0) P.reverse();
  P = P.filter((p, i) => { const n = P.length, a = P[(i - 1 + n) % n], b = P[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return Math.abs((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / l > 2; });
  const n = P.length, W = P.map((p, i) => { const b = P[(i + 1) % n], l = Math.hypot(b.x - p.x, b.z - p.z) || 1; return { l, n: [-(b.z - p.z) / l, (b.x - p.x) / l] }; });
  for (const [id, x, z] of [['b', 0, 1], ['r', -1, 0], ['f', 0, -1], ['l', 1, 0]]) { const i = W.map((w, k) => k).filter((k) => !P[k].id && W[k].n[0] * x + W[k].n[1] * z > 0.9).sort((p, q) => W[q].l - W[p].l)[0]; if (i !== undefined) P[i].id = id; }
  P.forEach((p) => { p.id ||= newId('w'); });
  const k = Math.max(0, P.findIndex((p) => p.id === 'b')); return [...P.slice(k), ...P.slice(0, k)].map(({ id, x, z }) => ({ id, x, z }));
}
// Контур, отодвинутый наружу на d (пол под стенами, толщина стен)
export function grow(R, d) {
  const P = outline(R), n = P.length;
  return P.map((p, i) => { const a = wallOf(R, P[(i - 1 + n) % n].id), b = wallOf(R, p.id), sx = a.n[0] + b.n[0], sz = a.n[1] + b.n[1], k = 1 + a.n[0] * b.n[0] + a.n[1] * b.n[1], c = Math.min(d * 3, d / Math.max(k, 0.05)); return [p.x - sx * c, p.z - sz * c]; });
}
export const floorArea = (R) => Math.abs(areaOf(outline(R))) / 1e6;
export const wallTitle = (R, id, names) => names[id] || `Стена ${wallOf(R, id).i + 1}`;
