// Раскладка деталей на листы (карта раскроя). Чистые функции, без DOM.
// Два способа (rules.cutMode):
//  • 'saw' (по умолчанию) — для форматно-раскроечного станка: только сквозные резы от края до края
//    (гильотинный раскрой): лист → полосы → детали → подрезка. Пробуем несколько способов раскладки
//    (полосами вдоль и поперёк листа, разные порядки деталей, разные правила деления остатка)
//    и оставляем лучший: меньше листов, больше деловых остатков, меньше перекладок и резов.
//    Для каждого листа строится порядок резов для оператора.
//  • 'cnc' — для ЧПУ: «максимальные прямоугольники», плотнее, но резы не обязательно сквозные.
// Пропил учитывается увеличением детали и листа на его ширину: деталь занимает L+пропил × W+пропил,
// лист без обрезки краёв — на пропил больше (последнему резу у края пропил не нужен).
import { GLUE_EXTRA } from './shape.js';
import { toOrder, hasGrain, grainAcross } from './materials.js';

const EPS = 1e-6;


export function packSheets(items, opts = {}) {
  const { sheetL = 2800, sheetW = 2070, kerf = 4, trim = 10, rotate = true, offMin = 200, mode = 'saw' } = opts;
  const BW = sheetL - 2 * trim + kerf, BH = sheetW - 2 * trim + kerf;
  const fit = [], unplaced = [];
  items.forEach((it, i) => {
    const a = [it.L + kerf, it.W + kerf, false], b = [it.W + kerf, it.L + kerf, true];
    const o = [a, ...(rotate && !it.grain && it.L !== it.W ? [b] : [])].filter(([w, h]) => w <= BW + EPS && h <= BH + EPS);
    if (o.length) fit.push({ i, o, area: a[0] * a[1], L: a[0], W: a[1] }); else unplaced.push(it);
  });
  const key = [mode, BW, BH, kerf, offMin, rotate, ...items.map((it) => `${it.L}x${it.W}${it.grain ? 'g' : ''}`)].join('|');
  const lay = cached(key, () => (mode === 'cnc' ? maxRects(fit, BW, BH) : bestSaw(fit, BW, BH, kerf, offMin)));
  const area = (sheetL * sheetW) / 1e6;
  return {
    sheets: lay.map((sh) => {
      const placed = sh.rs.map((r) => { const it = items[r.i]; return { x: r.x + trim, y: r.y + trim, w: r.rot ? it.W : it.L, h: r.rot ? it.L : it.W, rot: r.rot, item: it }; });
      const used = placed.reduce((a, p) => a + p.w * p.h, 0) / 1e6;
      const plan = sh.plan || planOf(sh.rs, BW, BH, kerf);
      const off = mode === 'cnc' || !plan ? offcuts(sh.free || [], kerf, offMin) : leafOffcuts(plan.tree, kerf, offMin);
      const seq = plan && mode !== 'cnc' ? cutSeq(plan.tree, kerf, trim, offMin, sh.rs, items) : [];
      return { placed, used, util: used / area, offcuts: off.map((o) => ({ ...o, x: o.x + trim, y: o.y + trim })), guillotine: !!plan, stages: plan ? plan.stages : 0, cuts: seq };
    }),
    unplaced, sheetL, sheetW, kerf, trim, mode,
  };
}

// Небольшой кэш: раскладка перебирает много вариантов, а окно раскроя и смета перерисовываются часто.
const CACHE = new Map();
function cached(key, fn) {
  if (CACHE.has(key)) { const v = CACHE.get(key); CACHE.delete(key); CACHE.set(key, v); return v; }
  const v = fn();
  CACHE.set(key, v);
  if (CACHE.size > 40) CACHE.delete(CACHE.keys().next().value);
  return v;
}

// ---------- Гильотинный раскрой ----------
const ORDERS = [
  (a, b) => b.area - a.area || Math.max(b.L, b.W) - Math.max(a.L, a.W),
  (a, b) => Math.max(b.L, b.W) - Math.max(a.L, a.W) || b.area - a.area,
  (a, b) => Math.min(b.L, b.W) - Math.min(a.L, a.W) || b.area - a.area,
  (a, b) => b.L + b.W - a.L - a.W || b.area - a.area,
  (a, b) => b.L - a.L || b.W - a.W,
  (a, b) => b.W - a.W || b.L - a.L,
];

