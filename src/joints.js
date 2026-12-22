// Стыки деталей — единственный источник крепежа корпуса: из них берутся список фурнитуры, присадка (drill.js),
// крепёж в 3D (hardware.js) и проверки (checks.js).
// Стык: торец одной детали (end) упирается в пласть другой (face). Сами стыки не хранятся — считаются по деталям,
// поэтому при любом изменении размеров крепёж и отверстия пересчитываются. В проекте лежат только настройки:
//   m.rules.joint — крепёж по умолчанию, jointEdge — отступ от края, jointPitch — наибольший шаг;
//   m.joints['end|face'] = { k: вид, n: сколько, pts: [мм; ≥ 0 от начала стыка, < 0 от конца], one: { номер: вид },
//                            edge — отступ от края, pitch — наибольший шаг (свои у этого стыка), side: 1 — корпус стяжки или уголок с другой стороны }.
// Размеры отверстий под карман, стяжку-полкодержатель, болт, ламель и скрытую стяжку — типовые: перед сверлением сверить с паспортом фурнитуры.
import { faceAxes } from './shape.js';
import { inside } from './machine.js';

export const JOINTS = {
  confirmat: { name: 'Конфирмат', note: 'сквозной винт-стяжка 7×50', hw: [['Конфирмат', 1]] },
  cam: { name: 'Эксцентрик + шкант', note: 'разборная, без видимых шляпок', hw: [['Эксцентриковая стяжка (минификс)', 1], ['Шкант 8×30', 1]] },
  dowel: { name: 'Шкант', note: 'на клею, неразборная', hw: [['Шкант 8×30', 1]] },
  mix: { name: 'Конфирмат + шкант', note: 'шкант не даёт детали провернуться', hw: [['Конфирмат', 1], ['Шкант 8×30', 1]] },
  corner: { name: 'Уголок мебельный', note: 'стальной 30×30, виден изнутри', hw: [['Уголок мебельный 30×30', 1], ['Саморез 3,5×16', 4]] },
  screw: { name: 'Саморез', note: '4×50 сквозь пласть', hw: [['Саморез 4×50', 1]] },
  pocket: { name: 'Саморез в карман', note: 'косое отверстие, снаружи не видно', hw: [['Саморез 4×30 для косых отверстий', 1]] },
  rafix: { name: 'Стяжка-полкодержатель', note: 'полка ложится сверху на шток и стягивается', hw: [['Стяжка-полкодержатель Ø20', 1]] },
  bolt: { name: 'Болт с бочонком', note: 'самая прочная разборная стяжка, М6', hw: [['Болт-стяжка М6×60 с бочонком', 1]] },
  hidden: { name: 'Скрытая стяжка', note: 'целиком в пазах торца и пласти, ключ — через отверстие Ø6', len: 60, hw: [['Стяжка скрытая в паз 60×8', 1]] },
  lamel: { name: 'Ламель', note: 'плоский шкант на клею', len: 58, hw: [['Ламель №20', 1]] },
  tongue: { name: 'Паз и рейка', note: 'вставная рейка 4 мм во всю длину, на клею', line: true, hw: [['Рейка вставная 4×20, мм', 1]] },
  glue: { name: 'Только клей', note: 'без отверстий', free: true, hw: [] },
  none: { name: 'Без крепежа', note: '', hw: [] },
};
export const JOINT_NAMES = Object.fromEntries(Object.entries(JOINTS).map(([k, v]) => [k, v.name]));
export const JOINT_RULE = { edge: 50, pitch: 500 };

export const thickAx = (p) => (p.thAx != null ? p.thAx : [3, 4, 5].reduce((a, i) => (p.box[i] < p.box[a] ? i : a), 5) - 3);
// Касание двух деталей: зазор 0 по одной оси и перекрытие по двум другим. Возвращает длину стыка или 0.
export function contact(a, b, eps = 0.6) {
  let touch = -1; const ov = [];
  for (let i = 0; i < 3; i++) {
    const a0 = a[i], a1 = a[i] + a[i + 3], b0 = b[i], b1 = b[i] + b[i + 3];
    const o = Math.min(a1, b1) - Math.max(a0, b0);
    if (o > eps) ov.push(o);
    else if (Math.abs(o) <= eps && touch < 0) touch = i;
    else return 0;
  }
  return touch >= 0 && ov.length === 2 ? Math.max(...ov) : 0;
}

