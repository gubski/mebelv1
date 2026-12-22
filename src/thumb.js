// Картинка изделия для каталога: вид спереди, нарисованный по настоящим деталям (что построили правила).
// Чистая функция: на входе построенные детали, на выходе SVG-строка. Без three.js — быстро для сотни карточек.
import { newProduct, PRODUCTS, normalizeFree } from './model.js';
import { solve } from './layout.js';
import { build } from './rules.js';

const R1 = (v) => Math.round(v * 10) / 10;

// parts — детали с box [x, y, z, w, h, d] (мм); W, H — габарит. Задние детали рисуются первыми.
export function frontSvg(parts, W, H, { size = 120, glass = false, rails = [], tight = false } = {}) {
  const pad = Math.max(W, H) * 0.06, vw = W + 2 * pad, vh = H + 2 * pad;
  const ps = parts.filter((p) => p.box && p.box[3] > 0 && p.box[4] > 0).slice()
    .sort((a, b) => (a.box[2] + a.box[5]) - (b.box[2] + b.box[5]));
  const out = [];
  for (const p of ps) {
    const k = p.tilt?.ax === 'y' ? Math.max(0.05, Math.abs(Math.cos((p.tilt.deg * Math.PI) / 180))) : 1, y = p.box[1], h = p.box[4], w = p.box[3] * k, x = p.box[0] + (p.box[3] - w) / 2, X = R1(pad + x), Y = R1(pad + H - y - h), Wr = R1(w), Hr = R1(h);
    const front = p.mat === 'front', door = /Двер/.test(p.name || ''), drawer = /Фасад ящика/.test(p.name || '');
    const fill = front ? (glass && door ? 'var(--tg, #cfe0e6)' : 'var(--tf, #f4efe6)') : p.mat === 'top' ? 'var(--tt, #d9d4cb)' : p.mat === 'back' ? 'var(--tb, #e6e2da)' : 'var(--tc, #ebe6dc)';
    const poly = p.wpoly || (p.face?.ax === 2 && !p.tilt && p.outline ? p.face.pts.map(([u, v]) => [p.box[0] + u, p.box[1] + v]) : null);
    if (poly) out.push(`<path d="M${poly.map(([a, b]) => `${R1(pad + a)} ${R1(pad + H - b)}`).join(' L')} Z" fill="${fill}" stroke="var(--ts, #5b5a57)" stroke-width="${R1(Math.max(W, H) / 180)}"/>`);
    else out.push(`<rect x="${X}" y="${Y}" width="${Wr}" height="${Hr}" fill="${fill}" stroke="var(--ts, #5b5a57)" stroke-width="${R1(Math.max(W, H) / 180)}"/>`);
    // ручка: у двери — у края против петель, у ящика — посередине
    if ((door && !p.noHandle && k > 0.3) || drawer) {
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${R1(vw)} ${R1(vh)}" width="${tight ? R1(Math.min(size, (size * vw) / vh)) : size}" height="${tight ? R1(Math.min(size, (size * vh) / vw)) : size}" preserveAspectRatio="xMidYMax meet">${out.join('')}</svg>`;
}

// Картинка вида изделия из каталога (кэш: одна на вид и размер)
const cache = new Map();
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
    svg = frontSvg(b.parts, m.W, m.H, { size, glass: m.style?.front === 'glass' });
  } catch { svg = ''; }
  cache.set(ck, svg);
  return svg;
}
export const productKinds = () => Object.keys(PRODUCTS);
