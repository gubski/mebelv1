// Комната по фото: камера и размеры считаются по линиям комнаты на снимке, а не угадываются.
// Чистая логика, без DOM. Координаты комнаты — как в room.js: x слева направо, y вверх, z от задней стены к камере (внутри — метры).
// Отметка — отрезок на фото, который лежит на известном ребре комнаты или идёт вдоль известной оси. По отметкам решатель
// находит объектив, поворот и место камеры, ширину W и высоту H; масштаб даёт хотя бы один настоящий размер.
export const EDGES = {
  bc: { name: 'Задняя стена и потолок', wall: 'b' }, bf: { name: 'Задняя стена и пол', wall: 'b' },
  bl: { name: 'Левый угол', wall: 'b' }, br: { name: 'Правый угол', wall: 'b' },
  lc: { name: 'Левая стена и потолок', wall: 'l' }, lf: { name: 'Левая стена и пол', wall: 'l' },
  rc: { name: 'Правая стена и потолок', wall: 'r' }, rf: { name: 'Правая стена и пол', wall: 'r' },
  dx: { name: 'Линия вдоль задней стены', dir: [1, 0, 0] }, dy: { name: 'Вертикаль', dir: [0, 1, 0] }, dz: { name: 'Линия в глубину', dir: [0, 0, 1] },
};
const line3 = (e, H, W) => ({ bc: [[0, H, 0], [W, H, 0]], bf: [[0, 0, 0], [W, 0, 0]], bl: [[0, 0, 0], [0, H, 0]], br: [[W, 0, 0], [W, H, 0]], lc: [[0, H, 0], [0, H, 3]], lf: [[0, 0, 0], [0, 0, 3]], rc: [[W, H, 0], [W, H, 3]], rf: [[W, 0, 0], [W, 0, 3]] })[e];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// p: [ln(f / ширина кадра), yaw, pitch, roll, cx, cy, cz, H, W]
export function camOf(p, w, h) {
  const f = Math.exp(p[0]) * w, [sy, cy, sp, cp, sr, cr] = [Math.sin(p[1]), Math.cos(p[1]), Math.sin(p[2]), Math.cos(p[2]), Math.sin(p[3]), Math.cos(p[3])];
  const R0 = [cy, 0, sy], F0 = [sy, 0, -cy]; // вправо, вперёд
  const F = [F0[0] * cp, -sp, F0[2] * cp], Dn = [-F0[0] * sp, -cp, -F0[2] * sp];
  const X = R0.map((v, i) => v * cr + Dn[i] * sr), Y = Dn.map((v, i) => v * cr - R0[i] * sr);
  return { f, X, Y, F, C: [p[4], p[5], p[6]], H: p[7], W: p[8], u0: w / 2, v0: h / 2, w, h };
}
const homo = (c, v, dir) => { const q = dir ? v : [v[0] - c.C[0], v[1] - c.C[1], v[2] - c.C[2]], z = dot(q, c.F); return [c.f * dot(q, c.X) + c.u0 * z, c.f * dot(q, c.Y) + c.v0 * z, z]; };
// точка комнаты → точка фото (null — за камерой)
export function project(c, P) { const q = homo(c, P); return q[2] > 0.02 ? [q[0] / q[2], q[1] / q[2]] : null; }
export function ray(c, [x, y]) { const a = (x - c.u0) / c.f, b = (y - c.v0) / c.f; return [0, 1, 2].map((i) => c.F[i] + c.X[i] * a + c.Y[i] * b); }
// луч через точку фото до плоскости ось = значение: [x, y, z] или null
export function hit(c, pt, axis, val) { const r = ray(c, pt), t = (val - c.C[axis]) / r[axis]; return Number.isFinite(t) && t > 0.02 ? [0, 1, 2].map((i) => (i === axis ? val : c.C[i] + r[i] * t)) : null; }
export const WALL_AX = { b: [2, 0, 1], l: [0, 0, 1], r: [0, 0, -1], f: [2, 0, -1] };
// Плоскость, отстоящая на d от стены
export const planeOf = (c, wall, d = 0) => (wall === 'b' ? [2, d] : wall === 'l' ? [0, d] : wall === 'r' ? [0, c.W - d] : [1, 0]);

