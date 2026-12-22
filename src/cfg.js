// Настройки по уровням: стандарт мастерской → проект (помещение) → изделие → секция → отсек → узел (дверь, ящик) → деталь.
// Каждый уровень берёт значение у верхнего, любой уровень может сделать исключение:
//   m.rules / m.style / m.decor — значения изделия;  m.own[узел][параметр] — исключение ниже изделия
//   m.who[путь]   — кто поставил: 'user' | 'ai' | 'read' (прочитано с эскиза) | 'guess' (предположение)
//   m.lock[путь] — значение заперто: ни пересчёт, ни ИИ, ни случайная правка его не меняют
//   m.std        — стандарт мастерской, с которым сделано изделие { id, name, ver, rules }
// Узлы: 's0' секция, 's0-c1' отсек, 's0-c1-d0' ящик, 's0-door1-0' дверь, 's0-shelf1' полка… (ключи деталей).
// Пути: 'W' | 'H' | 'D' | 'rules.t' | 'style.front' | 'decor.body' | 'own.<узел>.<параметр>' | 'w.<id секции>' | 'h.<id отсека>'
//       | 'part.<ключ>' (деталь целиком) | '<paint|mk|doorCfg|edit>.<ключ>…'
import { DEFAULT_RULES, STYLE_DEFAULT, PRODUCTS } from './model.js';

// Параметры, которые можно задать ниже изделия. at — на каких уровнях: sec, comp, unit (ящик, дверь), part.
export const PARAMS = {
  t: { name: 'Толщина детали', unit: 'мм', at: ['part'] },
  tShelf: { name: 'Толщина полок', unit: 'мм', at: ['sec', 'comp'], base: 't' },
  shelfSetback: { name: 'Полка отступает от края', unit: 'мм', at: ['sec', 'comp', 'part'] },
  shelfGap: { name: 'Зазор съёмной полки с каждой стороны', unit: 'мм', at: ['sec', 'comp', 'part'] },
  hwSys: { name: 'Система фурнитуры', at: ['sec', 'comp', 'unit'] },
  slide: { name: 'Вид направляющих', at: ['sec', 'comp', 'unit'] },
  slideLen: { name: 'Длина направляющих', unit: 'мм', at: ['sec', 'comp', 'unit'] },
  runnerGap: { name: 'Зазор ящика с каждой стороны', unit: 'мм', at: ['sec', 'comp', 'unit'] },
  tBox: { name: 'Толщина короба ящика', unit: 'мм', at: ['sec', 'comp', 'unit'] },
  hinge: { name: 'Модель петли', at: ['sec', 'unit'] },
};
export const SOURCES = { std: 'стандарт', tpl: 'из шаблона', inherit: 'от верхнего уровня', calc: 'рассчитано', user: 'задано вами', ai: 'задал ИИ', read: 'прочитано с эскиза', guess: 'предположение' };

// Узлы над деталью, сверху вниз: 's0-c1-d0-side-l' → ['s0', 's0-c1', 's0-c1-d0', 's0-c1-d0-side-l']
const chainCache = new Map();
export function chain(key) {
  let r = chainCache.get(key);
  if (r) return r;
  r = [];
  let pre = '';
  for (const t of String(key).split('-')) {
    const q = /^(shelf|door)(\d+)$/.exec(t);
    if (q && pre) r.push(`${pre}-c${q[2]}`);
    pre = pre ? `${pre}-${t}` : t;
    if (/^[scdi]\d+$/.test(t)) r.push(pre);
  }
  if (r[r.length - 1] !== key) r.push(key);
  if (chainCache.size > 5000) chainCache.clear();
  chainCache.set(key, r);
  return r;
}
export const levelOf = (node) => (!node ? 'prod' : /(^|-)s\d+$/.test(node) ? 'sec' : /-c\d+$/.test(node) ? 'comp' : /-([di]\d+|door\d+-\d+)$/.test(node) ? 'unit' : 'part');

