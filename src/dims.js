// Размеры на 3D-модели. Автоматические внутренние (ширины секций, высоты отсеков) и поставленные вручную (m.dims).
// Ручной размер привязан к деталям: точка = [ключ детали, доли по её габариту], поэтому он сам меняется вместе с изделием.
import { compRects } from './designer.js';
import { newId } from './model.js';

const R1 = (v) => Math.round(v * 10) / 10;
// точка в мм → привязка к детали
export function anchor(p, at) {
  const b = p.box;
  return [p.key, ...[0, 1, 2].map((i) => (b[i + 3] > 0 ? Math.round(((at[i] - b[i]) / b[i + 3]) * 1e5) / 1e5 : 0))];
}
export function anchorAt(parts, a) {
  const p = parts.find((x) => x.key === a[0]);
  return p ? [0, 1, 2].map((i) => p.box[i] + p.box[i + 3] * a[i + 1]) : null;
}
export function addDim(m, a, b) {
  const d = { id: newId('d'), a, b };
  (m.dims ||= []).push(d);
  return d;
}
export const delDim = (m, id) => { m.dims = (m.dims || []).filter((d) => d.id !== id); if (!m.dims.length) delete m.dims; };
// → [{ id, a: [x,y,z], b, v }]; размер, чьей детали больше нет, не рисуется, но хранится (вернётся с отменой)
export function manualDims(m, parts) {
  const out = [];
  for (const d of m.dims || []) {
    const a = anchorAt(parts, d.a), b = anchorAt(parts, d.b);
    if (a && b) out.push({ id: d.id, a, b, v: R1(Math.hypot(...a.map((q, i) => q - b[i]))) });
  }
  return out;
}
// Ширины секций — цепочкой перед изделием, высоты отсеков — по середине секции на передней плоскости
export function innerDims(m, off = 80) {
  if (m.type !== 'cabinet') return [];
  const rs = compRects(m), out = [], z = m.D;
  if (m.sections.length > 1) m.sections.forEach((s, si) => { const r = rs.find((q) => q.si === si); out.push({ kind: 'w', a: [r.x0, 0, z + off * 0.45], b: [r.x1, 0, z + off * 0.45], v: R1(r.x1 - r.x0) }); });
  m.sections.forEach((s, si) => {
    if (s.comps.length < 2) return;
    for (const r of rs.filter((q) => q.si === si)) { const x = r.x0 + (r.x1 - r.x0) * 0.5; out.push({ kind: 'h', a: [x, r.y0, z + 4], b: [x, r.y1, z + 4], v: R1(r.y1 - r.y0) }); }
  });
  return out;
}
