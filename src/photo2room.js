// Разметка фото (линии комнаты, проёмы, мебель — прямоугольниками в точках снимка) → помещение программы.
// Размеры и места считает геометрия (phroom.js); из разметки берётся только «что это» и «где на снимке».
import { ROOM_TYPES, APPLIANCES, OPENINGS, dimsOf, itemFrom, newRoom, wallLen } from './room.js';
import { PRODUCTS, compartment, section } from './model.js';
import { hit, onFloor, onWall, seenDepth } from './phroom.js';

const mid = (v, a, b) => Math.max(a, Math.min(b, v)), R5 = (v) => Math.round(v / 5) * 5, R10 = (v) => Math.round(v / 10) * 10;
export const rowRef = (c) => (c.a ? `a:${c.a}` : `k:${c.k}`);
const allRows = (t) => Object.values(ROOM_TYPES[t].catalog).flat();
export function rowFor(type, ref, W) {
  let cs = allRows(type).filter((c) => rowRef(c) === ref);
  if (!cs.length) for (const t of Object.keys(ROOM_TYPES)) { cs = allRows(t).filter((c) => rowRef(c) === ref); if (cs.length) break; }
  if (!cs.length) { const [q, k] = String(ref || '').split(':'); if (q === 'a' && APPLIANCES[k]) return { a: k }; if (q === 'k' && PRODUCTS[k] && PRODUCTS[k].type !== 'free') return { k, level: PRODUCTS[k].rules?.base === 'none' ? 'wall' : 'floor' }; return null; }
  const w = (c) => c.W || (c.a ? APPLIANCES[c.a].W : PRODUCTS[c.k]?.W) || 600;
  return cs.slice().sort((a, b) => Math.abs(w(a) - W) - Math.abs(w(b) - W))[0];
}
// Обычная глубина (мм) — плоскость фасада от стены; фасад 18 мм входит
export function depthOf(c) { const A = c.a && APPLIANCES[c.a]; return A ? A.D : (c.D || PRODUCTS[c.k]?.D || 560) + 18; }
export const isFreeRow = (c) => c.level === 'free' || (c.a && APPLIANCES[c.a].level === 'free');
const isUp = (c) => c.level === 'wall' || (c.a && APPLIANCES[c.a].level === 'wall');
const quadOf = (x) => [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]];
export const flatQuad = (q) => q.flat();

// Место предмета по фото, мм: { u, w, y, h } у стены или { cx, cz, w, h, rot } для стоящих отдельно
export function placeOnPhoto(cam, it, D, c) {
  const q = quadOf(it.q);
  if (it.wall === 'free') {
    // низ не виден (заслонён или обрезан краем снимка) — меряем по верхнему краю на обычной высоте предмета
    const low = it.top || Math.max(q[2][1], q[3][1]) > cam.h * 0.985, hh = (c.a ? APPLIANCES[c.a].H : PRODUCTS[c.k].H) / 1000;
    if (low) { const A = hit(cam, q[0], 1, hh), B = hit(cam, q[1], 1, hh); if (!A || !B) return null; const w = Math.hypot(B[0] - A[0], B[2] - A[2]) * 1000, side = Math.abs(B[2] - A[2]) > 1.2 * Math.abs(B[0] - A[0]); return { cx: (A[0] + B[0]) * 500, cz: (A[2] + B[2]) * 500, w, h: 0, d: depthOf(c) * mid(w / (c.a ? APPLIANCES[c.a].W : PRODUCTS[c.k].W), 0.6, 1.6), rot: side ? 90 : 0 }; }
    const A = onFloor(cam, q[3]), B = onFloor(cam, q[2]); if (!A || !B) return null;
    const dx = B[0] - A[0], dz = B[1] - A[1], w = Math.hypot(dx, dz), sideways = Math.abs(dz) > Math.abs(dx);
    const up = (i, P) => hit(cam, q[i], sideways ? 0 : 2, (sideways ? P[0] : P[1]) / 1000)?.[1] || 0, tops = [up(0, A), up(1, B)].filter(Boolean), top = tops.length && [0, tops.reduce((a, b) => a + b, 0) / tops.length], d = depthOf(c) * (isFreeRow(c) ? mid(w / (c.a ? APPLIANCES[c.a].W : PRODUCTS[c.k].W), 0.6, 1.6) : 1);
    // точки — передний край: середина предмета дальше от камеры
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, s = Math.sign(cam.C[0] * 1000 - mx) || 1;
    return { cx: sideways ? mx - (s * d) / 2 : mx, cz: sideways ? mz : mz - d / 2, w, h: top ? top[1] * 1000 : 0, d, rot: sideways ? (s > 0 ? 90 : 270) : 0 };
  }
  return onWall(cam, it.wall, q, it.d || depthOf(c), D);
}
// Глубина комнаты: сколько видно (передняя стена почти никогда не попадает в кадр)
export const minDepth = (cam, marks) => R10(Math.max(cam.C[2] * 1000 + 200, Math.min(seenDepth(cam, marks), 12000), 1200));

