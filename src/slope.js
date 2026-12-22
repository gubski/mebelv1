// Шкаф под скатом потолка: m.slope = { side: 'l' | 'r' — низкая сторона, h — высота корпуса с этой стороны }.
// Высокая сторона — высота изделия m.H. Обычный шкаф уже построен; здесь крыша становится наклонной,
// боковины и перегородки спиливаются под неё, полки укорачиваются, стенка и двери режутся по скату.
import { thickAx } from './joints.js';
import { setBox } from './edits.js';

const R1 = (v) => Math.round(v * 10) / 10;
export const SLOPE_HW = 'Уголок мебельный 30×30';
export const slopeOn = (m) => !!(m.slope?.h > 0 && m.type === 'cabinet' && !m.island && m.slope.h < m.H - 1);
// Почему скат сейчас нельзя построить (null — можно)
export function slopeWhy(m) {
  if (m.type !== 'cabinet' || m.island) return 'Скат делается только у прямых шкафов.';
  if (m.rules.top === 'countertop') return 'Со столешницей сверху ската не бывает — поставьте крышу «вровень с корпусом».';
  if (['cornice', 'fascia'].includes(m.rules.top)) return 'С карнизом сверху ската не бывает — выберите верх «Крыша ЛДСП».';
  if (m.sections.some((s) => s.stepF > 0)) return 'Скат делается, когда все секции одной глубины спереди.';
  if (m.rules.doors === 'slide') return 'Двери-купе под скат не встают: нужны распашные.';
  return null;
}
// Линия верха: Y(x) — наружная, under(x) — низ наклонной крыши
export function slopeLine(m, t = m.rules.t) {
  const h = Math.max(100, Math.min(+m.slope.h, m.H - 1)), low = m.slope.side === 'l' ? 'l' : 'r', a = Math.atan2(m.H - h, m.W), k = Math.tan(a), v = t / Math.cos(a);
  const Y = (x) => (low === 'r' ? m.H - k * x : h + k * x);
  // где линия опускается до высоты y
  const X = (y) => (low === 'r' ? (m.H - y) / k : (y - h) / k);
  return { low, h, a, deg: (a * 180) / Math.PI, len: Math.hypot(m.W, m.H - h), k, v, Y, X, under: (x) => Y(x) - v };
}
// Прямоугольник w × h, срезанный сверху прямой f(x): точки по кругу от (0,0)
export function clipTop(w, h, f) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]], out = [], d = ([x, y]) => f(x) - y;
  src.forEach((p, i) => {
    const q = src[(i + 1) % 4], a = d(p), b = d(q);
    if (a >= -1e-6) out.push(p);
    if ((a > 1e-6 && b < -1e-6) || (a < -1e-6 && b > 1e-6)) { const s = a / (a - b); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]); }
  });
  return out;
}
const areaOf = (P) => Math.abs(P.reduce((s, [x, y], i) => { const q = P[(i + 1) % P.length]; return s + x * q[1] - q[0] * y; }, 0)) / 2;