const PRIOR = { f: [Math.log(0.78), 0.3], H: [2.7, 0.35], W: [3.6, 2.5] };
const lenOf = (c, m) => { const [ax, v] = planeOf(c, m.wall || 'floor', m.d || 0), A = hit(c, m.a, ax, v), B = hit(c, m.b, ax, v); return A && B ? Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) : null; };
function residuals(p, d) {
  const c = camOf(p, d.w, d.h), S = 1000 / Math.hypot(d.w, d.h), out = [];
  for (const m of d.marks) {
    const a = [m.x1, m.y1, 1], b = [m.x2, m.y2, 1], k = (S * (m.k || 1)) / 3;
    if (EDGES[m.e]?.dir) {
      const V = homo(c, EDGES[m.e].dir, true), M = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1], l = cross(M, V), n = Math.hypot(l[0], l[1]) || 1e-9;
      out.push((dot(l, a) / n) * k * 0.7);
    } else {
      const L = line3(m.e, c.H, c.W); if (!L) continue;
      const l = cross(homo(c, L[0]), homo(c, L[1])), n = Math.hypot(l[0], l[1]) || 1e-9;
      out.push((dot(l, a) / n) * k, (dot(l, b) / n) * k);
    }
  }
  const real = d.measures.some((m) => !m.soft);
  for (const m of d.measures) { const v = m.t === 'H' ? c.H : m.t === 'W' ? c.W : m.t === 'top' ? hit(c, m.a, ...planeOf(c, m.wall, m.d || 0))?.[1] : lenOf(c, m); out.push((v == null ? 1 : (v - m.v) / m.v) * (m.soft ? (real ? 2 : 14) : 250)); }
  out.push((p[0] - PRIOR.f[0]) / PRIOR.f[1], ((p[7] - PRIOR.H[0]) / PRIOR.H[1]) * (d.measures.length ? 0.15 : 1), ((p[8] - PRIOR.W[0]) / PRIOR.W[1]) * 0.2, p[3] * 6, p[2] * 1.2);
  // камера стоит внутри комнаты и смотрит на заднюю стену
  const pen = (v) => out.push(v > 0 ? v * 20 : 0);
  pen(0.15 - p[4]); pen(p[4] - p[8] + 0.15); pen(0.3 - p[5]); pen(p[5] - p[7] + 0.1); pen(0.6 - p[6]); pen(Math.abs(p[1]) - 1.25);
  return out;
}
const N = 9, sum2 = (r) => r.reduce((s, v) => s + v * v, 0);
function gauss(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let q = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[q][i])) q = j; [M[i], M[q]] = [M[q], M[i]]; const v = M[i][i] || 1e-12; for (let j = 0; j < n; j++) if (j !== i) { const k = M[j][i] / v; if (k) for (let z = i; z <= n; z++) M[j][z] -= k * M[i][z]; } } return M.map((r, i) => r[n] / (r[i] || 1e-12)); }
function normal(p, d, r) {
  const J = []; for (let i = 0; i < N; i++) { const e = 1e-5, q = p.slice(); q[i] += e; const s = residuals(q, d); J.push(s.map((v, k) => (v - r[k]) / e)); }
  return { A: J.map((a) => J.map((b) => a.reduce((s, v, k) => s + v * b[k], 0))), g: J.map((a) => a.reduce((s, v, k) => s + v * r[k], 0)) };
}
function lm(p, d, it) {
  let r = residuals(p, d), S = sum2(r), mu = 1e-2;
  for (let n = 0; n < it; n++) {
    const { A, g } = normal(p, d, r); let ok = false;
    for (let k = 0; k < 8; k++) {
      const st = gauss(A.map((a, i) => a.map((v, j) => (i === j ? v * (1 + mu) + 1e-9 : v))), g.map((v) => -v)), q = p.map((v, i) => v + st[i]); q[7] = Math.max(1.5, Math.min(8, q[7])); q[8] = Math.max(0.6, Math.min(20, q[8]));
      const s = residuals(q, d), Z = sum2(s);
      if (Z < S) { ok = S - Z > 1e-10 * S; p = q; r = s; S = Z; mu = Math.max(1e-9, mu / 6); break; }
      mu *= 5;
    }
    if (!ok) break;
  }
  return { p, S };
}
// Чего не хватает, чтобы посчитать комнату: [текст]
export function missing(marks) {
  const has = (...k) => k.some((e) => marks.some((m) => m.e === e)), out = [];
  if (!has('bc', 'bf', 'dx')) out.push('линия вдоль задней стены');
  if (!has('lc', 'lf', 'rc', 'rf', 'dz')) out.push('линия левой или правой стены');
  if (!has('bf', 'lf', 'rf')) out.push('линия у пола'); if (!has('bc', 'lc', 'rc')) out.push('линия у потолка');
  return out;
}
// marks: [{ e, x1, y1, x2, y2 }] в точках фото w × h; measures: [{ t: 'H'|'W'|'seg', v, wall, d, a, b, soft }], v — в метрах
export function solveRoom({ w, h, marks = [], measures = [] }) {
  const d = { w, h, marks: marks.filter((m) => EDGES[m.e] && Math.hypot(m.x2 - m.x1, m.y2 - m.y1) > 4), measures: measures.filter((m) => m.v > 0) };
  const H0 = d.measures.find((m) => m.t === 'H')?.v || 2.7, W0 = d.measures.find((m) => m.t === 'W')?.v || 3.6;
  let L = []; for (const yaw of [-0.7, -0.35, 0, 0.35, 0.7]) for (const f of [0.55, 0.85, 1.4]) for (const cx of [0.3, 0.7]) L.push(lm([Math.log(f), yaw, 0.03, 0, W0 * cx, 1.5, 4, H0, W0], d, 12));
  L = L.sort((a, b) => a.S - b.S).slice(0, 4).map((q) => lm(q.p, d, 60)).sort((a, b) => a.S - b.S);
  const { p } = L[0], cam = camOf(p, w, h), r = residuals(p, d), { A } = normal(p, d, r);
  // разброс: насколько размер «гуляет» при ошибке отметок около 3 точек на 1000 (так заданы веса)
  const sd = (i) => Math.sqrt(Math.max(0, gauss(A.map((a, k) => a.map((v, j) => v + (k === j ? 1e-9 : 0))), A.map((_, k) => (k === i ? 1 : 0)))[i]));
  const per = d.marks.map((m) => markError(cam, m)), err = per.length ? Math.sqrt(sum2(per) / per.length) : 0;
  return { cam, W: cam.W * 1000, H: cam.H * 1000, sdW: sd(8) * 1000, sdH: sd(7) * 1000, sdF: sd(0), err, per, okW: d.marks.some((m) => ['br', 'rc', 'rf'].includes(m.e)) && d.marks.some((m) => ['bl', 'lc', 'lf'].includes(m.e)) || d.measures.some((m) => m.t === 'W'), scaled: d.measures.some((m) => !m.soft),
    // введённые размеры, которые не сходятся с линиями или друг с другом; линий в глубину маловато — точность низкая
    off: d.measures.filter((m) => !m.soft).some((m) => { const v = m.t === 'H' ? cam.H : m.t === 'W' ? cam.W : lenOf(cam, m); return v == null || Math.abs(v / m.v - 1) > 0.03; }), weak: d.marks.filter((m) => ['lc', 'lf', 'rc', 'rf', 'dz'].includes(m.e)).length < 3 || d.marks.length < 6 };
}
// На сколько точек фото отметка расходится с найденной комнатой
export function markError(c, m) {
  const E = EDGES[m.e], a = [m.x1, m.y1, 1], b = [m.x2, m.y2, 1], l = E.dir ? cross([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1], homo(c, E.dir, true)) : cross(...line3(m.e, c.H, c.W).map((q) => homo(c, q))), n = Math.hypot(l[0], l[1]) || 1e-9;
  return Math.max(Math.abs(dot(l, a)), Math.abs(dot(l, b))) / n;
}
// Каркас комнаты для рисования поверх фото: отрезки [[x1,y1],[x2,y2]] с именем ребра
export function wire(c, D) {
  const seg = (e, P, Q) => { // часть отрезка перед камерой
    const z = (V) => dot([V[0] - c.C[0], V[1] - c.C[1], V[2] - c.C[2]], c.F), a = z(P), b = z(Q), n = 0.05; if (a < n && b < n) return null;
    const mix = (t) => P.map((v, i) => v + (Q[i] - v) * t), A = a < n ? mix((n - a) / (b - a)) : P, B = b < n ? mix((n - a) / (b - a)) : Q; return { e, a: project(c, A), b: project(c, B) };
  };
  const { W, H } = c, d = D || Math.max(1, c.C[2] - 0.1);
  return [seg('bc', [0, H, 0], [W, H, 0]), seg('bf', [0, 0, 0], [W, 0, 0]), seg('bl', [0, 0, 0], [0, H, 0]), seg('br', [W, 0, 0], [W, H, 0]), seg('lc', [0, H, 0], [0, H, d]), seg('lf', [0, 0, 0], [0, 0, d]), seg('rc', [W, H, 0], [W, H, d]), seg('rf', [W, 0, 0], [W, 0, d])].filter((s) => s?.a && s.b);
}
// Прямоугольник на фото (4 угла: лев-верх, прав-верх, прав-низ, лев-низ) → место на стене, мм: { u, w, y, h }.
// u — от левого края стены, если стоять к ней лицом; d — на сколько плоскость фасада отстоит от стены, мм.
export function onWall(c, wall, quad, d = 0, D = 0) {
  const [ax, v] = planeOf(c, wall, d / 1000), P = quad.map((q) => hit(c, q, ax, v)); if (P.some((q) => !q)) return null;
  const s = P.map((q) => (wall === 'b' ? q[0] : wall === 'l' ? D / 1000 - q[2] : q[2])), y = P.map((q) => q[1]);
  const u0 = (s[0] + s[3]) / 2, u1 = (s[1] + s[2]) / 2, y0 = (y[2] + y[3]) / 2, y1 = (y[0] + y[1]) / 2;
  return { u: Math.min(u0, u1) * 1000, w: Math.abs(u1 - u0) * 1000, y: y0 * 1000, h: (y1 - y0) * 1000 };
}
// Точка пола → мм комнаты
export const onFloor = (c, pt) => { const q = hit(c, pt, 1, 0); return q && [q[0] * 1000, q[2] * 1000]; };
// Коробка в комнате (мм, [x,y,z,w,h,d]) → рёбра на фото
export function boxWire(c, [x, y, z, w, h, d]) {
  const P = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]].map(([i, j, k]) => project(c, [(x + i * w) / 1000, (y + j * h) / 1000, (z + k * d) / 1000]));
  return [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].filter(([a, b]) => P[a] && P[b]).map(([a, b]) => [P[a], P[b]]);
}
// Самые длинные видимые глубины: какой глубины комната точно видна на фото, мм
export const seenDepth = (c, marks) => Math.max(0, ...marks.flatMap((m) => (['lf', 'rf'].includes(m.e) ? [[m.x1, m.y1], [m.x2, m.y2]].map((q) => hit(c, q, 1, 0)?.[2] || 0) : ['lc', 'rc'].includes(m.e) ? [[m.x1, m.y1], [m.x2, m.y2]].map((q) => hit(c, q, 1, c.H)?.[2] || 0) : []))) * 1000;

