// Каталог изделий с картинками: поиск, группы, карточки. Один и тот же — на стартовом экране и в «Загрузках › Свои».
// st = { q, cat } — состояние фильтра; attr(k) — атрибут кнопки карточки (что делать по щелчку).
import { PRODUCTS, CATEGORIES } from './model.js';
import { productThumb } from './thumb.js';
import { tr } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Подходит ли изделие под поиск (по русскому и английскому названию и группе)
export function matchProduct(k, q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return true;
  const P = PRODUCTS[k], hay = `${P.name} ${P.cat} ${tr(P.name)} ${tr(P.cat)}`.toLowerCase();
  return s.split(/\s+/).every((w) => hay.includes(w));
}
export function catalogList({ q = '', cat = '' } = {}, { noFree = false } = {}) {
  return Object.keys(PRODUCTS).filter((k) => (!noFree || PRODUCTS[k].type !== 'free') && (!cat || [].concat(cat).includes(PRODUCTS[k].cat)) && matchProduct(k, q));
}

export function catalogHtml(st, attr, { noFree = false, size = 96 } = {}) {
  const cats = CATEGORIES.filter((c) => Object.values(PRODUCTS).some((p) => p.cat === c && (!noFree || p.type !== 'free')));
  const list = catalogList(st, { noFree });
  const card = (k) => {
    const P = PRODUCTS[k];
    return `<button class="cat-card" ${attr(k)} title="${esc(P.name)}"><span class="cat-pic">${productThumb(k, size)}</span><b>${esc(P.name)}</b><span>${P.W} × ${P.H} × ${P.D}</span></button>`;
  };
  // без фильтра — по группам с заголовками; с фильтром — одной сеткой
  const body = !st.q && (!st.cat || Array.isArray(st.cat))
    ? cats.map((c) => { const l = list.filter((k) => PRODUCTS[k].cat === c); return l.length ? `<h4 class="cat-h">${esc(c)} <small>${l.length}</small></h4><div class="cat-grid">${l.map(card).join('')}</div>` : ''; }).join('')
    : (list.length ? `<div class="cat-grid">${list.map(card).join('')}</div>` : '<p class="hint">Ничего не найдено. Попробуйте другое слово или сделайте изделие по фото или эскизу.</p>');
  return `<div class="cat">
    <div class="cat-tools"><input type="search" data-cat-q placeholder="Поиск: шкаф, тумба, пенал, комод…" value="${esc(st.q || '')}" aria-label="Поиск по каталогу">
      <div class="cat-chips"><button data-cat-c="" aria-pressed="${!st.cat}">Все <small>${catalogList({}, { noFree }).length}</small></button>${cats.map((c) => `<button data-cat-c="${esc(c)}" aria-pressed="${[].concat(st.cat).includes(c)}">${esc(c)}</button>`).join('')}</div></div>
    <div class="cat-body">${body}</div></div>`;
}

// Подключить фильтр к контейнеру: при изменении перерисовывает только список, поле поиска не теряет фокус.
export function bindCatalog(host, st, redraw) {
  host.addEventListener('input', (e) => {
    if (e.target.dataset.catQ === undefined) return;
    st.q = e.target.value;
    const pos = e.target.selectionStart;
    redraw();
    const q = host.querySelector('[data-cat-q]');
    if (q) { q.focus(); q.setSelectionRange(pos, pos); }
  });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat-c]');
    if (!b) return;
    st.cat = b.dataset.catC;
    redraw();
  });
}
