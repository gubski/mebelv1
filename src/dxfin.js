// Чтение DXF: замкнутые контуры → детали «С нуля». Чистый модуль, проверяется в test/dxfin.test.mjs.
// Понимает LINE, ARC, CIRCLE, ELLIPSE, LWPOLYLINE, POLYLINE, SPLINE (по точкам) и блоки (INSERT) в текстовом DXF любой версии.
// Внешний контур — деталь, контуры внутри — отверстия и вырезы. Слои POCKET_A_8 / POCKET_B_8 — карман глубиной 8 мм,
// DRILL_A / DRILL_B и CONTOUR_* — как в нашей выгрузке; подписи, размеры и штриховка не читаются.
import { area, bbox, tracePath } from './shape.js';

const R2 = (v) => Math.round(v * 100) / 100, TAU = Math.PI * 2, rad = (d) => (d * Math.PI) / 180;
const UNIT = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 14: 100 };
const UN = { 1: 'дюймы', 2: 'футы', 4: 'мм', 5: 'см', 6: 'метры', 14: 'дециметры' };

// ---------- разбор файла: пары «код — значение» ----------
function pairs(text) {
  const L = text.split(/\r\n|\r|\n/), P = [];
  for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i], 10); if (!Number.isFinite(c)) throw new Error('файл DXF повреждён или это не DXF'); P.push([c, L[i + 1].trim()]); }
  return P;
}
// объекты раздела: { t, g: [[код, значение]…] }
function objects(P) { const out = []; let o = null; for (const [c, v] of P) if (c === 0) { o = { t: v, g: [] }; out.push(o); } else o?.g.push([c, v]); return out; }
const num = (o, c, d = 0) => { const q = o.g.find((x) => x[0] === c); return q ? +q[1] || 0 : d; };
const str = (o, c, d = '') => o.g.find((x) => x[0] === c)?.[1] ?? d;