function bestSaw(fit, BW, BH, kerf, offMin) {
  if (!fit.length) return [];
  let best = null;
  const consider = (sheets) => {
    if (best && sheets.length > best.n) return;
    const plans = sheets.map((sh) => planOf(sh.rs, BW, BH, kerf));
    if (plans.some((p) => !p)) return; // на всякий случай: раскладка без сквозных резов не годится
    let usable = 0, stages = 0, cuts = 0;
    for (const p of plans) {
      stages = Math.max(stages, p.stages); cuts += p.cuts;
      for (const l of leaves(p.tree)) if (!l.part && l.w - kerf >= offMin && l.h - kerf >= offMin) usable += (l.w - kerf) * (l.h - kerf);
    }
    const score = usable / 1e6 - 0.1 * Math.max(0, stages - 3) - 0.002 * cuts;
    if (!best || sheets.length < best.n || score > best.score + 1e-9) best = { n: sheets.length, score, sheets: plans.map((p) => ({ rs: p.rs, plan: p })) };
  };
  // полосы во всю длину листа (и во всю ширину — тот же алгоритм на повёрнутом листе)
  for (const tr of [false, true]) {
    const F = tr ? fit.map((f) => ({ ...f, o: f.o.map(([w, h, r]) => [h, w, r]), L: f.W, W: f.L })) : fit;
    const [SW, SH] = tr ? [BH, BW] : [BW, BH];
    for (const orient of [0, 1, 2]) for (const ord of [0, 1]) for (const bf of [false, true]) {
      const hk = (f) => pickO(f.o, orient)[1], wk = (f) => pickO(f.o, orient)[0];
      const order = [...F].sort(ord === 0 ? (a, b) => hk(b) - hk(a) || wk(b) - wk(a) : ORDERS[0]);
      const sheets = strips(order, SW, SH, orient, bf);
      consider(tr ? sheets.map((sh) => ({ rs: sh.rs.map((r) => ({ ...r, x: r.y, y: r.x, w: r.h, h: r.w })) })) : sheets);
    }
  }
  // свободные прямоугольники, каждый остаток делится одним сквозным резом на два
  for (const cmp of ORDERS) {
    const order = [...fit].sort(cmp);
    for (let choice = 0; choice < 3; choice++) for (let split = 0; split < 6; split++) consider(guillo(order, BW, BH, choice, split));
  }
  return best ? best.sheets : maxRects(fit, BW, BH);
}

// ориентация детали для новой полосы: 0 — узкой стороной поперёк полосы, 1 — широкой, 2 — как есть
function pickO(o, orient) {
  if (o.length === 1) return o[0];
  if (orient === 2) return o[0];
  const [a, b] = o;
  return (orient === 0) === (a[1] <= b[1]) ? a : b;
}

// Полосы: лист режется на полосы во всю длину, полоса — на стопки во всю её ширину,
// стопка — на детали (третий рез), узкая деталь подрезается.
function strips(order, BW, BH, orient, bestFit) {
  const sheets = [];
  for (const f of order) {
    let best = null;
    scan: for (const sh of sheets) for (const st of sh.strips) {
      for (const [w, h, rot] of f.o) {
        if (h > st.h + EPS) continue;
        for (const sk of st.stacks) {
          if (w <= sk.w + EPS && sk.used + h <= st.h + EPS) {
            const sc = (sk.w - w) * h;
            if (!best || sc < best.sc) best = { sh, st, sk, w, h, rot, sc };
          }
        }
        if (st.used + w <= BW + EPS) {
          const sc = (st.h - h) * w * 0.5 + 1;
          if (!best || sc < best.sc) best = { sh, st, sk: null, w, h, rot, sc };
        }
      }
      if (best && !bestFit) break scan;
    }
    if (!best) {
      const [w, h, rot] = pickO(f.o, orient);
      let sh = sheets.find((s) => s.used + h <= BH + EPS);
      if (!sh) { sh = { used: 0, strips: [], rs: [] }; sheets.push(sh); }
      const st = { y: sh.used, h, used: 0, stacks: [] };
      sh.strips.push(st); sh.used += h;
      best = { sh, st, sk: null, w, h, rot };
    }
    const { sh, st, w, h, rot } = best;
    let sk = best.sk;
    if (!sk) { sk = { x: st.used, w, used: 0 }; st.stacks.push(sk); st.used += w; }
    sh.rs.push({ x: sk.x, y: st.y + sk.used, w, h, rot, i: f.i });
    sk.used += h;
  }
  return sheets;
}

