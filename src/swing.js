// Что мешает открыть двери и выдвинуть ящики. Чистая геометрия на плане, мм.
//   купе: slideBlocked — ящик за местом, где двери перекрываются;
//   помещение: roomSwing — дверь или ящик модуля упирается в соседа или стену.
import { HANDLES, handleOf } from './model.js';
import { quadsHit } from './walls.js';

const R = Math.round;
// ---------- раздвижные двери ----------
// Сколько мм не хватает, чтобы проём x0…x1 освободился: полотна одной направляющей надо убрать влево и вправо от него.
export function slideOver(W, w, tracks, x0, x1) {
  return Math.max(0, ...tracks.map((n) => Math.min(...Array.from({ length: n + 1 }, (_, a) => Math.max(0, a * w - x0) + Math.max(0, (n - a) * w - (W - x1))))));
}
// → [{ sec, comp, keys, n, over }] — отсеки, из которых внутренние ящики не выйдут
export function slideBlocked(m, parts) {
  const doors = parts.filter((p) => p.name === 'Дверь-купе'); if (!doors.length) return [];
  const w = doors[0].box[3], tracks = [0, 1].map((t) => doors.filter((p) => p.track === t).length).filter(Boolean), by = new Map();
  for (const p of parts) {
    const q = /^(.*-c(\d+))-i(\d+)-/.exec(p.key); if (!q) continue;
    const g = by.get(q[1]) || { node: q[1], sec: p.sec, comp: +q[2], keys: [], x0: 1e9, x1: -1e9, ids: new Set() };
    g.keys.push(p.key); g.ids.add(q[3]); g.x0 = Math.min(g.x0, p.box[0]); g.x1 = Math.max(g.x1, p.box[0] + p.box[3]); by.set(q[1], g);
  }
  return [...by.values()].map((g) => ({ ...g, n: g.ids.size, over: slideOver(m.W, w, tracks, g.x0, g.x1) })).filter((g) => g.over > 0.5);
}

// ---------- двери и ящики в помещении ----------
// Насколько ручка выступает за фасад, мм
const PROJ = { knob: 25, round: 35, square: 35, tbar: 35, knurl: 35, cup: 28, leather: 12, tab: 20, edge: 6, push: 0 };
export const handleOut = (m, key) => { const h = HANDLES[handleOf(m, key)]; return !h || h.gola ? 0 : PROJ[h.shape] ?? 35; };
// Что открывается у модуля, в его координатах: { kind:'swing'|'pull', key, name, … }
export function movers(m, parts) {
  const out = [], run = {};
  for (const p of parts) { const q = /^(.*)-side-l$/.exec(p.key); if (q && p.run) run[q[1]] = p.run; }
  for (const p of parts) {
    const [x, y, z, w, h, d] = p.box;
    if (p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge' && !p.fold && !p.hingeName) {
      const a = ((p.tilt?.ax === 'y' ? p.tilt.deg : 0) * Math.PI) / 180;
      out.push({ kind: 'swing', key: p.key, name: p.name, c: [x + w / 2, z + d / 2], w, T: p.T || d, a, hinge: p.hinge || 'l', y0: y, y1: y + h, out: handleOut(m, p.key) });
    } else if (p.name === 'Дверь' && p.mech === 'flap') out.push({ kind: 'pull', key: p.key, name: p.name, x0: x, x1: x + w, z: z + d, need: h, y0: y, y1: y + h, out: 0 });
    else if (p.name === 'Фасад ящика') { const k = p.key.replace(/-front$/, ''); out.push({ kind: 'pull', key: p.key, name: p.name, x0: x, x1: x + w, z: z + d, need: run[k] || Math.max(200, m.D - 80), y0: y, y1: y + h, out: handleOut(m, p.key) }); }
  }
  return out;
}
// Полотно двери, открытой на угол t (градусы), и её ручка — четырёхугольники на плане
export function leafAt(q, t) {
  const s = q.hinge === 'l' ? 1 : -1, al = [Math.cos(q.a) * s, -Math.sin(q.a) * s], n = [Math.sin(q.a), Math.cos(q.a)], T = q.T;
  // ось петли — внутри толщины двери: открытая на 90° дверь не выходит за бок шкафа
  const P = [q.c[0] - al[0] * (q.w / 2 - T / 2), q.c[1] - al[1] * (q.w / 2 - T / 2)], r = (t * Math.PI) / 180, C = Math.cos(r), S = Math.sin(r);
  const pt = (u, v) => { const a = u - T / 2, b = v - T / 2, A = a * C - b * S, B = a * S + b * C; return [P[0] + al[0] * A + n[0] * B, P[1] + al[1] * A + n[1] * B]; };
  const quad = (u0, u1, v0, v1) => [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)];
  return [quad(Math.min(25, q.w / 4), q.w, 0, T), ...(q.out ? [quad(q.w - 55, q.w - 35, T, T + q.out)] : [])];
}
// выпуклый четырёхугольник против прямоугольника [x0, z0, x1, z1]
export function quadHits(Q, [x0, z0, x1, z1], tol = 1) {
  const B = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], ax = [[1, 0], [0, 1]];
  for (let i = 0; i < 2; i++) { const a = Q[i], b = Q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; ax.push([(b[1] - a[1]) / l, (a[0] - b[0]) / l]); }
  return ax.every(([ex, ez]) => { const pr = (P) => { const v = P.map((p) => p[0] * ex + p[1] * ez); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = pr(Q), [b0, b1] = pr(B); return a1 - b0 > tol && b1 - a0 > tol; });
}
const STEP = 2;
export const OPEN_OK = 85, WALL_OK = 80; // у стены последние градусы съедает ручка — это обычное дело; у соседа нужно больше
// to(x, z) → точка комнаты; obs: [{ box:[x,y,z,w,h,d], … }] → { free, need, by } (free — градусы или мм) или null
export function blockOf(q, to, obs) {
  const near = obs.filter((o) => o.box[1] < q.y1 - 1 && o.box[1] + o.box[4] > q.y0 + 1).map((o) => ({ o, r: [o.box[0], o.box[2], o.box[0] + o.box[3], o.box[2] + o.box[5]] }));
  const hit = (Q, k) => (k.o.box.q ? quadsHit(Q, k.o.box.q, 1) : quadHits(Q, k.r)); // сосед под углом — по его контуру
  if (q.kind === 'swing') {
    for (let t = STEP; t < OPEN_OK; t += STEP) for (const L of leafAt(q, t)) { const G = L.map(([x, z]) => to(x, z)), h = near.find((k) => (t < WALL_OK || !k.o.wall) && hit(G, k)); if (h) return { free: t - STEP, need: 90, by: h.o }; }
    return null;
  }
  let best = null;
  const G = [[q.x0 + 1, q.z], [q.x1 - 1, q.z], [q.x1 - 1, q.z + q.need + q.out], [q.x0 + 1, q.z + q.need + q.out]].map(([x, z]) => to(x, z));
  for (const k of near) {
    if (!hit(G, k)) continue;
    let lo = 0, hi = q.need; // место перед ящиком — двоичным поиском
    while (hi - lo > 1) { const c = (lo + hi) / 2, Q = [[q.x0 + 1, q.z], [q.x1 - 1, q.z], [q.x1 - 1, q.z + c + q.out], [q.x0 + 1, q.z + c + q.out]].map(([x, z]) => to(x, z)); if (hit(Q, k)) hi = c; else lo = c; }
    if (lo < q.need - 5 && (!best || lo < best.free)) best = { free: R(lo), need: q.need, by: k.o };
  }
  return best;
}