const isFront = (p) => p.name === 'Дверь' || p.name === 'Фасад ящика' || p.name === 'Дверь-купе' || p.role === 'door';
const joinable = (p) => !p.held && !p.prism && !p.tilt && !p.adjustable && !p.buy && !p.order && p.mat !== 'back' && p.mat !== 'glass' && !isFront(p) && p.box[3 + thickAx(p)] >= 10;
const seen = (p) => p.name === 'Столешница' || p.name === 'Фасад внутр. ящика' || p.mat === 'front' || p.mat === 'top' || p.mat === 'clad';

// Точки крепежа вдоль стыка длиной len: отступ от краёв и число по шагу.
// twin — у каждой точки рядом ещё шкант: на коротком стыке (до 152 мм) двум парам тесно, остаётся одна
export function jointPts(len, { edge = JOINT_RULE.edge, pitch = JOINT_RULE.pitch, n = 0, twin = false, len: L = 0 } = {}) {
  const e = Math.max(Math.min(Math.max(8, edge), len / 4), L ? Math.min(L / 2 + 10, len / 2) : 0);
  if (L && n < 1 && len - 2 * e < L + 20) return [len / 2]; // два паза рядом не встанут
  const k = n > 0 ? n : len < (twin ? 152 : 60) ? 1 : Math.max(2, Math.ceil((len - 2 * e) / Math.max(64, pitch) - 1e-6) + 1);
  return k === 1 ? [len / 2] : Array.from({ length: k }, (_, i) => e + ((len - 2 * e) * i) / (k - 1));
}

// taken — отверстия под петли, направляющие и полкодержатели (drill.js), от них крепёж тоже отодвигается
export function jointsOf(m, parts, taken = []) {
  if (m.basisHw) return []; // у импорта из Базиса крепёж уже посчитан в файле
  const P = parts.filter(joinable), out = [], r = m.rules || {};
  const rule = { edge: +r.jointEdge || JOINT_RULE.edge, pitch: +r.jointPitch || JOINT_RULE.pitch };
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const J = pair(P[i], P[j]);
    if (!J || !trim(J)) continue;
    const own = m.joints?.[J.id] || {}, soft = J.end.key === 'plinth'; // цоколь держится за бока, к дну не крепится
    let k = JOINTS[r.joint] ? r.joint : 'confirmat';
    if ((k === 'confirmat' || k === 'screw' || k === 'mix' || k === 'bolt') && seen(J.face)) k = 'cam'; // в видимую сторону насквозь не сверлят
    if (JOINTS[k].len && J.hi - J.lo < JOINTS[k].len + 20) k = 'dowel'; // паз не помещается в короткий стык
    if (soft && J.ax === 1) k = 'none';
    J.kind = JOINTS[own.k] ? own.k : k;
    J.own = !!own.k;
    if (m.flip) { const [e, f] = J.id.split('|'); if (m.flip[`${f}|${e}`]) J.flip = `${f}|${e}`; }
    J.soft = soft && J.ax === 1;
    const len = J.hi - J.lo, typed = Array.isArray(own.pts) ? own.pts.map((v) => (v < 0 || Object.is(v, -0) ? len + v : v)).filter((v) => v >= 0 && v <= len) : null;
    J.fixed = !!typed?.length;
    J.side = own.side ? -1 : 1; J.free = !!JOINTS[J.kind].free;
    J.rule = { edge: +own.edge || rule.edge, pitch: +own.pitch || rule.pitch };
    const at = J.kind === 'none' || J.free ? [] : JOINTS[J.kind].line ? [len / 2] : typed?.length ? typed.sort((a, b) => a - b) : jointPts(len, { ...J.rule, n: +own.n || 0, twin: J.kind === 'cam' || J.kind === 'mix', len: JOINTS[J.kind].len });
    J.pts = at.map((v, q) => ({ at: J.lo + v, k: JOINTS[own.one?.[q]] ? own.one[q] : J.kind }));
    if (J.solid && !JOINTS[J.kind].line) J.pts = keepSolid(J, J.pts);
    out.push(J);
  }
  spread(out);
  dodge(out, m.H, taken);
  return out;
}

