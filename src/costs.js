// «Стоимость»: что и сколько купить (листы, кромка, столешница, фурнитура) и почём.
// Цены — прайс мастерской (prices.js), расчёт чистый, без DOM.
import { edgeMm } from './shape.js';
import { nestGroups } from './nesting.js';
import { toOrder } from './materials.js';
import { MAT_NAMES, matName } from './export.js';
import { pricesFor } from './standards.js';
import { addSup, asBill, buyXlsx, bySupplier, dropSup, setGroupSup, setSup, supOf } from './buy.js';
import { XLSX_TYPE, xlsx } from './xlsx.js';
import { trText } from './i18n.js';
import { WORK, estimate, money, loadPrices, savePrices, normPrices, supplierText, quoteHtml } from './prices.js';

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const ru = (x) => String(x).replace('.', ',');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Ведомость: группы строк { group, rows: [{ name, qty, unit, note }] }.
// opts.edgeReserve — запас на кромку (доля), opts.grain — раскрой с учётом текстуры.
export function billOfMaterials(parts, hardware, rules, opts = {}) {
  const reserve = opts.edgeReserve ?? 0.1;
  const out = [];

  // плиты: число листов по карте раскроя (как в «Мастерской»)
  const sheets = nestGroups(parts, rules, { grain: !!opts.grain }).map((g) => {
    const area = g.items.reduce((s, it) => s + (it.L * it.W) / 1e6, 0);
    const util = g.sheets.length ? g.sheets.reduce((s, sh) => s + sh.util, 0) / g.sheets.length : 0;
    return {
      name: `${matName(g)} ${g.T} мм${g.decorName && g.decorName !== MAT_NAMES[g.mat] ? ' · ' + g.decorName : ''}`,
      qty: g.sheets.length + g.unplaced.length, unit: 'лист',
      note: `${g.size[0]} × ${g.size[1]} мм; деталей ${ru(r2(area))} м², заполнение ${Math.round(util * 100)}%${g.unplaced.length ? `; ${g.unplaced.length} дет. больше листа` : ''}`,
      key: `sheet|${g.mk || (g.sheet ? 'mdf' : g.mat)}|${g.T}|${g.decor || ''}${g.sideSig ? `|${g.sideSig}` : ''}`, area,
    };
  });
  if (sheets.length) out.push({ group: 'Плитные материалы', rows: sheets });

  // стекло заказывают в размер: площадь по толщине
  const gl = new Map();
  for (const p of parts) if (p.mat === 'glass') { const q = gl.get(p.T) || { a: 0, n: 0 }; q.a += (p.L * p.Wd) / 1e6; q.n++; gl.set(p.T, q); }
  if (gl.size) out.push({ group: 'Стекло', rows: [...gl].map(([T, q]) => ({ name: `Стекло закалённое ${T} мм`, qty: r2(q.a), unit: 'м²', note: `${q.n} шт в размер, края полированные`, key: `glass|${T}` })) });

  // зеркало, металл, камень и стекло как материал детали: тоже в размер, по площади
  const or = new Map();
  for (const p of parts) if (p.order && p.mat !== 'glass') {
    const k = `${p.mk}|${p.T}|${p.decor || ''}`, q = or.get(k) || { k, p, a: 0, n: 0 };
    q.a += (p.L * p.Wd) / 1e6; q.n++; or.set(k, q);
  }
  if (or.size) out.push({ group: 'Заказ в размер', rows: [...or.values()].map(({ k, p, a, n }) => ({ name: `${p.mkName} ${p.T} мм${p.decor ? ' · ' + p.decorName : ''}`, qty: r2(a), unit: 'м²', note: `${n} шт в размер`, key: `order|${k}` })) });

  // покупные фасады (алюминиевая рамка): штуками по размерам
  const bought = parts.filter((p) => p.buy);
  if (bought.length) {
    const by = new Map();
    for (const p of bought) { const w = Math.round(p.box[3]), h = Math.round(p.box[4]), k = `${p.name}|${w}|${h}`; const x = by.get(k) || { name: p.name, w, h, n: 0 }; x.n++; by.set(k, x); }
    out.push({ group: 'Фасады покупные', rows: [...by.values()].map((x) => ({ name: `${x.name} в алюминиевой рамке ${x.w} × ${x.h} мм`, qty: x.n, unit: 'шт', note: 'заказ у поставщика профиля', key: `buy|${x.w}|${x.h}` })) });
  }

  // столешница: готовая длина, не из листа
  const tops = parts.filter((p) => p.mat === 'top' && !p.mk);
  if (tops.length) {
    const byT = new Map();
    for (const p of tops) { const k = `${p.T}|${p.Wd}`; const x = byT.get(k) || { T: p.T, Wd: p.Wd, L: [], name: p.decorName }; x.L.push(Math.round(p.L)); byT.set(k, x); }
    out.push({ group: 'Столешница', rows: [...byT.values()].map((x) => ({
      name: `Столешница ${x.T} мм, глубина ${Math.round(x.Wd)}${x.name ? ' · ' + x.name : ''}`,
      qty: r2(x.L.reduce((s, l) => s + l, 0) / 1000), unit: 'м',
      note: `куски: ${x.L.join(', ')} мм`, key: `top|${x.T}|${x.Wd}`,
    })) });
  }

  // кромка по толщинам, с запасом на торцовку
  const edge = {};
  for (const p of parts) for (const [e, mm] of Object.entries(edgeMm(p))) edge[e] = (edge[e] || 0) + mm / 1000;
  const er = Object.entries(edge).sort((a, b) => b[0] - a[0]).map(([e, len]) => ({
    name: `Кромка ${ru(e)} мм`, qty: r1(len * (1 + reserve)), unit: 'м', note: `по деталям ${ru(r1(len))} м + запас ${Math.round(reserve * 100)}%`, key: `edge|${e}`, raw: r1(len),
  }));
  if (er.length) out.push({ group: 'Кромка', rows: er });

  // фурнитура как есть (названия уже человеческие)
  // «…, мм» в названии — это погонаж (штанга, профиль): считаем в метрах
  const hw = Object.entries(hardware || {}).filter(([, n]) => n > 0).sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(([k, n]) => {
    const mm = /,\s*мм$/.test(k);
    if (/,\s*м²$/.test(k)) return { name: k.replace(/,\s*м²$/, ''), qty: r2(n), unit: 'м²', note: '', key: `hw|${k}` };
    return mm ? { name: k.replace(/,\s*мм$/, ''), qty: r2(n / 1000), unit: 'м', note: `всего ${n} мм`, key: `hw|${k}` } : { name: k, qty: n, unit: 'шт', note: '', key: `hw|${k}` };
  });
  if (hw.length) out.push({ group: 'Фурнитура', rows: hw });
  return out;
}