// Боковой стены на снимке нет и ширину не задали: комната кончается там, где кончается видимое (предметы, линии задней стены).
// Меняет найденную камеру: x считается от нового левого края.
export function fitSides(sol, data) {
  const L = data.lines || [], c = sol.cam, has = (...k) => L.some((m) => k.includes(m.e)), l = has('bl', 'lc', 'lf'), r = has('br', 'rc', 'rf'); if (sol.okW) return sol;
  const xs = [];
  for (const x of [...(data.items || []), ...(data.openings || [])]) if (x.wall === 'b' && x.q?.length === 8) { const row = x.ref && rowFor(data.roomType, x.ref, 600); if (x.ref && !row) continue; const p = onWall(c, 'b', quadOf(x.q), row ? depthOf(row) : 0, 0); if (p) xs.push(p.u / 1000, (p.u + p.w) / 1000); }
  for (const m of L) if (m.e === 'bc' || m.e === 'bf') for (const q of [[m.x1, m.y1], [m.x2, m.y2]]) { const h = hit(c, q, 2, 0); if (h) xs.push(h[0]); }
  if (!xs.length) return sol;
  const a = l ? 0 : Math.min(...xs), b = r ? c.W : Math.max(...xs, a + 1.5);
  c.C[0] -= a; c.W = b - a; sol.W = c.W * 1000; return sol;
}
// Ряд у стены: общие края соседей совпадают, ширины — к ближайшим 50 мм, если замер от них не дальше 25
export function tidyRow(row, L) {
  row.sort((a, b) => a.u - b.u);
  for (let i = 1; i < row.length; i++) { const A = row[i - 1], B = row[i], g = B.u - A.u - A.w; if (Math.abs(g) < 90) { const e = (A.u + A.w + B.u) / 2; const r = B.u + B.w; A.w = e - A.u; B.u = e; B.w = r - e; } }
  for (const x of row) { x.raw = x.w; const n = Math.round(x.w / 50) * 50; x.w = Math.max(150, x.fix || (Math.abs(n - x.w) <= 25 ? n : R5(x.w))); }
  // группы стоящих вплотную: сохраняем середину группы, у угла — прижимаем к стене
  let i = 0;
  while (i < row.length) {
    let j = i; while (j + 1 < row.length && Math.abs(row[j + 1].u - row[j].u - row[j].raw) < 2) j++;
    const g = row.slice(i, j + 1), a = g[0].u, b = g[g.length - 1].u + g[g.length - 1].raw; let W = g.reduce((s, x) => s + x.w, 0);
    if (W > L && W - L < 150) { const x = g.filter((v) => !v.fix).sort((p, q) => q.w - p.w)[0] || g[0]; x.w = Math.floor((x.w - (W - L)) / 5) * 5; W = g.reduce((s, v) => s + v.w, 0); } // ряд чуть длиннее стены — уступает самый широкий
    let u = a < 120 ? 0 : b > L - 120 ? L - W : R5((a + b) / 2 - W / 2);
    u = mid(u, 0, Math.max(0, L - W)); for (const x of g) { x.u = u; u += x.w; } i = j + 1;
  }
  return row;
}
// Ряды фасада снизу вверх → отсеки одной секции
export function rowsToSection(rows, H, W) {
  const rs = rows.filter((r) => r && r.h > 0), S = rs.reduce((s, r) => s + r.h, 0) || 1, comps = [];
  let leaves = 1;
  for (const r of rs) {
    const h = Math.max(80, (H * r.h) / S), last = comps[comps.length - 1];
    if (r.kind === 'drawer') { if (last?.fill === 'drawers') { last.dh = [...(last.dh || []), Math.round(h)]; last.h += h; last.drawers++; } else comps.push(compartment(h, 'drawers', false, { front: 'drawer', drawers: 1, dh: [Math.round(h)] })); }
    else if (r.kind === 'open') comps.push(compartment(h, 'none', false, { front: 'open' }));
    else { comps.push(compartment(h, 'none', false, { front: 'door', ...(last?.front === 'door' ? { split: true } : {}), ...(h > 700 ? { adj: Math.min(5, Math.round(h / 400)) } : {}) })); leaves = Math.max(leaves, mid(r.n | 0, 1, 3)); }
  }
  for (const c of comps) { c.h = Math.round(c.h); if (c.dh) c.dh = c.dh.length > 1 && Math.max(...c.dh) - Math.min(...c.dh) > 25 ? c.dh.map((v, i, a) => (i === a.length - 1 ? 0 : v)) : undefined; if (!c.dh) delete c.dh; }
  if (comps.some((c) => c.front === 'door')) leaves = Math.min(3, Math.max(leaves, Math.ceil(W / 640))); // створка шире 640 мм провиснет
  return comps.length ? section(Math.max(100, W - 36), comps, leaves) : null;
}

