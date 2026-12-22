// Свои шаблоны: сохранить изделие целиком, одну секцию или блок деталей и поставить их снова.
// Чистая логика (без экрана). Хранение — библиотека (library.js, записи kind: 'template', файл template.json),
// поэтому в настольной программе шаблоны лежат в «Мебель 3D/Библиотека» и синхронизируются вместе с ней.
//   { v: 1, kind: 'piece', m } — изделие; { kind: 'section', sec, t, H, keep } — секция и правки её деталей (ключи s0-…);
//   { kind: 'ops', ax, box, ops, fits } — присадка одной детали (ставится на любую другую);
//   { kind: 'block', clip, mats } — детали в свободном виде (буфер обмена partops.js).
import { migrate, newId, normalizeFree } from './model.js';
import { fresh, renameKeys, spliceSections } from './divide.js';
import { toClip, pasteClip, bounds } from './partops.js';
import { solve } from './layout.js';
import { build } from './rules.js';
import { thickAx } from './joints.js';
import { opRings, sizeHV } from './machine.js';
import { fitOps } from './fittings.js';
import { swapFill } from './blocks.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const R = Math.round;
export const TPL_KINDS = { piece: 'Изделие', section: 'Секция', block: 'Блок деталей', ops: 'Присадка', fill: 'Наполнение' };
// Присадка: все отверстия, вырезы и фурнитура одной детали — потом ставятся на другую
export function opsTpl(m, key, p) {
  const ops = m.ops?.[key] || [], fits = (m.fit || []).filter((f) => f.key === key), ax = thickAx(p);
  if (!ops.length && !fits.length) return null;
  return { format: 'mebel3d-tpl', kind: 'ops', ax, box: [...p.box], ops: ops.map(({ id, ...o }) => clone(o)), fits: fits.map(({ id, key: k, ...f }) => clone(f)) };
}
export function applyOpsTpl(m, keys, t) {
  for (const k of keys) { for (const o of t.ops) ((m.ops ||= {})[k] ||= []).push({ ...clone(o), id: newId('o') }); for (const f of t.fits) (m.fit ||= []).push({ ...clone(f), id: newId('h'), key: k }); }
}
const KEEP = ['own', 'paint', 'sides', 'edit', 'ops', 'shape', 'doorCfg', 'mk', 'joints', 'flip', 'names'];
const used = (m, mk) => { const o = {}; for (const v of Object.values(mk || {})) if (m.myMats?.[v.slice(3)]) o[v.slice(3)] = m.myMats[v.slice(3)]; return Object.keys(o).length ? o : null; };

