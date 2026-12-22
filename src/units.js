// i18n: prompts — регулярные выражения; подписи UNITS есть в lang-en.js
// Единицы на экране: мм, см или дюймы. Внутри программы всё в миллиметрах — меняется только показ и ввод.
// Поля ввода с размерами показывают «180 см» / «70.87″», а программе по-прежнему отдают миллиметры.
// «Детали», «Производство» и выгрузки всегда в миллиметрах: по ним пилят и сверлят.
import { parseLen } from './partops.js';
import { lang, tr } from './i18n.js';

const KEY = 'mebel3d.units';
export const UNITS = { mm: 'мм', cm: 'см', in: 'дюймы', fr: 'дюймы, дроби' };
export let unit = (() => { try { const u = localStorage.getItem(KEY); return UNITS[u] ? u : 'mm'; } catch (e) { return 'mm'; } })();
// сменить единицы: экран строится заново, проект уже сохранён
export function setUnit(u) { if (!UNITS[u] || u === unit) return; try { localStorage.setItem(KEY, u); } catch (e) { return; } location.reload(); }

const sep = () => (lang === 'en' ? '.' : ',');
const dec = (v, n) => String(+v.toFixed(n)).replace('.', sep());
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// число без единицы
export function uNum(mm, u = unit) {
  if (u === 'cm') return dec(mm / 10, 2);
  if (u === 'in') return dec(mm / 25.4, 2);
  if (u === 'fr') { // до 1/16 дюйма; мельче — десятичные, чтобы не показать ноль
    const s = mm < 0 ? '-' : '', q = Math.abs(mm) / 25.4, n = Math.round(q * 16); if (q && n < 2) return dec(mm / 25.4, 3);
    const w = Math.floor(n / 16), r = n % 16, g = gcd(r, 16);
    return s + (r ? `${w ? `${w} ` : ''}${r / g}/${16 / g}` : `${w}`);
  }
  return dec(mm, 1);
}
export const uName = (u = unit) => (u === 'mm' ? (lang === 'en' ? ' mm' : ' мм') : u === 'cm' ? (lang === 'en' ? ' cm' : ' см') : '″');
export const uLen = (mm, u = unit) => uNum(mm, u) + uName(u);