// Подтянуть отрезок к самой резкой границе рядом: g — яркость { w, h, d }, r — на сколько точек искать в сторону
export function snapLine(g, m, r = 10) {
  const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1); if (L < 8) return m;
  const nx = -(m.y2 - m.y1) / L, ny = (m.x2 - m.x1) / L, n = Math.min(80, Math.max(12, Math.round(L / 4)));
  const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= g.w - 1 || j >= g.h - 1) return NaN; const a = x - i, b = y - j, q = j * g.w + i; return (g.d[q] * (1 - a) + g.d[q + 1] * a) * (1 - b) + (g.d[q + g.w] * (1 - a) + g.d[q + g.w + 1] * a) * b; };
  // перепад яркости поперёк линии заранее: [шаг вдоль][сдвиг]
  const T = []; for (let i = 0; i <= n; i++) { const t = i / n, row = []; for (let s = -r; s <= r; s++) { const x = m.x1 + (m.x2 - m.x1) * t + nx * s, y = m.y1 + (m.y2 - m.y1) * t + ny * s, v = at(x + nx * 1.5, y + ny * 1.5) - at(x - nx * 1.5, y - ny * 1.5); row.push(Number.isFinite(v) ? Math.max(-40, Math.min(40, v)) : 0); } T.push(row); }
  let best = null, base = 0;
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    let s = 0; for (let i = 0; i <= n; i++) s += T[i][Math.round(a + ((b - a) * i) / n) + r];
    const q = Math.abs(s) / (n + 1) - 0.06 * (Math.abs(a) + Math.abs(b)) * (10 / r); if (!a && !b) base = q; if (!best || q > best.q) best = { q, a, b };
  }
  if (!best || best.q < Math.max(2.5, base * 1.15)) return m;
  return { ...m, x1: m.x1 + nx * best.a, y1: m.y1 + ny * best.a, x2: m.x2 + nx * best.b, y2: m.y2 + ny * best.b };
}
