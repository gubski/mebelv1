// Обработка деталей: отверстия, вырезы, пазы, перфорация — на любой плоской детали.
// Операции лежат в m.ops[key] = [{ id, t, x, y, ax, ay, w, h, d, r, rot, depth, side, … }].
//
// Координаты операции — «как видно на чертеже детали» (h — по горизонтали, v — по вертикали), мм:
//   деталь спереди (фасады, цоколь)  h = x мира,  v = y мира (снизу вверх)
//   деталь сбоку (бока, перегородки) h = z мира (сзади → вперёд), v = y мира (снизу вверх)
//   деталь сверху (полки, дно)       h = x мира,  v = z мира (сзади → вперёд)
// x, y — центр операции от края: ax/ay 0 — от начала, 1 — от середины, 2 — от дальнего края. Поэтому
// отверстие «60 мм от переднего края» остаётся там же, когда деталь меняет размер.
// depth: 0 — насквозь, иначе глубина в мм с пласти side ('+' — та, что смотрит вперёд / вправо / вверх).
import polygonClipping from 'polygon-clipping';
import { area, bbox, ccw, tracePath } from './shape.js';

const TAU = Math.PI * 2;
const R1 = (v) => Math.round(v * 10) / 10;
export const DRILL_MAX = 40; // до этого диаметра — сверло (карта присадки), больше — фрезеровка по контуру

export const OPS = {
  hole: { name: 'Отверстие', def: { d: 35 } },
  rect: { name: 'Вырез', def: { w: 200, h: 100, r: 5 } },
  slot: { name: 'Продолговатый вырез', def: { w: 160, h: 30 } },
  groove: { name: 'Паз', def: { dir: 'h', h: 4, depth: 8 } },
  perf: { name: 'Перфорация', def: { w: 300, h: 200, d: 10, s: 32, shape: 'round', stagger: true } },
  figure: { name: 'Фигурный вырез', def: { fig: 'oval', w: 160, h: 80 } },
  poly: { name: 'Свой контур', def: {} },
};
export const FIGURES = { oval: 'Овал', arch: 'Арка', hex: 'Шестиугольник', rhomb: 'Ромб', tri: 'Треугольник', half: 'Полукруг', heart: 'Сердце', star: 'Звезда', cloud: 'Облако' };
export const PERF_SHAPES = { round: 'Круглая', square: 'Квадратная', slot: 'Щели' };

// Названия сторон для каждой оси толщины
export const SIDES = { 2: { '+': 'спереди', '-': 'сзади' }, 0: { '+': 'справа', '-': 'слева' }, 1: { '+': 'сверху', '-': 'снизу' } };
export const ANCHORS = {
  2: { h: ['слева', 'от середины', 'справа'], v: ['снизу', 'от середины', 'сверху'] },
  0: { h: ['сзади', 'от середины', 'спереди'], v: ['снизу', 'от середины', 'сверху'] },
  1: { h: ['слева', 'от середины', 'справа'], v: ['сзади', 'от середины', 'спереди'] },
};
// (h, v) ↔ (u, v) плоскости детали: у боков плоскость (y, z), на чертеже горизонталь — z
export const swapHV = (ax) => ax === 0;
const hv2uv = (ax, [h, v]) => (ax === 0 ? [v, h] : [h, v]);
export const sizeHV = (ax, box) => (ax === 0 ? [box[5], box[4]] : ax === 1 ? [box[3], box[5]] : [box[3], box[4]]);

