// Закупка по поставщикам: у кого что берём, список и сообщение каждому. Поставщики хранятся вместе с прайсом мастерской.
//   prices.sup = [{ id, name, note }],  prices.supOf = { ключ прайса | 'g|раздел' : id | '' }
import { xlsx } from './xlsx.js';

export const SUP_MAX = 30;
export function normSup(p) {
  const sup = [], seen = new Set();
  for (const s of Array.isArray(p?.sup) ? p.sup : []) { const id = String(s?.id || '').slice(0, 24), name = String(s?.name || '').trim().slice(0, 60); if (!id || !name || seen.has(id) || sup.length >= SUP_MAX) continue; seen.add(id); sup.push({ id, name, note: String(s.note || '').slice(0, 200) }); }
  const supOf = {}; for (const [k, v] of Object.entries(p?.supOf || {})) if (v === '' || seen.has(v)) supOf[String(k)] = String(v);
  return { sup, supOf };
}
export function addSup(prices, name) {
  const n = String(name || '').trim().slice(0, 60); if (!n || (prices.sup ||= []).length >= SUP_MAX) return null;
  const old = prices.sup.find((s) => s.name.toLowerCase() === n.toLowerCase()); if (old) return old;
  let i = prices.sup.length + 1; while (prices.sup.some((s) => s.id === `s${i}`)) i++;
  const s = { id: `s${i}`, name: n, note: '' }; prices.sup.push(s); return s;
}
export function dropSup(prices, id) { prices.sup = (prices.sup || []).filter((s) => s.id !== id); for (const [k, v] of Object.entries(prices.supOf || {})) if (v === id) delete prices.supOf[k]; }
// у кого берём строку: своё назначение строки важнее назначения раздела. '' у строки = «без поставщика», хотя у раздела он есть
export const supOf = (prices, key, group) => prices.supOf?.[key] ?? prices.supOf?.[`g|${group}`] ?? '';
export function setSup(prices, key, id, group = null) {
  const o = (prices.supOf ||= {});
  if (group == null) { if (id) o[key] = id; else delete o[key]; return; } // раздел целиком
  if ((o[`g|${group}`] ?? '') === id) delete o[key]; else o[key] = id;
}
// раздел целиком одному: строки раздела теряют свои назначения
export function setGroupSup(prices, bill, group, id) { setSup(prices, `g|${group}`, id); for (const r of bill.find((g) => g.group === group)?.rows || []) delete prices.supOf[r.key]; }
// Счёт материалов → по поставщикам, в порядке списка; без поставщика — в конце. rows: { …строка, group, price, sum }
export function bySupplier(est, prices) {
  const out = (prices.sup || []).map((s) => ({ ...s, rows: [], sum: 0, miss: 0 })), no = { id: '', name: 'Без поставщика', note: '', rows: [], sum: 0, miss: 0 };
  for (const g of est.groups) for (const r of g.rows) { const id = supOf(prices, r.key, g.group), t = out.find((x) => x.id === id) || no; t.rows.push({ ...r, group: g.group }); if (r.sum == null) t.miss++; else t.sum = Math.round((t.sum + r.sum) * 100) / 100; }
  return [...out, no].filter((x) => x.rows.length);
}
// строки раздела → счёт для supplierText
export const asBill = (rows) => { const m = new Map(); for (const r of rows) { if (!m.has(r.group)) m.set(r.group, []); m.get(r.group).push(r); } return [...m].map(([group, rs]) => ({ group, rows: rs })); };
const art = (arts, r) => (r.group === 'Фурнитура' && arts ? arts(r.name) || [] : []);
const lines = (rows, arts, money) => { let n = 0; return rows.map((r) => { const a = art(arts, r); return [++n, a.map((x) => (a.length > 1 ? `${x.art} × ${x.n}` : x.art)).join('; '), r.name, r.qty, r.unit, r.note || '', ...(money ? [r.price ?? '', r.sum ?? ''] : [])]; }); };
const HEAD = ['№', 'Артикул', 'Наименование', 'Кол-во', 'Ед.', 'Примечание'];
// Книга Excel: лист на поставщика. money — свои цены (для себя); поставщику уходит книга без них
export function buyXlsx(list, { arts = null, money = false, cur = '' } = {}) {
  const sheets = list.map((s) => ({ name: s.name, head: [...HEAD, ...(money ? [`Цена, ${cur}`, `Сумма, ${cur}`] : [])], rows: [...lines(s.rows, arts, money), ...(money ? [['', '', 'Итого', '', '', '', '', s.sum]] : [])], foot: money ? 1 : 0 }));
  if (money && list.length > 1) sheets.unshift({ name: 'Сводка', head: ['Поставщик', 'Позиций', 'Без цены', `Сумма, ${cur}`], rows: [...list.map((s) => [s.name, s.rows.length, s.miss || '', s.sum]), ['Итого', list.reduce((a, s) => a + s.rows.length, 0), list.reduce((a, s) => a + s.miss, 0) || '', Math.round(list.reduce((a, s) => a + s.sum, 0) * 100) / 100]], foot: 1 });
  return xlsx(sheets);
}
