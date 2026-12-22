// Угловые модули (type 'corner'): Г-образный, диагональный, глухой и торцевой скошенный.
// Строятся в «левом» варианте: угол комнаты — в точке (0, 0), задняя стена z = 0, боковая x = 0; правый — зеркально.
//   m.W — вдоль задней стены, m.D — вдоль боковой (у глухого и торцевого — просто глубина), corner.d — глубина плеча.
// Фасад, который смотрит не вперёд, описан как обычный фасад (box — неповёрнутая коробка вокруг своей середины)
// плюс tilt {ax:'y', deg} и pivot [x, z] — ось петель: присадка на самой двери и ручка считаются как у прямой двери.
import { GOLA_CUT, HANDLES } from './model.js';
import { baseH, topH } from './layout.js';

export const CORNER_KINDS = { L: 'Г-образный', diag: 'Диагональный', blind: 'Глухой', end: 'Торцевой скошенный' };
export const CORNER_DEFAULT = { k: 'L', side: 'l', d: 560, shelves: 1, hinge: 'r', blind: 630 };
const mid = (v, a, b) => Math.max(a, Math.min(b, v));
export function cornerOf(m) {
  const C = { ...CORNER_DEFAULT, ...m.corner }; if (!CORNER_KINDS[C.k]) C.k = 'L';
  C.d = +C.d || 560; C.shelves = mid(C.shelves | 0, 0, 8); C.blind = +C.blind || 630;
  if ((C.k === 'L' || C.k === 'diag') && m.W && m.D) C.d = Math.max(150, Math.min(C.d, m.W - 150, m.D - 150)); // плечо не глубже самого модуля
  return C;
}
// Глубина у стен: сколько модуль занимает вдоль боковой стены (у глухого и торцевого — только своя глубина)
export const twoWalls = (m) => m?.type === 'corner' && ['L', 'diag'].includes(cornerOf(m).k);
export const armDepth = (m) => (twoWalls(m) ? cornerOf(m).d : m.D);
// Сменить вид, не теряя остального: у глухого глубина — глубина плеча, у углового второе плечо — как первое
export function setCornerKind(m, k) {
  const C = cornerOf(m), was = C.k, two = (q) => q === 'L' || q === 'diag'; m.corner = { ...C, k };
  if (two(was) && !two(k)) { if (k === 'end') { m.corner.d = Math.round(C.d / 2); m.D = C.d; m.W = Math.min(m.W, Math.round(C.d * 0.65)); } else m.D = C.d; }
  if (!two(was) && two(k)) { m.corner.d = m.D; m.D = Math.max(m.D + 200, m.W); m.W = Math.max(m.W, m.corner.d + 200); }
  if (was === 'end' && k === 'blind') { m.corner.d = m.D; m.W = Math.max(m.W, 1000); }
  if (k === 'blind') { m.W = Math.max(m.W, m.D + 70 + 300); m.corner.blind = m.D + 70; }
  if (was === 'blind' && k === 'end') { m.corner.d = Math.round(m.D / 2); m.W = Math.min(m.W, Math.round(m.D * 0.65)); }
  return m;
}
// Косая линия переднего края: P1 — у правого бока, P2 — у левого; n — наружу
export function frontLine(m) {
  const C = cornerOf(m), t = m.rules.t, P1 = [m.W - t, C.d], P2 = C.k === 'end' ? [t, m.D] : [C.d, m.D - t];
  const dx = P1[0] - P2[0], dz = P2[1] - P1[1], len = Math.hypot(dx, dz);
  return { P1, P2, n: [dz / len, dx / len], len };
}
// Точки косой линии, сдвинутой наружу на off, при x = X и при z = Z
const lineAt = (F, off) => { const c = F.n[0] * F.P1[0] + F.n[1] * F.P1[1] + off; return { zAt: (X) => (c - F.n[0] * X) / F.n[1], xAt: (Z) => (c - F.n[1] * Z) / F.n[0] }; };
// Контур столешницы над модулем (левый вариант): over — свес от корпуса вперёд
export function cornerTop(m, over = 0) {
  const C = cornerOf(m), { W, D } = m, q = C.d + over;
  if (C.k === 'L') return [[0, 0], [W, 0], [W, q], [q, q], [q, D], [0, D]];
  if (C.k === 'diag') { const L = lineAt(frontLine(m), over), near = (v, E) => (v > E - 5 ? E : v), x = near(L.xAt(q), W), z = near(L.zAt(q), D); return [[0, 0], [W, 0], [W, q], ...(x < W - 0.5 ? [[x, q]] : []), [q, z], ...(z < D - 0.5 ? [[q, D]] : []), [0, D]]; }
  if (C.k === 'end') { const L = lineAt(frontLine(m), over); return [[0, 0], [W, 0], [W, Math.max(20, L.zAt(W))], [mid(L.xAt(D + over), 0, W), D + over], ...(L.xAt(D + over) > 0.5 ? [[0, D + over]] : [])]; }
  return [[0, 0], [W, 0], [W, D + over], [0, D + over]];
}
export const mirrorPts = (pts, W) => pts.map(([x, z]) => [W - x, z]).reverse();

