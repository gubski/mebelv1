// Деталь → то, из чего её складывает Базис: положение, контур (отрезки, дуги, окружности; внутренние вырезы — в том же
// списке), кромка по элементам контура и пазы (траектория + профиль). Чистая геометрия, без записи файла.
// Как устроены пазы и отверстия, проверено на файлах, сохранённых самим Базисом (официальные примеры BazisSoft/scripts, MIT):
// профиль паза: x — от траектории влево по ходу, y — по толщине от нижней пласти; отверстие насквозь — окружность в контуре.
import { frameOf } from './marks.js';
import { thickAx } from './joints.js';
import { faceAxes, area } from './shape.js';
import { tiltQ, qrot } from './partops.js';

const S = Math.SQRT1_2, AX = 'xyz', TAU = Math.PI * 2;
export const qmul = (a, b) => { const [x, y, z, w] = a, [X, Y, Z, W] = b; return [w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z]; };
const conj = ([x, y, z, w]) => [-x, -y, -z, w];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// как поставить прямоугольник a×b, чтобы получить коробку box с толщиной по оси ax
export function placement(box, ax) {
  const [x, y, z, w, h, d] = box;
  if (ax === 'x') return { a: d, b: h, T: w, p: [x + w, y, z], q: [0, -S, 0, S] };
  if (ax === 'y') return { a: w, b: d, T: h, p: [x, y, z + d], q: [-S, 0, 0, S] };
  return { a: w, b: h, T: d, p: [x, y, z], q: [0, 0, 0, 1] };
}

// ---------- многоугольник → отрезки, дуги, окружность ----------
function circ3(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-9) return null;
  const A = a[0] ** 2 + a[1] ** 2, B = b[0] ** 2 + b[1] ** 2, C = c[0] ** 2 + c[1] ** 2;
  const o = [(A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / d, (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / d];
  return { o, r: dist(o, a) };
}
const TOL = 0.02, STEP = 0.7; // отклонение от дуги, мм; шаг ломаной дуги — не крупнее 40°
export function segsOf(ring) {
  let P = ring.filter((p, i) => dist(p, ring[(i + 1) % ring.length]) > 0.005);
  const n = P.length; if (n < 3) return [];
  if (n >= 12) { const c = circ3(P[0], P[Math.floor(n / 3)], P[Math.floor((2 * n) / 3)]); if (c && P.every((p, i) => Math.abs(dist(c.o, p) - c.r) < TOL && dist(p, P[(i + 1) % n]) < c.r * STEP)) return [{ k: 'C', cx: c.o[0], cy: c.o[1], r: c.r }]; }
  // начинаем с самого длинного отрезка — он не середина дуги
  let s = 0; for (let i = 1; i < n; i++) if (dist(P[i], P[(i + 1) % n]) > dist(P[s], P[(s + 1) % n]) + 1e-6) s = i;
  P = [...P.slice(s), ...P.slice(0, s)]; P.push(P[0]);
  const out = [], turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
  for (let i = 0; i < n;) {
    let e = i + 1;
    if (i + 3 <= n) {
      const c = circ3(P[i], P[i + 1], P[i + 2]), l0 = dist(P[i], P[i + 1]), t = turn(P[i], P[i + 1], P[i + 2]);
      if (c && t && l0 < c.r * STEP && Math.abs(dist(P[i + 1], P[i + 2]) - l0) < l0 * 0.05) {
        let j = i + 2;
        while (j + 1 <= n && Math.abs(dist(c.o, P[j + 1]) - c.r) < TOL && turn(P[j - 1], P[j], P[j + 1]) === t && dist(P[j], P[j + 1]) < l0 * 1.05) j++;
        if (j - i >= 3) { out.push({ k: 'A', cx: c.o[0], cy: c.o[1], x1: P[i][0], y1: P[i][1], x2: P[j][0], y2: P[j][1], dir: t > 0 ? 1 : 0 }); e = j; }
      }
    }
    if (e === i + 1) out.push({ k: 'L', x1: P[i][0], y1: P[i][1], x2: P[e][0], y2: P[e][1] });
    i = e;
  }
  return out;
}
// середина элемента контура
export function midOf(e) {
  if (e.k === 'L') return [(e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2];
  if (e.k === 'C') return [e.cx + e.r, e.cy];
  let a = Math.atan2(e.y1 - e.cy, e.x1 - e.cx), b = Math.atan2(e.y2 - e.cy, e.x2 - e.cx); const r = Math.hypot(e.x1 - e.cx, e.y1 - e.cy);
  if (e.dir) { while (b <= a) b += TAU; } else while (b >= a) b -= TAU;
  return [e.cx + r * Math.cos((a + b) / 2), e.cy + r * Math.sin((a + b) / 2)];
}
const toLine = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return dist(p, [a[0] + t * dx, a[1] + t * dy]); };
const rectEl = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d]) => ({ k: 'L', x1: a, y1: b, x2: c, y2: d }));
const polyEl = (P) => P.map((a, i) => { const b = P[(i + 1) % P.length]; return { k: 'L', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }; });
const lineEl = (a, b) => [{ k: 'L', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }];

