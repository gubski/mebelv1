// Подбор шкафа по нескольким вопросам: где стоит, что хранить, какие двери, как выглядит. Чистая логика.
import { newProduct, section, compartment, INNER_SLOT } from './model.js';
import { innerHeight, innerWidth, solve } from './layout.js';
import { build } from './rules.js';
import { check, NICHE_GAP } from './checks.js';

// Сколько места по высоте занимает каждая вещь, мм (обычные размеры шкафов)
export const NEEDS = {
  long: { name: 'Длинная одежда', hint: 'пальто, платья', h: 1500, max: 6 },
  short: { name: 'Рубашки и брюки', hint: 'штанга в пол-высоты', h: 1000, max: 10 },
  shelf: { name: 'Полки для сложенных вещей', hint: 'через 300 мм', h: 300, max: 30 },
  drawer: { name: 'Ящики', hint: 'бельё, мелочи', h: 200, max: 16 },
  shoes: { name: 'Полки для обуви', hint: 'через 200 мм', h: 200, max: 12 },
};
export const WIZ0 = { place: 'wall', W: 1800, H: 2400, D: 600, niche: { w: [0, 0, 0], h: [0, 0, 0] }, need: { long: 1, short: 2, shelf: 3, drawer: 3, shoes: 0 }, top: true, doors: 'hinged', drawersIn: false, mirror: false, body: 'white', front: 'white', style: null, handle: null };
const BARE = section(1000, [compartment(1000)]), TOP_H = 350, MIN_COL = 450;