// Набранное → миллиметры. «180», «70 7/8», «5'10"», «18 мм», «180+20»; не размер — вернётся как есть
export function fromU(raw, u = unit) {
  let t = String(raw ?? '').toLowerCase().replace(/,/g, '.').replace(/[″”“]|''/g, '"').replace(/[′’]/g, "'").replace(/−/g, '-').replace(/\u00a0/g, ' ').trim();
  if (!t) return '';
  const D = { mm: 1, cm: 10, in: 25.4, fr: 25.4 }[u], inch = (n) => `<${+n * 25.4}>`;
  t = t.replace(/дюйм\S*|inch\S*|\bin\b/g, '"');
  t = t.replace(/(\d+)\s*'\s*(?:(\d+(?:\.\d+)?)(?:\s+(\d+)\/(2|4|8|16|32|64))?\s*"?)?/g, (_, f, i = 0, a = 0, b = 1) => inch(+f * 12 + +i + a / b));
  t = t.replace(/(\d+)\s+(\d+)\/(2|4|8|16|32|64)\s*("?)/g, (m, w, a, b, q) => (D === 25.4 || q ? inch(+w + a / b) : m));
  if (D === 25.4) t = t.replace(/(^|[^\d./)])(\d+)\/(2|4|8|16|32|64)(?![\d.])\s*"?/g, (m, p, a, b) => (+a < +b ? p + inch(a / b) : m));
  t = t.replace(/(?<![\d.<])(\d*\.?\d+)\s*"/g, (_, n) => inch(n)).replace(/(?<![\d.<])(\d*\.?\d+)\s*(мм|mm|см|cm|м|m)(?![a-zа-я])/g, (_, n, q) => `<${+n * { мм: 1, mm: 1, см: 10, cm: 10, м: 1000, m: 1000 }[q]}>`);
  if (!/^[\d.+\-*/()<> ]+$/.test(t)) return raw;
  // числа без единицы: слагаемые — в выбранных единицах, множители — просто числа; <…> — уже переведённые
  let k = '';
  const out = t.replace(/<[^>]*>|\d*\.?\d+|[^\d.<>]/g, (q) => { const r = q[0] === '<' ? `(${q.slice(1, -1)})` : /\d/.test(q) ? (/[*/]/.test(k) ? q : `(${+q * D})`) : q; if (q !== ' ') k = q; return r; });
  const v = parseLen(out); if (v == null) return raw;
  return (/^\s*\+/.test(String(raw)) ? '+' : '') + String(Math.round(v * 1000) / 1000);
}

// Числа команды («ширина 180», «поставь ящики 60») → миллиметры; номера полок, секций и градусы не трогаем
export function cmdToMm(text, u = unit) {
  const s = String(text || ''), D = { mm: 1, cm: 10, in: 25.4, fr: 25.4 }[u], r = (v) => String(Math.round(v));
  return s.replace(/(полк\S*|секци\S*|shel\S*|section\S*|№)(\s*)(\d+)|([a-zа-я]\d+)|3d|3\/4|(\d+(?:[.,]\d+)?)(\s+\d+\/(?:2|4|8|16)|)(\s*)(мм|mm|см|cm|м(?![а-яё])|m(?![a-z])|дюйм[а-я]*|inch(?:es)?|"|″|°|град[а-я]*|deg[a-z]*|%)?(?!\s*-?\s*(?:ящик|двер|полк|створ|секц|drawer|door|shel|section|leaf))/gi, (m, w, _s, num, code, n, fr, _q, q) => {
    if (w || code || !n) return m;
    const k = (q || '').toLowerCase(); if (/^(°|град|deg|%)/.test(k)) return m;
    let v = +n.replace(',', '.'); if (fr) { const [a, b] = fr.trim().split('/'); v += a / b; }
    return `${r(v * (!k ? D : /^(мм|mm)$/.test(k) ? 1 : /^(см|cm)$/.test(k) ? 10 : /^(м|m)$/.test(k) ? 1000 : 25.4))}${k ? '' : _q}`;
  });
}

// примеры команд — в выбранных единицах: «ширина 2000» → «ширина 200 см»
export const cmdShow = (t, u = unit) => (u === 'mm' ? t : t.replace(/(?<![\d.,])\d{2,}(?![\d.,])/g, (q) => uLen(+q, u)));

// ---------- текст ----------
const N = '\\d+(?:[\\u00a0 ]\\d{3})*(?:[.,]\\d+)?', num = (s) => +s.replace(/[\u00a0 ]/g, '').replace(',', '.');
const ONE = new RegExp(N, 'g'), TXT = new RegExp(`(?<![\\d.,A-Za-zА-Яа-яЁё])(?:${N}(?:(?:\\s*(?:×|x|х|·|–|—|…)\\s*|\\s+(?:до|на|to|by|and|и)\\s+(?:от\\s+|from\\s+)?)${N})*\\s*(мм|mm)(?![²³\\wА-Яа-яЁё/])|${N}(?:\\s?×\\s?${N}){1,2}(?!\\s?×|[\\d.,]*\\s*(?:мм|mm|px|см|cm|м|″|\\d)))`, 'g');
// «300 мм» → «30 см», «1800 × 2400 × 600» → «180 × 240 × 60 см». Мелкие размеры (до 50 мм) остаются с подписью «мм».
export function uText(s, u = unit) {
  if (u === 'mm' || !s || !/\d/.test(s)) return s;
  return s.replace(TXT, (m, un) => ((m.match(ONE) || []).some((q) => num(q) >= 50) ? (un ? m.slice(0, -un.length).trimEnd() : m).replace(ONE, (q) => uNum(num(q), u)) + uName(u) : m));
}

// ---------- показ на странице ----------
// здесь всегда миллиметры
const MM = '#ws,#cost,#parts,.pu,.pr-main,.bk-win,[data-w],[data-act="png"],script,style,textarea,.lg-box,.cmdhelp-raw,[data-mm]';
// поля с размерами: всё числовое, кроме штук, процентов, градусов, долей и цен
const SKIP = '[data-lvs="drawers"],[data-lvs="adj"],[data-lvs="share"],[data-lvs="pct"],[data-act="ndr"],[data-act="cutup-n"],[data-act="shp-deg"],[data-act="shp-bev"],[data-kind="ch"],[data-pr],[data-wang],[data-fr="n"],[data-fh],[data-vd-dur],[data-rit="rot"],[data-k="endShelves"],[data-k="stools"],[data-k="shelves"],[data-k="slideN"],[data-k="drawerKg"],[data-k="hangKg"],[data-k="hangLoad"],.mf-surf input,.vd input,.ph-win input,#matform input';
const PLUS = '[data-pf]:not([data-pf="name"]),[data-lvs="v0"],[data-lvs="front"],[data-lvs="min"],[data-lvs="max"],[data-act="free-dim"],[data-act="thk-in"],.lvdim input,[data-lvp],[data-ou]';
const isLen = (el) => (el.type === 'number' || el.matches(PLUS)) && !el.matches(SKIP) && !(el.max !== '' && +el.max <= 20) && !el.closest(MM);
// списки размеров через «;» (доли 1:2:1 и число частей — не размеры)
const LIST = '[data-lvs="split-t"],[data-split-t],[data-lvs="ser"],[data-tp="join"],[data-act="cutup-at"]';
const native = typeof HTMLInputElement === 'undefined' ? null : Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
const done = new WeakMap();
function list(el) {
  const st = { mm: native.get.call(el), shown: '' }, split = el.matches('[data-lvs="split-t"],[data-split-t]'), map = (s, f) => (split && !s.includes(';') ? s : s.split(';').map((q) => (/^\s*$|\*|:/.test(q) ? q : ` ${f(q.trim())}`)).join(';').trim());
  const put = (v) => { st.mm = String(v ?? ''); st.shown = map(st.mm, (q) => (Number.isFinite(num(q)) ? uNum(num(q)) : q)); native.set.call(el, st.shown); };
  done.set(el, st); Object.defineProperty(el, 'value', { configurable: true, get: () => { const v = native.get.call(el); return v === st.shown ? st.mm : map(v, (q) => fromU(q)); }, set: put }); put(st.mm);
  if (/^\d{2,}([.,]\d+)?(;.*)?$/.test(el.placeholder)) el.placeholder = map(`${el.placeholder};`, (q) => uNum(num(q))).replace(/;$/, '');
  strip(el);
}
function input(el) {
  if (done.has(el)) return;
  if (el.matches(LIST) && !el.closest(MM)) { list(el); return; }
  if (!isLen(el)) return;
  const st = { mm: native.get.call(el), shown: '' }; done.set(el, st);
  const put = (v) => { st.mm = v == null ? '' : String(v); const q = +st.mm.replace(',', '.'); st.shown = st.mm !== '' && Number.isFinite(q) ? uLen(q) : st.mm; native.set.call(el, st.shown); };
  const get = () => { const v = native.get.call(el); return v === st.shown ? st.mm : fromU(v); };
  if (el.type === 'number') { el.type = 'text'; el.inputMode = 'decimal'; el.classList.add('num'); el.dataset.unum = '1'; }
  if (/^\d+([.,]\d+)?$/.test(el.placeholder)) el.placeholder = uLen(num(el.placeholder)); else if (/^(мм|mm)$/.test(el.placeholder)) el.placeholder = uName().trim();
  Object.defineProperty(el, 'value', { configurable: true, get, set: put });
  put(st.mm);
  el.addEventListener('keydown', (e) => { // стрелки ↑↓ — как у числового поля
    if (!el.dataset.unum || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; const v = +get(); if (!Number.isFinite(v)) return; e.preventDefault();
    const step = { cm: 10, in: 25.4, fr: 25.4 / 8 }[unit] * (e.shiftKey ? 10 : 1); let n = v + (e.key === 'ArrowUp' ? step : -step); if (el.min !== '') n = Math.max(+el.min, n); if (el.max !== '') n = Math.min(+el.max, n);
    put(Math.round(n * 1000) / 1000); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  el.addEventListener('blur', () => { const v = get(); if (Number.isFinite(+v) && v !== '') put(v); });
  strip(el);
}
// подпись «…, мм» рядом с полем
function strip(el) {
  const lb = el.closest('label'), w = lb && document.createTreeWalker(lb, NodeFilter.SHOW_TEXT);
  if (w) for (let n = w.nextNode(); n; n = w.nextNode()) if (/,\s*(мм|mm)\s*$/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/,\s*(мм|mm)\s*$/, '');
}
// голые числа, которые точно размеры: ручки на 3D, размеры на чертежах, высоты в дереве, плитки размеров
const BARE = '.dz-svg text,.fz-svg text,.draw-svg text,.tr-meta,.ins-v b,td[data-len],.pf-cut b';
const NUMS = new RegExp(`^\\s*${N}(\\s*[·×]\\s*${N})*\\s*🔒?\\s*$`, 'u');
const seen = new WeakMap();
function text(n) {
  const v = n.nodeValue; if (!v || !/\d/.test(v) || seen.get(n) === v) return;
  const p = n.parentElement; if (!p || p.closest(MM) || p.isContentEditable) return;
  if (/^H[1-4]$/.test(p.tagName) && /,\s*(мм|mm)\s*$/.test(v)) { const h = v.replace(/\s*(мм|mm)\s*$/, uName() === '″' ? ' ″' : uName()); seen.set(n, h); n.nodeValue = h; return; }
  const o = NUMS.test(v) && p.closest(BARE) && !p.closest('[data-g="hw"]') ? v.replace(new RegExp(N, 'g'), (q) => uNum(num(q))) : uText(v.replace(/(600; \*)/, () => `${uNum(600)}; *`));
  const k = p.closest('.v3-knob') && NUMS.test(v) ? uLen(num(v)) : o; if (k !== o) { seen.set(n, k); n.nodeValue = k; return; }
  seen.set(n, o); if (o !== v) n.nodeValue = o;
}
function title(el) { const v = el.getAttribute?.('title'); if (v && /\d/.test(v) && !el.closest(MM)) { const o = uText(v); if (o !== v) el.setAttribute('title', o); } }
function tree(root) {
  if (root.nodeType === 3) { text(root); return; }
  if (root.nodeType !== 1 || root.closest('script,style')) return;
  const one = (e) => { if (e.tagName === 'INPUT') input(e); if (e.hasAttribute('title')) title(e); };
  one(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) text(n); else one(n);
}
export const uAuto = (t) => (unit !== 'mm' && NUMS.test(t) ? uLen(num(t)) : t);
// Вызывать после перевода интерфейса: фразы словаря ищутся по исходным числам
export function startUnits() {
  if (unit === 'mm' || typeof document === 'undefined') return;
  document.body.classList.add('units');
  // new FormData(form) берёт то, что на экране, — отдаём миллиметры
  document.addEventListener('formdata', (e) => { for (const el of e.target.elements) if (el.name && done.has(el)) e.formData.set(el.name, el.value); });
  tree(document.body);
  new MutationObserver((list) => { for (const r of list) { if (r.type === 'childList') r.addedNodes.forEach(tree); else if (r.type === 'characterData') text(r.target); else title(r.target); } })
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title'] });
}
