// Деление секций и отсеков: по размеру, по долям, поровну. И перенос покраски, правок и отверстий, когда секции сдвигаются.
import { cabW, solve, MIN_SIZE } from './layout.js';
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
  for (const f of ['paint', 'edit', 'ops', 'shape', 'doorCfg', 'names']) if (m[f]) m[f] = map(m[f]);
  if (m.mk) m.mk = map(m.mk, (k) => (k[0] === '@' ? k : fn(k)));
  for (const f of ['joints', 'flip']) if (m[f]) m[f] = map(m[f], two);
  if (m.fit) m.fit = m.fit.map((q) => ({ ...q, key: fn(q.key) })).filter((q) => q.key);
  if (m.groups) m.groups = m.groups.map((g) => ({ ...g, keys: g.keys.map(fn).filter(Boolean) })).filter((g) => g.keys.length > 1);
  if (m.dims) m.dims = m.dims.map((d) => ({ ...d, a: [fn(d.a[0]), ...d.a.slice(1)], b: [fn(d.b[0]), ...d.b.slice(1)] })).filter((d) => d.a[0] && d.b[0]);
  for (const fp of m.free || []) if (fp.rel?.f) fp.rel.f = fp.rel.f.map((q) => (!q || q[0] === '*' ? q : fn(q[0]) ? [fn(q[0]), q[1], q[2]] : null));
}
// Заменить n секций начиная с at на новые, не теряя настроек остальных
export function spliceSections(m, at, n, ...ins) {
  const d = ins.length - n;
  if (d || n) renameKeys(m, (k) => {
    const q = /^s(\d+)(-.*)$/.exec(k); if (!q) return k;
    const i = +q[1];
    return i < at ? k : i >= at + n ? `s${i + d}${q[2]}` : i - at < ins.length ? k : null;
  });
  m.sections.splice(at, n, ...ins);
}
// То же для отсеков секции (полка sN-shelfC стоит над отсеком C)
export function spliceComps(m, si, at, n, ...ins) {
  const d = ins.length - n;
  renameKeys(m, (k) => {
    const q = new RegExp(`^s${si}-(c|shelf)(\\d+)(.*)$`).exec(k); if (!q) return k;
    const i = +q[2];
    return i < at ? k : i >= at + n ? `s${si}-${q[1]}${i + d}${q[3]}` : i - at < ins.length ? k : null;
  });
  m.sections[si].comps.splice(at, n, ...ins);
}

const clone = (s) => { const c = JSON.parse(JSON.stringify(s)); c.id = newId(); c.fixed = false; c.joinNext = false; c.comps.forEach((x) => { x.id = newId(); }); return c; };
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
      if (i) { q.id = newId(); q.fill = 'none'; q.split = false; delete q.dh; delete q.acc; delete q.inner; delete q.adj; delete q.adjY; delete q.railY; }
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
  const n = m.sections.length, room = cabW(m) - (n + 1) * m.rules.t, sizes = parseSplit(/^\s*(=|поровну|equal)?\s*$/i.test(text) ? String(n) : text, room);
  if (n < 2) return { err: 'В изделии одна секция.' };
  if (!sizes || sizes.length !== n) return { err: `Секций ${n}, на них ${R1(room)} мм. Напишите ${n} долей (например ${Array(n).fill(1).join(':')}) или размеров.` };
  if (Math.min(...sizes) < MIN_SIZE) return { err: `Самая узкая часть — ${R1(Math.min(...sizes))} мм, нужно не меньше ${MIN_SIZE}.` };
  m.sections.forEach((s, i) => { s.w = Math.round(sizes[i] * 100) / 100; s.fixed = false; });
  solve(m);
  return { sizes };
}
