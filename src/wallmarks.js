// Что есть в комнате кроме мебели: колонны, короба, стояки и балки (R.cols), ниши в стенах (проём kind 'niche'),
// отметки на стенах — розетки, вода, канализация, газ, вентиляция (R.marks). Чистая логика, мм.
import { dimsOf, itemName, spanOf, wallLen, wallName } from './room.js';
import { newId } from './model.js';
import { toWall, wallAt, wallOf } from './walls.js';

const R = Math.round;
// ---------- колонны, короба, балки ----------
// { id, kind, x, z — центр на плане, w, d, h (0 — до потолка), y — от пола, rot }
export const COLS = {
  col: { name: 'Колонна', w: 400, d: 400 },
  duct: { name: 'Короб', w: 500, d: 300 },
  round: { name: 'Круглая колонна', w: 350, d: 350, round: true },
  pipe: { name: 'Стояк', w: 110, d: 110, round: true },
  beam: { name: 'Балка под потолком', w: 2000, d: 250, h: 250, top: true },
};
export const colName = (c) => COLS[c.kind]?.name || 'Колонна';
export const isRound = (c) => !!COLS[c.kind]?.round;
export function colQuad(c) {
  const a = ((c.rot || 0) * Math.PI) / 180, C = Math.cos(a), S = Math.sin(a), d = isRound(c) ? c.w : c.d;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = (i * c.w) / 2, z = (j * d) / 2; return [Math.round((c.x + C * x + S * z) * 1e4) / 1e4, Math.round((c.z - S * x + C * z) * 1e4) / 1e4]; });
}
// Новая: у стены, вплотную (короб и стояк — в левом углу стены, колонна — посередине)
export function newCol(R0, kind, wall) {
  const K = COLS[kind], w = wallOf(R0, wall), W = Math.min(K.w, w.len), u = kind === 'duct' || kind === 'pipe' ? W / 2 : w.len / 2, [x, z] = wallAt(R0, w.id, u, K.d / 2);
  return { id: newId('k'), kind, x: R(x), z: R(z), w: R(W), d: K.d, h: K.h || 0, y: K.top ? R0.room.H - K.h : 0, rot: w.r % 180 };
}
// Прижать к стене, если близко (край ближе 60 мм)
export function snapCol(R0, c, x, z, walls, free = false) {
  const n = { ...c, x: R(x), z: R(z) }; if (free) return n;
  n.x = R(x / 10) * 10; n.z = R(z / 10) * 10;
  for (const k of walls) {
    const w = wallOf(R0, k), P = colQuad(n).map((p) => toWall(w, ...p)), v = Math.min(...P.map((p) => p[1])), u = toWall(w, n.x, n.z)[0];
    if (u > -100 && u < w.len + 100 && Math.abs(v) < 60) { n.x = R((n.x - w.n[0] * v) * 10) / 10; n.z = R((n.z - w.n[1] * v) * 10) / 10; }
  }
  return n;
}

// ---------- ниши ----------
export const nicheOf = (R0, it) => (it?.niche && it.wall !== 'free' ? R0.openings.find((o) => o.id === it.niche && o.kind === 'niche' && o.wall === it.wall) || null : null);

// Проём правят: вещи, стоящие в нише, едут вместе с ней
export function setOpening(R0, id, patch) {
  const o = R0.openings.find((x) => x.id === id); if (!o) return;
  const was = { u: o.u, y: o.y || 0, wall: o.wall }, inside = R0.items.filter((it) => it.niche === id && it.wall === o.wall);
  Object.assign(o, patch); if (o.kind === 'niche') { o.d ||= 600; if (patch.kind) o.y = 0; }
  for (const it of inside) { if (o.kind !== 'niche') { delete it.niche; continue; } it.wall = o.wall; it.u = (it.u || 0) + o.u - was.u; it.y = Math.max(0, (it.y || 0) + (o.y || 0) - was.y); }
}

