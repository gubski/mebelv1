// Список фурнитуры с артикулами: спецификация изделия + подбор Blum + добавленное из своих каталогов. Без экрана.
import { blumParts, blumRef } from './blum.js';

const KIND = [['hinge', /^Петля /], ['slide', /^Направляющие/], ['lock', /^Захваты/], ['lift', /^Подъёмный/], ['push', /^Толкатель/]];
const kindOf = (name) => KIND.find(([, re]) => re.test(name))?.[0] || '';
// строка подбора относится к этой строке спецификации?
const mine = (r, name) => {
  const k = kindOf(name); if (!k || !/Blum/.test(name) && k !== 'push') return false;
  return (r.base === k || k === 'hinge' && r.base === 'plate') && (!r.tag || name.toLowerCase().includes(` ${r.tag.toLowerCase()}`));
};
// Артикулы для строки фурнитуры (или только для одной двери / ящика)
export function artsFor(bp, name, key = '') {
  const q = key.replace(/-(side-[lr]|front|bot|fr|bk)$/, '');
  return bp.rows.filter((r) => mine(r, name)).map((r) => (q ? { ...r, n: r.by[Object.keys(r.by).find((k) => k === q || k.startsWith(`${q}-side`)) || ''] || 0 } : r)).filter((r) => r.n > 0);
}
export const addedName = (a) => `${a.name}${a.art ? `, арт. ${a.art}` : ''}`;
// pieces = [{ m, built, title }] → строки заказа
export function orderRows(pieces) {
  const by = new Map(), put = (o) => { const k = `${o.art}|${o.name}`, r = by.get(k); if (r) { r.n += o.n; if (o.where && !r.where.includes(o.where)) r.where.push(o.where); } else by.set(k, { brand: '', page: '', code: '', url: '', ...o, where: o.where ? [o.where] : [] }); };
  for (const { m, built, title = '' } of pieces) {
    const bp = blumParts(m, built), added = new Map((m.hwAdd || []).map((a) => [addedName(a), a])), used = new Set();
    for (const [name, n] of Object.entries(built.hardware || {})) {
      if (!(n > 0)) continue;
      const a = added.get(name), unit = /, мм$/.test(name) ? 'мм' : /, м²$/.test(name) ? 'м²' : 'шт';
      if (a) { put({ art: a.art || '', name: a.name, n, unit: a.unit || unit, where: title, brand: a.brand || '', page: a.page || '', code: a.code || '', src: a.src || '', spec: name }); continue; }
      const rows = artsFor(bp, name).filter((r) => !used.has(r.id));
      if (!rows.length) { put({ art: '', name: name.replace(/, (мм|м²)$/, ''), n, unit, where: title, spec: name }); continue; }
      for (const r of rows) { used.add(r.id); const ref = blumRef(r.pg) || {}; put({ art: r.art, name: r.name, n: r.n, unit: r.base === 'slide' ? 'пара' : r.base === 'lock' ? 'компл.' : 'шт', where: title, brand: 'Blum', ...ref, spec: name }); }
    }
  }
  return [...by.values()].sort((a, b) => (b.art ? 1 : 0) - (a.art ? 1 : 0) || a.name.localeCompare(b.name, 'ru') || a.art.localeCompare(b.art));
}
const cell = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const orderCsv = (rows) => '\uFEFF' + [['№', 'Артикул', 'Наименование', 'Кол-во', 'Ед.', 'Марка', 'Где', 'Стр. каталога', 'Веб-код', 'Ссылка'],
  ...rows.map((r, i) => [i + 1, r.art, r.name, String(Math.round(r.n * 100) / 100).replace('.', ','), r.unit, r.brand, r.where.join(', '), r.page, r.code, r.url])].map((r) => r.map(cell).join(';')).join('\r\n');
// Цены из загруженных прайсов: цена строки спецификации = сумма её артикулов. Возвращает { set: {ключ прайса: цена}, miss: [артикулы] }
export function pricesFrom(pieces, books) {
  const P = new Map(), key = (a) => String(a).replace(/[\s.]/g, '').toUpperCase(), sum = {}, qty = {}, bad = new Set(), miss = new Set();
  for (const b of books) for (const i of b.items) if (i.art && i.price > 0 && !P.has(key(i.art))) P.set(key(i.art), i.price);
  for (const r of orderRows(pieces)) {
    if (!r.art) continue;
    const v = P.get(key(r.art)); if (!v) { bad.add(r.spec); miss.add(r.art); continue; }
    sum[r.spec] = (sum[r.spec] || 0) + v * r.n;
  }
  for (const { built } of pieces) for (const [k, n] of Object.entries(built.hardware || {})) qty[k] = (qty[k] || 0) + n;
  return { set: Object.fromEntries(Object.entries(sum).filter(([k]) => !bad.has(k) && qty[k] > 0).map(([k, v]) => [`hw|${k}`, Math.round((v / qty[k]) * 100) / 100])), miss: [...miss] };
}
