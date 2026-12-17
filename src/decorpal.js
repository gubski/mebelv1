// Палитра декоров: обычные цвета кружками + декоры EGGER отдельной раскрывающейся группой
// (прямоугольники с кодом — по коду их заказывают у поставщика).
import { DECORS, BASE_DECORS, BRAND_DECORS } from './model.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let brandOpen = false;
if (typeof document !== 'undefined') document.addEventListener('toggle', (e) => { if (e.target.matches?.('details.brandpal')) brandOpen = e.target.open; }, true);
const ink = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 140 ? '#222' : '#fff'; };

// attrs(k) — data-атрибуты кнопки; extra — что добавить в конец основной строки (кнопка RGB)
export function decorPal(cur, attrs, extra = '') {
  const btn = (k) => {
    const d = DECORS[k], on = cur === k, bg = d.sw || d.color;
    return `<button class="swb ${on ? 'on' : ''}" ${attrs(k)} title="${esc(d.name)}${d.lib ? ' (есть фото)' : ''}" aria-label="${esc(d.name)}" aria-pressed="${on}" style="background:${bg}${d.brand ? `;color:${ink(bg)}` : ''}">${d.brand ? `${d.code}${d.lib ? '<sup>●</sup>' : ''}` : ''}</button>`;
  };
  return `<div class="pal">${BASE_DECORS.map(btn).join('')}${extra}</div>
    <details class="brandpal" ${brandOpen || BRAND_DECORS.includes(cur) ? 'open' : ''}><summary>EGGER — ${BRAND_DECORS.length} декоров с кодами</summary><div class="pal brand">${BRAND_DECORS.map(btn).join('')}</div></details>`;
}
