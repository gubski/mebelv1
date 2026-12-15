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
// | {t:'round', a} (скругление радиусом a). Срез на всю ширину = косой торец (трапеция).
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
    return { t: k.t === 'round' ? 'round' : 'cut', a, b };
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
export function panelOutline(U, V, corners, step = 8) {
  const { c, fixed } = fitCorners(U, V, corners);
  const P = [[0, 0], [U, 0], [U, V], [0, V]];
  const du = [1, -1, -1, 1], dv = [1, 1, -1, -1]; // куда внутрь детали от угла
  const pts = [];
  for (let i = 0; i < 4; i++) {
    const k = c[i], [x, y] = P[i];
    if (!k) { pts.push([x, y]); continue; }
    // приходим по стороне u = const (углы 0, 2) или v = const (углы 1, 3)
    const first = i % 2 === 0 ? [x, y + dv[i] * k.b] : [x + du[i] * k.a, y];
    const last = i % 2 === 0 ? [x + du[i] * k.a, y] : [x, y + dv[i] * k.b];
    if (k.t === 'cut') { pts.push(first, last); continue; }
    const cx = x + du[i] * k.a, cy = y + dv[i] * k.a;
    const a0 = Math.atan2(first[1] - cy, first[0] - cx);
    let a1 = Math.atan2(last[1] - cy, last[0] - cx);
    if (a1 < a0) a1 += TAU;
    for (let s = 0; s <= step; s++) { const a = a0 + ((a1 - a0) * s) / step; pts.push([cx + k.a * Math.cos(a), cy + k.a * Math.sin(a)]); }
  }
  // совпадающие соседние точки (срез на всю сторону) — убрать
  const out = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; });
  return { pts: out, fixed, corners: c };
}
// Контур для раскроя (u — вдоль длины L, v — вдоль ширины Wd): если деталь длиннее по v — поворот на 90°.
export const toCutCoords = (pts, U, V) => (U >= V ? pts.map(([u, v]) => [u, v]) : pts.map(([u, v]) => [v, U - u]));
