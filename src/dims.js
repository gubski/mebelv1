// Размеры на 3D-модели. Автоматические внутренние (ширины секций, высоты отсеков) и поставленные вручную (m.dims).
// Ручной размер привязан к деталям: точка = [ключ детали, доли по её габариту], поэтому он сам меняется вместе с изделием.
import { openings } from './layout.js';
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
// Ширины секций — цепочкой перед изделием, высоты отсеков — по середине секции; у вложенных секций — внутри своего отсека.
// node — чей это размер: по нему щелчок по цифре открывает поле ввода.
export function innerDims(m, off = 80) {
  if (m.type !== 'cabinet') return [];
  const rs = openings(m), out = [], z = m.D;
  for (const sec of new Set(rs.map((r) => r.sec))) {
    const own = rs.filter((r) => r.sec === sec), up = sec.replace(/s\d+$/, ''), r = own[0], par = up && rs.find((q) => `${q.node}-` === up);
    if (new Set(rs.filter((q) => q.sec.replace(/s\d+$/, '') === up).map((q) => q.sec)).size > 1) {
      const y = par ? par.y0 + (par.y1 - par.y0) * 0.08 : 0, zz = par ? z + 4 : z + off * 0.45;
      out.push({ kind: 'w', node: sec, a: [r.x0, y, zz], b: [r.x1, y, zz], v: R1(r.x1 - r.x0) });
    }
    if (own.length > 1) for (const q of own) { const x = q.x0 + (q.x1 - q.x0) * (q.c.sub?.length ? 0.04 : 0.5); out.push({ kind: 'h', node: q.node, a: [x, q.y0, z + 4], b: [x, q.y1, z + 4], v: R1(q.y1 - q.y0) }); }
  }
  return out;
}