// Правила изделия с исключениями всех уровней до узла key включительно
export function rulesAt(m, key) {
  if (!m.own || !key) return m.rules;
  let r = null;
  for (const n of chain(key)) { const o = m.own[n]; if (o) r = Object.assign(r || { ...m.rules }, o); }
  return r || m.rules;
}
// То же, но как изделие: функции, которым нужен m.rules, работают без изменений
export function at(m, key) { const r = rulesAt(m, key); return r === m.rules ? m : { ...m, rules: r }; }

// Толщина детали корпуса и полки
export const partT = (m, key) => +m.own?.[key]?.t || m.rules.t;
export function shelfT(m, pre, ci) {
  const own = m.own; if (!own) return +m.rules.tShelf || m.rules.t;
  return +own[`${pre}-shelf${ci}`]?.t || +rulesAt(m, `${pre}-c${ci}`).tShelf || m.rules.t;
}

// ---------- значения по пути ----------
export function eachSection(m, fn, list = m.sections, pre = '') {
  (list || []).forEach((s, si) => {
    const k = `${pre}s${si}`;
    fn(s, k, si, list);
    s.comps.forEach((c, ci) => { if (c.sub?.length) eachSection(m, fn, c.sub, `${k}-c${ci}-`); });
  });
}
export function sectionAt(m, node) { let r = null; eachSection(m, (s, k) => { if (k === node) r = s; }); return r; }
export function compAt(m, node) { const q = /^(.*)-c(\d+)$/.exec(node || ''); return q ? sectionAt(m, q[1])?.comps[+q[2]] || null : null; }
const byId = (m, id, comp) => { let r = null; eachSection(m, (s) => { if (!comp && s.id === id) r = s; if (comp) for (const c of s.comps) if (c.id === id) r = c; }); return r; };

const seg = (path) => { const i = path.indexOf('.'); return i < 0 ? [path] : [path.slice(0, i), ...rest(path.slice(0, i), path.slice(i + 1))]; };
// в ключах деталей точек нет, а в id материалов бывают — делим только там, где ждём поле
const rest = (a, s) => (['own', 'doorCfg', 'edit'].includes(a) ? s.split('.') : [s]);
export function getPath(m, path) {
  const [a, b, c] = seg(path);
  if (!b) return m[a];
  if (a === 'w') return byId(m, b)?.w;
  if (a === 'h') return byId(m, b, true)?.h;
  if (a === 'part') return JSON.stringify([m.edit?.[b], m.ops?.[b], m.paint?.[b], m.sides?.[b], m.mk?.[b], m.shape?.[b], m.own?.[b], m.doorCfg?.[b], m.free?.find((f) => f.id === b)]);
  return c ? m[a]?.[b]?.[c] : m[a]?.[b];
}

// ---------- кто поставил значение ----------
const J = JSON.stringify;
function flat(m) {
  const r = new Map();
  for (const k of ['W', 'H', 'D']) r.set(k, J(m[k]));
  for (const a of ['rules', 'style', 'decor', 'paint', 'mk', 'sides']) for (const [k, v] of Object.entries(m[a] || {})) r.set(`${a}.${k}`, J(v));
  for (const a of ['own', 'doorCfg', 'edit']) for (const [k, o] of Object.entries(m[a] || {})) for (const [f, v] of Object.entries(o || {})) r.set(`${a}.${k}.${f}`, J(v));
  eachSection(m, (s) => { if (s.fixed) r.set(`w.${s.id}`, J(s.w)); for (const c of s.comps) if (c.fixed) r.set(`h.${c.id}`, J(c.h)); });
  return r;
}
export const values = flat;
// Отметить всё, что изменилось между «было» (values(m) до правки) и «стало». Возвращает изменённые пути.
export function stamp(m, before, who = 'user') {
  const now = flat(m), ch = [];
  for (const [k, v] of now) if (before.get(k) !== v) { ch.push(k); if (who === 'std') { if (m.who) delete m.who[k]; } else (m.who ||= {})[k] = who; }
  for (const k of before.keys()) if (!now.has(k)) { ch.push(k); if (m.who) delete m.who[k]; }
  // исключение, которого больше нет, не оставляем в списке
  for (const k of Object.keys(m.who || {})) if (!now.has(k) && !/^(w|h)\./.test(k)) delete m.who[k];
  return ch;
}

