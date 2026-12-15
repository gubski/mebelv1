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
