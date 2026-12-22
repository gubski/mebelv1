// Картинка изделия для каталога: вид спереди, нарисованный по настоящим деталям (что построили правила).
// Чистая функция: на входе построенные детали, на выходе SVG-строка. Без three.js — быстро для сотни карточек.
import { newProduct, PRODUCTS, DECORS, normalizeFree } from './model.js';
import { solve } from './layout.js';
import { build } from './rules.js';

const R1 = (v) => Math.round(v * 10) / 10;

// parts — детали с box [x, y, z, w, h, d] (мм); W, H — габарит. Задние детали рисуются первыми.
export function frontSvg(parts, W, H, { size = 120, glass = false, rails = [], tight = false, style = null, vars = '', own = false } = {}) {
  const pad = Math.max(W, H) * 0.06, vw = W + 2 * pad, vh = H + 2 * pad;
  const ps = parts.filter((p) => p.box && p.box[3] > 0 && p.box[4] > 0).slice()
    .sort((a, b) => (a.box[2] + a.box[5]) - (b.box[2] + b.box[5]));
  const out = [];
  for (const p of ps) {
    const k = p.tilt?.ax === 'y' ? Math.max(0.05, Math.abs(Math.cos((p.tilt.deg * Math.PI) / 180))) : 1, y = p.box[1], h = p.box[4], w = p.box[3] * k, x = p.box[0] + (p.box[3] - w) / 2, X = R1(pad + x), Y = R1(pad + H - y - h), Wr = R1(w), Hr = R1(h);
    const front = p.mat === 'front', door = /Двер/.test(p.name || ''), drawer = /Фасад ящика/.test(p.name || '');
    const fill = own && p.mat !== 'back' ? flatCol(p) : front ? ((glass && door) || (p.mirror && door) ? 'var(--tg, #cfe0e6)' : 'var(--tf, #f4efe6)') : p.mat === 'top' ? 'var(--tt, #d9d4cb)' : p.mat === 'back' ? 'var(--tb, #e6e2da)' : 'var(--tc, #ebe6dc)';
    const poly = p.wpoly || (p.face?.ax === 2 && !p.tilt && p.outline ? p.face.pts.map(([u, v]) => [p.box[0] + u, p.box[1] + v]) : null);
    if (poly) out.push(`<path d="M${poly.map(([a, b]) => `${R1(pad + a)} ${R1(pad + H - b)}`).join(' L')} Z" fill="${fill}" stroke="var(--ts, #5b5a57)" stroke-width="${R1(Math.max(W, H) / 180)}"/>`);
    else out.push(`<rect x="${X}" y="${Y}" width="${Wr}" height="${Hr}" fill="${fill}" stroke="var(--ts, #5b5a57)" stroke-width="${R1(Math.max(W, H) / 180)}"/>`);
    if (style && (door || drawer) && !poly && w > 120 && h > 90) out.push(relief(style.front, X, Y, Wr, Hr, R1(Math.max(W, H) / 260)));
    // ручка: у двери — у края против петель, у ящика — посередине
    if (((door && !p.noHandle && k > 0.3) || drawer) && !/^(push|gola|edge)$/.test(style?.handle || '')) {
      const sw = R1(Math.max(W, H) / 110);
      if (drawer || p.mech === 'lift' || p.mech === 'flap') {
        const L = Math.min(w * 0.35, 160), cx = x + w / 2, cy = p.mech === 'lift' ? y + 40 : p.mech === 'flap' ? y + h - 40 : y + h / 2;
        out.push(`<line x1="${R1(pad + cx - L / 2)}" y1="${R1(pad + H - cy)}" x2="${R1(pad + cx + L / 2)}" y2="${R1(pad + H - cy)}" stroke="var(--th, #3b3a38)" stroke-width="${sw}" stroke-linecap="round"/>`);
      } else {
        const hx = p.hinge === 'r' ? x + 45 : x + w - 45, L = Math.min(h * 0.25, 220), cy = h > 1200 ? y + Math.min(1000, h / 2) : y + h / 2;
        out.push(`<line x1="${R1(pad + hx)}" y1="${R1(pad + H - cy - L / 2)}" x2="${R1(pad + hx)}" y2="${R1(pad + H - cy + L / 2)}" stroke="var(--th, #3b3a38)" stroke-width="${sw}" stroke-linecap="round"/>`);
      }
    }
  }
  // штанги для одежды
  for (const e of rails) out.push(`<line x1="${R1(pad + e.x0)}" y1="${R1(pad + H - e.y)}" x2="${R1(pad + e.x1)}" y2="${R1(pad + H - e.y)}" stroke="var(--th, #3b3a38)" stroke-width="${R1(Math.max(W, H) / 75)}" stroke-linecap="round"/>`);
  // tight — ширина картинки по изделию, без пустых полей
  return `<svg xmlns="http://www.w3.org/2000/svg"${vars ? ` style="${vars}"` : ''} viewBox="0 0 ${R1(vw)} ${R1(vh)}" width="${tight ? R1(Math.min(size, (size * vw) / vh)) : size}" height="${tight ? R1(Math.min(size, (size * vh) / vw)) : size}" preserveAspectRatio="xMidYMax meet">${out.join('')}</svg>`;
}