// Центр операции в (h, v) с учётом «от какого края»
const from = (a, v, len) => (a === 1 ? len / 2 + v : a === 2 ? len - v : v);
// Четверть у стороны: rebate 'h0' слева, 'h1' справа, 'v0' снизу, 'v1' сверху — место считается само, держится за край
export const atSide = (o) => o.t === 'groove' && typeof o.rebate === 'string';
export const nearSide = (h, v, H, V) => { const d = [h, H - h, v, V - v]; return ['h0', 'h1', 'v0', 'v1'][d.indexOf(Math.min(...d))]; };
export const setRebate = (o, s) => { o.rebate = s; o.dir = s[0] === 'v' ? 'h' : 'v'; return o; };
export const opCenter = (o, H, V) => (atSide(o) ? (o.rebate[0] === 'v' ? [H / 2, o.rebate[1] === '1' ? V - o.h / 2 : o.h / 2] : [o.rebate[1] === '1' ? H - o.h / 2 : o.h / 2, V / 2]) : [from(o.ax || 0, +o.x || 0, H), from(o.ay || 0, +o.y || 0, V)]);
// Обратно: поставить центр в (h, v), не меняя края отсчёта
export function setCenter(o, h, v, H, V) {
  const back = (a, p, len) => R1(a === 1 ? p - len / 2 : a === 2 ? len - p : p);
  o.x = back(o.ax || 0, h, H); o.y = back(o.ay || 0, v, V);
  if (atSide(o)) o.rebate = o.rebate[0] + (o.rebate[0] === 'v' ? +(v > V / 2) : +(h > H / 2));
  return o;
}

const circle = (cx, cy, r, n = Math.max(20, Math.min(64, Math.round(r * 1.2)))) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((TAU * i) / n), cy + r * Math.sin((TAU * i) / n)]);
function roundRect(w, h, r) {
  const q = Math.max(0, Math.min(r || 0, w / 2, h / 2)), a = w / 2, b = h / 2;
  if (q < 0.05) return [[-a, -b], [a, -b], [a, b], [-a, b]];
  const out = [], n = 8;
  for (const [cx, cy, a0] of [[a - q, -b + q, -TAU / 4], [a - q, b - q, 0], [-a + q, b - q, TAU / 4], [-a + q, -b + q, TAU / 2]]) for (let i = 0; i <= n; i++) { const t = a0 + ((TAU / 4) * i) / n; out.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); }
  return out;
}
// Фигуры в единичном квадрате −0,5…0,5, потом растягиваются до w × h
function figure(k) {
  const P = (n, f) => Array.from({ length: n }, (_, i) => f((TAU * i) / n, i));
  if (k === 'arch') { const o = [[-0.5, -0.5], [0.5, -0.5]]; for (let i = 0; i <= 24; i++) { const t = (Math.PI * i) / 24; o.push([0.5 * Math.cos(t), 0.5 * Math.sin(t)]); } return o; }
  if (k === 'half') { const o = []; for (let i = 0; i <= 28; i++) { const t = (Math.PI * i) / 28; o.push([0.5 * Math.cos(t), Math.sin(t) - 0.5]); } return o; }
  if (k === 'hex') return [[-0.5, 0], [-0.25, -0.5], [0.25, -0.5], [0.5, 0], [0.25, 0.5], [-0.25, 0.5]];
  if (k === 'rhomb') return [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]];
  if (k === 'tri') return [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]];
  if (k === 'heart' || k === 'cloud') {
    const pts = k === 'heart' ? P(48, (t) => [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)])
      : P(72, (t) => { const q = 1 + 0.12 * Math.abs(Math.sin(3 * t)); return [q * Math.cos(t), q * Math.sin(t)]; });
    const [x0, y0, x1, y1] = bbox(pts);
    return pts.map(([x, y]) => [(x - x0) / (x1 - x0) - 0.5, (y - y0) / (y1 - y0) - 0.5]);
  }
  if (k === 'star') {
    const pts = P(10, (t, i) => { const q = i % 2 ? 0.45 : 1; return [q * Math.sin(t), q * Math.cos(t)]; }), [x0, y0, x1, y1] = bbox(pts);
    return pts.map(([x, y]) => [(x - x0) / (x1 - x0) - 0.5, (y - y0) / (y1 - y0) - 0.5]);
  }
  return P(40, (t) => [0.5 * Math.cos(t), 0.5 * Math.sin(t)]);
}
// Точки перфорации: центры в поле w × h с шагом s (в шахматном порядке — со сдвигом рядов)
export function perfCenters(o) {
  const sx = Math.max(o.s || 32, 3), sy = Math.max(o.sy || (o.stagger ? sx / 2 : sx), 3);
  const lx = o.shape === 'slot' ? Math.max(o.len || 40, o.d) : o.d;
  const nx = Math.max(1, Math.floor((o.w - lx) / sx + 1e-6) + 1), ny = Math.max(1, Math.floor((o.h - o.d) / sy + 1e-6) + 1), out = [];
  for (let j = 0; j < ny; j++) {
    const odd = o.stagger && j % 2, k = odd ? nx - 1 : nx;
    for (let i = 0; i < k; i++) out.push([(i - (k - 1) / 2) * sx, (j - (ny - 1) / 2) * sy]);
  }
  return out;
}
export const PERF_LIMIT = 2500;