// Деталь изделия или помещения → { kind: 'panel' | 'profile', p, q, T, els, outer — сколько элементов у внешнего контура,
// butts: [{ i — номер элемента, e — толщина кромки }], cuts: [{ name, path, prof }], tex 0|1|2, lost: ['что не передалось'] }
export function b3dGeom(part, G = [0, 0, 0]) {
  const p = part.at ? { ...part, box: part.at.box } : part, lost = [];
  const prism = p.prism, ax = prism ? 1 : p.face ? p.face.ax : thickAx(p);
  const box = prism ? [p.box[0], prism.y0, p.box[2], p.box[3], prism.h, p.box[5]] : p.box;
  const pl = placement(box, AX[ax]), [ua, va] = faceAxes(ax), inv = conj(pl.q);
  const local = (w) => { const r = qrot(inv, w.map((v, i) => v - pl.p[i])); return [r[0], r[1]]; };
  const world = (u, v) => { const w = [0, 0, 0]; w[ax] = box[ax]; w[ua] = u; w[va] = v; return w; };
  const uv = prism ? ([x, z]) => local(world(x, z)) : ([u, v]) => local(world(box[ua] + u, box[va] + v));
  // контур
  const outer0 = prism ? prism.pts : p.face?.pts || [[0, 0], [box[3 + ua], 0], [box[3 + ua], box[3 + va]], [0, box[3 + va]]];
  const holes = (prism ? prism.holes : p.face?.holes) || [];
  const plain = !prism && !p.face;
  const O = outer0.map(uv), ring = area(O) < 0 ? [...O].reverse() : O;
  const outer = plain ? rectEl(0, 0, pl.a, pl.b) : segsOf(ring), els = [...outer, ...holes.flatMap((h) => segsOf(h.map(uv)))];
  // кромка
  const butts = [], E = p.edges || [];
  if (prism) {
    const alongX = Math.abs(p.L - p.box[3]) <= Math.abs(p.L - p.box[5]);
    if (!p.bent) outer.forEach((e, i) => { // сторона — по тому, куда смотрит участок: в системе Базиса y идёт назад
      const m = midOf(e), nx = e.k === 'A' ? (m[0] - e.cx) * (e.dir ? 1 : -1) : e.y2 - e.y1, ny = e.k === 'A' ? (m[1] - e.cy) * (e.dir ? 1 : -1) : e.x1 - e.x2;
      const side = Math.abs(ny) >= Math.abs(nx) ? (ny < 0 ? 0 : 1) : nx < 0 ? 2 : 3, k = alongX ? side : [3, 2, 1, 0][side];
      if (+E[k] > 0) butts.push({ i, e: +E[k], k });
    });
  } else {
    const f = frameOf({ ...p, tilt: undefined }), lp = ([x, y]) => local(f.at(x, y, 0));
    const runs = p.band ? p.band.filter((r) => r.e > 0).flatMap((r) => r.pts.slice(1).map((q, i) => ({ a: lp(r.pts[i]), b: lp(q), e: r.e })))
      : [[[0, p.Wd], [p.L, p.Wd]], [[0, 0], [p.L, 0]], [[0, 0], [0, p.Wd]], [[p.L, 0], [p.L, p.Wd]]].map(([a, b], k) => ({ a: lp(a), b: lp(b), e: +E[k] || 0, k })).filter((r) => r.e > 0);
    outer.forEach((e, i) => { const m = midOf(e), h = runs.map((r) => [toLine(r.a, r.b, m), r]).filter(([d]) => d < 0.6).sort((x, y) => x[0] - y[0])[0]; if (h) butts.push({ i, e: h[1].e, k: h[1].k }); });
  }
  // пазы, карманы, четверти: p.mill (в системе детали) и глухие отверстия, поставленные вручную
  const cuts = [], T = pl.T, zUp = qrot(pl.q, [0, 0, 1])[ax] > 0, band = (minus, d) => (minus === zUp ? [0, d] : [T - d, T]);
  if (!prism && (p.mill?.length || p.drills?.length)) {
    const f = frameOf({ ...p, tilt: undefined }), lp = ([x, y]) => local(f.at(x, y, 0)), isMinus = (s) => /слева|сзади|снизу|левая|внутр/.test(s || '');
    const disc = (c, d, dep, minus, name) => { const [z0, z1] = band(minus, dep), r = d / 4; cuts.push({ name, path: [{ k: 'C', cx: c[0], cy: c[1], r }], prof: rectEl(-r, z0, r, z1) }); };
    for (const q of p.mill || []) {
      const minus = isMinus(q.side), [z0, z1] = band(minus, q.depth), P = q.pts.map(lp);
      if (q.c) { disc(lp([q.c[0], q.c[1]]), q.c[2], q.depth, minus, q.note || 'Карман круглый'); continue; }
      const R = rectOf(P);
      if (R) { cuts.push({ name: q.note || 'Паз', path: lineEl(R.a, R.b), prof: rectEl(-R.w / 2, z0, R.w / 2, z1) }); if (!R.exact) lost.push(`${q.note || 'карман'}: концы прямые, без скругления`); }
      else lost.push(q.note || 'карман фигурный');
    }
    for (const h of p.drills || []) if (h.op && h.face[0] !== 'E' && typeof h.depth === 'number' && h.depth < T) for (const c of h.all || [[h.x, h.y]]) disc(lp(c), h.d, h.depth, isMinus(h.side), `Отверстие Ø${h.d}`);
    const en = (p.drills || []).filter((h) => h.op && h.face[0] === 'E').length; if (en) lost.push(`отверстия в торцах: ${en}`);
    if ((p.drills || []).some((h) => h.cs > h.d)) lost.push('зенковка');
  }
  // торцы под углом: клин вдоль торца
  if (p.face?.bev?.some((d) => d)) {
    const [U, V] = [box[3 + ua], box[3 + va]], Q = [[[0, 0], [0, V]], [[U, 0], [U, V]], [[0, 0], [U, 0]], [[0, V], [U, V]]];
    p.face.bev.forEach((deg, i) => {
      if (!deg) return;
      let [a, b] = Q[i].map(uv); const c = uv([U / 2, V / 2]); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [a, b] = [b, a]; // деталь — слева по ходу
      const t = Math.tan((Math.abs(deg) * Math.PI) / 180) * T, short = deg > 0 === zUp ? 0 : T; // плюс — короче «минусовая» пласть
      cuts.push({ name: `Торец под углом ${String(Math.round(Math.abs(deg) * 100) / 100).replace('.', ',')}°`, path: lineEl(a, b), prof: polyEl(short ? [[0, 0], [t, T], [0, T]] : [[0, 0], [t, 0], [0, T]]) });
    });
  }
  // место: наклон детали и поворот модуля в помещении
  let P = pl.p, q = pl.q;
  const turn = (qr, c, to = c) => { P = qrot(qr, P.map((v, i) => v - c[i])).map((v, i) => v + to[i]); q = qmul(qr, q); };
  if (p.tilt) turn(tiltQ(p.tilt), [0, 1, 2].map((i) => box[i] + box[i + 3] / 2));
  if (part.at) { const a = ((part.at.r || 0) * Math.PI) / 360; turn([0, Math.sin(a), 0, Math.cos(a)], [0, 0, 0], part.at.O); }
  P = P.map((v, i) => v + G[i]);
  return { kind: prism && prism.h > Math.max(p.T * 1.6, 60) ? 'profile' : 'panel', p: P, q, T, a: pl.a, b: pl.b, els, outer: outer.length, butts, cuts, lost, ax, dirOf: (d) => { const w = qrot(inv, d); return Math.abs(w[0]) >= Math.abs(w[1]) ? 1 : 2; } };
}
// Прямоугольный или вытянутый с круглыми концами карман → ось и ширина
function rectOf(P) {
  const Q = P.filter((a, i) => dist(a, P[(i + 1) % P.length]) > 0.01);
  if (Q.length === 4) {
    const l = [dist(Q[0], Q[1]), dist(Q[1], Q[2])], k = l[0] >= l[1] ? 0 : 1, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const dot = (Q[1][0] - Q[0][0]) * (Q[2][0] - Q[1][0]) + (Q[1][1] - Q[0][1]) * (Q[2][1] - Q[1][1]); if (Math.abs(dot) > l[0] * l[1] * 0.002) return null;
    return k ? { a: m(Q[0], Q[1]), b: m(Q[2], Q[3]), w: l[0], exact: true } : { a: m(Q[1], Q[2]), b: m(Q[3], Q[0]), w: l[1], exact: true };
  }
  const s = segsOf(area(Q) < 0 ? [...Q].reverse() : Q), L = s.filter((e) => e.k === 'L' && Math.hypot(e.x2 - e.x1, e.y2 - e.y1) > 1), A = s.filter((e) => e.k === 'A');
  if (L.length !== 2 || A.length !== 2) return null;
  const w = 2 * Math.hypot(A[0].x1 - A[0].cx, A[0].y1 - A[0].cy), c0 = [A[0].cx, A[0].cy], c1 = [A[1].cx, A[1].cy], d = dist(c0, c1), u = [(c1[0] - c0[0]) / d, (c1[1] - c0[1]) / d];
  return { a: [c0[0] - (u[0] * w) / 2, c0[1] - (u[1] * w) / 2], b: [c1[0] + (u[0] * w) / 2, c1[1] + (u[1] * w) / 2], w, exact: false };
}
