// Связанные блоки: одно наполнение в нескольких отсеках или секциях. Поправили блок — поменялись все копии. Чистая логика.
// m.blocks = [{ id, name, level:'comp'|'sec', open:[группы], g:{ fill, size, paint, door, own } }]; копия — отсек или секция с полем blk = id блока.
// open — какие группы автор разрешил менять в копиях; остальные всегда такие, как в блоке.
import { compAt, eachSection, levelOf, sectionAt } from './cfg.js';
import { newId } from './model.js';

const J = JSON.stringify, copy = (x) => (x === undefined ? undefined : JSON.parse(J(x)));
export const BLOCK_PARTS = { fill: 'Наполнение и число ящиков', size: 'Размер', paint: 'Цвет и материал', door: 'Ручки и петли', own: 'Фурнитура и исключения' };
const GROUPS = Object.keys(BLOCK_PARTS);
export const nodeAt = (m, node) => (levelOf(node) === 'sec' ? sectionAt(m, node) : levelOf(node) === 'comp' ? compAt(m, node) : null);
export const blockById = (m, id) => (m.blocks || []).find((b) => b.id === id) || null;

// Ключ детали относительно узла: '' — сам узел, '-d0-front' — внутри него, '@-0' — дверь, которая начинается с этого отсека
const split = (node) => /^(.*s\d+)-c(\d+)$/.exec(node);
const relKey = (node, k) => {
  if (k === node || k.startsWith(`${node}-`)) return k.slice(node.length);
  const q = split(node), d = q && `${q[1]}-door${q[2]}-`;
  return d && k.startsWith(d) ? `@-${k.slice(d.length)}` : null;
};
const absKey = (node, r) => { if (r[0] !== '@') return node + r; const q = split(node); return q ? `${q[1]}-door${q[2]}${r.slice(1)}` : null; };
const take = (m, node, f) => { const o = {}; for (const [k, v] of Object.entries(m[f] || {}).sort((a, b) => (a[0] < b[0] ? -1 : 1))) { if (k[0] === '@') continue; const r = relKey(node, k); if (r !== null) o[r] = copy(v); } return o; };
const put = (m, node, f, o) => { for (const k of Object.keys(m[f] || {})) if (k[0] !== '@' && relKey(node, k) !== null) delete m[f][k]; for (const [r, v] of Object.entries(o || {})) { const k = absKey(node, r); if (k) (m[f] ||= {})[k] = copy(v); } };

// Содержимое узла по группам
const TOP = ['id', 'h', 'w', 'fixed', 'sz', 'blk', 'joinNext', 'split', 'step'];
const bare = (x) => { const o = copy(x); for (const k of TOP) delete o[k]; return o; };
export function takeBlock(m, node) {
  const x = nodeAt(m, node); if (!x) return null;
  const sec = levelOf(node) === 'sec';
  return { fill: bare(x), size: { v: sec ? x.w : x.h, fixed: !!x.fixed }, paint: { paint: take(m, node, 'paint'), mk: take(m, node, 'mk'), sides: take(m, node, 'sides') }, door: take(m, node, 'doorCfg'), own: take(m, node, 'own') };
}
// Для сравнения: без номеров и без размеров, которые считает программа; связанные блоки внутри сравниваются сами по себе
const plain = (c) => (c.blk ? { blk: c.blk } : { ...Object.fromEntries(Object.entries(c).filter(([k, v]) => !['id', 'h', 'w', 'fixed', 'sub', 'comps', 'sz'].includes(k) && v !== undefined && v !== null && v !== false && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length)).sort((a, b) => (a[0] < b[0] ? -1 : 1))), ...(c.fixed ? { s: Math.round((c.h ?? c.w) * 10) / 10 } : {}), ...(c.sub?.length ? { sub: c.sub.map(plain) } : {}), ...(c.comps ? { comps: c.comps.map(plain) } : {}) });
const sig = (g, v) => J(g === 'fill' ? { ...plain({ ...v, blk: undefined }), preset: undefined } : g === 'size' ? Math.round((v?.v || 0) * 10) / 10 : v || {});
const same = (g, a, b) => sig(g, a) === sig(g, b);