// Вырезы и скругления: стык есть только там, где обе детали на месте. Начало и конец сдвигаются к материалу,
// крепёж, попавший в вырез, — к ближайшему целому месту (заданный вручную остаётся: о нём скажет проверка).
const cutPart = (p) => !!(p.face && (p.outline || p.base));
function trim(J) {
  if (!cutPart(J.end) && !cutPart(J.face)) return true;
  const on = (p, at) => { if (!cutPart(p)) return true; const q = uvOf(p, at); return inside(p.face.pts, q) && !(p.face.holes || []).some((h) => inside(h, q)); };
  J.solid = (t) => on(J.end, W3(J, J.at + J.s * 10, J.mid, t)) && on(J.face, W3(J, J.at, J.mid, t));
  let a = null, b = null;
  for (let t = J.lo + 1; t < J.hi; t += 2) if (J.solid(t)) { a ??= t; b = t; }
  if (a == null || b - a < 20) return false;
  const edge = (bad, good) => { for (let i = 0; i < 12; i++) { const c = (bad + good) / 2; if (J.solid(c)) good = c; else bad = c; } return Math.round(good * 10) / 10; };
  if (a > J.lo + 1.5) J.lo = edge(a - 2, a);
  if (b < J.hi - 2.5) J.hi = edge(b + 2, b);
  return true;
}
function keepSolid(J, pts) {
  const ok = (t) => [-9, 0, 9].every((d) => J.solid(Math.min(J.hi - 0.5, Math.max(J.lo + 0.5, t + d))));
  const out = [];
  for (const q of pts) {
    if (ok(q.at)) { out.push(q); continue; }
    if (J.fixed) { J.lost = (J.lost || 0) + 1; out.push(q); continue; }
    for (let d = 4; d < J.hi - J.lo; d += 4) { const v = [q.at + d, q.at - d].find((t) => t > J.lo + 8 && t < J.hi - 8 && ok(t)); if (v != null) { if (!out.some((z) => Math.abs(z.at - v) < 40)) out.push({ ...q, at: v }); break; } }
  }
  return out.sort((a, b) => a.at - b.at);
}
// Как детали сходятся: угол, Т-образно, со свесом (часть торца висит) — для подписи стыка
export function meeting(j) {
  const F = j.face.box, E = j.end.box, t0 = E[j.te], t1 = t0 + E[j.te + 3], f0 = F[j.te], f1 = f0 + F[j.te + 3];
  if (t0 < f0 - 0.6 || t1 > f1 + 0.6) return 'Со свесом';
  if (Math.min(t0 - f0, f1 - t1) < 0.6) return 'Угловой';
  return 'Т-образный';
}

// Как соединены две детали: { end, face, ax — ось, поперёк которой касаются, s — с какой стороны от face стоит end,
//   te — ось толщины end и mid — её середина, run — ось вдоль стыка, lo..hi — его начало и конец }
export function pair(a, b) {
  if (!contact(a.box, b.box, 1)) return null;
  const A = a.box, B = b.box;
  const ax = [0, 1, 2].find((i) => Math.min(A[i] + A[i + 3], B[i] + B[i + 3]) - Math.max(A[i], B[i]) <= 1);
  const ta = thickAx(a), tb = thickAx(b);
  if ((ta === ax) === (tb === ax)) return null; // пласть к пласти или торец к торцу
  const [end, face, te] = tb === ax ? [a, b, ta] : [b, a, tb];
  const run = 3 - ax - te, E = end.box, F = face.box;
  const lo = Math.max(E[run], F[run]), hi = Math.min(E[run] + E[run + 3], F[run] + F[run + 3]);
  if (Math.min(E[te] + E[te + 3], F[te] + F[te + 3]) - Math.max(E[te], F[te]) < 0.6 * E[te + 3] || hi - lo < 20) return null;
  const s = E[ax] + E[ax + 3] / 2 > F[ax] + F[ax + 3] / 2 ? 1 : -1;
  return { id: `${end.key}|${face.key}`, end, face, ax, te, run, lo, hi, s, at: s > 0 ? F[ax] + F[ax + 3] : F[ax], mid: E[te] + E[te + 3] / 2, T: E[te + 3], TF: F[ax + 3] };
}

