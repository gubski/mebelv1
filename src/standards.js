// Стандарты мастерской и наборы настроек (без экрана).
// Стандарт — как эта мастерская строит: толщины, зазоры, крепёж, ряды отверстий, кромка, раскрой, расценки. У него есть
//   версии: { k:'std', id, name, ver, at, set, hist:[{ ver, at, set }] }. Изделие помнит, с какой версией сделано (m.std),
//   и новая версия его не меняет, пока не попросят.
// Набор — готовое сочетание («Бюджет», «Премиум»), ставится один раз: { k:'preset', id, name, note, set }.
// set = { rules:{}, style:{}, decor:{}, cost:{ markup, work:{} } }.
import { HANGS } from './hang.js';
import { DEFAULT_RULES, STYLE_DEFAULT, FRONT_STYLES, HANDLES, HW_SYSTEMS, BACK_MODES, BASES, SLIDES, newId } from './model.js';
import { JOINTS, JOINT_RULE } from './joints.js';
import { HINGES } from './compat.js';
import { WORK } from './prices.js';
import { DOOR_DENS } from './hinges.js';
import { defaultOf, getPath, isLocked, lockName } from './cfg.js';

const names = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : v.name || v.title]));
const n = (path, name, min, max, unit = 'мм') => ({ path, name, min, max, unit });
const s = (path, name, opts) => ({ path, name, opts });
export const PIN_RULE = { pinFront: 0, pinBack: 50, pinD: 5, pinStep: 32 };
// Что входит в стандарт
export const STD_GROUPS = [
  { id: 'body', name: 'Корпус', f: [n('rules.t', 'Толщина корпуса', 8, 40), n('rules.tFront', 'Толщина фасадов', 8, 40), n('rules.frontDens', 'Вес плиты фасада', 400, 1200, 'кг/м³'), n('rules.tBox', 'Толщина короба ящика', 8, 25), n('rules.tBack', 'Толщина задней стенки', 3, 25),
    s('rules.backMode', 'Задняя стенка', names(BACK_MODES)), s('rules.base', 'Основание', names(BASES)), n('rules.plinth', 'Высота цоколя', 0, 300), n('rules.plinthSetback', 'Отступ цоколя от фасада', 0, 200), n('rules.legH', 'Высота опор', 0, 300), s('rules.hang', 'Как висит на стене', HANGS), n('rules.hangLoad', 'Вещей на метр полки, кг', 1, 200), n('rules.hangKg', 'Держит один навес, кг', 5, 300)] },
  { id: 'gaps', name: 'Зазоры и полки', f: [n('rules.gap', 'Зазор между фасадами', 0, 20), n('rules.shelfGap', 'Зазор съёмной полки с каждой стороны', 0, 5), n('rules.shelfSetback', 'Полка отступает от края', 0, 200), n('rules.ventGap', 'Воздушный зазор сзади у встроенной техники', 0, 150)] },
  { id: 'joint', name: 'Соединения и отверстия', f: [s('rules.joint', 'Крепёж корпуса', names(JOINTS)), n('rules.jointEdge', 'Отступ крепежа от края', 8, 300), n('rules.jointPitch', 'Шаг крепежа, не больше', 64, 1000),
    n('rules.pinD', 'Отверстие под полкодержатель', 3, 8), n('rules.pinStep', 'Шаг ряда полкодержателей', 8, 64), n('rules.pinFront', 'Первый ряд от передней кромки боковины (0 — от края полки)', 0, 200), n('rules.pinBack', 'Задний ряд от края полки', 10, 200)] },
  { id: 'edge', name: 'Кромка', f: [n('rules.edgeVisible', 'Кромка на видимых краях', 0, 3), n('rules.edgeHidden', 'Кромка на скрытых краях', 0, 3)] },
  { id: 'hw', name: 'Фурнитура', f: [s('rules.hwSys', 'Система фурнитуры', names(HW_SYSTEMS)), s('rules.slide', 'Вид направляющих', { '': 'По системе', ...SLIDES }), s('rules.hinge', 'Модель петли', names(HINGES)), s('rules.act', 'Закрывание', { std: 'Обычное', soft: 'С доводчиком' })] },
  { id: 'cut', name: 'Раскрой', f: [n('rules.sheetL', 'Длина листа', 500, 6000), n('rules.sheetW', 'Ширина листа', 300, 3000), n('rules.kerf', 'Ширина пропила', 0, 10), n('rules.trim', 'Обрезка края листа', 0, 50), n('rules.offMin', 'Деловой обрезок от', 50, 1000), s('rules.cutMode', 'Станок', { saw: 'Форматно-раскроечный', cnc: 'ЧПУ (нестинг)' })] },
  { id: 'cost', name: 'Работа и наценка', f: [n('cost.markup', 'Наценка', 0, 1000, '%'), ...WORK.map((w) => n(`cost.work.${w.id}`, w.name, 0, 1e6, w.unit))] },
];
export const STD_FIELDS = STD_GROUPS.flatMap((g) => g.f);
const DEF = { ...DEFAULT_RULES, ...PIN_RULE, frontDens: DOOR_DENS, jointEdge: JOINT_RULE.edge, jointPitch: JOINT_RULE.pitch, hinge: 'std', slide: '', shelfGap: DEFAULT_RULES.shelfGap ?? 1 };

