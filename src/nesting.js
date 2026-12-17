// Раскладка деталей на листы (карта раскроя). Алгоритм «максимальные прямоугольники»:
// каждая деталь ставится в свободное место, где после неё остаётся меньше всего обрезков.
// Пропил учитывается увеличением детали и листа на его ширину. Чистая функция, без DOM.

export function packSheets(items, opts = {}) {
  const { sheetL = 2800, sheetW = 2070, kerf = 4, trim = 10, rotate = true, offMin = 200 } = opts;
  const BW = sheetL - 2 * trim + kerf, BH = sheetW - 2 * trim + kerf;
  const sorted = items.map((it, i) => ({ ...it, i })).sort((a, b) => b.L * b.W - a.L * a.W || b.L - a.L);
  const sheets = [], unplaced = [];
  for (const it of sorted) {
    const w = it.L + kerf, h = it.W + kerf;
    const canRot = rotate && !it.grain;
    if (!(w <= BW && h <= BH) && !(canRot && h <= BW && w <= BH)) { unplaced.push(it); continue; }
    let done = false;
    for (const sh of sheets) if ((done = tryPlace(sh, it, w, h, canRot))) break;
    if (!done) {
      const sh = { free: [{ x: 0, y: 0, w: BW, h: BH }], placed: [] };
      sheets.push(sh);
      tryPlace(sh, it, w, h, canRot);
    }
  }
  const area = (sheetL * sheetW) / 1e6;
  return {
    sheets: sheets.map((sh) => {
      const used = sh.placed.reduce((a, p) => a + p.w * p.h, 0) / 1e6;
      const off = offcuts(sh.free, kerf, offMin).map((o) => ({ ...o, x: o.x + trim, y: o.y + trim }));
      return { placed: sh.placed.map((p) => ({ ...p, x: p.x + trim, y: p.y + trim })), used, util: used / area, offcuts: off };
    }),
    unplaced, sheetL, sheetW, kerf, trim,
  };
}

// Деловые остатки: из свободных мест листа жадно берём самые большие куски,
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

function tryPlace(sh, it, w, h, canRot) {
  let best = null;
  for (const fr of sh.free) {
    for (const [ww, hh, rot] of canRot ? [[w, h, false], [h, w, true]] : [[w, h, false]]) {
      if (ww > fr.w || hh > fr.h) continue;
      const score = Math.min(fr.w - ww, fr.h - hh), score2 = Math.max(fr.w - ww, fr.h - hh);
      if (!best || score < best.score || (score === best.score && score2 < best.score2)) best = { x: fr.x, y: fr.y, ww, hh, rot, score, score2 };
    }
  }
  if (!best) return false;
  const used = { x: best.x, y: best.y, w: best.ww, h: best.hh };
  sh.placed.push({ x: used.x, y: used.y, w: best.rot ? it.W : it.L, h: best.rot ? it.L : it.W, rot: best.rot, item: it });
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

// Группы для раскроя: одна группа — один материал, толщина и декор (детали из разных плит на один лист не кладутся).
export function nestGroups(parts, rules, { grain = false } = {}) {
  const groups = new Map();
  parts.forEach((p, idx) => {
    if (p.mat === 'top' || p.buy) return; // столешница покупается готовой длиной, покупные фасады — готовыми
    const k = `${p.mat}|${p.T}|${p.decor || ''}|${p.sheet || ''}`;
    if (!groups.has(k)) groups.set(k, { mat: p.mat, T: p.T, decor: p.decor, decorName: p.decorName, ...(p.sheet ? { sheet: p.sheet } : {}), items: [] });
    // длина детали всегда вдоль листа, если учитываем направление текстуры
    groups.get(k).items.push({ L: p.L, W: p.Wd, grain: grain && !!p.decor && p.mat !== 'back', part: p, n: idx + 1 });
  });
  return [...groups.values()].map((g) => ({ ...g, ...packSheets(g.items, { sheetL: rules.sheetL, sheetW: rules.sheetW, kerf: rules.kerf ?? 4, trim: rules.trim ?? 10, offMin: rules.offMin ?? 200 }) }));
}
