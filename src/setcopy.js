// Копирование выбранных настроек с одного уровня на другие такие же: изделие, секция, отсек, ящик, дверь (без экрана).
import { PARAMS, compAt, eachSection, isLocked, levelOf, sectionAt } from './cfg.js';
import { STD_GROUPS } from './standards.js';

const J = JSON.stringify, copy = (o) => (o === undefined ? undefined : JSON.parse(J(o)));
export const COPY_PARTS = {
  prod: { decor: 'Цвета', style: 'Стиль фасадов и ручки', hw: 'Фурнитура', body: 'Толщины и конструкция', joint: 'Крепёж и отверстия', edge: 'Кромка', size: 'Габариты' },
  sec: { fill: 'Наполнение отсеков', size: 'Ширина', own: 'Исключения' },
  comp: { fill: 'Наполнение', size: 'Высота', own: 'Исключения' },
  unit: { own: 'Фурнитура и исключения', door: 'Петли, открывание, ручка', paint: 'Цвет и материал' },
};
const ruleKeys = (id) => STD_GROUPS.filter((g) => g.id === id || (id === 'body' && g.id === 'gaps')).flatMap((g) => g.f.map((f) => f.path.slice(6)));
const FILL = (c) => { const { id, h, fixed, sz, ...x } = c; return x; };
export const kindOf = (node) => (/-door\d+-\d+$/.test(node) ? 'door' : /-[di]\d+$/.test(node) ? 'drawer' : levelOf(node));

