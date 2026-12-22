// Материалы деталей: из чего деталь сделана (ЛДСП, МДФ, фанера, массив, стекло, зеркало, металл, камень) — отдельно от цвета.
//   m.mk = { '@body' | '@front' | '@box' | '@top' … — материал всей роли, '<ключ детали>' — одной детали } → вид из MAT_KINDS или 'my:<id>'
//   m.myMats[id] — свои материалы, которые использует проект (копия — чтобы открывался на другом компьютере)
//   m.rules.sheets[вид] = [длина, ширина] — свой размер листа для вида
// Листовые материалы идут в раскрой своими листами, остальные заказывают в размер (м²).
export const MAT_KINDS = {
  chip: { name: 'ЛДСП', note: 'плита с готовым декором, кромка обязательна' },
  mdf: { name: 'МДФ', note: 'под краску, плёнку или фрезеровку', sheet: [2800, 2070] },
  ply: { name: 'Фанера', note: 'берёзовая, крепкая, торец можно оставить открытым', sheet: [2440, 1220], fin: '#dcc199|wood' },
  wood: { name: 'Массив дерева', note: 'мебельный щит, без кромки', sheet: [3000, 1200], fin: '#c39a6b|oak', noEdge: true },
  glass: { name: 'Стекло', note: 'закалённое, заказывают в размер', order: true, noEdge: true, color: '#dfece8', look: 'glass' },
  mirror: { name: 'Зеркало', note: 'заказывают в размер', order: true, noEdge: true, color: '#cfd8d9', look: 'mirror' },
  metal: { name: 'Металл', note: 'лист, заказывают в размер', order: true, noEdge: true, fin: '#b4b8bb|metal' },
  stone: { name: 'Камень', note: 'натуральный или искусственный, заказывают в размер', order: true, noEdge: true, fin: 'marbleW' },
};
export const ROLES = { body: 'Корпус', front: 'Фасады', box: 'Ящики', top: 'Столешница' };
export const ROLE_T = { body: 't', front: 'tFront', box: 'tBox', back: 'tBack', top: 'topT' };

// вид материала по ключу: { id, name, kind, … } или null
export function matDef(m, id) {
  if (!id) return null;
  const own = m?.myMats?.[id];
  if (own) return { id, ...MAT_KINDS[own.kind], ...own, note: MAT_KINDS[own.kind]?.note, sheet: MAT_KINDS[own.kind]?.order ? null : [own.L || 2800, own.W || 2070], own: true };
  return MAT_KINDS[id] ? { id, kind: id, ...MAT_KINDS[id] } : null;
}
export const mkOf = (m, key, mat) => m.mk?.[key] || m.mk?.[`@${mat}`] || null;

// Поля детали от её материала (rules.js, при сборке детали)
export function matFields(m, o) {
  const d = matDef(m, mkOf(m, o.key, o.mat));
  if (!d || o.mat === 'back' || o.mat === 'trim' || o.mat === 'glass') return null;
  const s = m.rules?.sheets?.[d.id] || d.sheet;
  return {
    mk: d.id, mkName: d.name, mkKind: d.kind,
    ...(d.order ? { order: true } : s ? { sheetL: s[0], sheetW: s[1] } : {}),
    ...(d.look ? { look: d.look, decor: null, texture: null, decorName: d.look === 'glass' ? 'Прозрачное' : 'Зеркальное', color: d.color } : {}),
    ...(d.own && Object.keys(normSurf(d)).length ? { surf: normSurf(d) } : {}),
    ...(d.noEdge ? { edges: [0, 0, 0, 0] } : {}),
  };
}
// в раскрой не идёт: заказывают в размер или покупают готовым
export const toOrder = (p) => p.mat === 'glass' || !!p.order;
export const noEdgeMat = (p) => p.mat === 'back' || p.mat === 'glass' || !!MAT_KINDS[p.mkKind]?.noEdge;

// Поставить материал: at — '@роль' или ключ детали; id — вид, 'my:…' или '' (вернуть как было). mine — список своих материалов мастерской.
export function setMaterial(m, at, id, { mine = [], thick = true } = {}) {
  const role = at[0] === '@' ? at.slice(1) : null;
  m.mk ||= {};
  if (!id || (id === 'chip' && role)) delete m.mk[at]; else m.mk[at] = id;
  const own = mine.find((x) => x.id === id);
  if (own) (m.myMats ||= {})[id] = { ...own };
  const d = matDef(m, id), fin = own?.fin || d?.fin;
  if (fin) { if (role) m.decor[role] = fin; else m.paint[at] = fin; }
  if (own?.T && role && thick && ROLE_T[role]) m.rules[ROLE_T[role]] = own.T;
  gc(m);
  return d;
}
// свои материалы, которые больше нигде не стоят, из проекта убираем
function gc(m) {
  const used = new Set(Object.values(m.mk || {}));
  for (const k of Object.keys(m.myMats || {})) if (!used.has(k)) delete m.myMats[k];
  if (m.mk && !Object.keys(m.mk).length) delete m.mk;
  if (m.myMats && !Object.keys(m.myMats).length) delete m.myMats;
}

