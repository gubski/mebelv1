// Чертежи с разрезами и сборочный лист А3: виды, разрезы А–А и Б–Б, номера деталей по раскрою, размеры, спецификация.
import { solidsOf, ringAt, sectionOf, gapsAt, reach, OTHER } from './solid.js';
import { cutList } from './rules.js';
import { matName } from './export.js';

const R = Math.round, r1 = (v) => R(v * 10) / 10, esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const real = (parts) => parts.filter((p) => !p.fake);
export const extent = (parts, axis) => real(parts).reduce(([a, b], p) => { const r = reach(p, axis); return [Math.min(a, r[0]), Math.max(b, r[1])]; }, [Infinity, -Infinity]);
const hull = (P) => {
  const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-6) h.pop(); h.push(q); } h.pop(); return h; };
  return s.length < 3 ? s : [...half(s), ...half(s.reverse())];
};
// Где резать, если место не выбрано: 0 — посередине самой широкой секции (не по перегородке), 1 — там, где больше просветов
export function autoCut(m, built, axis) {
  const [a, b] = extent(built.parts, axis), parts = real(built.parts); let best = (a + b) / 2, score = -1;
  for (let i = 1; i < 24; i++) {
    const at = a + ((b - a) * i) / 24, { cut } = sectionOf(parts, axis, at);
    if (cut.some(({ p }) => p.box && p.box[3 + axis] < 40)) continue; // не вдоль доски
    // сбоку — больше рассечённых полок и ящиков, сверху — больше стоек; при равенстве ближе к середине
    const n = cut.length - Math.abs(i - 12) / 100; if (n > score) { score = n; best = at; }
  }
  return R(best);
}
// в размерных цепочках ящики не участвуют: просвет считается по корпусу и полкам
const noDrw = (cut) => cut.filter(({ p }) => p.mat !== 'box' && !/-[di]\d+-/.test(p.key));
// Линия, на которой больше всего просветов: по ней идёт размерная цепочка
function bestLine(cut, k, lo, hi) {
  let best = (lo + hi) / 2, g = []; for (let i = 1; i < 20; i++) { const at = lo + ((hi - lo) * i) / 20, x = gapsAt(cut, k, at); if (x.length > g.length) { g = x; best = at; } } return { at: best, gaps: g };
}
// Точка детали, которую не закрывают детали поверх неё; доля видимых точек
function anchor(item, over) {
  const b = item.b, pts = [], In = (q, x, y) => x >= q.b[0] && x <= q.b[2] && y >= q.b[1] && y <= q.b[3];
  for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = b[0] + ((b[2] - b[0]) * i) / 8, y = b[1] + ((b[3] - b[1]) * j) / 8; if (!over.some((q) => In(q, x, y))) pts.push([x, y, Math.abs(i - 4) + Math.abs(j - 4)]); }
  if (!pts.length) return null;
  pts.sort((p, q) => p[2] - q[2]); return { x: pts[0][0], y: pts[0][1], see: (pts.length / 49) * (b[2] - b[0]) * (b[3] - b[1]) };
}
// Покупные опоры (металлические ножки, подстолья) — не детали, но на чертеже они нужны: коробки [x, y, z, w, h, d]
const standsOf = (built) => (built.extras || []).flatMap((e) => (e.type === 'leg' ? [[e.x - (e.r || 20), 0, e.z - (e.r || 20), 2 * (e.r || 20), e.h, 2 * (e.r || 20)]] : e.type === 'pole' ? [[e.x - 38, 12, e.z - 38, 76, e.h - 12, 76], [e.x - e.base, 0, e.z - e.base, 2 * e.base, 12, 2 * e.base]] : []));
// Один вид: axis 2 — спереди, 0 — слева, 1 — сверху; at — где режем (null — без разреза, просто вид).
// Возвращает фигуры в координатах чертежа (y вниз): { shapes, dims, box, items }
export function viewOf(m, built, { axis, at = null, fronts = true, u }) {
  const parts = real(built.parts).filter((p) => fronts || p.mat !== 'front'), up = axis !== 1;
  const [i, j] = axis === 0 ? [2, 1] : OTHER[axis], to = (w) => [w[i], up ? -w[j] : w[j]], sw = axis === 0;
  const { cut, behind } = at == null ? { cut: [], behind: parts } : sectionOf(parts, axis, at);
  const near = (p) => { const r = reach(p, axis); return axis === 0 ? -r[0] : r[1]; };
  const flat = (q) => { const [a, b] = sw ? [q[1], q[0]] : q; return [a, up ? -b : b]; };
  const d = (rings) => rings.map((l) => `M${l.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`).join('');
  const bb = (rings) => { const x = rings.flat().map((q) => q[0]), y = rings.flat().map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const items = [];
  for (const q of standsOf(built)) {
    if (at != null && (axis === 0 ? q[0] + q[3] <= at : q[1] >= at)) continue; // за плоскостью разреза
    const a = to([q[0], q[1], q[2]]), b = to([q[0] + q[3], q[1] + q[4], q[2] + q[5]]), box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    items.push({ p: { key: '' }, b: box, svg: `<rect x="${r1(box[0])}" y="${r1(box[1])}" width="${r1(box[2] - box[0])}" height="${r1(box[3] - box[1])}"${axis === 1 ? ` rx="${r1((box[2] - box[0]) / 2)}"` : ''} class="dp dp-box"/>` });
  }
  for (const p of [...behind].sort((a, b) => near(a) - near(b))) {
    const S = solidsOf(p), s0 = S[0], plain = !s0.rot && s0.ax === axis;
    const rings = plain ? S.flatMap((s) => [s.pts, ...s.holes].map((l) => ringAt(s, l, s.n0).map(to))) : [hull(S.flatMap((s) => [...ringAt(s, s.pts, s.n0), ...ringAt(s, s.pts, s.n1)].map(to)))];
    items.push({ p, b: bb(rings), svg: `<path d="${d(plain && p.face?.layers?.length ? [hull(rings.flat())] : rings)}" fill-rule="evenodd" class="dp dp-${p.mat}"/>` });
  }
  for (const { p, polys } of cut) {
    const rings = polys.flatMap((q) => [q.pts, ...q.holes].map((l) => l.map(flat))), t = Math.min(...p.box.slice(3)), k = p.box[3 + i] < p.box[3 + j] ? 1 : 0;
    items.push({ p, cut: true, b: bb(rings), svg: `<path d="${d(rings)}" fill-rule="evenodd" class="dc${t < 6 ? ' thin' : ''}"${t < 6 ? '' : ` fill="url(#hs${k})"`}/>` });
  }
  const all = bb([items.flatMap(({ b }) => [[b[0], b[1]], [b[2], b[3]]])]), [x0, y0, x1, yb] = all, legs = up && yb < -5 && yb > -400, y1 = legs ? 0 : yb, dims = []; // на ножках — высота от пола
  if (legs) all[3] = 0;
  const g = (x) => String(R(x)), W = 'marker-start="url(#as)" marker-end="url(#as)"';
  const H = (a, b, y, lvl, base) => { if (b - a < 1) return; const yy = y + lvl * u * 2.4; dims.push(`<g class="dim">${base == null ? '' : `<line x1="${a}" y1="${base}" x2="${a}" y2="${yy + Math.sign(lvl) * u * 0.4}"/><line x1="${b}" y1="${base}" x2="${b}" y2="${yy + Math.sign(lvl) * u * 0.4}"/>`}<line x1="${a}" y1="${yy}" x2="${b}" y2="${yy}" ${W}/><text x="${(a + b) / 2}" y="${yy - u * 0.35}" font-size="${u}" text-anchor="middle">${g(b - a)}</text></g>`); };
  const V = (a, b, x, lvl, base) => { if (Math.abs(b - a) < 1) return; const xx = x + lvl * u * 2.4; dims.push(`<g class="dim">${base == null ? '' : `<line x1="${base}" y1="${a}" x2="${xx + Math.sign(lvl) * u * 0.4}" y2="${a}"/><line x1="${base}" y1="${b}" x2="${xx + Math.sign(lvl) * u * 0.4}" y2="${b}"/>`}<line x1="${xx}" y1="${a}" x2="${xx}" y2="${b}" ${W}/><text transform="translate(${xx - u * 0.35} ${(a + b) / 2}) rotate(-90)" font-size="${u}" text-anchor="middle">${g(Math.abs(b - a))}</text></g>`); };
  H(x0, x1, y1, axis === 2 ? 2 : 1.2, y1); V(y0, y1, x0, axis === 0 ? -2.4 : -1.2, x0); if (legs) V(yb, y1, x0, axis === 0 ? -1.2 : -0.1);
  if (axis === 1 && at != null) { // просветы по ширине — над видом
    const { gaps } = bestLine(noDrw(cut), 0, ...extent(parts, 2)); if (gaps.length) gaps.forEach(([a, b]) => H(a, b, y0, -1, y0));
  } else if (axis === 0 && at != null) { // просветы по высоте — слева, глубина полок — сверху
    const g0 = bestLine(noDrw(cut), 0, ...extent(parts, 2)); g0.gaps.filter(([a, b]) => b - a > u * 1.6).forEach(([a, b]) => V(-b, -a, x0, -1.2, x0));
  } else if (axis === 2 && !fronts) { // без фасадов: ширины секций сверху и высоты отсеков внутри каждой
    const [za, zb] = extent(parts, 2), sec = noDrw(sectionOf(parts, 2, za + (zb - za) * 0.6).cut), top = bestLine(sec, 0, ...extent(parts, 1)).gaps;
    top.forEach(([a, b]) => { H(a, b, y0, -1, y0); if (b - a > u * 4) gapsAt(sec, 1, (a + b) / 2, u * 2.2).forEach(([c, e]) => V(-e, -c, a + Math.min((b - a) * 0.16, u * 3), 0.6)); });
  }
  const seen = items.map((it, n) => ({ ...it, an: anchor(it, items.slice(n + 1)) }));
  return { axis, at, shapes: items.map((q) => q.svg).join(''), dims: (legs ? `<g class="dim"><line x1="${x0}" y1="0" x2="${x1}" y2="0"/></g>` : '') + dims.join(''), box: all, items: seen, u };
}
// стили внутри файла: скачанный SVG и картинка выглядят так же, как на экране
const CSS = `<style>.dws text{fill:#1b1f24;font-family:Inter,system-ui,sans-serif}.dws text.sz{fill:#5f6670}.dws .dp{fill:#fff;stroke:#7b8087;stroke-width:1;vector-effect:non-scaling-stroke}.dws .dp-back{fill:#f3eee5}.dws .dp-box{fill:#fbfbf9}.dws .dp-top{fill:#eef0ee}.dws .dp-front{fill:#f7f9fc}.dws .dc{stroke:#1b1f24;stroke-width:1.8;vector-effect:non-scaling-stroke}.dws .dc.thin{fill:#1b1f24}.dws .hbg{fill:#fff}.dws .hln{stroke:#6f757d}.dws .dim line{stroke:#3f6b57;stroke-width:1;vector-effect:non-scaling-stroke}.dws .dim text{fill:#2f5243}.dws .arr{fill:#3f6b57}.dws .bub line{stroke:#1b1f24;stroke-width:.8;vector-effect:non-scaling-stroke}.dws .bub circle{fill:#fff;stroke:#1b1f24;stroke-width:1;vector-effect:non-scaling-stroke}.dws .bub .pt{fill:#1b1f24}.dws .bub text{font-weight:600}.dws .secm path{stroke:#1b1f24;fill:none}.dws .secm text{font-weight:600}.dws .fr{fill:none;stroke:#1b1f24;stroke-width:.35}.dws .spec line{stroke:#b9bdc2;stroke-width:.2}.dws .vt{font-weight:600}</style>`;
const defs = (u) => `<defs><marker id="as" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="${u * 0.85}" markerHeight="${u * 0.85}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 2.6 L10 5 L0 7.4 z" class="arr"/></marker>
  ${[45, -45].map((a, k) => `<pattern id="hs${k}" width="${u * 0.36}" height="${u * 0.36}" patternUnits="userSpaceOnUse" patternTransform="rotate(${a})"><rect width="${u}" height="${u}" class="hbg"/><line x1="0" y1="0" x2="0" y2="${u}" class="hln" stroke-width="${u * 0.06}"/></pattern>`).join('')}</defs>`;

// Номера деталей: какая позиция раскроя у ключа
const posOf = (rows) => { const o = new Map(); rows.forEach((r, i) => r.keys.forEach((k) => o.set(k, i + 1))); return o; };
// Кружки с номерами у вида: справа столбиком (или снизу строкой), выноска к видимой точке детали
function bubbles(v, picks, side) {
  const u = v.u, rad = u * 1.05, [x0, y0, x1, y1] = v.box, L = picks.sort((a, b) => (side === 'r' ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y));
  const step = rad * 2.25, lo = side === 'r' ? y0 : x0, hi = side === 'r' ? y1 : x1, c = L.map((q) => (side === 'r' ? q.y : q.x));
  for (let i = 1; i < c.length; i++) c[i] = Math.max(c[i], c[i - 1] + step);
  if (c.length && c.at(-1) > hi) { c[c.length - 1] = Math.max(hi, lo + step * (c.length - 1)); for (let i = c.length - 2; i >= 0; i--) c[i] = Math.min(c[i], c[i + 1] - step); }
  const far = side === 'r' ? x1 + u * 3.4 : y1 + u * 5.6;
  return L.map((q, i) => { const [cx, cy] = side === 'r' ? [far, c[i]] : [c[i], far], k = Math.hypot(cx - q.x, cy - q.y) || 1; return `<g class="bub"><line x1="${r1(q.x)}" y1="${r1(q.y)}" x2="${r1(cx - ((cx - q.x) / k) * rad)}" y2="${r1(cy - ((cy - q.y) / k) * rad)}"/><circle cx="${r1(q.x)}" cy="${r1(q.y)}" r="${r1(u * 0.17)}" class="pt"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(rad)}"/><text x="${r1(cx)}" y="${r1(cy + u * 0.34)}" font-size="${r1(u * 0.95)}" text-anchor="middle">${q.n}</text></g>`; }).join('');
}
// Каждую позицию подписываем один раз — на том виде, где деталь лучше видно
export function numberViews(views, rows) {
  const pos = posOf(rows), best = new Map();
  views.forEach((v, vi) => v.items.forEach((it) => { const n = pos.get(it.p.key); if (!n || !it.an) return; const s = (it.an.see / v.u ** 2) * (it.cut ? 1.6 : 1); if (!best.has(n) || best.get(n).s < s) best.set(n, { n, s, vi, x: it.an.x, y: it.an.y }); }));
  return { picks: views.map((_, vi) => [...best.values()].filter((q) => q.vi === vi)), missing: rows.map((_, i) => i + 1).filter((n) => !best.has(n)) };
}

const unitOf = (m, built) => Math.max(...[0, 1, 2].map((a) => { const [x, y] = extent(built.parts, a); return y - x; })) / 62;
// Один разрез на весь экран
export function sectionSvg(m, built, { axis, at, nums = true }) {
  const u = unitOf(m, built), v = viewOf(m, built, { axis, at, u }), rows = cutList(built.parts), side = axis === 1 ? 'b' : 'r';
  const pk = nums ? numberViews([v], rows).picks[0] : [], [x0, y0, x1, y1] = v.box, L = u * 8, P = u * 7;
  return `<svg class="draw-svg sec-svg dws" xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - L} ${y0 - P} ${x1 - x0 + 2 * L} ${y1 - y0 + 2.2 * P}" role="img" aria-label="Разрез">${CSS}${defs(u)}${v.shapes}${v.dims}${bubbles(v, pk, side)}</svg>`;
}

const SCALES = [1, 2, 2.5, 4, 5, 10, 15, 20, 25, 40, 50, 75, 100];
// Сборочный лист А3 (420 × 297). Возвращает список листов: на втором и дальше — продолжение спецификации.
export function assemblySheets(m, built, { cutX = null, cutY = null, date = new Date(), firm = '' } = {}) {
  const rows = cutList(built.parts), ax = cutX ?? autoCut(m, built, 0), ay = cutY ?? autoCut(m, built, 1);
  const [W, H, D] = [0, 1, 2].map((a) => { const [p, q] = extent(built.parts, a); return a === 1 && p > 5 && (p < 400 || standsOf(built).length) ? q : q - p; });
  const sc = SCALES.find((k) => (W + D) / k + 84 <= 282 && (H + D) / k + 86 <= 290) || SCALES.at(-1), u = 3 * sc;
  const F = viewOf(m, built, { axis: 2, fronts: false, u }), A = viewOf(m, built, { axis: 0, at: ax, u }), B = viewOf(m, built, { axis: 1, at: ay, u });
  const { picks } = numberViews([F, A, B], rows), k = 1 / sc;
  const place = (v, x, y) => `translate(${r1(x - v.box[0] * k)} ${r1(y - v.box[1] * k)}) scale(${k})`;
  const fx = 28, fy = 24, sx = fx + W * k + 40, by = fy + H * k + 36, sm = 6 * sc;
  // линии разрезов на виде спереди
  const [x0, y0, x1, y1] = F.box, marks = `<g class="secm"><path d="M${ax} ${y0 - sm}V${y0 - sm * 0.2}M${ax} ${y1 + sm * 0.2}V${y1 + sm}M${x0 - sm} ${-ay}H${x0 - sm * 0.2}M${x1 + sm * 0.2} ${-ay}H${x1 + sm}" stroke-width="${u * 0.2}"/>${[[ax + u * 0.5, y0 - sm * 0.45, 'А'], [ax + u * 0.5, y1 + sm * 0.95, 'А'], [x0 - sm, -ay - u * 0.4, 'Б'], [x1 + sm * 0.35, -ay - u * 0.4, 'Б']].map(([x, y, t]) => `<text x="${x}" y="${y}" font-size="${u * 1.3}">${t}</text>`).join('')}</g>`;
  const ttl = (x, y, t) => `<text x="${r1(x)}" y="${r1(y)}" font-size="4" text-anchor="middle" class="vt">${t}</text>`;
  const frame = (n, all) => {
    const c = [[285, 262, 130, 12, 5, m.name, 'Изделие'], [285, 274, 52, 9, 3.4, `${R(m.W)} × ${R(m.H)} × ${R(m.D)}`, 'Габарит, мм'], [337, 274, 26, 9, 3.4, `1:${String(sc).replace('.', ',')}`, 'Масштаб'], [363, 274, 26, 9, 3.4, date.toLocaleDateString('ru-RU'), 'Дата'], [389, 274, 26, 9, 3.4, `${n} из ${all}`, 'Лист'], [285, 283, 130, 9, 3.4, firm || 'Сборочный чертёж', firm ? 'Мастерская' : 'Документ']];
    return `<rect x="5" y="5" width="410" height="287" class="fr"/>${c.map(([x, y, w, h, f, t, l]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="fr"/><text x="${x + 1.2}" y="${y + 2.6}" font-size="1.9" class="sz">${l}</text><text x="${x + 1.5}" y="${y + h - 1.8}" font-size="${Math.min(f, (w - 3) / (String(t).length * 0.56))}">${esc(t)}</text>`).join('')}`;
  };
  const cols = [[0, 'Поз.'], [9, 'Деталь'], [59, 'Размер, мм'], [90, 'Материал'], [123, 'Шт']], rh = 4.7, cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const table = (list, from, X, Y) => `<g class="spec"><line x1="${X}" x2="${X + 130}" y1="${Y + rh}" y2="${Y + rh}"/>${cols.map(([x, t]) => `<text x="${X + x + 1}" y="${Y + 3.3}" font-size="2.5" class="sz">${t}</text>`).join('')}${list.map((r, i) => { const y = Y + rh * (i + 1); return `<line x1="${X}" x2="${X + 130}" y1="${y + rh}" y2="${y + rh}"/>${[from + i + 1, cut(r.name, 28), `${r1(r.L)} × ${r1(r.Wd)} × ${r.T}`, cut(matName(r), 18), r.qty].map((t, q) => `<text x="${X + cols[q][0] + 1}" y="${y + 3.3}" font-size="2.7">${esc(t)}</text>`).join('')}`; }).join('')}</g>`;
  const first = 52, rest = 110, pages = [rows.slice(0, first)]; for (let i = first; i < rows.length; i += rest) pages.push(rows.slice(i, i + rest));
  const svg = (inner, n) => `<svg class="sheet-svg dws" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" role="img" aria-label="Сборочный чертёж">${CSS}${n ? '' : defs(u)}${frame(n + 1, pages.length)}${inner}</svg>`;
  return { scale: sc, cutX: ax, cutY: ay, sheets: pages.map((list, n) => {
    if (n) { const from = first + (n - 1) * rest; return svg(table(list.slice(0, 55), from, 10, 8) + (list.length > 55 ? table(list.slice(55), from + 55, 145, 8) : ''), n); }
    return svg(`<g transform="${place(F, fx, fy)}">${F.shapes}${F.dims}${marks}${bubbles(F, picks[0], 'r')}</g>${ttl(fx + (W * k) / 2, 11, 'Вид спереди без фасадов')}
      <g transform="${place(A, sx, fy)}">${A.shapes}${A.dims}${bubbles(A, picks[1], 'r')}</g>${ttl(sx + ((A.box[2] - A.box[0]) * k) / 2, 11, 'А–А')}
      <g transform="${place(B, fx, by)}">${B.shapes}${B.dims}${bubbles(B, picks[2], 'b')}</g>${ttl(fx + (W * k) / 2, by - 13, 'Б–Б')}${table(list, 0, 285, 8)}`, 0);
  }) };
}