// Ряд отверстий: n штук с шагом s от первого (минус — в обратную сторону), dir 'h' | 'v'
export const rowOf = (o) => Array.from({ length: Math.max(1, Math.min(200, o.n | 0 || 1)) }, (_, i) => i * (+o.s || 32));

// Точка своего контура: [x, y] или [x, y, { r, h, k }] — скругление, дуга, кривая (как в tracePath)
export const polyNodes = (pts) => pts.map(([x, y, o]) => ({ x, y, ...(o || {}) }));
const polyPts = (pts) => (pts.some((q) => q[2]) ? tracePath(polyNodes(pts)).pts : ccw(pts));
export const mirPt = ([x, y, o], hz) => { const p = hz ? [-x, y] : [x, -y]; if (o) p.push(o.k ? { ...o, k: o.k.map((v, i) => (i % 2 === (hz ? 0 : 1) ? -v : v)) } : { ...o }); return p; };
// Контуры операции в (h, v): [{ pts, c?: [h, v, d] }] (c — это ровный круг)
export function opRings(o, H, V) {
  const [cx, cy] = opCenter(o, H, V), a = ((+o.rot || 0) * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
  const put = (pts) => pts.map(([x, y]) => [cx + x * cs - y * sn, cy + x * sn + y * cs]);
  if (o.t === 'hole') return o.d > 0 ? rowOf(o).map((k) => { const h = cx + (o.dir === 'v' ? 0 : k), v = cy + (o.dir === 'v' ? k : 0); return { pts: circle(h, v, o.d / 2), c: [h, v, +o.d] }; }) : [];
  if (o.t === 'groove') {
    // паз во всю деталь или от/до (a0/a1 — отступы от краёв)
    const hz = o.dir !== 'v', len = hz ? H : V, s0 = +o.a0 || 0, s1 = len - (+o.a1 || 0), w = +o.h || 0;
    if (!(s1 > s0) || !(w > 0)) return [];
    // чуть заходим за край, чтобы паз был открыт с торца
    const e0 = s0 > 0 ? s0 : -1, e1 = +o.a1 > 0 ? s1 : len + 1, out = atSide(o) ? 1 : 0, far = out && o.rebate[1] === '1', q = (hz ? cy : cx) - w / 2 - (out && !far ? 1 : 0);
    if (out) return [{ pts: hz ? [[e0, q], [e1, q], [e1, q + w + 1], [e0, q + w + 1]] : [[q, e0], [q + w + 1, e0], [q + w + 1, e1], [q, e1]] }];
    return [{ pts: hz ? [[e0, q], [e1, q], [e1, q + w], [e0, q + w]] : [[q, e0], [q + w, e0], [q + w, e1], [q, e1]] }];
  }
  if (o.t === 'perf') {
    if (!(o.w > 0 && o.h > 0 && o.d > 0)) return [];
    const cen = perfCenters(o).slice(0, PERF_LIMIT), n = cen.length > 200 ? 12 : 20;
    return cen.map(([x, y]) => {
      const [p] = put([[x, y]]);
      if (o.shape === 'round' || !o.shape) return { pts: circle(p[0], p[1], o.d / 2, n), c: [p[0], p[1], +o.d] };
      const lx = o.shape === 'slot' ? Math.max(o.len || 40, o.d) : o.d;
      return { pts: put(roundRect(lx, +o.d, o.shape === 'slot' ? o.d / 2 : 0).map(([u, v]) => [u + x, v + y])) };
    });
  }
  if (o.t === 'poly') return o.pts?.length > 1 ? [{ pts: put(polyPts(o.pts)) }] : [];
  if (!(o.w > 0 && o.h > 0)) return [];
  if (o.t === 'figure') return [{ pts: put(ccw(figure(o.fig).map(([x, y]) => [x * o.w, y * o.h]))) }];
  return [{ pts: put(roundRect(+o.w, +o.h, o.t === 'slot' ? Math.min(o.w, o.h) / 2 : o.r)) }];
}
// Габарит операции (для ручек на чертеже): w × h без поворота
export function opSize(o, H, V) {
  if (o.t === 'hole') return [o.d, o.d];
  if (o.t === 'groove') return o.dir === 'v' ? [o.h, V] : [H, o.h];
  if (o.t === 'poly') { const [x0, y0, x1, y1] = bbox(o.pts?.length > 1 ? polyPts(o.pts) : [[0, 0]]); return [x1 - x0, y1 - y0]; }
  return [o.w, o.h];
}
const fmt = (v) => String(R1(v)).replace('.', ',');
// Короткая подпись: «отв. Ø60», «вырез 200×100», «паз 4×8»
export function opNote(o) {
  const dep = +o.depth > 0 ? `, глубина ${fmt(o.depth)}` : '';
  const row = o.n > 1 ? `, ряд ${o.n | 0} шт через ${fmt(Math.abs(o.s || 32))}` : '';
  if (o.t === 'edge') return `отв. в торце Ø${fmt(o.d)}${dep}${o.n > 1 ? `, ряд ${o.n | 0} шт через ${fmt(Math.abs(o.s2 || 32))}` : ''}`;
  if (o.t === 'hole') return `отв. Ø${fmt(o.d)}${dep}${o.cs > o.d ? `, зенковка Ø${fmt(o.cs)}` : ''}${row}`;
  if (o.t === 'groove' && o.rebate) return `четверть ${fmt(o.h)}×${fmt(o.depth)}`;
  if (o.t === 'groove') return `паз ${fmt(o.h)}${+o.depth > 0 ? `×${fmt(o.depth)}` : ' насквозь'}`;
  if (o.t === 'perf') return `перфорация ${o.shape === 'slot' ? `${fmt(Math.max(o.len || 40, o.d))}×${fmt(o.d)}` : o.shape === 'square' ? `${fmt(o.d)}×${fmt(o.d)}` : `Ø${fmt(o.d)}`} — ${Math.min(PERF_LIMIT, perfCenters(o).length)} шт${dep}`;
  if (o.t === 'poly') { const [w, h] = opSize(o); return `вырез по контуру ${fmt(w)}×${fmt(h)}${dep}`; }
  if (o.t === 'figure') return `вырез «${(FIGURES[o.fig] || '').toLowerCase()}» ${fmt(o.w)}×${fmt(o.h)}${dep}`;
  return `${o.t === 'slot' ? 'продолговатый вырез' : 'вырез'} ${fmt(o.w)}×${fmt(o.h)}${dep}`;
}

// ---------- Геометрия детали после обработки ----------
const inBox = (b, U, V, e = 0.05) => b[0] > e && b[1] > e && b[2] < U - e && b[3] < V - e;
const hit = (a, b) => a[0] < b[2] + 0.05 && b[0] < a[2] + 0.05 && a[1] < b[3] + 0.05 && b[1] < a[3] + 0.05;
export function inside(pts, [x, y]) {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r; }
  return r;
}
// Есть ли у контуров общий материал: точка одного внутри другого или стороны пересекаются
const segX = (a, b, c, d) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
export const touches = (A, B) => B.some((p) => inside(A, p)) || A.some((p) => inside(B, p)) || A.some((a, i) => B.some((c, j) => segX(a, A[(i + 1) % A.length], c, B[(j + 1) % B.length])));
const q = (pts) => pts.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
const open = (r) => r.slice(0, -1);
// Вычесть контуры из областей [{pts, holes}] . Контуры целиком внутри и ни с кем не пересекаются — просто дырки
// (быстро, и круг остаётся кругом); остальные — через polygon-clipping (вырез у края меняет наружный контур).
function subtract(polys, rings) {
  if (!rings.length) return polys;
  const bb = rings.map((r) => bbox(r.pts));
  const out = [];
  for (const P of polys) {
    const free = [], cut = [], pb = bbox(P.pts), hb = P.holes.map((h) => bbox(h.pts));
    rings.forEach((r, i) => {
      if (!hit(pb, bb[i])) return;
      const ok = r.pts.every((p) => inside(P.pts, p)) && inBox([bb[i][0] - pb[0], bb[i][1] - pb[1], bb[i][2] - pb[0], bb[i][3] - pb[1]], pb[2] - pb[0], pb[3] - pb[1])
        && !hb.some((h) => hit(h, bb[i])) && !bb.some((b, j) => j !== i && hit(b, bb[i]));
      (ok ? free : cut).push(r);
    });
    if (!cut.length) { out.push({ pts: P.pts, holes: [...P.holes, ...free] }); continue; }
    // дырки в стороне от разреза не трогаем — возвращаем как были (у перфорации их сотни)
    const cb = cut.map((r) => bbox(r.pts)), near = P.holes.filter((h, i) => cb.some((b) => hit(b, hb[i]))), far = P.holes.filter((h) => !near.includes(h));
    let res;
    try { res = polygonClipping.difference([q(P.pts), ...near.map((h) => q(h.pts))], ...cut.map((r) => [q(r.pts)])); }
    catch { out.push({ pts: P.pts, holes: [...P.holes, ...free] }); continue; }
    for (const poly of res) {
      const pts = ccw(open(poly[0]));
      // нетронутые круглые дырки остаются кругами (для DXF)
      const holes = poly.slice(1).map((r) => { const o = open(r), b = bbox(o); return near.find((k) => k.c && o.length === k.pts.length && bbox(k.pts).every((v, i) => Math.abs(v - b[i]) < 0.05)) || { pts: o }; });
      out.push({ pts, holes: [...holes, ...[...far, ...free].filter((r) => res.length === 1 || inside(pts, r.pts[0]))] });
    }
  }
  return out;
}

