// Выбор вида фасадов и ручек: картинки-кнопки (одинаковые в «Сборке», «Мастерской» и в помещении).
// attr(k, v) — атрибуты кнопки (k = 'front' | 'handle' | 'handleColor'); compact — мелкие плитки для боковой панели.
import { FRONT_STYLES, HANDLES, HW_SYSTEMS } from './model.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const HCOL = { '#2a2b2e': 'Чёрный', '#c9ccd1': 'Хром', '#b8955a': 'Золото', '#f2f1ed': 'Белый', '#7a5537': 'Бронза' };

const lines = (x0, x1, y0, y1, step, cls) => Array.from({ length: Math.floor((x1 - x0) / step) + 1 }, (_, i) => `<line x1="${x0 + i * step}" y1="${y0}" x2="${x0 + i * step}" y2="${y1}" class="${cls}"/>`).join('');
export function frontIcon(k) {
  const inner = {
    flat: '',
    frame: '<rect x="9" y="9" width="22" height="36" class="fi2"/><rect x="12" y="12" width="16" height="30" class="fi"/>',
    shaker: '<rect x="9" y="9" width="22" height="36" class="fi2"/>',
    slim: '<rect x="5" y="5" width="30" height="44" class="fi2"/>',
    fluted: lines(5, 35, 3, 51, 3, 'fln'),
    groove: '<rect x="8" y="8" width="24" height="38" class="fgr"/>',
    glass: '<rect x="9" y="9" width="22" height="36" class="fg"/>',
    reeded: `<rect x="8" y="8" width="24" height="38" class="fg"/>${lines(10, 30, 8, 46, 2.5, 'fln')}`,
    alu: '<rect x="2" y="2" width="36" height="50" class="fal"/><rect x="5" y="5" width="30" height="44" class="fdk"/>',
  }[k] || '';
  return `<svg width="40" height="54" viewBox="0 0 40 54" aria-hidden="true"><rect x="2" y="2" width="36" height="50" class="fi"/>${inner}</svg>`;
}
export function handleIcon(k) {
  const g = {
    any: '<text x="20" y="31" text-anchor="middle" font-size="16" fill="#9aa0a8">?</text>',
    bar96: '<rect x="8" y="24" width="24" height="5" rx="2.5"/>', bar128: '<rect x="5" y="24" width="30" height="5" rx="2.5"/>', bar192: '<rect x="2" y="24" width="36" height="5" rx="2.5"/>',
    sq192: '<rect x="3" y="24" width="34" height="5"/>', long448: '<rect x="18" y="4" width="5" height="46"/>',
    tbar: '<rect x="6" y="25" width="28" height="3"/><rect x="11" y="28" width="2" height="3"/><rect x="27" y="28" width="2" height="3"/>',
    knurl: `<rect x="6" y="24" width="28" height="6" rx="3"/>${lines(8, 32, 24, 30, 2, 'fkn')}`,
    rail: '<rect x="1" y="25" width="38" height="3" rx="1.5"/><rect x="6" y="22" width="3" height="6"/><rect x="31" y="22" width="3" height="6"/>',
    cup: '<path d="M8 24h24v2a12 7 0 0 1-24 0z"/>', tab: '<rect x="8" y="2" width="24" height="3"/><rect x="8" y="2" width="24" height="7" opacity=".55"/>',
    leather: '<path d="M12 22a8 8 0 0 0 16 0" fill="none" stroke="#6b4026" stroke-width="3"/>', knob: '<circle cx="20" cy="27" r="5"/>',
    edge: '<rect x="2" y="6" width="36" height="4"/>', gola: '<rect x="2" y="3" width="36" height="5" fill="#8f949b"/><rect x="2" y="3" width="36" height="2"/>',
    push: '<circle cx="20" cy="27" r="7" fill="none" stroke="#9aa0a8" stroke-width="2"/><path d="M17 27h6" stroke="#9aa0a8" stroke-width="2"/>',
  }[k] || '';
  return `<svg width="40" height="54" viewBox="0 0 40 54" aria-hidden="true"><rect x="2" y="2" width="36" height="50" class="fi"/><g fill="#2a2b2e">${g}</g></svg>`;
}
const handleNote = (k, h) => (h.gola ? 'профиль в корпусе' : h.holes.length ? `${h.holes.length} отв. Ø5` : k === 'push' ? 'толкатель' : k === 'edge' || k === 'tab' ? 'без сверления фасада' : '—');

export function styleHtml(s, attr, { compact = false, colors = true } = {}) {
  const cls = compact ? 'cardsel sm' : 'cardsel';
  const card = (k, v, on, icon, name, note) => `<button class="opt ${on ? 'on' : ''}" ${attr(k, v)} aria-pressed="${on}" title="${esc(name)}${note ? ` — ${esc(note)}` : ''}">${icon}<b>${esc(name)}</b>${compact ? '' : `<span>${esc(note)}</span>`}</button>`;
  return `<h3>Вид фасада</h3><div class="${cls}">${Object.entries(FRONT_STYLES).map(([k, f]) => card('front', k, s.front === k, frontIcon(k), f.name, f.note)).join('')}</div>
    <h3>Ручки</h3><div class="${cls}">${Object.entries(HANDLES).map(([k, h]) => card('handle', k, s.handle === k, handleIcon(k), h.name, handleNote(k, h))).join('')}</div>
    ${colors ? `<h3>Цвет ручек</h3><div class="pal">${Object.entries(HCOL).map(([c, n]) => `<button class="swb ${s.handleColor === c ? 'on' : ''}" ${attr('handleColor', c)} title="${n}" aria-label="${n}" style="background:${c}"></button>`).join('')}</div>` : ''}`;
}

// Выбор системы фурнитуры: Стандарт / Blum / Hettich (только названия — без логотипов производителей)
export function hwSysHtml(cur, attr, blum = '') {
  return `<div class="cardsel hwsys">${Object.entries(HW_SYSTEMS).map(([k, h]) => `<button class="opt ${(cur || 'std') === k ? 'on' : ''}" ${attr('hwSys', k)} aria-pressed="${(cur || 'std') === k}"><b>${esc(h.name)}</b><span>${esc(h.note)}</span></button>`).join('')}</div>
    ${cur === 'blum' ? blum : ''}<p class="hint">Blum и Hettich: ящики на скрытых направляющих — зазор 5 мм на сторону, дно из ЛДСП утоплено на 13 мм. В спецификации — названия систем; щелчок по фурнитуре в 3D — материалы и ссылка на производителя.</p>`;
}
