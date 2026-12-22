// Навесной шкаф: сколько навесов нужно по весу, где они стоят и на чём висят (без экрана).
// Навес стоит внутри, под крышей, у стены на пласти боковины или стойки; крючок идёт сквозь окно в задней стенке
// к планке или шине на стене. Если место занято ящиком — плоское ушко на задний торец боковины.
// Нагрузки типовые: точные — в паспорте навеса.
import { thickAx } from './joints.js';
import { partKg } from './weight.js';

export const HANGS = { plate: 'Навесы, планка под каждый', rail: 'Навесы на общей шине', flat: 'Плоские ушки сзади', own: 'Своё крепление (не считать)' };
export const HANG_KG = { plate: 50, rail: 50, flat: 30 }; // держит один навес, кг
export const HANG_LOAD = 20; // вещей на метр полки, кг
export const BRACKET = 'Уголок усиленный к стене', PLUG = 'Дюбель 8×50 с шурупом', SCREW_WALL = 'Дюбель 10×80 с шурупом, сквозь стенку', RAIL = 'Шина монтажная для навесов, мм';
const H = 62, DEEP = 38, WIDE = 20; // корпус навеса: высота, глубина, ширина
const hit = (p, b) => [0, 1, 2].every((i) => p.box[i] < b[i] + b[i + 3] - 0.5 && p.box[i] + p.box[i + 3] > b[i] + 0.5);

// → null (не висит) или { mode, kg, stuff, need, items: [{ p, n: ось от стены, w: стена, d: ±1, a, s, y, flat }], brackets: [{ x, y, w }], rails, short }
export function hangPlan(m, parts) {
  const r = m.rules, mode = HANGS[r.hang] ? r.hang : 'plate';
  if (r.base !== 'none' || (m.type !== 'cabinet' && m.type !== 'corner') || mode === 'own') return null;
  const top = parts.find((p) => p.key === 'top'); if (!top || top.tilt) return null;
  const y = top.box[1], body = parts.filter((p) => p.group === 'Корпус' && p.mat === 'body' && !p.tilt), z0 = Math.min(0, ...parts.filter((p) => p.mat === 'back').map((p) => p.box[2]));
  const kg = parts.reduce((a, p) => a + partKg(p), 0);
  const flat = body.filter((p) => p !== top && thickAx(p) === 1 && p.box[1] < y - 1), low = parts.filter((p) => p.name === 'Дно ящика');
  const stuff = ([...flat, ...low].reduce((a, p) => a + Math.max(p.box[3], p.box[5]), 0) / 1000) * (r.hangLoad > 0 ? +r.hangLoad : HANG_LOAD);
  // угловой со стенками из плиты: стенка сама лежит на стене — её притягивают дюбелями насквозь
  const walls = body.filter((p) => (thickAx(p) === 2 && p.box[2] < 1 && p.box[3] > 200) || (thickAx(p) === 0 && m.type === 'corner' && p.box[5] > 200 && /^back/.test(p.key)));
  if (m.type === 'corner' && walls.length > 1) {
    const thru = walls.flatMap((p) => { const ax = thickAx(p), o = 2 - ax; return [70, p.box[3 + o] - 70].map((u) => { const v = [0, y - 60, 0]; v[ax] = p.box[ax] + (p.box[ax] < 1 ? p.box[3 + ax] : 0); v[o] = p.box[o] + u; return { p, ax, v, s: p.box[ax] < 1 ? 1 : -1 }; }); });
    return { mode, kg, stuff, all: kg + stuff, held: thru.length * HANG_KG.flat, items: [], brackets: [], rails: [], thru, short: thru.length * HANG_KG.flat < kg + stuff };
  }
  const cand = [];
  for (const p of body) {
    const ax = thickAx(p); if (ax === 1 || p.box[4] < H + 10 || p.box[1] + p.box[4] < y - 1) continue;
    // какой стены касается: задней (любое изделие) или боковой (угловое)
    const w = ax === 0 && p.box[2] < 25 ? 'b' : ax === 2 && m.type === 'corner' ? (p.box[0] < 25 ? 'l' : p.box[0] + p.box[3] > m.W - 25 ? 'r' : null) : null; if (!w) continue;
    const n = w === 'b' ? 2 : 0, d = w === 'r' ? -1 : 1, base = w === 'b' ? z0 : w === 'l' ? 0 : m.W, lim = n === 2 ? m.W : m.D;
    const sides = [1, -1].map((s) => ({ s, a: s > 0 ? p.box[ax] + p.box[ax + 3] : p.box[ax] })).filter((q) => q.a + q.s * WIDE > 0 && q.a + q.s * WIDE < lim);
    const box = (q) => { const b = [0, y - H, 0, 0, H, 0]; b[ax] = Math.min(q.a, q.a + q.s * WIDE); b[ax + 3] = WIDE; b[n] = d > 0 ? base : base - DEEP; b[n + 3] = DEEP; return b; };
    const ok = sides.find((q) => !parts.some((o) => o !== p && o.mat !== 'back' && hit(o, box(q)))), q = ok || sides[0]; if (!q) continue;
    cand.push({ p, w, n, d, base, ax, a: q.a, s: q.s, y, flat: mode === 'flat' || !ok, out: Math.min(p.box[ax], lim - p.box[ax] - p.box[ax + 3]) });
  }
  if (!cand.length) return null;
  cand.sort((a, b) => a.out - b.out || a.a - b.a); // сначала крайние боковины
  const cap = (q) => (r.hangKg > 0 ? +r.hangKg : HANG_KG[q.flat ? 'flat' : mode]), all = kg + stuff, items = [];
  let held = 0; for (const q of cand) { if (items.length >= 2 && held >= all) break; items.push(q); held += cap(q); }
  // ушки слабее: не хватает — второе пониже на той же боковине
  const one = held; for (const q of items.slice()) if (one < all && q.flat && q.p.box[4] > 200 && q.p.box[1] < q.y - 200) { items.push({ ...q, y: q.y - 90 }); held += cap(q); }
  // боков и стоек не хватило — уголки под крышей к задней стене
  const brackets = [], xs = items.filter((q) => q.w === 'b').map((q) => q.a).sort((a, b) => a - b), from = xs[0] ?? 40, to = xs.length > 1 ? xs[xs.length - 1] : m.W - 40;
  const more = Math.min(3, Math.max(0, Math.ceil((all - held) / HANG_KG.flat)));
  for (let i = 0; i < more; i++) { const x = from + ((to - from) * (i + 1)) / (more + 1), b = [x - 20, y - 40, z0, 40, 40, 40]; if (!parts.some((o) => o.mat !== 'back' && o !== top && hit(o, b))) { brackets.push({ x, y, z: z0 }); held += HANG_KG.flat; } }
  const rails = mode === 'rail' && items.some((q) => !q.flat) ? [...new Set(items.filter((q) => !q.flat).map((q) => q.w))].map((w) => ({ w, len: Math.round((w === 'b' ? m.W : m.D) - 10) })) : [];
  return { mode, kg, stuff, all, held, items, brackets, rails, short: held < all };
}

