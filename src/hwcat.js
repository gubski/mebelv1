// Каталог фурнитуры: один список с поиском по названию, виду, марке, размеру и цене.
// Цены — только из прайса мастерской (prices.js): вписываются прямо здесь, ничего не придумано.
// do — что делает строка: { fit } ставится щелчком по детали; { joint } крепёж стыков; { hinge, sys }, { slide, len, sys },
// { handle }, { base } — правила изделия (и замена всех таких сразу).
import { setOwn } from './cfg.js';
import { FITS, FIT_COLORS, fitName, fitThumb, newFit } from './fittings.js';
import { JOINTS } from './joints.js';
import { HANDLES, HINGE_KINDS, HW_SYSTEMS, RUN_LENS, SLIDES, hwName } from './model.js';

export const HW_TYPES = { joint: 'Крепёж стыков', hinge: 'Петли', slide: 'Направляющие', handle: 'Ручки', base: 'Опоры и колёса', shelf: 'Полкодержатели', place: 'Замки, свет, кабель' };
const BRAND = { std: '', blum: 'Blum', hettich: 'Hettich' };
const FIT_TYPE = { handle: 'handle', join: 'place', base: 'base', cable: 'place', light: 'place', store: 'place', own: 'place' };
const FIT_SPECIAL = { pin: 'shelf', glassclip: 'shelf', hidden: 'shelf', angle: 'joint', hinge: 'hinge' };
const g = (d) => `<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const PIC = {
  confirmat: g('<path d="M4 9v6M4 10h3v4H4M7 11h12l2 1-2 1H7M9 11l1 2M12 11l1 2M15 11l1 2"/>'), cam: g('<circle cx="16" cy="12" r="5"/><path d="M13 12h6M16 9v6M2 12h9M2 10v4"/>'),
  dowel: g('<rect x="3" y="9" width="18" height="6" rx="2"/><path d="M6 11h12M6 13h12"/>'), mix: g('<path d="M3 7v4M3 8h16l2 1-2 1H3"/><rect x="4" y="14" width="15" height="4" rx="1.5"/>'),
  corner: g('<path d="M5 4v15h15M5 4h3v12h12v3"/><circle cx="6.5" cy="8" r=".6"/><circle cx="16" cy="17.5" r=".6"/>'), screw: g('<path d="M4 8v8l3-3h11l3-1-3-1H7zM10 11l1 2M13 11l1 2M16 11l1 2"/>'),
  pocket: g('<path d="M4 4h6v16H4zM10 9h11v6H10M18 9l-9 5"/>'), rafix: g('<circle cx="13" cy="12" r="6"/><path d="M10 12h6M2 12h5M2 10v4"/>'), bolt: g('<path d="M3 7h3v10H3zM6 10h13v4H6z"/><circle cx="16" cy="12" r="4.5"/>'), hiddenj: g('<path d="M4 4h7v16H4zM11 8h10v8H11z"/><rect x="7" y="10" width="9" height="4" rx="1"/>'), lamel: g('<path d="M3 12c4-6 14-6 18 0-4 6-14 6-18 0zM8 9l3 6M12 8l3 7"/>'), tongue: g('<path d="M4 4h7v5H9v6h2v5H4zM13 4h7v16h-7v-5h3V9h-3z"/>'),
  angle: g('<path d="M5 4v15h15M5 4h3v12h12v3"/>'), hidden: g('<path d="M4 5h3v14H4zM7 10.5h14v3H7z"/>'), pin: g('<path d="M3 10h9v4H3zM12 8h9v8h-9z"/>'), glassclip: g('<path d="M4 6h12M4 10h12M4 6v9M9 8h12"/>'),
  hinge: g('<circle cx="7" cy="12" r="4.5"/><path d="M11 10h7v4h-7M18 7v10h3V7z"/>'), slide: g('<path d="M2 8h20v3H2zM5 13h17v3H5z"/><circle cx="9" cy="12" r=".7"/><circle cx="14" cy="12" r=".7"/>'),
  leg: g('<path d="M8 4h8v2H8zM10 6h4v10h-4zM7 16h10v3H7z"/>'), wheel: g('<path d="M7 4h10M9 4v7M15 4v7"/><circle cx="12" cy="15" r="5"/><circle cx="12" cy="15" r="1.3"/>'), clip: g('<path d="M8 3h8v2H8zM10 5h4v13h-4zM5 11h14M4 8v10"/>'),
};
const FIT_SIZES = { bar: [96, 128, 160, 192, 224, 256, 320, 448], grommet: [60, 80], leg: [50, 100, 150], wheel: [50, 75], led: [300, 600, 900], hidden: [100, 120], angle: [30, 40, 60] };
const SIZE_KEY = { bar: 'len', grommet: 'd', leg: 'h', wheel: 'd', led: 'len', hidden: 'l', angle: 'a' };

let cache = null;
export function catalogItems() {
  if (cache) return cache;
  const out = [], add = (o) => out.push({ brand: '', size: null, note: '', ...o });
  for (const [k, j] of Object.entries(JOINTS)) if (j.hw.length) add({ id: `j:${k}`, type: 'joint', name: j.name, note: j.note, spec: j.hw[0][0], pic: PIC[k === 'hidden' ? 'hiddenj' : k], size: { confirmat: 50, cam: 34, dowel: 30, mix: 50, corner: 30, screw: 50, pocket: 30, rafix: 20, bolt: 60, hidden: 60, lamel: 56, tongue: 20 }[k], do: { joint: k } });
  for (const sys of Object.keys(HW_SYSTEMS)) {
    const M = { rules: { hwSys: sys } };
    for (const [k, n] of Object.entries(HINGE_KINDS)) add({ id: `h:${sys}:${k}`, type: 'hinge', brand: BRAND[sys], name: `Петля ${n.toLowerCase()}`, note: HW_SYSTEMS[sys].hinge || 'чашка Ø35, 110°', spec: hwName(M, `Петля ${n.toLowerCase()}`), size: 35, pic: PIC.hinge, do: { hinge: k, sys } });
    for (const sl of sys === 'std' ? Object.keys(SLIDES) : ['under']) for (const len of RUN_LENS) {
      const spec = hwName({ rules: { hwSys: sys, slide: sl } }, `Направляющие ${len} мм (пара)`);
      add({ id: `s:${sys}:${sl}:${len}`, type: 'slide', brand: BRAND[sys], name: `Направляющие ${SLIDES[sl].toLowerCase()} ${len} мм`, note: HW_SYSTEMS[sys].runner || { ball: 'полного выдвижения, на боках ящика', roller: 'частичного выдвижения, под боками ящика', under: 'под дном ящика, дно утоплено' }[sl], spec, size: len, pic: PIC.slide, do: { slide: sl, len, sys } });
    }
  }
  for (const [k, h] of Object.entries(HANDLES)) if (h.hw && k !== 'any') add({ id: `a:${k}`, type: 'handle', name: h.name, note: 'на фасады, место по правилу', spec: h.hw, size: h.holes.length > 1 ? h.holes[1] - h.holes[0] : h.len || null, pic: fitThumb(h.shape === 'knob' ? 'knob' : 'bar', 44), do: { handle: k } });
  add({ id: 'b:leg', type: 'base', name: 'Опоры регулируемые', note: 'под дно, по секциям', spec: 'Опора регулируемая', size: 100, pic: PIC.leg, do: { base: 'legs' } });
  add({ id: 'b:clip', type: 'base', name: 'Опоры и цоколь на клипсах', note: 'цоколь снимается рукой', spec: 'Клипса цоколя', size: 100, pic: PIC.clip, do: { base: 'clip' } });
  add({ id: 'b:wheels', type: 'base', name: 'Колёса под дно', note: 'тумбу можно катать', spec: 'Колесо мебельное Ø75 мм', size: 75, pic: PIC.wheel, do: { base: 'wheels' } });
  for (const [k, F] of Object.entries(FITS)) {
    if (k === 'own') continue;
    for (const s of FIT_SIZES[k] || [null]) {
      const p = s ? { [SIZE_KEY[k]]: s } : {}, f = newFit(k, '', { p });
      const first = Object.values(F.ps || {}).find((d) => !d.opts);
      add({ id: `f:${k}:${s || ''}`, type: FIT_SPECIAL[k] || FIT_TYPE[F.cat] || 'place', name: `${F.name}${F.title(Object.fromEntries(Object.entries(F.ps || {}).map(([q, d]) => [q, p[q] ?? d.def]))) ? ` ${F.title(Object.fromEntries(Object.entries(F.ps || {}).map(([q, d]) => [q, p[q] ?? d.def])))}` : ''}`,
        note: 'ставится щелчком по детали', spec: fitName(f), size: s || first?.def || null, pic: PIC[k] || fitThumb(k, 44, { ...f, col: F.col }), do: { fit: k, p } });
    }
  }
  return (cache = out);
}
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/\u0308/g, '');
// q: { text, type, brand, min, max, price, sort }; prices — прайс мастерской, tr — перевод названия (англ. интерфейс)
export function filterHw(items, q = {}, prices = null, tr = (s) => s) {
  const words = norm(q.text || '').split(/\s+/).filter(Boolean), pr = (it) => prices?.items?.[`hw|${it.spec}`];
  const r = items.filter((it) => {
    if (q.type && it.type !== q.type) return false;
    if (q.brand && (q.brand === '-' ? it.brand : it.brand !== q.brand)) return false;
    if (q.min > 0 && !(it.size >= q.min)) return false;
    if (q.max > 0 && !(it.size <= q.max)) return false;
    if (q.price > 0 && !(pr(it) <= q.price)) return false;
    const hay = norm(`${it.name} ${it.note} ${it.brand} ${it.spec} ${HW_TYPES[it.type]} ${tr(it.name)} ${tr(it.note)}`);
    return words.every((w) => hay.includes(w));
  });
  // сначала те, у кого слова поиска в самом названии, а не в виде или примечании
  if (words.length) { const own = (it) => (words.every((w) => norm(`${it.brand} ${it.name} ${tr(it.name)}`).includes(w)) ? 0 : 1); r.sort((a, b) => own(a) - own(b)); }
  if (q.sort === 'size') r.sort((a, b) => (a.size || 0) - (b.size || 0));
  if (q.sort === 'price') r.sort((a, b) => (pr(a) ?? 1e12) - (pr(b) ?? 1e12));
  return r;
}

// ---------- замены (правят модель) ----------
const dropOne = (j) => { delete j.k; delete j.one; };
export function setAllJoints(m, k) { m.rules.joint = k; for (const [id, j] of Object.entries(m.joints || {})) { dropOne(j); if (!Object.keys(j).length) delete m.joints[id]; } }
export function setJoint(m, id, k) { const j = ((m.joints ||= {})[id] ||= {}); delete j.one; if (k) j.k = k; else delete j.k; if (!Object.keys(j).length) delete m.joints[id]; }
export function setJointPoint(m, id, i, k) { const j = ((m.joints ||= {})[id] ||= {}); (j.one ||= {})[i] = k; }
export const setJointN = (m, id, n) => { const j = ((m.joints ||= {})[id] ||= {}); delete j.pts; delete j.one; if (n > 0) j.n = n; else delete j.n; if (!Object.keys(j).length) delete m.joints[id]; };
const doorSet = (m, keys, k, v) => { for (const q of keys) { const c = ((m.doorCfg ||= {})[q] ||= {}); if (v == null || v === '') delete c[k]; else c[k] = v; } };
// Применить строку каталога. keys — выбранные детали (двери, фасады); all — ко всему изделию
export function applyHw(m, it, { keys = [], all = true, joint = null, pt = null } = {}) {
  const d = it.do, sys = d.sys || 'std';
  if (d.joint) { if (all || !joint) setAllJoints(m, d.joint); else if (pt != null) setJointPoint(m, joint, pt, d.joint); else setJoint(m, joint, d.joint); }
  if (d.hinge) { if (all) m.rules.hwSys = sys; else for (const q of keys) setOwn(m, q, 'hwSys', sys === (m.rules.hwSys || 'std') ? null : sys); if (all) { for (const c of Object.values(m.doorCfg || {})) delete c.hk; m.rules.hingeKind = d.hinge; } else doorSet(m, keys, 'hk', d.hinge); }
  if (d.slide && !all && keys.length) { // только выбранные ящики
    for (const q of new Set(keys.map((k) => /^(.*-[di]\d+)(-|$)/.exec(k)?.[1]).filter(Boolean))) { setOwn(m, q, 'hwSys', sys); setOwn(m, q, 'slide', d.slide); setOwn(m, q, 'slideLen', d.len); }
  } else if (d.slide) { m.rules.hwSys = sys === 'std' && d.slide !== 'under' ? (m.rules.hwSys === 'std' ? 'std' : m.rules.hwSys) : sys; m.rules.slide = d.slide; m.rules.slideLen = d.len; }
  if (d.handle) { if (all) { m.style.handle = d.handle; for (const c of Object.values(m.doorCfg || {})) delete c.hm; } else doorSet(m, keys, 'hm', d.handle); }
  if (d.base) { m.rules.base = d.base; if (!(m.rules.legH > 0)) m.rules.legH = 100; }
  return m;
}
export { FIT_COLORS };