export function billCSV(bill, title = '', est = null, cur = '') {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const num = (x) => (x === null || x === undefined ? '' : String(x).replace('.', ','));
  const lines = [title ? q(title) : null, ['Раздел', 'Позиция', 'Количество', 'Ед.', 'Примечание', `Цена за ед.${cur ? ', ' + cur : ''}`, `Сумма${cur ? ', ' + cur : ''}`].map(q).join(';')].filter(Boolean);
  const src = est ? est.groups : bill;
  for (const g of src) for (const r of g.rows) lines.push([g.group, r.name, num(r.qty), r.unit, r.note, num(r.price), num(r.sum)].map(q).join(';'));
  if (est) {
    for (const w of est.work) lines.push(['Работа', w.name, w.pct ? '' : num(w.qty), w.pct ? '' : w.unit, w.pct ? `${num(w.price)}% от материалов` : '', w.pct ? '' : num(w.price), num(w.sum)].map(q).join(';'));
    lines.push('', ['Итого', 'Материалы', '', '', '', '', num(est.mat)].map(q).join(';'));
    lines.push(['Итого', 'Работа', '', '', '', '', num(est.workSum)].map(q).join(';'));
    lines.push(['Итого', 'Себестоимость', '', '', '', '', num(est.cost)].map(q).join(';'));
    lines.push(['Итого', 'Цена для клиента', '', '', '', '', num(est.client)].map(q).join(';'));
  }
  return '\ufeff' + lines.join('\r\n');
}