// Свободные прямоугольники (гильотина): деталь ставится в угол свободного куска, остаток делится
// одним резом на два куска — значит, весь лист всегда режется сквозными резами.
// choice: 0 — меньше площадь остатка, 1 — меньше короткий остаток, 2 — меньше длинный остаток.
// split: 0/1 — по короткому/длинному остатку, 2/3 — по короткой/длинной стороне, 4/5 — один большой кусок / два ровных.
function guillo(order, BW, BH, choice, split) {
  const sheets = [];
  const scan = (list, f) => {
    let best = null;
    for (const sh of list) sh.free.forEach((fr, fi) => {
      for (const [w, h, rot] of f.o) {
        if (w > fr.w + EPS || h > fr.h + EPS) continue;
        const dw = fr.w - w, dh = fr.h - h;
        const sc = choice === 0 ? fr.w * fr.h - w * h : choice === 1 ? Math.min(dw, dh) : Math.max(dw, dh);
        const sc2 = choice === 2 ? Math.min(dw, dh) : Math.max(dw, dh);
        if (!best || sc < best.sc - EPS || (sc <= best.sc + EPS && sc2 < best.sc2 - EPS)) best = { sh, fi, w, h, rot, sc, sc2 };
      }
    });
    return best;
  };
  for (const f of order) {
    let best = scan(sheets, f);
    if (!best) { const sh = { free: [{ x: 0, y: 0, w: BW, h: BH }], rs: [] }; sheets.push(sh); best = scan([sh], f); }
    const { sh, fi, w, h, rot } = best;
    const fr = sh.free[fi];
    sh.free.splice(fi, 1);
    const dw = fr.w - w, dh = fr.h - h;
    const horiz = [dw <= dh, dw > dh, fr.w <= fr.h, fr.w > fr.h, w * dh > dw * h, w * dh <= dw * h][split];
    const bottom = { x: fr.x, y: fr.y + h, w: horiz ? fr.w : w, h: dh };
    const right = { x: fr.x + w, y: fr.y, w: dw, h: horiz ? h : fr.h };
    if (bottom.w > EPS && bottom.h > EPS) sh.free.push(bottom);
    if (right.w > EPS && right.h > EPS) sh.free.push(right);
    sh.rs.push({ x: fr.x, y: fr.y, w, h, rot, i: f.i });
  }
  return sheets.map((sh) => ({ rs: sh.rs }));
}

// ---------- План резов: проверка «сквозными резами» и порядок для оператора ----------
// Область делится всеми сквозными резами одного направления (одна «ступень»), каждая полоса —
// резами другого направления, и так далее. Если в области несколько деталей, а сквозного реза нет —
// раскладка не гильотинная (null). Все координаты здесь — внутри листа без обрезки, с пропилом.
function planOf(rs, BW, BH, kerf) {
  const R = { x: 0, y: 0, w: BW, h: BH };
  let best = null;
  for (const dir of ['y', 'x']) {
    const copy = rs.map((r) => ({ ...r }));
    const tree = node(R, copy, dir, kerf);
    if (!tree) return null;
    const st = stats(tree);
    if (!best || st.stages < best.stages || (st.stages === best.stages && st.cuts < best.cuts)) best = { tree, rs: copy, ...st };
  }
  return best;
}