// ---------- отметки на стенах ----------
// { id, kind, wall, u — центр от левого края стены, y — центр от пола, w, h }
export const MARKS = {
  socket: { name: 'Розетка', w: 80, h: 80, y: 300, c: '#c08a2d' },
  switch: { name: 'Выключатель', w: 80, h: 80, y: 900, c: '#c08a2d' },
  cable: { name: 'Вывод кабеля', w: 50, h: 50, y: 1900, c: '#c08a2d', round: true },
  water: { name: 'Вода', w: 60, h: 60, y: 550, c: '#3f7fb0', round: true },
  drain: { name: 'Канализация', w: 60, h: 60, y: 350, c: '#7a6a58', round: true },
  gas: { name: 'Газ', w: 50, h: 50, y: 900, c: '#c9a800', round: true },
  vent: { name: 'Вентиляция', w: 200, h: 200, y: 2350, c: '#7d8a92' },
};
export const markName = (k) => MARKS[k.kind]?.name || 'Отметка';
export const newMark = (R0, kind, wall) => { const K = MARKS[kind], L = wallLen(R0, wall); return { id: newId('t'), kind, wall, u: R(Math.min(L / 2, Math.max(K.w / 2, 600))), y: Math.min(K.y, R(R0.room.H - K.h / 2)), w: Math.min(K.w, L), h: K.h }; };
const boxOf = (k) => [k.u - k.w / 2, k.y - k.h / 2, k.u + k.w / 2, k.y + k.h / 2];
const hits = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;

// Отверстие в задней стенке модуля напротив отметки: { key, op } или null (нет стенки, край, ящик в свету)
export function backCut(e, k) {
  if (!e.built || e.it.wall !== k.wall || e.it.niche) return null;
  const w = R(k.w + 60), h = R(k.h + 40), x = k.u - (e.it.u || 0), y = k.y - (e.it.y || 0);
  const p = e.built.parts.find((q) => q.mat === 'back' && !q.tilt && x - w / 2 >= q.box[0] + 15 && x + w / 2 <= q.box[0] + q.box[3] - 15 && y - h / 2 >= q.box[1] + 15 && y + h / 2 <= q.box[1] + q.box[4] - 15);
  return p ? { key: p.key, op: { id: `mk-${k.id}`, t: 'rect', x: R(x - p.box[0]), y: R(y - p.box[1]), w, h, r: 10, note: `вырез под «${markName(k).toLowerCase()}»` } } : null;
}
const hasCut = (m, c) => (m.ops?.[c.key] || []).some((o) => o.id === c.op.id && ['x', 'y', 'w', 'h'].every((f) => Math.abs(o[f] - c.op[f]) < 6));
const POWER = /^(fridge|oven|dishwasher|washer|dryer|hood|microwave|stoveInd)/;
const CORD = 1500, PIPE = 1000, GAS = 500;