export function pieceTpl(m) {
  const c = clone(m);
  for (const k of ['pid', 'b3dRef', 'saved']) delete c[k];
  return { v: 1, kind: 'piece', m: c };
}
export function sectionTpl(m, si) {
  const c = clone(m), sec = c.sections[si];
  if (!sec) return null;
  renameKeys(c, (k) => { const q = /^s(\d+)(-.*)?$/.exec(k); return q && +q[1] === si ? `s0${q[2] || ''}` : null; });
  const keep = {};
  for (const f of KEEP) if (c[f]) { const o = Object.fromEntries(Object.entries(c[f]).filter(([k]) => k[0] !== '@')); if (Object.keys(o).length) keep[f] = o; }
  if (c.fit?.length) keep.fit = c.fit;
  delete sec.joinNext;
  const mats = used(m, keep.mk);
  return { v: 1, kind: 'section', sec, W: R(sec.w), H: R(m.H), D: R(m.D), t: m.rules.t, keep, ...(mats ? { mats } : {}) };
}
export function blockTpl(m, built, keys) {
  const clip = toClip(m, built, keys);
  if (!clip) return null;
  const b = bounds(clip.items.map((t) => t.fp.box));
  for (const t of clip.items) t.fp.box = t.fp.box.map((v, i) => (i < 3 ? v - b[i] : v));
  return { v: 1, kind: 'block', clip, W: R(b[3]), H: R(b[4]), D: R(b[5]) };
}
// Изделие из шаблона; W/H/D — другие размеры
export function pieceFrom(t, { W, H, D } = {}) {
  const m = migrate(clone(t.m));
  delete m.pid;
  if (m.type !== 'free') { if (W > 0) m.W = W; if (H > 0) m.H = H; if (D > 0) m.D = D; }
  return m;
}
// Поставить секцию на место at (по умолчанию — справа). Ширина изделия растёт на неё (в связанном режиме соседи потеснятся).
export function insertSection(m, t, at = m.sections.length) {
  const s = clone(t.sec);
  s.id = newId('s'); fresh(s); s.fixed = false;
  if (!m.linked) m.W += s.w + m.rules.t;
  // отсеки секции подгоняются под высоту нового изделия: растягиваются те, что не закреплены
  spliceSections(m, at, 0, s);
  const to = (k) => k.split('|').map((q) => q.replace(/^s0(?=-|$)/, `s${at}`)).join('|');
  for (const f of KEEP) if (t.keep?.[f]) { m[f] ||= {}; for (const [k, v] of Object.entries(clone(t.keep[f]))) m[f][to(k)] = v; }
  for (const q of t.keep?.fit || []) (m.fit ||= []).push({ ...clone(q), id: newId('h'), key: to(q.key) });
  if (t.mats) m.myMats = { ...t.mats, ...m.myMats };
  return at;
}
// Поставить блок деталей: at — левый нижний задний угол; без него — справа от изделия
export function insertBlock(m, built, t, at = null) {
  return pasteClip(m, built, clone(t.clip), at || [R(m.W) + 100, 0, 0]);
}
// Готовые детали шаблона — для картинки и размеров в карточке. → { parts, W, H, D }
export function tplParts(t) {
  if (t.kind === 'ops') { const [H, V] = sizeHV(t.ax, t.box), m = migrate({ ...clone(BLANK), type: 'free', kind: 'free', W: H, H: V, D: 18, sections: [], free: [{ id: 'p', name: 'Панель', mat: 'body', ax: 'z', box: [0, 0, 0, H, V, 18], edges: [0, 0, 0, 0], role: 'panel' }], ops: { p: clone(t.ops) }, fit: t.fits.map((f, i) => ({ ...clone(f), id: `h${i}`, key: 'p' })) }); normalizeFree(m); return { parts: build(m).parts, W: R(H), H: R(V), D: R(t.box[3 + t.ax]) }; }
  if (t.kind === 'fill') {
    const m = migrate({ ...clone(BLANK), W: t.W + 2 * t.t, H: t.level === 'sec' ? t.H + 100 : t.H + 2 * t.t, D: t.D, rules: { t: t.t, ...(t.level === 'sec' ? {} : { base: 'none' }) }, sections: [{ id: 's', w: t.W, leaves: 1, comps: [{ id: 'c', h: t.H, fill: 'none', drawers: 0, front: 'open' }] }] });
    swapFill(m, t.level === 'sec' ? 's0' : 's0-c0', clone(t.g), []); solve(m);
    return { parts: build(m).parts, W: R(m.W), H: R(m.H), D: R(m.D) };
  }
  const m = t.kind === 'piece' ? pieceFrom(t) : t.kind === 'section'
    ? migrate({ ...clone(BLANK), W: t.W + 2 * t.t, H: t.H, D: t.D, rules: { t: t.t }, sections: [clone(t.sec)], ...(t.mats ? { myMats: clone(t.mats) } : {}), ...Object.fromEntries(KEEP.filter((f) => t.keep?.[f]).map((f) => [f, clone(t.keep[f])])) })
    : migrate({ ...clone(BLANK), type: 'free', kind: 'free', W: t.W, H: t.H, D: t.D, sections: [], free: t.clip.items.map((q) => ({ ...clone(q.fp), id: newId('f') })) });
  if (m.type === 'free') normalizeFree(m);
  if (m.type === 'cabinet') solve(m);
  return { parts: build(m).parts, W: R(m.W), H: R(m.H), D: R(m.D) };
}
const BLANK = { name: 'Шаблон', type: 'cabinet', kind: 'wardrobe', W: 600, H: 2000, D: 500, decor: { body: 'white', front: 'white' }, paint: {} };

export function checkTpl(t) {
  if (t?.kind === 'piece' && t.m) return true;
  if (t?.kind === 'fill') return !!t.g?.fill && (t.level === 'comp' || (t.level === 'sec' && t.g.fill.comps?.length > 0));
  if (t?.kind === 'section' && t.sec?.comps?.length) return true;
  if (t?.kind === 'ops' && Array.isArray(t.ops) && Array.isArray(t.fits) && t.box?.length === 6) return t.ops.length + t.fits.length > 0;
  return t?.kind === 'block' && t.clip?.format === 'mebel3d-clip' && t.clip.items?.length > 0;
}

// Картинка присадки: контур детали и всё, что на ней сверлят и вырезают
export function opsSvg(t, size = 110) {
  const [H, V] = sizeHV(t.ax, t.box), k = (size - 6) / Math.max(H, V), X = (h) => (3 + h * k).toFixed(1), Y = (v) => (3 + (V - v) * k).toFixed(1), T = t.box[3 + t.ax];
  const all = [...t.ops.filter((o) => o.t !== 'edge'), ...t.fits.flatMap((f) => fitOps(f, t.ax, t.box, T))].flatMap((o) => opRings(o, H, V));
  return `<svg viewBox="0 0 ${(H * k + 6).toFixed(1)} ${(V * k + 6).toFixed(1)}" width="${(H * k + 6).toFixed(0)}" height="${(V * k + 6).toFixed(0)}"><rect x="3" y="3" width="${(H * k).toFixed(1)}" height="${(V * k).toFixed(1)}" fill="var(--tf,#fff)" stroke="currentColor"/>${all.map((r) => (r.c ? `<circle cx="${X(r.c[0])}" cy="${Y(r.c[1])}" r="${Math.max(1.4, (r.c[2] / 2) * k).toFixed(1)}" fill="currentColor"/>` : `<path d="M${r.pts.map(([h, v]) => `${X(Math.max(0, Math.min(H, h)))} ${Y(Math.max(0, Math.min(V, v)))}`).join('L')}Z" fill="none" stroke="currentColor"/>`)).join('')}</svg>`;
}