/* data: { roomType, lines, openings: [{kind, wall, q}], items: [{ref, name, wall, q, rows, color?}] }; sol — solveRoom(); opt: { D, H } в мм */
export function photoToRoom(data, sol, { D, name, colors, map = [] } = {}) {
  const type = ROOM_TYPES[data.roomType] ? data.roomType : 'kitchen', T = ROOM_TYPES[type], cam = sol.cam, skipped = [], placed = [];
  const W = R10(mid(sol.W, 800, 12000)), H = R10(mid(sol.H, 1800, 6000)), D0 = R10(D > 0 ? D : Math.max(minDepth(cam, data.lines || [])));
  const R0 = newRoom(type, { W, D: D0, H });
  R0.name = name || `${T.name} по фото`; R0.items = []; R0.openings = [];
  const loc = (it, c, dd) => placeOnPhoto(cam, dd != null ? { ...it, d: dd } : it, D0, c);
  for (const [oi, o] of (data.openings || []).entries()) {
    if (!OPENINGS[o.kind] || !['b', 'l', 'r'].includes(o.wall)) continue;
    const p = onWall(cam, o.wall, quadOf(o.q), 0, D0), L = wallLen(R0, o.wall); if (!p || !(p.w > 100)) { skipped.push(OPENINGS[o.kind]); continue; }
    // проём обрезан краем снимка — виден не весь: берём обычную ширину, видимый край остаётся на месте
    const xs = [o.q[0], o.q[2], o.q[4], o.q[6]], e = cam.w * 0.012, cutL = Math.min(...xs) < e, cutR = Math.max(...xs) > cam.w - e, std = o.kind === 'window' ? 1200 : 800;
    if ((cutL || cutR) && p.w < std) { if (cutL) p.u -= std - p.w; p.w = std; }
    const u0 = mid(p.u, 0, L - 200), w = R10(Math.min(p.w + Math.min(0, p.u), L - u0)), y = o.kind === 'window' ? R10(mid(p.y, 0, H - 300)) : 0;
    R0.openings.push({ id: `o${R0.openings.length + 1}`, kind: o.kind, wall: o.wall, u: R10(u0), w, y, h: R10(mid(p.y + p.h - y, 300, H - y)), src: oi });
  }
  // техника стандартной ширины; обрезанное краем снимка — не уже обычного
  const stdW = (q) => { const w0 = q.c.a ? APPLIANCES[q.c.a].W : 0, X = [0, 2, 4, 6].map((i) => q.x.q[i]), cut = Math.min(...X) < cam.w * 0.01 || Math.max(...X) > cam.w * 0.99; return w0 && (Math.abs(q.p.w - w0) < 80 || (cut && q.p.w < w0)) ? w0 : cut && !q.c.a && q.p.w < (PRODUCTS[q.c.k]?.lim?.W?.[0] || 0) ? PRODUCTS[q.c.k].lim.W[0] : 0; };
  const list = [];
  for (const [i, x] of (data.items || []).slice(0, 60).entries()) {
    const c = rowFor(type, x.ref, 600); if (!c || !x.q || x.q.length !== 8) { skipped.push(x.name || x.ref); continue; }
    const it = { ...x, wall: isFreeRow(c) || !['b', 'l', 'r', 'free'].includes(x.wall) ? 'free' : x.wall }, p = loc(it, c);
    if (!p || !(p.w > 60) || !Number.isFinite(p.w)) { skipped.push(x.name || x.ref); continue; }
    list.push({ x: it, c: rowFor(type, x.ref, p.w), p, i });
  }
  const isCab = (q) => q.c.k && PRODUCTS[q.c.k].type === 'cabinet';
  // высота рабочей поверхности: общая для всех нижних
  const under = (q) => q.x.wall !== 'free' && q.c.k && PRODUCTS[q.c.k].rules?.top === 'countertop' && !isUp(q.c);
  const tops = list.filter(under).map((q) => q.p.y + q.p.h).filter((v) => v > 600 && v < 1200).sort((a, b) => a - b);
  if (tops.length && type === 'kitchen') { const h = R10(tops[tops.length >> 1]) + R0.worktop.T; R0.sets = { kitchen: { baseH: mid(Math.abs(h - 850) < 50 ? 850 : h, 700, 1000) } }; }
  for (const w of ['b', 'l', 'r']) for (const lv of [0, 1]) {
    const row = list.filter((q) => q.x.wall === w && +!!isUp(q.c) === lv).map((q) => { const y1 = q.p.y + q.p.h; return Object.assign(q, { u: q.p.u, w: q.p.w, fix: stdW(q), y1 }); });
    if (lv === 1) { // навесные друг над другом (антресоли) — разные ряды
      const rows = []; for (const q of row.sort((a, b) => a.p.y - b.p.y)) { const g = rows.find((g) => Math.abs(g[0].p.y - q.p.y) < 220); if (g) g.push(q); else rows.push([q]); } rows.forEach((g) => { const y = g.reduce((s, q) => s + q.p.y, 0) / g.length, y1 = g.reduce((s, q) => s + q.y1, 0) / g.length; g.forEach((q) => { q.p.y = y; q.y1 = y1; }); tidyRow(g, w === 'b' && !sol.okW ? 1e6 : wallLen(R0, w)); });
    } else tidyRow(row, w === 'b' && !sol.okW ? 1e6 : wallLen(R0, w));
    placed.push(...row);
  }
  if (!sol.okW) R0.room.W = Math.max(R0.room.W, ...placed.filter((q) => q.x.wall === 'b').map((q) => R10(q.u + q.w)));
  for (const q of placed) {
    const { x, c, p } = q, up = isUp(c), row = { ...c, name: x.name || c.name };
    if (c.k && PRODUCTS[c.k].type !== 'corner') row.W = q.w;
    const it = itemFrom(R0, row); it.wall = x.wall; it.u = Math.round(q.u);
    if (it.m) {
      const tall = !up && !under(q);
      if (up || tall) { const top = q.y1 > H - 60 ? H - 5 : R10(q.y1), y = up ? R10(p.y) : 0; it.m.H = Math.max(200, R10(top - y - 4)); if (up) it.y = y; }
      if (isCab(q) && x.rows?.length && !it.oven && !it.m.island) { const hIn = it.m.H - 36 - (up || it.m.rules.base === 'none' ? 0 : it.m.rules.base === 'legs' ? it.m.rules.legH : it.m.rules.plinth || 0), s = rowsToSection(x.rows, hIn, it.m.W); if (s) { it.m.sections = [s]; it.m.doorCfg = {}; } if (x.rows.some((r) => r.kind === 'glass')) it.m.style = { ...it.m.style, front: 'glass' }; }
    } else { it.W = q.w; if (up || APPLIANCES[c.a]?.H > 900) { it.H = R10(p.h); } if (up) it.y = R10(p.y); }
    R0.items.push(it); q.it = it; map[q.i] = it;
  }
  for (const q of list.filter((v) => v.x.wall === 'free')) {
    const { x, c, p } = q, it = itemFrom(R0, { ...c, name: x.name || c.name }); it.wall = 'free';
    const d0 = dimsOf(it), k = p.w / (d0.W || p.w), lim = (it.m && PRODUCTS[it.m.kind]?.lim) || {}, w = R10(k > 0.4 && k < 2.2 ? p.w : d0.W), d = R10(mid(p.d, lim.D?.[0] || 200, lim.D?.[1] || 2500)), h = it.m?.rules.top !== 'countertop' && p.h > 200 && Math.abs(p.h / d0.H - 1) < 0.45 ? R10(p.h) : d0.H;
    if (it.m) { it.m.W = w; it.m.H = h; if (it.m.type === 'table') it.m.D = d; } else Object.assign(it, { W: w, D: d, H: h });
    const e = dimsOf(it), a = p.rot % 180 ? e.D : e.W, b = p.rot % 180 ? e.W : e.D;
    it.rot = p.rot; it.cx = Math.round(mid(p.cx, a / 2, Math.max(a / 2, W - a / 2))); it.cz = Math.round(mid(p.cz, b / 2, Math.max(b / 2, D0 - b / 2)));
    if (colors && it.m && x.color && it.m.type !== 'table' && !p.low) it.m.decor.front = x.color;
    R0.items.push(it); q.it = it; map[q.i] = it;
  }
  // цвета с фото: один и тот же фасад в тени и на свету выглядит по-разному — близкие оттенки собираем в один
  if (colors) {
    const cab = placed.filter((q) => q.it?.m && q.x.color && !/oven|dish/i.test(q.x.ref) && !(q.x.rows || []).some((r) => r.kind === 'glass')), G = groupColors(cab.map((q) => q.x.color));
    if (G.main) { R0.decor.front = G.main; for (const q of placed) if (q.it?.m) q.it.m.decor.front = G.main; cab.forEach((q, i) => { q.it.m.decor.front = G.of[i]; }); }
  }
  R0.cur = null;
  R0.aiNote = { seen: String(data.seen || ''), notes: String(data.notes || ''), skipped };
  // камера снимка: «Как на фото» ставит 3D-вид в ту же точку
  R0.photo = { eye: cam.C.map((v) => Math.round(v * 1000)), dir: cam.F.map((v) => +v.toFixed(5)), up: cam.Y.map((v) => +(-v).toFixed(5)), fov: +((2 * Math.atan(cam.h / 2 / cam.f) * 180) / Math.PI).toFixed(2), ar: +(cam.w / cam.h).toFixed(4), scaled: !!sol.scaled };
  return R0;
}

