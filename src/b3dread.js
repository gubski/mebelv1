// Панель из файла Базиса → деталь «С нуля»: коробка, наклон, контур с дугами, вырезы, отверстия, пазы и кромка по сторонам.
// Что понять не удалось (фигурный профиль фрезы, траектория из нескольких участков), остаётся в детали как есть и
// возвращается при экспорте. Чистая геометрия.
import { area, faceAxes } from './shape.js';
import { splitQ, qrot, tiltQ } from './partops.js';
import { midOf } from './b3dgeom.js';
import { frameOf } from './marks.js';

const R2 = (v) => Math.round(v * 100) / 100, R1 = (v) => Math.round(v * 10) / 10, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TAU = Math.PI * 2;
const sweep = (e) => { let d = Math.atan2(e.y2 - e.cy, e.x2 - e.cx) - Math.atan2(e.y1 - e.cy, e.x1 - e.cx); if (e.dir) while (d <= 1e-9) d += TAU; else while (d >= -1e-9) d -= TAU; return d; };
const at = (e, t) => { if (e.k === 'L') return [e.x1 + (e.x2 - e.x1) * t, e.y1 + (e.y2 - e.y1) * t]; const a = (e.k === 'C' ? 0 : Math.atan2(e.y1 - e.cy, e.x1 - e.cx)) + (e.k === 'C' ? TAU : sweep(e)) * t, r = e.k === 'C' ? e.r : Math.hypot(e.x1 - e.cx, e.y1 - e.cy); return [e.cx + r * Math.cos(a), e.cy + r * Math.sin(a)]; };
const flip = (e) => ({ ...e, x1: e.x2, y1: e.y2, x2: e.x1, y2: e.y1, ...(e.k === 'A' ? { dir: e.dir ? 0 : 1 } : {}) });
// Элементы контура идут в файле вразнобой: собираем замкнутые кольца по общим концам. i — номер элемента в файле.
export function ringsOf(els) {
  const left = els.map((e, i) => ({ ...e, i })), out = [];
  while (left.length) {
    const e = left.shift(); if (e.k === '?') continue;
    if (e.k === 'C') { out.push({ els: [e], closed: true }); continue; }
    const r = [e], S = [e.x1, e.y1]; let end = [e.x2, e.y2], ok = dist(S, end) < 0.05;
    while (!ok) {
      const k = left.findIndex((q) => q.k !== 'C' && q.k !== '?' && (dist([q.x1, q.y1], end) < 0.05 || dist([q.x2, q.y2], end) < 0.05)); if (k < 0) break;
      let [q] = left.splice(k, 1); if (dist([q.x1, q.y1], end) >= 0.05) q = flip(q);
      r.push(q); end = [q.x2, q.y2]; ok = dist(S, end) < 0.05;
    }
    out.push({ els: r, closed: ok });
  }
  for (const r of out) r.pts = r.els.flatMap((e) => (e.k === 'L' ? [at(e, 0)] : Array.from({ length: e.k === 'C' ? 48 : 16 }, (_, i) => at(e, i / (e.k === 'C' ? 48 : 16)))));
  return out;
}
export function extent(els) { // габарит с учётом выпуклости дуг
  const P = els.flatMap((e) => (e.k === '?' ? [] : e.k === 'L' ? [at(e, 0), at(e, 1)] : [...(e.k === 'A' ? [at(e, 0), at(e, 1)] : []), ...[0, 1, 2, 3].map((q) => (q * Math.PI) / 2).filter((a) => { if (e.k === 'C') return true; const s = sweep(e), a0 = Math.atan2(e.y1 - e.cy, e.x1 - e.cx); let d = a - a0; if (s > 0) { while (d < 0) d += TAU; return d < s; } while (d > 0) d -= TAU; return d > s; }).map((a) => { const r = e.k === 'C' ? e.r : Math.hypot(e.x1 - e.cx, e.y1 - e.cy); return [e.cx + r * Math.cos(a), e.cy + r * Math.sin(a)]; })]));
  return [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))];
}
// Прямоугольник по осям: [x0, y0, x1, y1] или null
const rectOf = (r) => { if (r.els.length !== 4 || r.els.some((e) => e.k !== 'L' || (Math.abs(e.x2 - e.x1) > 0.02 && Math.abs(e.y2 - e.y1) > 0.02))) return null; return extent(r.els); };