export const stdRules = (m) => ({ ...DEFAULT_RULES, ...(m.std?.rules || {}), ...(PRODUCTS[m.kind]?.type === 'cabinet' ? PRODUCTS[m.kind].rules : null) }); // особенности вида изделия (навесной, купе) важнее стандарта
export function defaultOf(m, path) {
  const [a, b] = seg(path), P = PRODUCTS[m.kind];
  if (m.proj?.[path] !== undefined) return m.proj[path]; // задано набором или всем проектом
  if (a === 'rules') return stdRules(m)[b];
  if (a === 'style') return m.std?.style?.[b] ?? P?.style?.[b] ?? STYLE_DEFAULT[b];
  if (a === 'decor') return m.std?.decor?.[b] ?? (['body', 'front'].includes(b) ? 'white' : undefined);
  return P?.[a];
}
// Откуда значение: { k: ключ SOURCES, from?: узел верхнего уровня }
export function sourceOf(m, path) {
  const [a, b] = seg(path), by = m.who?.[path];
  if (!by && m.proj?.[path] !== undefined && getPath(m, path) === m.proj[path]) return { k: 'inherit', from: m.projFrom?.[path] === 'all' ? 'project' : 'set' };
  if (a === 'w' || a === 'h') { const x = byId(m, b, a === 'h'); return { k: x?.fixed ? by || 'user' : 'calc' }; }
  if (by) return { k: by };
  if (a === 'own' || !['rules', 'style', 'decor'].includes(a)) return { k: a.length === 1 ? (m[a] === defaultOf(m, a) ? 'tpl' : 'user') : 'user' };
  if (m.proj?.[path] !== undefined) return { k: 'inherit', from: 'project' };
  const v = getPath(m, path), d = defaultOf(m, path);
  if (J(v) !== J(d)) return { k: 'user' };
  if (m.std) return { k: 'std' };
  const base = a === 'rules' ? DEFAULT_RULES[b] : a === 'style' ? STYLE_DEFAULT[b] : 'white';
  return { k: J(v) === J(base) ? 'std' : 'tpl' };
}
// Значение параметра на узле: { v, own — своё исключение, from — узел или 'prod', откуда пришло, src }
export function resolve(m, node, param) {
  const ch = node ? chain(node) : [];
  for (let i = ch.length - 1; i >= 0; i--) {
    const o = m.own?.[ch[i]];
    if (o && o[param] !== undefined) {
      const own = ch[i] === node;
      return { v: o[param], own, from: ch[i], src: own ? sourceOf(m, `own.${node}.${param}`).k : 'inherit', path: `own.${ch[i]}.${param}` };
    }
  }
  const base = PARAMS[param]?.base, v = m.rules[param] ?? (base ? m.rules[base] : undefined), p = `rules.${m.rules[param] == null && base ? base : param}`;
  return { v, own: false, from: 'prod', src: node ? 'inherit' : sourceOf(m, p).k, path: p };
}
export function setOwn(m, node, param, v) {
  if (!node) { if (v === null || v === undefined) resetPath(m, `rules.${param}`); else m.rules[param] = v; return; }
  if (v === null || v === undefined || v === '') {
    const o = m.own?.[node]; if (!o) return;
    delete o[param]; if (!Object.keys(o).length) delete m.own[node];
    if (m.own && !Object.keys(m.own).length) delete m.own;
    return;
  }
  ((m.own ||= {})[node] ||= {})[param] = v;
}
// Вернуть значение верхнего уровня
export function resetPath(m, path) {
  const [a, b, c] = seg(path);
  if (a === 'own') setOwn(m, b, c, null);
  else if (a === 'rules' || a === 'style' || a === 'decor') { const d = m.proj?.[path] ?? defaultOf(m, path); if (d === undefined) delete m[a][b]; else m[a][b] = d; }
  else if (a === 'paint' || a === 'mk') delete m[a]?.[b];
  else if (c && m[a]?.[b]) { delete m[a][b][c]; if (!Object.keys(m[a][b]).length) delete m[a][b]; }
  else if (a === 'W' || a === 'H' || a === 'D') m[a] = defaultOf(m, a) ?? m[a];
  if (m.who) delete m.who[path];
}
// Исключения параметра во всём изделии (или внутри узла within): [узел]
export const exceptions = (m, param, within = '') => Object.keys(m.own || {}).filter((n) => m.own[n][param] !== undefined && (!within || n === within || n.startsWith(`${within}-`)));

