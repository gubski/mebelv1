// Фигурные детали: контуры в плане (x, z), мм. Деталь с полем prism = { pts, holes?, y0, h, bevel? } —
// вертикальная «призма»: контур pts в плане, вытянутый вверх от y0 на h. Так рисуются гнутые (по дуге)
// панели, рифлёная облицовка, столешница с круглым торцом и вырезом, полукруглые полки и дно.
// box у такой детали — охватывающий прямоугольник (для раскроя, выделения и размеров).

const TAU = Math.PI * 2;

// Точки дуги: центр (cx, cz), радиус r, углы a0 → a1 (рад; 0 — вдоль +x, π/2 — вдоль +z), шаг ≤ step мм.
export function arcPts(cx, cz, r, a0, a1, step = 25) {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / step));
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; });
}

// Рельеф рейки: смещение наружу в точке u (мм вдоль поверхности). Рейка — полуэллипс шириной rib и глубиной dep,
// между рейками зазор gap (0 — вплотную).
function ribOff(u, f) {
  const p = f.rib + (f.gap || 0), k = ((u % p) + p) % p;
  if (k > f.rib) return 0;
  const q = (2 * k) / f.rib - 1;
  return f.dep * Math.sqrt(Math.max(0, 1 - q * q));
}
// Точки лицевой поверхности с рейками вдоль пути длиной len: at(s) → [x, z, nx, nz] (точка и нормаль наружу).
function ribbed(len, at, f) {
  const out = [];
  if (!f) { const n = Math.max(1, Math.ceil(len / 25)); for (let i = 0; i <= n; i++) { const [x, z] = at((len * i) / n); out.push([x, z]); } return out; }
  // рейки целые: подгоняем ширину, чтобы на длину пришлось целое число реек
  const pitch0 = f.rib + (f.gap || 0), cnt = Math.max(1, Math.round(len / pitch0)), k = len / cnt / pitch0;
  const ff = { rib: f.rib * k, gap: (f.gap || 0) * k, dep: f.dep };
  const per = 8, n = cnt * per;
  for (let i = 0; i <= n; i++) {
    const s = (len * i) / n, [x, z, nx, nz] = at(s), o = ribOff(s, ff);
    out.push([x + nx * o, z + nz * o]);
  }
  return out;
}