export function readDXF(text) {
  if (/^AutoCAD Binary DXF/.test(text)) throw new Error('это двоичный DXF — сохраните файл как текстовый (ASCII) DXF');
  if (/^AC10\d\d/.test(text)) throw new Error('это DWG — сохраните файл из CAD-программы как DXF');
  const P = pairs(text), S = {}; let cur = null, ins = null;
  for (let i = 0; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 0 && v === 'SECTION') { cur = P[i + 1]?.[1]; S[cur] = []; i++; continue; }
    if (c === 0 && v === 'ENDSEC') { cur = null; continue; }
    if (cur === 'HEADER' && c === 9 && v === '$INSUNITS') ins = +P[i + 1]?.[1];
    if (cur) S[cur].push(P[i]);
  }
  if (!S.ENTITIES) throw new Error('в файле нет раздела с чертежом (ENTITIES)');
  const blocks = {}; let b = null;
  for (const o of objects(S.BLOCKS || [])) if (o.t === 'BLOCK') { b = { x: num(o, 10), y: num(o, 20), l: [] }; blocks[str(o, 2)] = b; } else if (o.t === 'ENDBLK') b = null; else b?.l.push(o);
  const segs = [], loops = [], skip = {};
  const walk = (list, M, depth) => {
    for (let i = 0; i < list.length; i++) {
      const o = list[i], lay = str(o, 8), at = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]], det = M[0] * M[3] - M[1] * M[2], flip = num(o, 230, 1) < 0 ? -1 : 1; // 230 = −1 — чертёж «с изнанки»
      const pt = (x, y) => at(flip * x, y), sg = Math.sign(det) * flip, k = Math.sqrt(Math.abs(det)), even = Math.abs(Math.hypot(M[0], M[1]) - Math.hypot(M[2], M[3])) < 1e-6;
      const free = (P2, closed) => { if (closed) loops.push({ lay, nodes: P2.map(([x, y]) => ({ x, y })) }); else for (let j = 1; j < P2.length; j++) segs.push({ lay, a: P2[j - 1], b: P2[j], h: 0 }); };
      if (o.t === 'LINE') segs.push({ lay, a: at(num(o, 10), num(o, 20)), b: at(num(o, 11), num(o, 21)), h: 0 });
      else if (o.t === 'CIRCLE' || o.t === 'ARC') {
        const x = num(o, 10), y = num(o, 20), r = num(o, 40), arc = o.t === 'ARC'; let a0 = arc ? rad(num(o, 50)) : 0, sw = arc ? rad(num(o, 51)) - a0 : TAU; while (sw <= 1e-9) sw += TAU;
        const p = (a) => pt(x + r * Math.cos(a), y + r * Math.sin(a));
        if (!even) { const n = Math.max(8, Math.ceil(sw / 0.1)); free(Array.from({ length: arc ? n + 1 : n }, (_, j) => p(a0 + (sw * j) / n)), !arc); continue; }
        if (!arc) { loops.push({ lay, c: [...pt(x, y), r * k], nodes: [0, 1, 2, 3].map((j) => { const q = pt(x + r * Math.cos((TAU * j) / 4 + TAU / 8), y + r * Math.sin((TAU * j) / 4 + TAU / 8)); return { x: q[0], y: q[1], h: r * k * (1 - Math.SQRT1_2) * sg }; }) }); continue; }
        // большая дуга — из двух половин: у выгиба так нет крайних случаев
        const n = sw > Math.PI * 0.9 ? Math.ceil(sw / (Math.PI / 2)) : 1, st = sw / n;
        for (let j = 0; j < n; j++) segs.push({ lay, a: p(a0 + st * j), b: p(a0 + st * (j + 1)), h: r * k * (1 - Math.cos(st / 2)) * sg });
      } else if (o.t === 'LWPOLYLINE' || o.t === 'POLYLINE') {
        const V = [];
        if (o.t === 'LWPOLYLINE') for (const [c, v] of o.g) { if (c === 10) V.push([+v, 0, 0]); else if (c === 20 && V.length) V.at(-1)[1] = +v; else if (c === 42 && V.length) V.at(-1)[2] = +v || 0; }
        else while (list[i + 1]?.t === 'VERTEX') { i++; if (!(num(list[i], 70) & 16)) V.push([num(list[i], 10), num(list[i], 20), num(list[i], 42)]); }
        const closed = num(o, 70) & 1, Q = V.map(([x, y, bu]) => ({ p: pt(x, y), bu }));
        const N = Q.map((q, j) => { const n = Q[(j + 1) % Q.length].p; return { x: q.p[0], y: q.p[1], h: q.bu && even ? (q.bu * sg * Math.hypot(n[0] - q.p[0], n[1] - q.p[1])) / 2 : 0 }; });
        if (closed || (N.length > 2 && Math.hypot(N[0].x - N.at(-1).x, N[0].y - N.at(-1).y) < 0.01)) { if (!closed) N.pop(); if (N.length > 1) loops.push({ lay, nodes: N }); } else for (let j = 1; j < N.length; j++) segs.push({ lay, a: [N[j - 1].x, N[j - 1].y], b: [N[j].x, N[j].y], h: N[j - 1].h });
      } else if (o.t === 'ELLIPSE') {
        const x = num(o, 10), y = num(o, 20), mx = num(o, 11), my = num(o, 21), q = num(o, 40, 1), a0 = num(o, 41), sw = (num(o, 42, TAU) - a0 + TAU * 2 - 1e-9) % TAU + 1e-9, full = sw > TAU - 1e-4, n = Math.max(12, Math.ceil(sw / 0.08));
        free(Array.from({ length: full ? n : n + 1 }, (_, j) => { const t = a0 + (sw * j) / n; return pt(x + mx * Math.cos(t) - my * q * Math.sin(t), y + my * Math.cos(t) + mx * q * Math.sin(t)); }), full);
      } else if (o.t === 'SPLINE') {
        const C = [], K = [], W = []; for (const [c, v] of o.g) { if (c === 10) C.push([+v, 0]); else if (c === 20 && C.length) C.at(-1)[1] = +v; else if (c === 40) K.push(+v); else if (c === 41) W.push(+v); }
        const d = num(o, 71, 3); if (C.length <= d || K.length < C.length + d + 1) { skip.SPLINE = (skip.SPLINE || 0) + 1; continue; }
        const t0 = K[d], t1 = K[C.length], n = Math.min(400, Math.max(24, C.length * 8)), pts = Array.from({ length: n + 1 }, (_, j) => pt(...boor(C, K, W, d, t0 + ((t1 - t0) * j) / n))), z = Math.hypot(pts[0][0] - pts[n][0], pts[0][1] - pts[n][1]) < 0.01;
        free(z ? pts.slice(0, -1) : pts, z);
      } else if (o.t === 'INSERT' && blocks[str(o, 2)] && depth < 8) {
        const B = blocks[str(o, 2)], a = rad(num(o, 50)), sx = num(o, 41, 1) || 1, sy = num(o, 42, 1) || 1, c = Math.cos(a), s = Math.sin(a), L = [c * sx, s * sx, -s * sy, c * sy], T = [num(o, 10) - L[0] * B.x - L[2] * B.y, num(o, 20) - L[1] * B.x - L[3] * B.y];
        walk(B.l, [M[0] * L[0] + M[2] * L[1], M[1] * L[0] + M[3] * L[1], M[0] * L[2] + M[2] * L[3], M[1] * L[2] + M[3] * L[3], ...at(...T)], depth + 1);
      } else if (!['VERTEX', 'SEQEND', 'POINT', 'VIEWPORT', 'ATTRIB', 'ATTDEF'].includes(o.t)) skip[o.t] = (skip[o.t] || 0) + 1;
    }
  };
  walk(objects(S.ENTITIES), [1, 0, 0, 1, 0, 0], 0);
  return { segs, loops, skip, ins: UNIT[ins] ? ins : 0 };
}
function boor(C, K, W, p, t) {
  let k = p; while (k < C.length - 1 && t >= K[k + 1]) k++;
  const d = Array.from({ length: p + 1 }, (_, j) => { const i = j + k - p, w = W[i] ?? 1; return [C[i][0] * w, C[i][1] * w, w]; });
  for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const a = (t - K[j + k - p]) / ((K[j + 1 + k - r] - K[j + k - p]) || 1); d[j] = d[j].map((v, q) => (1 - a) * d[j - 1][q] + a * v); }
  return [d[p][0] / d[p][2], d[p][1] / d[p][2]];
}