// el — контур, cuts — [{ name, prof, path }] (элементы), T — место панели {p, q}, th — толщина, butts — [{ i, e }] номер элемента → толщина кромки
export function readPanel({ el, cuts = [], T, th, butts = [] }) {
  const [x0, y0, x1, y1] = extent(el), world = ([x, y, z = 0]) => qrot(T.q, [x, y, z]).map((v, i) => v + T.p[i]);
  const { g, tilt } = splitQ(T.q), c = world([(x0 + x1) / 2, (y0 + y1) / 2, th / 2]), h = qrot(g, [(x1 - x0) / 2, (y1 - y0) / 2, th / 2]).map(Math.abs);
  const box = [...c.map((v, i) => v - h[i]), ...h.map((v) => 2 * v)].map(tilt ? R2 : R1), n = qrot(g, [0, 0, 1]), ax = n.findIndex((v) => Math.abs(v) > 0.5), zUp = n[ax] > 0;
  // точка панели → чертёж детали (h, v) от угла коробки; у наклонной — до поворота
  const [ua, va] = faceAxes(ax), lc = [(x0 + x1) / 2, (y0 + y1) / 2];
  const hv = ([x, y]) => { const w = qrot(g, [x - lc[0], y - lc[1], 0]), u = w[ua] + box[3 + ua] / 2, v = w[va] + box[3 + va] / 2; return ax === 0 ? [v, u] : [u, v]; };
  const [H, V] = ax === 0 ? [box[5], box[4]] : ax === 1 ? [box[3], box[5]] : [box[3], box[4]];
  const o = hv([0, 0]), ex = hv([1, 0]), ey = hv([0, 1]), mir = (ex[0] - o[0]) * (ey[1] - o[1]) - (ex[1] - o[1]) * (ey[0] - o[0]) < 0;
  const map = (e) => (e.k === 'C' ? { ...e, ...(([a, b]) => ({ cx: a, cy: b }))(hv([e.cx, e.cy])) } : { ...e, ...(([a, b]) => ({ x1: a, y1: b }))(hv([e.x1, e.y1])), ...(([a, b]) => ({ x2: a, y2: b }))(hv([e.x2, e.y2])), ...(e.k === 'A' ? { ...(([a, b]) => ({ cx: a, cy: b }))(hv([e.cx, e.cy])), dir: (e.dir ? 1 : 0) ^ (mir ? 1 : 0) } : {}) });
  const rings = ringsOf(el.map(map)), miss = []; rings.sort((a, b) => Math.abs(area(b.pts)) - Math.abs(area(a.pts)));
  const main = rings[0], eOf = new Map(butts.map((b) => [b.i, b.e])), ops = [];
  // кольцо → точки «своего контура»: дуги — выгибом (больше 120° делим), кромка — на своём участке
  const nodes = (r, band) => {
    let E = r.els; if (area(r.pts) < 0) E = E.slice().reverse().map(flip);
    return E.flatMap((e) => {
      const b = band ? { e: eOf.get(e.i) || 0 } : {};
      if (e.k === 'L') return [{ x: e.x1, y: e.y1, ...b }];
      const s = e.k === 'C' ? TAU : sweep(e), k = Math.ceil(Math.abs(s) / 2.1), rad = e.k === 'C' ? e.r : Math.hypot(e.x1 - e.cx, e.y1 - e.cy), sag = rad * (1 - Math.cos(Math.abs(s) / k / 2)) * Math.sign(s);
      return Array.from({ length: k }, (_, i) => { const [x, y] = at(e, i / k); return { x, y, h: sag, ...b }; });
    });
  };
  let shape = null;
  if (main?.closed) {
    const r = rectOf(main);
    if (!r) shape = { p: nodes(main, true).map((q) => { const a = q.x > H / 2 ? 2 : 0, b = q.y > V / 2 ? 2 : 0; return { x: R2(a ? H - q.x : q.x), y: R2(b ? V - q.y : q.y), ax: a, ay: b, ...(q.h ? { h: Math.round(q.h * 1e4) / 1e4 } : {}), ...(q.e != null ? { e: q.e } : {}) }; }) };
    for (const q of rings.slice(1)) {
      if (!q.closed) { miss.push('незамкнутый вырез'); continue; }
      ops.push(hole(q));
    }
  } else if (el.length) miss.push('контур не замкнут');
  function hole(q) {
    const e = q.els[0]; if (e.k === 'C') return { t: 'hole', x: R2(e.cx), y: R2(e.cy), d: R2(2 * e.r), depth: 0 };
    const r = rectOf(q); if (r) return { t: 'rect', x: R2((r[0] + r[2]) / 2), y: R2((r[1] + r[3]) / 2), w: R2(r[2] - r[0]), h: R2(r[3] - r[1]), r: 0, depth: 0 };
    const b = extent(q.els), m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return { t: 'poly', x: R2(m[0]), y: R2(m[1]), pts: nodes(q).map((n) => [R2(n.x - m[0]), R2(n.y - m[1]), ...(n.h ? [{ h: Math.round(n.h * 1e4) / 1e4 }] : [])]), depth: 0 };
  }
  // пазы: прямая или круговая траектория с прямоугольным профилем у одной из пластей
  for (const k of cuts) {
    const r = ringsOf(k.prof), q = r.length === 1 && r[0].closed && rectOf(r[0]), e = k.path[0];
    if (!q || k.path.length !== 1) { miss.push(k.name || 'паз'); continue; }
    const [a0, z0, a1, z1] = q, low = z0 < 0.05, top = z1 > th - 0.05; if (!low && !top) { miss.push(k.name || 'паз'); continue; }
    const depth = low && top ? 0 : R2(low ? z1 : th - z0), side = low === zUp ? '-' : '+', o = { depth, ...(depth ? { side } : {}), ...(k.name && !/^(Паз|Отверстие|Произвольный паз)/.test(k.name) ? { note: k.name } : {}) };
    if (e.k === 'C') { const inn = e.r - Math.max(Math.abs(a0), Math.abs(a1)); if (inn > 0.05) { miss.push(k.name || 'кольцевой паз'); continue; } const c = hv([e.cx, e.cy]); ops.push({ t: 'hole', x: R2(c[0]), y: R2(c[1]), d: R2(2 * (e.r + Math.max(Math.abs(a0), Math.abs(a1)))), ...o }); continue; }
    if (e.k !== 'L') { miss.push(k.name || 'паз по дуге'); continue; }
    const L = dist([e.x1, e.y1], [e.x2, e.y2]) || 1, d = [(e.x2 - e.x1) / L, (e.y2 - e.y1) / L], m = (a0 + a1) / 2, w = R2(a1 - a0), A = hv([e.x1 - d[1] * m, e.y1 + d[0] * m]), B = hv([e.x2 - d[1] * m, e.y2 + d[0] * m]);
    const hz = Math.abs(A[1] - B[1]) < 0.05, vt = Math.abs(A[0] - B[0]) < 0.05, len = hz ? H : V, s0 = hz ? Math.min(A[0], B[0]) : Math.min(A[1], B[1]), s1 = hz ? Math.max(A[0], B[0]) : Math.max(A[1], B[1]);
    const cx = (A[0] + B[0]) / 2, cy = (A[1] + B[1]) / 2;
    if ((hz || vt) && s0 < 0.05 && s1 > len - 0.05) ops.push({ t: 'groove', dir: hz ? 'h' : 'v', x: R2(cx), y: R2(cy), h: w, a0: 0, a1: 0, ...o });
    else ops.push({ t: 'rect', x: R2(cx), y: R2(cy), w: vt ? w : R2(L), h: vt ? R2(L) : w, r: 0, ...(hz || vt ? {} : { rot: R2((Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI) }), ...o });
  }
  ops.forEach((q, i) => { q.id = `b${i + 1}`; });
  return { box, ax, tilt, shape, ops, miss, shaped: !!shape || rings.length > 1, sides: sidesOf({ box, ax, tilt, th, T, el }) };
}
// Какому торцу детали (кромки: [y = Wd, y = 0, x = 0, x = L]) принадлежит каждый элемент контура; −1 — внутри или наискось
export function sidesOf({ box, ax, tilt, th, T, el, L, Wd }) {
  const two = [0, 1, 2].filter((i) => i !== ax).map((i) => box[3 + i]), p = { name: '', box, thAx: ax, T: th, L: L ?? Math.max(...two), Wd: Wd ?? Math.min(...two), ...(tilt ? { tilt } : {}) }, f = frameOf(p);
  const S = [[p.L / 2, p.Wd, f.ey], [p.L / 2, 0, f.ey], [0, p.Wd / 2, f.ex], [p.L, p.Wd / 2, f.ex]].map(([x, y, d]) => [f.at(x, y), d]);
  return el.map((e) => { if (e.k !== 'L') return -1; const w = qrot(T.q, [...midOf(e), th / 2]).map((v, i) => v + T.p[i]); return S.findIndex(([q, d]) => Math.abs((w[0] - q[0]) * d[0] + (w[1] - q[1]) * d[1] + (w[2] - q[2]) * d[2]) < 0.2); });
}