// Взять настройки: { level, kind, name, g: { группа: значения } }
export function takeSettings(m, node, name = '') {
  const level = levelOf(node), g = {};
  if (level === 'part') return null;
  if (level === 'prod') {
    for (const id of ['body', 'joint', 'edge', 'hw']) g[id] = Object.fromEntries(ruleKeys(id).filter((k) => m.rules[k] !== undefined).map((k) => [k, m.rules[k]]));
    g.decor = copy(m.decor); g.style = copy(m.style); g.size = { W: m.W, H: m.H, D: m.D };
  } else {
    const own = {}; for (const [k, v] of Object.entries(m.own || {})) if (k === node || k.startsWith(`${node}-`)) own[k.slice(node.length)] = copy(v);
    g.own = own;
    if (level === 'sec') { const s = sectionAt(m, node); if (!s) return null; g.size = { v: s.w, fixed: !!s.fixed, sz: copy(s.sz) }; g.fill = { comps: copy(s.comps), leaves: s.leaves, preset: s.preset }; }
    if (level === 'comp') { const c = compAt(m, node); if (!c) return null; g.size = { v: c.h, fixed: !!c.fixed, sz: copy(c.sz) }; g.fill = copy(FILL(c)); }
    if (level === 'unit') { g.door = copy(m.doorCfg?.[node]) || {}; g.paint = { paint: Object.fromEntries(Object.entries(m.paint || {}).filter(([k]) => k === node || k.startsWith(`${node}-`)).map(([k, v]) => [k.slice(node.length), v])), mk: Object.fromEntries(Object.entries(m.mk || {}).filter(([k]) => k === node || k.startsWith(`${node}-`)).map(([k, v]) => [k.slice(node.length), v])), sides: Object.fromEntries(Object.entries(m.sides || {}).filter(([k]) => k === node || k.startsWith(`${node}-`)).map(([k, v]) => [k.slice(node.length), copy(v)])) }; }
  }
  return { level, kind: kindOf(node), name, g };
}
// Куда можно вставить: узлы того же рода, кроме источника
export function targetsOf(m, built, clip) {
  if (!clip) return [];
  if (clip.level === 'prod') return [''];
  const out = [];
  eachSection(m, (s, k) => { if (clip.level === 'sec') out.push(k); s.comps.forEach((c, i) => { if (clip.level === 'comp' && !c.sub?.length) out.push(`${k}-c${i}`); }); });
  if (clip.level === 'unit') { const re = clip.kind === 'door' ? /^(.*-door\d+-\d+)$/ : /^(.*-[di]\d+)-front$/, set = new Set(); for (const p of built.parts) { const q = re.exec(p.key); if (q) set.add(q[1]); } out.push(...set); }
  return out;
}
const renew = (c) => { delete c.id; if (c.sz?.m === 'link') delete c.sz; (c.sub || []).forEach((s) => { delete s.id; if (s.sz?.m === 'link') delete s.sz; s.comps.forEach(renew); }); return c; };
// Вставить группы parts в узлы keys. Запертое не трогаем. Возвращает { n: сколько узлов, kept: сколько пропущено }
export function putSettings(m, clip, keys, parts, newId) {
  let n = 0, kept = 0;
  const ids = (c) => { c.id = newId('c'); (c.sub || []).forEach((s) => { s.id = newId('s'); s.comps.forEach(ids); }); return c; };
  const setOwn = (node, own) => {
    for (const k of Object.keys(m.own || {})) if (k === node || k.startsWith(`${node}-`)) for (const p of Object.keys(m.own[k])) if (isLocked(m, `own.${k}.${p}`)) kept++; else { delete m.own[k][p]; }
    for (const [k, o] of Object.entries(own)) for (const [p, v] of Object.entries(o)) if (PARAMS[p] && !isLocked(m, `own.${node}${k}.${p}`)) ((m.own ||= {})[node + k] ||= {})[p] = v;
    for (const k of Object.keys(m.own || {})) if (!Object.keys(m.own[k]).length) delete m.own[k];
  };
  const size = (x, path, q) => { if (isLocked(m, path)) { kept++; return; } x[path[0] === 'w' ? 'w' : 'h'] = q.v; x.fixed = true; if (q.sz && q.sz.m !== 'link') { x.sz = copy(q.sz); x.fixed = q.fixed; } else delete x.sz; };
  for (const node of keys) {
    n++;
    for (const id of parts) {
      const v = clip.g[id]; if (!v) continue;
      if (clip.level === 'prod') {
        if (id === 'size') { for (const k of ['W', 'H', 'D']) if (isLocked(m, k)) kept++; else m[k] = v[k]; continue; }
        const a = id === 'decor' || id === 'style' ? id : 'rules';
        for (const [k, x] of Object.entries(v)) if (isLocked(m, `${a}.${k}`)) kept++; else (m[a] ||= {})[k] = copy(x);
        if (a === 'rules') for (const k of ruleKeys(id)) if (!(k in v) && !isLocked(m, `rules.${k}`) && ['slide', 'hinge', 'jointEdge', 'jointPitch', 'pinFront', 'pinBack', 'pinD', 'pinStep'].includes(k)) delete m.rules[k];
        continue;
      }
      if (id === 'own') { setOwn(node, v); continue; }
      if (clip.level === 'sec') {
        const s = sectionAt(m, node); if (!s) continue;
        if (id === 'size') size(s, `w.${s.id}`, v);
        if (id === 'fill') { s.comps = copy(v.comps).map((c) => ids(renew(c))); s.leaves = v.leaves; s.preset = v.preset; }
      }
      if (clip.level === 'comp') {
        const c = compAt(m, node); if (!c) continue;
        if (id === 'size') size(c, `h.${c.id}`, v);
        if (id === 'fill') { const keep = { id: c.id, h: c.h, fixed: c.fixed, sz: c.sz }; for (const k of Object.keys(c)) delete c[k]; Object.assign(c, renew(copy(v)), keep); if (!c.fixed) delete c.fixed; if (!c.sz) delete c.sz; (c.sub || []).forEach((s) => { s.id = newId('s'); s.comps.forEach(ids); }); const s = sectionAt(m, node.replace(/-c\d+$/, '')); if (s) s.preset = 'custom'; }
      }
      if (clip.level === 'unit') {
        if (id === 'door') { if (Object.keys(v).length) (m.doorCfg ||= {})[node] = copy(v); else if (m.doorCfg) delete m.doorCfg[node]; }
        if (id === 'paint') for (const a of ['paint', 'mk', 'sides']) { for (const k of Object.keys(m[a] || {})) if (k === node || k.startsWith(`${node}-`)) delete m[a][k]; for (const [k, x] of Object.entries(v[a] || {})) (m[a] ||= {})[node + k] = x; }
      }
    }
  }
  return { n, kept };
}
