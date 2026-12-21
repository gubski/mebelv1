// Правки отдельных деталей внутри готового изделия. Правила (rules.js) строят деталь, правка накладывается сверху
// и переживает любое изменение размеров:
//   m.edit[key] = { off: true — удалена, d: [6] — сдвиг граней (низ x,y,z и верх x,y,z), мм,
//                   name — своё имя, edges: [4] — кромка по сторонам, grain: 'w' — волокна поперёк длины, hide: true — скрыта в 3D }
//   m.free — детали, добавленные вручную (у изделия «С нуля» — все детали). В шкафу грани такой детали привязаны
//   к соседям: fp.rel = { f: [6 × null | [ключ детали или '*', сторона 0|1, отступ]], c: [доли середины от габарита] }.
import { thickAx } from './joints.js';

const R1 = (v) => Math.round(v * 100) / 100;
const lo = (b, i) => b[i], hi = (b, i) => b[i] + b[i + 3];

// Деталь стала больше / меньше по осям: длина и ширина меняются вместе с коробкой
export function setBox(p, box) {
  const t = thickAx(p), [a, b] = [0, 1, 2].filter((i) => i !== t);
  const la = Math.abs(p.box[3 + a] - p.L) <= Math.abs(p.box[3 + b] - p.L) - (/^Дверь/.test(p.name) && a === 1 ? 0 : 0.001) || (Math.abs(p.box[3 + a] - p.L) < 0.5 && Math.abs(p.box[3 + b] - p.L) > 0.5) ? a : b, wa = la === a ? b : a;
  p.L = R1(p.L + box[3 + la] - p.box[3 + la]); p.Wd = R1(p.Wd + box[3 + wa] - p.box[3 + wa]); p.T = R1(p.T + box[3 + t] - p.box[3 + t]);
  p.box = box;
  return p;
}

// Правки деталей из m.edit. c — сборщик rules.js: { parts, hw, owned: Map(ключ → [[название, штук]]) }
export function applyEdits(m, c) {
  const E = m.edit;
  if (!E) return;
  for (let i = c.parts.length - 1; i >= 0; i--) {
    const p = c.parts[i], e = E[p.key];
    if (!e) continue;
    if (e.off) { c.parts.splice(i, 1); for (const [n, k] of c.owned.get(p.key) || []) c.hw(n, -k); continue; }
    if (e.d?.some((v) => v)) {
      const b = p.box, d = e.d, n = [0, 1, 2].map((q) => b[q] + (d[q] || 0));
      const s = [0, 1, 2].map((q) => Math.max(1, b[q + 3] + (d[q + 3] || 0) - (d[q] || 0)));
      setBox(p, [...n, ...s].map(R1));
      if (p.pivotX != null) p.pivotX += p.hinge === 'r' ? d[3] || 0 : d[0] || 0;
      p.moved = true;
    }
    if (e.edges) p.edges = [0, 1, 2, 3].map((q) => (e.edges[q] != null ? +e.edges[q] : p.edges[q]));
    if (e.name) p.label = e.name;
    if (e.grain) p.grain = e.grain;
  }
  for (const [n, k] of Object.entries(c.hardware)) if (!(k > 0)) delete c.hardware[n];
}

const over = (a, b, i) => Math.min(hi(a, i), hi(b, i)) - Math.max(lo(a, i), lo(b, i)) > -0.6;
// Привязать грани новой детали к тем деталям изделия, которых она касается (или с которыми стоит вровень)
export function makeRel(fp, parts, m) {
  const b = fp.box, dim = [m.W, m.H, m.D], f = [null, null, null, null, null, null];
  const P = parts.filter((p) => p.key !== fp.id && !p.hand && p.group !== 'Фасады' && !p.adjustable);
  for (let i = 0; i < 3; i++) for (const s of [0, 1]) {
    const v = s ? hi(b, i) : lo(b, i), [o1, o2] = [0, 1, 2].filter((q) => q !== i);
    const near = P.filter((p) => over(p.box, b, o1) && over(p.box, b, o2));
    const touch = near.find((p) => Math.abs((s ? lo(p.box, i) : hi(p.box, i)) - v) < 0.6), flush = near.find((p) => Math.abs((s ? hi(p.box, i) : lo(p.box, i)) - v) < 0.6);
    const edge = Math.abs(v) < 0.6 ? 0 : Math.abs(v - dim[i]) < 0.6 ? 1 : null;
    f[i + 3 * s] = touch ? [touch.key, 1 - s, 0] : edge != null ? ['*', edge, 0] : flush ? [flush.key, s, 0] : null;
  }
  return { f, c: [0, 1, 2].map((i) => Math.round(((b[i] + b[i + 3] / 2) / (dim[i] || 1)) * 1e5) / 1e5) };
}
// Коробка детали при нынешних размерах изделия
export function relBox(fp, byKey, m) {
  const b = [...fp.box], r = fp.rel;
  if (!r) return b;
  const dim = [m.W, m.H, m.D], t = 'xyz'.indexOf(fp.ax);
  const val = (q) => { if (!q) return null; if (q[0] === '*') return null; const p = byKey.get(q[0]); return p ? (q[1] ? 1 : 0) : null; };
  for (let i = 0; i < 3; i++) {
    const at = (q, i2) => (q[0] === '*' ? (q[1] ? dim[i2] : 0) : q[1] ? hi(byKey.get(q[0]).box, i2) : lo(byKey.get(q[0]).box, i2)) + (q[2] || 0);
    const ok = (q) => !!q && (q[0] === '*' || val(q) != null), A = r.f?.[i], B = r.f?.[i + 3];
    if (ok(A) && ok(B) && i !== t) { const a = at(A, i), z = at(B, i); if (z - a > 1) { b[i] = a; b[i + 3] = z - a; } }
    else if (ok(A)) b[i] = at(A, i);
    else if (ok(B)) b[i] = at(B, i) - b[i + 3];
    else if (r.c) b[i] = r.c[i] * dim[i] - b[i + 3] / 2;
  }
  return b.map(R1);
}
