// Прайс мастерской и расчёт цены: материалы по ведомости + работа + наценка.
// Чистый модуль (без DOM): ведомость берётся из billOfMaterials (costs.js).
// Прайс один на мастерскую (не в проекте): цены за единицу по ключу строки ведомости.

import { normSup } from './buy.js';
const PKEY = 'mebel3d.prices';

export const WORK = [
  // id, название, единица, на что умножается
  { id: 'cut', name: 'Распил', unit: 'лист', per: 'sheets' },
  { id: 'edge', name: 'Кромление', unit: 'м', per: 'edgeM' },
  { id: 'drill', name: 'Присадка', unit: 'отв.', per: 'holes' },
  { id: 'asm', name: 'Сборка', unit: '% от материалов', per: 'pct' },
  { id: 'inst', name: 'Монтаж', unit: '% от материалов', per: 'pct' },
  { id: 'deliv', name: 'Доставка', unit: 'за заказ', per: 'fixed' },
];

export function defaultPrices() {
  return {
    cur: '₽', items: {}, work: {}, markup: 30, days: 14, sup: [], supOf: {},
    firm: { name: '', phone: '', note: '' },
  };
}

export function loadPrices(store = globalThis.localStorage) {
  const d = defaultPrices();
  try {
    const p = JSON.parse(store?.getItem(PKEY) || 'null');
    if (p && typeof p === 'object') return normPrices(p);
  } catch { /* нет хранилища или испорчено */ }
  return d;
}
export function savePrices(p, store = globalThis.localStorage) {
  try { store?.setItem(PKEY, JSON.stringify(p)); } catch { /* нет хранилища */ }
}
// прайс из файла: только известные поля, числа — числа
export function normPrices(p) {
  const d = defaultPrices();
  const num = (v) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : undefined);
  const items = {};
  for (const [k, v] of Object.entries(p.items || {})) { const n = num(v); if (n !== undefined && n >= 0) items[String(k)] = n; }
  const work = {};
  for (const w of WORK) { const n = num(p.work?.[w.id]); if (n !== undefined && n >= 0) work[w.id] = n; }
  return {
    cur: typeof p.cur === 'string' ? p.cur.slice(0, 6) : d.cur,
    items, work,
    ...normSup(p),
    markup: num(p.markup) ?? d.markup,
    days: num(p.days) ?? d.days,
    firm: { name: String(p.firm?.name || ''), phone: String(p.firm?.phone || ''), note: String(p.firm?.note || '') },
  };
}

// Цена строки: точный ключ, для плит — ещё «тот же материал и толщина, любой декор».
export function priceOf(prices, key) {
  if (key in prices.items) return { v: prices.items[key], exact: true };
  if (/^(sheet|order)\|/.test(key)) {
    const [t0, mat, T] = key.split('|');
    const k2 = `${t0}|${mat}|${T}|`;
    if (k2 in prices.items) return { v: prices.items[k2], exact: false };
  }
  return null;
}

const round = (x) => Math.round(x * 100) / 100;

// Расчёт: bill — ведомость, amounts — {holes}, prices — прайс.
// → { groups: [{group, rows:[{…row, price, sum}] , sum}], work: [{id,name,qty,unit,price,sum}], mat, workSum, cost, markup, client, missing }
export function estimate(bill, amounts, prices) {
  let mat = 0, missing = 0;
  const groups = bill.map((g) => {
    let gs = 0;
    const rows = g.rows.map((r) => {
      const p = priceOf(prices, r.key);
      if (!p) { missing++; return { ...r, price: null, sum: null }; }
      const sum = round(p.v * r.qty);
      gs += sum;
      return { ...r, price: p.v, sum, guess: !p.exact };
    });
    mat += gs;
    return { group: g.group, rows, sum: round(gs) };
  });
  const sheets = bill.find((g) => g.group === 'Плитные материалы')?.rows.reduce((s, r) => s + r.qty, 0) || 0;
  const edgeM = bill.find((g) => g.group === 'Кромка')?.rows.reduce((s, r) => s + (r.raw ?? r.qty), 0) || 0;
  const base = { sheets, edgeM: round(edgeM), holes: amounts?.holes || 0 };
  const work = [];
  for (const w of WORK) {
    const price = prices.work[w.id];
    if (!price) continue;
    let qty, sum;
    if (w.per === 'pct') { qty = price; sum = round(mat * price / 100); }
    else if (w.per === 'fixed') { qty = 1; sum = round(price); }
    else { qty = base[w.per]; if (!qty) continue; sum = round(qty * price); }
    work.push({ id: w.id, name: w.name, qty, unit: w.unit, price, sum, pct: w.per === 'pct' });
  }
  const workSum = round(work.reduce((s, w) => s + w.sum, 0));
  const cost = round(mat + workSum);
  const markup = round(cost * (prices.markup || 0) / 100);
  // цена для клиента — до целых (по-человечески)
  const client = Math.round(cost + markup);
  return { groups, work, mat: round(mat), workSum, cost, markup, client, missing, base };
}