// Все копии блоков в изделии: [{ node, id }] — сначала внешние
export function linked(m, id = null) {
  const out = [];
  eachSection(m, (s, k) => { if (s.blk && (!id || s.blk === id)) out.push({ node: k, id: s.blk }); s.comps.forEach((c, i) => { if (c.blk && (!id || c.blk === id)) out.push({ node: `${k}-c${i}`, id: c.blk }); }); });
  return out.sort((a, b) => a.node.length - b.node.length);
}
export const copiesOf = (m, id) => linked(m, id).map((x) => x.node);
const closed = (b) => GROUPS.filter((g) => !b.open.includes(g));

// Копии, у которых закрытые настройки разошлись с блоком → [{ node, id, groups }]
export function strayed(m) {
  return linked(m).map(({ node, id }) => { const b = blockById(m, id); if (!b) return null; const t = takeBlock(m, node), groups = closed(b).filter((g) => !same(g, t[g], b.g[g])); return groups.length ? { node, id, groups } : null; }).filter(Boolean);
}
const ids = (c) => { c.id = newId('c'); (c.sub || []).forEach((s) => { s.id = newId('s'); s.comps.forEach(ids); }); return c; };
function write(m, node, b, groups) {
  const x = nodeAt(m, node), sec = levelOf(node) === 'sec';
  for (const g of groups) {
    const v = b.g[g];
    if (g === 'fill') { for (const k of Object.keys(x)) if (!TOP.includes(k)) delete x[k]; Object.assign(x, copy(v)); if (sec) x.comps.forEach(ids); else (x.sub || []).forEach((s) => { s.id = newId('s'); s.comps.forEach(ids); }); if (!sec) { const s = sectionAt(m, split(node)[1]); if (s) s.preset = 'custom'; } }
    if (g === 'size') { x[sec ? 'w' : 'h'] = v.v; x.fixed = true; delete x.sz; }
    if (g === 'paint') { put(m, node, 'paint', v.paint); put(m, node, 'mk', v.mk); put(m, node, 'sides', v.sides || {}); }
    if (g === 'door') put(m, node, 'doorCfg', v);
    if (g === 'own') put(m, node, 'own', v);
  }
}
// Привести все копии к блоку (закрытые группы). Внешние блоки раньше вложенных. → сколько копий изменилось
export function syncBlocks(m) {
  const hit = new Set();
  for (let i = 0; i < 500; i++) { const x = strayed(m)[0]; if (!x) break; write(m, x.node, blockById(m, x.id), x.groups); hit.add(x.node); }
  return hit.size;
}
// Внутри блока a стоит блок b (или наоборот) — ставить их друг в друга нельзя
const inside = (x, id) => (x.comps || []).some((c) => c.blk === id || (c.sub || []).some((s) => s.blk === id || inside(s, id))) || (x.sub || []).some((s) => s.blk === id || inside(s, id));
const reach = (m, a, b, seen = new Set()) => { if (a === b) return true; if (seen.has(a)) return false; seen.add(a); const d = blockById(m, a); return !!d && (m.blocks || []).some((q) => q.id !== a && inside(d.g.fill, q.id) && reach(m, q.id, b, seen)); };
export function canLink(m, node, id) {
  const b = blockById(m, id), x = nodeAt(m, node); if (!b || !x || levelOf(node) !== b.level) return false;
  // узел лежит внутри копии другого блока, который содержит этот, — получился бы бесконечный блок
  return !linked(m).some((q) => node !== q.node && node.startsWith(`${q.node}-`) && reach(m, id, q.id));
}
// Куда можно поставить блок: узлы того же рода, кроме уже занятых им
export function places(m, level) { const out = []; eachSection(m, (s, k) => { if (level === 'sec') out.push(k); else s.comps.forEach((c, i) => out.push(`${k}-c${i}`)); }); return out; }

