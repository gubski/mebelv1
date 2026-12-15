// Английский язык интерфейса.
// Программа внутри работает по-русски (имена деталей, фурнитуры и материалов — это ещё и ключи данных),
// а перевод делается при показе: всё, что появляется на экране (текст, подсказки, SVG-чертежи,
// окна подтверждения, выгрузки CSV/SVG/HTML), проходит через tr(). Словарь — src/lang-en.js.
import { EN } from './lang-en.js';

const KEY = 'mebel3d.lang';
const CY = /[А-Яа-яЁё]/;
const L = 'А-Яа-яЁёA-Za-z';

export const LANGS = { ru: 'Русский', en: 'English' };
export let lang = (() => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ru'; } catch (e) { return 'ru'; } })();

const norm = (s) => s.replace(/\s+/g, ' ').trim();
let exact = null, phraseRe = null, phraseMap = null;
function prepare() {
  if (exact) return;
  exact = new Map();
  phraseMap = new Map();
  for (const [k, v] of Object.entries(EN)) { const n = norm(k); exact.set(n, v); phraseMap.set(n, v); }
  const keys = [...phraseMap.keys()].sort((a, b) => b.length - a.length);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Фраза заменяется только целиком: перед ней и после неё не должно быть букв.
  const isL = (c) => /[А-Яа-яЁёA-Za-z]/.test(c);
  phraseRe = new RegExp(keys.map((k) => `${isL(k[0]) ? `(?<![${L}])` : ''}${esc(k)}${isL(k[k.length - 1]) ? `(?![${L}])` : ''}`).join('|'), 'g');
}

const cache = new Map();
// Перевод строки (для любого языка, кроме 'en', — без изменений).
export function tr(s, force) {
  if ((lang !== 'en' && !force) || typeof s !== 'string' || !CY.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  prepare();
  const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0];
  const n = norm(s);
  let out = exact.get(n);
  // Настоящие пути к папкам на диске не переводим: «Мебель 3D/Проекты» — это имя папки.
  if (out === undefined && /Мебель 3D[\/\\]/.test(s)) return s;
  if (out === undefined) out = n.replace(phraseRe, (m) => phraseMap.get(m));
  out = lead + out + (n ? tail : '');
  if (cache.size > 20000) cache.clear();
  cache.set(s, out);
  return out;
}

// Перевод готового текста выгрузки (CSV, SVG, HTML): построчно, чтобы разметка не мешала.
export function trText(text) {
  if (lang !== 'en' || !CY.test(text)) return text;
  return text.replace(/[^<>\n;"]*[А-Яа-яЁё][^<>\n;"]*/g, (m) => tr(m));
}

const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip', 'alt', 'label'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA']);
function trAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && CY.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
  }
  if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && CY.test(el.value)) el.value = tr(el.value);
}
function trTextNode(n) {
  const v = n.nodeValue;
  if (!v || !CY.test(v)) return;
  const p = n.parentNode;
  if (!p || SKIP.has(p.nodeName) || p.isContentEditable) return;
  const t = tr(v);
  if (t !== v) n.nodeValue = t;
}
export function translateTree(root) {
  if (lang !== 'en' || !root) return;
  if (root.nodeType === 3) { trTextNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) trAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) trTextNode(n); else if (!SKIP.has(n.nodeName)) trAttrs(n);
  }
}

let obs = null;
function start() {
  if (typeof document === 'undefined' || obs) return;
  document.documentElement.lang = 'en';
  if (CY.test(document.title)) document.title = tr(document.title);
  translateTree(document.body);
  obs = new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'childList') r.addedNodes.forEach(translateTree);
      else if (r.type === 'characterData') trTextNode(r.target);
      else if (r.type === 'attributes') trAttrs(r.target);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // Заголовок окна меняется через document.title — следим и за ним.
  const tt = document.querySelector('title');
  if (tt) new MutationObserver(() => { if (CY.test(document.title)) document.title = tr(document.title); }).observe(tt, { childList: true, characterData: true, subtree: true });
  for (const f of ['alert', 'confirm', 'prompt']) {
    const orig = window[f].bind(window);
    window[f] = (msg, ...rest) => orig(tr(String(msg ?? '')), ...rest);
  }
}

// Сменить язык. Русский возвращается перезагрузкой: исходные надписи на экране уже заменены.
export function setLang(l) {
  l = l === 'en' ? 'en' : 'ru';
  try { localStorage.setItem(KEY, l); } catch (e) { /* нет хранилища */ }
  try { window.desktop?.setLang?.(l); } catch (e) { /* не настольная версия */ }
  if (l === lang) return;
  if (l === 'en') { lang = 'en'; start(); return; }
  lang = 'ru';
  location.reload();
}

// настольная версия: меню окна на том же языке
try { if (typeof window !== 'undefined') window.desktop?.setLang?.(lang); } catch (e) { /* нет */ }
if (lang === 'en' && typeof document !== 'undefined') {
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
}
