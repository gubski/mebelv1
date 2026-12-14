// Вкладка «Загрузки»: «Свои» (Home) — что знает сама программа; «Из сети» (Rest) — модели и текстуры,
// которые пользователь скачал (BIMobject и т. п.) и положил сюда. Хранятся на этом компьютере.
import { PRODUCTS, CATEGORIES, DECORS, TEXTURES, BASE_DECORS, BRAND_DECORS, decorCodeIn } from './model.js';
import { HW_INFO } from './hardware.js';
import { texMeta, LIB_CATS, SOURCES, MODEL_EXT, AUX_EXT, IMG_EXT, UNITS, classify, niceName, guessCat, newEntry, filterLib, libAll, libPut, libDel, fmtSize, fileBlob, libIsFolder, libRoot, libOpen, libChoose } from './library.js';
import { inspectModel, modelThumb, imageInfo } from './libload.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;

export function createLibrary(host, { onNew, onToRoom, onTexture, onChanged, swatch, hasRoom }) {
  const st = { side: 'rest', q: '', cat: '', kind: '', sel: null, busy: '', err: '' };
  let list = [], root = '', bad = [];
  // загрузка; в настольной версии — заодно описываем то, что положили в папку руками
  async function load() {
    try { list = await libAll(); } catch (err) { list = []; st.err = `Библиотека не открылась: ${err.message || err}`; }
    try { if (libIsFolder()) { root = await libRoot(); await adoptFresh(); } } catch (err) { st.err = String(err.message || err); }
    st.busy = '';
    onChanged(list); render();
  }
  async function adoptFresh() {
    bad = [];
    for (const e of list.filter((x) => x.fresh)) {
      const label = e.dir || e.loose, cl = classify(e.files);
      try {
        st.busy = `Новое в папке: ${label}…`; render();
        if (!cl.kind) throw new Error(cl.why);
        const size = e.files.reduce((a, f) => a + (f.size || 0), 0);
        let ne;
        if (cl.kind === 'model') {
          const r = await inspectModel(e);
          ne = newEntry({ kind: 'model', name: niceName(label), cat: guessCat(`${label} ${cl.main}`), size, dims: r.dims, unit: r.unit, thumb: modelThumb(r.obj) });
        } else if (e.dir && e.files.length > 1) {
          // папка с набором картинок (например, «Egger Wood_Texture Images»): каждая — своя запись в своей папке
          let i = 0;
          for (const f of e.files) {
            st.busy = `Набор картинок «${label}»: ${++i} из ${e.files.length}…`; render();
            try {
              const im = await imageInfo(await fileBlob(e, f)), tm = texMeta(f.name, im.w, im.h);
              const pe = newEntry({ kind: 'texture', name: tm.name, cat: tm.cat, size: f.size || 0, thumb: im.thumb, tile: tm.tile, src: tm.src, avg: im.avg, files: [{ name: f.name, size: f.size }], loose: `${e.dir}/${f.name}`, fresh: true });
              delete f.blob;
              await libPut(pe); list.push(pe);
            } catch (err) { bad.push({ label: `${label}/${f.name}`, why: err.message || String(err) }); }
          }
          list = list.filter((x) => x !== e);
          continue;
        } else {
          const f0 = e.files.find((f) => f.name === cl.main), im = await imageInfo(await fileBlob(e, f0)), tm = texMeta(f0.name, im.w, im.h);
          ne = newEntry({ kind: 'texture', name: e.dir ? niceName(label) : tm.name, cat: tm.cat, size, thumb: im.thumb, tile: tm.tile, src: tm.src, avg: im.avg });
          if (e.files[0] !== f0) e.files = [f0, ...e.files.filter((f) => f !== f0)];
        }
        Object.assign(ne, { files: e.files, dir: e.dir, loose: e.loose, fresh: true });
        await libPut(ne);
        list[list.indexOf(e)] = ne;
      } catch (err) { bad.push({ label, why: err.message || String(err) }); list = list.filter((x) => x !== e); }
    }
    st.busy = '';
  }
  const ready = load();
  const cur = () => list.find((e) => e.id === st.sel) || null;

  // ---------- «Свои» ----------
  function homeHtml() {
    const prods = CATEGORIES.map((c) => [c, Object.entries(PRODUCTS).filter(([, p]) => p.cat === c)]).filter(([, l]) => l.length);
    return `<div class="lib-home">
      <p class="hint">Это данные самой программы: изделия собираются по правилам, декоры и фурнитура считаются в спецификации. Работают без интернета.</p>
      <h3>Изделия <small>${Object.keys(PRODUCTS).length}</small></h3>
      ${prods.map(([c, l]) => `<h4>${esc(c)}</h4><div class="lib-grid">${l.map(([k, p]) => `<button class="lib-card" data-lnew="${k}" title="Создать «${esc(p.name)}»"><span class="lib-ic">▦</span><b>${esc(p.name)}</b><span>Создать</span></button>`).join('')}</div>`).join('')}
      <h3>Декоры <small>${BASE_DECORS.length} цветов × ${Object.keys(TEXTURES).length - 1} текстур</small></h3>
      <div class="lib-dec">${BASE_DECORS.map((k) => DECORS[k]).map((d) => `<span class="lib-sw" style="background:${d.color}" title="${esc(d.name)}"></span><span class="lib-dn">${esc(d.name)}</span>`).join('')}</div>
      <h3>Декоры EGGER <small>${BRAND_DECORS.length} с кодами, к каждому — пол того же рисунка</small></h3>
      <p class="hint">Цвет и рисунок — приблизительные (по буклету). Чтобы был настоящий вид, скачайте фото декора с egger.com и бросьте его в «Из сети»: если в имени файла есть код (например, H3157), фото само станет текстурой этого декора (отмечен точкой ●).</p>
      <div class="lib-dec">${BRAND_DECORS.map((k) => DECORS[k]).map((d) => `<span class="lib-sw" style="background:${d.sw || d.color}" title="${esc(d.name)}"></span><span class="lib-dn">${esc(d.name)}${d.lib ? ' ●' : ''}</span>`).join('')}</div>
      <div class="lib-dec">${Object.entries(TEXTURES).filter(([k]) => k !== 'none').map(([k, n]) => `<img class="lib-sw" src="${swatch(k, '#d8bf96')}" alt=""><span class="lib-dn">${esc(n)}</span>`).join('')}</div>
      <h3>Фурнитура <small>${HW_INFO.length} видов со справкой</small></h3>
      <table class="lib-hw"><tbody>${HW_INFO.map(([n, i]) => `<tr><td><b>${esc(n)}</b></td><td>${esc(i.what)}</td><td class="nt">${esc(i.size)}</td></tr>`).join('')}</tbody></table>
    </div>`;
  }

  // ---------- «Из сети» ----------
  function card(e) {
    const info = e.kind === 'model' ? (e.dims ? `${R(e.dims[0])} × ${R(e.dims[1])} × ${R(e.dims[2])} мм` : '') : `кусок ${R(e.tile[0])} × ${R(e.tile[1])} мм`;
    return `<button class="lib-card lib-it ${st.sel === e.id ? 'on' : ''}" data-lsel="${e.id}">
      ${e.thumb ? `<img src="${e.thumb}" alt="">` : '<span class="lib-ic">?</span>'}
      <b>${esc(e.name)}</b><span>${e.kind === 'model' ? 'Модель' : 'Текстура'} · ${esc(e.cat)}</span><span class="nt">${esc(info)}</span></button>`;
  }
  function inspector(e) {
    if (!e) return `<div class="lib-ins hint">Выберите модель или текстуру — здесь можно поправить название, размеры и источник, поставить в помещение или на мебель.</div>`;
    const f = (k, label, ph = '') => `<label>${label}<input data-lf="${k}" value="${esc(e[k])}" placeholder="${esc(ph)}"></label>`;
    return `<div class="lib-ins">
      ${e.thumb ? `<img class="lib-big" src="${e.thumb}" alt="">` : ''}
      ${f('name', 'Название')}
      <label>Раздел<select data-lf="cat">${LIB_CATS.map((c) => `<option ${c === e.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      ${f('maker', 'Производитель', 'например, Egger или IKEA')}
      ${f('source', 'Откуда (ссылка)', 'https://www.bimobject.com/…')}
      ${f('license', 'Условия использования', 'например: только в своих проектах')}
      ${e.kind === 'model' ? `
        <label>Единицы в файле<select data-lf="unit">${Object.entries(UNITS).map(([k, n]) => `<option value="${k}" ${+k === +e.unit ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="lib-turn">Повернуть: <button data-lrot="rx" title="Модель лежит на боку — поставить">↻ лёжа / стоя</button><button data-lrot="ry" title="Развернуть лицом к себе">↻ вокруг</button></div>
        <p class="hint">Габариты: <b>${e.dims ? `${R(e.dims[0])} × ${R(e.dims[1])} × ${R(e.dims[2])} мм` : '—'}</b> (ширина × высота × глубина). Если модель «лежит» или размер в 10 раз не тот — поправьте единицы и поворот.</p>
        <button class="primary" data-lact="room">В помещение</button>`
      : `
        <div class="lib-row"><label>Кусок на картинке: ширина, мм<input type="number" min="10" data-lt="0" value="${R(e.tile[0])}"></label><label>высота, мм<input type="number" min="10" data-lt="1" value="${R(e.tile[1])}"></label></div>
        <p class="hint">Укажите, сколько миллиметров настоящего материала на картинке — тогда рисунок на мебели будет в натуральную величину. Волокна идут вдоль высоты картинки.</p>
        ${(() => { const c = decorCodeIn(e.name) || e.files.map((f) => decorCodeIn(f.name)).find(Boolean); return c ? `<p class="hint">Это фото декора <b>${esc(DECORS[c]?.name || c)}</b>: ${/^[UW]/.test(c) ? 'однотонный — из фото берётся только цвет' : 'оно само используется, когда выбран этот декор'}. Декор — в палитре «EGGER».</p>` : '<p class="hint">Совет: если это декор EGGER, впишите его код в название (например, «H3157») — фото привяжется к декору.</p>'; })()}
        <div class="lib-row"><button class="primary" data-lact="body">На корпус</button><button class="primary" data-lact="front">На фасады</button></div>`}
      <p class="hint">${fmtSize(e.size)} · добавлено ${esc(e.added)} · файлы: ${esc(e.files.map((x) => x.name).join(', '))}${e.dir ? ` · папка «${esc(e.dir)}»` : ''}</p>
      ${e.dir && libIsFolder() ? '<button data-lact="show">Показать в папке</button>' : ''}
      <button class="danger" data-lact="del">Удалить из библиотеки</button>
    </div>`;
  }
  function restHtml() {
    const shown = filterLib(list, st);
    return `<div class="lib-rest">
      <div class="lib-left">
        ${libIsFolder() ? `<div class="lib-folder"><span>Папка библиотеки: <b>${esc(root)}</b></span>
          <button data-lact="open">Открыть папку</button><button data-lact="reload" title="Перечитать папку: подхватить файлы, положенные туда вручную">Обновить</button><button data-lact="choose">Другая папка…</button>
          <span class="hint">Можно класть файлы и папки прямо туда (одна модель — одна папка), потом нажать «Обновить». Удалённое отсюда попадает в Корзину.</span></div>`
        : '<p class="hint">В браузере библиотека хранится внутри браузера. В настольной программе это обычная папка на диске: её можно открыть, скопировать на другой компьютер, класть туда файлы руками.</p>'}
        ${bad.length ? `<div class="lib-err">Не прочитаны: ${bad.map((b) => `<b>${esc(b.label)}</b> — ${esc(b.why)}`).join('; ')}</div>` : ''}
        <div class="lib-drop" data-ldrop>
          <b>Перетащите сюда скачанные файлы</b> или <button data-lact="pick">выберите на компьютере</button>
          <span class="hint">Модели: ${MODEL_EXT.map((x) => x.toUpperCase()).join(', ')} (OBJ — вместе с MTL и картинками, можно одним ZIP). Текстуры: ${IMG_EXT.map((x) => x.toUpperCase()).join(', ')}.</span>
          ${st.busy ? `<span class="lib-busy">${esc(st.busy)}</span>` : ''}${st.err ? `<span class="lib-err">${esc(st.err)}</span>` : ''}
        </div>
        <div class="tools lib-tools">
          <input type="search" data-lq placeholder="Поиск по названию, производителю…" value="${esc(st.q)}">
          <select data-lcat><option value="">Все разделы</option>${LIB_CATS.map((c) => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <span class="seg"><button data-lkind="" aria-pressed="${!st.kind}">Всё</button><button data-lkind="model" aria-pressed="${st.kind === 'model'}">Модели</button><button data-lkind="texture" aria-pressed="${st.kind === 'texture'}">Текстуры</button></span>
        </div>
        ${shown.length ? `<div class="lib-grid">${shown.map(card).join('')}</div>` : `<p class="hint">${list.length ? 'Ничего не найдено.' : 'Пока пусто. Скачайте модель или текстуру с сайта (ниже — где брать) и перетащите файл сюда.'}</p>`}
        <details class="lib-src" ${list.length ? '' : 'open'}><summary>Где брать модели и текстуры</summary>
          ${SOURCES.map((s) => `<div class="lib-s"><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</b> — ${esc(s.what)}. <span class="nt">Форматы: ${esc(s.formats)}.</span> ${esc(s.note)}</div>`).join('')}
          <p class="hint">Программа сама ничего не скачивает из интернета: файлы вы скачиваете в браузере (там же вход и условия сайта), а сюда только кладёте. В проект попадает ссылка на модель, сам файл остаётся в библиотеке этого компьютера. Форматы SKP, RFA, IFC, DWG пока не читаются — на сайте выберите FBX, OBJ или 3DS.</p>
        </details>
      </div>
      ${inspector(cur())}
    </div>`;
  }

  function render() {
    host.innerHTML = `<div class="tools lib-top"><span class="seg" role="group" aria-label="Раздел">
        <button data-lside="home" aria-pressed="${st.side === 'home'}" title="Данные самой программы">Свои (Home)</button>
        <button data-lside="rest" aria-pressed="${st.side === 'rest'}" title="Модели и текстуры, скачанные из интернета">Из сети (Rest) <small>${list.length || ''}</small></button></span>
        <span class="hint">${st.side === 'home' ? 'Встроено в программу' : 'Хранится на этом компьютере, не в проекте'}</span>
        <input type="file" data-lfile multiple hidden accept="${[...MODEL_EXT, ...AUX_EXT].map((x) => '.' + x).join(',')}">
      </div><div class="lib-body">${st.side === 'home' ? homeHtml() : restHtml()}</div>`;
  }

  // ---------- Импорт ----------
  async function importFiles(fileList) {
    const files = [...fileList].map((f) => ({ name: f.name, blob: f, size: f.size }));
    if (!files.length) return;
    st.err = '';
    const cl = classify(files);
    if (!cl.kind) { st.err = cl.why; render(); return; }
    const size = files.reduce((s, f) => s + f.size, 0), stored = files.map((f) => ({ name: f.name, blob: f.blob }));
    try {
      if (cl.kind === 'model') {
        st.busy = `Читаю ${cl.main}…`; render();
        const r = await inspectModel({ files: stored });
        const e = newEntry({ kind: 'model', name: niceName(cl.main), cat: guessCat(cl.main), files: stored, size, dims: r.dims, unit: r.unit, thumb: modelThumb(r.obj) });
        await libPut(e); list.push(e); st.sel = e.id;
      } else {
        // каждая картинка — отдельная текстура
        for (const f of stored) {
          st.busy = `Читаю ${f.name}…`; render();
          const im = await imageInfo(f.blob), tm = texMeta(f.name, im.w, im.h);
          const e = newEntry({ kind: 'texture', name: tm.name, cat: tm.cat, files: [f], size: f.blob.size, thumb: im.thumb, tile: tm.tile, src: tm.src, avg: im.avg });
          await libPut(e); list.push(e); st.sel = e.id;
        }
      }
      onChanged(list);
    } catch (err) {
      st.err = `Не получилось прочитать: ${err.message || err}. Попробуйте другой формат (лучше всего GLB или FBX).`;
    }
    st.busy = ''; st.side = 'rest'; render();
  }
  async function save(e, remodel = false) {
    if (remodel) {
      st.busy = 'Пересчитываю…'; render();
      try { const r = await inspectModel(e, e); e.dims = r.dims; e.thumb = modelThumb(r.obj); } catch (err) { st.err = String(err.message || err); }
      st.busy = '';
    }
    await libPut(e); onChanged(list); render();
  }

  host.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-lside],[data-lnew],[data-lsel],[data-lkind],[data-lact],[data-lrot]');
    if (!t) return;
    if (t.dataset.lside) { st.side = t.dataset.lside; render(); return; }
    if (t.dataset.lnew) { onNew(t.dataset.lnew); return; }
    if (t.dataset.lsel) { st.sel = t.dataset.lsel; render(); return; }
    if ('lkind' in t.dataset) { st.kind = t.dataset.lkind; render(); return; }
    const e = cur();
    if (t.dataset.lrot && e) { e[t.dataset.lrot] = ((e[t.dataset.lrot] || 0) + 90) % 360; await save(e, true); return; }
    const a = t.dataset.lact;
    if (a === 'pick') { host.querySelector('[data-lfile]').click(); return; }
    if (a === 'open') { libOpen(); return; }
    if (a === 'reload') { st.sel = null; await load(); return; }
    if (a === 'choose') { const r = await libChoose(); if (r) { st.sel = null; await load(); } return; }
    if (!e) return;
    if (a === 'show') { libOpen(e.dir); return; }
    if (a === 'room') onToRoom(e);
    if (a === 'body' || a === 'front') onTexture(e, a);
    if (a === 'del' && confirm(`Удалить «${e.name}» из библиотеки? В помещениях вместо модели останется коробка.`)) {
      await libDel(e); list = list.filter((x) => x !== e); st.sel = null; onChanged(list); render();
    }
  });
  host.addEventListener('change', async (ev) => {
    const el = ev.target, e = cur();
    if (el.dataset.lfile !== undefined && el.files?.length) { await importFiles(el.files); el.value = ''; return; }
    if (el.dataset.lcat !== undefined) { st.cat = el.value; render(); return; }
    if (!e) return;
    if (el.dataset.lf) { const k = el.dataset.lf; e[k] = k === 'unit' ? +el.value : el.value; await save(e, k === 'unit'); return; }
    if (el.dataset.lt) { const v = +el.value; if (v >= 10) { e.tile[+el.dataset.lt] = v; await save(e); } }
  });
  host.addEventListener('input', (ev) => { if (ev.target.dataset.lq !== undefined) { st.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = host.querySelector('[data-lq]'); q.focus(); q.setSelectionRange(pos, pos); } });
  // перетаскивание файлов на вкладку
  host.addEventListener('dragover', (ev) => { ev.preventDefault(); host.querySelector('[data-ldrop]')?.classList.add('over'); });
  host.addEventListener('dragleave', () => host.querySelector('[data-ldrop]')?.classList.remove('over'));
  host.addEventListener('drop', (ev) => { ev.preventDefault(); importFiles(ev.dataTransfer.files); });

  return { render, ready, list: () => list, st, importFiles, reload: load };
}
