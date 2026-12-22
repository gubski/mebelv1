// «Мои каталоги» в окне каталога фурнитуры: загрузить каталог производителя (PDF), прайс (CSV, Excel) или файл программы,
// найти артикул, добавить в изделие, скачать каталог и список фурнитуры. Разбор — hwbook.js, хранение — библиотека (kind 'hwbook').
import { bookCsv, bookFromTable, bookJson, csvRows, itemNote, itemTitle, mergeRows, newBook, normBook, pageRows, searchBooks, xlsxRows } from './hwbook.js';
import { addedName, orderCsv, orderRows, pricesFrom } from './hworder.js';
import { libAll, libPut, libDel, newEntry, fileBlob } from './library.js';
import { loadPrices, savePrices } from './prices.js';
import { newId } from './model.js';
import { tr } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ru = (v) => String(v).replace('.', ',');
const decode = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1251').decode(buf); } };

export function createBooks({ get, commit, note, download, pieces, rerender, canAdd }) {
  let books = [], ready = false, host = null, busy = null;
  const st = { q: '', book: '' };
  async function load() {
    const out = [];
    for (const e of (await libAll()).filter((x) => x.kind === 'hwbook' && x.files?.[0])) {
      try { const b = normBook(JSON.parse(await (await fileBlob(e, e.files[0])).text()), e.name); if (b) out.push({ ...b, id: e.id, name: e.name || b.name, e }); } catch (err) { /* файл испорчен — пропускаем */ }
    }
    books = out; ready = true; draw();
  }
  async function readPdf(file, step) {
    const lib = await (await import('./sketchui.js')).loadPdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise, rows = [];
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        if (busy?.stop) return null;
        const p = await doc.getPage(n), c = await p.getTextContent();
        rows.push(...pageRows(c.items.map((i) => [i.transform[4], i.transform[5], i.width, i.str]), n)); p.cleanup();
        if (n % 5 === 0 || n === doc.numPages) step(n, doc.numPages, rows.length);
      }
    } finally { doc.destroy(); }
    return mergeRows(rows);
  }
  async function add(file) {
    if (busy) return;
    const base = file.name.replace(/\.[^.]+$/, ''), ext = (/\.([^.]+)$/.exec(file.name)?.[1] || '').toLowerCase();
    busy = { name: file.name, text: '', stop: false }; draw();
    try {
      let items = null, name = base.replace(/\$\w+/g, ' ').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(), from = file.name;
      if (ext === 'pdf') items = await readPdf(file, (n, all, k) => { busy.text = `${n} / ${all}`; busy.k = n / all; busy.found = k; tick(); });
      else if (ext === 'xlsx') items = bookFromTable(xlsxRows(new Uint8Array(await file.arrayBuffer())));
      else if (ext === 'json') { const b = normBook(JSON.parse(await file.text()), name); if (!b) throw new Error(tr('это не каталог фурнитуры из этой программы')); items = b.items; name = b.name; from = b.from || from; }
      else if (['csv', 'txt', 'tsv'].includes(ext)) items = bookFromTable(csvRows(decode(await file.arrayBuffer())));
      else throw new Error(tr('подходят PDF, Excel (.xlsx), CSV и файл каталога из программы (.json)'));
      if (!items) { note('Загрузка остановлена.'); return; }
      if (!items.length) throw new Error(tr('артикулов в файле не нашлось. Если это скан, в нём нет текста — нужен PDF с текстом или прайс Excel'));
      const b = newBook(name, from, items), blob = new Blob([bookJson(b)], { type: 'application/json' });
      await libPut(newEntry({ kind: 'hwbook', name: b.name, cat: 'Каталог фурнитуры', source: from, files: [{ name: 'book.json', size: blob.size, blob }], size: blob.size }));
      await load(); note(`Каталог «${b.name}» загружен: ${b.items.length} артикулов.`);
    } catch (err) { note(`Каталог не загрузился: ${err.message || err}`); } finally { busy = null; draw(); }
  }
  // ---------- экран ----------
  const tick = () => { const p = host?.querySelector('.hb-prog'); if (!p) return; p.querySelector('i').style.width = `${Math.round((busy.k || 0) * 100)}%`; p.querySelector('span').textContent = `${tr('Страница')} ${busy.text} · ${tr('найдено артикулов')}: ${busy.found || 0}`; };
  function listHtml() {
    if (!books.length) return `<div class="hb-empty"><b>Здесь будут ваши каталоги</b><p class="hint">Загрузите PDF-каталог производителя с артикулами или прайс поставщика в Excel или CSV. Файл читается на этом компьютере и никуда не отправляется.</p></div>`;
    const { hits, total } = searchBooks(books, st.q, { book: st.book });
    if (!hits.length) return '<p class="hint">Ничего не нашлось. Уберите часть условий.</p>';
    const inM = new Map((get().m.hwAdd || []).map((a) => [a.art || a.name, a.n]));
    return hits.map(({ b, i, n }) => { const have = inM.get(i.art || itemTitle(i)); return `<div class="hb-i"><code>${esc(i.art || '—')}</code><span class="hwc-n"><b>${esc(itemTitle(i))}</b><small>${esc(itemNote(i))}</small></span>
      <small class="hb-src">${i.page ? `стр. файла ${i.page}` : ''}${i.price ? ` ${ru(i.price)}` : ''}${books.length > 1 ? `<br>${esc(b.name)}` : ''}</small>
      ${canAdd() ? `<button data-hb="add" data-b="${esc(b.id)}" data-n="${n}">${have ? `Ещё одну (${have})` : 'В изделие'}</button>` : '<span></span>'}</div>`; }).join('') + (total > hits.length ? `<p class="hint">Показаны первые ${hits.length} из ${total}. Уточните поиск.</p>` : '');
  }
  function draw() {
    if (!host?.isConnected) return;
    const priced = books.some((b) => b.items.some((i) => i.price > 0));
    host.innerHTML = `<div class="hb-top"><input type="search" data-hbq value="${esc(st.q)}" placeholder="Артикул, название или размер" aria-label="Поиск по моим каталогам">
        <select data-hbs aria-label="Каталог"><option value="">Все каталоги</option>${books.map((b) => `<option value="${esc(b.id)}" ${st.book === b.id ? 'selected' : ''}>${esc(b.name)} (${b.items.length})</option>`).join('')}</select>
        <label class="btn pri hb-load">Загрузить каталог<input type="file" accept=".pdf,.xlsx,.csv,.txt,.tsv,.json" ${busy ? 'disabled' : ''}></label></div>
      ${busy ? `<div class="hb-prog"><b>${esc(busy.name)}</b><span>Читаю файл…</span><div><i style="width:0"></i></div><button data-hb="stop">Остановить</button></div>` : ''}
      <div class="hwc-l hb-l">${ready ? listHtml() : '<p class="hint">Открываю каталоги…</p>'}</div>
      ${books.length ? `<div class="hb-books">${books.map((b) => `<div><b>${esc(b.name)}</b><small>${b.items.length} артикулов</small><button data-hb="csv" data-b="${esc(b.id)}">Скачать CSV</button><button data-hb="json" data-b="${esc(b.id)}" title="Файл для другого компьютера с этой программой">Скачать файл</button><button data-hb="del" data-b="${esc(b.id)}">Удалить</button></div>`).join('')}</div>` : ''}
      <div class="row2 hb-foot"><button data-hb="order">Скачать список фурнитуры</button>${priced ? '<button data-hb="prices">Взять цены по артикулам</button>' : ''}</div>`;
    if (busy) tick();
  }
  function mount(el) { host = el; el.onclick = (e) => { const b = e.target.closest('[data-hb]'); if (b) act(b); };
    el.oninput = (e) => { if (e.target.dataset.hbq !== undefined) { st.q = e.target.value; host.querySelector('.hb-l').innerHTML = listHtml(); } };
    el.onchange = (e) => { if (e.target.type === 'file') { const f = e.target.files[0]; e.target.value = ''; if (f) add(f); } else if (e.target.dataset.hbs !== undefined) { st.book = e.target.value; host.querySelector('.hb-l').innerHTML = listHtml(); } };
    el.ondragover = (e) => e.preventDefault(); el.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer.files[0]; if (f) add(f); };
    draw(); if (!ready) load(); }
  function order() {
    const ps = pieces(), rows = orderRows(ps.list); if (!rows.length) { note('В изделии нет фурнитуры.'); return; }
    download(`${ps.title} — фурнитура.csv`, orderCsv(rows), 'text/csv');
  }
  async function act(b) {
    const a = b.dataset.hb, bk = books.find((x) => x.id === b.dataset.b);
    if (a === 'stop') { if (busy) busy.stop = true; } else if (a === 'order') order();
    else if (a === 'csv') download(`${bk.name}.csv`, bookCsv(bk), 'text/csv'); else if (a === 'json') download(`${bk.name}.json`, bookJson(bk), 'application/json');
    else if (a === 'del') { if (confirm(`${tr('Удалить каталог')} «${bk.name}»?`)) { await libDel(bk.e); if (st.book === bk.id) st.book = ''; await load(); } }
    else if (a === 'add') {
      const i = bk.items[+b.dataset.n], t = itemTitle(i);
      commit((m) => { const l = (m.hwAdd ||= []), h = l.find((x) => (i.art ? x.art === i.art : x.name === t)); if (h) h.n += 1; else l.push({ id: newId('h'), art: i.art, name: t, n: 1, ...(i.unit ? { unit: i.unit } : {}), ...(i.page ? { page: i.page } : {}), ...(i.code ? { code: i.code } : {}), ...(i.brand ? { brand: i.brand } : {}), src: bk.name }); });
      if (i.price > 0) { const P = loadPrices(), k = `hw|${addedName({ name: t, art: i.art })}`; if (P.items[k] == null) { P.items[k] = i.price; savePrices(P); } }
      host.querySelector('.hb-l').innerHTML = listHtml(); note(`Добавлено в изделие: ${t}`);
    } else if (a === 'prices') {
      const r = pricesFrom(pieces().list, books), n = Object.keys(r.set).length, P = loadPrices();
      Object.assign(P.items, r.set); if (n) savePrices(P);
      note(n ? `Цены обновлены: ${n}.${r.miss.length ? ` Нет цены: ${r.miss.slice(0, 6).join(', ')}.` : ''}` : 'Артикулы этого изделия в прайсах не нашлись.'); rerender();
    }
  }
  // добавленное из каталогов — в правой панели: количество и удаление
  function addedHtml() {
    const l = get().m.hwAdd || [];
    return `${l.length ? `<div class="hb-add">${l.map((a) => `<div><span><b>${esc(a.name)}</b><small>${esc([a.art, a.page ? `${tr('стр. файла')} ${a.page}` : '', a.src].filter(Boolean).join(' · '))}</small></span><input type="text" inputmode="decimal" data-hbn="${esc(a.id)}" value="${ru(a.n)}" aria-label="Количество"><button data-hbdel="${esc(a.id)}" title="Убрать из изделия" aria-label="Убрать из изделия">×</button></div>`).join('')}</div>` : ''}
      <div class="row2"><button data-hu="books">Мои каталоги…</button><button data-hu="order">Скачать список</button></div>`;
  }
  function change(t) {
    if (!t.dataset.hbn) return false;
    const v = parseFloat(t.value.replace(',', '.'));
    if (!(v >= 0)) { note('Не понял число.'); rerender(); return true; }
    commit((m) => { const a = m.hwAdd.find((x) => x.id === t.dataset.hbn); if (a) a.n = v; m.hwAdd = m.hwAdd.filter((x) => x.n > 0); }); return true;
  }
  const remove = (id) => commit((m) => { m.hwAdd = (m.hwAdd || []).filter((a) => a.id !== id); });
  return { mount, order, addedHtml, change, remove, load, list: () => books };
}