// ---------- замена A → B по всему изделию ----------
// Что сейчас стоит на деталях: [{ id, decor, mk, name, n, area, color, texture }]
export const useId = (p) => `${p.mk || ''}¦${p.decor || p.look || ''}`;
export function usedMaterials(parts) {
  const by = new Map();
  for (const p of parts) {
    if (p.mat === 'back' || p.mat === 'trim' || p.mat === 'glass') continue;
    const id = useId(p), u = by.get(id) || { id, decor: p.decor, mk: p.mk || '', name: [p.mkName, p.decorName].filter(Boolean).join(' · ') + (p.mat === 'box' ? ' (короба ящиков)' : ''), n: 0, area: 0, color: p.color, texture: p.texture };
    u.n++; u.area += (p.L * p.Wd) / 1e6; by.set(id, u);
  }
  return [...by.values()].sort((a, b) => b.area - a.area);
}
// to: { fin — цвет (или null — оставить), mk — материал ('' — ЛДСП, undefined — оставить) }. Возвращает число деталей.
export function replaceMaterial(m, parts, fromId, to, { mine = [] } = {}) {
  const hit = parts.filter((p) => useId(p) === fromId && p.mat !== 'back' && p.mat !== 'trim' && p.mat !== 'glass');
  if (!hit.length) return 0;
  const roleOf = (p) => (['body', 'front', 'top', 'clad'].includes(p.mat) ? p.mat : null), all = new Map();
  for (const p of parts) { const r = roleOf(p); if (r) (all.get(r) || all.set(r, []).get(r)).push(p); }
  const done = new Set();
  for (const r of new Set(hit.map(roleOf).filter(Boolean))) {
    // вся роль в этом материале и отдельно не красилась — меняем роль: новые детали тоже будут такими
    const free = all.get(r).filter((p) => !m.paint?.[p.key0 || p.key] && !m.mk?.[p.key0 || p.key]);
    if (!free.length || !free.every((p) => useId(p) === fromId)) continue;
    if (to.mk !== undefined) setMaterial(m, `@${r}`, to.mk, { mine });
    if (to.fin) m.decor[r] = to.fin;
    free.forEach((p) => done.add(p));
  }
  for (const p of hit) {
    if (done.has(p)) continue;
    const k = p.key0 || p.key;
    if (to.mk !== undefined) setMaterial(m, k, to.mk || (m.mk?.[`@${p.mat}`] ? 'chip' : ''), { mine });
    if (to.fin) m.paint[k] = to.fin;
  }
  return hit.length;
}

// ---------- волокна и пильный размер ----------
const DIR = new Set(['wood', 'oak', 'walnut', 'wenge', 'metal', 'reed']);
// есть ли у декора направление: дерево и шлифованный металл — да, фото-текстуры — считаем, что да; однотонные и камень — нет
export const hasGrain = (p) => !!p.texture && (DIR.has(p.texture) || /^(lib|pk):/.test(p.texture));
// волокна идут поперёк длины детали L?
export function grainAcross(p) {
  if (p.grain === 'w') return true;
  if (typeof p.grain !== 'number') return false;
  const along = Math.abs(p.box[3 + p.grain] - p.L) <= Math.abs(p.box[3 + p.grain] - p.Wd);
  return !along;
}
// Пильный размер = чистовой минус кромка на торцах: edges [длинная сторона, длинная, короткая, короткая]
export function cutSize(p) {
  const e = p.edges || [], r = (v) => Math.round(v * 10) / 10;
  if (p.bent) return { L: r(p.L), W: r(p.Wd) };
  return { L: r(p.L - (+e[2] || 0) - (+e[3] || 0)), W: r(p.Wd - (+e[0] || 0) - (+e[1] || 0)) };
}

// ---------- свои материалы мастерской (на этом компьютере) ----------
const KEY = 'mebel3d.mats';
// Поверхность своего материала, 0–100: шероховатость, лак (блеск поверх), металл (отражение), прозрачность. Не заданы — по текстуре.
export const SURF = { rough: ['Шероховатость', 'Матовая бумага — 100, зеркало — 0'], coat: ['Лак поверх', 'Блик сверху, как у глянцевой эмали'], metal: ['Отражение металла', '0 — краска и дерево, 100 — металл'], clear: ['Прозрачность', '0 — плита, 90 — стекло'] };
export function normSurf(x) { const o = {}; for (const k of Object.keys(SURF)) { const v = x[k]; if (v === '' || v == null) continue; const q = +String(v).replace(',', '.'); if (Number.isFinite(q)) o[k] = Math.round(Math.min(k === 'clear' ? 95 : 100, Math.max(0, q))); } return o; }
export function normMat(x) {
  if (!x || !String(x.name || '').trim()) return null;
  const n = (v, lo, hi, d) => { const q = +String(v ?? '').replace(',', '.'); return Number.isFinite(q) && q >= lo && q <= hi ? Math.round(q * 10) / 10 : d; };
  return {
    id: /^my:/.test(x.id || '') ? x.id : `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: String(x.name).trim().slice(0, 60), kind: MAT_KINDS[x.kind] ? x.kind : 'chip', fin: String(x.fin || 'white').slice(0, 80),
    L: n(x.L, 200, 6000, 2800), W: n(x.W, 100, 3000, 2070), T: n(x.T, 1, 100, 18), price: n(x.price, 0, 1e7, null),
    ...normSurf(x),
  };
}
export function loadMats(store = globalThis.localStorage) {
  try { return (JSON.parse(store?.getItem(KEY) || '[]') || []).map(normMat).filter(Boolean); } catch { return []; }
}
export function saveMats(list, store = globalThis.localStorage) {
  try { store?.setItem(KEY, JSON.stringify(list)); } catch { /* нет хранилища */ }
}
export const priceKey = (x) => (MAT_KINDS[x.kind]?.order ? `order|${x.id}|${x.T}|` : `sheet|${x.id}|${x.T}|`);
