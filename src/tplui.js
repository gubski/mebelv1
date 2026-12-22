// Окно «Мои шаблоны»: сохранить, найти, поставить, переименовать, удалить.
import { TPL_KINDS, checkTpl, opsSvg, tplParts } from './templates.js';
import { frontSvg } from './thumb.js';
import { libAll, libPut, libDel, newEntry, fileBlob } from './library.js';
import { tr } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createTemplates(api) {
  const { openModal, closeModal, note, onUse, onChanged } = api;
  let list = [], asked = null, st = { q: '', kinds: null };
  const pics = new Map();
  async function load() {
    const out = [];
    for (const e of (await libAll()).filter((x) => x.kind === 'template' && x.files?.[0])) {
      try { const t = JSON.parse(await (await fileBlob(e, e.files[0])).text()); if (checkTpl(t)) out.push({ e, t }); } catch (err) { /* файл испорчен — пропускаем */ }
    }
    list = out.sort((a, b) => String(b.e.id).localeCompare(String(a.e.id)));
    onChanged?.();
  }
  const pic = (x) => {
    if (!pics.has(x.e.id)) { let v; try { const p = tplParts(x.t); v = { svg: x.t.kind === 'ops' ? opsSvg(x.t) : frontSvg(p.parts, p.W, p.H, { size: 110 }), size: `${p.W} × ${p.H} × ${p.D}` }; } catch (err) { v = { svg: '', size: '' }; } pics.set(x.e.id, v); }
    return pics.get(x.e.id);
  };
  // спросить имя и сохранить
  function askSave(t, name) {
    if (!t) { note('Из этих деталей шаблон не сделать: гнутые и фигурные тела пока не копируются.'); return; }
    asked = t;
    openModal('Сохранить шаблон', `<form class="tplform"><p class="hint">${t.kind === 'ops' ? 'Все отверстия, вырезы и фурнитура этой детали. Потом их можно поставить на любую другую деталь.' : `${TPL_KINDS[t.kind]} со всеми размерами, материалами, отверстиями и фурнитурой. Потом её можно поставить в любой проект.`}</p>
      <label>Название<input name="name" type="text" maxlength="80" value="${esc(name)}" required></label>
      <div class="row2"><button type="button" data-act="close">Отмена</button><button class="pri">Сохранить</button></div></form>`);
    const f = api.modal.querySelector('.tplform'); f.name.select();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const n = f.elements.name.value.trim(); if (!n) return;
      const blob = new Blob([JSON.stringify(asked)], { type: 'application/json' });
      try { await libPut(newEntry({ kind: 'template', name: n, cat: TPL_KINDS[asked.kind], files: [{ name: 'template.json', size: blob.size, blob }], size: blob.size })); } catch (err) { note(`Шаблон не сохранился: ${err.message}`); return; }
      closeModal(); await load(); note(`Шаблон «${n}» сохранён.`);
    };
  }
  const shown = () => list.filter((x) => (!st.kinds || st.kinds.includes(x.t.kind)) && (!st.q || x.e.name.toLowerCase().includes(st.q.toLowerCase())));
  const cards = () => {
    const l = shown();
    return l.length ? `<div class="cat-grid tpl-grid">${l.map((x) => { const p = pic(x); return `<div class="tpl"><button class="cat-card" data-tpl="use" data-id="${esc(x.e.id)}" title="${x.t.kind === 'piece' ? 'Открыть как новое изделие' : x.t.kind === 'ops' ? 'Поставить на выбранные детали' : x.t.kind === 'fill' ? 'Поставить в выбранный отсек или секцию' : 'Поставить в изделие'}"><span class="cat-pic">${p.svg}</span><b>${esc(x.e.name)}</b><span>${TPL_KINDS[x.t.kind]} · ${p.size}</span></button>
      <span class="tpl-act"><button data-tpl="name" data-id="${esc(x.e.id)}">Переименовать</button><button data-tpl="del" data-id="${esc(x.e.id)}">Удалить</button></span></div>`; }).join('')}</div>`
      : `<p class="hint">${st.q ? 'Ничего не найдено.' : 'Своих шаблонов пока нет. Выберите изделие, секцию или детали и нажмите «Сохранить как шаблон».'}</p>`;
  };
  // kinds — какие показывать (null — все)
  function open(kinds = null) {
    st = { q: '', kinds };
    openModal('Мои шаблоны', `<div class="tpls"><input type="search" data-tpl-q placeholder="Найти шаблон" aria-label="Найти шаблон"><div class="tpl-list">${cards()}</div></div>`);
    const box = api.modal.querySelector('.tpls'), redraw = () => { box.querySelector('.tpl-list').innerHTML = cards(); };
    box.oninput = (e) => { if (e.target.dataset.tplQ !== undefined) { st.q = e.target.value.trim(); redraw(); } };
    box.onclick = async (e) => {
      const b = e.target.closest('[data-tpl]'); if (!b) return;
      const x = list.find((q) => q.e.id === b.dataset.id); if (!x) return;
      if (b.dataset.tpl === 'use') { closeModal(); onUse(x.t, x.e.name); }
      if (b.dataset.tpl === 'del' && confirm(`${tr('Удалить шаблон')} «${x.e.name}»?`)) { await libDel(x.e); await load(); redraw(); }
      if (b.dataset.tpl === 'name') {
        const h = b.closest('.tpl').querySelector('.cat-card b'), i = document.createElement('input');
        i.type = 'text'; i.value = x.e.name; i.className = 'tpl-name'; h.closest('.cat-card').after(i); i.focus(); i.select();
        let done = false;
        const save = async (ok) => { if (done) return; done = true; const n = i.value.trim(); if (ok && n && n !== x.e.name) { x.e.name = n; await libPut(x.e); onChanged?.(); } redraw(); };
        i.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') save(true); if (ev.key === 'Escape') save(false); };
        i.onblur = () => save(true);
      }
    };
  }
  return { svg: (t) => { try { const p = tplParts(t); return frontSvg(p.parts, p.W, p.H, { size: 110 }); } catch (e) { return ''; } }, load, open, askSave, list: () => list, pic, byId: (id) => list.find((x) => x.e.id === id) };
}