// base — контур детали в (u, v) (прямоугольник или со срезанными углами), ops — операции в (h, v).
// → { pts, holes: [{pts, c}], layers: [{z0, z1, polys}], blind: [{o, rings}], off: [операции мимо детали], pieces }
// z — от «минусовой» пласти (сзади / слева / снизу) к «плюсовой».
export function machineFace({ ax, U, V, T, base, ops }) {
  const [H, W] = ax === 0 ? [V, U] : [U, V];
  const through = [], blind = [], off = [], pb = bbox(base), plain = base.length === 4 && Math.abs(area(base) - (pb[2] - pb[0]) * (pb[3] - pb[1])) < 0.5;
  for (const o of ops) {
    const rings = opRings(o, H, W).map((r) => ({ pts: ccw(r.pts.map((p) => hv2uv(ax, p))), ...(r.c ? { c: [...hv2uv(ax, r.c), r.c[2]] } : {}) })).filter((r) => hit(pb, bbox(r.pts)) && (plain || touches(base, r.pts)));
    if (!rings.length) { off.push(o); continue; }
    if (+o.depth > 0 && o.depth < T - 0.05) blind.push({ o, rings }); else through.push(...rings);
    // зенковка под потай: конус 90°, в 3D — тремя ступенями
    if (o.t === 'hole' && +o.cs > +o.d) { const dp = Math.min(T - 0.2, (o.cs - o.d) / 2); for (const k of [0, 1, 2]) blind.push({ o: { side: o.side, depth: (dp * (k + 1)) / 3 }, rings: rings.map((r) => ({ pts: ccw(circle(r.c[0], r.c[1], (o.cs - ((o.cs - o.d) * (k + 0.5)) / 3) / 2)) })) }); }
  }
  if (!through.length && !blind.length) return { none: true, off };
  const polys = subtract([{ pts: base, holes: [] }], through).sort((a, b) => Math.abs(area(b.pts)) - Math.abs(area(a.pts)));
  if (!polys.length) return { gone: true, off };
  const main = polys[0], pieces = polys.filter((p) => Math.abs(area(p.pts)) > 100).length;
  const cuts = [...new Set([0, T, ...blind.map(({ o }) => (o.side === '-' ? +o.depth : T - o.depth))])].sort((a, b) => a - b);
  const layers = cuts.slice(1).map((z1, i) => {
    const z0 = cuts[i], mid = (z0 + z1) / 2;
    const rs = blind.filter(({ o }) => (o.side === '-' ? mid < o.depth : mid > T - o.depth)).flatMap((b) => b.rings);
    return { z0, z1, polys: subtract([main], rs) };
  });
  return { pts: main.pts, holes: main.holes, layers, blind, off, pieces, H, V: W };
}