// Сделать узел блоком. open — открытые группы
export function makeBlock(m, node, { name = '', open = ['size', 'paint'] } = {}) {
  const x = nodeAt(m, node), g = takeBlock(m, node); if (!g || x.blk) return null;
  const b = { id: newId('b'), name: name.trim() || `Блок ${(m.blocks || []).length + 1}`, level: levelOf(node), open: GROUPS.filter((q) => open.includes(q)), g };
  (m.blocks ||= []).push(b); x.blk = b.id;
  return b;
}
// Поставить блок в узел (или заменить один блок другим на том же месте). Открытые в новом блоке настройки остаются, как были у копии.
export function linkBlock(m, node, id) {
  if (!canLink(m, node, id)) return false;
  const b = blockById(m, id), x = nodeAt(m, node);
  x.blk = id; write(m, node, b, closed(b));
  syncBlocks(m); return true;
}
export function detach(m, node) { const x = nodeAt(m, node); if (!x?.blk) return false; delete x.blk; dropUnused(m); return true; }
// Блок становится таким, как эта копия, и обновляет остальные
export function pushBlock(m, node) {
  const b = blockById(m, nodeAt(m, node)?.blk); if (!b) return 0;
  const t = takeBlock(m, node); for (const g of closed(b)) b.g[g] = t[g];
  return syncBlocks(m);
}
export function setOpen(m, id, open, from) { const b = blockById(m, id); if (!b) return; b.open = GROUPS.filter((g) => open.includes(g)); const t = from && takeBlock(m, from); if (t) for (const g of closed(b)) b.g[g] = t[g]; syncBlocks(m); }
export function dropUnused(m) { if (!m.blocks) return; const used = new Set(linked(m).map((x) => x.id)); m.blocks = m.blocks.filter((b) => used.has(b.id) || m.blocks.some((q) => used.has(q.id) && inside(q.g.fill, b.id))); if (!m.blocks.length) delete m.blocks; }

// Правка разошлась с блоком: 'all' — перенести в блок и во все копии, 'off' — отвязать изменённые
export function settle(m, how, list = strayed(m)) {
  if (how === 'off') for (const x of list) detach(m, x.node);
  else { const done = new Set(); for (const x of list) if (!done.has(x.id)) { done.add(x.id); pushBlock(m, x.node); } }
}

// ---------- заменить наполнение на месте (не связанное) ----------
// Поставить наполнение отсека или секции из шаблона вместо прежнего; размер места и подходящие настройки остаются
export function swapFill(m, node, g, keep = ['size', 'paint', 'door']) {
  const x = nodeAt(m, node); if (!x || !g?.fill) return false;
  const before = takeBlock(m, node); delete x.blk;
  write(m, node, { g }, GROUPS.filter((q) => q !== 'size' && g[q]));
  for (const q of keep) if (q !== 'size') {
    const mine = before[q], cur = takeBlock(m, node)[q];
    if (q === 'paint') write(m, node, { g: { paint: { paint: { ...cur.paint, ...mine.paint }, mk: { ...cur.mk, ...mine.mk }, sides: { ...cur.sides, ...mine.sides } } } }, ['paint']);
    else write(m, node, { g: { [q]: { ...cur, ...mine } } }, [q]);
  }
  dropUnused(m); return true;
}
const unlink = (x) => { if (x && typeof x === 'object') { if (!Array.isArray(x)) delete x.blk; Object.values(x).forEach(unlink); } return x; };
// Наполнение как шаблон в библиотеку: блок можно поставить и в другое изделие
export function fillTpl(m, node, open = ['size', 'paint']) {
  const g = takeBlock(m, node), sec = levelOf(node) === 'sec'; if (!g) return null;
  unlink(g.fill);
  return { v: 1, kind: 'fill', level: levelOf(node), W: Math.round(sec ? g.size.v : sectionAt(m, split(node)[1]).w), H: Math.round(sec ? m.H - 100 : g.size.v), D: Math.round(m.D), t: m.rules.t, open, g };
}
// Шаблон секции (templates.js) → наполнение для замены на месте
export const fromSection = (t) => ({ level: 'sec', g: takeBlock({ sections: [t.sec], ...t.keep }, 's0') });
