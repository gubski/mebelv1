// Чертёж одной детали для мастерской: контур, отверстия, пазы и выемки, вырезы, кромка, размеры.
// Чистая логика → строка SVG. Система детали: x вдоль L от левого края, y вдоль Wd от нижнего; на экране y вверх.
import { hasGrain, grainAcross } from './materials.js';
import { edgeMm } from './shape.js';
import { slotRect, holeName } from './drill.js';

const r1 = (v) => Math.round(v * 10) / 10;
const n1 = (v) => String(r1(v)).replace('.', ',');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Детали одной позиции с разной присадкой (бок левый и правый, полки разных секций): буква варианта — а, б, в…
export function variantsOf(row, holes) {
  const by = new Map();
  for (const k of row.keys) {
    const h = holes.get(k) || [], sig = h.map((x) => [r1(x.x), r1(x.y), x.d, x.depth, x.face, x.side, x.all?.length || 1, x.len || 0, x.cs || 0, x.csSide || ''].join(',')).sort().join(';');
    (by.get(sig) || by.set(sig, { keys: [], h, letter: '' }).get(sig)).keys.push(k);
  }
  const out = [...by.values()];
  if (out.length > 1) out.forEach((v, i) => { v.letter = 'абвгдежиклмнопрстуфхцчшэюя'[i] || String(i + 1); });
  return out;
}

// Подписи вдоль одной оси не должны слипаться: раздвигаем их, не меняя порядка
export function spreadLabels(at, gap, lo, hi) {
  const p = at.map((v) => v);
  for (let k = 0; k < 40; k++) {
    let moved = false;
    for (let i = 1; i < p.length; i++) if (p[i] - p[i - 1] < gap - 0.01) { const d = (gap - (p[i] - p[i - 1])) / 2; p[i - 1] -= d; p[i] += d; moved = true; }
    if (p.length) { if (p[0] < lo) p[0] = lo; if (p[p.length - 1] > hi) p[p.length - 1] = hi; }
    if (!moved) break;
  }
  return p;
}
const uniq = (list) => [...new Set(list.map(r1))].sort((a, b) => a - b);
// не больше n координат: у длинных рядов (система 32) хватает первых двух и последней
function coords(list, n) {
  const u = uniq(list);
  if (u.length <= n) return u;
  return u.filter((v, i) => { const a = u[i - 1], b = u[i + 1]; return a == null || b == null || i === 1 || Math.abs((v - a) - (b - v)) > 0.2; }).slice(0, n * 2);
}