// Гнутая панель (сектор кольца): внутренний радиус ri, наружный ro, углы a0 → a1; flute — рейки снаружи.
export function bentProfile(cx, cz, ri, ro, a0, a1, flute = null) {
  const len = Math.abs(a1 - a0) * ro, dir = Math.sign(a1 - a0) || 1;
  const outer = ribbed(len, (s) => { const a = a0 + (dir * s) / ro, c = Math.cos(a), sn = Math.sin(a); return [cx + ro * c, cz + ro * sn, c, sn]; }, flute);
  const inner = arcPts(cx, cz, ri, a1, a0);
  return ccw([...outer, ...inner]);
}
// Прямая панель вдоль x от x0 до x1, лицо на z = zf (рейки наружу в сторону dz = ±1), толщина t.
export function flatProfile(x0, x1, zf, t, dz, flute = null) {
  const face = ribbed(x1 - x0, (s) => [x0 + s, zf, 0, dz], flute);
  return ccw([...face, [x1, zf - dz * t], [x0, zf - dz * t]]);
}
// Прямоугольник со скруглённым торцом (столешница острова): x0..x1, z0..z1; round — 'l' | 'r' | 'both' | 'none'.
export function slabOutline(x0, x1, z0, z1, round = 'r') {
  const zc = (z0 + z1) / 2, R = (z1 - z0) / 2, pts = [];
  if (round === 'r' || round === 'both') pts.push(...arcPts(x1 - R, zc, R, -Math.PI / 2, Math.PI / 2)); else pts.push([x1, z0], [x1, z1]);
  if (round === 'l' || round === 'both') pts.push(...arcPts(x0 + R, zc, R, Math.PI / 2, (3 * Math.PI) / 2)); else pts.push([x0, z1], [x0, z0]);
  return ccw(pts);
}
// Полукруг (дно, крыша, полка круглого торца): центр (cx, cz), радиус r, «наружу» вправо (dir 1) или влево (−1).
export function halfDisc(cx, cz, r, dir = 1) {
  const a0 = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  return ccw(arcPts(cx, cz, r, a0, a0 + Math.PI));
}
export const rectPts = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Площадь со знаком (> 0 — против часовой в осях x → z)
export const area = (pts) => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export const ccw = (pts) => (area(pts) < 0 ? pts.slice().reverse() : pts);
export function bbox(pts) {
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
// Длина контура (для кромки по дуге)
export const perimeter = (pts) => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
export const arcLen = (r, a0, a1) => Math.abs(a1 - a0) * r;
export { TAU };

// ---------- Форма плоской детали: срезанные и скруглённые углы, косой торец ----------
// Деталь лежит в своей плоскости (u, v) — две оси коробки кроме оси толщины, по порядку x → y → z.
// Углы по кругу: 0 (0,0) → 1 (U,0) → 2 (U,V) → 3 (0,V). Угол: null | {t:'cut', a, b} (срез: a — вдоль u, b — вдоль v)
// | {t:'round', a} (скругление радиусом a) | {t:'notch', a, b} (прямоугольный вырез угла). Срез на всю ширину = косой торец (трапеция).
export const faceAxes = (ax) => [0, 1, 2].filter((i) => i !== ax);
// Названия углов для каждой оси толщины (как деталь видно спереди / сбоку / сверху).
export const CORNER_NAMES = {
  2: ['Низ слева', 'Низ справа', 'Верх справа', 'Верх слева'],
  0: ['Низ сзади', 'Верх сзади', 'Верх спереди', 'Низ спереди'],
  1: ['Слева сзади', 'Справа сзади', 'Справа спереди', 'Слева спереди'],
};
// Размеры углов, урезанные так, чтобы соседние срезы не заходили друг за друга. fixed — пришлось урезать.
export function fitCorners(U, V, corners) {
  const c = [0, 1, 2, 3].map((i) => {
    const k = corners?.[i];
    if (!k || !(k.a > 0)) return null;
    const a = +k.a, b = k.t === 'round' ? a : +(k.b > 0 ? k.b : k.a);
    return { t: k.t === 'round' || k.t === 'notch' ? k.t : 'cut', a, b };
  });
  let fixed = false;
  // по u: углы 0+1 (низ) и 3+2 (верх); по v: углы 0+3 и 1+2
  const lim = (i, j, key, len) => {
    const s = (c[i]?.[key] || 0) + (c[j]?.[key] || 0);
    if (s <= len + 1e-6) return;
    fixed = true;
    const k = len / s;
    for (const x of [c[i], c[j]]) if (x) x[key] *= k;
  };
  lim(0, 1, 'a', U); lim(3, 2, 'a', U); lim(0, 3, 'b', V); lim(1, 2, 'b', V);
  for (const x of c) if (x?.t === 'round') { const r = Math.min(x.a, x.b); x.a = x.b = r; }
  return { c, fixed };
}
// Углы → точки контура (их же правит редактор формы: «свой контур» начинается с того, что есть)
export function cornerNodes(U, V, corners) {
  const { c, fixed } = fitCorners(U, V, corners);
  const P = [[0, 0], [U, 0], [U, V], [0, V]], du = [1, -1, -1, 1], dv = [1, 1, -1, -1], nodes = []; // du, dv — куда внутрь детали от угла
  for (let i = 0; i < 4; i++) {
    const k = c[i], [x, y] = P[i];
    if (!k) { nodes.push({ x, y }); continue; }
    if (k.t === 'round') { nodes.push({ x, y, r: k.a }); continue; }
    // приходим по стороне u = const (углы 0, 2) или v = const (углы 1, 3)
    const A = { x, y: y + dv[i] * k.b }, B = { x: x + du[i] * k.a, y };
    const [first, last] = i % 2 === 0 ? [A, B] : [B, A];
    nodes.push(first, ...(k.t === 'notch' ? [{ x: x + du[i] * k.a, y: y + dv[i] * k.b }] : []), last);
  }
  return { nodes, corners: c, fixed };
}
export function panelOutline(U, V, corners) {
  const { nodes, corners: c, fixed } = cornerNodes(U, V, corners), t = tracePath(nodes);
  return { pts: t.pts, fixed: fixed || t.fixed, corners: c, trace: t };
}

// ---------- Контур из прямых, дуг и кривых ----------
// Точки по кругу: { x, y, r — скругление в этой точке, h — выгиб дуги до следующей точки (мм; плюс — наружу, минус — внутрь),
//   k: [dx1, dy1, dx2, dy2] — кривая до следующей точки (усы от начала и от конца), e — кромка на этом участке }.
// → { pts — ломаная против часовой (отклонение ≤ 0,05 мм), segs — точные участки, area, len — точные, fixed — радиус пришлось урезать, cross — пересекает сам себя }
export const arcR = (chord, h) => (chord * chord / 4 + h * h) / (2 * Math.abs(h));
// выгиб по радиусу: меньшая дуга; радиус меньше половины хорды невозможен — тогда полукруг
export const arcH = (chord, r) => (r <= chord / 2 ? chord / 2 : r - Math.sqrt(r * r - (chord * chord) / 4));
const bez = (s, t) => { const q = 1 - t; return [0, 1].map((i) => q * q * q * s.a[i] + 3 * q * q * t * s.c1[i] + 3 * q * t * t * s.c2[i] + t * t * t * s.b[i]); };
// точки участка без последней
export function segPts(s, tol = 0.05) {
  if (s.t === 'line') return [s.a];
  if (s.t === 'curve') { const l = Math.hypot(s.c1[0] - s.a[0], s.c1[1] - s.a[1]) + Math.hypot(s.c2[0] - s.c1[0], s.c2[1] - s.c1[1]) + Math.hypot(s.b[0] - s.c2[0], s.b[1] - s.c2[1]), n = Math.max(8, Math.min(64, Math.ceil(l / 12))); return Array.from({ length: n }, (_, i) => bez(s, i / n)); }
  const n = Math.max(4, Math.min(180, Math.ceil(s.sweep / (2 * Math.acos(Math.max(0.5, 1 - tol / s.r)))))), a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]), d = s.ccw ? 1 : -1;
  return Array.from({ length: n }, (_, i) => { const a = a0 + (d * s.sweep * i) / n; return [s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]; });
}
const cutX = (a, b, c, d) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < -1e-6 && s(c, d, a) * s(c, d, b) < -1e-6; };
export function selfCross(pts) {
  const n = pts.length; if (n > 700) return false;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if ((i || j < n - 1) && cutX(pts[i], pts[i + 1], pts[j], pts[(j + 1) % n])) return true;
  return false;
}
export function tracePath(list) {
  let N = list.map((q, i) => ({ ...q, p: [+q.x || 0, +q.y || 0], i }));
  const raw = area(N.map((q) => q.p));
  if (raw < 0) { // против часовой: участок переходит к другой точке, усы меняются местами
    const n = N.length, s = N;
    N = s.map((_, j) => { const a = s[n - 1 - j], g = s[(2 * n - 2 - j) % n]; return { p: a.p, r: a.r, h: g.h, k: g.k && [g.k[2], g.k[3], g.k[0], g.k[1]], e: g.e, i: g.i, n: a.i }; });
  } else N.forEach((q) => { q.n = q.i; });
  N = N.filter((q, i) => { const b = N[(i + 1) % N.length]; return N.length < 3 || Math.hypot(q.p[0] - b.p[0], q.p[1] - b.p[1]) > 0.01; });
  const n = N.length, S = N.map((q, i) => {
    const a = q.p, b = N[(i + 1) % n].p, c = Math.hypot(b[0] - a[0], b[1] - a[1]), o = { a, b, i: q.i, ...(q.e != null ? { e: q.e } : {}) };
    if (Array.isArray(q.k)) return { t: 'curve', ...o, c1: [a[0] + q.k[0], a[1] + q.k[1]], c2: [b[0] + q.k[2], b[1] + q.k[3]] };
    if (!(Math.abs(+q.h) > 0.05) || c < 0.01) return { t: 'line', ...o };
    const h = +q.h, s = Math.sign(h), r = arcR(c, h), nx = (b[1] - a[1]) / c, ny = -(b[0] - a[0]) / c, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; // (nx, ny) — наружу
    return { t: 'arc', ...o, r, c: [m[0] + nx * (h - s * r), m[1] + ny * (h - s * r)], sweep: 4 * Math.atan((2 * Math.abs(h)) / c), ccw: h > 0 };
  });
  // скругления: только между двумя прямыми; соседние делят длину участка между собой
  let fixed = false; const F = Array(n).fill(null), L = S.map((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
  for (let i = 0; i < n; i++) {
    const A = S[(i + n - 1) % n], B = S[i], r = +N[i].r;
    if (!(r > 0.05) || A.t !== 'line' || B.t !== 'line') continue;
    const u = [(A.a[0] - A.b[0]) / L[(i + n - 1) % n], (A.a[1] - A.b[1]) / L[(i + n - 1) % n]], v = [(B.b[0] - B.a[0]) / L[i], (B.b[1] - B.a[1]) / L[i]];
    const th = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    if (th > Math.PI - 1e-3 || th < 1e-3) continue;
    F[i] = { r, t: r / Math.tan(th / 2), th, u, v };
  }
  for (let i = 0; i < n; i++) { const a = F[i], b = F[(i + 1) % n], s = (a?.t || 0) + (b?.t || 0); if (s > L[i] + 1e-6) { fixed = true; for (const f of [a, b]) if (f) { const k = L[i] / s; f.r *= k; f.t *= k; } } }
  const segs = [];
  for (let i = 0; i < n; i++) {
    const f = F[i], g = F[(i + 1) % n], s = { ...S[i] }, P = N[i].p;
    if (f) {
      const a = [P[0] + f.u[0] * f.t, P[1] + f.u[1] * f.t], b = [P[0] + f.v[0] * f.t, P[1] + f.v[1] * f.t], w = [f.u[0] + f.v[0], f.u[1] + f.v[1]], l = Math.hypot(...w), d = f.r / Math.sin(f.th / 2);
      segs.push({ t: 'arc', a, b, r: f.r, c: [P[0] + (w[0] / l) * d, P[1] + (w[1] / l) * d], sweep: Math.PI - f.th, ccw: f.v[0] * f.u[1] - f.v[1] * f.u[0] > 0, node: N[i].n });
      s.a = b;
    }
    if (g) s.b = [s.b[0] + g.u[0] * g.t, s.b[1] + g.u[1] * g.t];
    if (s.t !== 'line' || Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.01) segs.push(s);
  }
  let A = 0, len = 0;
  for (const s of segs) {
    A += (s.a[0] * s.b[1] - s.b[0] * s.a[1]) / 2;
    if (s.t === 'line') s.len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    else if (s.t === 'arc') { s.len = s.r * s.sweep; A += (s.ccw ? 1 : -1) * (s.r * s.r / 2) * (s.sweep - Math.sin(s.sweep)); }
    else { const q = Array.from({ length: 201 }, (_, i) => bez(s, i / 200)); s.len = 0; for (let i = 1; i < q.length; i++) s.len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); A += area([...q]); }
    len += s.len;
  }
  const pts = segs.flatMap((s) => segPts(s));
  return { segs, pts, area: A, len, fixed, cross: selfCross(pts) };
}
// Участок в других координатах (loc — перенос точки, может зеркалить)
export function mapSeg(s, loc) {
  const o = { ...s, a: loc(s.a), b: loc(s.b) }, z = loc([0, 0]), i = loc([1, 0]), j = loc([0, 1]);
  if (s.c) o.c = loc(s.c);
  if (s.c1) { o.c1 = loc(s.c1); o.c2 = loc(s.c2); }
  if (s.t === 'arc' && (i[0] - z[0]) * (j[1] - z[1]) - (i[1] - z[1]) * (j[0] - z[0]) < 0) o.ccw = !s.ccw;
  return o;
}

// ---------- Свой контур детали: m.shape[key].p ----------
// Точки — как на чертеже детали (h, v — см. machine.js), с отсчётом от краёв: { x, y, ax, ay } (0 — от начала, 1 — от середины,
// 2 — от дальнего края), поэтому контур тянется вместе с деталью. Остальное — как в tracePath.
const fromEdge = (a, v, len) => (a === 1 ? len / 2 + v : a === 2 ? len - v : v);
const toEdge = (a, p, len) => Math.round((a === 1 ? p - len / 2 : a === 2 ? len - p : p) * 100) / 100;
export const nodeAt = (n, H, V) => ({ ...n, x: Math.min(H, Math.max(0, fromEdge(n.ax || 0, +n.x || 0, H))), y: Math.min(V, Math.max(0, fromEdge(n.ay || 0, +n.y || 0, V))) });
// поставить точку в (h, v): отсчёт — от ближайшего края (середина — если точно посередине)
export function setNode(n, h, v, H, V, keep = false) {
  const x = Math.min(H, Math.max(0, h)), y = Math.min(V, Math.max(0, v));
  if (!keep) { n.ax = Math.abs(x - H / 2) < 0.05 ? 1 : x > H / 2 ? 2 : 0; n.ay = Math.abs(y - V / 2) < 0.05 ? 1 : y > V / 2 ? 2 : 0; }
  n.x = toEdge(n.ax || 0, x, H); n.y = toEdge(n.ay || 0, y, V);
  return n;
}
export const isShaped = (sh) => sh?.p?.length > 1 || !!sh?.c?.some((k) => k && k.a > 0);
// Точки контура на чертеже (h, v): свои или из углов. swap — деталь стоит боком (плоскость y, z — на чертеже горизонталь z)
export function shapeNodes(sh, H, V, swap) {
  if (sh?.p?.length > 1) return sh.p.map((n) => nodeAt(n, H, V));
  const { nodes } = cornerNodes(swap ? V : H, swap ? H : V, sh?.c);
  return (swap ? nodes.slice().reverse().map((n) => ({ ...n, x: n.y, y: n.x })) : nodes);
}
const swapNode = (n) => ({ ...n, x: n.y, y: n.x, ...(n.k ? { k: [n.k[1], n.k[0], n.k[3], n.k[2]] } : {}) });
export function shapeTrace(sh, U, V, ax) {
  if (!(sh?.p?.length > 1)) return panelOutline(U, V, sh?.c);
  const sw = ax === 0, t = tracePath(shapeNodes(sh, sw ? V : U, sw ? U : V, sw).map((n) => (sw ? swapNode(n) : n)));
  return { pts: t.pts, fixed: t.fixed, corners: [], trace: t, own: true };
}
// Где на контуре какая кромка: [{ e, len, pts }] в системе детали. Сторона — по тому, куда смотрит участок
// (кромка сторон: [верх y = Wd, низ y = 0, начало x = 0, конец x = L]); своя кромка участка (e) важнее.
export function bandRuns(trace, loc, edges) {
  const flip = area(trace.pts.map(loc)) < 0 ? -1 : 1, out = [];
  for (const s of trace.segs) {
    const P = [...segPts(s), s.b].map(loc), raw = P.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), 0) || 1, k = s.len / raw;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], nx = dy * flip, ny = -dx * flip, l = Math.hypot(dx, dy) * k;
      const side = Math.abs(ny) > Math.abs(nx) - 1e-6 ? (ny > 0 ? 0 : 1) : nx < 0 ? 2 : 3, e = s.e != null ? +s.e : +edges[side] || 0, last = out[out.length - 1];
      if (last && last.e === e) { last.len += l; last.pts.push(P[i]); } else out.push({ e, len: l, pts: [P[i - 1], P[i]] });
    }
  }
  return out;
}
// Кромка детали по толщинам, мм: { 2: 1200, 0.4: 800 }
export function edgeMm(p) {
  const o = {};
  if (p.band) { for (const b of p.band) if (b.e > 0) o[b.e] = (o[b.e] || 0) + b.len; return o; }
  (p.edges || []).forEach((e, i) => { if (e) o[e] = (o[e] || 0) + (i < 2 ? p.L : p.Wd); });
  return o;
}

// Склейка в толщину: припуск заготовки на сторону — пакет опиливают в размер после склейки
export const GLUE_EXTRA = 10;
// Угол торцов m.shape[key].bev {h0,h1,v0,v1: градусы} → [u0, u1, v0, v1]. Плюс — короче «минусовая» пласть (сзади / слева / снизу)
export const BEV_MAX = 60;
export function bevUV(b, ax) {
  if (!b || !Object.values(b).some((v) => +v)) return null;
  const g = (k) => Math.max(-BEV_MAX, Math.min(BEV_MAX, +b[k] || 0));
  return ax === 0 ? [g('v0'), g('v1'), g('h0'), g('h1')] : [g('h0'), g('h1'), g('v0'), g('v1')];
}