// Деталь → зеркальная (правый угол)
function mirror(p, W) {
  const q = { ...p, box: [W - p.box[0] - p.box[3], ...p.box.slice(1)] }, U = p.box[3];
  const vert = Math.abs(p.box[4] - p.L) < 0.6, along = !vert && Math.abs(U - p.L) < 0.6, [a, b, c, d] = p.edges;
  if (Math.min(...p.box.slice(3)) !== U) q.edges = along ? [a, b, d, c] : vert ? [b, a, c, d] : [a, b, c, d];
  if (p.hid) q.hid = p.hid.map((i) => (along && i > 1 ? 5 - i : !along && vert && i < 2 ? 1 - i : i));
  if (p.tilt) q.tilt = { ...p.tilt, deg: -p.tilt.deg };
  if (p.hinge) q.hinge = p.hinge === 'r' ? 'l' : 'r';
  if (p.pivot) q.pivot = [W - p.pivot[0], p.pivot[1]];
  if (p.form) { const n = p.form.p.length, s = p.form.p; q.form = { p: s.map((_, j) => { const A = s[n - 1 - j], E = s[(2 * n - 2 - j) % n]; return { x: U - A.x, y: A.y, ...(E.e != null ? { e: E.e } : {}) }; }) }; }
  return q;
}

