// Вкладка «Мои файлы»: всё, что программа хранит на этом компьютере, — по порядку:
// 1) проекты, 2) скачанные модели и текстуры («Загрузки»), 3) выгрузки (что сохранено через «Сохранить как»,
// только в настольной версии), 4) память программы (готовые текстуры, данные файлов Базиса, место на диске).
import { PRODUCTS } from './model.js';
import { projList, projRead, projDelete, projIsFolder, projFolder, projOpenFolder, sortProjects, whenText } from './projects.js';
import { fmtSize, libIsFolder, libRoot, libOpen } from './library.js';
import { texCacheInfo, texCacheClear } from './textures.js';
import { sideInfo } from './b3dstore.js';
import { DOCS, LEGAL, consent, revokeConsent, ensureConsent, openLegal } from './legal.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DT = () => (typeof window !== 'undefined' && window.desktop) || null;
const TEX_NAMES = { wood: 'Дерево', oak: 'Дуб', walnut: 'Орех', wenge: 'Венге', board: 'Структура плиты', concrete: 'Бетон', marble: 'Мрамор', stone: 'Камень', linen: 'Текстиль', metal: 'Металл', parquet: 'Паркет', plaster: 'Штукатурка', tiles: 'Плитка' };

export function createFiles(host, { current, onMoved, onOpen, onNew, onNewRoom, onOpenFile, onSaveCopy, onDownload, lib, onLibShow, onLibDel, onToLib }) {
  const st = { q: '', show: '', busy: '', err: '', open: { sync: false, proj: true, lib: true, exp: true, mem: false } };
  let projects = [], exps = [], tex = [], side = [], est = null, persisted = null, roots = {}, sync = null, aps = null;

  async function load() {
    st.err = '';
    try { projects = await projList(); } catch (e) { projects = []; st.err = `Проекты не открылись: ${e.message || e}`; }
    try { exps = DT()?.exp ? await DT().exp.list() : []; } catch { exps = []; }
    try { tex = await texCacheInfo(); } catch { tex = []; }
    try { side = await sideInfo(); } catch { side = []; }
    try { est = navigator.storage?.estimate ? await navigator.storage.estimate() : null; } catch { est = null; }
    try { persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch { persisted = null; }
    try { sync = DT()?.sync ? await DT().sync.info() : null; } catch { sync = null; }
    try { aps = DT()?.aps ? await DT().aps.status() : null; } catch { aps = null; }
    try { roots = { proj: await projFolder(), lib: libIsFolder() ? await libRoot() : '', data: DT()?.data ? await DT().data.root() : '' }; } catch { roots = {}; }
    draw();
  }

  const sec = (id, n, title, sub, body) => `<details class="fl-sec" data-fsec="${id}" ${st.open[id] ? 'open' : ''}>
    <summary><span class="fl-n">${n}</span><span class="fl-t">${title}</span><span class="fl-sub">${sub}</span></summary><div class="fl-in">${body}</div></details>`;

  function projHtml() {
    const cur = current(), all = sortProjects(projects, st.q);
    const isRoom = (p) => p.project === 'room', nR = all.filter(isRoom).length;
    const list = all.filter((p) => !st.show || (st.show === 'room') === isRoom(p));
    const where = projIsFolder()
      ? `Каждый проект — отдельный файл в папке <b>${esc(roots.proj || 'Документы/Мебель 3D/Проекты')}</b>. Его можно скопировать на другой компьютер или отправить.`
      : 'Проекты хранятся в этом браузере. Чтобы перенести проект на другой компьютер, нажмите «В файл».';
    const card = (p) => {
      const on = cur.pids.includes(p.pid);
      const what = isRoom(p)
        ? `<span class="fl-kind room">Помещение</span><span>${p.room.W ? `${p.room.W}×${p.room.D} · ` : ''}модулей и техники: ${p.room.items}</span>`
        : `<span class="fl-kind">Изделие</span><span>${esc(PRODUCTS[p.kind]?.name || (p.type === 'free' ? 'Своё изделие' : 'Изделие'))}${p.W ? ` · ${p.W}×${p.H}×${p.D}` : ''}</span>${p.room ? `<span>+ помещение «${esc(p.room.name)}» (старый файл)</span>` : ''}`;
      return `<div class="fl-card ${on ? 'on' : ''}">
        <div class="fl-th">${p.thumb ? `<img src="${esc(p.thumb)}" alt="">` : `<span>${isRoom(p) ? 'снимок появится после 3D-вида' : 'нет снимка'}</span>`}</div>
        <div class="fl-meta"><b>${esc(p.name)}</b>
          ${what}
          <span class="fl-dim">${on ? 'Открыт сейчас · ' : ''}${whenText(p.saved)}${p.by && sync?.device && p.by.id !== sync.device.id ? ` · сохранён на «${esc(p.by.name)}»` : ''}${p.size ? ` · ${fmtSize(p.size)}` : ''}</span>
          ${p.openBy ? `<span class="fl-open">Сейчас открыт на компьютере «${esc(p.openBy.name)}»</span>` : ''}
          ${p.dup ? '<span class="fl-dup">Вторая копия от Google Диска (правили одновременно). Откройте, сравните и удалите лишнюю.</span>' : ''}</div>
        <div class="fl-acts">${on ? '' : `<button data-fp="open" data-pid="${esc(p.pid)}">Открыть</button>`}<button data-fp="copy" data-pid="${esc(p.pid)}">Копия</button><button data-fp="file" data-pid="${esc(p.pid)}">В файл</button><button class="ghost" data-fp="del" data-pid="${esc(p.pid)}">Удалить</button></div>
      </div>`;
    };
    return `<p class="fl-note">${where} Открытый проект сохраняется сам после каждой правки.</p>
      <div class="fl-bar"><input type="search" data-fq placeholder="Найти по названию" value="${esc(st.q)}">
        <span class="seg fl-show"><button data-fs="" aria-pressed="${!st.show}">Все ${all.length}</button><button data-fs="furn" aria-pressed="${st.show === 'furn'}">Изделия ${all.length - nR}</button><button data-fs="room" aria-pressed="${st.show === 'room'}">Помещения ${nR}</button></span>
        <button data-fa="new">Новое изделие</button><button data-fa="newroom">Новое помещение</button><button data-fa="copycur">Сохранить копию открытого</button><button data-fa="openfile">Открыть файл…</button>
        ${projIsFolder() ? '<button data-fa="projdir">Показать папку</button>' : ''}</div>
      ${list.length ? `<div class="fl-grid">${list.map(card).join('')}</div>` : `<p class="fl-empty">${st.q ? 'Ничего не нашлось.' : 'Пока нет сохранённых проектов. Начните новый — он появится здесь после первой правки.'}</p>`}`;
  }

  // Где хранятся проекты и библиотека; перенос в Google Диск — так они появятся на других компьютерах и у команды
  function syncHtml() {
    if (!sync) return `<p class="fl-note">Синхронизация между компьютерами работает в настольной версии программы: папка «Мебель 3D» кладётся в Google Диск.</p>`;
    const g = sync.clouds.filter((c) => c.kind === 'gdrive'), others = sync.clouds.filter((c) => c.kind !== 'gdrive');
    const here = sync.kind ? `<b class="fl-ok">${esc(sync.kindName)}</b> — проекты и библиотека синхронизируются между компьютерами` : '<b>только этот компьютер</b> — на другие компьютеры не попадает';
    const offer = (c) => sync.home.startsWith(c.path) ? '' : `<button data-fa="syncto" data-path="${esc(c.path)}">Перенести в ${esc(c.label)}</button>`;
    return `<p>Сейчас: ${here}.<br><span class="fl-dim">Папка: ${esc(sync.home)}${sync.libOwn ? ` · библиотека отдельно: ${esc(sync.libRoot)}` : ''}</span><br><span class="fl-dim">Этот компьютер: «${esc(sync.device.name)}»</span></p>
      <div class="fl-bar">${g.map(offer).join('')}${others.map(offer).join('')}<button data-fa="syncpick">Выбрать папку (общая папка команды)…</button>
        ${sync.home !== sync.defaultHome ? '<button class="ghost" data-fa="synclocal">Вернуть на этот компьютер</button>' : ''}</div>
      ${g.length ? '' : '<p class="fl-warn">Google Диск на этом компьютере не найден. Установите бесплатную программу «Google Drive для компьютера» (Google Drive for desktop), войдите в свой аккаунт Google и нажмите «Обновить» вверху вкладки.</p>'}
      <details class="fl-how"><summary>Как настроить для себя и команды</summary><ol>
        <li>На каждом компьютере установите «Google Drive для компьютера» и войдите в аккаунт Google.</li>
        <li>На своём компьютере нажмите «Перенести в Google Диск»: папка «Мебель 3D» с проектами и библиотекой переедет в «Мой диск». Старая папка остаётся на месте как запасная копия.</li>
        <li>На сайте Google Диска откройте доступ к папке «Мебель 3D» коллегам (Поделиться › почта › «Редактор»).</li>
        <li>Коллега: в Google Диске — «Доступные мне» › папка «Мебель 3D» › «Добавить ярлык на Диск» › «Мой диск». Затем в программе — «Выбрать папку…» и выбрать эту папку в «Мой диск».</li>
        <li>Чтобы работать без интернета, в настройках Google Drive сделайте папку «Мебель 3D» доступной офлайн (или выберите режим «Зеркалирование»).</li>
      </ol><p class="fl-dim">Если двое меняют один проект одновременно, программа не затирает чужую работу: ваши правки сохранятся отдельным проектом «… (моя версия)». Старые версии файлов Google Диск хранит 30 дней (на сайте: правый щелчок по файлу › «Версии»).</p></details>`;
  }

  function libHtml() {
    const all = lib.list().filter((e) => !e.fresh), tx = all.filter((e) => e.kind === 'texture'), md = all.filter((e) => e.kind === 'model');
    const sz = (a) => a.reduce((s, e) => s + (e.size || (e.files || []).reduce((t, f) => t + (f.size || 0), 0)), 0);
    const where = libIsFolder() ? `Папка <b>${esc(roots.lib || 'Документы/Мебель 3D/Библиотека')}</b> — по папке на модель или текстуру.` : 'Хранятся в этом браузере.';
    const row = (e) => `<tr><td class="fl-mini">${e.thumb ? `<img src="${esc(e.thumb)}" alt="">` : ''}</td><td>${esc(e.name)}</td><td>${e.kind === 'model' ? 'Модель' : 'Текстура'}</td><td>${esc(e.cat || '')}</td>
      <td class="num">${fmtSize(sz([e]))}</td><td class="fl-acts"><button data-fl="show" data-id="${esc(e.id)}">Подробнее</button><button class="ghost" data-fl="del" data-id="${esc(e.id)}">Удалить</button></td></tr>`;
    const group = (title, a) => (a.length ? `<h4>${title} <span class="fl-dim">${a.length} · ${fmtSize(sz(a))}</span></h4><div class="fl-tw"><table class="fl-tab"><tbody>${a.map(row).join('')}</tbody></table></div>` : '');
    return `<p class="fl-note">Модели и картинки, которые вы скачали из интернета и добавили во вкладку «Загрузки». ${where}</p>
      <div class="fl-bar"><button data-fa="tolib">Добавить файлы…</button>${libIsFolder() ? '<button data-fa="libdir">Показать папку</button>' : ''}</div>
      ${all.length ? group('Текстуры (декоры)', tx) + group('Модели', md) : '<p class="fl-empty">Пока ничего не скачано. Во вкладке «Загрузки» есть ссылки, где брать модели и текстуры.</p>'}`;
  }

  function expHtml() {
    if (!DT()?.exp) return '<p class="fl-note">В браузере выгруженные файлы (раскрой, DXF, снимки) попадают в папку «Загрузки» самого браузера. В настольной программе их список будет здесь.</p>';
    const row = (x) => `<tr class="${x.exists ? '' : 'gone'}"><td>${esc(x.name)}</td><td class="fl-dim">${whenText(x.date)}</td><td class="num">${fmtSize(x.size || 0)}</td>
      <td class="fl-acts">${x.exists ? `<button data-fe="open" data-id="${esc(x.id)}">Открыть</button><button data-fe="show" data-id="${esc(x.id)}">В папке</button>` : '<span class="fl-dim">файл удалён или перенесён</span>'}<button class="ghost" data-fe="forget" data-id="${esc(x.id)}">Убрать</button></td></tr>`;
    return `<p class="fl-note">Что программа сохранила через «Сохранить как»: раскрой, DXF, снимки, файлы для Базиса. Сами файлы лежат там, где вы их сохранили.</p>
      ${exps.length ? `<div class="fl-tw"><table class="fl-tab"><tbody>${exps.slice(0, 100).map(row).join('')}</tbody></table></div>` : '<p class="fl-empty">Пока ничего не выгружали.</p>'}`;
  }

  function memHtml() {
    const tsz = tex.reduce((a, t) => a + t.size, 0), ssz = side.reduce((a, t) => a + t.size, 0);
    const kinds = [...new Set(tex.map((t) => TEX_NAMES[t.kind] || t.kind))].join(', ');
    const place = est?.quota ? `Занято ${fmtSize(est.usage || 0)} из доступных ${fmtSize(est.quota)}.` : '';
    const keep = persisted === null ? '' : persisted
      ? '<p class="fl-ok">Данные защищены: браузер не удалит их сам при нехватке места.</p>'
      : '<p class="fl-note">Браузер может сам очистить данные, если на диске мало места. <button data-fa="persist">Не удалять мои данные</button></p>';
    return `<p class="fl-note">Служебное: программа держит это, чтобы работать быстрее. Проекты и загрузки здесь не считаются.</p>
      <table class="fl-tab fl-kv"><tbody>
        <tr><td>Готовые текстуры высокого качества</td><td>${tex.length ? `${tex.length} шт.: ${esc(kinds)}` : 'пока нет'}</td><td class="num">${tex.length ? fmtSize(tsz) : ''}</td>
          <td class="fl-acts">${tex.length ? '<button class="ghost" data-fa="texclear" title="Текстуры нарисуются заново при следующем показе">Очистить</button>' : ''}</td></tr>
        <tr><td>Данные файлов Базиса (фурнитура, смета)</td><td>${side.length ? `${side.length} шт.` : 'нет'}</td><td class="num">${side.length ? fmtSize(ssz) : ''}</td><td></td></tr>
      </tbody></table>
      ${place ? `<p class="fl-dim">${place}</p>` : ''}${keep}
      ${DT()?.data ? `<p class="fl-note">Настройки и эта память лежат в папке программы: <b>${esc(roots.data || '')}</b> <button data-fa="datadir">Показать</button></p>` : ''}`;
  }

  // онлайн-преобразование DWG / SketchUp / 3ds Max / Revit через Autodesk — свои ключи пользователя
  function apsHtml() {
    if (!DT()?.aps) return '<p class="fl-note">Работает в настольной программе «Мебель 3D» (Windows, Mac).</p>';
    const how = `<ol class="fl-how"><li>Откройте <a href="https://aps.autodesk.com" target="_blank" rel="noopener">aps.autodesk.com</a> и войдите (учётная запись Autodesk бесплатная).</li>
      <li>«My Apps› Create application»: любое название, тип <b>Server-to-Server</b> (или Traditional Web App).</li>
      <li>В приложении включите API <b>Model Derivative</b> и <b>Data Management</b>.</li>
      <li>Скопируйте <b>Client ID</b> и <b>Client Secret</b> сюда и нажмите «Сохранить».</li></ol>
      <p class="fl-note">Плату и лимиты за преобразование устанавливает Autodesk (у них есть бесплатный уровень) — смотрите условия на сайте Autodesk. Файл уходит в Autodesk только когда вы нажимаете «Сделать настоящую 3D-модель онлайн», и программа удаляет его там сразу после преобразования.</p>`;
    if (aps?.has) return `<p>Ключи сохранены на этом компьютере${aps.safe ? ' (зашифрованы системой)' : ''}: Client ID <b>${esc(aps.id)}</b>.</p>
      <p class="fl-note">Что можно преобразовать: AutoCAD DWG (3D), SketchUp SKP, 3ds Max MAX, Revit RVT. Семейства Revit (RFA) Autodesk не преобразует. Кнопка — в «Загрузках» у модели-коробки.</p>
      <div class="fl-bar"><button class="ghost" data-fa="apsclear">Удалить ключи</button></div>${how}`;
    return `<p>Модели из закрытых форматов (DWG, SKP, MAX, RVT) программа сама прочитать не может — они приходят коробкой с картинкой. Служба Autodesk превращает их в настоящую 3D-модель. Нужны свои ключи Autodesk (один раз).</p>
      ${how}
      <div class="fl-aps"><label>Client ID<input data-aps="id" autocomplete="off" spellcheck="false"></label><label>Client Secret<input data-aps="secret" type="password" autocomplete="off"></label>
      <button class="pri" data-fa="apsset">Сохранить</button></div>
      <p class="fl-note">Ключи хранятся только на этом компьютере, зашифрованными; в проекты, Google Диск и к нам они не попадают.</p>`;
  }

  // документы и отметка о согласии (хранится только на этом компьютере)
  function legalHtml() {
    const c = consent();
    return `<div class="fl-bar">${DOCS.map((d) => `<button data-fa="legal" data-doc="${d.id}">${d.title}</button>`).join('')}</div>
      <p class="fl-note">${c ? `Условия (версия ${LEGAL.version}) приняты ${esc(new Date(c.at).toLocaleString())}.` : 'Условия ещё не приняты.'}
      Мы не собираем ваши данные; cookie, реклама и аналитика не используются. ${c ? '<button class="ghost" data-fa="revoke">Отозвать согласие</button>' : ''}</p>`;
  }

  function draw() {
    const nLib = lib.list().filter((e) => !e.fresh).length;
    host.innerHTML = `<div class="fl">
      <div class="fl-head"><h2>Мои файлы</h2><p>Всё, что сохранено на этом компьютере, — по порядку.</p></div>
      ${st.err ? `<p class="fl-err">${esc(st.err)}</p>` : ''}${st.busy ? `<p class="fl-dim">${esc(st.busy)}</p>` : ''}
      ${sec('sync', 1, 'Где хранятся файлы', sync ? (sync.kind ? sync.kindName : 'этот компьютер') : '', syncHtml())}
      ${sec('proj', 2, 'Проекты', `${projects.length}`, projHtml())}
      ${sec('lib', 3, 'Скачанные модели и текстуры', `${nLib}`, libHtml())}
      ${sec('exp', 4, 'Выгрузки', DT()?.exp ? `${exps.length}` : '', expHtml())}
      ${sec('mem', 5, 'Память программы', tex.length ? fmtSize(tex.reduce((a, t) => a + t.size, 0)) : '', memHtml())}
      ${sec('aps', 6, 'Онлайн-преобразование (Autodesk)', aps ? (aps.has ? 'включено' : 'выключено') : '', apsHtml())}
      ${sec('legal', 7, 'Правовая информация', '', legalHtml())}
    </div>`;
  }

  const byPid = (pid) => projects.find((p) => p.pid === pid);
  host.addEventListener('toggle', (ev) => { const d = ev.target; if (d.dataset?.fsec) st.open[d.dataset.fsec] = d.open; }, true);
  host.addEventListener('input', (ev) => {
    if (ev.target.dataset.fq === undefined) return;
    st.q = ev.target.value; const pos = ev.target.selectionStart; draw();
    const q = host.querySelector('[data-fq]'); q.focus(); q.setSelectionRange(pos, pos);
  });
  host.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const { fp, fa, fl, fe, pid, id } = b.dataset;
    try {
      if (fp) {
        const p = byPid(pid);
        if (!p) return;
        if (fp === 'open') { onOpen(await projRead(pid), p); return; }
        if (fp === 'copy') { await onSaveCopy(await projRead(pid)); await load(); return; }
        if (fp === 'file') { const d = await projRead(pid); onDownload(d); return; }
        if (fp === 'del') {
          const cur = current().pids.includes(pid);
          if (!confirm(`Удалить проект «${p.name}»?${projIsFolder() ? ' Файл попадёт в Корзину.' : ''}${cur ? ' Он открыт сейчас: при следующей правке сохранится снова.' : ''}`)) return;
          await projDelete(pid); await load(); return;
        }
      }
      if ('fs' in b.dataset) { st.show = b.dataset.fs; draw(); return; }
      if (fa === 'legal') openLegal(b.dataset.doc);
      if (fa === 'revoke' && confirm('Отозвать согласие? Программа снова попросит принять условия, а без согласия работать в ней нельзя. Ваши файлы останутся.')) { revokeConsent(); draw(); ensureConsent({ onDone: draw }); }
      if (fa === 'new') onNew();
      if (fa === 'newroom') onNewRoom();
      if (fa === 'openfile') onOpenFile();
      if (fa === 'copycur') { await onSaveCopy(null); await load(); }
      if (fa === 'projdir') projOpenFolder();
      if (fa === 'syncto' || fa === 'syncpick' || fa === 'synclocal') {
        const dir = fa === 'syncto' ? b.dataset.path : fa === 'synclocal' ? sync.defaultHome : await DT().sync.choose();
        if (!dir) return;
        if (!confirm(`Перенести проекты и библиотеку в папку «${dir}»? Всё скопируется туда, старая папка останется на месте как запасная копия.`)) return;
        st.busy = 'Переношу проекты и библиотеку… Большая библиотека может копироваться несколько минут.'; draw();
        const r = await DT().sync.move(dir);
        st.busy = ''; await onMoved?.();
        alert(`Готово. Теперь файлы хранятся в «${r.home}». Перенесено проектов: ${r.proj}, записей библиотеки: ${r.lib}${r.same ? `, уже были там: ${r.same}` : ''}.`);
        await load();
      }
      if (fa === 'apsset') {
        const id = host.querySelector('[data-aps="id"]').value, secret = host.querySelector('[data-aps="secret"]').value;
        st.busy = 'Проверяю ключи у Autodesk…'; draw();
        const r = await DT().aps.set(id, secret);
        st.busy = ''; await load(); if (!r.ok) { st.err = r.error; st.open.aps = true; draw(); } return;
      }
      if (fa === 'apsclear' && confirm('Удалить ключи Autodesk с этого компьютера? Онлайн-преобразование выключится.')) { await DT().aps.clear(); await load(); }
      if (fa === 'libdir') libOpen();
      if (fa === 'tolib') onToLib();
      if (fa === 'datadir') DT()?.data?.open();
      if (fa === 'texclear' && confirm('Очистить готовые текстуры? Они нарисуются заново, когда понадобятся (это несколько секунд).')) { await texCacheClear(); await load(); }
      if (fa === 'persist') { try { await navigator.storage.persist(); } catch { /* браузер отказал */ } await load(); }
      if (fl === 'show') onLibShow(id);
      if (fl === 'del') { const e = lib.list().find((x) => x.id === id); if (e && confirm(`Удалить «${e.name}» из загрузок? В помещениях вместо модели останется коробка.`)) { await onLibDel(e); draw(); } }
      if (fe === 'open') await DT().exp.open(id);
      if (fe === 'show') await DT().exp.show(id);
      if (fe === 'forget') { await DT().exp.forget(id); await load(); }
    } catch (err) { st.err = String(err.message || err); draw(); }
  });

  return { render: () => { draw(); load(); }, reload: load, st, when: (t) => whenText(t) };
}