// Расчёт книгой Excel: материалы и работа, итоги отдельным листом
export function estXlsx(est, cur = '') {
  const c = cur ? `, ${cur}` : '';
  return xlsx([
    { name: 'Материалы', head: ['Раздел', 'Наименование', 'Кол-во', 'Ед.', 'Примечание', `Цена${c}`, `Сумма${c}`], rows: est.groups.flatMap((g) => g.rows.map((r) => [g.group, r.name, r.qty, r.unit, r.note || '', r.price ?? '', r.sum ?? ''])) },
    { name: 'Работа', head: ['Работа', 'Кол-во', 'Ед.', `Цена${c}`, `Сумма${c}`], rows: est.work.map((w) => (w.pct ? [w.name, w.price, '% от материалов', '', w.sum] : [w.name, w.qty, w.unit, w.price, w.sum])) },
    { name: 'Итоги', head: ['Итого', `Сумма${c}`], rows: [['Материалы', est.mat], ['Работа', est.workSum], ['Себестоимость', est.cost], ['Наценка', est.markup], ['Цена для клиента', est.client]], foot: 1, filter: false },
  ].filter((s) => s.rows.length));
}
// Вкладка «Стоимость». get(scope) → { parts, hardware, rules, title, hasRoom, holes, size, img: async () → dataURL }.
export function createCost(host, { get, download, copy }) {
  const st = { scope: 'item', reserve: 10, pop: null };
  let prices = loadPrices();
  let cur = null; // последний расчёт: { d, bill, est }
  const save = () => savePrices(prices);
  const calc = () => {
    const d = get(st.scope);
    if (!d.hasRoom) st.scope = 'item';
    const bill = billOfMaterials(d.parts, d.hardware, d.rules, { edgeReserve: st.reserve / 100 });
    return (cur = { d, bill, est: estimate(bill, { holes: d.holes || 0 }, pricesFor(prices, d)) });
  };
  const M = (x) => money(x, prices.cur);
  const inp = (attr, v, extra = '') => `<input type="number" min="0" step="any" inputmode="decimal" ${attr} value="${v ?? ''}" placeholder="—" ${extra}>`;
  // наценка и расценки из стандарта изделия правятся в самом стандарте
  const stdMk = () => cur?.d.std?.cost?.markup, stdW = (id) => cur?.d.std?.cost?.work?.[id];
  function totalsHtml(e) {
    return `<div class="ct-sum">
      <div><span>Материалы</span><b data-t="mat">${M(e.mat)}</b></div>
      <div><span>Работа</span><b data-t="work">${M(e.workSum)}</b></div>
      <div><span>Себестоимость</span><b data-t="cost">${M(e.cost)}</b></div>
      <div><span>Наценка</span><b><label class="ct-mk">${stdMk() != null ? inp('disabled title="Из стандарта мастерской"', stdMk()) : inp('data-pm="markup"', prices.markup, 'max="1000"')} %</label></b></div>
      <div class="ct-client"><span>Цена для клиента</span><b data-t="client">${M(e.client)}</b></div>
    </div>
    <p class="hint ct-miss" data-t="miss"${e.missing ? '' : ' hidden'}>Без цены: <b data-t="missn">${e.missing}</b> поз. — впишите цену за единицу в таблице ниже, она запомнится для всех проектов.</p>`;
  }
  function render() {
    const { d, bill, est } = calc();
    const n = bill.reduce((s, g) => s + g.rows.length, 0);
    const f = prices.firm;
    host.innerHTML = `<div class="tools cost-tools">
        ${d.hasRoom ? `<span class="seg"><button data-cs="item" aria-pressed="${st.scope === 'item'}">Изделие</button><button data-cs="room" aria-pressed="${st.scope === 'room'}">Всё помещение</button></span>` : ''}
        <label class="inl">Запас кромки, % <input type="number" min="0" max="50" step="1" value="${st.reserve}" data-cr="1" style="width:64px"></label>
        <span class="sp"></span>
        <button data-cx="quote" class="pri">Коммерческое предложение</button>
        <button data-cx="order" title="Кто что поставляет, список и сообщение каждому">Закупка</button>
        <button data-cx="xls">Excel</button><button data-cx="csv" title="Таблица с разделителями — для других программ">CSV</button><button data-cx="print">Печать</button>
      </div>
      <div class="cost-body">
        <h2>${esc(d.title)}: расчёт</h2>
        ${n ? totalsHtml(est) : ''}
        ${n ? est.groups.map((g) => `<h3>${esc(g.group)} <span class="ct-gs" data-gs="${esc(g.group)}">${g.sum ? M(g.sum) : ''}</span></h3><table class="cost-t ct"><colgroup><col><col class="cq"><col class="cu"><col class="cp"><col class="cs"></colgroup><thead><tr><th>Позиция</th><th class="n">Кол-во</th><th>Ед.</th><th class="n">Цена за ед.</th><th class="n">Сумма</th></tr></thead><tbody>
          ${g.rows.map((r) => `<tr${r.price === null ? ' class="nop"' : ''} data-row="${esc(r.key)}"><td>${esc(r.name)}${r.note ? `<div class="nt">${esc(r.note)}</div>` : ''}</td><td class="n">${ru(r.qty)}</td><td>${r.unit}</td><td class="n">${inp(`data-pk="${esc(r.key)}"`, prices.items[r.key] ?? (r.guess ? '' : null), r.guess ? `placeholder="${r.price}"` : '')}</td><td class="n" data-sum="${esc(r.key)}">${r.sum === null ? '—' : M(r.sum)}</td></tr>`).join('')}</tbody></table>`).join('') : '<p>Пока нечего считать.</p>'}
        ${n ? `<h3>Работа <span class="ct-gs" data-t="work2">${est.workSum ? M(est.workSum) : ''}</span></h3>
        <table class="cost-t ct"><colgroup><col><col class="cq"><col class="cu"><col class="cp"><col class="cs"></colgroup><thead><tr><th>Операция</th><th class="n">Кол-во</th><th>Ед.</th><th class="n">Расценка</th><th class="n">Сумма</th></tr></thead><tbody>
          ${WORK.map((w) => { const q = w.per === 'pct' || w.per === 'fixed' ? '' : ru(est.base[w.per] ?? 0); const s = est.work.find((x) => x.id === w.id);
            return `<tr><td>${w.name}</td><td class="n">${q}</td><td>${w.unit}</td><td class="n">${stdW(w.id) != null ? inp('disabled title="Из стандарта мастерской"', stdW(w.id)) : inp(`data-pw="${w.id}"`, prices.work[w.id])}</td><td class="n" data-wsum="${w.id}">${s ? M(s.sum) : '—'}</td></tr>`; }).join('')}
        </tbody></table>` : ''}
        <details class="ct-firm"${f.name ? '' : ' open'}><summary>Прайс и данные для предложения</summary>
          <div class="ct-grid">
            <label>Название мастерской<input data-pf="name" value="${esc(f.name)}" placeholder="Мебельная мастерская"></label>
            <label>Телефон / мессенджер<input data-pf="phone" value="${esc(f.phone)}"></label>
            <label>Валюта<input data-pc="cur" value="${esc(prices.cur)}" style="width:80px"></label>
            <label>Предложение действует, дней<input type="number" min="1" data-pm="days" value="${prices.days}" style="width:80px"></label>
            <label class="full">Приписка внизу предложения<input data-pf="note" value="${esc(f.note)}" placeholder="Например: предоплата 50%, срок изготовления 3 недели"></label>
          </div>
          <p class="hint">Прайс хранится на этом компьютере и общий для всех проектов. Чтобы перенести его на другой компьютер или отдать коллеге — сохраните в файл.</p>
          <div class="row2"><button data-cx="psave">Сохранить прайс в файл</button><button data-cx="pload">Загрузить прайс из файла</button></div>
        </details>
      </div>${st.pop ? popHtml() : ''}`;
  }
  // обновить суммы на месте — чтобы не терять фокус при вводе цен
  function update() {
    const { est } = calc();
    for (const g of est.groups) {
      const gs = host.querySelector(`[data-gs="${CSS.escape(g.group)}"]`); if (gs) gs.textContent = g.sum ? M(g.sum) : '';
      for (const r of g.rows) {
        const td = host.querySelector(`[data-sum="${CSS.escape(r.key)}"]`); if (td) td.textContent = r.sum === null ? '—' : M(r.sum);
        const tr = host.querySelector(`[data-row="${CSS.escape(r.key)}"]`); if (tr) tr.classList.toggle('nop', r.price === null);
      }
    }
    for (const w of WORK) { const td = host.querySelector(`[data-wsum="${w.id}"]`); const s = est.work.find((x) => x.id === w.id); if (td) td.textContent = s ? M(s.sum) : '—'; }
    const set = (k, v) => { const el = host.querySelector(`[data-t="${k}"]`); if (el) el.textContent = v; };
    set('mat', M(est.mat)); set('work', M(est.workSum)); set('work2', est.workSum ? M(est.workSum) : ''); set('cost', M(est.cost)); set('client', M(est.client)); set('missn', est.missing);
    const mi = host.querySelector('[data-t="miss"]'); if (mi) mi.hidden = !est.missing;
  }
  // окно поверх расчёта: заказ поставщику или предпросмотр предложения
  function popHtml() {
    const p = st.pop;
    if (p.kind === 'order') {
      const list = bySupplier(cur.est, prices), now = list.find((x) => x.id === p.sup) || list[0], sup = prices.sup || [];
      p.sup = now?.id ?? '';
      const opts = (v, none) => `<option value="">${none}</option>${sup.map((s) => `<option value="${esc(s.id)}"${s.id === v ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="+">+ Новый поставщик…</option>`;
      return `<div class="ct-pop" role="dialog" aria-label="Закупка по поставщикам"><div class="ct-box wide by">
        <div class="mh"><h2>Закупка по поставщикам</h2><button class="x" data-cx="close" aria-label="Закрыть">×</button></div>
        ${p.add ? `<form class="by-add" data-by-form><label>Название поставщика<input name="n" maxlength="60" required autocomplete="off"></label><button class="pri">Добавить</button><button type="button" data-cx="byno">Отмена</button></form>` : ''}
        <div class="by-in"><div class="by-list">
          ${cur.bill.map((g) => { const set = prices.supOf?.[`g|${g.group}`] || ''; return `<div class="by-g"><b>${esc(g.group)}</b><select data-bys="g|${esc(g.group)}" aria-label="Поставщик раздела «${esc(g.group)}»">${opts(set, 'Кто поставляет?')}</select></div>
            ${g.rows.map((r) => `<div class="by-r"><span>${esc(r.name)}</span><em>${ru(r.qty)} ${r.unit}</em><select data-bys="${esc(r.key)}" data-byg="${esc(g.group)}" aria-label="Поставщик: ${esc(r.name)}">${opts(supOf(prices, r.key, g.group), '—')}</select></div>`).join('')}`; }).join('')}
        </div><div class="by-msg">
          <div class="seg by-tabs">${list.map((x) => `<button data-byt="${esc(x.id)}" aria-pressed="${x.id === p.sup}">${esc(x.name)} <i>${x.rows.length}</i></button>`).join('')}</div>
          ${now ? `<p class="hint">${now.sum ? `Примерно ${M(now.sum)}${now.miss ? `, без цены: ${now.miss}` : ''}. ` : ''}В сообщении только количества, без ваших цен.</p>
          ${now.id ? `<label class="by-note">Телефон, почта, скидка<input data-byn="${esc(now.id)}" value="${esc(now.note)}" maxlength="200"></label>` : ''}
          <textarea class="ct-txt" readonly>${esc(trText(supplierText(asBill(now.rows), { title: cur.d.title, size: cur.d.size, arts: cur.d.arts })))}</textarea>
          <div class="row2 by-act"><button class="pri" data-cx="ocopy">Скопировать текст</button><button data-cx="osave">Текст в файл</button><button data-cx="oxls">Excel поставщику</button></div>
          <div class="row2 by-act"><button data-cx="oall" title="Все поставщики по листам, с вашими ценами">Вся закупка в Excel (с ценами)</button>${now.id ? '<button class="link danger" data-cx="bydel">Убрать поставщика</button>' : ''}</div>` : ''}
        </div></div>
      </div></div>`;
    }
    return `<div class="ct-pop" role="dialog" aria-label="Коммерческое предложение"><div class="ct-box wide">
      <div class="mh"><h2>Коммерческое предложение</h2><button class="x" data-cx="close" aria-label="Закрыть">×</button></div>
      ${cur.est.missing ? `<p class="hint ct-warn">Не у всех позиций есть цена (${cur.est.missing}) — итог в предложении может быть занижен.</p>` : ''}
      <iframe class="ct-frame" title="Предпросмотр предложения" srcdoc="${esc(p.html)}"></iframe>
      <div class="row2"><button class="pri" data-cx="qprint">Печать / PDF</button><button data-cx="qsave">Сохранить файл</button></div>
    </div></div>`;
  }
  async function openQuote() {
    const { d, bill, est } = calc();
    const img = d.img ? await d.img().catch(() => '') : '';
    const materials = [...new Set([
      ...bill.filter((g) => g.group === 'Плитные материалы' || g.group === 'Столешница').flatMap((g) => g.rows.map((r) => r.name)),
    ])];
    const includes = ['Изготовление по вашим размерам'];
    if (bill.some((g) => g.group === 'Фурнитура')) includes.push('Фурнитура');
    for (const w of est.work) if (['asm', 'inst', 'deliv'].includes(w.id)) includes.push(w.name);
    st.pop = { kind: 'quote', html: quoteHtml({ title: d.title, size: d.size || '', img, materials, includes, total: est.client, prices }), title: d.title };
    render();
  }
  host.addEventListener('click', (e) => {
    const t = e.target.closest('[data-cs],[data-cx],[data-byt]');
    if (!t) return;
    if (t.dataset.byt !== undefined) { st.pop.sup = t.dataset.byt; render(); return; }
    if (t.dataset.cs) { st.scope = t.dataset.cs; render(); return; }
    const a = t.dataset.cx;
    if (a === 'close') { st.pop = null; render(); return; }
    if (a === 'csv') { const { d, bill, est } = calc(); download(`${d.title} — расчёт.csv`, billCSV(bill, d.title, est, prices.cur), 'text/csv'); }
    if (a === 'xls') { const { d, est } = calc(); download(`${d.title} — расчёт.xlsx`, estXlsx(est, prices.cur), XLSX_TYPE); }
    if (a === 'print') { document.body.classList.add('print-cost'); window.print(); }
    if (a === 'quote') openQuote();
    if (a === 'order') { calc(); st.pop = { kind: 'order', sup: null }; render(); }
    const list = () => bySupplier(cur.est, prices), now = () => list().find((x) => x.id === st.pop.sup), file = (n) => `${cur.d.title} — ${n}`;
    if (a === 'byno') { st.pop.add = null; render(); }
    if (a === 'bydel') { if (confirm(`Убрать поставщика «${now().name}»? Его позиции останутся без поставщика.`)) { dropSup(prices, st.pop.sup); save(); st.pop.sup = null; render(); } }
    if (a === 'oxls') download(`${file(now().name)}.xlsx`, buyXlsx([now()], { arts: cur.d.arts }), XLSX_TYPE);
    if (a === 'oall') download(`${file('закупка')}.xlsx`, buyXlsx(list(), { arts: cur.d.arts, money: true, cur: prices.cur }), XLSX_TYPE);
    if (a === 'ocopy') {
      const ta = host.querySelector('.ct-txt');
      const done = () => { t.textContent = 'Скопировано'; setTimeout(() => { t.textContent = 'Скопировать текст'; }, 1500); };
      (copy ? copy(ta.value) : navigator.clipboard.writeText(ta.value)).then(done, () => { ta.focus(); ta.select(); });
    }
    if (a === 'osave') download(`${file(now()?.name || 'заказ поставщику')}.txt`, host.querySelector('.ct-txt').value, 'text/plain');
    if (a === 'qsave') download(`${st.pop.title} — коммерческое предложение.html`, st.pop.html, 'text/html');
    if (a === 'qprint') { try { host.querySelector('.ct-frame').contentWindow.print(); } catch { download(`${st.pop.title} — коммерческое предложение.html`, st.pop.html, 'text/html'); } }
    if (a === 'psave') download('Прайс мастерской.json', JSON.stringify({ prices: 'mebel3d', ...prices }, null, 1), 'application/json');
    if (a === 'pload') {
      const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.json,application/json';
      fi.onchange = async () => {
        try { const p = JSON.parse(await fi.files[0].text()); prices = normPrices(p); save(); render(); } catch { alert('Это не файл прайса.'); }
      };
      fi.click();
    }
  });
  const putSup = (key, g, id) => { if (g == null) setGroupSup(prices, cur.bill, key.slice(2), id); else setSup(prices, key, id, g); if (id) st.pop.sup = id; save(); };
  host.addEventListener('submit', (e) => { if (!e.target.closest('[data-by-form]')) return; e.preventDefault(); const s = addSup(prices, new FormData(e.target).get('n')), q = st.pop.add; if (s && q) putSup(q.key, q.g, s.id); st.pop.add = null; render(); });
  const num = (v) => (v === '' ? undefined : Math.max(0, +v));
  host.addEventListener('input', (e) => {
    const el = e.target, ds = el.dataset;
    if (ds.pk !== undefined) { const v = num(el.value); if (v === undefined || !Number.isFinite(v)) delete prices.items[ds.pk]; else prices.items[ds.pk] = v; }
    else if (ds.pw) { const v = num(el.value); if (v === undefined || !Number.isFinite(v)) delete prices.work[ds.pw]; else prices.work[ds.pw] = v; }
    else if (ds.pm) { const v = num(el.value); prices[ds.pm] = Number.isFinite(v) ? v : (ds.pm === 'days' ? 14 : 0); }
    else if (ds.byn) { const q = prices.sup.find((x) => x.id === ds.byn); if (q) q.note = el.value; save(); return; }
    else if (ds.pf) prices.firm[ds.pf] = el.value;
    else if (ds.pc) prices.cur = el.value.slice(0, 6);
    else return;
    save(); update();
  });
  host.addEventListener('change', (e) => {
    if (e.target.dataset.cr) { st.reserve = Math.max(0, Math.min(50, +e.target.value || 0)); render(); }
    const { bys, byg } = e.target.dataset;
    if (bys !== undefined) {
      const at = host.querySelector('.by-list')?.scrollTop || 0;
      if (e.target.value === '+') { st.pop.add = { key: bys, g: byg ?? null }; render(); host.querySelector('.by-add input').focus(); return; }
      putSup(bys, byg, e.target.value); render(); host.querySelector('.by-list').scrollTop = at;
    }
    if (e.target.dataset.pc) render(); // валюта — перерисовать все суммы
  });
  addEventListener('afterprint', () => document.body.classList.remove('print-cost'));
  return { render, st, prices: () => prices, openQuote };
}