export function checkMarks(R0, b, add) {
  const M = R0.marks || [], es = b.items.filter((e) => e.it.wall !== 'free');
  if (!M.length) return;
  const at = (k) => `${wallName(R0, k.wall).toLowerCase()}, ${R(k.u)} мм от угла`, item = (R1, id) => R1.items.find((x) => x.id === id);
  const rect = (e) => { const [a, c] = spanOf(e.it), y = e.it.y || 0; return [a, y, c, y + dimsOf(e.it).H]; };
  for (const k of M) {
    const B = boxOf(k), L = wallLen(R0, k.wall), nm = markName(k);
    if (B[0] < -1 || B[2] > L + 1 || B[1] < -1 || B[3] > R0.room.H + 1) { add({ id: `mk-out-${k.id}`, level: 'error', text: `${nm} за краем стены: ${at(k)}.`, fixes: [{ label: 'Вернуть на стену', apply: (R1) => { const q = R1.marks.find((x) => x.id === k.id); q.u = R(Math.max(q.w / 2, Math.min(L - q.w / 2, q.u))); q.y = R(Math.max(q.h / 2, Math.min(R1.room.H - q.h / 2, q.y))); } }] }); continue; }
    if (!['socket', 'switch', 'vent'].includes(k.kind)) continue;
    for (const e of es) {
      if (e.it.wall !== k.wall || !e.m || !hits(rect(e), B)) continue;
      const c = backCut(e, k); if (c && hasCut(e.m, c)) continue;
      const why = { socket: 'Вилку не вставить. Сделайте вырез в задней стенке или перенесите розетку.', switch: 'До выключателя не дотянуться.', vent: 'Вытяжная решётка должна дышать: закрывать её нельзя.' }[k.kind];
      add({ id: `mk-${k.id}-${e.it.id}`, text: `${nm} за модулем «${itemName(e.it)}»: ${at(k)}.`, why, items: [e.it.id], fixes: c ? [{ label: 'Вырез в задней стенке', apply: (R1) => { const m = item(R1, e.it.id).m; (m.ops ||= {})[c.key] = [...(m.ops[c.key] || []).filter((o) => o.id !== c.op.id), c.op]; } }] : [] });
    }
  }
  const near = (k, e) => { if (k.wall !== e.it.wall) return Infinity; const [a, c] = spanOf(e.it); return Math.max(0, a - k.u, k.u - c); };
  // мойка — у воды и канализации
  for (const kind of ['water', 'drain']) {
    const list = M.filter((k) => k.kind === kind); if (!list.length) continue;
    for (const e of es.filter((q) => q.it.sink)) {
      const d = Math.min(...list.map((k) => near(k, e))); if (d <= PIPE) continue;
      add({ id: `mk-${kind}-${e.it.id}`, text: `«${itemName(e.it)}»: ${Number.isFinite(d) ? `${kind === 'water' ? 'до воды' : 'до канализации'} ${R(d)} мм` : kind === 'water' ? 'вода на другой стене' : 'канализация на другой стене'}.`, why: kind === 'water' ? 'Обычная гибкая подводка — до 1 м; дальше нужна труба за модулями.' : 'Слив с уклоном 3 см на метр: чем дальше, тем выше поднимется труба. Обычно до 1 м.', items: [e.it.id] });
    }
  }
  // розетка рядом с техникой
  const pw = M.filter((k) => k.kind === 'socket' || k.kind === 'cable');
  if (pw.length) for (const e of es) {
    if (!(POWER.test(e.it.a || '') || POWER.test(e.it.thing || '') || e.it.oven)) continue;
    const d = Math.min(...pw.map((k) => near(k, e))); if (d <= CORD) continue;
    add({ id: `mk-pw-${e.it.id}`, text: `Для «${itemName(e.it)}» нет розетки рядом${Number.isFinite(d) ? `, до ближайшей ${R(d)} мм` : ''}.`, why: 'Шнур техники обычно около 1,5 м, удлинители за мебелью не прячут.', items: [e.it.id] });
  }
  for (const k of M.filter((q) => q.kind === 'socket')) {
    for (const g of M.filter((q) => q.kind === 'gas' && q.wall === k.wall)) { const d = Math.hypot(k.u - g.u, k.y - g.y); if (d < GAS) add({ id: `mk-gas-${k.id}-${g.id}`, text: `От розетки до газовой трубы ${R(d)} мм.`, why: 'По правилам устройства электроустановок — не ближе 500 мм.' }); }
    for (const e of es.filter((q) => (q.it.hob || q.it.sink) && q.it.wall === k.wall)) { const [a, c] = spanOf(e.it), top = (e.it.y || 0) + dimsOf(e.it).H; if (k.u > a && k.u < c && k.y > top && k.y < top + 700) add({ id: `mk-wet-${k.id}`, text: `Розетка прямо над «${itemName(e.it)}».`, why: e.it.hob ? 'Жар и жир портят розетку: сдвиньте её в сторону от варочной.' : 'Брызги попадают в розетку: сдвиньте её в сторону от мойки.', items: [e.it.id] }); }
  }
}