// c — сборщик rules.js, H — { hingesFor, doorKg, handleHw, finish }
export function buildCorner(m, c, H) {
  const C = cornerOf(m), r = m.rules, t = r.t, tF = r.tFront, g = r.gap, ev = r.edgeVisible, { W, D } = m, d = C.d, P = baseH(m), Hc = m.H - topH(m), h = Hc - P, R = C.side === 'r';
  const gc = HANDLES[m.style?.handle]?.gola && r.base !== 'none' ? GOLA_CUT.d + 1 : 0; // крыша короче под профиль Gola
  const { hw, extras, warnings } = c, hi = Hc < 1700 && r.top !== 'countertop' && r.base !== 'none' ? ev : 0;
  const part = (p) => c.part({ sec: 0, ...(R ? mirror(p, W) : p) });
  const bd = (key, name, L, Wd, edges, box, o = {}) => part({ key, name, group: 'Корпус', mat: 'body', L, Wd, T: Math.min(...box.slice(3)), edges, box, ...o });
  const wF = (v) => Math.round(v * 100) / 100;
  // плита по контуру: точки в мм изделия, e — где видимая кромка
  const slab = (key, name, y, box, pts, o = {}) => bd(key, name, Math.max(box[3], box[5]), Math.min(box[3], box[5]), [0, 0, 0, 0], [box[0], y, box[2], box[3], t, box[5]], { form: { p: pts.map(([x, z, e]) => ({ x: x - box[0], y: z - box[2], ...(e ? { e: ev } : {}) })) }, ...o });
  const door = (key, w, cx, cz, deg, hinge, o = {}) => {
    const y = P + g / 2, hD = h - g, kg = Math.round(H.doorKg(hD, w, tF, { dens: +r.frontDens || undefined }) * 100) / 100, n = H.hingesFor(hD, kg), cfg = m.doorCfg?.[key] || {};
    part({ key, name: 'Дверь', group: 'Фасады', mat: 'front', L: hD, Wd: wF(w), T: tF, edges: [ev, ev, ev, ev], box: [cx - w / 2, y, cz - tF / 2, w, hD, tF], ...(deg ? { tilt: { ax: 'y', deg } } : {}), hinge, mech: 'hinge', hinges: n, hk: 'full', kg, handleDir: cfg.handle || 'auto', secs: [0], comps: [0, 0], ...(o.hw && o.ang !== 'std' ? { hingeName: o.hw } : {}), ...o, hw: undefined });
    if (o.hw) hw(o.hw, n, key);
    if (!o.noHandle) H.handleHw(m, hw, key);
  };
  const shelfY = (i) => P + t + ((h - 2 * t - C.shelves * t) / (C.shelves + 1)) * (i + 1) + t * i;

  if (C.k === 'L' || C.k === 'diag') {
    const B = [t, t, W - 2 * t, D - 2 * t], X = W - t, Z = D - t;
    bd('back-a', 'Стенка угловая задняя', Math.max(h, X), Math.min(h, X), [0, 0, 0, 0], [0, P, 0, X, h, t], { hid: [0, 1, 2, 3] });
    bd('back-b', 'Стенка угловая боковая', Math.max(h, D - 2 * t), Math.min(h, D - 2 * t), [0, 0, 0, 0], [0, P, t, t, h, D - 2 * t], { hid: [0, 1, 2, 3] });
    bd('side-a', 'Бок у задней стены', h, d, [ev, 0, 0, hi], [X, P, 0, t, h, d]);
    bd('side-b', 'Бок у боковой стены', h, d, [ev, 0, 0, hi], [0, P, Z, d, h, t], { hid: [1] });
    const F = C.k === 'diag' ? frontLine(m) : null;
    const pts = (s) => {
      if (!F) return [[t, t], [X, t], [X, d - s, 1], [d - s, d - s, 1], [d - s, Z], [t, Z]];
      const L = lineAt(F, -s); return [[t, t], [X, t], [X, L.zAt(X), 1], [L.xAt(Z), Z], [t, Z]];
    };
    const box = [B[0], 0, B[1], B[2], t, B[3]];
    slab('bottom', 'Дно угловое', P, box, pts(0)); slab('top', 'Крыша угловая', Hc - t, box, pts(gc));
    for (let i = 0; i < C.shelves; i++) slab(`shelf${i}`, 'Полка угловая', shelfY(i), box, pts(r.shelfSetback || 0));
    if (F) {
      const w = F.len - g, deg = (Math.atan2(F.n[0], F.n[1]) * 180) / Math.PI, a = (deg * Math.PI) / 180, M = [(F.P1[0] + F.P2[0]) / 2, (F.P1[1] + F.P2[1]) / 2], s = C.hinge === 'l' ? -1 : 1;
      door('door0', w, M[0] + (F.n[0] * tF) / 2, M[1] + (F.n[1] * tF) / 2, deg, C.hinge === 'l' ? 'l' : 'r', { pivot: [M[0] + (s * w * Math.cos(a)) / 2, M[1] - (s * w * Math.sin(a)) / 2], post: { key: C.hinge === 'l' ? 'side-b' : 'side-a', skew: Math.round(deg) }, hw: 'Петля 45° для углового шкафа', ang: '45' });
    } else {
      // две створки под прямым углом складываются в одну: главная — на петлях у бока, вторая — на первой
      const xa = d + tF + g, wA = W - g / 2 - xa, wB = D - g / 2 - d - g / 2, zb = d + g / 2, l = C.hinge === 'l', pv = l ? [d, D - g / 2] : [W - g / 2, d];
      const main = { hw: 'Петля 170° для углового шкафа', ang: '170', pivot: pv, okey: 'door' }, fol = { hw: 'Петля угловая между створками', ang: 'fold', pivot: pv, okey: 'door' };
      door('door0', wA, xa + wA / 2, d + tF / 2, 0, l ? 'l' : 'r', l ? { ...fol, on: 'door1' } : { ...main, post: { key: 'side-a' }, noHandle: true, led: 'door1' });
      door('door1', wB, d + tF / 2, zb + wB / 2, 90, l ? 'l' : 'r', l ? { ...main, post: { key: 'side-b' }, noHandle: true, led: 'door0' } : { ...fol, on: 'door0' });
    }
    if (r.base !== 'none') for (const [x, z] of [[50, 50], [W - 50, 50], [W - 50, d - 50], [50, D - 50], [d - 50, D - 50], [d - 50, d - 50]]) extras.push({ type: 'leg', x, z, h: P });
    for (const [w, n] of [[W - d - tF, 'у задней стены'], [D - d - tF, 'у боковой стены']]) if (w < 200) warnings.push(`Угловой модуль: проём ${n} всего ${Math.round(Math.max(0, w))} мм.`);
  } else {
    const end = C.k === 'end', X = W - t, dr = end ? d : D;
    bd('side-b', end ? 'Бок глубокий' : 'Бок у стены', h, D, [ev, 0, 0, hi], [0, P, 0, t, h, D]);
    bd('side-a', end ? 'Бок торцевой' : 'Бок у задней стены', h, dr, [ev, 0, 0, hi], [X, P, 0, t, h, dr]);
    if (r.back) { part({ key: 'back', name: 'Задняя стенка', group: 'Задняя стенка', mat: 'back', L: Math.max(h, W - 2), Wd: Math.min(h, W - 2), T: r.tBack, edges: [0, 0, 0, 0], box: [1, P, -r.tBack, W - 2, h, r.tBack] }); hw('Гвоздь для ХДФ', Math.ceil((2 * h + 2 * W) / 150)); }
    if (end) {
      const F = frontLine(m), pts = (s) => { const L = lineAt(F, -s); return [[t, 0], [X, 0], [X, Math.max(20, L.zAt(X)), 1], ...(L.zAt(t) < D ? [[t, L.zAt(t)]] : [[t, D]])]; };
      const dep = (s) => Math.min(D, lineAt(F, -s).zAt(t)), s0 = r.shelfSetback || 0;
      slab('bottom', 'Дно скошенное', P, [t, 0, 0, X - t, t, D], pts(0)); slab('top', 'Крыша скошенная', Hc - t, [t, 0, 0, X - t, t, dep(gc)], pts(gc));
      for (let i = 0; i < C.shelves; i++) slab(`shelf${i}`, 'Полка скошенная', shelfY(i), [t, 0, 0, X - t, t, dep(s0)], pts(s0));
      const w = F.len - g, deg = (Math.atan2(F.n[0], F.n[1]) * 180) / Math.PI, a = (deg * Math.PI) / 180, M = [(F.P1[0] + F.P2[0]) / 2, (F.P1[1] + F.P2[1]) / 2], l = C.hinge === 'l', s = l ? -1 : 1;
      door('door0', w, M[0] + (F.n[0] * tF) / 2, M[1] + (F.n[1] * tF) / 2, deg, l ? 'l' : 'r', { pivot: [M[0] + (s * w * Math.cos(a)) / 2, M[1] - (s * w * Math.sin(a)) / 2], post: { key: l ? 'side-b' : 'side-a', skew: Math.round(deg) }, hw: 'Петля для скошенного фасада', ang: 'skew' });
    } else {
      const xb = mid(C.blind, 150, W - 150);
      bd('bottom', 'Дно', X - t, D, [ev, 0, 0, 0], [t, P, 0, X - t, t, D]); bd('top', 'Крыша', X - t, D - gc, [ev, 0, 0, 0], [t, Hc - t, 0, X - t, t, D - gc]);
      const pw = Math.min(100, W - t - xb + 40), ds = Math.max(100, D - Math.max(r.shelfSetback || 0, t + 2));
      const hp = h - 2 * t - (gc ? GOLA_CUT.L - t : 0); bd('post', 'Стойка за стыком', hp, pw, [0, 0, 0, gc ? ev : 0], [xb - pw + 40, P + t, D - t, pw, hp, t], { hid: [0, 1], ...(gc ? { note: 'ниже выреза под профиль Gola; крепится к глухой панели' } : {}) });
      for (let i = 0; i < C.shelves; i++) bd(`shelf${i}`, 'Полка', X - t, ds, [ev, 0, 0, 0], [t, shelfY(i), 0, X - t, t, ds]);
      part({ key: 'blind', name: 'Фальшпанель', group: 'Фасады', mat: 'front', L: Math.max(h - g, xb - g), Wd: Math.min(h - g, xb - g), T: tF, edges: [ev, ev, ev, ev], box: [g / 2, P + g / 2, D, xb - g, h - g, tF], note: 'закрывает угол, прикручена изнутри' });
      const w = W - xb - g, l = C.hinge === 'l';
      door('door0', w, xb + g / 2 + w / 2, D + tF / 2, 0, l ? 'l' : 'r', l ? { post: { key: 'post' }, hw: 'Петля накладная', ang: 'std' } : { hw: 'Петля накладная' });
      if (w < 250) warnings.push(`Угловой модуль: дверь всего ${Math.round(w)} мм — в угол не достать.`);
    }
    if (r.base !== 'none') for (const [x, z] of [[50, 50], [W - 50, 50], [50, D - 50], [W - 50, dr - 50], ...(W > 900 ? [[W / 2, 50], [W / 2, D - 50]] : [])]) extras.push({ type: 'leg', x, z, h: P });
  }
  if (R) for (const e of extras) e.x = W - e.x;
  if (r.base === 'none') hw('Навес мебельный (пара)', C.k === 'L' || C.k === 'diag' ? 2 : 1); else hw('Опора регулируемая', extras.length);
  if (r.top === 'countertop') {
    const p0 = cornerTop(m, r.topOverFront || 0), pts = R ? mirrorPts(p0, W) : p0, xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]), w = Math.max(...xs), dp = Math.max(...zs);
    c.part({ key: 'countertop', name: 'Столешница', group: 'Корпус', mat: 'body', L: Math.max(w, dp), Wd: Math.min(w, dp), T: r.topT, edges: [0, 0, 0, 0], box: [0, Hc, 0, w, r.topT, dp], sec: 0, form: { p: pts.map(([x, z], i) => { const q = pts[(i + 1) % pts.length]; return { x, y: z, ...(z > 0.5 && q[1] > 0.5 && !(x === q[0] && (x === 0 || x === w) && C.k !== 'end') ? { e: ev } : {}) }; }) } });
  }
  return H.finish(m, c);
}