const TOL = 1e-4;
function node(R, rs, dir, kerf) {
  if (!rs.length) return { ...R, part: null };
  if (rs.length === 1) {
    const r = rs[0];
    if (Math.abs(r.x - R.x) < TOL && Math.abs(r.y - R.y) < TOL && Math.abs(r.w - R.w) < TOL && Math.abs(r.h - R.h) < TOL) return { ...R, part: r };
  }
  for (const d of [dir, dir === 'x' ? 'y' : 'x']) {
    const a = d, s = d === 'x' ? 'w' : 'h', lo = R[a], hi = R[a] + R[s];
    const cand = [];
    for (const r of rs) cand.push(r[a], r[a] + r[s]);
    cand.sort((p, q) => p - q);
    const cs = [];
    for (const c of cand) {
      if (c <= lo + TOL || c >= hi - TOL || (cs.length && c - cs[cs.length - 1] < TOL)) continue;
      if (rs.every((r) => r[a] + r[s] <= c + TOL || r[a] >= c - TOL)) cs.push(c);
    }
    if (!cs.length) continue;
    let kids = [];
    let prev = lo;
    for (const c of [...cs, hi]) {
      const S = d === 'x' ? { x: prev, y: R.y, w: c - prev, h: R.h } : { x: R.x, y: prev, w: R.w, h: c - prev };
      const k = node(S, rs.filter((r) => r[a] >= prev - TOL && r[a] + r[s] <= c + TOL), d === 'x' ? 'y' : 'x', kerf);
      if (!k) return null;
      kids.push(k);
      prev = c;
    }
    // пустая щель тоньше пропила между деталями пилой не отрезается: сдвигаем следующие куски
    // к началу, а лишние доли миллиметра уходят в конец полосы
    let gap = 0;
    const keep = [];
    kids.forEach((k, i) => {
      if (i < kids.length - 1 && !k.part && !k.kids && k[s] <= kerf + TOL) { gap += k[s]; return; }
      if (gap) shiftTree(k, a, -gap);
      keep.push(k);
    });
    if (gap) {
      const last = keep[keep.length - 1];
      if (!last.part && !last.kids) last[s] += gap;
      else keep.push(d === 'x' ? { x: hi - gap, y: R.y, w: gap, h: R.h, part: null } : { x: R.x, y: hi - gap, w: R.w, h: gap, part: null });
    }
    kids = keep;
    if (kids.length === 1) return kids[0].part || kids[0].kids ? kids[0] : { ...R, part: null };
    return { ...R, dir: d, cs: kids.slice(0, -1).map((k) => k[a] + k[s]), kids };
  }
  return null;
}

function shiftTree(n, a, d) {
  n[a] += d;
  if (n.part) n.part[a] += d;
  if (n.kids) { if (n.dir === a) n.cs = n.cs.map((c) => c + d); n.kids.forEach((k) => shiftTree(k, a, d)); }
}

const leaves = (n) => (n.kids ? n.kids.flatMap(leaves) : [n]);
function stats(n) {
  if (!n.kids) return { stages: 0, cuts: 0 };
  let stages = 0, cuts = n.cs.length;
  for (const k of n.kids) { const s = stats(k); stages = Math.max(stages, s.stages); cuts += s.cuts; }
  return { stages: stages + 1, cuts };
}

// пустые куски после резов — деловые остатки, если обе стороны не меньше min
function leafOffcuts(tree, kerf, min) {
  return leaves(tree).filter((l) => !l.part && l.w - kerf >= min - 1e-6 && l.h - kerf >= min - 1e-6)
    .map((l) => ({ x: l.x, y: l.y, w: Math.floor(l.w - kerf + 1e-6), h: Math.floor(l.h - kerf + 1e-6) }));
}

// Порядок резов, как работает оператор: отрезал полосу — сразу разрезал её на детали — вернулся к листу.
// Каждый рез: ступень, направление (вдоль/поперёк длины листа), размер отрезаемого куска (упор),
// что отрезаем и что остаётся, линия реза на листе (по середине пропила).
function cutSeq(tree, kerf, trim, offMin, rs, items) {
  const out = [];
  const r1 = (v) => Math.round(v * 1e6) / 1e6; // убираем только шум плавающей точки, округляет экран
  const what = (k) => {
    if (k.part) { const it = items[k.part.i]; return { kind: 'part', pn: it.n, name: it.part?.name || '' }; }
    if (!k.kids) return { kind: k.w - kerf >= offMin - 1e-6 && k.h - kerf >= offMin - 1e-6 ? 'off' : 'waste' };
    return { kind: 'strip' };
  };
  const walk = (n, stage) => {
    if (!n.kids) return;
    const a = n.dir, s = a === 'x' ? 'w' : 'h';
    let prev = n[a];
    n.cs.forEach((c, i) => {
      const k = n.kids[i], size = r1(c - prev - kerf), pos = trim + c - kerf / 2;
      const across = a === 'x' ? r1(n.h - kerf) : r1(n.w - kerf), rest = r1(n[a] + n[s] - c - kerf);
      out.push({
        n: out.length + 1, stage, along: a === 'y', size, len: across, rest,
        piece: a === 'x' ? [size, across] : [across, size], left: a === 'x' ? [rest, across] : [across, rest], ...what(k),
        x1: a === 'x' ? pos : trim + n.x, y1: a === 'x' ? trim + n.y : pos,
        x2: a === 'x' ? pos : trim + n.x + n.w - kerf, y2: a === 'x' ? trim + n.y + n.h - kerf : pos,
      });
      walk(k, stage + 1);
      prev = c;
    });
    walk(n.kids[n.kids.length - 1], stage + 1);
  };
  walk(tree, 1);
  return out;
}