export function panelSvg(p, h, { cls = 'part-svg', numbers = true, k = 1 } = {}) {
  const { L, Wd } = p, M = Math.max(L, Wd), fs = Math.max(M / 62, Math.min(L, Wd) / 22) * k, Y = (y) => Wd - y;
  const poly = (pts) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(Y(y))}`).join(' L')} Z`;
  const out = [], base = p.outline || [[0, 0], [L, 0], [L, Wd], [0, Wd]], cut = (p.outlineHoles || []).filter((_, i) => !p.outlineCirc?.[i]?.drill);
  const xs = [], ys = [], addBox = (pts) => { const a = pts.map((q) => q[0]), b = pts.map((q) => q[1]); xs.push(Math.min(...a), Math.max(...a)); ys.push(Math.min(...b), Math.max(...b)); };
  // номер отверстия — там, где он не ложится на соседние номера и отверстия
  const busy = h.map((x) => { if (!x.len) return [x.x - x.d / 2, Y(x.y) - x.d / 2, x.d, x.d]; const [a, b, c, g] = slotRect(x, p); return [a, Y(b + g), c, g]; });
  const freeSpot = (cx, cy, r, f, n) => {
    const w = f * 0.62 * n, hh = f * 0.8, g = f * 0.2, tr = [];
    for (const q of [1, 2, 3.2]) for (const [ax, ay] of [[1, -1], [1, 1], [-1, -1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]) {
      const x = cx + ax * (r + g * q * q) + (ax < 0 ? -w : ax ? 0 : -w / 2), y = cy + ay * (r + g * q * q) + (ay < 0 ? 0 : ay ? hh : hh / 2);
      const hit = busy.reduce((a, b) => a + Math.max(0, Math.min(x + w, b[0] + b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y, b[1] + b[3]) - Math.max(y - hh, b[1])), 0) + Math.max(0, -x, x + w - L, hh - y, y - Wd) * f;
      tr.push({ x, y, hit });
    }
    const t = tr.find((q) => q.hit < 0.5) || tr.sort((a, b) => a.hit - b.hit)[0];
    busy.push([t.x, t.y - hh, w, hh]);
    return [t.x, t.y];
  };
  if (p.outline) out.push(`<rect x="0" y="0" width="${L}" height="${Wd}" class="pt-box"/>`);
  out.push(`<path d="${[base, ...cut].map(poly).join(' ')}" fill-rule="evenodd" class="pt"/>`);
  if (p.outline) addBox(p.outline);
  for (const g of p.outlineSegs || []) { xs.push(g.a[0], g.b[0]); ys.push(g.a[1], g.b[1]); }
  cut.forEach((c, i) => { const q = (p.outlineCirc || []).filter((z) => !z?.drill)[i]; if (q) { xs.push(q.x); ys.push(q.y); } else addBox(c); });
  // волокна
  if (hasGrain(p)) {
    const a = fs * 4, cx = L - a * 1.1, cy = Y(Wd - a * 1.1), [dx, dy] = grainAcross(p) ? [0, 1] : [1, 0];
    out.push(`<path d="M${cx - dx * a / 2} ${cy - dy * a / 2} L${cx + dx * a / 2} ${cy + dy * a / 2} M${cx + dx * a / 2 - (dx + dy) * fs * 0.6} ${cy + dy * a / 2 - (dx + dy) * fs * 0.6} l${(dx + dy * 1) * fs * 0.6} ${(dy + dx * 1) * fs * 0.6} l${dx ? -fs * 0.6 : fs * 0.6} ${dx ? fs * 0.6 : -fs * 0.6}" class="gr"/>`);
  }
  // пазы, четверти, выемки: внутренний контур, штрих — с другой стороны
  (p.mill || []).forEach((q) => {
    out.push(`<path d="${poly(q.pts)}" class="mill${q.face === 'B' || /снизу|сзади|слева|внутр/.test(q.side || '') ? ' back' : ''}"/>`);
    const a = q.pts.map((z) => z[0]), b = q.pts.map((z) => z[1]), x0 = Math.max(0, Math.min(...a)), x1 = Math.min(L, Math.max(...a)), y0 = Math.max(0, Math.min(...b)), y1 = Math.min(Wd, Math.max(...b));
    if (q.c) { xs.push(q.c[0]); ys.push(q.c[1]); } else { xs.push(x0, x1); ys.push(y0, y1); }
    const vert = y1 - y0 > x1 - x0, tx = (x0 + x1) / 2, ty = (y0 + y1) / 2, wide = Math.min(x1 - x0, y1 - y0);
    const o = wide > fs * 1.6 ? 0 : fs * 0.9 + wide / 2, sx = vert ? tx + (tx + o + fs > L ? -o : o) : tx, sy = vert ? ty : ty + (ty + o + fs > Wd ? -o : o);
    out.push(`<text x="${r1(sx)}" y="${r1(Y(sy))}" font-size="${fs * 0.9}" text-anchor="middle" dominant-baseline="central" class="ml"${vert ? ` transform="rotate(-90 ${r1(sx)} ${r1(Y(sy))})"` : ''}>${q.c ? `Ø${n1(q.c[2])}` : n1(wide)}×${n1(q.depth)}</text>`);
  });
  // отверстия
  h.forEach((x, i) => {
    const all = x.all || [[x.x, x.y]], r = Math.max(x.d / 2, M / 420);
    if (x.len) {
      const [a, b, c, g] = slotRect(x, p), e = x.face[0] === 'E';
      out.push(`<rect x="${r1(a)}" y="${r1(Y(b + g))}" width="${r1(c)}" height="${r1(g)}" class="${e ? 'h-e' : x.face === 'B' ? 'h-b' : 'h-a'}"/>`);
      if (!e || x.face > 'E2') xs.push(x.x); if (!e || x.face < 'E3') ys.push(x.y);
    } else if (x.face[0] === 'E') {
      const e = +x.face[1], d = +x.depth || p.T, w = Math.max(x.d, M / 300);
      const [a, b, c, g] = e === 1 ? [0, x.y - w / 2, d, w] : e === 2 ? [L - d, x.y - w / 2, d, w] : e === 3 ? [x.x - w / 2, 0, w, d] : [x.x - w / 2, Wd - d, w, d];
      out.push(`<rect x="${r1(a)}" y="${r1(Y(b + g))}" width="${r1(c)}" height="${r1(g)}" class="h-e"/>`);
      if (e < 3) ys.push(x.y); else xs.push(x.x);
    } else {
      for (const [cx, cy] of all) out.push(`<circle cx="${r1(cx)}" cy="${r1(Y(cy))}" r="${r1(r)}" class="${x.face === 'B' ? 'h-b' : 'h-a'}"/>${x.cs ? `<circle cx="${r1(cx)}" cy="${r1(Y(cy))}" r="${r1(Math.max(x.cs / 2, r * 1.5))}" class="h-cs"/>` : ''}`);
      const pick = all.length > 12 ? [all[0], all[all.length - 1]] : all;
      for (const [cx, cy] of pick) { xs.push(cx); ys.push(cy); }
    }
    if (numbers) { const [cx, cy] = x.face[0] === 'E' ? [x.x === 0 ? Math.min(+x.depth || 0, L / 4) : x.x === L ? L - Math.min(+x.depth || 0, L / 4) : x.x, x.y === 0 && x.face === 'E3' ? Math.min(+x.depth || 0, Wd / 4) : x.y === Wd && x.face === 'E4' ? Wd - Math.min(+x.depth || 0, Wd / 4) : x.y] : all[0]; const [tx, ty] = freeSpot(cx, Y(cy), r, fs * 0.72, String(i + 1).length); out.push(`<text x="${r1(tx)}" y="${r1(ty)}" font-size="${r1(fs * 0.72)}" class="hn">${i + 1}</text>`); }
  });
  // кромка: линия вдоль края и толщина
  const E = [[0, Wd, L, Wd], [0, 0, L, 0], [0, 0, 0, Wd], [L, 0, L, Wd]], ew = M / 170;
  // у фигурной детали — вдоль самого контура
  if (p.band) for (const b of p.band) if (b.e > 0) {
    out.push(`<path d="M${b.pts.map(([x, y]) => `${r1(x)} ${r1(Y(y))}`).join(' L')}" fill="none" class="eb${b.e >= 1 ? ' thick' : ''}" stroke-width="${r1(ew)}"/>`);
  }
  if (p.band) { const by = edgeMm(p), t = Object.entries(by).map(([e, l]) => `кромка ${n1(+e)}: ${n1(l / 1000)} м`).join(', '); if (t) out.push(`<text x="${L / 2}" y="${r1(Y(Wd * 0.5))}" font-size="${fs * 0.85}" text-anchor="middle" dominant-baseline="central" class="el">${t}</text>`); }
  // радиусы дуг — на самой дуге
  for (const g of p.outlineSegs || []) if (g.t === 'arc') { const a0 = Math.atan2(g.a[1] - g.c[1], g.a[0] - g.c[0]), a = a0 + ((g.ccw ? 1 : -1) * g.sweep) / 2, k2 = g.r + (g.ccw ? -1 : 1) * fs * 1.5; out.push(`<text x="${r1(g.c[0] + k2 * Math.cos(a))}" y="${r1(Y(g.c[1] + k2 * Math.sin(a)))}" font-size="${fs * 0.9}" text-anchor="middle" dominant-baseline="central" class="ml">R${n1(g.r)}</text>`); }
  p.edges.forEach((e, i) => {
    if (!(e > 0) || p.band) return;
    const [x1, y1, x2, y2] = E[i], v = i > 1, ox = i === 2 ? -ew : i === 3 ? ew : 0, oy = i === 0 ? -ew : i === 1 ? ew : 0;
    out.push(`<line x1="${x1 + ox}" y1="${Y(y1) + oy}" x2="${x2 + ox}" y2="${Y(y2) + oy}" class="eb${e >= 1 ? ' thick' : ''}" stroke-width="${r1(ew)}"/>`);
    const tx = v ? (i === 2 ? fs * 0.9 : L - fs * 0.9) : L * 0.5, ty = v ? Wd * 0.5 : i === 0 ? Wd - fs * 0.9 : fs * 0.9;
    out.push(`<text x="${r1(tx)}" y="${r1(Y(ty))}" font-size="${fs * 0.85}" text-anchor="middle" dominant-baseline="central" class="el"${v ? ` transform="rotate(-90 ${r1(tx)} ${r1(Y(ty))})"` : ''}>кромка ${n1(e)}</text>`);
  });
  // торцы под углом
  (p.bevel || []).forEach((q, i) => {
    if (!q.deg) return;
    const [x1, y1, x2, y2] = E[i], v = i > 1, off = fs * 0.55, ix = i === 2 ? off : i === 3 ? -off : 0, iy = i === 0 ? off : i === 1 ? -off : 0, tx = v ? (i === 2 ? fs * 1.7 : L - fs * 1.7) : L * 0.28, ty = v ? Wd * 0.28 : i === 0 ? Wd - fs * 1.7 : fs * 1.7;
    out.push(`<path d="M${x1 + ix} ${Y(y1) + iy} L${x2 + ix} ${Y(y2) + iy}" class="dl" stroke-dasharray="${r1(fs)} ${r1(fs * 0.4)}"/><text x="${r1(tx)}" y="${r1(Y(ty))}" font-size="${fs * 0.85}" text-anchor="middle" dominant-baseline="central" class="ml"${v ? ` transform="rotate(-90 ${r1(tx)} ${r1(Y(ty))})"` : ''}>торец ${n1(q.deg)}°, короче ${q.short}</text>`);
  });
  // размеры: габарит снизу и слева, координаты от левого и нижнего края — сверху и справа
  const inX = coords(xs.filter((v) => v > 0.5 && v < L - 0.5), Math.round(22 / k)), inY = coords(ys.filter((v) => v > 0.5 && v < Wd - 0.5), 14);
  const g = fs * 1.05, up = fs * 1.8, tl = fs * 3.4;
  const px = spreadLabels(inX, g, 0, L), py = spreadLabels(inY, g, 0, Wd), hx = inX.length ? up + tl : fs, hy = inY.length ? up + tl : fs;
  inX.forEach((v, i) => out.push(`<path d="M${v} 0 V${r1(-fs * 0.7)} L${r1(px[i])} ${r1(-up)}" class="dl"/><text x="${r1(px[i])}" y="${r1(-up - fs * 0.2)}" font-size="${r1(fs * 0.9)}" class="dt" transform="rotate(-90 ${r1(px[i])} ${r1(-up - fs * 0.2)})" dominant-baseline="central">${n1(v)}</text>`));
  inY.forEach((v, i) => out.push(`<path d="M${L} ${r1(Y(v))} H${r1(L + fs * 0.7)} L${r1(L + up)} ${r1(Y(py[i]))}" class="dl"/><text x="${r1(L + up + fs * 0.2)}" y="${r1(Y(py[i]))}" font-size="${r1(fs * 0.9)}" class="dt" dominant-baseline="central">${n1(v)}</text>`));
  const by = Wd + fs * 2.2, bx = -fs * 2.2, tk = fs * 0.35;
  out.push(`<path d="M0 ${Wd} V${r1(by + tk)} M${L} ${Wd} V${r1(by + tk)} M0 ${r1(by)} H${L} M${-tk} ${r1(by + tk)} L${tk} ${r1(by - tk)} M${r1(L - tk)} ${r1(by + tk)} L${r1(L + tk)} ${r1(by - tk)} M0 0 H${r1(bx - tk)} M0 ${Wd} H${r1(bx - tk)} M${r1(bx)} 0 V${Wd} M${r1(bx - tk)} ${r1(tk)} L${r1(bx + tk)} ${-tk} M${r1(bx - tk)} ${r1(Wd + tk)} L${r1(bx + tk)} ${r1(Wd - tk)}" class="dl main"/>
    <text x="${L / 2}" y="${r1(by - fs * 0.45)}" font-size="${r1(fs * 1.15)}" text-anchor="middle" class="dm">${n1(L)}</text>
    <text x="${r1(bx - fs * 0.45)}" y="${Wd / 2}" font-size="${r1(fs * 1.15)}" text-anchor="middle" class="dm" transform="rotate(-90 ${r1(bx - fs * 0.45)} ${Wd / 2})">${n1(Wd)}</text>`);
  const x0 = -fs * 4.2, y0 = -hx - fs * 0.4, w = L + fs * 4.2 + hy + fs * 0.6, hh = Wd + hx + fs * 0.4 + fs * 3.4;
  return `<svg class="${cls}" viewBox="${r1(x0)} ${r1(y0)} ${r1(w)} ${r1(hh)}" role="img" aria-label="Чертёж: ${esc(p.label || p.name)}" style="--sw:${r1(M / 700)}px">${out.join('')}</svg>`;
}

// Что на какой стороне: короткие строки под чертежом
export function panelLegend(p, h) {
  const by = new Map();
  for (const x of h) { const k = `${holeName(x)} × ${typeof x.depth === 'number' ? n1(x.depth) : x.depth} — ${String(x.note || 'отверстие').replace(/ [→←].*$/, '')}, ${x.side}`; by.set(k, (by.get(k) || 0) + (x.all?.length || 1)); }
  return [...[...by].map(([k, n]) => `${n} × ${k}`), ...(p.mill || []).map((q) => `${q.note}, ${q.side}`)];
}