export const getSet = (set, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), set);
export function putSet(set, path, v) {
  const ks = path.split('.'), last = ks.pop(); let o = set;
  for (const k of ks) o = o[k] ||= {};
  if (v === undefined || v === null || v === '') { if (path === 'rules.slide') o[last] = ''; else delete o[last]; } else o[last] = v;
  return set;
}
// привести к известным полям и границам: файл мог прийти с другого компьютера
export function normSet(set, { any = false } = {}) {
  const out = { rules: {}, style: {}, decor: {}, cost: {} };
  for (const f of STD_FIELDS) {
    let v = getSet(set, f.path); if (v === undefined || v === null) continue;
    if (f.opts) { if (!Object.hasOwn(f.opts, v)) continue; } else { v = +v; if (!Number.isFinite(v)) continue; v = Math.min(f.max, Math.max(f.min, v)); }
    putSet(out, f.path, v);
  }
  if (any) {
    for (const k of ['front', 'handle', 'handleColor']) { const v = set?.style?.[k]; if (typeof v === 'string' && (k === 'handleColor' ? /^#[0-9a-f]{6}$/i.test(v) : (k === 'front' ? FRONT_STYLES : HANDLES)[v])) out.style[k] = v; }
    for (const k of ['body', 'front', 'top']) { const v = set?.decor?.[k]; if (typeof v === 'string' && v.length < 200) out.decor[k] = v; }
  }
  for (const k of Object.keys(out)) if (!Object.keys(out[k]).length) delete out[k];
  return out;
}
const J = JSON.stringify, copy = (o) => JSON.parse(J(o));
const sorted = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o);
export const sameSet = (a, b) => J(sorted(a)) === J(sorted(b));

export const defaultSet = () => normSet({ rules: DEF });
// стандарт из того, как настроено открытое изделие
export const setFrom = (m, prices = null) => normSet({ rules: { ...DEF, ...m.rules }, ...(prices ? { cost: { markup: prices.markup, work: prices.work } } : {}) });
export const newStd = (name, set, at = '') => ({ k: 'std', id: `std-${newId()}`, name, ver: 1, at, set: normSet(set), hist: [] });
// Сохранить правку: изменилось хоть одно значение — новая версия, прежняя остаётся в истории
export function saveStd(std, set, { name = std.name, at = '' } = {}) {
  const x = normSet(set);
  if (sameSet(x, std.set)) return { ...std, name };
  return { ...std, name, ver: std.ver + 1, at, set: x, hist: [...(std.hist || []), { ver: std.ver, at: std.at, set: std.set }] };
}
export const versionOf = (std, ver) => (!ver || ver === std.ver ? std.set : (std.hist || []).find((h) => h.ver === ver)?.set || null);
export function checkStd(o) {
  if (!o || typeof o !== 'object' || !['std', 'preset'].includes(o.k) || typeof o.name !== 'string') return null;
  const any = o.k === 'preset', set = normSet(o.set, { any }), id = String(o.id || `${o.k}-${newId()}`).slice(0, 80), name = o.name.slice(0, 80);
  if (any) return { k: 'preset', id, name, note: String(o.note || '').slice(0, 200), set };
  return { k: 'std', id, name, ver: Math.max(1, o.ver | 0), at: String(o.at || ''), set, hist: (Array.isArray(o.hist) ? o.hist : []).filter((h) => h && h.ver > 0).map((h) => ({ ver: h.ver | 0, at: String(h.at || ''), set: normSet(h.set) })) };
}

const PATHS = (set) => ['rules', 'style', 'decor'].flatMap((a) => Object.keys(set?.[a] || {}).map((k) => `${a}.${k}`));
// Поставить стандарт на изделие. Своё не трогаем: значения, которые задал человек или ИИ, и запертые остаются.
// Возвращает { set: [изменённые пути], kept: [оставленные пути] }. force — заменить и своё (кроме запертого).
export function applyStd(m, std, { ver = std?.ver, force = false } = {}) {
  const set = std ? versionOf(std, ver) : null, old = new Map();
  if (std && !set) throw new Error(`версии ${ver} нет`);
  const paths = new Set([...PATHS(set), ...PATHS(m.std)]);
  for (const p of paths) old.set(p, defaultOf(m, p));
  if (std) m.std = { id: std.id, name: std.name, ver, ...copy(set) }; else delete m.std;
  const res = { set: [], kept: [] };
  for (const p of paths) {
    const [a, k] = p.split('.'), now = getPath(m, p), next = defaultOf(m, p) ?? (a === 'rules' ? DEF[k] : undefined);
    if (J(now) === J(next)) continue;
    const mine = !!m.who?.[p] || (now !== undefined && J(now) !== J(old.get(p)) && !(old.get(p) === undefined && J(now) === J(DEF[k])));
    if (isLocked(m, p) || (mine && !force)) { res.kept.push(p); continue; }
    (m[a] ||= {})[k] = next; if (next === undefined || next === '') delete m[a][k];
    if (m.who) delete m.who[p];
    res.set.push(p);
  }
  return res;
}
// Есть ли у изделия стандарт и не вышла ли новая версия: { name, ver, last, old, lost }
export function stdState(m, list) {
  if (!m.std) return null;
  const x = list.find((q) => q.id === m.std.id);
  return { name: x?.name || m.std.name, ver: m.std.ver, last: x?.ver || m.std.ver, old: !!x && x.ver > m.std.ver, lost: !x };
}
export const fieldName = (path) => STD_FIELDS.find((f) => f.path === path)?.name || { 'style.front': 'Стиль фасадов', 'style.handle': 'Ручки', 'style.handleColor': 'Цвет ручек', 'decor.body': 'Цвет корпуса', 'decor.front': 'Цвет фасадов', 'decor.top': 'Столешница' }[path] || path;
export function showValue(path, v) {
  const f = STD_FIELDS.find((x) => x.path === path);
  if (v === undefined || v === null) return '—';
  if (f?.opts) return f.opts[v] || '—';
  if (path === 'style.front') return FRONT_STYLES[v]?.name || v;
  if (path === 'style.handle') return HANDLES[v]?.name || v;
  return `${String(v).replace('.', ',')}${f ? ` ${f.unit}` : ''}`;
}
// Чем отличаются два стандарта (или две версии): [{ path, name, a, b }]
export function diffSets(a, b) {
  const ps = new Set([...STD_FIELDS.map((f) => f.path), ...PATHS(a), ...PATHS(b)]);
  return [...ps].filter((p) => J(getSet(a, p)) !== J(getSet(b, p))).map((p) => ({ path: p, name: fieldName(p), a: showValue(p, getSet(a, p)), b: showValue(p, getSet(b, p)) }));
}
// расценки из стандарта важнее общего прайса мастерской
export const pricesFor = (prices, m) => (m?.std?.cost ? { ...prices, markup: m.std.cost.markup ?? prices.markup, work: { ...prices.work, ...(m.std.cost.work || {}) } } : prices);

// ---------- наборы ----------
export const PRESETS_BUILTIN = [
  { k: 'preset', id: 'budget', builtin: true, name: 'Бюджет', note: 'Плита 16 мм, роликовые направляющие, обычные петли, задняя стенка на гвоздях', set: { rules: { t: 16, tFront: 16, tBox: 16, backMode: 'nail', joint: 'confirmat', edgeVisible: 1, edgeHidden: 0.4, hwSys: 'std', slide: 'roller', hinge: 'std' }, style: { front: 'flat' } } },
  { k: 'preset', id: 'standard', builtin: true, name: 'Стандарт', note: 'Плита 16 мм, фасады 18 мм, шариковые направляющие, кромка 2 мм', set: { rules: { t: 16, tFront: 18, tBox: 16, backMode: 'nail', joint: 'confirmat', edgeVisible: 2, edgeHidden: 0.4, hwSys: 'std', slide: 'ball', hinge: 'std' } } },
  { k: 'preset', id: 'premium', builtin: true, name: 'Премиум', note: 'Плита 18 мм, стяжки без видимых винтов, задняя стенка в пазу, скрытые направляющие и петли Blum', set: { rules: { t: 18, tFront: 18, tBox: 16, backMode: 'groove', joint: 'cam', edgeVisible: 2, edgeHidden: 1, hwSys: 'blum', slide: 'under', hinge: 'std' } } },
];
// Какие значения можно взять в свой набор: по группам
export const PRESET_PARTS = { body: 'Толщины и конструкция', joint: 'Крепёж и отверстия', edge: 'Кромка', hw: 'Фурнитура', style: 'Стиль фасадов и ручки', decor: 'Цвета' };
export function presetFrom(m, parts) {
  const set = {}, G = Object.fromEntries(STD_GROUPS.map((g) => [g.id, g.f]));
  for (const id of parts) {
    if (id === 'style') set.style = { ...STYLE_DEFAULT, ...m.style };
    else if (id === 'decor') set.decor = { ...m.decor };
    else for (const f of [...(G[id] || []), ...(id === 'body' ? G.gaps : [])]) { const v = getSet(m, f.path) ?? DEF[f.path.split('.')[1]]; if (v !== undefined) putSet(set, f.path, v); }
  }
  return normSet(set, { any: true });
}
// Что изменит набор и чего не тронет: { set: [{path, name, a, b}], kept: [имена] }
export function presetDiff(m, preset) {
  const out = { set: [], kept: [] };
  for (const p of PATHS(preset.set)) {
    const [, k] = p.split('.'), a = getPath(m, p) ?? (p.startsWith('rules.') ? DEF[k] : undefined), b = getSet(preset.set, p);
    if (J(a) === J(b)) continue;
    if (isLocked(m, p)) out.kept.push(lockName(m, p)); else out.set.push({ path: p, name: fieldName(p), a: showValue(p, a), b: showValue(p, b) });
  }
  return out;
}
export function applyPreset(m, preset) {
  const d = presetDiff(m, preset);
  for (const { path } of d.set) { const [a, k] = path.split('.'), v = getSet(preset.set, path); if (v === '') delete m[a][k]; else (m[a] ||= {})[k] = v; }
  return d;
}
