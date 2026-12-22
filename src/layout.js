// Раскладка размеров секций и отсеков. Как задаётся размер (it.fixed и it.sz):
//   fixed: true                 — фиксированный, стоит как вписали
//   sz { m: 'share', v }        — доля (1, 2, 3 части);  { m: 'pct', v } — процент от всего места
//   sz { m: 'fill' }            — забирает всё, что осталось
//   sz { m: 'link', to: id }    — равен другой секции (отсеку);  { m: 'f', f: 'H - plinth - 2*t' } — формула
//   sz.min, sz.max, sz.ser      — границы и ряд размеров [300, 400, 450, 600] (вместе с любым видом)
//   ничего                      — тянется вместе с изделием, сохраняя пропорции
import { calc } from './formula.js';
import { compAt, partT, sectionAt, shelfT } from './cfg.js';

export const MIN_SIZE = 50;
export const SIZE_MODES = { auto: 'Тянется', fix: 'Фиксированный', share: 'Доля', pct: 'Процент', fill: 'Остаток', link: 'Как у другой', f: 'Формула' };
export const modeOf = (it) => (it.fixed ? 'fix' : SIZE_MODES[it.sz?.m] ? it.sz.m : 'auto');
export function setMode(it, mode, extra = {}) {
  const { min, max, ser } = it.sz || {}, keep = Object.fromEntries(Object.entries({ min, max, ser, ...extra }).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  it.fixed = mode === 'fix';
  if (mode === 'share' && !(keep.v > 0)) keep.v = 1;
  if (mode === 'auto' || mode === 'fix') { delete keep.v; delete keep.to; delete keep.f; }
  it.sz = { ...(mode === 'auto' || mode === 'fix' ? {} : { m: mode }), ...keep };
  if (!Object.keys(it.sz).length) delete it.sz;
}
const r2 = (v) => Math.round(v * 100) / 100;

// Делит total между элементами. Возвращает строки-предупреждения; у массива есть поле bad — чем именно не сходится.
export function distribute(total, items, key, pinnedId = null, vars = {}) {
  const warnings = [];
  const val = new Map(), pin = (it) => it.fixed || it.id === pinnedId;
  const root = (it, seen = new Set()) => { if (pin(it) || it.sz?.m !== 'link' || seen.has(it)) return it; seen.add(it); const to = items.find((x) => x.id === it.sz.to); return to ? root(to, seen) : it; };
  const flex = [];
  for (const it of items) {
    if (root(it) !== it) continue;
    const z = it.sz || {};
    if (pin(it)) val.set(it, it[key]);
    else if (z.m === 'pct') val.set(it, r2((total * (+z.v || 0)) / 100));
    else if (z.m === 'f') { const q = calc(z.f, { ...vars, inner: total }); if (q.err || !(q.v > 0)) { warnings.push(`Формула «${z.f}»: ${q.err || 'размер меньше нуля'}.`); flex.push(it); } else val.set(it, q.v); } else flex.push(it);
  }
  const twins = (it) => items.filter((x) => root(x) === it).length; // сам элемент и все «как у него»
  const sumSet = () => [...val].reduce((s, [it, v]) => s + v * twins(it), 0);
  let bad = null;
  if (!flex.length && items.length) {
    const diff = r2(total - sumSet());
    if (Math.abs(diff) > 0.6) { bad = { diff }; warnings.push('Все размеры зафиксированы: разница отдана последнему элементу.'); }
    const last = [...val.keys()].filter((it) => it.id !== pinnedId).pop() || items[items.length - 1];
    if (Math.abs(diff) > 0.001) { val.delete(last); flex.push(last); }
  }
  const plain = flex.length === items.length || flex.every((it) => !it.sz) ? flex.every((it) => !it.sz) : false;
  const left0 = total - sumSet();
  const fits = Math.abs(left0 - flex.reduce((s, it) => s + it[key] * twins(it), 0)) < 0.06 && flex.every((it) => it[key] >= MIN_SIZE);
  if (plain && fits) { for (const it of items) { const q = root(it); it[key] = val.has(q) ? val.get(q) : q[key]; } return done(); } // уже сходится — ничего не округляем
  if (left0 < MIN_SIZE * flex.reduce((s, it) => s + twins(it), 0)) { warnings.push(`Не хватает места: ${Math.round(left0)} мм на ${flex.length} тянущихся элемент(а).`); bad ||= { diff: r2(left0) }; }
  const byShare = flex.some((it) => ['share', 'fill'].includes(it.sz?.m));
  const wt = (it) => (byShare ? (it.sz?.m === 'share' ? +it.sz.v || 1 : 1) : Math.max(it[key], 1)) * twins(it);
  const lo = (it) => Math.max(MIN_SIZE, +it.sz?.min || 0), hi = (it) => (+it.sz?.max > 0 ? Math.max(+it.sz.max, lo(it)) : Infinity);
  // делим по весам; кто вышел за границы — встаёт на границу, остальным делим заново
  let rest = flex.slice(), left = left0;
  for (let guard = 0; guard < 60 && rest.length; guard++) {
    const wSum = rest.reduce((s, it) => s + wt(it), 0), share = (it) => (left * wt(it)) / wSum / twins(it);
    const low = rest.filter((it) => share(it) < lo(it) - 1e-6), high = rest.filter((it) => share(it) > hi(it) + 1e-6);
    const cut = low.length ? low : high;
    if (cut.length && !(cut.length === rest.length && low.length && !rest.some((it) => it.sz))) {
      cut.forEach((it) => { const v = low.length ? lo(it) : hi(it); val.set(it, v); left -= v * twins(it); });
      rest = rest.filter((it) => !cut.includes(it));
      continue;
    }
    // ряд размеров: ближайший меньший из ряда, остаток — остальным
    const ser = rest.find((it) => it.sz?.ser?.length);
    if (ser) {
      const list = [...ser.sz.ser].map(Number).filter((v) => v > 0).sort((a, b) => a - b), v = [...list].reverse().find((x) => x <= share(ser) + 0.01) || list[0];
      if (v) { val.set(ser, v); left -= v * twins(ser); rest = rest.filter((it) => it !== ser); continue; }
    }
    let acc = left;
    rest.forEach((it, i) => { const v = i === rest.length - 1 ? r2(acc / twins(it)) : byShare || twins(it) > 1 ? r2(share(it)) : Math.round(share(it)); val.set(it, Math.max(MIN_SIZE, v)); acc -= v * twins(it); });
    rest = []; left = 0;
  }
  // границы и ряд не дали занять всё место
  const gap = r2(total - sumSet());
  if (Math.abs(gap) > 0.6 && !bad && flex.some((it) => it.sz)) {
    bad = { diff: gap };
    warnings.push(gap > 0 ? `Остаётся ${gap} мм: границы и ряд размеров не дают занять всё место — разница отдана последнему элементу.` : `Не хватает ${-gap} мм: границы размеров больше, чем есть места.`);
    const last = [...val.keys()].filter((it) => !it.fixed && it.id !== pinnedId).pop() || [...val.keys()].pop();
    val.set(last, Math.max(MIN_SIZE, val.get(last) + gap / twins(last)));
  }
  for (const it of items) it[key] = val.get(root(it)) ?? it[key];
  return done();
  function done() { if (bad) Object.defineProperty(warnings, 'bad', { value: bad }); return warnings; }
}

// ширина корпуса: у острова круглые торцы (радиус D/2) стоят по бокам корпуса
export const cabW = (m) => m.W - (m.island ? ({ r: 1, l: 1, both: 2, none: 0 }[m.island.ends] ?? 1) * (m.D / 2) : 0);
const partsT = (m, list, pre) => list.reduce((a, s, i) => a + (i ? partT(m, `${pre}s${i}-partition`) : 0), 0);
export const innerWidth = (m) => cabW(m) - partT(m, 'side-l') - partT(m, 'side-r') - partsT(m, m.sections, '');
// Высота основания (цоколь или опоры) и столешницы над корпусом.
export const baseH = (m) => (m.rules.base === 'plinth' ? m.rules.plinth : ['legs', 'clip', 'wheels'].includes(m.rules.base) ? m.rules.legH : 0);
export const topH = (m) => { const r = m.rules, plain = m.type === 'corner' || m.island; return r.top === 'countertop' ? r.topT : plain ? 0 : r.top === 'cornice' ? r.t : r.top === 'fascia' ? Math.max(20, +r.fasciaH || 80) : 0; };
const shelvesT = (m, sec, pre) => sec.comps.reduce((a, c, i) => a + (i < sec.comps.length - 1 ? shelfT(m, pre, i) : 0), 0);
export const innerHeight = (m, sec) => m.H - baseH(m) - topH(m) - partT(m, 'top') - partT(m, 'bottom') - shelvesT(m, sec, `s${m.sections.indexOf(sec)}`);
export const sizeVars = (m) => ({ W: m.W, H: m.H, D: m.D, t: m.rules.t, thickness: m.rules.t, tFront: m.rules.tFront, plinth: baseH(m), gap: m.rules.gap, sideHeight: m.H - topH(m) });

// Подгоняет ширины секций и высоты отсеков под габариты. Меняет модель на месте. bad — список несходящихся мест.
export function solve(m, pin = {}) {
  const warnings = [], bad = [];
  if (m.type !== 'cabinet' || !m.sections.length) return warnings;
  const vars = sizeVars(m);
  const put = (w, x) => { warnings.push(...w); if (w.bad) bad.push({ ...x, ...w.bad }); };
  const bay = (list, room, height, pre) => {
    put(distribute(room - partsT(m, list, pre), list, 'w', pin.section, vars), { axis: 'w', node: pre.replace(/-$/, ''), n: list.length });
    list.forEach((s, si) => {
      const k = `${pre}s${si}`;
      put(distribute(height - shelvesT(m, s, k), s.comps, 'h', pin.comp, vars), { axis: 'h', node: k, n: s.comps.length });
      s.comps.forEach((c, ci) => { if (c.sub?.length) bay(c.sub, s.w, c.h, `${k}-c${ci}-`); });
    });
  };
  bay(m.sections, cabW(m) - partT(m, 'side-l') - partT(m, 'side-r'), m.H - baseH(m) - topH(m) - partT(m, 'top') - partT(m, 'bottom'), '');
  const out = [...new Set(warnings)];
  if (bad.length) Object.defineProperty(out, 'bad', { value: bad });
  return out;
}
// Где стоят секции и отсеки (мм изделия): [{ node, x0, x1, y0, y1, s, c, si, ci, top — верхний уровень }]
export function openings(m) {
  const out = [];
  const bay = (list, x, y0, pre, depth) => list.forEach((s, si) => {
    const k = `${pre}s${si}`;
    if (si) x += partT(m, `${k}-partition`);
    let y = y0;
    s.comps.forEach((c, ci) => {
      out.push({ node: `${k}-c${ci}`, sec: k, s, c, si, ci, x0: x, x1: x + s.w, y0: y, y1: y + c.h, depth });
      if (c.sub?.length) bay(c.sub, x, y, `${k}-c${ci}-`, depth + 1);
      y += c.h + (ci < s.comps.length - 1 ? shelfT(m, k, ci) : 0);
    });
    x += s.w;
  });
  bay(m.sections, partT(m, 'side-l'), baseH(m) + partT(m, 'bottom'), '', 0);
  return out;
}

// Правки с учётом режима «связанные изменения».
// Если введённый размер не поместился, возвращается запись { asked } — проверка расскажет об этом и предложит увеличить габарит.
export function setSectionWidth(m, idx, w) {
  const s = m.sections[idx];
  if (m.linked) s.w = w; else { m.W += w - s.w; s.w = w; }
  solve(m, { section: s.id });
  const res = solve(m);
  if (Math.abs(s.w - w) > 1) res.push({ asked: 'sec', si: idx, want: w, got: s.w });
  return res;
}

export function setCompHeight(m, si, ci, h) {
  const c = m.sections[si].comps[ci];
  if (m.linked) c.h = h; else { m.H += h - c.h; c.h = h; }
  solve(m, { comp: c.id });
  const res = solve(m);
  if (Math.abs(c.h - h) > 1) res.push({ asked: 'comp', si, ci, want: h, got: c.h });
  return res;
}

// Размер секции или отсека по ключу уровня. Верхний уровень — с учётом «связанных изменений», вложенный — за счёт соседей.
export function setNodeSize(m, k, v, fix = true) {
  const w = /s\d+$/.test(k), it = w ? sectionAt(m, k) : compAt(m, k); if (!it) return null;
  if (fix) { if (it.sz?.m) setMode(it, 'auto'); it.fixed = true; }
  const q = /^s(\d+)(?:-c(\d+))?$/.exec(k);
  if (q) return w ? setSectionWidth(m, +q[1], v) : setCompHeight(m, +q[1], +q[2], v);
  it[w ? 'w' : 'h'] = v; return solve(m, w ? { section: it.id } : { comp: it.id });
}
// Где столешница есть под вырезом q {x, w}: [от стены, до переда] с учётом ступеней секций (step — сзади, stepF — спереди)
export function topDepth(m, q, D = m.D + (+m.rules.topOverFront || 0)) {
  const S = openings(m).filter((o) => !o.depth && o.ci === 0 && o.x0 - 20 < q.x + q.w / 2 && o.x1 + 20 > q.x - q.w / 2).map((o) => m.sections[+/^s(\d+)/.exec(o.node)[1]] || {}), slide = m.rules.doors === 'slide';
  return [Math.max(0, ...S.map((s) => +s.step || 0)), D - Math.max(0, ...S.map((s) => (slide ? 0 : +s.stepF || 0)))];
}
