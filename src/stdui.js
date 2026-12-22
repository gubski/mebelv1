// Окна «Стандарты мастерской», «Наборы», «Варианты», «Вставить настройки» и их строки в правой панели.
import { STD_GROUPS, PRESETS_BUILTIN, PRESET_PARTS, applyPreset, applyStd, checkStd, defaultSet, diffSets, fieldName, getSet, newStd, normSet, presetDiff, presetFrom, putSet, saveStd, sameSet, setFrom, stdState, versionOf } from './standards.js';
import { FACT_ROWS, addVariant, curName, dropVariant, facts, openVariant, renameVariant, variantList } from './compare.js';
import { COPY_PARTS, putSettings, takeSettings, targetsOf } from './setcopy.js';
import { nodeName } from './cfg.js';
import { newId } from './model.js';
import { frontSvg } from './thumb.js';
import { loadPrices, money } from './prices.js';
import { fileBlob, libAll, libDel, libPut, newEntry } from './library.js';
import { tr } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const clone = (o) => JSON.parse(JSON.stringify(o));
const today = () => new Date().toISOString().slice(0, 10);
const CLIP = 'mebel3d.setclip';

export function createStdUI(api) {
  const { get, commit, openModal, closeModal, note, download, refresh } = api;
  let list = [], entry = new Map(), clip = null; // стандарты и свои наборы из библиотеки
  try { clip = JSON.parse(localStorage.getItem(CLIP) || 'null'); } catch (e) { /* нет хранилища */ }
  const S = { tab: 'std', id: '', draft: null, a: '', b: '' };
  const stds = () => list.filter((x) => x.k === 'std'), presets = () => [...PRESETS_BUILTIN, ...list.filter((x) => x.k === 'preset')];
  const box = () => api.modal.querySelector('.stdw');

  async function load() {
    const out = [], en = new Map();
    for (const e of (await libAll()).filter((x) => x.kind === 'standard' && x.files?.[0])) {
      try { const s = checkStd(JSON.parse(await (await fileBlob(e, e.files[0])).text())); if (s) { out.push(s); en.set(s.id, e); } } catch (err) { /* файл испорчен — пропускаем */ }
    }
    list = out.sort((a, b) => a.name.localeCompare(b.name, 'ru')); entry = en;
    refresh();
  }
  async function store(s) {
    const blob = new Blob([JSON.stringify(s, null, 1)], { type: 'application/json' }), old = entry.get(s.id);
    try { await libPut({ ...(old || newEntry({ kind: 'standard', name: s.name, cat: s.k === 'std' ? 'Стандарты' : 'Наборы', files: [], size: 0 })), name: s.name, files: [{ name: 'standard.json', size: blob.size, blob }], size: blob.size }); }
    catch (err) { note(`Не сохранилось: ${err.message || err}`); return false; }
    await load(); return true;
  }
  const drop = async (s) => { const e = entry.get(s.id); if (e) await libDel(e); await load(); };

  // ---------- стандарты ----------
  const field = (f, set) => {
    const v = getSet(set, f.path);
    return `<label>${f.name}${f.opts ? '' : `, ${f.unit}`}${f.opts ? `<select data-sf="${f.path}">${v === undefined ? '<option value="" selected>—</option>' : ''}${Object.entries(f.opts).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`
      : `<input type="text" inputmode="decimal" data-sf="${f.path}" value="${v === undefined ? '' : String(v).replace('.', ',')}" placeholder="—">`}</label>`;
  };
  const diffTable = (rows, a, b) => (!rows.length ? '<p class="hint">Отличий нет.</p>' : `<div class="tw"><table class="cmp"><thead><tr><th></th><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.a)}</td><td>${esc(r.b)}</td></tr>`).join('')}</tbody></table></div>`);
  function stdHtml() {
    const { m } = get(), L = stds(), cur = L.find((x) => x.id === S.id), d = S.draft;
    const side = `<div class="std-side">${L.map((x) => `<button data-sx="pick" data-id="${esc(x.id)}" aria-pressed="${x.id === S.id}"><b>${esc(x.name)}</b><small>версия ${x.ver}${m.std?.id === x.id ? ' · у этого изделия' : ''}</small></button>`).join('') || '<p class="hint">Стандартов пока нет.</p>'}
      <button class="add" data-sx="new">Новый стандарт</button><button class="add" data-sx="from">Из этого изделия</button><button class="add" data-sx="load">Загрузить из файла…</button>
      ${L.length > 1 ? '<button class="add" data-sx="cmp">Сравнить два стандарта</button>' : ''}</div>`;
    if (S.cmp) return side + cmpHtml();
    if (!d) return `${side}<div class="std-main"><p>Стандарт хранит, как строит ваша мастерская: толщины, зазоры, крепёж, ряды отверстий, кромку, раскрой и расценки. Поставьте его на изделие — всё пересчитается.</p><p class="hint">Изделие помнит версию стандарта. Если вы измените стандарт, готовые изделия останутся прежними, пока вы сами их не обновите.</p></div>`;
    const dirty = !cur || !sameSet(normSet(d.set), cur.set) || d.name !== cur.name, on = m.std?.id === d.id;
    return `${side}<div class="std-main"><div class="std-h"><label>Название<input type="text" maxlength="80" data-sf="name" value="${esc(d.name)}"></label>
        <span class="hint">${cur ? `версия ${cur.ver}${cur.at ? ` от ${esc(cur.at)}` : ''}` : 'ещё не сохранён'}</span></div>
      ${STD_GROUPS.map((g) => `<fieldset><legend>${g.name}</legend><div class="std-f">${g.f.map((f) => field(f, d.set)).join('')}</div></fieldset>`).join('')}
      ${cur?.hist.length ? `<details class="more"><summary>Прежние версии: ${cur.hist.length}</summary><div class="more-in">${[...cur.hist].reverse().map((h) => `<div class="std-v"><b>Версия ${h.ver}</b>${h.at ? ` <small>${esc(h.at)}</small>` : ''} <button data-sx="back" data-v="${h.ver}">Вернуть эти значения</button>${m.type === 'cabinet' ? `<button data-sx="apply" data-v="${h.ver}">Поставить на изделие</button>` : ''}${diffTable(diffSets(h.set, cur.set), `Версия ${h.ver}`, `Версия ${cur.ver}`)}</div>`).join('')}</div></details>` : ''}
      <div class="std-act"><button class="${dirty ? 'pri' : ''}" data-sx="save" ${dirty ? '' : 'disabled'}>${cur ? (sameSet(normSet(d.set), cur.set) ? 'Сохранить' : `Сохранить как версию ${cur.ver + 1}`) : 'Сохранить'}</button>
        ${m.type === 'cabinet' ? `<button class="${dirty ? '' : 'pri'}" data-sx="apply" ${dirty || (on && m.std.ver === cur.ver) ? 'disabled' : ''}>Поставить на изделие</button>` : ''}
        ${cur ? '<button data-sx="copy">Копия</button><button data-sx="file">В файл</button><button class="danger" data-sx="del">Удалить</button>' : ''}</div></div>`;
  }
  // одно изделие с двумя стандартами рядом
  function cmpHtml() {
    const { m } = get(), L = stds(), A = L.find((x) => x.id === S.a) || L[0], B = L.find((x) => x.id === S.b) || L.find((x) => x !== A) || A;
    const sel = (k, v) => `<select data-sc="${k}">${L.map((x) => `<option value="${esc(x.id)}" ${x === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
    if (m.type !== 'cabinet') return '<div class="std-main"><p>Откройте шкаф или тумбу: стандарты сравниваются на открытом изделии.</p></div>';
    const M = [A, B].map((s) => { const c = clone(m); delete c.vars; applyStd(c, s); return facts(c, loadPrices()); });
    return `<div class="std-main"><h3>${esc(m.name)}</h3><p class="hint">Изделие не меняется — это расчёт. Значения, которые вы задали сами, в обоих случаях остаются вашими.</p>
      ${factsTable(M, [sel('a', A), sel('b', B)], [A, B].map((s) => `<button data-sx="apply" data-id="${esc(s.id)}">Поставить на изделие</button>`))}
      <h3>Чем отличаются</h3>${diffTable(diffSets(A.set, B.set), A.name, B.name)}</div>`;
  }
  const val = (F, k) => (k === 'size' ? F.size.join(' × ') : k === 'price' ? (F.missing ? (F.price ? `${money(F.price, F.cur)} *` : '— *') : money(F.price, F.cur)) : n1(F[k]));
  function factsTable(M, heads, acts) {
    const miss = M.some((F) => F.missing);
    return `<div class="tw"><table class="cmp facts"><thead><tr><th></th>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>
      <tr class="pic"><td></td>${M.map((F) => `<td>${frontSvg(F.b.parts, F.m.W, F.m.H, { size: 130 })}</td>`).join('')}</tr>
      ${FACT_ROWS.map(([k, t]) => { const v = M.map((F) => val(F, k)); return `<tr${new Set(v).size > 1 ? ' class="df"' : ''}><td>${t}</td>${v.map((x) => `<td>${x}</td>`).join('')}</tr>`; }).join('')}
      <tr class="act"><td></td>${acts.map((a) => `<td>${a}</td>`).join('')}</tr></tbody></table></div>${miss ? '<p class="hint">* Не для всех материалов вписана цена («Стоимость»), поэтому сумма неполная.</p>' : ''}`;
  }

  // ---------- наборы ----------
  function presetHtml() {
    const { m } = get(), P = presets();
    if (m.type !== 'cabinet') return '<div class="std-main"><p>Наборы ставятся на шкафы, тумбы и кухонные модули.</p></div>';
    return `<div class="std-main one"><p class="hint">Набор меняет сразу несколько настроек. Одна отмена возвращает всё назад.</p>
      <div class="pre-list">${P.map((p) => { const d = presetDiff(m, p), bad = d.set.length ? api.errors((c) => { applyPreset(c, p); }) : []; return `<div class="pre"><b>${esc(p.name)}</b><p class="hint">${esc(p.note || '')}</p>
        ${d.set.length ? `<details class="more"><summary>Изменит настроек: ${d.set.length}</summary><div class="more-in">${diffTable(d.set, 'Сейчас', 'Станет')}</div></details>` : '<p class="ok-t">Уже стоит</p>'}
        ${d.kept.length ? `<p class="hint">Заперто, не изменится: ${esc(d.kept.join(', '))}</p>` : ''}
        ${bad.length ? `<p class="bad-t">После применения придётся исправить: ${bad.map(esc).join(' ')}</p>` : ''}
        <div class="std-act"><button class="pri" data-sx="preset" data-id="${esc(p.id)}" ${d.set.length ? '' : 'disabled'}>Применить</button>${p.builtin ? '' : `<button data-sx="pdel" data-id="${esc(p.id)}">Удалить</button>`}</div></div>`; }).join('')}</div>
      <form class="pre-new"><h3>Свой набор из этого изделия</h3><div class="chk">${Object.entries(PRESET_PARTS).map(([k, t]) => `<label class="tog"><input type="checkbox" name="${k}" ${k === 'decor' ? '' : 'checked'}> ${t}</label>`).join('')}</div>
        <div class="row2"><input type="text" name="title" maxlength="60" placeholder="Название набора" aria-label="Название набора" required><button>Сохранить набор</button></div></form></div>`;
  }
  function draw() {
    const b = box(); if (!b) return;
    const y = b.querySelector('.std-main')?.scrollTop || 0;
    b.innerHTML = `<div class="seg" role="group">${[['std', 'Стандарты мастерской'], ['preset', 'Наборы']].map(([k, t]) => `<button data-sx="tab" data-k="${k}" aria-pressed="${S.tab === k}">${t}</button>`).join('')}</div><div class="std-body ${S.tab}">${S.tab === 'std' ? stdHtml() : presetHtml()}</div>`;
    const mn = b.querySelector('.std-main'); if (mn) mn.scrollTop = y;
    const f = b.querySelector('.pre-new'); if (f) f.onsubmit = async (e) => {
      e.preventDefault(); const parts = Object.keys(PRESET_PARTS).filter((k) => f.elements[k].checked), name = f.elements.title.value.trim();
      if (!parts.length || !name) return; const p = { k: 'preset', id: `preset-${newId()}`, name, note: parts.map((k) => PRESET_PARTS[k]).join(', '), set: presetFrom(get().m, parts) };
      if (await store(p)) { draw(); note(`Набор «${name}» сохранён.`); }
    };
  }
  const pick = (id) => { const x = stds().find((q) => q.id === id); S.id = id; S.cmp = false; S.draft = x ? { id: x.id, name: x.name, set: clone(x.set) } : null; };
  function open(tab = 'std') {
    S.tab = tab; S.cmp = false; const { m } = get(); pick(stds().some((x) => x.id === m.std?.id) ? m.std.id : stds()[0]?.id || '');
    openModal('Стандарты и наборы', '<div class="stdw"></div>'); api.modal.querySelector('.box').classList.add('wide');
    const b = box(); draw();
    b.onchange = (e) => {
      const k = e.target.dataset.sf, c = e.target.dataset.sc;
      if (c) { S[c] = e.target.value; draw(); return; }
      if (!k || !S.draft) return;
      if (k === 'name') S.draft.name = e.target.value.trim() || S.draft.name;
      else { const v = e.target.value.trim(); putSet(S.draft.set, k, e.target.tagName === 'SELECT' ? v : v === '' ? undefined : parseFloat(v.replace(',', '.'))); S.draft.set = normSet(S.draft.set); }
      draw();
    };
    b.onclick = act;
  }
  async function act(e) {
    const t = e.target.closest('[data-sx]'); if (!t) return;
    const a = t.dataset.sx, { m } = get(), cur = stds().find((x) => x.id === (t.dataset.id || S.id));
    if (a === 'tab') S.tab = t.dataset.k;
    if (a === 'pick') pick(t.dataset.id);
    if (a === 'new' || a === 'from') { S.id = ''; S.cmp = false; const x = newStd(a === 'new' ? tr('Новый стандарт') : m.name, a === 'new' ? defaultSet() : setFrom(m, loadPrices())); S.draft = { id: x.id, name: x.name, set: x.set }; }
    if (a === 'copy') { const x = newStd(`${cur.name} (${tr('копия')})`, cur.set); S.id = ''; S.draft = { id: x.id, name: x.name, set: x.set }; }
    if (a === 'cmp') S.cmp = true;
    if (a === 'back') S.draft.set = clone(versionOf(cur, +t.dataset.v));
    if (a === 'save') {
      const d = S.draft, s = cur ? saveStd(cur, d.set, { name: d.name, at: today() }) : { ...newStd(d.name, d.set, today()), id: d.id };
      if (!(await store(s))) return; pick(s.id);
      note(cur && s.ver !== cur.ver ? `Сохранена версия ${s.ver}. Готовые изделия остались на прежней.` : `Стандарт «${s.name}» сохранён.`);
    }
    if (a === 'file') download(`${cur.name}.standard.json`, JSON.stringify(cur, null, 1), 'application/json');
    if (a === 'load') {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
      i.onchange = async () => {
        let s = null; try { s = checkStd(JSON.parse(await i.files[0].text())); } catch (err) { /* не JSON */ }
        if (!s) { note('Это не файл стандарта.'); return; }
        if (list.some((x) => x.id === s.id) && !confirm(`${tr('Стандарт с таким номером уже есть. Заменить его загруженным?')} «${s.name}»`)) return;
        if (await store(s)) { if (s.k === 'std') { S.tab = 'std'; pick(s.id); } else S.tab = 'preset'; draw(); }
      };
      i.click(); return;
    }
    if (a === 'del') { if (!confirm(`${tr('Удалить стандарт')} «${cur.name}»? ${tr('Изделия с ним не изменятся.')}`)) return; await drop(cur); pick(stds()[0]?.id || ''); }
    if (a === 'apply') { closeModal(); put(cur, +t.dataset.v || cur.ver); return; }
    if (a === 'preset') { const p = presets().find((x) => x.id === t.dataset.id); closeModal(); commit((m) => { applyPreset(m, p); }); note(`Набор «${p.name}» применён.`); return; }
    if (a === 'pdel') { const p = presets().find((x) => x.id === t.dataset.id); if (confirm(`${tr('Удалить набор')} «${p.name}»?`)) await drop(p); }
    draw();
  }
  // поставить стандарт на изделие; своё не трогаем и говорим об этом
  function put(std, ver, force = false) {
    let r = null;
    if (commit((m) => { r = applyStd(m, std, { ver, force }); }, { who: 'std' }) === false || !r) return;
    note(`«${std.name}», версия ${ver}: изменено настроек ${r.set.length}.${r.kept.length ? ` Ваши значения оставлены: ${r.kept.map((p) => fieldName(p).toLowerCase()).join(', ')}.` : ''}`);
  }

  // ---------- варианты ----------
  function openVars() {
    openModal('Варианты изделия', '<div class="stdw vars"></div>'); api.modal.querySelector('.box').classList.add('wide');
    const redraw = () => {
      const { m } = get(), L = variantList(m), P = loadPrices(), M = L.map((v) => { try { return facts(v.data, P); } catch (e) { return null; } }), ok = L.filter((_, i) => M[i]);
      box().innerHTML = `<p class="hint">Варианты хранятся вместе с изделием. Меняйте размеры, фасады, наполнение, фурнитуру — остальные варианты останутся как есть.</p>
        ${factsTable(M.filter(Boolean), ok.map((v) => `<input type="text" maxlength="60" data-vn="${v.id}" value="${esc(tr(v.name))}" aria-label="Название варианта">`), ok.map((v) => (v.cur ? '<span class="ok-t">Открыт сейчас</span>' : `<button class="pri" data-vx="open" data-id="${v.id}">Открыть</button><button data-vx="del" data-id="${v.id}">Удалить</button>`)))}
        <div class="row2"><button class="${L.length > 1 ? '' : 'pri'}" data-vx="add">Новый вариант из открытого</button></div>`;
    };
    redraw(); const b = box();
    b.onchange = (e) => { if (e.target.dataset.vn !== undefined) { commit((m) => { renameVariant(m, e.target.dataset.vn, e.target.value); }); redraw(); } };
    b.onclick = (e) => {
      const t = e.target.closest('[data-vx]'); if (!t) return; const id = t.dataset.id;
      if (t.dataset.vx === 'add') { let n = ''; commit((m) => { n = addVariant(m); }); note(`Открыт «${n}». Правки меняют только его.`); redraw(); }
      if (t.dataset.vx === 'open') { api.replace((m) => openVariant(m, id)); redraw(); }
      if (t.dataset.vx === 'del' && confirm(tr('Удалить этот вариант?'))) { commit((m) => { dropVariant(m, id); }); redraw(); }
    };
  }

  // ---------- копирование настроек ----------
  const NAMES = { prod: 'изделия', sec: 'секции', comp: 'отсека', door: 'двери', drawer: 'ящика' };
  function take(node) {
    const { m } = get(), c = takeSettings(m, node, node ? nodeName(node) : m.name); if (!c) return;
    clip = { ...c, pid: m.pid || '', from: m.name, node }; try { localStorage.setItem(CLIP, JSON.stringify(clip)); } catch (e) { /* только в памяти */ }
    note(`Настройки скопированы: ${node ? nodeName(node) : m.name}. Выберите, куда вставить, и нажмите «Вставить настройки».`); refresh();
  }
  function openPaste(node) {
    const { m, built } = get(), T = targetsOf(m, built, clip), parts = COPY_PARTS[clip.level], self = clip.pid === (m.pid || '') ? clip.node : null;
    const off = new Set(['size']), have = Object.keys(parts).filter((k) => clip.g[k] && (typeof clip.g[k] !== 'object' || Object.keys(clip.g[k]).length || ['own', 'door'].includes(k)));
    openModal('Вставить настройки', `<form class="stdw paste"><p>Из: <b>${esc(clip.from)}${clip.node ? ` › ${esc(nodeName(clip.node))}` : ''}</b></p>
      <fieldset><legend>Что вставить</legend><div class="chk">${have.map((k) => `<label class="tog"><input type="checkbox" name="p" value="${k}" ${off.has(k) ? '' : 'checked'}> ${parts[k]}</label>`).join('')}</div></fieldset>
      ${clip.level === 'prod' ? '' : `<fieldset><legend>Куда</legend><div class="chk">${T.map((k) => `<label class="tog"><input type="checkbox" name="t" value="${k}" ${k === node && k !== self ? 'checked' : ''} ${k === self ? 'disabled' : ''}> ${esc(nodeName(k))}${k === self ? ' <small>источник</small>' : ''}</label>`).join('')}</div><button type="button" data-all="1">Все такие же</button></fieldset>`}
      <p class="paste-n" aria-live="polite"></p><div class="row2"><button type="button" data-act="close">Отмена</button><button class="pri">Вставить</button></div></form>`);
    const f = box(), pick = (n) => [...f.querySelectorAll(`[name=${n}]:checked`)].map((i) => i.value), keys = () => (clip.level === 'prod' ? [''] : pick('t'));
    const count = () => {
      const ks = keys(), ps = pick('p'), c = clone(m); let t = '';
      if (ks.length && ps.length) { try { putSettings(c, clip, ks, ps, newId); const d = api.changed(c); t = `Изменится деталей: ${d}. Мест: ${ks.length}.`; } catch (e) { t = String(e.message || e); } }
      f.querySelector('.paste-n').textContent = t || 'Выберите, что и куда вставить.'; f.querySelector('.pri').disabled = !ks.length || !ps.length;
    };
    f.onchange = count; count();
    f.onclick = (e) => { if (e.target.dataset.all) { f.querySelectorAll('[name=t]:not(:disabled)').forEach((i) => { i.checked = true; }); count(); } };
    f.onsubmit = (e) => { e.preventDefault(); const ks = keys(), ps = pick('p'); let r = null; closeModal(); if (commit((m) => { r = putSettings(m, clip, ks, ps, newId); }) !== false && r) note(`Настройки вставлены, мест: ${r.n}.${r.kept ? ` Запертые значения не тронуты: ${r.kept}.` : ''}`); };
  }

  // ---------- строки правой панели ----------
  const copyRow = (node) => { const { m, built } = get(); if (m.type !== 'cabinet') return ''; const c = takeSettings(m, node); if (!c) return '';
    const can = clip && clip.kind === c.kind; return `<div class="row2 cp-row"><button data-std="take" data-n="${node}" title="Наполнение, фурнитура, исключения, цвета — выберете при вставке">Скопировать настройки ${NAMES[c.kind]}</button>${can ? `<button data-std="paste" data-n="${node}">Вставить настройки…</button>` : ''}</div>`; };
  function prodRow() {
    const { m } = get(); if (m.type !== 'cabinet') return '';
    const s = stdState(m, stds()), nv = 1 + (m.vars?.length || 0);
    return `<div class="std-card"><button data-std="open" title="Толщины, зазоры, крепёж, кромка, раскрой — так, как принято в вашей мастерской"><small>Стандарт мастерской</small><b>${s ? `${esc(s.name)} · версия ${s.ver}` : 'Не выбран'}</b></button>
      <button data-std="preset"><small>Набор настроек</small><b>Бюджет, премиум…</b></button><button data-std="vars"><small>Варианты</small><b>${nv > 1 ? `${esc(curName(m))} · всего ${nv}` : 'Сравнить варианты'}</b></button></div>
      ${s?.old ? `<div class="std-new"><span>Вышла версия ${s.last} стандарта «${esc(s.name)}». Изделие сделано по версии ${s.ver}.</span><button data-std="up">Обновить</button></div>` : ''}`;
  }
  function click(t) {
    const a = t.dataset.std; if (!a) return false;
    if (a === 'open') open('std'); if (a === 'preset') open('preset'); if (a === 'vars') openVars();
    if (a === 'up') { const s = stds().find((x) => x.id === get().m.std?.id); if (s) put(s, s.ver); }
    if (a === 'take') take(t.dataset.n); if (a === 'paste') openPaste(t.dataset.n);
    return true;
  }
  return { load, open, openVars, prodRow, copyRow, click, list: () => list };
}