// ---------- замки ----------
export const isLocked = (m, path) => !!m.lock?.[path];
export function setLock(m, path, on) {
  if (on) (m.lock ||= {})[path] = 1; else if (m.lock) { delete m.lock[path]; if (!Object.keys(m.lock).length) delete m.lock; }
  const [a, id] = seg(path); // запертый размер секции или отсека — всегда фиксированный
  if (on && (a === 'w' || a === 'h')) { const x = byId(m, id, a === 'h'); if (x) x.fixed = true; }
}
export const lockedValues = (m) => new Map(Object.keys(m.lock || {}).map((p) => [p, J(getPath(m, p))]));
// Какие запертые значения правка изменила бы: [путь]. Сам замок снят этой же правкой — можно.
export const brokenLocks = (m, before) => [...before].filter(([p, v]) => m.lock?.[p] && J(getPath(m, p)) !== v).map(([p]) => p);
// Замок на детали целиком: m.plock[ключ] = номер замка. Заперты размер, место, кромка, форма и обработка (цвет — нет).
// Номер нужен, чтобы узнать деталь после добавления секции, когда ключи сдвигаются.
export const isPartLocked = (m, key) => !!m.plock?.[key];
export function setPartLock(m, keys, on) {
  for (const k of keys) if (on) { const L = (m.plock ||= {}); L[k] ||= Math.max(0, ...Object.values(L)) + 1; } else if (m.plock) delete m.plock[k];
  if (m.plock && !Object.keys(m.plock).length) delete m.plock;
}
const partSig = (m, p) => J([p.box.map((v) => Math.round(v * 10) / 10), p.T, p.edges, p.tilt || 0, m.shape?.[p.key] || 0, m.ops?.[p.key] || 0]);
export const lockedParts = (m, parts) => new Map(parts.filter((p) => m.plock?.[p.key]).map((p) => [m.plock[p.key], { key: p.key, sig: partSig(m, p) }]));
// Какие запертые детали правка сдвинула, изменила или убрала: [{ id, key — прежний ключ }]
export function brokenParts(m, before, parts) {
  const ids = new Set(Object.values(m.plock || {})), now = lockedParts(m, parts), freed = new Set([...before].filter(([id, q]) => !ids.has(id) && parts.some((p) => p.key === q.key)).map(([id]) => id));
  return [...before].filter(([id, q]) => !freed.has(id) && now.get(id)?.sig !== q.sig).map(([id, q]) => ({ id, key: q.key }));
}
export function lockName(m, path) {
  const [a, b, c] = seg(path);
  if (a === 'W' || a === 'H' || a === 'D') return { W: 'Ширина изделия', H: 'Высота изделия', D: 'Глубина изделия' }[a];
  if (a === 'w' || a === 'h') { let n = ''; eachSection(m, (s, k) => { if (a === 'w' && s.id === b) n = k; s.comps.forEach((x, i) => { if (a === 'h' && x.id === b) n = `${k}-c${i}`; }); }); return `${a === 'w' ? 'Ширина' : 'Высота'}: ${nodeName(n)}`; }
  if (a === 'part') return `Деталь «${b}»`;
  return PARAMS[c || b]?.name || RULE_NAMES[c || b] || c || b;
}
export const RULE_NAMES = { t: 'Толщина корпуса', tFront: 'Толщина фасадов', tBack: 'Толщина задней стенки', plinth: 'Высота цоколя', gap: 'Зазор между фасадами', fronts: 'Посадка фасадов', joint: 'Крепёж стыков', base: 'Основание', edgeVisible: 'Видимая кромка', edgeHidden: 'Скрытая кромка', body: 'Цвет корпуса', front: 'Фасады', handle: 'Ручки' };
// «s0-c1-d0» → «Секция 1 › Отсек 2 › Ящик 1»
export function nodeName(node, sep = ' › ') {
  if (!node || node === 'prod') return 'Изделие';
  const r = [];
  for (const t of node.split('-')) { const q = /^(s|c|d|i|door|shelf)(\d+)$/.exec(t); if (q) r.push(`${{ s: 'Секция', c: 'Отсек', d: 'Ящик', i: 'Внутренний ящик', door: 'Дверь', shelf: 'Полка' }[q[1]]} ${+q[2] + 1}`); }
  return r.join(sep) || node;
}

