// Стыки деталей — единственный источник крепежа корпуса: из них берутся список фурнитуры, присадка (drill.js),
// крепёж в 3D (hardware.js) и проверки (checks.js).
// Стык: торец одной детали (end) упирается в пласть другой (face). Сами стыки не хранятся — считаются по деталям,
// поэтому при любом изменении размеров крепёж и отверстия пересчитываются. В проекте лежат только настройки:
//   m.rules.joint — крепёж по умолчанию, jointEdge — отступ от края, jointPitch — наибольший шаг;
//   m.joints['end|face'] = { k: вид, n: сколько, pts: [мм; ≥ 0 от начала стыка, < 0 от конца], one: { номер: вид } }.
import { faceAxes } from './shape.js';

export const JOINTS = {
  confirmat: { name: 'Конфирмат', note: 'сквозной винт-стяжка 7×50', hw: [['Конфирмат', 1]] },
  cam: { name: 'Эксцентрик + шкант', note: 'разборная, без видимых шляпок', hw: [['Эксцентриковая стяжка (минификс)', 1], ['Шкант 8×30', 1]] },
  dowel: { name: 'Шкант', note: 'на клею, неразборная', hw: [['Шкант 8×30', 1]] },
  mix: { name: 'Конфирмат + шкант', note: 'шкант не даёт детали провернуться', hw: [['Конфирмат', 1], ['Шкант 8×30', 1]] },
  corner: { name: 'Уголок мебельный', note: 'стальной 30×30, виден изнутри', hw: [['Уголок мебельный 30×30', 1], ['Саморез 3,5×16', 4]] },
  screw: { name: 'Саморез', note: '4×50 сквозь пласть', hw: [['Саморез 4×50', 1]] },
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
const joinable = (p) => !p.prism && !p.tilt && !p.adjustable && !p.buy && !p.order && p.mat !== 'back' && p.mat !== 'glass' && !isFront(p) && p.box[3 + thickAx(p)] >= 10;
const seen = (p) => p.name === 'Столешница' || p.name === 'Фасад внутр. ящика' || p.mat === 'front' || p.mat === 'top' || p.mat === 'clad';

// Точки крепежа вдоль стыка длиной len: отступ от краёв и число по шагу.
// twin — у каждой точки рядом ещё шкант: на коротком стыке (до 152 мм) двум парам тесно, остаётся одна
export function jointPts(len, { edge = JOINT_RULE.edge, pitch = JOINT_RULE.pitch, n = 0, twin = false } = {}) {
  const e = Math.min(Math.max(8, edge), len / 4);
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
    if (!J) continue;
    const own = m.joints?.[J.id] || {}, soft = J.end.key === 'plinth'; // цоколь держится за бока, к дну не крепится
    let k = JOINTS[r.joint] ? r.joint : 'confirmat';
    if ((k === 'confirmat' || k === 'screw' || k === 'mix') && seen(J.face)) k = 'cam'; // в видимую сторону насквозь не сверлят
    if (soft && J.ax === 1) k = 'none';
    J.kind = JOINTS[own.k] ? own.k : k;
    J.own = !!own.k;
    if (m.flip) { const [e, f] = J.id.split('|'); if (m.flip[`${f}|${e}`]) J.flip = `${f}|${e}`; }
    J.soft = soft && J.ax === 1;
    const len = J.hi - J.lo, typed = Array.isArray(own.pts) ? own.pts.map((v) => (v < 0 || Object.is(v, -0) ? len + v : v)).filter((v) => v >= 0 && v <= len) : null;
    J.fixed = !!typed?.length;
    J.pts = J.kind === 'none' ? [] : (typed?.length ? typed.sort((a, b) => a - b) : jointPts(len, { ...rule, n: +own.n || 0, twin: J.kind === 'cam' || J.kind === 'mix' })).map((v, q) => ({ at: J.lo + v, k: JOINTS[own.one?.[q]] ? own.one[q] : J.kind }));
    out.push(J);
  }
  spread(out);
  dodge(out, m.H, taken);
  return out;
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
  for (const j of list) if (j.pts.length) { const k = `${j.face.key}|${j.te}`; (by.get(k) || by.set(k, []).get(k)).push(j); }
  for (const js of by.values()) for (const a of js) for (const b of js) {
    if (a.s !== 1 || b.s !== -1 || Math.abs(a.mid - b.mid) > 14 || b.fixed) continue;
    const c = (a.lo + a.hi) / 2;
    for (const q of b.pts) {
      const step = [q.k, ...a.pts.map((z) => z.k)].some((k) => k === 'cam' || k === 'mix') ? 64 : 32;
      if (!a.pts.some((z) => Math.abs(z.at - q.at) < step - 1)) continue;
      const v = q.at + (q.at <= c ? step : -step);
      if (v > b.lo + 8 && v < b.hi - 8) q.at = v;
    }
  }
}