// Список фурнитуры, окна под крючки в задней стенке, предупреждение
export function applyHang(m, c) {
  const P = hangPlan(m, c.parts); if (!P) return null;
  const box = P.items.filter((q) => !q.flat), ears = P.items.length - box.length, { hw } = c;
  if (box.length) hw('Навес мебельный (пара)', Math.ceil(box.length / 2));
  if (ears) hw('Навес плоский (ушко)', ears);
  if (P.rails.length) for (const q of P.rails) { hw(RAIL, q.len); hw(PLUG, Math.max(2, Math.ceil(q.len / 400) + 1)); }
  else if (box.length) { hw('Планка навеса на стену', box.length); hw(PLUG, box.length * 2); }
  if (P.thru) hw(SCREW_WALL, P.thru.length);
  if (ears + P.brackets.length) hw(PLUG, ears + P.brackets.length);
  if (P.brackets.length) hw(BRACKET, P.brackets.length);
  for (const q of box) {
    const o = q.n === 2 ? 0 : 2, mid = q.a + (q.s * WIDE) / 2;
    const b = c.parts.find((p) => p.mat === 'back' && thickAx(p) === q.n && Math.abs(p.box[q.n] - q.base) < 30 && p.box[o] < mid - WIDE / 2 + 1 && p.box[o] + p.box[o + 3] > mid + WIDE / 2 - 1 && p.box[1] < q.y - 60 && p.box[1] + p.box[4] > q.y - 12);
    if (b) (b.auto ||= []).push({ id: `hang${Math.round(q.a)}${q.w}`, t: 'rect', x: mid + q.s * 2 - b.box[o], y: q.y - 34 - b.box[1], ax: 0, ay: 0, w: WIDE - 4 + 8, h: 36, r: 0, note: 'окно под крючок навеса', src: 'hang' });
  }
  if (P.short) c.warnings.push(`Навесной шкаф: с вещами около ${Math.round(P.all)} кг, крепления держат ${Math.round(P.held)} кг. Поставьте стойку, возьмите навесы крепче или уменьшите нагрузку на полки.`);
  return P;
}
// Отверстия в детали под навес: [x, y, z] в осях изделия, edge — в торец
export const hangHoles = (q) => { const at = (n, y) => { const v = [0, y, 0]; v[q.ax] = q.flat ? q.p.box[q.ax] + q.p.box[q.ax + 3] / 2 : q.a; v[q.n] = n; return v; }; return q.flat ? [at(q.d > 0 ? q.p.box[q.n] : q.p.box[q.n] + q.p.box[q.n + 3], q.y - 22), at(q.d > 0 ? q.p.box[q.n] : q.p.box[q.n] + q.p.box[q.n + 3], q.y - 54)] : [at(q.base + q.d * 24, q.y - 26), at(q.base + q.d * 24, q.y - 50)]; };
// Бруски для 3D: a — от пласти внутрь, b — от низа крыши вниз (минус), n — от стены
export function hangBox(q, a0, a1, b0, b1, n0, n1) {
  const b = [0, q.y + b0, 0, 0, b1 - b0, 0], A = [q.a + q.s * a0, q.a + q.s * a1], N = [q.base + q.d * n0, q.base + q.d * n1];
  b[q.ax] = Math.min(...A); b[q.ax + 3] = Math.abs(A[1] - A[0]); b[q.n] = Math.min(...N); b[q.n + 3] = Math.abs(N[1] - N[0]); return b;
}
