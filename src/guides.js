// Линии разметки: плоскости и линии, к которым прилипают детали. В раскрой и чертежи не попадают.
// m.guides = [{ id, k: 'plane'|'line', ax, at, at2 }]: плоскость — по оси ax на отметке at (мм изделия);
// линия идёт вдоль оси ax, at и at2 — её место по двум другим осям (в порядке x → y → z).
import { newId } from './model.js';

const R1 = (v) => Math.round(v * 10) / 10;
export const GUIDE_KINDS = { plane: 'Плоскость', line: 'Линия' };
export const GUIDE_MAX = 24;
export const acrossOf = (g) => [0, 1, 2].filter((i) => i !== g.ax); // оси, по которым стоит линия
export function addGuide(m, k, ax, at, at2 = 0) {
  if (!GUIDE_KINDS[k] || ![0, 1, 2].includes(ax) || !Number.isFinite(at) || (k === 'line' && !Number.isFinite(at2))) return null;
  if ((m.guides || []).length >= GUIDE_MAX) return null;
  const g = { id: newId('g'), k, ax, at: R1(at), ...(k === 'line' ? { at2: R1(at2) } : {}) };
  (m.guides ||= []).push(g); return g;
}
export function setGuide(m, id, f, v) { const g = (m.guides || []).find((q) => q.id === id); if (g && ['at', 'at2'].includes(f) && Number.isFinite(v)) g[f] = R1(v); return g; }
export function delGuide(m, id) { m.guides = (m.guides || []).filter((q) => id && q.id !== id); if (!m.guides.length) delete m.guides; }
// отметки по осям: [{ ax, at }]
export const guideMarks = (m) => (m?.guides || []).flatMap((g) => (g.k === 'line' ? acrossOf(g).map((ax, i) => ({ ax, at: i ? g.at2 : g.at, id: g.id })) : [{ ax: g.ax, at: g.at, id: g.id }]));
// «коробки» для общего прилипания (snapDelta): по своей оси — отметка, по остальным не прилипают
export const guideBoxes = (m) => guideMarks(m).map((q) => { const b = [NaN, NaN, NaN, 0, 0, 0]; b[q.ax] = q.at; b.nm = 'разметка'; return b; });
// сдвиг вдоль одной оси: край или середина детали ближе thr к отметке → точный сдвиг, иначе null
export function snapAlong(m, box, ax, d, thr = 10) {
  let best = null;
  for (const q of guideMarks(m)) if (q.ax === ax) for (const v of [box[ax], box[ax] + box[ax + 3] / 2, box[ax] + box[ax + 3]]) { const e = q.at - v; if (Math.abs(e - d) <= thr && (best == null || Math.abs(e - d) < Math.abs(best - d))) best = e; }
  return best;
}
