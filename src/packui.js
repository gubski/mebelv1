// Блок «Фотоматериалы» (мрамор, дерево, ткань, металл…) из пакета: по разделам, картинки-кнопки.
// attr(e) — атрибуты кнопки, cur — ключ текущей текстуры («pk:…») или пусто.
import { packMaterials, byCat, texKey, matOfKey } from './packs.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function packMatsHtml(cur, attr, cats = null) {
  const mats = packMaterials().filter((e) => !cats || cats.includes(e.cat));
  if (!mats.length) return '';
  const now = matOfKey(cur || '');
  return `<details class="fp-pks" ${now ? 'open' : ''}><summary>Фотоматериалы (${mats.length})</summary>${byCat(mats).map(([cat, list]) => `<details class="fp-cat" ${now?.cat === cat ? 'open' : ''}><summary>${esc(cat)} · ${list.length}</summary><div class="fp-pk">${list.map((e) => `<button ${attr(e)} title="${esc(e.name)}" aria-pressed="${cur === texKey(e)}"><img src="${e.thumbUrl}" alt="" loading="lazy"><span>${esc(e.name)}</span></button>`).join('')}</div></details>`).join('')}</details>`;
}
