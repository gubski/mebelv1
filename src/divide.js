// Деление секций и отсеков: по размеру, по долям, поровну. И перенос покраски, правок и отверстий, когда секции сдвигаются.
import { cabW, innerWidth, solve, MIN_SIZE } from './layout.js';
import { compAt, sectionAt } from './cfg.js';
import { newId } from './model.js';

const R1 = (v) => Math.round(v * 10) / 10;
// «3» — поровну на 3 · «1:2:1» — доли · «600; 450,5; *» — размеры (* — остаток) · «30%; 70%» · «1/3; 2/3»
// → [мм…] с суммой total или null, если не разобрали или не помещается.
export function parseSplit(text, total) {
  const s = String(text || '').trim().toLowerCase().replace(/мм|mm/g, '').replace(/(\d),(\d)/g, '$1.$2');
  if (!s) return null;
  if (/^\d+$/.test(s)) { const n = +s; if (n >= 2 && n <= 12) return Array(n).fill(total / n); }
  const shares = /^[\d.]+(\s*:\s*[\d.]+)+$/.test(s);
  const t = s.split(shares ? ':' : /[;\s+]+/).map((x) => x.trim()).filter(Boolean);
  if (t.length < 2 || t.length > 12) return null;
  if (shares) { const w = t.map(Number), sum = w.reduce((a, v) => a + v, 0); return w.every((v) => v > 0) ? w.map((v) => (total * v) / sum) : null; }
  const v = t.map((x) => (/^(\*|x|х|остаток|rest)$/.test(x) ? null : /^[\d.]+%$/.test(x) ? (total * parseFloat(x)) / 100 : /^\d+\/\d+$/.test(x) ? (total * x.split('/')[0]) / x.split('/')[1] : /^[\d.]+$/.test(x) ? +x : NaN));
  if (v.some((x) => Number.isNaN(x) || (x !== null && !(x > 0)))) return null;
  const free = v.filter((x) => x === null).length, sum = v.reduce((a, x) => a + (x || 0), 0);
  if (free) return total - sum > 0 ? v.map((x) => (x === null ? (total - sum) / free : x)) : null;
  return Math.abs(sum - total) <= 1 ? v.map((x) => (x * total) / sum) : null;
}

// Сдвинуть ключи деталей во всех настройках проекта. fn(ключ) → новый ключ или null (детали больше нет).
export function renameKeys(m, fn) {
  const map = (o, f = fn) => { if (!o) return o; const r = {}; for (const [k, v] of Object.entries(o)) { const q = f(k); if (q) r[q] = v; } return r; };
  const two = (k) => { const [a, b] = k.split('|'), x = fn(a), y = fn(b); return x && y ? `${x}|${y}` : null; };
  for (const f of ['paint', 'sides', 'edit', 'ops', 'shape', 'doorCfg', 'names', 'own', 'plock']) if (m[f]) m[f] = map(m[f]);
  // «кто поставил» и замки: пути вида own.<ключ>.<поле>
  for (const f of ['who', 'lock']) if (m[f]) m[f] = map(m[f], (p) => { const q = /^(paint|mk|own|doorCfg|edit|part)\.([^.]+)(\..+)?$/.exec(p); if (!q || q[2][0] === '@') return p; const k = fn(q[2]); return k ? `${q[1]}.${k}${q[3] || ''}` : null; });
  if (m.mk) m.mk = map(m.mk, (k) => (k[0] === '@' ? k : fn(k)));
  for (const f of ['joints', 'flip']) if (m[f]) m[f] = map(m[f], two);
  if (m.fit) m.fit = m.fit.map((q) => ({ ...q, key: fn(q.key) })).filter((q) => q.key);
  if (m.groups) m.groups = m.groups.map((g) => ({ ...g, keys: g.keys.map(fn).filter(Boolean) })).filter((g) => g.keys.length > 1);
  if (m.dims) m.dims = m.dims.map((d) => ({ ...d, a: [fn(d.a[0]), ...d.a.slice(1)], b: [fn(d.b[0]), ...d.b.slice(1)] })).filter((d) => d.a[0] && d.b[0]);
  for (const fp of m.free || []) if (fp.rel?.f) fp.rel.f = fp.rel.f.map((q) => (!q || q[0] === '*' ? q : fn(q[0]) ? [fn(q[0]), q[1], q[2]] : null));
}
// Ряд секций (list) с ключами `${pre}s0`, `${pre}s1`…: заменить n секций начиная с at, не теряя настроек остальных.
// pre — '' у изделия, 's0-c1-' у отсека, который разделён перегородками (cm.sub)
export function spliceList(m, list, pre, at, n, ...ins) {
  const d = ins.length - n, re = new RegExp(`^${pre}s(\\d+)(-.*)?$`);
  if (d || n) renameKeys(m, (k) => {
    const q = re.exec(k); if (!q) return k;
    const i = +q[1], tail = q[2] || '';
    return i < at ? k : i >= at + n ? `${pre}s${i + d}${tail}` : i - at < ins.length ? k : null;
  });
  list.splice(at, n, ...ins);
}
export const spliceSections = (m, at, n, ...ins) => spliceList(m, m.sections, '', at, n, ...ins);
// То же для отсеков секции (полка sN-shelfC стоит над отсеком C, дверь sN-doorC-… начинается с него). sec — номер секции или её узел
export function spliceComps(m, sec, at, n, ...ins) {
  const d = ins.length - n, node = typeof sec === 'number' ? `s${sec}` : sec, re = new RegExp(`^${node}-(c|shelf|door)(\\d+)(.*)$`);
  renameKeys(m, (k) => {
    const q = re.exec(k); if (!q) return k;
    const i = +q[2];
    return i < at ? k : i >= at + n ? `${node}-${q[1]}${i + d}${q[3]}` : i - at < ins.length ? k : null;
  });
  sectionAt(m, node).comps.splice(at, n, ...ins);
}