// Рисунок фасада: рамка, рейки, стекло
const FRAME_W = { shaker: 60, slim: 22, frame: 60, alu: 22 };
function relief(front, x, y, w, h, sw) {
  const ln = `stroke="var(--ts, #5b5a57)" stroke-width="${sw}" fill="none" opacity=".6"`, f = FRAME_W[front];
  if (f && w > 2.6 * f && h > 2.6 * f) return `<rect x="${R1(x + f)}" y="${R1(y + f)}" width="${R1(w - 2 * f)}" height="${R1(h - 2 * f)}" ${front === 'alu' ? ln.replace('fill="none"', 'fill="var(--tg, #cfe0e6)"').replace('.6', '.9') : ln}/>`;
  if (front === 'fluted' || front === 'reeded' || front === 'groove') { const n = Math.max(3, Math.round(w / (front === 'groove' ? 110 : 55))); return `<path d="${Array.from({ length: n - 1 }, (_, i) => `M${R1(x + (w * (i + 1)) / n)} ${y}v${h}`).join('')}" ${ln}/>`; }
  return '';
}

// Вид под углом (косая проекция: лицо без искажений, справа и сверху видны бок и верх) — для кроватей, столов, скамей
const KX = 0.42, KY = 0.3, HAIR = { leg: 22, pole: 60 };
export function obliqueSvg(parts, extras, W, H, D, { size = 120, vars = '', own = false } = {}) {
  const items = parts.filter((p) => p.box).map((p) => ({ p, b: p.box, fill: own && p.mat !== 'back' ? flatCol(p) : p.mat === 'front' || p.mat === 'top' ? 'var(--tf, #f4efe6)' : p.mat === 'back' ? 'var(--tb, #e6e2da)' : 'var(--tc, #ebe6dc)' }));
  for (const e of extras) {
    if (e.type === 'slab') items.push({ b: e.box, fill: e.color });
    if (e.type === 'leg' || e.type === 'pole') { const q = HAIR[e.type]; items.push({ b: [e.x - q, 0, e.z - q, 2 * q, e.h, 2 * q], fill: 'var(--tm, #6d6a65)' }); if (e.base) items.push({ b: [e.x - e.base, 0, e.z - e.base, 2 * e.base, 12, 2 * e.base], fill: 'var(--tm, #6d6a65)' }); }
    if (e.type === 'hook') items.push({ b: [e.x - 10, e.y - 50, e.z, 20, 70, 30], fill: 'var(--tm, #6d6a65)' });
  }
  // кто кого закрывает: ближе, выше, правее — рисуется позже
  const n = items.length, S = items.map(({ b }) => [b[0] - (b[2] + b[5]) * KX, b[0] + b[3] - b[2] * KX, b[1] - (b[2] + b[5]) * KY, b[1] + b[4] - b[2] * KY]);
  const later = (a, b) => a[2] >= b[2] + b[5] - 1 || a[1] >= b[1] + b[4] - 1 || a[0] >= b[0] + b[3] - 1, deps = items.map(() => []);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && S[i][0] < S[j][1] && S[j][0] < S[i][1] && S[i][2] < S[j][3] && S[j][2] < S[i][3] && later(items[i].b, items[j].b) && !later(items[j].b, items[i].b)) deps[i].push(j);
  const state = new Uint8Array(n), order = [], go = (i) => { if (state[i]) return; state[i] = 1; deps[i].forEach(go); order.push(i); };
  items.map((_, i) => i).sort((a, b) => items[a].b[2] + items[a].b[5] - items[b].b[2] - items[b].b[5] || items[a].b[1] - items[b].b[1]).forEach(go);
  const vw = W + D * KX, vh = H + D * KY, pad = Math.max(vw, vh) * 0.04, sw = R1(Math.max(vw, vh) / 260);
  const P = (x, y, z) => `${R1(pad + x + (D - z) * KX)} ${R1(pad + vh - y - (D - z) * KY)}`, path = (pts, fill, over) => { const d = `M${pts.map((q) => P(...q)).join(' L')} Z`; return `<path d="${d}" fill="${fill}" stroke="var(--ts, #5b5a57)" stroke-width="${sw}" stroke-linejoin="round"/>${over ? `<path d="${d}" fill="${over}"/>` : ''}`; };
  const SIDE = 'rgba(0,0,0,.16)', UP = 'rgba(255,255,255,.28)', out = [];
  for (const i of order) {
    const { p, b: [x, y, z, w, h, d], fill } = items[i], f = p?.face?.ax === 1 && p.outline ? p.face.pts.filter((_, k, a) => a.length < 60 || k % Math.ceil(a.length / 40) === 0).map(([u, v]) => [x + u, z + v]) : null;
    if (f) { f.forEach((q, k) => { const g = f[(k + 1) % f.length]; out.push(path([[q[0], y, q[1]], [g[0], y, g[1]], [g[0], y + h, g[1]], [q[0], y + h, q[1]]], fill, SIDE).replace(/stroke="[^"]*"/, 'stroke="none"')); }); out.push(path(f.map(([a, c]) => [a, y + h, c]), fill, UP)); }
    else {
      out.push(path([[x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]], fill, UP), path([[x + w, y, z], [x + w, y, z + d], [x + w, y + h, z + d], [x + w, y + h, z]], fill, SIDE), path([[x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]], fill));
    }
    // вырезы в лицевых и верхних панелях
    const ax = p?.thAx, L = p && (ax === 2 ? w >= h : w >= d);
    if (p?.outlineHoles && (ax === 1 || ax === 2)) for (const c of p.outlineHoles) if (c.length > 2) out.push(path(c.map(([u, v]) => (L ? [u, v] : [v, u])).map(([u, v]) => (ax === 2 ? [x + u, y + v, z + d] : [x + u, y + h, z + v])), 'var(--th, #3b3a38)'));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg"${vars ? ` style="${vars}"` : ''} viewBox="0 0 ${R1(vw + 2 * pad)} ${R1(vh + 2 * pad)}" width="${size}" height="${size}" preserveAspectRatio="xMidYMax meet">${out.join('')}</svg>`;
}

// Цвета карточки — цвета самого изделия (у базовых видов без своего цвета — общие, из темы)
const dark = (c) => { const v = parseInt(String(c).slice(1), 16); return ((v >> 16) * 3 + ((v >> 8) & 255) * 6 + (v & 255)) / 10 < 95; };
function cardVars(P) {
  if (!P.ext) return '';
  const col = (k) => DECORS[String(k || 'white').split('|')[0]]?.color || '#f2f1ed', b = col(P.decor?.body), f = col(P.decor?.front);
  return `--tf:${f};--tc:${b};--tt:${b};--th:${dark(f) ? '#d8d2c7' : '#3b3a38'};--ts:${dark(b) || dark(f) ? '#8f887d' : '#6f675c'}`;
}

// плоский цвет детали: у декора с рисунком — его средний цвет
const flatCol = (p) => (p.sides?.['+'] && p.mat === 'front' ? p.sides['+'].color : DECORS[String(p.decor || '').split('|')[0]]?.color || p.color || '#ebe6dc');
// Картинка открытого изделия своими цветами (варианты, сравнение)
export function modelThumb(m, b, size = 130) {
  const main = (k) => { const n = {}; for (const p of b.parts) if (p.mat === k) { const c = flatCol(p); n[c] = (n[c] || 0) + p.L * p.Wd; } return Object.entries(n).sort((x, y) => y[1] - x[1])[0]?.[0]; };
  const f = main('front') || main('body') || '#f4efe6', c = main('body') || f, vars = `--th:${dark(f) ? '#d8d2c7' : '#3b3a38'};--ts:${dark(c) || dark(f) ? '#8f887d' : '#6f675c'}`;
  return m.frame && !FLAT.test(m.frame.k) ? obliqueSvg(b.parts, b.extras || [], m.W, m.H, m.D, { size, vars, own: true }) : frontSvg(b.parts, m.W, m.H, { size, vars, own: true, style: m.style || null, glass: /^(glass|reeded)$/.test(m.style?.front || '') });
}
// Картинка вида изделия из каталога (кэш: одна на вид и размер)
const cache = new Map(), FLAT = /^(slats|zigzag|stair)$/;
// over — отличия строки каталога от вида (ширина, наполнение, число дверей)
export function productThumb(kind, size = 120, over = null) {
  const ck = `${kind}@${size}${over ? JSON.stringify(over) : ''}`;
  if (cache.has(ck)) return cache.get(ck);
  let svg = '';
  try {
    const m = over ? newProduct(kind, over) : newProduct(kind);
    if (m.type === 'free') normalizeFree(m);
    if (m.type === 'cabinet') solve(m);
    const b = build(m);
    const P = PRODUCTS[kind], vars = cardVars(P);
    svg = m.frame && !FLAT.test(m.frame.k) ? obliqueSvg(b.parts, b.extras || [], m.W, m.H, m.D, { size, vars }) : frontSvg(b.parts, m.W, m.H, { size, vars, style: P.ext ? m.style : null, glass: /^(glass|reeded)$/.test(m.style?.front || '') });
  } catch { svg = ''; }
  cache.set(ck, svg);
  return svg;
}
export const productKinds = () => Object.keys(PRODUCTS);
