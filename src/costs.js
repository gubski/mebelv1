// «Стоимость»: пока только количества — что и сколько купить (листы, кромка, столешница, фурнитура).
// Цен нет: владелец добавит прайс позже. Модуль чистый, без DOM-зависимостей в расчёте.
import { nestGroups } from './nesting.js';
import { MAT_NAMES } from './export.js';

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
      name: `${MAT_NAMES[g.mat] || g.mat} ${g.T} мм${g.decorName && g.decorName !== MAT_NAMES[g.mat] ? ' · ' + g.decorName : ''}`,
      qty: g.sheets.length + g.unplaced.length, unit: 'лист',
      note: `${rules.sheetL} × ${rules.sheetW} мм; деталей ${ru(r2(area))} м², заполнение ${Math.round(util * 100)}%${g.unplaced.length ? `; ${g.unplaced.length} дет. больше листа` : ''}`,
      key: `sheet|${g.mat}|${g.T}|${g.decor || ''}`, area,
    };
  });
  if (sheets.length) out.push({ group: 'Плитные материалы', rows: sheets });

  // столешница: готовая длина, не из листа
  const tops = parts.filter((p) => p.mat === 'top');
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
  for (const p of parts) (p.edges || []).forEach((e, i) => { if (e) edge[e] = (edge[e] || 0) + (i < 2 ? p.L : p.Wd) / 1000; });
  const er = Object.entries(edge).sort((a, b) => b[0] - a[0]).map(([e, len]) => ({
    name: `Кромка ${ru(e)} мм`, qty: r1(len * (1 + reserve)), unit: 'м', note: `по деталям ${ru(r1(len))} м + запас ${Math.round(reserve * 100)}%`, key: `edge|${e}`,
  }));
  if (er.length) out.push({ group: 'Кромка', rows: er });

  // фурнитура как есть (названия уже человеческие)
  // «…, мм» в названии — это погонаж (штанга, профиль): считаем в метрах
  const hw = Object.entries(hardware || {}).filter(([, n]) => n > 0).sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(([k, n]) => {
    const mm = /,\s*мм$/.test(k);
    return mm ? { name: k.replace(/,\s*мм$/, ''), qty: r2(n / 1000), unit: 'м', note: `всего ${n} мм`, key: `hw|${k}` } : { name: k, qty: n, unit: 'шт', note: '', key: `hw|${k}` };
  });
  if (hw.length) out.push({ group: 'Фурнитура', rows: hw });
  return out;
}

export function billCSV(bill, title = '') {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [title ? q(title) : null, ['Раздел', 'Позиция', 'Количество', 'Ед.', 'Примечание', 'Цена за ед.', 'Сумма'].map(q).join(';')].filter(Boolean);
  for (const g of bill) for (const r of g.rows) lines.push([g.group, r.name, String(r.qty).replace('.', ','), r.unit, r.note, '', ''].map(q).join(';'));
  return '﻿' + lines.join('\r\n');
}

// Вкладка «Стоимость». get(scope) → { parts, hardware, rules, title, hasRoom }.
export function createCost(host, { get, download }) {
  const st = { scope: 'item', reserve: 10 };
  function render() {
    const d = get(st.scope);
    if (!d.hasRoom) st.scope = 'item';
    const bill = billOfMaterials(d.parts, d.hardware, d.rules, { edgeReserve: st.reserve / 100 });
    const n = bill.reduce((s, g) => s + g.rows.length, 0);
    host.innerHTML = `<div class="tools cost-tools">
        ${d.hasRoom ? `<span class="seg"><button data-cs="item" aria-pressed="${st.scope === 'item'}">Изделие</button><button data-cs="room" aria-pressed="${st.scope === 'room'}">Всё помещение</button></span>` : ''}
        <label class="inl">Запас кромки, % <input type="number" min="0" max="50" step="1" value="${st.reserve}" data-cr="1" style="width:64px"></label>
        <span class="sp"></span>
        <button data-cx="csv">Скачать список (Excel)</button><button data-cx="print">Печать</button>
      </div>
      <div class="cost-body">
        <h2>${esc(d.title)}: что купить</h2>
        <p class="hint">Количества считаются по деталям и карте раскроя. Цены и итоговая сумма появятся позже — в выгрузке для Excel уже есть пустые колонки «Цена за ед.» и «Сумма».</p>
        ${n ? bill.map((g) => `<h3>${esc(g.group)}</h3><table class="cost-t"><colgroup><col><col class="cq"><col class="cu"><col class="cn"></colgroup><thead><tr><th>Позиция</th><th class="n">Кол-во</th><th>Ед.</th><th>Примечание</th></tr></thead><tbody>
          ${g.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${ru(r.qty)}</td><td>${r.unit}</td><td class="nt">${esc(r.note)}</td></tr>`).join('')}</tbody></table>`).join('') : '<p>Пока нечего считать.</p>'}
      </div>`;
  }
  host.addEventListener('click', (e) => {
    const t = e.target.closest('[data-cs],[data-cx]');
    if (!t) return;
    if (t.dataset.cs) { st.scope = t.dataset.cs; render(); return; }
    const d = get(st.scope);
    if (t.dataset.cx === 'csv') download(`${d.title} — что купить.csv`, billCSV(billOfMaterials(d.parts, d.hardware, d.rules, { edgeReserve: st.reserve / 100 }), d.title), 'text/csv');
    if (t.dataset.cx === 'print') { document.body.classList.add('print-cost'); window.print(); }
  });
  host.addEventListener('change', (e) => { if (e.target.dataset.cr) { st.reserve = Math.max(0, Math.min(50, +e.target.value || 0)); render(); } });
  addEventListener('afterprint', () => document.body.classList.remove('print-cost'));
  return { render, st };
}