const clone = (s) => { const c = JSON.parse(JSON.stringify(s)); c.id = newId(); c.fixed = false; c.joinNext = false; fresh(c); return c; };
// новые id у всех вложенных секций и отсеков
// новые номера у отсеков и вложенных секций; связи «как у другой» переезжают на новые номера
export function fresh(s) {
  const re = (list, pre) => { const to = new Map(list.map((x) => { const old = x.id; x.id = newId(pre); return [old, x.id]; })); list.forEach((x) => { if (to.has(x.sz?.to)) x.sz = { ...x.sz, to: to.get(x.sz.to) }; }); };
  re(s.comps, 'c'); s.comps.forEach((x) => { if (x.sub) { re(x.sub, 's'); x.sub.forEach(fresh); } });
}
// место, которое делится: ширина секции или высота отсека минус новые перегородки / полки
export function splitSpace(m, si, ci, n) {
  const s = m.sections[si], t = m.rules.t;
  return (ci == null ? s.w : s.comps[ci].h) - (n - 1) * t;
}
// text → { sizes, n } или { err }
export function splitPlan(m, si, ci, text) {
  const probe = parseSplit(text, 1e6), cnt = /^\s*\d+\s*$/.test(text) ? +text : probe?.length || String(text).split(/[;\s:+]+/).filter(Boolean).length;
  if (!(cnt >= 2)) return { err: 'Напишите число частей, доли (1:2:1) или размеры через «;» (600; *).' };
  const room = splitSpace(m, si, ci, cnt), sizes = parseSplit(text, room);
  if (!sizes) return { err: `Не сходится: свободно ${R1(room)} мм на ${cnt} части. Последний размер можно заменить на *.` };
  if (Math.min(...sizes) < MIN_SIZE) return { err: `Самая узкая часть — ${R1(Math.min(...sizes))} мм, нужно не меньше ${MIN_SIZE}.` };
  return { sizes: sizes.map((v) => Math.round(v * 100) / 100), n: cnt };
}
// Разделить секцию перегородками (ci == null) или отсек полками. Части повторяют наполнение исходной.
export function divide(m, si, ci, text) {
  const p = splitPlan(m, si, ci, text);
  if (p.err) return p;
  const s = m.sections[si];
  if (ci == null) {
    const list = p.sizes.map((w, i) => { const q = i ? clone(s) : s; q.w = w; q.fixed = false; return q; });
    list[0].joinNext = false;
    spliceSections(m, si, 1, ...list);
  } else {
    const c = s.comps[ci], list = p.sizes.map((h, i) => {
      const q = i ? JSON.parse(JSON.stringify(c)) : c;
      if (i) { q.id = newId(); q.fill = 'none'; q.split = false; delete q.blk; delete q.dh; delete q.acc; delete q.inner; delete q.adj; delete q.adjY; delete q.railY; }
      q.h = h; q.fixed = false; return q;
    });
    s.preset = 'custom';
    spliceComps(m, si, ci, 1, ...list);
  }
  solve(m);
  return p;
}
// Все секции изделия: поровну, по долям или размерам (число частей = числу секций)
export function shareSections(m, text) {
  const n = m.sections.length, room = innerWidth(m), sizes = parseSplit(/^\s*(=|поровну|equal)?\s*$/i.test(text) ? String(n) : text, room);
  if (n < 2) return { err: 'В изделии одна секция.' };
  if (!sizes || sizes.length !== n) return { err: `Секций ${n}, на них ${R1(room)} мм. Напишите ${n} долей (например ${Array(n).fill(1).join(':')}) или размеров.` };
  if (Math.min(...sizes) < MIN_SIZE) return { err: `Самая узкая часть — ${R1(Math.min(...sizes))} мм, нужно не меньше ${MIN_SIZE}.` };
  m.sections.forEach((s, i) => { s.w = Math.round(sizes[i] * 100) / 100; s.fixed = false; });
  solve(m);
  return { sizes };
}