// Перевод (u, v) → система детали (x — вдоль L, y — вдоль Wd), как в карте присадки: без зеркала, оси
// совпадают с сеткой drill.js. Купе уже своего полотна на профиль — отступ пополам.
export const byV = (p, U, V) => Math.abs(p.L - V) < Math.abs(p.L - U) - 0.01 || (Math.abs(U - V) < 0.01 && /^Дверь/.test(p.name));
export function toPart(p, U, V) {
  const sw = byV(p, U, V);
  const [ou, ov] = sw ? [(U - p.Wd) / 2, (V - p.L) / 2] : [(U - p.L) / 2, (V - p.Wd) / 2];
  return sw ? ([u, v]) => [v - ov, u - ou] : ([u, v]) => [u - ou, v - ov];
}

// Обратно: (x, y) детали → (h, v) чертежа. Нужно, чтобы показать присадку под фурнитуру там же, где ручную.
export function fromPart(p, ax, box) {
  const [U, V] = ax === 0 ? [box[4], box[5]] : ax === 1 ? [box[3], box[5]] : [box[3], box[4]], sw = byV(p, U, V);
  const [ou, ov] = sw ? [(U - p.Wd) / 2, (V - p.L) / 2] : [(U - p.L) / 2, (V - p.Wd) / 2];
  return ([x, y]) => { const u = sw ? y + ou : x + ou, v = sw ? x + ov : y + ov; return ax === 0 ? [v, u] : [u, v]; };
}