// Два стыка с разных сторон одной перегородки на одной высоте: второй сдвигаем, чтобы отверстия не встретились.
function spread(list) {
  const by = new Map();
  for (const j of list) if (j.pts.length && !JOINTS[j.kind].line) { const k = `${j.face.key}|${j.te}`; (by.get(k) || by.set(k, []).get(k)).push(j); }
  for (const js of by.values()) for (const a of js) for (const b of js) {
    if (a.s !== 1 || b.s !== -1 || Math.abs(a.mid - b.mid) > 14 || b.fixed) continue;
    const c = (a.lo + a.hi) / 2;
    for (const q of b.pts) {
      const step = [q.k, ...a.pts.map((z) => z.k)].some((k) => k === 'cam' || k === 'mix') ? 64 : 32, L = JOINTS[q.k].len || 0, gap = Math.max(step, L ? L + 12 : 0), rim = Math.max(8, L / 2 + 8);
      if (!a.pts.some((z) => Math.abs(z.at - q.at) < gap - 1)) continue;
      const v = q.at + (q.at <= c ? gap : -gap);
      if (v > b.lo + rim && v < b.hi - rim && !(L && b.pts.some((z) => z !== q && Math.abs(z.at - v) < gap - 1))) q.at = v;
    }
  }
}

// Отверстие точки крепления как объём в мм изделия: ось, радиус, промежутки по осям
export function holeVol(h, ax) {
  const T = h.p.box[3 + ax], len = +h.depth > 0 ? +h.depth : T, r = h.d / 2, lo = [], hi = [], R = (i) => (h.len && i === h.run ? h.len / 2 : r);
  for (let i = 0; i < 3; i++) if (i === ax) { const e = h.at[i] - Math.sign(h.n) * len; lo[i] = Math.min(h.at[i], e); hi[i] = Math.max(h.at[i], e); } else { lo[i] = h.at[i] - R(i); hi[i] = h.at[i] + R(i); }
  return { key: h.p.key, ax, r, at: h.at, lo, hi, slot: !!h.len };
}
const volsOf = (j, q, H) => pointHoles(j, q, H).map((h) => holeVol(h, h.on === 'plane' ? j.te : j.ax));
function volHit(a, b) {
  const gap = a.slot || b.slot ? -1.5 : 0.6; // у паза оставляем тонкую стенку
  if (a.key !== b.key || [0, 1, 2].some((i) => Math.min(a.hi[i], b.hi[i]) - Math.max(a.lo[i], b.lo[i]) < gap)) return false;
  if (a.ax !== b.ax || a.slot || b.slot) return true;
  const d = Math.hypot(...[0, 1, 2].filter((i) => i !== a.ax).map((i) => a.at[i] - b.at[i]));
  return d > 0.6 && d < a.r + b.r - 0.6; // на одной оси с двух сторон — одно сквозное отверстие
}
// Крепёж разных стыков в одном углу (крыша — конфирматом, столешница — стяжкой): точку сдвигаем вдоль стыка,
// пока её отверстия не разойдутся с уже поставленными. Точки, заданные вручную, не трогаем — о них скажет проверка.
function dodge(list, H, taken) {
  const done = taken.map((v) => ({ j: null, v }));
  for (const j of [...list].sort((a, b) => (b.fixed ? 1 : 0) - (a.fixed ? 1 : 0) || (a.hi - a.lo) - (b.hi - b.lo))) for (const q of j.pts) {
    let v = volsOf(j, q, H);
    const clash = (w) => done.some((d) => d.j !== j && w.some((a) => volHit(a, d.v)));
    if (!j.fixed && !JOINTS[j.kind].line && clash(v)) {
      const at0 = q.at, c = (j.lo + j.hi) / 2, s = at0 <= c ? 1 : -1, L = JOINTS[q.k].len || 0, rim = Math.max(8, L / 2 + 8);
      for (const d of [32, 64, -32, 96, 16, -16, 48, 128, 160]) {
        const at = at0 + s * d;
        if (at < j.lo + rim || at > j.hi - rim || j.pts.some((z) => z !== q && Math.abs(z.at - at) < Math.max(40, L ? L + 12 : 0))) continue;
        q.at = at; const w = volsOf(j, q, H);
        if (!clash(w)) { v = w; break; }
        q.at = at0;
      }
    }
    for (const x of v) done.push({ j, v: x });
  }
}