// ---------- отсек, который делится дальше ----------
// Разделить отсек node ('s0-c1', 's0-c1-s0-c2'…): dir 'v' — перегородками на секции, 'h' — полками на отсеки. Глубина не ограничена.
export function splitOpening(m, node, dir, text) {
  const q = /^(.*)-c(\d+)$/.exec(node || ''), c = compAt(m, node), s = q && sectionAt(m, q[1]);
  if (!c) return { err: 'Такого отсека нет.' };
  const len = dir === 'v' ? s.w : c.h, probe = parseSplit(text, 1e6), cnt = /^\s*\d+\s*$/.test(text) ? +text : probe?.length || String(text).split(/[;\s:+]+/).filter(Boolean).length;
  if (!(cnt >= 2)) return { err: 'Напишите число частей, доли (1:2:1) или размеры через «;» (600; *).' };
  const room = len - (cnt - 1) * m.rules.t, sizes = parseSplit(text, room);
  if (!sizes) return { err: `Не сходится: свободно ${R1(room)} мм на ${cnt} части. Последний размер можно заменить на *.` };
  if (Math.min(...sizes) < MIN_SIZE) return { err: `Самая узкая часть — ${R1(Math.min(...sizes))} мм, нужно не меньше ${MIN_SIZE}.` };
  const bare = (h, front) => ({ id: newId('c'), h, fixed: false, fill: 'none', drawers: 0, front });
  s.preset = 'custom';
  if (dir === 'v') {
    if (c.sub?.length) return { err: 'Этот отсек уже разделён: выберите одну из его секций.' };
    // наполнение отсека остаётся в первой части; общая дверь остаётся на весь отсек
    const door = c.front === 'door', own = {};
    for (const f of ['fill', 'drawers', 'dh', 'inner', 'adj', 'adjY', 'acc', 'railY']) if (c[f] !== undefined) { own[f] = c[f]; delete c[f]; }
    c.fill = 'none'; c.drawers = 0;
    // перегородка крепится к полкам сверху и снизу — съёмные становятся закреплёнными
    for (const q2 of [c, s.comps[+q[2] - 1]]) if (q2?.shelf) delete q2.shelf;
    c.sub = sizes.map((w, i) => ({ id: newId('s'), w, fixed: false, leaves: 1, preset: 'custom', comps: [{ ...bare(c.h, door ? 'open' : c.front === 'drawer' && i ? 'open' : c.front), ...(i ? {} : own) }] }));
    if (c.front === 'drawer') c.front = 'open';
  } else {
    const list = sizes.map((h, i) => (i ? bare(h, c.front === 'drawer' ? 'open' : c.front) : Object.assign(c, { h, fixed: false })));
    spliceComps(m, q[1], +q[2], 1, ...list);
  }
  solve(m);
  return { sizes, n: cnt };
}
// Убрать деление отсека: остаётся наполнение первой части
export function joinOpening(m, node) {
  const c = compAt(m, node); if (!c?.sub?.length) return false;
  const first = c.sub[0].comps[0], front = c.front;
  renameKeys(m, (k) => (k.startsWith(`${node}-s`) ? null : k));
  delete c.sub;
  const { id, h, fixed, sub, ...keep } = first;
  Object.assign(c, keep, { front: front === 'door' ? 'door' : first.front });
  if (sub) c.sub = sub;
  solve(m); return true;
}
