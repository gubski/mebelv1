// Общие куски 3D-библиотеки для «Библиотеки» и «Помещения»: карточка вещи, цвета частей.
import { slotPalette, slotPack } from './lib3d.js';
import { splitFinish, texName } from './model.js';
import { decorInfo } from './rules.js';
import { swatchUrl } from './textures.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// картинка записи: у моделей пакета готовая миниатюра, у остальных рисуется при появлении на экране (fillPics)
export const picHtml = (e) => (e.thumb ? `<img class="on" src="${esc(e.thumb)}" alt="" loading="lazy">` : `<img data-th="${esc(e.id)}" alt="">`);
const swCache = new Map();
const swBg = (v) => { if (!swCache.has(v)) { const { c, t } = splitFinish(v); let u = ''; if (t) { try { u = swatchUrl(t, c); } catch (e) { u = ''; } } if (/^(lib|pk):/.test(t || '')) return `background:${c} url("${u}") center/cover`; swCache.set(v, `background:${c}${u ? ` url("${u}") center/cover` : ''}`); } return swCache.get(v); };
const vName = (v) => { const { c, t } = splitFinish(v); return t ? texName(t) : decorInfo(c)?.name || c.toUpperCase(); };
// цвета частей: attr — общий атрибут, чтобы хозяин знал, чьи это кнопки; open — раскрытые части
export function slotsHtml(cols, attr, open = new Set()) {
  return Object.entries(cols).map(([k, { label, kind, v }]) => {
    const pal = slotPalette(kind), pk = open.has(k) ? slotPack(kind) : [], hex = splitFinish(v).c, btn = (x, bg, n) => `<button ${attr} data-slot="${k}" data-v="${esc(x)}" aria-pressed="${x === v}" title="${esc(n)}" style="${esc(bg)}"></button>`;
    return `<details class="slot" data-slot-d="${k}" ${open.has(k) ? 'open' : ''}><summary><span class="slot-sw" style="${esc(swBg(v))}"></span><span class="ins-mn"><b>${esc(label)}</b><small>${esc(vName(v))}</small></span></summary><div class="slot-in">
      <div class="slot-pal">${pal.map((x) => btn(x, swBg(x), vName(x))).join('')}<label class="slot-any" title="Любой цвет"><input type="color" ${attr} data-slot-c="${k}" value="${/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#cccccc'}"></label></div>
      ${pk.length ? `<div class="slot-pk">${pk.map((x) => btn(x.v, `background:url("${x.img}") center/cover`, x.name)).join('')}</div>` : ''}</div></details>`;
  }).join('');
}
// своя краска поверх выбранной текстуры: дерево остаётся деревом, меняется тон
export const tintOf = (old, hex) => { const { t } = splitFinish(old); return t && !/^(lib|pk):/.test(t) ? `${hex}|${t}` : hex; };
