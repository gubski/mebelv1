// Вкладка «Загрузки»: «Свои» (Home) — что знает сама программа; «Из сети» (Rest) — модели и текстуры,
// которые пользователь скачал (BIMobject и т. п.) и положил сюда. Хранятся на этом компьютере.
import { PRODUCTS, CATEGORIES, DECORS, TEXTURES, BASE_DECORS, BRAND_DECORS, decorCodeIn } from './model.js';
import { HW_INFO } from './hardware.js';
import { unzipSync } from 'fflate';
import { texMeta, LIB_CATS, SOURCES, MODEL_EXT, AUX_EXT, IMG_EXT, UNITS, classify, splitImport, extOf, baseName, niceName, guessCat, newEntry, filterLib, libAll, libPut, libDel, fmtSize, fileBlob, libIsFolder, libRoot, libOpen, libChoose } from './library.js';
import { inspectModel, modelThumb, imageInfo, previewBlob } from './libload.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;

export function createLibrary(host, { onNew, onToRoom, onTexture, onChanged, swatch, hasRoom, onConverted, onApsSetup }) {
  const APS = () => (typeof window !== 'undefined' ? window.desktop?.aps : null);
  const ONLINE = ['dwg', 'skp', 'max', 'rvt'];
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
          ne = newEntry({ ...(await modelFields(e, niceName(label), `${label} ${cl.main}`)), size });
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
  // онлайн-преобразование через Autodesk (настольная программа, ключи пользователя)
  const onlineSrc = (e) => (e.files || []).filter((f) => ONLINE.includes(extOf(f.name))).sort((a, b) => (b.size || 0) - (a.size || 0))[0] || null;
  function onlineHtml(e) {
    const src = onlineSrc(e), rfa = (e.files || []).some((f) => extOf(f.name) === 'rfa');
    if (!APS()) return src ? '<p class="hint">Настоящую 3D-модель из этого файла можно получить онлайн (Autodesk) в настольной программе «Мебель 3D».</p>' : '';
    if (src) return `<div class="lib-online"><button class="pri" data-lact="aps">Сделать настоящую 3D-модель онлайн</button><span class="hint">Файл ${esc(src.name)} отправится в Autodesk, вернётся форма вещи (OBJ). Нужны свои ключи Autodesk — один раз, в «Мои файлы».</span></div>`;
    if (rfa) return '<p class="hint">Семейство Revit (RFA) служба Autodesk онлайн не преобразует. Если у производителя есть RVT, DWG (3D), SKP или MAX — добавьте его сюда и нажмите «Сделать настоящую 3D-модель онлайн».</p>';
    return '';
  }
  async function convertOnline(id) {
    const e = list.find((x) => x.id === id), src = e && onlineSrc(e);
    if (!src || !APS()) return false;
    const stat = await APS().status();
    if (!stat.has) { onApsSetup?.(); return false; }
    if (!confirm(`Отправить файл «${src.name}» (${fmtSize(src.size || 0)}) в Autodesk для преобразования в 3D-модель?\n\nУйдёт только этот файл. Autodesk обработает его по своим правилам; сразу после преобразования программа удалит файл и результат у Autodesk. Это может занять несколько минут.`)) return false;
    st.err = ''; st.busy = 'Готовлю файл…'; render();
    const off = APS().onProgress((t) => { st.busy = t; render(); });
    try {
      const blob = await fileBlob(e, src);
      const r = await APS().convert(src.name, new Uint8Array(await blob.arrayBuffer()));
      if (!r.ok) { st.err = r.error; return false; }
      st.busy = 'Читаю полученную модель…'; render();
      const files = r.files.map((x) => ({ name: x.name, blob: new Blob([x.data]), size: x.data.length }));
      const f = await modelFields({ files }, e.name, files[0].name);
      const ne = newEntry({ ...f, name: e.name, maker: e.maker || f.maker, cat: e.cat || f.cat, source: e.source || '', license: e.license || '', files, size: files.reduce((a, x) => a + x.size, 0), from: e.id });
      await libPut(ne); list.push(ne); st.sel = ne.id;
      onChanged(list); onConverted?.(e.id, ne);
      return true;
    } catch (err) { st.err = String(err.message || err); return false; }
    finally { off(); st.busy = ''; render(); }
  }
  // форма закрыта (Revit, SketchUp, 3ds Max, AutoCAD): размеры правятся руками, в 3D — коробка с картинкой
  function proxyHtml(e) {
    const b = e.bim || {}, box = e.box || e.dims || [600, 600, 600];
    const fmts = (b.formats || []).map((x) => x.toUpperCase()).join(', ');
    return `<div class="lib-proxy"><p class="hint"><b>${esc(fmts || 'Файл')}${b.version ? ` (${esc(b.version)})` : ''}:</b> форма вещи хранится в закрытом формате, его может прочитать только программа-автор. Отсюда взяты название, производитель${b.guessed ? '' : ', размеры'} и картинка; в помещении вещь будет коробкой этого размера с картинкой спереди.${b.guessed ? ' <b>Размеров в файле нет — стоят примерные, впишите настоящие с сайта производителя.</b>' : ''} Чтобы увидеть настоящую форму, скачайте ту же вещь в FBX, OBJ, GLB, 3DS, IFC или ArchiCAD GSM и добавьте сюда.</p>
      <div class="lib-row">${['ширина', 'высота', 'глубина'].map((l, i) => `<label>${l}, мм<input type="number" min="10" data-lbox="${i}" value="${R(box[i])}"></label>`).join('')}</div>
      ${b.textures?.length ? `<p class="hint">Картинки материалов, которые нужны модели: ${esc(b.textures.slice(0, 12).join(', '))}${b.textures.length > 12 ? '…' : ''}. Если они есть в скачанном архиве — добавьте их сюда как текстуры.</p>` : ''}
      ${b.materials?.length ? `<p class="hint">Материалы: ${esc(b.materials.join(', '))}</p>` : ''}
      ${onlineHtml(e)}
      <div class="lib-turn">Повернуть: <button data-lrot="ry" title="Развернуть лицом к себе">↻ вокруг</button></div></div>`;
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
        ${e.proxy ? proxyHtml(e) : `<label>Единицы в файле<select data-lf="unit">${Object.entries(UNITS).map(([k, n]) => `<option value="${k}" ${+k === +e.unit ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="lib-turn">Повернуть: <button data-lrot="rx" title="Модель лежит на боку — поставить">↻ лёжа / стоя</button><button data-lrot="ry" title="Развернуть лицом к себе">↻ вокруг</button></div>
        <p class="hint">Габариты: <b>${e.dims ? `${R(e.dims[0])} × ${R(e.dims[1])} × ${R(e.dims[2])} мм` : '—'}</b> (ширина × высота × глубина). Если модель «лежит» или размер в 10 раз не тот — поправьте единицы и поворот.</p>`}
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
          <p class="hint">Программа сама ничего не скачивает из интернета: файлы вы скачиваете в браузере (там же вход и условия сайта), а сюда только кладёте. В проект попадает ссылка на модель, сам файл остаётся в библиотеке этого компьютера. Лучше всего брать FBX, OBJ, GLB, 3DS, IFC или ArchiCAD GSM — у них видна настоящая форма. Из Revit (RFA, RVT), SketchUp (SKP), 3ds Max (MAX) и AutoCAD (DWG) программа берёт название, размеры и картинку и ставит коробку. Можно бросить сразу всё скачанное: из нескольких форматов одной вещи выберется лучший.</p>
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
  // ZIP только с картинками (библиотека текстур производителя) → сами картинки; служебное (__MACOSX, .adsklib) — мимо
  async function unpackTexZips(files) {
    const out = [];
    for (const f of files) {
      if (extOf(f.name) !== 'zip') { out.push(f); continue; }
      const names = [];
      unzipSync(new Uint8Array(await f.blob.arrayBuffer()), { filter: (x) => { names.push(x.name); return false; } });
      const useful = names.filter((x) => !/(^|\/)(__MACOSX|\._)/.test(x) && !x.endsWith('/'));
      if (useful.some((x) => MODEL_EXT.includes(extOf(x)) && extOf(x) !== 'zip') || !useful.some((x) => IMG_EXT.includes(extOf(x)))) { out.push(f); continue; }
      const z = unzipSync(new Uint8Array(await f.blob.arrayBuffer()), { filter: (x) => useful.includes(x.name) && IMG_EXT.includes(extOf(x.name)) });
      for (const [path, data] of Object.entries(z)) out.push({ name: baseName(path), blob: new Blob([data], { type: extOf(path) === 'png' ? 'image/png' : 'image/jpeg' }), size: data.length, folder: path.split('/').slice(-2, -1)[0] || '' });
    }
    return out;
  }
  // картинка-превью из BIM-файла → маленькая картинка для карточки (BMP тоже)
  async function picThumb(p) {
    try { const r = await imageInfo(previewBlob(p)); return r.thumb; } catch (e) { return ''; }
  }
  // поля записи модели: размеры, картинка; для BIM — название, производитель, коробка-заместитель
  async function modelFields(src, fallback, hint) {
    const r = await inspectModel(src);
    const info = r.info || {};
    const name = info.name || fallback;
    const thumb = info.proxy && info.preview ? await picThumb(info.preview) : modelThumb(r.obj);
    const bim = info.formats ? { formats: info.formats, version: info.version || '', textures: info.textures || [], guessed: !!info.guessed, materials: info.materials || [] } : null;
    return { kind: 'model', name, maker: info.maker || '', cat: guessCat(`${name} ${hint} ${info.category || ''}`), dims: r.dims, unit: r.unit, thumb, ...(info.proxy ? { proxy: true, box: r.dims.map(Math.round) } : {}), ...(bim ? { bim } : {}) };
  }
  async function importFiles(fileList) {
    let files = [...fileList].map((f) => ({ name: f.name, blob: f, size: f.size }));
    if (!files.length) return;
    st.err = '';
    const errs = [];
    try { files = await unpackTexZips(files); } catch (err) { errs.push(`ZIP: ${err.message || err}`); }
    for (const group of splitImport(files)) {
      const cl = classify(group);
      if (!cl.kind) { errs.push(`${group.map((f) => f.name).join(', ')} — ${cl.why}`); continue; }
      const size = group.reduce((s, f) => s + f.size, 0), stored = group.map((f) => ({ name: f.name, blob: f.blob }));
      try {
        if (cl.kind === 'model') {
          st.busy = `Читаю ${cl.main}…`; render();
          const e = newEntry({ ...(await modelFields({ files: stored }, niceName(cl.main), cl.main)), files: stored, size });
          await libPut(e); list.push(e); st.sel = e.id;
        } else {
          // каждая картинка — отдельная текстура
          for (const f of stored) {
            st.busy = `Читаю ${f.name}…`; render();
            const im = await imageInfo(f.blob), tm = texMeta(f.name, im.w, im.h);
            // «Textile - 23F.jpg», «Wood - E66 - Oak Natural.jpg»: раздел — по первому слову
            const kind = /^(wood|veneer|дерев|шпон)/i.test(f.name) ? 'Декор' : tm.cat;
            const e = newEntry({ kind: 'texture', name: tm.name, cat: kind, files: [f], size: f.blob.size, thumb: im.thumb, tile: tm.tile, src: tm.src, avg: im.avg });
            await libPut(e); list.push(e); st.sel = e.id;
          }
        }
      } catch (err) {
        errs.push(`${cl.main}: ${err.message || err}`);
      }
    }
    onChanged(list);
    if (errs.length) st.err = `Не получилось прочитать: ${errs.join('; ')}. Попробуйте другой формат (лучше всего GLB или FBX).`;
    st.busy = ''; st.side = 'rest'; render();
  }
  async function save(e, remodel = false) {
    if (remodel) {
      st.busy = 'Пересчитываю…'; render();
      try { const r = await inspectModel(e, e); e.dims = r.dims; if (!e.proxy) e.thumb = modelThumb(r.obj); } catch (err) { st.err = String(err.message || err); }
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
    if (a === 'aps') { await convertOnline(e.id); return; }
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
    if (el.dataset.lbox) { const v = +el.value; if (v >= 10) { e.box = [...(e.box || e.dims)]; e.box[+el.dataset.lbox] = v; e.dims = [...e.box]; if (e.bim) e.bim.guessed = false; await save(e); } }
  });
  host.addEventListener('input', (ev) => { if (ev.target.dataset.lq !== undefined) { st.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = host.querySelector('[data-lq]'); q.focus(); q.setSelectionRange(pos, pos); } });
  // перетаскивание файлов на вкладку
  host.addEventListener('dragover', (ev) => { ev.preventDefault(); host.querySelector('[data-ldrop]')?.classList.add('over'); });
  host.addEventListener('dragleave', () => host.querySelector('[data-ldrop]')?.classList.remove('over'));
  host.addEventListener('drop', (ev) => { ev.preventDefault(); importFiles(ev.dataTransfer.files); });

  return { render, ready, list: () => list, st, importFiles, reload: load, convertOnline, canConvert: (id) => !!(APS() && onlineSrc(list.find((x) => x.id === id) || {})) };
}