// ---------- Отверстие в торце ----------
// { t: 'edge', s: 'h0' | 'h1' | 'v0' | 'v1' — какой торец (по горизонтали или вертикали детали, начало или конец),
//   u — вдоль торца от начала (au 0), середины (1) или конца (2), z — от середины толщины, d, depth, n и s2 — ряд с шагом }
export function edgePos(o, ax, box, i = 0) {
  const hv = [ax === 0 ? 2 : 0, ax === 1 ? 2 : 1], k = o.s?.[0] === 'v' ? 1 : 0, far = o.s?.[1] === '1', e = hv[k], r = hv[1 - k], len = box[3 + r];
  const u = (o.au === 2 ? len - o.u : o.au === 1 ? len / 2 + o.u : +o.u || 0) + i * (+o.s2 || 32), at = [0, 0, 0];
  at[e] = box[e] + (far ? box[3 + e] : 0); at[r] = box[r] + u; at[ax] = box[ax] + box[3 + ax] / 2 + (+o.z || 0);
  return { at, f: e + (far ? 3 : 0), run: r, len, u, ok: u >= 0 && u <= len };
}
// Копия операции для зеркального места: axis 'h' — слева направо, 'v' — снизу вверх (относительно середины детали)
export function mirrorOp(o, axis = 'h') {
  const c = JSON.parse(JSON.stringify(o)), hz = axis !== 'v', k = hz ? 'x' : 'y', a = hz ? 'ax' : 'ay';
  if (c.t === 'edge') {
    if ((c.s[0] === 'v') !== hz) c.s = c.s[0] + (c.s[1] === '1' ? 0 : 1); // противоположный торец
    else { if (c.au === 1) c.u = -c.u; else c.au = c.au === 2 ? 0 : 2; if (c.n > 1) c.s2 = -(+c.s2 || 32); }
    return c;
  }
  if (atSide(c)) { if ((c.rebate[0] === 'h') === hz) c.rebate = c.rebate[0] + (c.rebate[1] === '1' ? 0 : 1); } else if (c[a] === 1) c[k] = -c[k]; else c[a] = c[a] === 2 ? 0 : 2;
  if (c.rot) c.rot = -c.rot;
  if (c.pts) c.pts = c.pts.map((q) => mirPt(q, hz));
  if (c.t === 'hole' && c.n > 1 && (c.dir === 'v') !== hz) c.s = -(+c.s || 32);
  if (c.t === 'groove' && (c.dir === 'v') !== hz) { const q = c.a0; c.a0 = c.a1; c.a1 = q; }
  return c;
}
