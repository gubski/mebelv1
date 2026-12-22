// Настройки стыка: вид, шаг, отступ, число и точные места крепежа — у одного стыка, у таких же или у всего изделия.
// Чистая логика; сами стыки считает joints.js, хранится только m.joints['end|face'].
import { JOINTS } from './joints.js';

const R1 = (v) => Math.round(v * 10) / 10;
const cfg = (m, id) => ((m.joints ||= {})[id] ||= {});
const tidy = (m) => { for (const [id, j] of Object.entries(m.joints || {})) if (!Object.keys(j).length) delete m.joints[id]; };
export const jointOf = (built, id) => (built.joints || []).find((j) => j.id === id) || null;
// Такие же стыки: те же по названию детали сходятся так же (все полки с левым боком и с правым — разные названия, но один вид стыка)
const fam = (p) => String(p.name).replace(/ (левый|правый|левая|правая)$/, '');
export const alike = (built, J) => (built.joints || []).filter((j) => !j.soft && fam(j.end) === fam(J.end) && fam(j.face) === fam(J.face) && j.te === J.te && j.ax === J.ax);
export const scopeJoints = (built, J, scope) => (scope === 'all' ? (built.joints || []).filter((j) => !j.soft) : scope === 'like' ? alike(built, J) : [J]);

// patch: { k, pitch, edge, n, pts, side } — null убирает свою настройку. «Всё изделие» меняет само правило.
export function setJoints(m, built, id, patch, scope = 'one') {
  const J = jointOf(built, id); if (!J) return 0;
  const list = scopeJoints(built, J, scope), rule = { k: 'joint', pitch: 'jointPitch', edge: 'jointEdge' };
  for (const [f, v] of Object.entries(patch)) {
    if (scope === 'all' && rule[f] && v != null) m.rules[rule[f]] = v;
    for (const j of list) {
      const o = cfg(m, j.id);
      if (f === 'k') delete o.one; else if (f !== 'side') { delete o.one; if (f !== 'pts') delete o.pts; }
      if (f === 'pitch' || f === 'pts') delete o.n;
      if (f === 'n') delete o.pitch;
      if (v == null || v === '' || v === 0 || (scope === 'all' && rule[f]) || (Array.isArray(v) && !v.length)) delete o[f]; else o[f] = Array.isArray(v) ? [...v] : v;
    }
  }
  tidy(m);
  return list.length;
}
// Все настройки этого стыка — на такие же или на всё изделие
export function spreadJoint(m, built, id, scope) {
  const J = jointOf(built, id), src = JSON.parse(JSON.stringify(m.joints?.[id] || {})); if (!J) return 0;
  const list = scopeJoints(built, J, scope).filter((j) => j.id !== id);
  for (const j of list) (m.joints ||= {})[j.id] = { ...JSON.parse(JSON.stringify(src)), k: J.kind };
  tidy(m);
  return list.length + 1;
}
// Место крепежа: ближе к концу — отсчёт от конца, чтобы оно не уезжало при изменении размера
export const store = (J, at) => { const len = J.hi - J.lo, v = R1(at); return v > len / 2 + 0.05 ? -Math.max(0.1, R1(len - v)) : v; };
export const places = (J) => J.pts.map((q) => R1(q.at - J.lo));
export function setPlaces(m, J, list) {
  const len = J.hi - J.lo, v = [...new Set(list.map(R1))].filter((x) => x >= 0 && x <= len).sort((a, b) => a - b);
  const o = cfg(m, J.id); delete o.n; delete o.one;
  if (v.length) o.pts = v.map((x) => store(J, x)); else delete o.pts;
  tidy(m);
  return v;
}
export const hasSide = (k) => ['cam', 'corner', 'pocket', 'rafix', 'bolt', 'hidden'].includes(k);
export const lineJoint = (k) => !!(JOINTS[k]?.line || JOINTS[k]?.free || k === 'none');