// Вещи обычных размеров как линейка, пока настоящего размера нет: духовка и посудомойка 600, столешница 850–900, дверь 2050
export function softMeasures(data) {
  const out = [], q = (x) => quadOf(x.q), ok = (x) => x.q?.length === 8;
  for (const x of (data.items || []).filter(ok)) {
    const c = rowFor(data.roomType, x.ref, 600); if (!c || !['b', 'l', 'r'].includes(x.wall)) continue;
    const Q = q(x), d = (x.d || depthOf(c)) / 1000;
    if (/oven|a:(hob|oven|dish|washer)/.test(x.ref)) out.push({ t: 'seg', v: 0.6, wall: x.wall, d, a: mix(Q[0], Q[3]), b: mix(Q[1], Q[2]), soft: true });
    if (c.k && PRODUCTS[c.k].rules?.top === 'countertop') out.push({ t: 'top', v: 0.88, wall: x.wall, d, a: mix(Q[0], Q[1]), soft: true });
  }
  for (const o of (data.openings || []).filter(ok)) if (o.kind === 'door' && ['b', 'l', 'r'].includes(o.wall)) { const Q = q(o); out.push({ t: 'top', v: 2.05, wall: o.wall, d: 0, a: mix(Q[0], Q[1]), soft: true }); }
  return out;
}
const mix = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Оттенки → группы: одинаковая цветность при разной яркости — один материал (цвет группы — светлая её часть)
export function groupColors(list) {
  const C = list.map(rgb), G = [];
  const near = (a, b) => { const sa = a[0] + a[1] + a[2] + 1, sb = b[0] + b[1] + b[2] + 1, d = Math.max(...a.map((v, i) => Math.abs(v / sa - b[i] / sb))), k = sa / sb; return d < 0.028 && k > 0.55 && k < 1.8; };
  C.forEach((c, i) => { const g = G.find((x) => x.some((j) => near(C[j], c))); if (g) g.push(i); else G.push([i]); });
  const hex = G.map((g) => { const o = g.slice().sort((a, b) => C[a].reduce((s, v) => s + v, 0) - C[b].reduce((s, v) => s + v, 0)); return '#' + C[o[Math.floor((o.length - 1) * 0.7)]].map((v) => v.toString(16).padStart(2, '0')).join(''); }), of = []; G.forEach((g, i) => g.forEach((j) => { of[j] = hex[i]; }));
  const m = G.length ? G.map((g, i) => [g.length, i]).sort((a, b) => b[0] - a[0])[0][1] : -1;
  return { of, main: hex[m] || null };
}
