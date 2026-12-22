// Уровни «набор» и «весь проект»: одно значение на всю кухню (или стену шкафов), модули его наследуют.
// Значение, заданное в модуле вручную (m.who) или запертое, остаётся как есть — это исключение; его видно и можно заменить.
import { PRODUCTS, FRONT_STYLES, HANDLES, HW_SYSTEMS } from './model.js';
import { JOINTS } from './joints.js';
import { getPath, isLocked } from './cfg.js';
import { cornerOf, twoWalls } from './corner.js';
import { KITCHEN } from './room.js';

const isK = (it) => /^Кухня/.test(PRODUCTS[it.m?.kind]?.cat || '');
const low = (it) => it.level !== 'wall' && it.m.H < 1500, up = (it) => it.level === 'wall';
export const SCOPES = {
  kitchen: { name: 'Кухня', has: isK },
  furn: { name: 'Остальное', has: (it) => !isK(it) },
  all: { name: 'Всё помещение', has: () => true },
};
const num = (id, name, path, min, max, o = {}) => ({ id, name, path, min, max, unit: 'мм', ...o });
export const SET_FIELDS = [
  num('baseH', 'Высота нижних (со столешницей)', 'H', 600, 1200, { sc: ['kitchen'], on: (it) => low(it) && it.wall !== 'free' && PRODUCTS[it.m.kind]?.rules?.top === 'countertop', to: (v, it, R) => (it.underTop ? v - R.worktop.T : v), kd: 'baseH', room: true }),
  num('baseD', 'Глубина нижних', 'D', 300, 900, { sc: ['kitchen'], on: (it) => low(it) && it.wall !== 'free' && !(it.m.type === 'corner' && cornerOf(it.m).k === 'end'), def: 560, corner: true }),
  num('wallH', 'Высота навесных', 'H', 200, 1200, { sc: ['kitchen'], on: up, def: 720 }),
  num('wallD', 'Глубина навесных', 'D', 150, 600, { sc: ['kitchen'], on: up, def: 320, corner: true }),
  num('upperY', 'Низ навесных от пола', 'y', 900, 2200, { sc: ['kitchen'], on: up, kd: 'upperY', item: true, room: true }),
  num('H', 'Высота', 'H', 300, 3000, { sc: ['furn'], on: (it) => it.m.H >= 1500 }),
  num('D', 'Глубина', 'D', 200, 900, { sc: ['furn'], on: (it) => it.m.H >= 1500 }),
  num('legH', 'Высота опор и цоколя', 'rules.legH', 0, 300, { sc: ['kitchen', 'furn', 'all'], on: (it) => it.m.rules?.base === 'legs', kd: 'legH' }),
  num('t', 'Толщина корпуса', 'rules.t', 8, 40), num('tFront', 'Толщина фасадов', 'rules.tFront', 8, 40), num('gap', 'Зазор между фасадами', 'rules.gap', 0, 20),
  num('edge', 'Кромка на видимых краях', 'rules.edgeVisible', 0, 3),
  { id: 'joint', name: 'Крепёж корпуса', path: 'rules.joint', opts: Object.fromEntries(Object.entries(JOINTS).map(([k, v]) => [k, v.name || v])) },
  { id: 'hwSys', name: 'Система фурнитуры', path: 'rules.hwSys', opts: Object.fromEntries(Object.entries(HW_SYSTEMS).map(([k, v]) => [k, v.name])) },
  { id: 'front', name: 'Стиль фасадов', path: 'style.front', opts: Object.fromEntries(Object.entries(FRONT_STYLES).map(([k, v]) => [k, v.name])), on: (it) => !PRODUCTS[it.m.kind]?.style?.front },
  { id: 'handle', name: 'Ручки', path: 'style.handle', opts: Object.fromEntries(Object.entries(HANDLES).map(([k, v]) => [k, v.name])) },
  { id: 'handleColor', name: 'Цвет ручек', path: 'style.handleColor', hidden: true },
  { id: 'dBody', name: 'Цвет корпуса', path: 'decor.body', hidden: true }, { id: 'dFront', name: 'Цвет фасадов', path: 'decor.front', hidden: true },
];
export const fieldOf = (id) => SET_FIELDS.find((f) => f.id === id);
export const setFields = (scope) => SET_FIELDS.filter((f) => !f.hidden && (!f.sc || f.sc.includes(scope)));
export const kitOf = (R) => ({ ...KITCHEN, ...Object.fromEntries(Object.entries(R.sets?.kitchen || {}).filter(([k]) => fieldOf(k)?.room)) });
const mods = (R, scope) => R.items.filter((it) => it.m && SCOPES[scope].has(it));
export const countOf = (R, scope) => mods(R, scope).length;
export const scopesOf = (R) => Object.keys(SCOPES).filter((k) => k !== 'all' && countOf(R, k)).concat(countOf(R, 'all') ? ['all'] : []);
const cornerD = (f, it) => f.corner && twoWalls(it.m);
const valOf = (f, it) => (f.item ? it.y || 0 : cornerD(f, it) ? cornerOf(it.m).d : getPath(it.m, f.path));
const wanted = (R, f, v, it) => (f.to ? f.to(v, it, R) : v);
// Чьё значение: набор спорит только с тем, что человек задал в самом модуле
const mine = (f, it) => (f.item ? !!it.ownY : !!it.m.who?.[f.path] || isLocked(it.m, f.path));
// Общее значение набора: заданное, иначе то, что стоит у большинства
export function setValue(R, scope, id) {
  const f = fieldOf(id), set = R.sets?.[scope]?.[id] ?? (scope === 'all' ? undefined : R.sets?.all?.[id]); if (set !== undefined) return set;
  const n = new Map(); for (const it of mods(R, scope)) if (!f.on || f.on(it)) { let v = valOf(f, it); if (f.to && it.underTop) v += R.worktop.T; n.set(v, (n.get(v) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? f.def ?? KITCHEN[f.kd];
}
// Что будет: { hit — модули, которые изменятся, same — уже такие, kept — оставлены как исключения }
export function planSet(R, scope, id, v, { force = false } = {}) {
  const f = fieldOf(id), out = { hit: [], same: [], kept: [] };
  for (const it of mods(R, scope)) {
    if (f.on && !f.on(it)) continue;
    if (valOf(f, it) === wanted(R, f, v, it)) out.same.push(it.id); else if ((mine(f, it) && !force) || (!f.item && isLocked(it.m, f.path))) out.kept.push(it.id); else out.hit.push(it.id);
  }
  return out;
}
function put(R, f, v, it, scope) {
  const x = wanted(R, f, v, it), m = it.m;
  if (f.item) { it.y = x; delete it.ownY; return; }
  if (cornerD(f, it)) { const d = x - cornerOf(m).d; m.corner = { ...m.corner, d: x }; if (m.W - x < 200 && d > 0) { m.W += d; m.D += d; } } else { const [a, b] = f.path.split('.'); if (b) (m[a] ||= {})[b] = x; else m[a] = x; }
  (m.proj ||= {})[f.path] = x; (m.projFrom ||= {})[f.path] = scope; if (m.who) delete m.who[f.path];
}
export function applySet(R, scope, id, v, opt) {
  const f = fieldOf(id), plan = planSet(R, scope, id, v, opt); if (!f || !SCOPES[scope]) return plan;
  if (f.min != null && !(v >= f.min && v <= f.max)) throw new Error(`${f.name}: от ${f.min} до ${f.max} мм`);
  ((R.sets ||= {})[scope] ||= {})[id] = v;
  if (scope === 'all') for (const k of ['kitchen', 'furn']) if (R.sets[k]) delete R.sets[k][id]; // проект задан позже — набор следует ему
  if (id === 'legH' && scope !== 'furn') R.plinth.h = v;
  for (const it of mods(R, scope)) if (plan.hit.includes(it.id) || (plan.same.includes(it.id) && !mine(f, it))) put(R, f, v, it, scope);
  return plan;
}
// Новый модуль сразу берёт общие значения: сначала проект, потом свой набор
export function inheritSet(R, it) {
  if (!it.m || !R.sets) return it;
  for (const sc of ['all', isK(it) ? 'kitchen' : 'furn']) for (const [id, v] of Object.entries(R.sets[sc] || {})) { const f = fieldOf(id); if (f && (!f.on || f.on(it))) put(R, f, v, it, sc); }
  return it;
}
// Правка модуля в самом помещении: такое значение — исключение
export function markOwn(it, k) { if (k === 'y') it.ownY = true; else if (it.m) (it.m.who ||= {})[k] = 'user'; }
export const ownOf = (R, scope) => mods(R, scope).flatMap((it) => SET_FIELDS.filter((f) => !f.hidden && (!f.sc || f.sc.includes(scope)) && (!f.on || f.on(it)) && mine(f, it) && R.sets?.[scope]?.[f.id] !== undefined && valOf(f, it) !== wanted(R, f, R.sets[scope][f.id], it)).map((f) => ({ it, f })));
