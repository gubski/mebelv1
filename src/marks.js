// Отверстия и кромка деталей в мм изделия — чтобы показать их прямо на 3D-модели. Чистый расчёт, без three.js.
import { thickAx } from './joints.js';
import { faceAxes } from './shape.js';
import { byV } from './machine.js';
import { tiltQ, qrot } from './partops.js';

// Система детали (x — вдоль L, y — вдоль Wd, n — от середины толщины) → точка и направления в изделии
export function frameOf(p) {
  const b = p.box, ax = thickAx(p), [ua, va] = faceAxes(ax), U = b[3 + ua], V = b[3 + va], sw = byV(p, U, V), q = p.tilt ? tiltQ(p.tilt) : null, c = [0, 1, 2].map((k) => b[k] + b[k + 3] / 2);
  const [ou, ov] = sw ? [(U - p.Wd) / 2, (V - p.L) / 2] : [(U - p.L) / 2, (V - p.Wd) / 2], turn = (v) => (q ? qrot(q, v) : v);
  const unit = (k) => turn([0, 1, 2].map((i) => +(i === k)));
  return { ax, ex: unit(sw ? va : ua), ey: unit(sw ? ua : va), en: unit(ax), T: b[3 + ax], at(x, y, n = 0) {
    const w = [0, 0, 0]; w[ua] = b[ua] + (sw ? y : x) + ou; w[va] = b[va] + (sw ? x : y) + ov; w[ax] = c[ax] + n; const r = turn(w.map((v, i) => v - c[i])); return r.map((v, i) => v + c[i]); } };
}
const can = (p) => p.box && !p.prism && !p.fake && !p.buy;
const add = (a, d, k) => a.map((v, i) => v + d[i] * k);
// holes — карта присадки. Возвращает [{ key, list: [{ c — середина, dir — ось, d, len, run?, w? }] }]
export function holeMarks(parts, holes) {
  const out = [];
  for (const p of parts) {
    const H = holes.get(p.key) || []; if (!H.length || !can(p)) continue;
    const f = frameOf(p), list = [], T = f.T;
    for (const h of H) {
      if (h.face[0] === 'E') {
        const e = +h.face[1], len = +h.depth || 20, dir = e < 3 ? f.ex : f.ey, s = e % 2 ? 1 : -1, a = f.at(e === 1 ? 0 : e === 2 ? p.L : h.x, e === 3 ? 0 : e === 4 ? p.Wd : h.y, h.z == null ? 0 : h.z - T / 2);
        list.push({ c: add(a, dir, s * (len / 2 - 0.4)), dir, d: h.d, len: len + 0.8, ...(h.len ? { run: h.dir === 'y' ? f.ey : f.ex, w: h.len } : {}) }); continue;
      }
      const minus = /слева|сзади|снизу|левая|внутр/.test(h.side || ''), thr = !(+h.depth > 0) || +h.depth >= T, len = thr ? T : +h.depth;
      for (const [x, y] of h.all || [[h.x, h.y]]) list.push({ c: f.at(x, y, thr ? 0 : (minus ? -1 : 1) * (T / 2 - len / 2 + 0.2)), dir: f.en, d: h.d, len: len + (thr ? 0.8 : 0.4), ...(h.len ? { run: h.dir === 'y' ? f.ey : f.ex, w: h.len } : {}) });
    }
    out.push({ key: p.key, list });
  }
  return out;
}
// Кромка: полоски по торцам [{ key, list: [{ a, b — концы, en — поперёк торца, T, e }] }]
export function bandMarks(parts) {
  const out = [];
  for (const p of parts) {
    if (!can(p) || !p.edges) continue;
    const f = frameOf(p), { L, Wd: W } = p, runs = p.band ? p.band.filter((r) => r.e > 0).flatMap((r) => r.pts.slice(1).map((q, i) => ({ a: r.pts[i], b: q, e: r.e })))
      : [[[0, W], [L, W]], [[0, 0], [L, 0]], [[0, 0], [0, W]], [[L, 0], [L, W]]].map(([a, b], i) => ({ a, b, e: +p.edges[i] || 0 })).filter((r) => r.e > 0);
    if (runs.length) out.push({ key: p.key, list: runs.map((r) => ({ a: f.at(...r.a), b: f.at(...r.b), en: f.en, T: f.T, e: r.e })) });
  }
  return out;
}
export const BAND_COLORS = [[1.5, '#d07a2c'], [0.9, '#c4a72f'], [0, '#2f8f87']];
export const bandColor = (e) => BAND_COLORS.find(([k]) => e >= k)[1];
