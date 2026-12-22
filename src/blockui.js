// Связанные блоки и замена наполнения на месте: карточка в свойствах отсека или секции и два окна. Правила — blocks.js.
import { BLOCK_PARTS, blockById, canLink, copiesOf, detach, dropUnused, fillTpl, fromSection, linkBlock, makeBlock, nodeAt, places, setOpen, swapFill, takeBlock } from './blocks.js';
import { levelOf, sectionAt } from './cfg.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const cap = (t) => `<p class="cap">${t}</p>`;

export function createBlockUI(api) {
  const { get, commit, nameOf, note, openModal, closeModal, showParts, templates, pic, saveTpl } = api;
  let asked = null;
  const what = (m, k) => { // коротко, что лежит в узле
    const x = nodeAt(m, k), L = levelOf(k) === 'sec' ? x.comps : [x], n = (f) => L.reduce((a, c) => a + f(c), 0);
    const dr = n((c) => (c.fill === 'drawers' ? c.drawers : 0) + (c.inner || 0)), sh = n((c) => c.adj || 0), rl = n((c) => (c.fill === 'rail' ? 1 : 0));
    const t = [dr && `ящиков: ${dr}`, rl && `штанг: ${rl}`, sh && `полок: ${sh}`, n((c) => (c.sub?.length ? 1 : 0)) && 'разделён'].filter(Boolean).join(' · ');
    return t || 'пусто';
  };
  // карточка в свойствах
  function html(k) {
    const { m } = get(), x = nodeAt(m, k); if (!x || m.type !== 'cabinet') return '';
    const b = blockById(m, x.blk), sec = levelOf(k) === 'sec', others = (m.blocks || []).filter((q) => q.id !== x.blk && canLink(m, k, q.id));
    const swap = `<button data-bk="swap" data-k="${esc(k)}" title="Другое наполнение на это же место: размер, цвета и ручки остаются">Заменить наполнение…</button>`;
    if (b) {
      const n = copiesOf(m, b.id).length;
      return `${cap('Связанный блок')}<div class="bkc"><b>${esc(b.name)}</b><small>Копий: ${n}. ${b.open.length ? `Своими могут быть: ${b.open.map((g) => BLOCK_PARTS[g].toLowerCase()).join(', ')}.` : 'Все копии одинаковые.'}</small>
        <div class="row2"><button data-bk="edit" data-k="${esc(k)}">Настроить…</button><button data-bk="show" data-k="${esc(k)}">Показать копии</button></div>
        <div class="row2"><button data-bk="off" data-k="${esc(k)}">Отвязать эту</button>${swap}</div></div>`;
    }
    return `${cap('Блок')}<div class="bkc"><div class="row2"><button data-bk="make" data-k="${esc(k)}" title="Одинаковое наполнение в нескольких местах: поправили одно — поменялись все">Сделать связанным блоком…</button>${swap}</div>
      ${others.length ? `<label class="lv-row"><span>Поставить блок</span><select data-bks="link" data-k="${esc(k)}"><option value="">Выберите</option>${others.map((q) => `<option value="${q.id}">${esc(q.name)}</option>`).join('')}</select></label>` : ''}
      <div class="row2"><button data-bk="save" data-k="${esc(k)}">${sec ? 'Наполнение — в мои шаблоны' : 'В мои шаблоны'}</button></div></div>`;
  }
  // окно: имя, что можно менять в копиях, где стоит
  function openForm(k) {
    const { m } = get(), x = nodeAt(m, k), b = blockById(m, x.blk), lv = levelOf(k), open = b ? b.open : ['size', 'paint'], here = b ? copiesOf(m, b.id) : [k];
    asked = { k };
    const list = places(m, lv).filter((q) => q === k || here.includes(q) || (!nodeAt(m, q).sub?.length && !k.startsWith(`${q}-`) && !q.startsWith(`${k}-`)));
    openModal(b ? 'Связанный блок' : 'Новый связанный блок', `<form class="tplform blkform">
      <label>Название<input name="name" type="text" maxlength="60" value="${esc(b?.name || (what(m, k) === 'пусто' ? '' : what(m, k)))}" placeholder="Блок"></label>
      <fieldset><legend>Что можно менять в каждой копии отдельно</legend>${Object.entries(BLOCK_PARTS).map(([g, n]) => `<label class="ck"><input type="checkbox" name="open" value="${g}" ${open.includes(g) ? 'checked' : ''}><span>${n}</span></label>`).join('')}<p class="hint">Остальное закрыто: правка в одной копии меняет все.</p></fieldset>
      <fieldset><legend>Где стоит</legend><div class="blk-pl">${list.map((q) => { const o = nodeAt(m, q), bl = o.blk && o.blk !== x.blk ? blockById(m, o.blk) : null; return `<label class="ck"><input type="checkbox" name="at" value="${q}" ${here.includes(q) ? 'checked' : ''} ${q === k ? 'disabled' : ''}><span>${esc(nameOf(q))}<small>${n1(lv === 'sec' ? o.w : sectionAt(m, q.replace(/-c\d+$/, '')).w)}${lv === 'sec' ? '' : ` × ${n1(o.h)}`} мм · ${bl ? `блок «${esc(bl.name)}»` : what(m, q)}</small></span></label>`; }).join('')}</div>
      <p class="hint">Наполнение отмеченных мест заменится на это. Размер места не меняется.</p></fieldset>
      <div class="row2"><button type="button" data-act="close">Отмена</button><button class="pri">${b ? 'Сохранить' : 'Связать'}</button></div></form>`);
    const f = api.modal.querySelector('.blkform');
    f.onsubmit = (e) => {
      e.preventDefault();
      const name = f.elements.name.value.trim(), op = [...f.querySelectorAll('[name=open]:checked')].map((i) => i.value), at = [...f.querySelectorAll('[name=at]:checked')].map((i) => i.value);
      closeModal(); let n = 0, bad = 0;
      commit((m) => {
        let q = blockById(m, nodeAt(m, k).blk);
        if (!q) q = makeBlock(m, k, { name, open: op }); else { if (name) q.name = name; setOpen(m, q.id, op, k); }
        for (const p of copiesOf(m, q.id)) if (p !== k && !at.includes(p)) delete nodeAt(m, p).blk;
        for (const p of at) if (p !== k && nodeAt(m, p)?.blk !== q.id && !linkBlock(m, p, q.id)) bad++;
        dropUnused(m); n = copiesOf(m, q.id).length;
      });
      note(`Копий блока: ${n}.${bad ? ` Не поставлен внутрь самого себя: ${bad}.` : ''}`);
    };
  }
  // окно: заменить наполнение на месте
  function openSwap(k) {
    const { m } = get(), lv = levelOf(k), blocks = (m.blocks || []).filter((b) => b.id !== nodeAt(m, k).blk && canLink(m, k, b.id));
    const mine = templates().filter((x) => (x.t.kind === 'fill' && x.t.level === lv) || (lv === 'sec' && x.t.kind === 'section'));
    const near = places(m, lv).filter((q) => q !== k && !nodeAt(m, q).blk && !k.startsWith(`${q}-`) && !q.startsWith(`${k}-`) && what(m, q) !== 'пусто');
    const card = (act, id, svg, name, sub) => `<div class="tpl"><button class="cat-card" data-sw="${act}" data-id="${esc(id)}"><span class="cat-pic">${svg}</span><b>${esc(name)}</b><small>${sub}</small></button></div>`;
    const grp = (t, l) => (l.length ? `${cap(t)}<div class="cat-grid tpl-grid">${l.join('')}</div>` : '');
    const body = grp('Блоки этого изделия', blocks.map((b) => { const q = copiesOf(m, b.id)[0]; return card('blk', b.id, q ? pic(fillTpl(m, q)) : '', b.name, `копий: ${copiesOf(m, b.id).length}, останется связанным`); }))
      + grp('Как в другом месте', near.slice(0, 12).map((q) => card('near', q, pic(fillTpl(m, q)), nameOf(q), what(m, q))))
      + grp('Мои шаблоны', mine.map((x) => card('tpl', x.e.id, pic(x.t), x.e.name, `${x.t.W} мм`)));
    openModal('Заменить наполнение', `<div class="tpls swp"><div class="swp-k"><label class="ck"><input type="checkbox" name="paint" checked><span>Оставить мои цвета</span></label><label class="ck"><input type="checkbox" name="door" checked><span>Оставить ручки и петли</span></label></div>${body || '<p class="hint">Пока нечего поставить. Сохраните наполнение другого отсека в «Мои шаблоны» или сделайте его связанным блоком.</p>'}</div>`);
    const box = api.modal.querySelector('.swp');
    box.onclick = (e) => {
      const c = e.target.closest('[data-sw]'); if (!c) return;
      const id = c.dataset.id, keep = ['size', ...['paint', 'door'].filter((n) => box.querySelector(`[name=${n}]`).checked)], act = c.dataset.sw;
      const t = act === 'tpl' ? mine.find((x) => x.e.id === id)?.t : null; closeModal();
      commit((m) => {
        if (act === 'blk') return void linkBlock(m, k, id);
        if (t?.mats) m.myMats = { ...t.mats, ...m.myMats };
        swapFill(m, k, act === 'near' ? fillTpl(m, id).g : t.kind === 'section' ? fromSection(JSON.parse(JSON.stringify(t))).g : t.g, keep);
      });
      note('Наполнение заменено, размер места прежний.');
    };
  }
  function click(b) {
    const { m } = get(), k = b.dataset.k, a = b.dataset.bk;
    if (a === 'make' || a === 'edit') openForm(k);
    if (a === 'swap') openSwap(k);
    if (a === 'show') { const id = nodeAt(m, k)?.blk; if (id) showParts(copiesOf(m, id)); }
    if (a === 'off') { commit((m) => { detach(m, k); }); note('Эта копия больше не связана: меняйте её отдельно.'); }
    if (a === 'save') saveTpl(fillTpl(m, k), nameOf(k));
  }
  const change = (el) => { if (el.dataset.bks === 'link' && el.value) { const id = el.value, k = el.dataset.k; commit((m) => { linkBlock(m, k, id); }); } };
  // правка закрытой настройки: сказать и дать выбор
  const askText = (list) => { const { m } = get(), b = blockById(m, list[0].id), n = b ? copiesOf(m, b.id).length : 0; return { name: b?.name || '', n, what: [...new Set(list.flatMap((x) => x.groups))].map((g) => BLOCK_PARTS[g].toLowerCase()).join(', ') }; };
  return { html, click, change, askText };
}
