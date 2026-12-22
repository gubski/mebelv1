// Свои каталоги фурнитуры: артикулы из PDF-каталога производителя, прайса поставщика (CSV, Excel) или файла программы.
// Чистая логика без экрана. Каталог разбирается на компьютере человека и хранится у него же: в саму программу
// чужие каталоги не входят. Из PDF берутся только факты: артикул, название раздела, размер из той же строки и страница.
import { unzipSync, strFromU8 } from 'fflate';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// похоже ли слово на артикул: 71B3550, 760H5000S, 609.1500, 9 071 205
export function isArt(s) {
  const v = clean(s); if (v.length < 5 || v.length > 24) return false;
  if (/^\d \d{3} \d{3}$/.test(v)) return true;
  if (!/^[A-Z0-9][A-Z0-9.\-/]*[A-Z0-9]$/.test(v)) return false;
  const d = (v.match(/\d/g) || []).length;
  if (/^R\d{4}$/.test(v) || /^R\d+\.\d+$/.test(v)) return false; // цвет RAL, радиус
  if (/^\d+$/.test(v)) return v.length >= 6;
  if (/^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(v) || /^\d{4}[/-]\d{4}$/.test(v)) return false; // дата, «2024/2025»
  if (/^\d+\.\d+$/.test(v)) return v.length >= 6 && /^\d{2,3}\.\d{3,5}$/.test(v);
  return d >= 3 && !/^\d+-\d+$/.test(v) && !/^\d+\/\d+$/.test(v);
}
const CR = /[\u232a\u3009\u27e9\u203a\u00bb]/; // знаки пути в шапке страницы: «Петли 〉 Стандартные»
// Одна страница PDF: items = [[x, y, ширина, текст]] (y вверх). Возвращает строки каталога.
export function pageRows(items, n) {
  const it = items.map(([x, y, w, s]) => ({ x, y, w, s: clean(s) })).filter((o) => o.s);
  if (!it.length) return [];
  const crumb = it.find((o) => CR.test(o.s) && o.s.length > 8), top = Math.max(...it.filter((o) => o !== crumb && !isArt(o.s) && /\p{L}{3}/u.test(o.s) && !(crumb && o.y > crumb.y - 4)).map((o) => o.y), -1);
  const path = crumb ? crumb.s.split(CR).map(clean).filter((s) => s && !/^\d+$/.test(s)) : [];
  if (/index|указател/i.test(path.at(-1) || '')) return [];
  const head = it.filter((o) => Math.abs(o.y - top) < 6 && !/web code|enter it/i.test(o.s)).sort((a, b) => a.x - b.x)[0];
  const under = crumb && it.filter((o) => o.y < crumb.y - 20 && !/web code|enter it|^[A-Z0-9]{6}$/i.test(o.s) && o.x < crumb.x && /\p{L}{3}/u.test(o.s)).sort((a, b) => b.y - a.y || a.x - b.x)[0];
  const title = (under || head)?.s || path.at(-1) || '';
  const code = it.some((o) => /web code/i.test(o.s)) ? it.find((o) => /^[A-Z][A-Z0-9]{5}$/.test(o.s) && !isArt(o.s) && o.y > top - 90)?.s || '' : '';
  const out = [];
  for (const a of it) {
    if (!isArt(a.s)) continue;
    const row = it.filter((o) => o !== a && Math.abs(o.y - a.y) < 3 && o.x + o.w <= a.x + 1 && a.x - o.x < 260 && o.w > 3.5).sort((p, q) => q.x - p.x), text = [];
    for (const o of row) { if (isArt(o.s) && text.length) break; if (!isArt(o.s) && !/^[●○■|–-]+$/.test(o.s)) text.unshift(o.s); }
    const num = text.map((s) => /^(\d{2,4})(?:[.,]\d+)?$/.exec(s)?.[1]).find((v) => +v >= 20 && +v <= 3200);
    // подпись таблицы над строкой: ближайшая левая строка с буквами выше артикула
    const up = (d) => it.filter((o) => o.y > a.y + 3 && o.y - a.y < d && o.x <= a.x && a.x - o.x < 230 && /\p{L}{4}/u.test(o.s) && o.s.length < 70 && !isArt(o.s) && !/[!()]|recommend|^incl|^fixing|^consist|рекоменд/i.test(o.s)).sort((p, q) => p.y - q.y);
    const mark = (o) => it.some((q) => Math.abs(q.y - o.y) < 2 && q.x < o.x && o.x - q.x < 62 && /^(\d{1,2}[a-z]?|[–-])$/.test(q.s)); // перед названием таблицы стоит номер детали на рисунке
    const lab = up(330).find(mark) || up(200).find((o) => SEC.test(o.s));
    out.push({ art: a.s, name: title, part: lab && lab.s !== title ? lab.s : '', row: text.join(' ').slice(0, 90), size: num ? +num : null, sec: path.slice(0, 2).join(' · '), page: n, ...(code ? { code } : {}) });
  }
  return out;
}
const SEC = /runner|hinge|set$|set |lift mech|bracket|plate|locking|profile|cover|adapter|screw|side|stabilis|adjust|damper|connector|направл|петл|планк|механизм|креплен|профил|саморез|заглуш|schien|scharnier|platte|garnitur/i;
// Все страницы → каталог без повторов: у артикула первая страница с размером, остальные — в pages
export function mergeRows(rows) {
  const fam = new Map(), key = (r) => `${r.page}|${r.art.slice(0, 3)}`, by = new Map();
  for (const r of rows) fam.set(key(r), (fam.get(key(r)) || 0) + 1); // сколько родственных артикулов на странице
  for (const r of rows) {
    const h = by.get(r.art);
    if (!h) { by.set(r.art, { ...r, pages: [r.page] }); continue; }
    const pages = h.pages.includes(r.page) || h.pages.length > 11 ? h.pages : [...h.pages, r.page];
    // своя страница артикула — та, где перечислено больше всего таких же: там он описан, а не упомянут
    by.set(r.art, fam.get(key(r)) > fam.get(key(h)) ? { ...r, pages } : { ...h, pages });
  }
  return [...by.values()];
}
// ---------- таблицы: CSV и Excel ----------
export function csvRows(text) {
  const t = String(text).replace(/^\uFEFF/, ''), first = t.slice(0, t.indexOf('\n') < 0 ? t.length : t.indexOf('\n'));
  const sep = [';', '\t', ','].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0], out = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); out.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out.map((r) => r.map(clean)).filter((r) => r.some(Boolean));
}
const ent = (s) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[e.toLowerCase()] ?? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)));
// Первый лист .xlsx (он же ZIP с XML): только значения ячеек
export function xlsxRows(bytes) {
  const z = unzipSync(bytes, { filter: (f) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name) && f.originalSize < 80e6 });
  const texts = (x) => ent([...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
  const ss = z['xl/sharedStrings.xml'] ? [...strFromU8(z['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1])) : [];
  const name = Object.keys(z).filter((k) => k.includes('worksheets/')).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1], 10) - parseInt(b.match(/(\d+)\.xml/)[1], 10))[0]; if (!name) return [];
  const col = (r) => [...r.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1, out = [];
  for (const m of strFromU8(z[name]).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of m[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const r = /r="([A-Z]+\d+)"/.exec(c[1])?.[1], t = /t="(\w+)"/.exec(c[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
      row[r ? col(r) : row.length] = clean(t === 's' ? ss[+v] : t === 'inlineStr' ? texts(c[2] || '') : v != null ? ent(v) : '');
    }
    out.push(Array.from(row, (v) => v || ''));
  }
  return out.filter((r) => r.some(Boolean));
}
const HEAD = { art: /артикул|^арт\.?$|код товара|^код$|part ?no|article|item ?(no|code)|sku|artikel/i, name: /наимен|назван|товар|номенклатур|description|name|bezeichnung/i, price: /цена|стоимость|price|preis/i, unit: /^ед|единиц|unit|einheit/i, size: /размер|длина|size|length|länge/i, brand: /бренд|марка|производ|brand|maker/i };
export const toNum = (v) => { const s = String(v ?? '').replace(/[\s\u00a0]/g, '').replace(/[^\d.,-]/g, ''); const x = parseFloat(/,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')); return Number.isFinite(x) ? x : null; };
// Прайс: строка с заголовками ищется сама; без заголовков колонка артикулов — та, где они чаще всего
export function bookFromTable(rows) {
  let at = -1, cols = {};
  for (let i = 0; i < Math.min(rows.length, 30) && at < 0; i++) {
    const c = {};
    rows[i].forEach((v, j) => { for (const [k, re] of Object.entries(HEAD)) if (c[k] == null && re.test(v || '') && !Object.values(c).includes(j)) { c[k] = j; break; } });
    if (c.name != null && Object.keys(c).length > 1) { at = i; cols = c; }
  }
  if (at < 0) {
    const n = Math.max(0, ...rows.map((r) => r.length)), score = (f) => Array.from({ length: n }, (_, j) => rows.filter((r) => f(r[j] || '')).length), a = score(isArt), t = score((v) => /\p{L}{3}/u.test(v) && !isArt(v));
    const j = a.indexOf(Math.max(...a)); if (a[j] > 0) cols.art = j;
    const k = t.indexOf(Math.max(...t)); if (t[k] > 0) cols.name = k;
  }
  if (cols.name == null && cols.art == null) return [];
  const out = [];
  let sec = '';
  for (const r of rows.slice(at + 1)) {
    const g = (k) => (cols[k] == null ? '' : clean(r[cols[k]])), name = g('name'), art = g('art'), full = r.filter(Boolean);
    if (full.length === 1) { sec = clean(full[0]).slice(0, 80); continue; } // строка-заголовок раздела
    if (!name && !art) continue;
    const price = toNum(g('price')), size = toNum(g('size'));
    out.push({ art, name: name || art, part: '', row: '', size, sec, ...(price > 0 ? { price } : {}), ...(g('unit') ? { unit: g('unit') } : {}), ...(g('brand') ? { brand: g('brand') } : {}) });
  }
  return out;
}
// ---------- файл каталога ----------
export const BOOK_FORMAT = 'mebel3d-hardware';
const S = (v, n = 120) => clean(v).slice(0, n);
export function normBook(d, name = '') {
  if (!d || d.format !== BOOK_FORMAT || !Array.isArray(d.items)) return null;
  const items = d.items.slice(0, 60000).map((i) => ({ art: S(i.art, 40), name: S(i.name), part: S(i.part), row: S(i.row), sec: S(i.sec), size: +i.size > 0 ? +i.size : null, ...(+i.page > 0 ? { page: +i.page } : {}), ...(+i.price > 0 ? { price: +i.price } : {}), ...(i.unit ? { unit: S(i.unit, 12) } : {}), ...(i.brand ? { brand: S(i.brand, 40) } : {}), ...(i.code ? { code: S(i.code, 12) } : {}) })).filter((i) => i.art || i.name);
  return { format: BOOK_FORMAT, name: S(d.name || name, 100) || 'Каталог', from: S(d.from, 160), items };
}
export const newBook = (name, from, items) => normBook({ format: BOOK_FORMAT, name, from, items });
export const itemTitle = (i) => { const t = i.part || i.name, z = i.size && !t.includes(i.size) ? ` ${i.size}` : ''; return clean(`${t}${z}`); };
export const itemNote = (i) => [i.part && i.name !== i.part ? i.name : '', i.sec, i.row && String(i.row) !== String(i.size) ? i.row : ''].filter(Boolean).join(' · ');
const nrm = (s) => String(s).toLowerCase().normalize('NFD').replace(/\u0308/g, '').normalize('NFC');
export function searchBooks(books, text, { max = 120, book = '' } = {}) {
  const w = nrm(text || '').split(/\s+/).filter(Boolean), hits = [];
  let total = 0;
  for (const b of books) {
    if (book && b.id !== book) continue;
    b.items.forEach((i, n) => {
      const hay = (i._h ||= nrm(`${i.art} ${i.art.replace(/[ .]/g, '')} ${i.name} ${i.part} ${i.row} ${i.sec} ${i.brand || ''} ${b.name}`));
      if (!w.every((x) => hay.includes(x))) return;
      total++; hits.push({ b, i, n, s: w.length && nrm(i.art).startsWith(w[0]) ? 0 : w.every((x) => nrm(`${i.name} ${i.part}`).includes(x)) ? 1 : 2 });
    });
  }
  hits.sort((a, b) => a.s - b.s);
  return { total, hits: hits.slice(0, max) };
}
const cell = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const bookCsv = (b) => '\uFEFF' + [['Артикул', 'Наименование', 'Размер', 'Раздел', 'Страница', 'Цена', 'Ед.'], ...b.items.map((i) => [i.art, [i.name, i.part].filter(Boolean).join(', '), i.size || '', i.sec, i.page || '', i.price ?? '', i.unit || ''])].map((r) => r.map(cell).join(';')).join('\r\n');
export const bookJson = (b) => JSON.stringify({ ...normBook(b) });