const W3 = (j, a, b, r) => { const v = [0, 0, 0]; v[j.ax] = a; v[j.te] = b; v[j.run] = r; return v; };
// шкант рядом со стяжкой — на 32 мм к середине стыка
const mate = (j, at) => { const c = (j.lo + j.hi) / 2, v = at + (at <= c ? 32 : -32); return v > j.lo + 8 && v < j.hi - 8 ? v : at + (at <= c ? -1 : 1) * Math.min(32, Math.max(16, (at <= c ? at - j.lo : j.hi - at) - 8)); };
// с какой пласти end ставится корпус эксцентрика: сверху у низких деталей, снизу у высоких; у остальных — сзади / снаружи
export const housing = (j, H) => (j.te === 1 ? (j.mid > H / 2 ? -1 : 1) : -1) * (j.side || 1);

// уголок — с той стороны, где у второй детали есть место под полку 30 мм
const bracket = (j, H) => { const h = housing(j, H), F = j.face.box, up = F[j.te] + F[j.te + 3] - j.mid - j.T / 2, dn = j.mid - j.T / 2 - F[j.te]; return (h > 0 ? up : dn) < 31 && (h > 0 ? dn : up) >= 31 ? -h : h; };
// Отверстия одной точки крепления: [{ p: деталь, at: [x,y,z] мм изделия, d, depth, on: 'face' (пласть) | 'end' (торец), n: +1|-1 с какой стороны, note }]
export function pointHoles(j, pt, H) {
  const o = [], { end, face } = j, fn = String(face.name).toLowerCase(), en = String(end.name).toLowerCase(), by = `${j.id}#${j.pts.indexOf(pt)}`;
  const F = (at, d, depth, note) => o.push({ p: face, at: W3(j, j.at, j.mid, at), d, depth, on: 'face', n: j.s, note: `${note} → ${en}`, by });
  const E = (at, d, depth, note) => o.push({ p: end, at: W3(j, j.at, j.mid, at), d, depth, on: 'end', n: -j.s, note: `${note} ← ${fn}`, by });
  const k = pt.k;
  if (k === 'confirmat' || k === 'mix') { F(pt.at, 7, 'сквозное', 'конфирмат'); E(pt.at, 5, 50, 'конфирмат'); }
  if (k === 'screw') { F(pt.at, 4, 'сквозное', 'саморез'); E(pt.at, 3, 34, 'саморез'); }
  if (k === 'cam') {
    F(pt.at, 5, 11, 'шток стяжки'); E(pt.at, 8, 34, 'канал штока');
    o.push({ p: end, at: W3(j, j.at + j.s * 34, j.mid + (housing(j, H) * j.T) / 2, pt.at), d: 15, depth: Math.min(12.5, j.T - 3), on: 'plane', n: housing(j, H), note: 'корпус эксцентрика', by });
  }
  if (k === 'cam' || k === 'mix' || k === 'dowel') { const a = k === 'dowel' ? pt.at : mate(j, pt.at), dp = Math.min(12, j.TF - 4); F(a, 8, dp, 'шкант'); E(a, 8, 34 - dp, 'шкант'); }
  const h0 = housing(j, H), P = (off, d, depth, note, at = pt.at) => o.push({ p: end, at: W3(j, j.at + j.s * off, j.mid + (h0 * j.T) / 2, at), d, depth, on: 'plane', n: h0, note, by });
  const slot = (len, w, de, df, note) => { o.push({ p: face, at: W3(j, j.at, j.mid, pt.at), d: w, len, run: j.run, depth: Math.min(df, j.TF - 4), on: 'face', n: j.s, note: `${note} → ${en}`, by }, { p: end, at: W3(j, j.at, j.mid, pt.at), d: w, len, run: j.run, depth: de, on: 'end', n: -j.s, note: `${note} ← ${fn}`, by }); };
  if (k === 'pocket') P(38, 9.5, Math.min(12, j.T - 3), 'карман под косой саморез 15°');
  if (k === 'rafix') { F(pt.at, 5, 11, 'шток полкодержателя'); P(9.5, 20, Math.min(12.5, j.T - 3), 'корпус полкодержателя'); o[o.length - 1].open = true; }
  if (k === 'bolt') { F(pt.at, 7, 'сквозное', 'болт М6'); E(pt.at, 7, 44, 'болт М6'); P(34, 10, Math.min(j.T - 3, j.T / 2 + 5), 'бочонок'); }
  if (k === 'hidden') { slot(60, 8, 14, 14, 'паз скрытой стяжки'); P(8, 6, Math.min(j.T / 2, j.T - 3), 'доступ к скрытой стяжке'); }
  if (k === 'lamel') slot(58, 4, 12.5, 12, 'паз под ламель');
  if (k === 'tongue') slot(j.hi - j.lo - 24, 4, 11, 10, 'паз под рейку');
  if (k === 'corner') for (const q of [-8, 8]) {
    const h = bracket(j, H), y = j.mid + (h * j.T) / 2;
    o.push({ p: face, at: W3(j, j.at, y + h * 20, pt.at + q), d: 3, depth: 10, on: 'face', n: j.s, note: `уголок → ${en}`, by });
    o.push({ p: end, at: W3(j, j.at + j.s * 20, y, pt.at + q), d: 3, depth: 10, on: 'plane', n: h, note: `уголок ← ${fn}`, by });
  }
  return o;
}

