// Единый каталог 3D-библиотеки (без three.js и страницы — проверяется тестами):
// свои вещи (things.js, меняются размеры и цвета), корпусная мебель по правилам (PRODUCTS) и готовые модели пакета (packs.js).
import { THINGS, THING_CATS, THING_WORDS, isThing, thingOf, thingRow } from './things.js';
import { PRODUCTS, CATEGORIES } from './model.js';
import { packModels, packMaterials, assetById, assetRow, texKey } from './packs.js';

export const LIB_SRC = { thing: 'Размеры и цвета', product: 'Корпусная мебель', pack: 'Готовые модели', mine: 'Мои варианты' };
// группы разделов — порядок в списке слева
export const LIB_GROUPS = [
  ['Мебель', ['Диваны', 'Кресла и пуфы', 'Стулья', 'Кровати', 'Столы', 'Хранение', 'Детская', 'Прихожая', 'Кабинет']],
  ['Корпусная мебель на заказ', CATEGORIES.map((c) => `*${c}`)],
  ['Техника и сантехника', ['Кухонная техника', 'Бытовая техника', 'Электроника', 'Сантехника', 'Климат и камины']],
  ['Свет, текстиль, декор', ['Свет', 'Ковры и шторы', 'Растения', 'Декор', 'Посуда и мелочи']],
  ['Другое', ['Спорт', 'Балкон и сад', 'Конструкции']],
];
export const catTitle = (c) => String(c || '').replace(/^\*/, '');
// разделы пакета → разделы библиотеки
export function packCat(e) {
  const n = e.name0 || e.name || '', c = e.cat;
  if (c === 'Стулья и кресла') return /^(Стул|Табурет|Скам)/.test(n) || /chair|stool|bench/i.test(e.en || '') && !/arm|lounge|sofa|ottoman|rocking/i.test(e.en || '') ? 'Стулья' : 'Кресла и пуфы';
  if (c === 'Кухня') return 'Посуда и мелочи';
  if (c === 'Техника') return /Телевизор|Магнитола|Ноутбук|Приставка|Геймпад|Экран/.test(n) || /tv|television|boombox|laptop|console|gamepad|projector/i.test(e.en || '') ? 'Электроника' : /Печь/.test(n) ? 'Климат и камины' : 'Кухонная техника';
  if (c === 'Декор' && (/^Растение|^Лейка/.test(n) || /plant|watering/i.test(e.en || ''))) return 'Растения';
  return LIB_GROUPS.some(([, l]) => l.includes(c)) ? c : 'Декор';
}
// ---------- мои: избранное и сохранённые варианты (на этом компьютере) ----------
const KEY = 'mebel3d.things';
export const normMine = (o) => ({
  fav: Array.isArray(o?.fav) ? [...new Set(o.fav.filter((x) => typeof x === 'string' && x.length < 90))].slice(0, 500) : [],
  mine: Array.isArray(o?.mine) ? o.mine.filter((x) => x && isThing(x.thing) && x.id).slice(0, 300).map((x) => { const t = thingOf(x.thing), n = (v, i) => { const q = Math.round(+v); return q >= t.s[i] * 0.4 && q <= t.s[i] * 2.5 ? q : t.s[i]; }; return { id: String(x.id), thing: x.thing, name: String(x.name || t.n).slice(0, 80), W: n(x.W, 0), H: n(x.H, 1), D: n(x.D, 2), c: Object.fromEntries(Object.entries(x.c || {}).filter(([k, v]) => t.k?.[k] && typeof v === 'string' && v.length < 80)) }; }) : [],
});
let mem = null;
export function myThings() { if (!mem) { try { mem = normMine(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { mem = normMine({}); } } return mem; }
export function saveMine(o) { mem = normMine(o); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* нет хранилища */ } return mem; }
export const isFav = (id) => myThings().fav.includes(id);
export const toggleFav = (id) => { const o = myThings(), on = !o.fav.includes(id); saveMine({ ...o, fav: on ? [id, ...o.fav] : o.fav.filter((x) => x !== id) }); return on; };

// ---------- записи каталога: { id, src, ref, name, en?, cat, dims [W,H,D], place, words } ----------
const THING_E = Object.entries(THINGS).map(([k, t]) => ({ id: `t:${k}`, src: 'thing', ref: k, name: t.n, cat: t.c, dims: t.s, place: t.p, words: THING_WORDS[t.c] || '' }));
const PROD_E = Object.entries(PRODUCTS).filter(([, p]) => p.type !== 'free').map(([k, p]) => ({ id: `k:${k}`, src: 'product', ref: k, name: p.name, cat: `*${p.cat}`, dims: [p.W, p.H, p.D], place: 'floor', words: p.cat }));
export function libAllItems() {
  const mine = myThings().mine.map((x) => ({ id: `m:${x.id}`, src: 'mine', ref: x.id, thing: x.thing, own: x, name: x.name, cat: thingOf(x.thing).c, dims: [x.W, x.H, x.D], place: thingOf(x.thing).p, words: '' }));
  return [...mine, ...THING_E, ...packModels().map((e) => ({ id: `p:${e.id}`, src: 'pack', ref: e.id, name: e.name, en: e.en, cat: packCat(e), dims: e.dims, place: e.place, thumb: e.thumbUrl, words: '' })), ...PROD_E];
}
export const libItem = (id) => libAllItems().find((e) => e.id === id) || null;
// st: { q, cat ('' все | '*fav' избранное | '*mine' | раздел), src ('' | thing | product | pack) }; tr — перевод для поиска по-английски
export function libFind(st = {}, tr = (s) => s) {
  const ws = String(st.q || '').trim().toLowerCase().normalize('NFD').replace(/\u0308/g, '').split(/\s+/).filter(Boolean), fav = new Set(myThings().fav);
  const list = libAllItems().filter((e) => (!st.src || e.src === st.src || (st.src === 'thing' && e.src === 'mine')) && (ws.length || !st.cat || (st.cat === '*fav' ? fav.has(e.id) : st.cat === '*mine' ? e.src === 'mine' : e.cat === st.cat)));
  if (!ws.length) return list;
  const score = (e) => { const n = `${e.name} ${tr(e.name)} ${e.en || ''}`.toLowerCase().normalize('NFD').replace(/\u0308/g, ''), h = `${n} ${catTitle(e.cat)} ${tr(catTitle(e.cat))} ${e.words} ${tr(e.words)}`.toLowerCase().normalize('NFD').replace(/\u0308/g, ''); if (!ws.every((w) => h.includes(w))) return -1; return ws.every((w) => n.includes(w)) ? (n.startsWith(ws[0]) ? 2 : 1) : 0; };
  return list.map((e, i) => [score(e), i, e]).filter((x) => x[0] >= 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[2]);
}
// сколько в каждом разделе (с учётом источника)
export function libCounts(src = '') {
  const c = {}; let all = 0;
  for (const e of libAllItems()) { if (src && e.src !== src && !(src === 'thing' && e.src === 'mine')) continue; c[e.cat] = (c[e.cat] || 0) + 1; all++; }
  return { all, by: c, fav: myThings().fav.filter((id) => libItem(id)).length, mine: myThings().mine.length };
}
export const catsOf = (counts) => LIB_GROUPS.map(([g, l]) => [g, l.filter((c) => counts.by[c])]).filter(([, l]) => l.length);
// строка каталога помещения для записи; own — изменённые размеры и цвета
export function libRow(e, own = {}) {
  if (!e) return null;
  if (e.src === 'thing') return thingRow(e.ref, own);
  if (e.src === 'mine') return thingRow(e.thing, { s: [e.own.W, e.own.H, e.own.D], c: e.own.c, name: e.own.name, ...own });
  if (e.src === 'pack') { const a = assetById(e.ref); return a && { ...assetRow(a), ...(own.s ? { W: own.s[0], H: own.s[1], D: own.s[2] } : {}) }; }
  return { k: e.ref, level: PRODUCTS[e.ref].rules?.base === 'none' ? 'wall' : 'floor', ...(own.s ? { W: own.s[0], H: own.s[1], D: own.s[2] } : {}) };
}
// похожие: тот же раздел, близкие по размеру — первыми
export function similar(e, n = 12) {
  const v = (x) => Math.abs(Math.log(x.dims[0] / e.dims[0])) + Math.abs(Math.log(x.dims[1] / e.dims[1])) * 0.7 + (x.place === e.place ? 0 : 3);
  return libAllItems().filter((x) => x.id !== e.id && x.cat === e.cat && x.src !== 'mine').sort((a, b) => v(a) - v(b)).slice(0, n);
}

// ---------- цвета частей ----------
const FAB = ['#f1eee8', '#e2d3bd', '#cfc6b8', '#c9ab7c', '#b8735a', '#8a4b3c', '#d9b99b', '#e6b8a8', '#93a58c', '#56705c', '#2f4a4f', '#8fa3b5', '#3b4a63', '#8f959b', '#4b5058', '#26282c'];
const SOL = ['#e9dfcb|oak', '#c49a62|oak', '#a8744a|oak', '#8a5a3a|walnut', '#6e4a32|walnut', '#4a3428|wenge', '#2a2b2e', '#f2f1ed', '#d9d4ca', '#93a58c', '#3b4a63', '#b8735a', '#ecebe7|marble', '#b9b5ad|stone', '#c9a869|metal', '#d7dadd|metal'];
const LEA = ['#e8e2d8', '#c9ab7c', '#a5673f', '#8a5a3c', '#5a3a28', '#2f2c2a', '#26282c', '#b8433a', '#56705c', '#3b4a63'];
const ENA = ['#f7f7f6', '#e6e1d8', '#f1eee8', '#a9c1b8', '#93a58c', '#2f4a4f', '#b5533c', '#d98f5c', '#e6ddcd', '#7f8f84', '#8fa3b5', '#2b2d31'];
const MET = ['#f1f2f3', '#d6d9dc', '#bfc4c9', '#9ea3a8', '#3a3d42', '#2b2d31', '#d8b779', '#b98a5a'];
const LEAF = ['#3f6b34', '#4f7a3a', '#5a8a42', '#6b9455', '#7d8f6a', '#8aa08a', '#a5a05a', '#8a5a3a'];
export const SLOT_PAL = { fabric: FAB.map((c) => `${c}|linen`), solid: SOL, leather: LEA, gloss: ENA, plastic: ENA, metal2: MET, leaf: LEAF };
const PACK_CATS = { fabric: ['Ткани', 'Кожа'], leather: ['Кожа', 'Ткани'], solid: ['Дерево', 'Камень', 'Металл', 'Плитка'], metal2: ['Металл'], gloss: ['Камень'] };
export const slotPalette = (kind) => SLOT_PAL[kind] || SOL;
export const slotPack = (kind) => { const cs = PACK_CATS[kind]; return cs ? packMaterials().filter((e) => cs.includes(e.cat)).sort((a, b) => cs.indexOf(a.cat) - cs.indexOf(b.cat)).map((e) => ({ v: `#ffffff|${texKey(e)}`, name: e.name, img: e.thumbUrl })) : []; };
export { THING_CATS };
