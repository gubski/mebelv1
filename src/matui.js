// Материалы в интерфейсе: из чего деталь (ЛДСП, фанера, стекло…), свои материалы мастерской, «заменить A на B»,
// и перетаскивание образца на деталь в 3D или на строку в «Составе».
import { SURF, normSurf, MAT_KINDS, loadMats, saveMats, normMat, priceKey, setMaterial, usedMaterials, replaceMaterial } from './materials.js';
import { LIB_TEX_NAMES } from './model.js';
import { loadPrices, savePrices } from './prices.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');

export function createMatUI({ get, commit, commitAll, note, openModal, closeModal, modal, finishPicker, swOf, nameOf, decorPal, addImage, setThick, refresh }) {
  let mine = loadMats(), rep = null, form = null;
  const all = (m) => [...mine, ...Object.values(m.myMats || {}).filter((x) => !mine.some((y) => y.id === x.id))];

  // at — '@body' / '@front' / '@top' или 'sel' (выбранные детали)
  function kindsHtml(at) {
    const { m, built, sel } = get(), role = at[0] === '@' ? at.slice(1) : null;
    const ps = role ? null : built.parts.filter((p) => sel.includes(p.key) && !['back', 'trim', 'glass'].includes(p.mat));
    if (ps && !ps.length) return '';
    const cur = role ? m.mk?.[at] || 'chip' : ps.every((p) => (p.mk || 'chip') === (ps[0].mk || 'chip')) ? ps[0].mk || 'chip' : '';
    const own = all(m);
    return `<div class="mk"><span class="cap">Из чего</span><div class="mk-row" role="group" aria-label="Из чего сделано">
      ${Object.entries(MAT_KINDS).map(([k, v]) => `<button data-mk="${k}" data-at="${esc(at)}" aria-pressed="${cur === k}" title="${esc(v.note)}">${v.name}</button>`).join('')}
      ${own.map((x) => `<span class="mk-own"><button data-mk="${esc(x.id)}" data-at="${esc(at)}" aria-pressed="${cur === x.id}" title="${esc(`${MAT_KINDS[x.kind].name}, ${x.T} мм${MAT_KINDS[x.kind].order ? '' : `, лист ${x.L} × ${x.W}`}`)}"><i style="background:${swOf(x.fin)}"></i>${esc(x.name)}</button><button class="mk-ed" data-mk-act="edit" data-id="${esc(x.id)}" aria-label="Изменить материал">✎</button></span>`).join('')}
      <button class="mk-add" data-mk-act="new" data-at="${esc(at)}">+ Свой материал</button></div></div>`;
  }
  function apply(at, id) {
    const { sel, built } = get(), own = all(get().m).find((x) => x.id === id);
    if (at[0] === '@') { commit((m) => { setMaterial(m, at, id, { mine: all(m) }); }); return; }
    const ps = built.parts.filter((p) => sel.includes(p.key) && !['back', 'trim', 'glass'].includes(p.mat));
    commit((m) => {
      for (const p of ps) {
        const roleOwn = m.mk?.[`@${p.mat}`];
        setMaterial(m, p.key, id === 'chip' && !roleOwn ? '' : id, { mine: all(m) });
        if (id === 'chip' && /\|(wood|oak|metal)$/.test(m.paint[p.key] || '')) delete m.paint[p.key];
      }
      if (own?.T) setThick(m, ps, own.T);
    });
  }

  // ---------- свой материал ----------
  const field = (l, k, v, o = '') => `<label>${l}<input name="${k}" value="${esc(v)}" ${o || 'inputmode="decimal"'} autocomplete="off"></label>`;
  function openForm(id = null, at = null) {
    const x = id ? all(get().m).find((q) => q.id === id) : null;
    form = { id: x?.id || null, at, fin: x?.fin || 'white', file: null, data: {}, kind: x?.kind || 'chip' };
    const pr = x ? loadPrices().items[priceKey(x)] ?? x.price : '';
    form.data = { name: x?.name || '', T: x?.T ?? 18, L: x?.L ?? 2800, W: x?.W ?? 2070, price: pr ?? '', tw: '', th: '', ...Object.fromEntries(Object.keys(SURF).map((k) => [k, x?.[k] ?? ''])) };
    drawForm();
  }
  function grab() { const f = modal.querySelector('#matform'); if (f) for (const [k, v] of new FormData(f)) if (typeof v === 'string') { if (k === 'kind') form.kind = v; else form.data[k] = v; } }
  function drawForm() {
    const d = form.data, ord = MAT_KINDS[form.kind].order, cur = loadPrices().cur, libs = Object.entries(LIB_TEX_NAMES);
    openModal(form.id ? 'Свой материал' : 'Новый материал', `<form id="matform" class="mat-form">
      ${field('Название', 'name', d.name, 'maxlength="60" required placeholder="Например: Дуб сонома, 18 мм"')}
      <label>Из чего<select name="kind">${Object.entries(MAT_KINDS).map(([k, v]) => `<option value="${k}" ${form.kind === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
      <div class="mf-3">${field('Толщина, мм', 'T', d.T)}${ord ? '' : field('Лист: длина, мм', 'L', d.L) + field('Лист: ширина, мм', 'W', d.W)}${field(`Цена за ${ord ? 'м²' : 'лист'}, ${esc(cur)}`, 'price', d.price, 'inputmode="decimal" placeholder="не указана"')}</div>
      <div class="mf-look"><span class="ins-sw" style="background:${form.file ? `center/cover url(${form.file.url})` : swOf(form.fin)}"></span><div><b>${form.file ? esc(form.file.name) : esc(nameOf(form.fin))}</b>
        <span class="mf-btns"><button type="button" data-mk-act="photo">Фото текстуры…</button>${libs.length ? `<select data-mk-lib aria-label="Из моих текстур"><option value="">Из «Загрузок»…</option>${libs.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select>` : ''}</span><input type="file" accept="image/jpeg,image/png,image/webp" hidden data-mk-file></div></div>
      ${form.file ? `<div class="mf-3">${field('Фото показывает: ширина, мм', 'tw', d.tw || form.file.tile[0])}${field('высота, мм', 'th', d.th || form.file.tile[1])}</div><p class="hint">По этим размерам рисунок ляжет на детали в настоящем масштабе.</p>` : decorPal(form.fin.split('|')[0], (k) => `type="button" data-mk-act="fin" data-c="${k}"`)}
      <details class="more" ${Object.keys(normSurf(d)).length ? 'open' : ''}><summary>Поверхность: блеск, отражение, прозрачность</summary><div class="more-in mf-surf">${Object.entries(SURF).map(([k, [l, t]]) => `<label title="${t}"><span>${l}</span><input type="range" min="0" max="${k === 'clear' ? 95 : 100}" data-sf="${k}" value="${d[k] === '' ? 50 : d[k]}" class="${d[k] === '' ? 'auto' : ''}" aria-label="${l}, ползунок"><input name="${k}" type="number" min="0" max="${k === 'clear' ? 95 : 100}" value="${d[k]}" placeholder="авто" aria-label="${l}"></label>`).join('')}<p class="hint">Пустое поле — как у выбранной текстуры. Видно в 3D с включённым «Реалистично» и на «Фото».</p></div></details>
      <p class="hint" data-mk-err></p>
      <div class="row2">${form.id && mine.some((q) => q.id === form.id) ? '<button type="button" data-mk-act="del">Удалить</button>' : '<button type="button" data-act="close">Отмена</button>'}<button class="pri">${form.id ? 'Сохранить' : form.at ? 'Сохранить и поставить' : 'Сохранить'}</button></div></form>`);
    const f = modal.querySelector('#matform');
    f.onsubmit = (e) => { e.preventDefault(); saveForm(); };
    f.oninput = (e) => { const k = e.target.dataset.sf || (SURF[e.target.name] ? e.target.name : null); if (!k) return; const a = f.querySelector(`[data-sf=${k}]`), b = f.querySelector(`[name=${k}]`); if (e.target === a) b.value = a.value; else if (b.value !== '') a.value = b.value; a.classList.toggle('auto', b.value === ''); };
    f.onchange = async (e) => {
      const t = e.target; grab();
      if (t.name === 'kind') drawForm();
      if (t.dataset.mkLib !== undefined && t.value) { form.fin = `#ffffff|${t.value}`; form.file = null; drawForm(); }
      if (t.dataset.mkFile !== undefined && t.files[0]) {
        const file = t.files[0];
        try { const q = await addImage(file, true); form.file = { name: file.name, blob: file, url: q.thumb, tile: q.tile }; drawForm(); } catch (err) { modal.querySelector('[data-mk-err]').textContent = `Не получилось прочитать картинку: ${err.message || err}`; }
      }
    };
  }
  async function saveForm() {
    grab();
    const d = form.data, bad = (t) => { modal.querySelector('[data-mk-err]').textContent = t; };
    const num = (v) => +String(v).replace(/\s/g, '').replace(',', '.');
    if (!(num(d.T) >= 1 && num(d.T) <= 100)) return bad('Толщина — от 1 до 100 мм.');
    if (!MAT_KINDS[form.kind].order && !(num(d.L) >= 200 && num(d.W) >= 100)) return bad('Проверьте размер листа.');
    if (d.price !== '' && !(num(d.price) >= 0)) return bad('Цена — число.');
    if (form.file) {
      const tile = [num(d.tw), num(d.th)]; if (!(tile[0] >= 10 && tile[1] >= 10)) return bad('Размер фото — не меньше 10 мм.');
      form.fin = `#ffffff|lib:${(await addImage(form.file.blob, false, { name: d.name, tile })).id}`;
    }
    const x = normMat({ ...d, id: form.id, kind: form.kind, fin: form.fin }), at = form.at, id0 = form.id;
    if (!x) return bad('Назовите материал.');
    const i = mine.findIndex((q) => q.id === x.id); if (i < 0) mine.push(x); else mine[i] = x;
    saveMats(mine);
    const p = loadPrices(); if (d.price === '') delete p.items[priceKey(x)]; else p.items[priceKey(x)] = num(d.price); savePrices(p);
    closeModal(); form = null;
    if (at) apply(at, x.id);
    else if (id0 && get().m.myMats?.[id0]) commit((m) => {
      m.myMats[id0] = { ...x };
      for (const [k, v] of Object.entries(m.mk || {})) if (v === id0) setMaterial(m, k, id0, { mine: [x] });
    });
    note(`Материал «${x.name}» сохранён.`);
  }

  // ---------- заменить A на B ----------
  function openReplace(from = null) {
    const { room } = get();
    rep = { from, fin: null, mk: '', all: !!room }; drawReplace();
  }
  const scopeParts = () => { const g = get(); return rep.all && g.room ? g.room.parts : g.built.parts; };
  function drawReplace() {
    const g = get(), used = usedMaterials(scopeParts());
    if (!used.some((u) => u.id === rep.from)) rep.from = used[0]?.id || null;
    const u = used.find((x) => x.id === rep.from), fin = rep.fin || u?.decor || 'white', own = all(g.m);
    const y = modal.querySelector('.box')?.scrollTop || 0;
    openModal('Заменить материал', `<div class="rep">
      ${g.room ? `<div class="seg" role="group" aria-label="Где заменить"><button data-mk-act="rep-all" data-v="1" aria-pressed="${rep.all}">Всё помещение</button><button data-mk-act="rep-all" data-v="" aria-pressed="${!rep.all}" ${g.editing ? '' : 'disabled'}>Этот модуль</button></div>` : ''}
      <span class="cap">Что заменить</span><div class="rep-list" role="radiogroup">${used.map((x) => `<button role="radio" aria-checked="${x.id === rep.from}" data-mk-act="rep-from" data-id="${esc(x.id)}"><span class="ins-sw" style="background:${x.color}"></span><span><b>${esc(x.name || 'Белый')}</b><small>${x.n} дет. · ${n1(x.area)} м²</small></span></button>`).join('')}</div>
      <span class="cap">На что</span>
      <label>Из чего<select data-mk-rep="mk"><option value="">Не менять</option>${Object.entries(MAT_KINDS).map(([k, v]) => `<option value="${k}" ${rep.mk === k ? 'selected' : ''}>${v.name}</option>`).join('')}${own.map((x) => `<option value="${esc(x.id)}" ${rep.mk === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <div class="rep-to"><span class="ins-sw" style="background:${swOf(fin)}"></span><b>${rep.fin ? esc(nameOf(rep.fin)) : 'Цвет не меняется — выберите новый ниже'}</b></div>
      ${finishPicker('rep', fin)}
      <div class="row2"><button data-act="close">Отмена</button><button class="pri" data-mk-act="rep-go" ${u && (rep.fin || rep.mk) ? '' : 'disabled'}>Заменить у ${u?.n || 0} дет.</button></div></div>`);
    const b = modal.querySelector('.box'); if (b) b.scrollTop = y;
    modal.querySelector('[data-mk-rep]').onchange = (e) => { rep.mk = e.target.value; const d = own.find((x) => x.id === rep.mk) || MAT_KINDS[rep.mk]; if (d?.fin) rep.fin = d.fin; drawReplace(); };
  }
  function goReplace() {
    const g = get(), to = { fin: rep.fin, ...(rep.mk ? { mk: rep.mk === 'chip' ? '' : rep.mk } : {}) }, from = rep.from;
    let n = 0;
    if (rep.all && g.room) n = commitAll((m, parts) => replaceMaterial(m, parts, from, to, { mine: all(m) }));
    else commit((m) => { n = replaceMaterial(m, g.built.parts, from, to, { mine: all(m) }); });
    closeModal(); rep = null; note(`Заменено: ${n} дет.`);
  }

  function click(t) {
    if (t.dataset.mk) { apply(t.dataset.at, t.dataset.mk); return true; }
    const a = t.dataset.mkAct; if (!a) return false;
    if (a === 'new') openForm(null, t.dataset.at);
    if (a === 'edit') openForm(t.dataset.id);
    if (a === 'photo') modal.querySelector('[data-mk-file]').click();
    if (a === 'fin') { grab(); form.fin = t.dataset.c; form.file = null; drawForm(); }
    if (a === 'del' && confirm('Удалить материал из списка? На деталях, где он стоит, он останется.')) { mine = mine.filter((x) => x.id !== form.id); saveMats(mine); closeModal(); note('Материал удалён из списка.'); refresh(); }
    if (a === 'replace') openReplace(t.dataset.id || null);
    if (a === 'rep-from') { rep.from = t.dataset.id; drawReplace(); }
    if (a === 'rep-all') { rep.all = !!t.dataset.v; drawReplace(); }
    if (a === 'rep-go') goReplace();
    return true;
  }
  return { kindsHtml, click, openReplace, openForm, all: () => all(get().m), rep: () => rep?.fin, from: () => rep?.from || '', setRep(v) { if (rep) { rep.fin = v; drawReplace(); } }, redraw() { if (rep) drawReplace(); } };
}

// ---------- перетащить образец на деталь ----------
// valueOf(el) → { fin } | { mk } | null; partAt(x, y) → ключ детали под курсором; onHover(ключ|null); onDrop(ключ, значение, { all })
export function bindSwatchDrag({ valueOf, partAt, onHover, onDrop, look }) {
  let d = null, block = false;
  addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const el = e.target.closest('button'), v = el && valueOf(el); if (!v) return;
    d = { el, v, x: e.clientX, y: e.clientY, g: null, key: null };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!d) return;
    if (!d.g) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.g = document.createElement('div'); d.g.className = 'sw-ghost'; d.g.style.background = look(d.v, d.el); document.body.append(d.g); document.body.classList.add('sw-drag');
    }
    e.preventDefault();
    d.g.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    const k = partAt(e.clientX, e.clientY);
    if (k !== d.key) { d.key = k; onHover(k); }
  }, true);
  const end = (e, ok) => {
    if (!d) return;
    const q = d; d = null; if (!q.g) return;
    q.g.remove(); document.body.classList.remove('sw-drag'); onHover(null);
    block = true; setTimeout(() => { block = false; }, 0);
    if (ok && q.key) onDrop(q.key, q.v, { all: e.altKey });
  };
  addEventListener('pointerup', (e) => end(e, true), true);
  addEventListener('pointercancel', (e) => end(e, false), true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && d?.g) { e.stopPropagation(); end(e, false); } }, true);
  addEventListener('click', (e) => { if (block) { e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener('dragstart', (e) => { if (d) e.preventDefault(); }, true);
}