// Крепёж одной точки для 3D: [{ name, label, mat, prims }]
export function pointHardware(j, pt, H) {
  const cyl = (a, b, r) => ({ t: 'cyl', a, b, r }), s = j.s, k = pt.k, res = [];
  const outer = s > 0 ? j.face.box[j.ax] : j.face.box[j.ax] + j.TF;
  if (k === 'confirmat' || k === 'mix') res.push({ name: 'Конфирмат', label: 'Конфирмат 7×50', mat: 'zinc',
    prims: [cyl(W3(j, outer - s * 0.8, j.mid, pt.at), W3(j, outer + s, j.mid, pt.at), 5), cyl(W3(j, outer, j.mid, pt.at), W3(j, outer + s * 50, j.mid, pt.at), 3.5)] });
  if (k === 'screw') res.push({ name: 'Саморез 4×50', label: 'Саморез 4×50', mat: 'zinc',
    prims: [cyl(W3(j, outer - s * 0.6, j.mid, pt.at), W3(j, outer + s, j.mid, pt.at), 4), cyl(W3(j, outer, j.mid, pt.at), W3(j, outer + s * 50, j.mid, pt.at), 2)] });
  if (k === 'cam') {
    const h = housing(j, H), f = j.mid + (h * j.T) / 2, cx = j.at + s * 34;
    res.push({ name: 'Эксцентриковая стяжка (минификс)', label: 'Эксцентрик', mat: 'zinc',
      prims: [cyl(W3(j, cx, f - h * Math.min(12.5, j.T - 3), pt.at), W3(j, cx, f + h * 0.6, pt.at), 7.5), cyl(W3(j, j.at - s * 11, j.mid, pt.at), W3(j, cx, j.mid, pt.at), 3)] });
  }
  if (k === 'cam' || k === 'mix' || k === 'dowel') {
    const a = k === 'dowel' ? pt.at : mate(j, pt.at), dp = Math.min(12, j.TF - 4);
    res.push({ name: 'Шкант 8×30', label: 'Шкант', mat: 'wood', prims: [cyl(W3(j, j.at - s * dp, j.mid, a), W3(j, j.at + s * (30 - dp), j.mid, a), 4)] });
  }
  const slab = (len, w, a, b) => { const v = [0, 0, 0, 0, 0, 0], a0 = j.at - s * a, a1 = j.at + s * b; v[j.ax] = Math.min(a0, a1); v[3 + j.ax] = Math.abs(a1 - a0); v[j.te] = j.mid - w / 2; v[3 + j.te] = w; v[j.run] = pt.at - len / 2; v[3 + j.run] = len; return { t: 'box', box: v }; };
  const h1 = housing(j, H), top = j.mid + (h1 * j.T) / 2;
  if (k === 'pocket') { const e = [j.at - s * Math.min(12, j.TF - 3), j.mid - h1 * j.T * 0.1]; res.push({ name: 'Саморез 4×30 для косых отверстий', label: 'Косой саморез', mat: 'zinc', prims: [cyl(W3(j, j.at + s * 22, top - h1 * j.T * 0.36, pt.at), W3(j, e[0], e[1], pt.at), 2), cyl(W3(j, j.at + s * 24, top - h1 * j.T * 0.33, pt.at), W3(j, j.at + s * 21, top - h1 * j.T * 0.37, pt.at), 4)] }); }
  if (k === 'rafix') res.push({ name: 'Стяжка-полкодержатель Ø20', label: 'Стяжка-полкодержатель', mat: 'zinc', prims: [cyl(W3(j, j.at + s * 9.5, top - h1 * Math.min(12.5, j.T - 3), pt.at), W3(j, j.at + s * 9.5, top + h1 * 0.6, pt.at), 9.8), cyl(W3(j, j.at - s * 11, j.mid, pt.at), W3(j, j.at + s * 9, j.mid, pt.at), 2.6)] });
  if (k === 'bolt') res.push({ name: 'Болт-стяжка М6×60 с бочонком', label: 'Болт с бочонком', mat: 'steel', prims: [cyl(W3(j, outer - s * 2.5, j.mid, pt.at), W3(j, outer, j.mid, pt.at), 7), cyl(W3(j, outer, j.mid, pt.at), W3(j, outer + s * 60, j.mid, pt.at), 3), cyl(W3(j, j.at + s * 34, top + h1 * 0.2, pt.at), W3(j, j.at + s * 34, top - h1 * Math.min(j.T - 3, j.T / 2 + 5), pt.at), 4.9)] });
  if (k === 'hidden') res.push({ name: 'Стяжка скрытая в паз 60×8', label: 'Скрытая стяжка', mat: 'dark', prims: [slab(56, 7.6, Math.min(13, j.TF - 4), 13)] });
  if (k === 'lamel') res.push({ name: 'Ламель №20', label: 'Ламель', mat: 'wood', prims: [slab(56, 4, Math.min(11, j.TF - 4), 11.5)] });
  if (k === 'tongue') res.push({ name: 'Рейка вставная 4×20, мм', label: 'Рейка', mat: 'wood', prims: [slab(j.hi - j.lo - 26, 4, Math.min(10, j.TF - 4), 10)] });
  if (k === 'corner') {
    const h = bracket(j, H), y = j.mid + (h * j.T) / 2;
    const bx = (a0, a1, b0, b1) => { const v = [0, 0, 0, 0, 0, 0]; v[j.ax] = Math.min(a0, a1); v[3 + j.ax] = Math.abs(a1 - a0); v[j.te] = Math.min(b0, b1); v[3 + j.te] = Math.abs(b1 - b0); v[j.run] = pt.at - 15; v[3 + j.run] = 30; return { t: 'box', box: v }; };
    res.push({ name: 'Уголок мебельный 30×30', label: 'Уголок', mat: 'zinc', prims: [bx(j.at, j.at + s * 2, y, y + h * 30), bx(j.at, j.at + s * 30, y, y + h * 2)] });
  }
  return res.map((x) => ({ ...x, joint: j.id, pt: j.pts.indexOf(pt) }));
}

// Список крепежа по всем стыкам: { название: штук }
export function jointHardware(joints) {
  const o = {};
  for (const j of joints) for (const q of j.pts) for (const [n, c] of JOINTS[q.k].hw) o[n] = (o[n] || 0) + (JOINTS[q.k].line ? Math.round(j.hi - j.lo - 24) : c);
  return o;
}

// Точка изделия → координаты в системе детали (x вдоль L, y вдоль Wd)
export const uvOf = (p, at) => { const [a, b] = faceAxes(thickAx(p)); return [at[a] - p.box[a], at[b] - p.box[b]]; };