// ---------- отрезки и дуги → замкнутые контуры (внутри одного слоя, щель до tol) ----------
export function chain(segs, tol = 0.1) {
  const loops = [], open = []; const byLay = new Map(); for (const s of segs) if (Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-6) byLay.set(s.lay, [...(byLay.get(s.lay) || []), s]);
  for (const [lay, L] of byLay) {
    const G = new Map(), cell = (p) => [Math.floor(p[0] / tol), Math.floor(p[1] / tol)], put = (p, i) => { const k = cell(p).join(); G.set(k, [...(G.get(k) || []), i]); };
    L.forEach((s, i) => { put(s.a, i); put(s.b, i); });
    const used = new Set(), near = (p) => { const [x, y] = cell(p); let best = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of G.get(`${x + i},${y + j}`) || []) if (!used.has(q)) for (const e of ['a', 'b']) { const d = Math.hypot(L[q][e][0] - p[0], L[q][e][1] - p[1]); if (d <= tol && (!best || d < best.d)) best = { q, e, d }; } return best; };
    for (let i = 0; i < L.length; i++) {
      if (used.has(i)) continue; used.add(i);
      const N = [{ x: L[i].a[0], y: L[i].a[1], h: L[i].h }]; let end = L[i].b, ok = false;
      for (;;) {
        if (Math.hypot(end[0] - N[0].x, end[1] - N[0].y) <= tol && N.length > 1) { ok = true; break; }
        const n = near(end); if (!n) break; used.add(n.q); const s = L[n.q];
        N.push({ x: end[0], y: end[1], h: n.e === 'a' ? s.h : -s.h }); end = n.e === 'a' ? s.b : s.a;
      }
      (ok ? loops : open).push({ lay, nodes: N });
    }
  }
  return { loops, open };
}
const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < ((P[j][0] - P[i][0]) * (p[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
// лишние точки на прямой убираем: контур проще править
function tidy(N) {
  for (let i = 0; i < N.length && N.length > 3;) { const a = N[(i + N.length - 1) % N.length], q = N[i], b = N[(i + 1) % N.length], l = Math.hypot(b.x - a.x, b.y - a.y), d = Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / (l || 1); if (!a.h && !q.h && l > 1e-6 && d < 0.005 && (q.x - a.x) * (b.x - q.x) + (q.y - a.y) * (b.y - q.y) > 0) N.splice(i, 1); else i++; }
  return N;
}

// Знак выгиба: при чтении «вправо по ходу», а контур детали (shape.js) ждёт «наружу». Обход — против часовой.
function norm(N) {
  const nx = (i) => N[(i + 1) % N.length], raw = () => area(N.map((q) => [q.x, q.y])); let A = raw();
  N.forEach((q, i) => { if (!q.h) return; const c = Math.hypot(nx(i).x - q.x, nx(i).y - q.y), H = Math.abs(q.h), R = (c * c / 4 + H * H) / (2 * H), w = 4 * Math.atan((2 * H) / c); A += Math.sign(q.h) * (R * R / 2) * (w - Math.sin(w)); });
  if (A < 0) { const n = N.length, h = N.map((q) => q.h || 0); N = N.map((_, i) => ({ x: N[n - 1 - i].x, y: N[n - 1 - i].y, ...(h[(2 * n - 2 - i) % n] ? { h: -h[(2 * n - 2 - i) % n] } : {}) })); }
  if (raw() < 0) N = N.map((q) => (q.h ? { ...q, h: -q.h } : q));
  return N;
}

// Панели чертежа: { list: [{ w, h, x, y, rect, nodes, ops }], open, skip, unit, unitName, small, texts }
// k — сколько мм в единице чертежа (по умолчанию из файла; файл без единиц — миллиметры).
export function panelsOf(text, { k = 0 } = {}) {
  const D = readDXF(text), u = k || UNIT[D.ins] || 1, drop = /^(TEXT|DRILL_EDGE|CSINK)$/i, sc = (n) => ({ x: n.x * u, y: n.y * u, ...(Math.abs(n.h * u) > 0.02 ? { h: n.h * u } : {}) });
  const C = chain(D.segs.filter((s) => !drop.test(s.lay)), 0.1 / u);
  const all = [...D.loops.filter((l) => !drop.test(l.lay)), ...C.loops].map((l) => { const nodes = norm(tidy(l.nodes.map(sc))), t = tracePath(nodes); return { lay: l.lay, nodes, pts: t.pts, a: Math.abs(t.area), bb: bbox(t.pts), ...(l.c ? { c: l.c.map((v) => v * u) } : {}) }; }).filter((l) => l.a > 0.5);
  // повторно начерченный контур (сверху ещё раз) — один
  const seen = new Set(), L = all.sort((p, q) => q.a - p.a).filter((l) => { const s = `${l.bb.map((v) => Math.round(v * 2)).join()},${Math.round(l.a / 5)},${/^POCKET|^DRILL/i.test(l.lay) ? l.lay : ''}`; return !seen.has(s) && seen.add(s); });
  const tops = [], small = [];
  for (const l of L) {
    const p = l.pts[0], host = tops.find((t) => l.a < t.a && l.bb[0] >= t.bb[0] - 0.6 && l.bb[1] >= t.bb[1] - 0.6 && l.bb[2] <= t.bb[2] + 0.6 && l.bb[3] <= t.bb[3] + 0.6 && (inside([(l.bb[0] + l.bb[2]) / 2, (l.bb[1] + l.bb[3]) / 2], t.pts) || inside(p, t.pts)));
    if (host) host.in.push(l); else if (/^(POCKET|DRILL)/i.test(l.lay) || Math.min(l.bb[2] - l.bb[0], l.bb[3] - l.bb[1]) < 20) small.push(l); else tops.push({ ...l, in: [] });
  }
  const list = tops.map((t) => {
    const [x0, y0, x1, y1] = t.bb, w = R2(x1 - x0), h = R2(y1 - y0), rect = Math.abs(t.a - w * h) < 0.5 + w * h * 1e-6 && t.nodes.every((n) => !n.h);
    const nodes = t.nodes.map((n) => ({ x: R2(n.x - x0), y: R2(n.y - y0), ...(n.h ? { h: Math.round(n.h * 1e4) / 1e4 } : {}) }));
    const ops = [], cuts = t.in.filter((q) => !/^(POCKET|DRILL)/i.test(q.lay));
    for (const q of t.in) {
      // контур внутри выреза — отдельная деталь или остаток: в операции не идёт
      if (cuts.some((c) => c !== q && c.a > q.a && !c.c && inside(q.pts[0], c.pts))) { small.push(q); continue; }
      const pk = /^POCKET_([AB])_([\d-]+)/i.exec(q.lay), side = (pk ? pk[1] : /^DRILL_B/i.test(q.lay) ? 'B' : 'A').toUpperCase() === 'B' ? '-' : '+', depth = pk ? +pk[2].replace('-', '.') : 0, cx = R2((q.bb[0] + q.bb[2]) / 2 - x0), cy = R2((q.bb[1] + q.bb[3]) / 2 - y0);
      if (q.c) ops.push({ t: 'hole', x: cx, y: cy, d: R2(q.c[2] * 2), depth, side });
      else { const mx = (q.bb[0] + q.bb[2]) / 2, my = (q.bb[1] + q.bb[3]) / 2, bw = q.bb[2] - q.bb[0], bh = q.bb[3] - q.bb[1]; ops.push(Math.abs(q.a - bw * bh) < 0.5 && q.nodes.every((n) => !n.h) ? { t: 'rect', x: cx, y: cy, w: R2(bw), h: R2(bh), r: 0, depth, side } : { t: 'poly', x: cx, y: cy, pts: q.nodes.map((n) => [R2(n.x - mx), R2(n.y - my), ...(n.h ? [{ h: Math.round(n.h * 1e4) / 1e4 }] : [])]), depth, side }); }
    }
    return { w, h, x: x0, y: y0, rect, nodes, ops, pts: t.pts.map(([x, y]) => [x - x0, y - y0]), drill: t.in.some((q) => /^DRILL/i.test(q.lay)) };
  }).sort((a, b) => (Math.abs(a.y - b.y) > 50 ? b.y - a.y : a.x - b.x));
  return { list, open: C.open.length, small: small.length, skip: D.skip, unit: u, unitName: k ? '' : UN[D.ins] || '', known: !!D.ins };
}
export const DXF_K = [[1, 'миллиметры'], [10, 'сантиметры'], [1000, 'метры'], [25.4, 'дюймы']];