// Отверстие точки крепления как объём в мм изделия: ось, радиус, промежутки по осям
export function holeVol(h, ax) {
  const T = h.p.box[3 + ax], len = +h.depth > 0 ? +h.depth : T, r = h.d / 2, lo = [], hi = [];
  for (let i = 0; i < 3; i++) if (i === ax) { const e = h.at[i] - Math.sign(h.n) * len; lo[i] = Math.min(h.at[i], e); hi[i] = Math.max(h.at[i], e); } else { lo[i] = h.at[i] - r; hi[i] = h.at[i] + r; }
  return { key: h.p.key, ax, r, at: h.at, lo, hi };
}
const volsOf = (j, q, H) => pointHoles(j, q, H).map((h) => holeVol(h, h.on === 'plane' ? j.te : j.ax));
function volHit(a, b) {
  if (a.key !== b.key || [0, 1, 2].some((i) => Math.min(a.hi[i], b.hi[i]) - Math.max(a.lo[i], b.lo[i]) < 0.6)) return false;
  if (a.ax !== b.ax) return true;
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
    if (!j.fixed && clash(v)) {
      const at0 = q.at, c = (j.lo + j.hi) / 2, s = at0 <= c ? 1 : -1;
      for (const d of [32, 64, -32, 96, 16, -16, 48, 128, 160]) {
        const at = at0 + s * d;
        if (at < j.lo + 8 || at > j.hi - 8 || j.pts.some((z) => z !== q && Math.abs(z.at - at) < 40)) continue;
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
export const housing = (j, H) => (j.te === 1 ? (j.mid > H / 2 ? -1 : 1) : -1);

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
  if (k === 'corner') for (const q of [-8, 8]) {
    const h = housing(j, H), y = j.mid + (h * j.T) / 2;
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
  if (k === 'corner') {
    const h = housing(j, H), y = j.mid + (h * j.T) / 2;
    const bx = (a0, a1, b0, b1) => { const v = [0, 0, 0, 0, 0, 0]; v[j.ax] = Math.min(a0, a1); v[3 + j.ax] = Math.abs(a1 - a0); v[j.te] = Math.min(b0, b1); v[3 + j.te] = Math.abs(b1 - b0); v[j.run] = pt.at - 15; v[3 + j.run] = 30; return { t: 'box', box: v }; };
    res.push({ name: 'Уголок мебельный 30×30', label: 'Уголок', mat: 'zinc', prims: [bx(j.at, j.at + s * 2, y, y + h * 30), bx(j.at, j.at + s * 30, y, y + h * 2)] });
  }
  return res.map((x) => ({ ...x, joint: j.id, pt: j.pts.indexOf(pt) }));
}

// Список крепежа по всем стыкам: { название: штук }
export function jointHardware(joints) {
  const o = {};
  for (const j of joints) for (const q of j.pts) for (const [n, c] of JOINTS[q.k].hw) o[n] = (o[n] || 0) + c;
  return o;
}

// Точка изделия → координаты в системе детали (x вдоль L, y вдоль Wd)
export const uvOf = (p, at) => { const [a, b] = faceAxes(thickAx(p)); return [at[a] - p.box[a], at[b] - p.box[b]]; };