// Разложить вещи по колонкам высотой Hc: сначала высокие. → { cols: [[{k, n, h}]], left: {k: сколько не влезло} }
export function pack(n, Hc, t, need, inner) {
  const cols = Array.from({ length: n }, () => []), left = {}, unit = (k) => (k === 'drawer' && inner ? INNER_SLOT : NEEDS[k].h);
  const used = (c) => c.reduce((a, x) => a + x.h, 0) + Math.max(0, c.length - 1) * t;
  const fits = (c, h) => used(c) + (c.length ? t : 0) + h <= Hc + 0.5;
  const place = (k, cnt, group) => {
    let rest = cnt;
    while (rest > 0) {
      let g = Math.min(rest, group), at = null;
      for (; g > 0 && !at; g--) { const h = g * unit(k) + (k === 'drawer' && inner ? 40 : 0) + (k === 'shoes' ? (g - 1) * t : 0); at = cols.filter((c) => !c.some((x) => x.k === k && 'drawer shoes long'.includes(k)) && fits(c, h)).sort((a, b) => used(a) - used(b))[0]; if (at) { at.push({ k, n: g, h }); rest -= g; } }
      if (!at) { left[k] = rest; break; }
    }
  };
  place('long', need.long || 0, 1); place('drawer', need.drawer || 0, 4); place('shoes', need.shoes || 0, 3); place('short', need.short || 0, 1); place('shelf', need.shelf || 0, 1);
  return { cols, left };
}
const ORDER = ['shoes', 'drawer', 'long', 'shelf', 'short'];
function toSection(col, a, f, t, Hc) {
  const comps = [], C = (h, fill, fixed, o) => comps.push(compartment(h, fill, fixed, o));
  for (const x of [...col].sort((p, q) => ORDER.indexOf(p.k) - ORDER.indexOf(q.k))) {
    if (x.k === 'long' || x.k === 'short') C(x.h, 'rail', false, { front: f });
    else if (x.k === 'drawer') { if (a.drawersIn && f === 'door') C(x.h, 'none', true, { front: f, inner: x.n }); else C(x.h, 'drawers', true, { front: 'drawer', drawers: x.n }); }
    else for (let i = 0; i < x.n; i++) C(NEEDS[x.k].h, 'none', x.k === 'shoes', { front: f });
  }
  // свободное место: ещё полки (через 350 мм), чтобы колонка не осталась пустой
  const rest = Hc - comps.reduce((s, c) => s + c.h, 0) - Math.max(0, comps.length - 1) * t;
  if (!comps.length || rest > 450 || comps.every((c) => c.fixed)) { const n = Math.max(1, Math.round(rest / 370)); for (let i = 0; i < n; i++) C(Math.max(150, rest / n - t), 'none', false, { front: f }); }
  if (a.top) C(TOP_H, 'none', true, { front: f, ...(f === 'door' && a.doors === 'hinged' && Hc > 2100 ? { split: true } : {}) });
  return comps;
}
// Ответы → { m, left: что не поместилось, issues, needW: ширина, при которой войдёт всё (или null) }
export function wizardCabinet(ans, { free = false } = {}) {
  const a = { ...WIZ0, ...ans, need: { ...WIZ0.need, ...ans.need } };

  if (a.doors === 'none') a.drawersIn = false;
  const nw = a.place === 'niche' && !free ? (a.niche?.w || []).filter((v) => v > 0) : [], nh = a.place === 'niche' ? (a.niche?.h || []).filter((v) => v > 0) : [];
  if (nw.length) a.W = Math.min(...nw) - NICHE_GAP;
  if (nh.length) { const h = Math.min(...nh); a.H = Math.floor(Math.min(h - NICHE_GAP, Math.sqrt(Math.max(1, h * h - a.D * a.D)) - 2)); }
  // двум раздвижным дверям нужно от 1000 мм: иначе проход уже 45 см
  const slim = a.doors === 'slide' && a.W < 1000; if (slim) a.doors = 'hinged';
  if (a.doors === 'slide') a.drawersIn = true;
  const f = a.doors === 'none' ? 'open' : 'door';
  const make = (order = null) => {
    const m = newProduct('wardrobe', { W: a.W, H: a.H, D: a.D, body: a.body, front: a.front });
    m.rules.doors = a.doors === 'slide' ? 'slide' : 'hinged';
    if (a.style) m.style = { ...m.style, front: a.style }; if (a.handle) m.style = { ...m.style, handle: a.handle };
    if (nw.length || nh.length) m.niche = { w: [...(a.niche.w || [0, 0, 0])], h: [...(a.niche.h || [0, 0, 0])] };
    const t = m.rules.t, one = innerWidth({ ...m, sections: [BARE] }), Hc = innerHeight({ ...m, sections: [BARE] }, BARE) - (a.top ? TOP_H + t : 0);
    const most = Math.max(1, Math.floor((one + t) / (MIN_COL + t)));
    let n = Math.min(most, Math.max(1, Math.round((one + t) / (850 + t)))), r = pack(n, Hc, t, a.need, a.drawersIn);
    while (Object.keys(r.left).length && n < most) { n++; r = pack(n, Hc, t, a.need, a.drawersIn); }
    const w = (one - (n - 1) * t) / n, cols = order ? order.map((i) => r.cols[i]) : r.cols;
    m.sections = cols.map((c) => section(w, toSection(c, a, f, t, Hc), w > 600 ? 2 : 1, false, 'custom'));
    if (a.mirror && a.doors === 'hinged') { const s = m.sections[0], c = s.comps.find((q) => q.front === 'door' && !q.split); if (c) c.acc = [...(c.acc || []), 'mirror']; }
    const warn = solve(m), b = build(m);
    return { m, left: r.left, issues: check(m, b, warn), built: b, n };
  };
  let best = make();
  // раздвижные двери: ящики не должны попасть на стык — пробуем другой порядок колонок и число дверей
  if (best.issues.length && best.n > 1 && best.n < 7) for (let s = 1; s < best.n && best.issues.length; s++) { const q = make(Array.from({ length: best.n }, (_, i) => (i + s) % best.n)); if (q.issues.length < best.issues.length) best = q; }
  for (let i = 0; i < 6; i++) { const x = best.issues.find((q) => q.fixes[0] && !q.id.startsWith('niche')); if (!x) break; const c = JSON.parse(JSON.stringify(best.m)); x.fixes[0].apply(c); const warn = solve(c), b = build(c), is = check(c, b, warn); if (is.length >= best.issues.length) break; best = { ...best, m: c, issues: is, built: b }; }
  let needW = null;
  if (!free && Object.keys(best.left).length) for (let W = Math.ceil(a.W / 100) * 100 + 100; W <= 6000 && !needW; W += 100) { const m = newProduct('wardrobe', { W, H: a.H, D: a.D }), t = m.rules.t, one = innerWidth({ ...m, sections: [BARE] }), Hc = innerHeight({ ...m, sections: [BARE] }, BARE) - (a.top ? TOP_H + t : 0); if (!Object.keys(pack(Math.floor((one + t) / (MIN_COL + t)), Hc, t, a.need, a.drawersIn).left).length) needW = W; }
  return { ...best, needW, slim };
}