// План резов для готового листа (для проверок): null — если лист нельзя раскроить сквозными резами.
export function cutPlan(sheet, { sheetL = 2800, sheetW = 2070, kerf = 4, trim = 10 } = {}) {
  const rs = sheet.placed.map((p, i) => ({ x: p.x - trim, y: p.y - trim, w: p.w + kerf, h: p.h + kerf, i }));
  const plan = planOf(rs, sheetL - 2 * trim + kerf, sheetW - 2 * trim + kerf, kerf);
  return plan && { stages: plan.stages, cuts: plan.cuts };
}

// ---------- ЧПУ: максимальные прямоугольники ----------
// каждая деталь ставится в свободное место, где после неё остаётся меньше всего обрезков.
function maxRects(fit, BW, BH) {
  const sorted = [...fit].sort(ORDERS[0]);
  const sheets = [];
  for (const f of sorted) {
    let done = false;
    for (const sh of sheets) if ((done = tryPlace(sh, f))) break;
    if (!done) { const sh = { free: [{ x: 0, y: 0, w: BW, h: BH }], rs: [] }; sheets.push(sh); tryPlace(sh, f); }
  }
  return sheets;
}

function tryPlace(sh, f) {
  let best = null;
  for (const fr of sh.free) {
    for (const [ww, hh, rot] of f.o) {
      if (ww > fr.w + EPS || hh > fr.h + EPS) continue;
      const score = Math.min(fr.w - ww, fr.h - hh), score2 = Math.max(fr.w - ww, fr.h - hh);
      if (!best || score < best.score || (score === best.score && score2 < best.score2)) best = { x: fr.x, y: fr.y, ww, hh, rot, score, score2 };
    }
  }
  if (!best) return false;
  const used = { x: best.x, y: best.y, w: best.ww, h: best.hh };
  sh.rs.push({ ...used, rot: best.rot, i: f.i });
  // режем свободные прямоугольники вокруг занятого места
  const next = [];
  for (const fr of sh.free) {
    if (used.x >= fr.x + fr.w || used.x + used.w <= fr.x || used.y >= fr.y + fr.h || used.y + used.h <= fr.y) { next.push(fr); continue; }
    if (used.x > fr.x) next.push({ x: fr.x, y: fr.y, w: used.x - fr.x, h: fr.h });
    if (used.x + used.w < fr.x + fr.w) next.push({ x: used.x + used.w, y: fr.y, w: fr.x + fr.w - used.x - used.w, h: fr.h });
    if (used.y > fr.y) next.push({ x: fr.x, y: fr.y, w: fr.w, h: used.y - fr.y });
    if (used.y + used.h < fr.y + fr.h) next.push({ x: fr.x, y: used.y + used.h, w: fr.w, h: fr.y + fr.h - used.y - used.h });
  }
  // убираем прямоугольники, целиком лежащие внутри других
  sh.free = next.filter((a, i) => !next.some((b, j) => j !== i && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || a.w !== b.w || a.h !== b.h || a.x !== b.x || a.y !== b.y)));
  return true;
}

