// Вкладка «Загрузки»: «Свои» (Home) — что знает сама программа (каталог изделий, декоры, фурнитура);
// «Из сети» (Rest) — цвета и текстуры, которые пользователь скачал и положил сюда. Хранятся на этом компьютере.
import { PRODUCTS, DECORS, TEXTURES, BASE_DECORS, BRAND_DECORS, decorCodeIn } from './model.js';
import { HW_INFO } from './hardware.js';
import { catalogHtml, bindCatalog } from './catalogui.js';
import { unzipSync } from 'fflate';
import { texMeta, LIB_CATS, SOURCES, SOURCE_GROUPS, SOURCE_TIP, AUX_EXT, IMG_EXT, NO_MODELS, classify, extOf, baseName, niceName, newEntry, filterLib, libAll, libPut, libDel, fmtSize, fileBlob, libIsFolder, libRoot, libOpen, libChoose, imageInfo } from './library.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;

export function createLibrary(host, { onNew, onTexture, onChanged, swatch }) {
  const st = { side: 'rest', q: '', cat: '', kind: '', sel: null, busy: '', err: '' };
  const cst = { q: '', cat: '' }; // фильтр каталога изделий («Свои»)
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
        if (e.dir && e.files.filter((f) => IMG_EXT.includes(extOf(f.name))).length > 1) {
          // папка с набором картинок (например, «Egger Wood_Texture Images»): каждая — своя запись в своей папке
          let i = 0;
          for (const f of e.files.filter((x) => IMG_EXT.includes(extOf(x.name)))) {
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
    return `<div class="lib-home">
      <p class="hint">Это данные самой программы: изделия собираются по правилам, декоры и фурнитура считаются в спецификации. Работают без интернета. Щёлкните изделие — откроется окно размеров.</p>
      <h3>Изделия <small>${Object.keys(PRODUCTS).length}</small></h3>
      ${catalogHtml(cst, (k) => `data-lnew="${k}"`)}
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
    const info = `кусок ${R(e.tile[0])} × ${R(e.tile[1])} мм`;
    return `<button class="lib-card lib-it ${st.sel === e.id ? 'on' : ''}" data-lsel="${e.id}">
      ${e.thumb ? `<img src="${e.thumb}" alt="">` : '<span class="lib-ic">?</span>'}
      <b>${esc(e.name)}</b><span>Текстура · ${esc(e.cat)}</span><span class="nt">${esc(info)}</span></button>`;
  }
  function inspector(e) {
    if (!e) return `<div class="lib-ins hint">Выберите текстуру — здесь можно поправить название, настоящий размер куска и источник, положить её на корпус или фасады.</div>`;
    const f = (k, label, ph = '') => `<label>${label}<input data-lf="${k}" value="${esc(e[k])}" placeholder="${esc(ph)}"></label>`;
    return `<div class="lib-ins">
      ${e.thumb ? `<img class="lib-big" src="${e.thumb}" alt="">` : ''}
      ${f('name', 'Название')}
      <label>Раздел<select data-lf="cat">${LIB_CATS.map((c) => `<option ${c === e.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      ${f('maker', 'Производитель', 'например, Egger или Kronospan')}
      ${f('source', 'Откуда (ссылка)', 'https://www.egger.com/…')}
      ${f('license', 'Условия использования', 'например: только в своих проектах')}
      <div class="lib-row"><label>Кусок на картинке: ширина, мм<input type="number" min="10" data-lt="0" value="${R(e.tile[0])}"></label><label>высота, мм<input type="number" min="10" data-lt="1" value="${R(e.tile[1])}"></label></div>
        <p class="hint">Укажите, сколько миллиметров настоящего материала на картинке — тогда рисунок на мебели будет в натуральную величину. Волокна идут вдоль высоты картинки.</p>
        ${(() => { const c = decorCodeIn(e.name) || e.files.map((f) => decorCodeIn(f.name)).find(Boolean); return c ? `<p class="hint">Это фото декора <b>${esc(DECORS[c]?.name || c)}</b>: ${/^[UW]/.test(c) ? 'однотонный — из фото берётся только цвет' : 'оно само используется, когда выбран этот декор'}. Декор — в палитре «EGGER».</p>` : '<p class="hint">Совет: если это декор EGGER, впишите его код в название (например, «H3157») — фото привяжется к декору.</p>'; })()}
        <div class="lib-row"><button class="primary" data-lact="body">На корпус</button><button class="primary" data-lact="front">На фасады</button></div>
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
          <span class="hint">Можно класть файлы и папки прямо туда (картинки или папки с картинками), потом нажать «Обновить». Удалённое отсюда попадает в Корзину.</span></div>`
        : '<p class="hint">В браузере библиотека хранится внутри браузера. В настольной программе это обычная папка на диске: её можно открыть, скопировать на другой компьютер, класть туда файлы руками.</p>'}
        ${bad.length ? `<div class="lib-err">Не прочитаны: ${bad.map((b) => `<b>${esc(b.label)}</b> — ${esc(b.why)}`).join('; ')}</div>` : ''}
        <div class="lib-drop" data-ldrop>
          <b>Перетащите сюда скачанные файлы</b> или <button data-lact="pick">выберите на компьютере</button>
          <span class="hint">Цвета и текстуры: ${IMG_EXT.map((x) => x.toUpperCase()).join(', ')} или ZIP с ними. 3D-модели не загружаются — мебель берётся из встроенного каталога.</span>
          ${st.busy ? `<span class="lib-busy">${esc(st.busy)}</span>` : ''}${st.err ? `<span class="lib-err">${esc(st.err)}</span>` : ''}
        </div>
        <div class="tools lib-tools">
          <input type="search" data-lq placeholder="Поиск по названию, производителю…" value="${esc(st.q)}">
          <select data-lcat><option value="">Все разделы</option>${LIB_CATS.map((c) => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
                  </div>
        ${shown.length ? `<div class="lib-grid">${shown.map(card).join('')}</div>` : `<p class="hint">${list.length ? 'Ничего не найдено.' : 'Пока пусто. Скачайте фото декора или текстуры (ниже — где брать) и перетащите файл сюда.'}</p>`}
        <details class="lib-src" ${list.length ? '' : 'open'}><summary>Где скачать текстуры</summary>
          <p class="hint">${esc(SOURCE_TIP)}</p>
          ${SOURCE_GROUPS.map((g, gi) => `<h4>${esc(g)}</h4>${SOURCES.filter((s) => s.group === gi).map((s) => `<div class="lib-s"><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ↗</a>` : esc(s.name)}</b> — ${esc(s.what)}. <span class="nt">Форматы: ${esc(s.formats)}. Лицензия: ${esc(s.lic)}.</span> ${esc(s.note)}</div>`).join('')}`).join('')}
          <p class="hint">Программа сама ничего не скачивает из интернета: файлы вы скачиваете в браузере (там же вход и условия сайта), а сюда только кладёте. В проект попадает ссылка на текстуру, сам файл остаётся в библиотеке этого компьютера.</p>
        </details>
      </div>
      ${inspector(cur())}
    </div>`;
  }

  function render() {
    host.innerHTML = `<div class="tools lib-top"><span class="seg" role="group" aria-label="Раздел">
        <button data-lside="home" aria-pressed="${st.side === 'home'}" title="Данные самой программы">Свои (Home)</button>
        <button data-lside="rest" aria-pressed="${st.side === 'rest'}" title="Цвета и текстуры, скачанные из интернета">Из сети (Rest) <small>${list.length || ''}</small></button></span>
        <span class="hint">${st.side === 'home' ? 'Встроено в программу' : 'Хранится на этом компьютере, не в проекте'}</span>
        <input type="file" data-lfile multiple hidden accept="${[...IMG_EXT, ...AUX_EXT].map((x) => '.' + x).join(',')}">
      </div><div class="lib-body">${st.side === 'home' ? homeHtml() : restHtml()}</div>`;
  }

  // ---------- Импорт ----------
  // ZIP только с картинками (библиотека текстур производителя) → сами картинки; служебное (__MACOSX, .adsklib) — мимо
  async function unpackTexZips(files) {
    const out = [];
    for (const f of files) {
      if (extOf(f.name) !== 'zip') { out.push(f); continue; }
      const names = [];
      unzipSync(new Uint8Array(await f.blob.arrayBuffer()), { filter: (x) => { names.push(x.name); return false; } });
      const useful = names.filter((x) => !/(^|\/)(__MACOSX|\._)/.test(x) && !x.endsWith('/'));
      if (!useful.some((x) => IMG_EXT.includes(extOf(x)))) { out.push(f); continue; }
      const z = unzipSync(new Uint8Array(await f.blob.arrayBuffer()), { filter: (x) => useful.includes(x.name) && IMG_EXT.includes(extOf(x.name)) });
      for (const [path, data] of Object.entries(z)) out.push({ name: baseName(path), blob: new Blob([data], { type: extOf(path) === 'png' ? 'image/png' : 'image/jpeg' }), size: data.length, folder: path.split('/').slice(-2, -1)[0] || '' });
    }
    return out;
  }
  async function importFiles(fileList) {
    let files = [...fileList].map((f) => ({ name: f.name, blob: f, size: f.size }));
    if (!files.length) return;
    st.err = '';
    const errs = [];
    try { files = await unpackTexZips(files); } catch (err) { errs.push(`ZIP: ${err.message || err}`); }
    for (const group of files.map((f) => [f])) {
      const cl = classify(group);
      if (!cl.kind) { errs.push(`${group.map((f) => f.name).join(', ')} — ${cl.why}`); continue; }
      const f = { name: group[0].name, blob: group[0].blob };
      try {
        st.busy = `Читаю ${f.name}…`; render();
        const im = await imageInfo(f.blob), tm = texMeta(f.name, im.w, im.h);
        // «Textile - 23F.jpg», «Wood - E66 - Oak Natural.jpg»: раздел — по первому слову
        const cat = /^(wood|veneer|дерев|шпон)/i.test(f.name) ? 'Декор' : /^(textile|fabric|ткан)/i.test(f.name) ? 'Ткань' : /^(stone|marble|камен|мрамор)/i.test(f.name) ? 'Камень' : tm.cat;
        const e = newEntry({ kind: 'texture', name: tm.name, cat, files: [f], size: f.blob.size, thumb: im.thumb, tile: tm.tile, src: tm.src, avg: im.avg });
        await libPut(e); list.push(e); st.sel = e.id;
      } catch (err) {
        errs.push(`${cl.main}: ${err.message || err}`);
      }
    }
    onChanged(list);
    if (errs.length) st.err = errs.some((x) => x.includes(NO_MODELS)) ? NO_MODELS : `Не получилось прочитать: ${errs.join('; ')}.`;
    st.busy = ''; st.side = 'rest'; render();
  }
  // одна картинка из другого окна («Свой материал»): peek — только посмотреть размер и уменьшенный вид
  async function addImage(blob, peek = false, o = {}) {
    const im = await imageInfo(blob), nm = blob.name || 'texture.jpg', tm = texMeta(nm, im.w, im.h);
    if (peek) return { thumb: im.thumb, tile: tm.tile };
    const e = newEntry({ kind: 'texture', name: o.name || tm.name, cat: 'Декор', files: [{ name: nm, blob }], size: blob.size, thumb: im.thumb, tile: o.tile || tm.tile, src: tm.src, avg: im.avg });
    await libPut(e); list.push(e); onChanged(list);
    return e;
  }
  async function save(e) {
    await libPut(e); onChanged(list); render();
  }

  bindCatalog(host, cst, () => render());
  host.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-lside],[data-lnew],[data-lsel],[data-lact]');
    if (!t) return;
    if (t.dataset.lside) { st.side = t.dataset.lside; render(); return; }
    if (t.dataset.lnew) { onNew(t.dataset.lnew); return; }
    if (t.dataset.lsel) { st.sel = t.dataset.lsel; render(); return; }
    const e = cur();
    const a = t.dataset.lact;
    if (a === 'pick') { host.querySelector('[data-lfile]').click(); return; }
    if (a === 'open') { libOpen(); return; }
    if (a === 'reload') { st.sel = null; await load(); return; }
    if (a === 'choose') { const r = await libChoose(); if (r) { st.sel = null; await load(); } return; }
    if (!e) return;
    if (a === 'show') { libOpen(e.dir); return; }
    if (a === 'body' || a === 'front') onTexture(e, a);
    if (a === 'del' && confirm(`Удалить «${e.name}» из библиотеки? Где она лежала на мебели, останется обычный цвет.`)) {
      await libDel(e); list = list.filter((x) => x !== e); st.sel = null; onChanged(list); render();
    }
  });
  host.addEventListener('change', async (ev) => {
    const el = ev.target, e = cur();
    if (el.dataset.lfile !== undefined && el.files?.length) { await importFiles(el.files); el.value = ''; return; }
    if (el.dataset.lcat !== undefined) { st.cat = el.value; render(); return; }
    if (!e) return;
    if (el.dataset.lf) { e[el.dataset.lf] = el.value; await save(e); return; }
    if (el.dataset.lt) { const v = +el.value; if (v >= 10) { e.tile[+el.dataset.lt] = v; await save(e); } }
  });
  host.addEventListener('input', (ev) => { if (ev.target.dataset.lq !== undefined) { st.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = host.querySelector('[data-lq]'); q.focus(); q.setSelectionRange(pos, pos); } });
  // перетаскивание файлов на вкладку
  host.addEventListener('dragover', (ev) => { ev.preventDefault(); host.querySelector('[data-ldrop]')?.classList.add('over'); });
  host.addEventListener('dragleave', () => host.querySelector('[data-ldrop]')?.classList.remove('over'));
  host.addEventListener('drop', (ev) => { ev.preventDefault(); importFiles(ev.dataTransfer.files); });

  return { render, ready, list: () => list, st, importFiles, addImage, reload: load };
}