// ---------- охват правки ----------
// Кого коснётся изменение, начатое с детали p: [{ id, name, keys }]. same — одинаковые детали (sameParts).
export function scopes(m, built, p, same) {
  const kind = (x) => x.name === p.name && !!x.adjustable === !!p.adjustable, sec = chain(p.key)[0], inSec = /^s\d+$/.test(sec);
  const all = built.parts.filter(kind), out = [{ id: 'one', name: 'Только эта', keys: [p.key] }];
  const add = (id, name, ps) => { const keys = ps.map((x) => x.key); if (keys.length > 1 && !out.some((o) => o.keys.length === keys.length && o.keys.every((q) => keys.includes(q)))) out.push({ id, name, keys }); };
  add('same', 'Одинаковые', same || []);
  if (inSec) add('sec', nodeName(sec), all.filter((x) => chain(x.key)[0] === sec));
  add('prod', 'Все в изделии', all);
  return out;
}
// Что именно поменяли на детали key — чтобы предложить то же другим: [[раздел, поле|null, значение|undefined]]
export function partPatch(paths, m, key) {
  const r = [];
  for (const p of paths) {
    const [a, b, c] = seg(p); if (b !== key || !['paint', 'mk', 'doorCfg', 'edit', 'own'].includes(a)) continue;
    if (a === 'edit' && !['edges', 'grain'].includes(c)) continue; // сдвиг, имя и удаление — у каждой детали свои
    r.push([a, c ?? null, getPath(m, p)]);
  }
  return r;
}
export function spreadPatch(m, patch, keys) {
  let n = 0;
  for (const k of keys) {
    if (m.lock?.[`part.${k}`]) continue;
    for (const [a, f, v] of patch) {
      if (f === null) { if (v === undefined) delete m[a]?.[k]; else (m[a] ||= {})[k] = v; continue; }
      if (v === undefined) { if (m[a]?.[k]) { delete m[a][k][f]; if (!Object.keys(m[a][k]).length) delete m[a][k]; } } else ((m[a] ||= {})[k] ||= {})[f] = JSON.parse(J(v));
    }
    n++;
  }
  return n;
}

// ---------- что изменилось (сводка после правки) ----------
export function summary(a, b) {
  if (!a || !b) return null;
  const sig = (p) => `${p.L}|${p.Wd}|${p.T}|${(p.edges || []).join()}|${p.decor}|${p.mk || ''}|${p.opsSig || ''}|${p.shapeSig || ''}`;
  const A = new Map(a.parts.map((p) => [p.key, sig(p)])), B = new Map(b.parts.map((p) => [p.key, sig(p)])), r = { changed: [], added: [], removed: [], hw: [] };
  for (const [k, s] of B) if (!A.has(k)) r.added.push(k); else if (A.get(k) !== s) r.changed.push(k);
  for (const k of A.keys()) if (!B.has(k)) r.removed.push(k);
  const names = new Set([...Object.keys(a.hardware), ...Object.keys(b.hardware)]);
  for (const n of names) { const d = (b.hardware[n] || 0) - (a.hardware[n] || 0); if (Math.abs(d) > 0.5 && !/, мм$|, м²$/.test(n)) r.hw.push([n, d]); }
  return r;
}