// Деловые остатки (ЧПУ): из свободных мест листа жадно берём самые большие куски,
// у которых обе стороны не меньше min (без пропила), так чтобы они не пересекались.
export function offcuts(free, kerf = 4, min = 200) {
  let rects = free.map((f) => ({ x: f.x, y: f.y, w: f.w - kerf, h: f.h - kerf })).filter((r) => r.w >= min && r.h >= min);
  const out = [];
  while (rects.length) {
    rects.sort((a, b) => b.w * b.h - a.w * a.h);
    const r = rects[0];
    out.push({ x: r.x, y: r.y, w: Math.floor(r.w), h: Math.floor(r.h) });
    const cut = { x: r.x, y: r.y, w: r.w + kerf, h: r.h + kerf };
    const next = [];
    for (const fr of rects.slice(1)) {
      if (cut.x >= fr.x + fr.w || cut.x + cut.w <= fr.x || cut.y >= fr.y + fr.h || cut.y + cut.h <= fr.y) { next.push(fr); continue; }
      if (cut.x > fr.x) next.push({ x: fr.x, y: fr.y, w: cut.x - fr.x - kerf, h: fr.h });
      if (cut.x + cut.w < fr.x + fr.w) next.push({ x: cut.x + cut.w, y: fr.y, w: fr.x + fr.w - cut.x - cut.w, h: fr.h });
      if (cut.y > fr.y) next.push({ x: fr.x, y: fr.y, w: fr.w, h: cut.y - fr.y - kerf });
      if (cut.y + cut.h < fr.y + fr.h) next.push({ x: fr.x, y: cut.y + cut.h, w: fr.w, h: fr.y + fr.h - cut.y - cut.h });
    }
    rects = next.filter((a) => a.w >= min && a.h >= min);
  }
  return out;
}

// Группы для раскроя: одна группа — один материал, толщина и декор (детали из разных плит на один лист не кладутся).
// Размеры — пильные (чистовой минус кромка). grain: true — не поворачивать ничего; иначе не поворачиваются только детали с волокнами
// (дерево, шлифованный металл, фото): волокна листа идут вдоль его длины, у детали — вдоль или поперёк (p.grain).
export function nestGroups(parts, rules, { grain = false } = {}) {
  const groups = new Map();
  parts.forEach((p, idx) => {
    if ((p.mat === 'top' && !p.mk) || toOrder(p) || p.buy) return; // стекло режут в стекольной мастерской, столешница покупается готовой длиной, покупные фасады — готовыми
    // склейка в толщину: каждый слой — своя заготовка с припуском
    if (p.ply) { for (const t of p.ply) add({ ...p, ply: null, T: t, cutL: (p.cutL ?? p.L) + 2 * GLUE_EXTRA, cutWd: (p.cutWd ?? p.Wd) + 2 * GLUE_EXTRA }, idx, p); return; }
    add(p, idx, p);
  });
  function add(p, idx, src) {
    const k = p.mk ? `${p.mk}|${p.T}|${p.decor || ''}|${p.sideSig || ''}` : `${p.mat}|${p.T}|${p.decor || ''}|${p.sheet || ''}|${p.sideSig || ''}`;
    if (!groups.has(k)) groups.set(k, { mat: p.mat, T: p.T, decor: p.decor, decorName: p.decorName, ...(p.sideSig ? { sideSig: p.sideSig } : {}), ...(p.sheet ? { sheet: p.sheet } : {}), ...(p.mk ? { mk: p.mk, mkName: p.mkName } : {}), size: rules.sheets?.[p.mk || ''] || (p.sheetL ? [p.sheetL, p.sheetW] : [rules.sheetL, rules.sheetW]), items: [] });
    const L = p.cutL ?? p.L, W = p.cutWd ?? p.Wd, dir = p.mat !== 'back' && !!p.decor && rules.grain !== false && hasGrain(p), hold = dir || ((grain || rules.grainAll) && !!p.decor && p.mat !== 'back');
    const w = hold && grainAcross(p); // волокна поперёк детали — на лист она ложится боком
    groups.get(k).items.push({ L: w ? W : L, W: w ? L : W, grain: hold, ...(w ? { across: true } : {}), part: src, n: idx + 1 });
  }
  const mode = rules.cutMode === 'cnc' ? 'cnc' : 'saw';
  return [...groups.values()].map((g) => ({ ...g, ...packSheets(g.items, { sheetL: g.size[0], sheetW: g.size[1], kerf: rules.kerf ?? 4, trim: rules.trim ?? 10, offMin: rules.offMin ?? 200, mode }) }));
}