// число по-русски: 62 519 или 1 234,5
export function money(x, cur = '') {
  if (x === null || x === undefined) return '—';
  const v = Math.round(x * 100) / 100;
  const [i, f] = Math.abs(v).toFixed(2).split('.');
  const s = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (f !== '00' ? ',' + f : '');
  return (v < 0 ? '−' : '') + s + (cur ? '\u00a0' + cur : '');
}

// Сообщение поставщику: только количества, без цен. groups — какие разделы включить.
// arts(название) → [{art, n}] — артикулы производителя для строки фурнитуры
export function supplierText(bill, { title = '', groups = null, size = '', arts = null } = {}) {
  const ru = (x) => String(x).replace('.', ',');
  const lines = ['Здравствуйте! Подскажите, пожалуйста, цену, наличие и срок поставки по списку.', ''];
  if (title) lines.push(`Заказ: ${title}${size ? ' (' + size + ')' : ''}`, '');
  let n = 0;
  for (const g of bill) {
    if (groups && !groups.includes(g.group)) continue;
    lines.push(`${g.group}:`);
    for (const r of g.rows) { const a = arts?.(r.name) || []; lines.push(`${++n}. ${r.name} — ${ru(r.qty)} ${r.unit}${a.length ? ` (${a.map((x) => `${x.art} × ${ru(x.n)}`).join(', ')})` : ''}`); }
    lines.push('');
  }
  lines.push('Спасибо!');
  return lines.join('\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Коммерческое предложение для клиента: отдельная HTML-страница (печать / PDF).
// Себестоимость и наценку клиент не видит — только итог.
export function quoteHtml({ title, size, img, materials = [], includes = [], total, prices, date = new Date(), no = '' }) {
  const f = prices.firm || {};
  const d = date.toLocaleDateString('ru-RU');
  const until = new Date(date.getTime() + (prices.days || 14) * 864e5).toLocaleDateString('ru-RU');
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Коммерческое предложение — ${esc(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f1ee;color:#1d1f22;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif}
.pg{max-width:820px;margin:24px auto;background:#fff;padding:40px 44px;border-radius:6px}
.hd{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:1px solid #e3e0db;padding-bottom:16px}
.hd b{font-size:18px}.hd .r{text-align:right;color:#666;font-size:13px}
h1{font-size:26px;margin:22px 0 4px;letter-spacing:-.01em}.sz{color:#666;margin:0 0 16px}
.pic{width:100%;border-radius:4px;background:#ECE6DD;display:block;max-height:460px;object-fit:contain}
table{width:100%;border-collapse:collapse;margin:18px 0 4px}td{padding:7px 0;border-bottom:1px solid #eee;vertical-align:top}td:first-child{color:#666;width:34%}
ul{margin:6px 0 0;padding-left:18px}
.tot{display:flex;justify-content:space-between;align-items:baseline;margin-top:22px;padding:16px 20px;background:#f6f4f1;border-radius:6px}
.tot span{color:#555}.tot b{font-size:28px;font-variant-numeric:tabular-nums}
.ft{margin-top:18px;color:#666;font-size:13px}
@media print{body{background:#fff}.pg{margin:0;padding:0;max-width:none}.noprint{display:none}}
.noprint{text-align:center;margin:14px}.noprint button{font:inherit;padding:8px 18px;border-radius:6px;border:1px solid #ccc;background:#fff;cursor:pointer}
</style></head><body>
<div class="noprint"><button onclick="print()">Печать / сохранить в PDF</button></div>
<div class="pg">
<div class="hd"><div><b>${esc(f.name || 'Мебельная мастерская')}</b>${f.phone ? `<br>${esc(f.phone)}` : ''}</div>
<div class="r">Коммерческое предложение${no ? ' № ' + esc(no) : ''}<br>Дата: ${d}</div></div>
<h1>${esc(title)}</h1><p class="sz">${esc(size)}</p>
${img ? `<img class="pic" src="${img}" alt="${esc(title)}">` : ''}
<table>
${materials.length ? `<tr><td>Материалы</td><td>${materials.map(esc).join('<br>')}</td></tr>` : ''}
${includes.length ? `<tr><td>В стоимость входит</td><td><ul>${includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></td></tr>` : ''}
</table>
<div class="tot"><span>Стоимость</span><b>${money(total, prices.cur)}</b></div>
<p class="ft">Предложение действительно до ${until}.${f.note ? ' ' + esc(f.note) : ''}</p>
</div></body></html>`;
}