// c — сборщик rules.js; hinges(p, h) — сколько петель на высоту, at(p, h, n) — где они
export function applySlope(m, c, { hinges, hingeAt }) {
  if (!slopeOn(m)) return;
  const why = slopeWhy(m);
  if (why) { c.warnings.push(`Скат потолка не построен. ${why}`); return; }
  const top = c.parts.find((p) => p.key === 'top'); if (!top) return;
  const r = m.rules, t = top.T, S = slopeLine(m, t), D = top.box[5], z0 = top.box[2], sg = S.low === 'r' ? -1 : 1, bev = S.deg * sg;
  const drop = (p) => { c.parts.splice(c.parts.indexOf(p), 1); for (const [n, q] of c.owned.get(p.key) || []) { c.hardware[n] -= q; if (!(c.hardware[n] > 0)) delete c.hardware[n]; } c.owned.delete(p.key); };
  // крыша: лежит на боковинах, торцы запилены вертикально; заготовка длиннее ската на t·tg
  const L = S.len + t * S.k, cy = (m.H + S.h) / 2 - S.v / 2;
  setBox(top, [m.W / 2 - L / 2, cy - t / 2, z0, L, t, D]);
  Object.assign(top, { L: R1(L), tilt: { ax: 'z', deg: sg * S.deg }, form: { bev: { h0: -bev, h1: bev } }, slope: { deg: S.deg, len: S.len }, auto: undefined, wbox: [0, S.h - S.v, z0, m.W, m.H - S.h + S.v, D], wpoly: [[0, S.Y(0)], [m.W, S.Y(m.W)], [m.W, S.under(m.W)], [0, S.under(0)]], ties: [],
    note: `крыша по скату: наклон ${String(R1(S.deg)).replace('.', ',')}°, по скату ${Math.round(S.len)} мм, торцы запилить вертикально` });
  const short = [], gone = [], hung = [];
  for (const p of c.parts.slice()) {
    if (p === top) continue;
    const b = p.box, ax = thickAx(p), y1 = b[1] + b[4], xl = b[0], xr = b[0] + b[3], hi = Math.max(S.under(xl), S.under(xr)), lo = Math.min(S.under(xl), S.under(xr));
    if (p.group === 'Фасады' || p.mat === 'back') {
      // двери и стенка режутся по линии: дверь закрывает торец крыши, стенка в пазу заходит в крышу
      const co = Math.cos(S.a), door = p.mat !== 'back', f = door ? (r.fronts === 'inset' ? S.under : S.Y) : r.backMode === 'nail' || !r.backMode ? S.Y : S.under;
      const off = door ? -(r.gap / 2) / co : f === S.Y ? 0 : (r.backMode === 'rebate' ? 9 : 8) / co, g = (x) => f(b[0] + x) + off - b[1];
      if (Math.min(g(0), g(b[3])) >= b[4] - 0.05) continue;
      if (/ящик/.test(p.name)) continue; // ящик под скат не режут — о нём ниже
      const P = clipTop(b[3], b[4], g), hh = Math.max(0, ...P.map((q) => q[1]));
      if (P.length < 3 || hh < 60) { gone.push(p.name); drop(p); continue; }
      p.under = true;
      const full = b[3] * b[4], hs = Math.min(b[4], Math.max(0, g(p.hinge === 'r' ? b[3] : 0)));
      setBox(p, [b[0], b[1], b[2], b[3], hh, b[5]]);
      p.form = { p: P.map(([x, y]) => ({ x: R1(x), y: R1(y) })) };
      p.note = [p.note, 'верх срезан по скату потолка'].filter(Boolean).join('; ');
      if (door && p.kg) p.kg = R1((p.kg * areaOf(P)) / full);
      if (door && p.hinges && p.fold !== 2 && (p.mech === 'hinge' || p.mech === 'fold')) {
        const cfg = m.doorCfg?.[p.key] || {}, n = p.hy ? p.hy.filter((v) => v <= hs - 30).length : hs < 170 ? 1 : cfg.hn > 0 ? p.hinges : hinges(p, hs), own = c.owned.get(p.key) || [], rec = own.find(([k]) => /^Петля/.test(k));
        if (rec && n !== rec[1]) { c.hardware[rec[0]] += n - rec[1]; rec[1] = n; }
        const x = p.hinge === 'r' ? xr : xl, mate = !p.hy && hung.find((q) => Math.abs(q.x - x) < 40 && Math.abs(q.y - b[1]) < 1 && q.n === n && Math.abs(q.hs - hs) < 12);
        if (p.need) { p.need = hinges(p, hs); p.byH = Math.min(p.byH || p.need, hinges({ ...p, kg: 0 }, hs)); }
        p.hinges = n; p.hs = hs; p.hyAuto = !p.hy; p.hy = p.hy ? p.hy.filter((v) => v <= hs - 30) : mate ? mate.hy : hingeAt({}, hs, n); // у двух дверей на одной перегородке петли на одной высоте
        hung.push({ x, y: b[1], n, hs, hy: p.hy });
        if (hs < 0.5 * hh || hs < 170) c.warnings.push(`«${p.name}» под скатом висит на короткой стороне (${Math.round(hs)} мм) — перевесьте петли на высокую.`);
      } else if (door && p.mech === 'lift') c.warnings.push(`«${p.name}» под скатом не может открываться вверх — выберите распашную.`);
      continue;
    }
    if (y1 <= lo + 0.05) continue;
    if (p.group === 'Ящики' || /ящик/i.test(p.name)) { c.warnings.push(`«${p.name}» не помещается под скатом: сделайте ящики ниже или уже секцию.`); continue; }
    if (ax === 0) {
      const h = hi - b[1];
      if (h < 60) { gone.push(p.name); drop(p); continue; }
      setBox(p, [b[0], b[1], b[2], b[3], h, b[5]]);
      p.edges = [p.edges[0], p.edges[1], p.edges[2], 0];
      p.form = { ...(p.form || {}), bev: { v1: bev } }; p.under = true;
      const zz = [b[2] + 60, b[2] + b[5] - 60 - 30], n = zz.length, s = p.key === 'side-r' ? -1 : 1;
      for (const z of zz) top.ties.push({ x: s > 0 ? b[0] + b[3] : b[0], s, z, where: p.name });
      c.hw(SLOPE_HW, n, p.key); c.hw('Саморез 3,5×16', 4 * n, p.key);
    } else if (ax === 1) {
      const x = S.X(y1 + S.v), n0 = S.low === 'r' ? xl : Math.max(xl, x), n1 = S.low === 'r' ? Math.min(xr, x) : xr;
      if (n1 - n0 < 120 || p.adjustable) { gone.push(p.name); drop(p); continue; }
      setBox(p, [n0, b[1], b[2], n1 - n0, b[4], b[5]]); short.push(p.name);
      p.note = [p.note, 'укорочена по скату, свободный конец — на уголках к крыше'].filter(Boolean).join('; ');
      c.hw(SLOPE_HW, 2, p.key); c.hw('Саморез 3,5×16', 8, p.key);
      for (const z of [b[2] + 60, b[2] + b[5] - 90]) top.ties.push({ x: S.low === 'r' ? n1 : n0, s: S.low === 'r' ? -1 : 1, z, y: b[1] + b[4], where: p.name });
    } else { c.warnings.push(`«${p.name}» выше ската — уменьшите её высоту.`); }
  }
  // штанга и подсветка опускаются под скат, остальное наполнение — предупреждение
  for (const e of c.extras.slice()) {
    if (e.x0 != null) { const y = Math.min(S.under(e.x0), S.under(e.x1)) - 60; if (e.y > y) { if (y < 900 && e.type === 'rail') c.warnings.push('Штанга под скатом ниже 900 мм — одежда ляжет на дно.'); e.y = Math.max(120, y); } } else if (e.box && e.box[1] + e.box[4] > Math.min(S.under(e.box[0]), S.under(e.box[0] + e.box[3]))) c.warnings.push('Наполнение под скатом не помещается — переставьте его ниже.');
  }
  if (gone.length) c.warnings.push(`Выше ската не поместились и убраны: ${[...new Set(gone)].map((n) => `«${n}»`).join(', ')} — ${gone.length} шт.`);
  if (short.length) c.warnings.push(`Под скатом укорочены полки: ${short.length} шт. Их конец держится на уголках — надёжнее поставить там перегородку.`);
}
