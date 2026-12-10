// Распознавание эскиза без облака: поиск прямых линий в выделенном виде спереди и перевод их в описание изделия.
// Чистые функции без DOM, чтобы их можно было проверять тестами.

import { newProduct } from './model.js';

// Серый канал и порог Оцу: 1 — «чернила», 0 — фон.
export function binarize(rgba, w, h) {
  const g = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const v = Math.round((0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) * a + 255 * (1 - a));
    g[i] = v; hist[v]++;
  }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = w * h - wB; if (!wF) break;
    sB += t * hist[t];
    const d = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (d > best) { best = d; thr = t; }
  }
  thr = Math.min(thr, 200); // светлые листы: тонкие серые линии тоже считаем линиями
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) bin[i] = g[i] <= thr ? 1 : 0;
  return bin;
}

// Доля «закрашенных» точек вдоль каждой строки (axis 'h') или столбца ('v') в прямоугольнике.
// band — допуск в пикселях: кривая от руки линия всё равно считается одной.
export function profile(bin, w, rect, axis, band = 2) {
  const { x, y, w: rw, h: rh } = rect;
  const along = axis === 'h' ? rw : rh, across = axis === 'h' ? rh : rw;
  const out = new Float32Array(across);
  for (let a = 0; a < across; a++) {
    let hit = 0;
    for (let s = 0; s < along; s++) {
      let on = 0;
      for (let b = -band; b <= band && !on; b++) {
        const aa = a + b;
        if (aa < 0 || aa >= across) continue;
        const px = axis === 'h' ? x + s : x + aa, py = axis === 'h' ? y + aa : y + s;
        on = bin[py * w + px];
      }
      hit += on;
    }
    out[a] = hit / along;
  }
  return out;
}

// Пики профиля: участки выше порога, слитые, если ближе minGap; возвращает центр и силу.
export function peaks(prof, minRatio, minGap) {
  const res = [];
  let start = -1;
  for (let i = 0; i <= prof.length; i++) {
    const on = i < prof.length && prof[i] >= minRatio;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      let best = start;
      for (let k = start; k < i; k++) if (prof[k] > prof[best]) best = k;
      res.push({ pos: (start + i - 1) / 2, ratio: prof[best] });
      start = -1;
    }
  }
  const merged = [];
  for (const p of res) {
    const last = merged.at(-1);
    if (last && p.pos - last.pos < minGap) { if (p.ratio > last.ratio) { last.pos = (last.pos + p.pos) / 2; last.ratio = p.ratio; } }
    else merged.push({ ...p });
  }
  return merged;
}

// Толщина штриха линии (медиана по длине): размерные и выносные линии тонкие, контур — толстый.
export function strokeWidth(bin, w, crop, axis, pos) {
  const h = bin.length / w, L = axis === 'v' ? crop.h : crop.w, vals = [];
  const ink = (x, y) => x >= 0 && y >= 0 && x < w && y < h && bin[y * w + x];
  const run = (x, y, dx, dy) => { let n = 0; while (ink(x, y)) { n++; x += dx; y += dy; } return n; };
  for (let s = 0; s < L; s += 3) {
    let best = 0;
    for (let d = -2; d <= 2; d++) {
      const p = Math.round(pos) + d;
      const x = axis === 'v' ? crop.x + p : crop.x + s, y = axis === 'v' ? crop.y + s : crop.y + p;
      if (!ink(x, y)) continue;
      best = Math.max(best, axis === 'v' ? run(x, y, 1, 0) + run(x, y, -1, 0) - 1 : run(x, y, 0, 1) + run(x, y, 0, -1) - 1);
    }
    if (best) vals.push(best);
  }
  vals.sort((a, b) => a - b);
  return vals.length ? vals[vals.length >> 1] : 0;
}

// Толщина наружного контура — мерка, с которой сравниваются остальные линии.
export function frameStroke(bin, w, crop) {
  const edge = Math.max(4, Math.min(crop.w, crop.h) * 0.03);
  const ws = [];
  for (const axis of ['v', 'h']) {
    const L = axis === 'v' ? crop.w : crop.h;
    for (const p of peaks(profile(bin, w, crop, axis), 0.6, 3)) if (p.pos <= edge || p.pos >= L - edge) ws.push(strokeWidth(bin, w, crop, axis, p.pos));
  }
  return ws.length ? Math.max(...ws) : 0;
}

// Вертикали: полная высота — перегородка, частичная — стык створок, тонкая (вдвое тоньше контура) — не учитывается.
export function detectVerticals(bin, w, crop, sens = 0.5, ref = frameStroke(bin, w, crop)) {
  const edge = Math.max(4, crop.w * 0.03);
  const prof = profile(bin, w, crop, 'v');
  return peaks(prof, sens, crop.w * 0.02)
    .filter((p) => p.pos > edge && p.pos < crop.w - edge)
    .map((p) => {
      const thin = ref && strokeWidth(bin, w, crop, 'v', p.pos) <= ref * 0.5;
      return { x: crop.x + p.pos, type: thin ? 'off' : p.ratio >= 0.85 ? 'part' : 'leaf', ratio: p.ratio };
    });
}

// Горизонтали внутри каждой секции (между перегородками).
export function detectHorizontals(bin, w, crop, verticals, mmPerPx, sens = 0.55, ref = frameStroke(bin, w, crop)) {
  const xs = [crop.x, ...verticals.filter((v) => v.type === 'part').map((v) => v.x).sort((a, b) => a - b), crop.x + crop.w];
  const lines = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const pad = Math.max(3, (xs[i + 1] - xs[i]) * 0.04);
    const x0 = Math.round(xs[i] + pad), x1 = Math.round(xs[i + 1] - pad);
    if (x1 - x0 < 6) continue;
    const rect = { x: x0, y: crop.y, w: x1 - x0, h: crop.h };
    const edge = Math.max(3, crop.h * 0.012);
    // сначала отделяем тонкие линии, потом сливаем близкие толстые (двойной контур, зазор между фасадами)
    const pk = peaks(profile(bin, w, rect, 'h'), sens, 3)
      .filter((p) => p.pos > edge && p.pos < crop.h - edge)
      .map((p) => ({ ...p, thin: !!ref && strokeWidth(bin, w, rect, 'h', p.pos) <= ref * 0.5 }));
    const thick = [];
    for (const p of pk.filter((q) => !q.thin)) {
      const last = thick.at(-1);
      if (last && p.pos - last.pos < Math.max(2, 45 / mmPerPx)) last.pos = (last.pos + p.pos) / 2; else thick.push({ ...p });
    }
    for (const p of [...thick, ...pk.filter((q) => q.thin)]) {
      lines.push({ y: crop.y + p.pos, sec: i, x0: xs[i], x1: xs[i + 1], type: p.thin ? 'off' : 'shelf', ratio: p.ratio });
    }
  }
  return classify(lines, crop, mmPerPx);
}

// Догадки о типах горизонталей: цоколь у самого низа, частые линии внизу — ящики.
export function classify(lines, crop, mmPerPx) {
  const toMm = (y) => (crop.y + crop.h - y) * mmPerPx;
  const bySec = new Map();
  for (const l of lines) { if (l.type === 'off') continue; if (!bySec.has(l.sec)) bySec.set(l.sec, []); bySec.get(l.sec).push(l); }
  for (const arr of bySec.values()) {
    arr.sort((a, b) => toMm(a.y) - toMm(b.y));
    if (arr.length && toMm(arr[0].y) >= 40 && toMm(arr[0].y) <= 160) arr[0].type = 'plinth';
    // серия близких линий снизу (шаг до 330 мм) в нижней половине — ящики; верхняя линия серии — полка
    const start = arr[0]?.type === 'plinth' ? 1 : 0;
    let base = start ? toMm(arr[0].y) : 0, run = [];
    for (let i = start; i < arr.length; i++) {
      const v = toMm(arr[i].y);
      if (v - base <= 330 && v < (crop.h * mmPerPx) / 2) { run.push(arr[i]); base = v; } else break;
    }
    if (run.length >= 2) run.slice(0, -1).forEach((l) => { l.type = 'drawer'; });
  }
  return lines;
}

// Перевод найденных линий в проект. dims: { W, H, D, kind, base: 'auto'|'plinth'|'legs'|'none' }.
export function toModel(crop, verticals, horizontals, dims) {
  const { W, H, D } = dims;
  const sx = W / crop.w, sy = H / crop.h;
  const xmm = (x) => (x - crop.x) * sx;
  const ymm = (y) => (crop.y + crop.h - y) * sy;
  const m = newProduct(dims.kind || 'wardrobe', { W, H, D, name: dims.name || 'Шкаф по эскизу' });
  if (m.type !== 'cabinet') return m;
  const t = m.rules.t;
  const parts = verticals.filter((v) => v.type === 'part').map((v) => xmm(v.x)).sort((a, b) => a - b);
  const bounds = [0, ...parts, W];
  const live = horizontals.filter((h) => h.type !== 'off');
  const plinths = live.filter((h) => h.type === 'plinth').map((h) => ymm(h.y));
  if (dims.base === 'auto' || !dims.base) {
    if (plinths.length) { m.rules.base = 'plinth'; m.rules.plinth = Math.round(Math.min(...plinths)); } else m.rules.base = 'none';
  } else {
    m.rules.base = dims.base;
    if (dims.base === 'plinth' && plinths.length) m.rules.plinth = Math.round(Math.min(...plinths));
  }
  const P = m.rules.base === 'plinth' ? m.rules.plinth : m.rules.base === 'legs' ? m.rules.legH : 0;
  const openKinds = new Set(['shelving']);
  m.sections = bounds.slice(0, -1).map((b0, i) => {
    const b1 = bounds[i + 1];
    const inSec = (h) => { const cx = xmm((h.x0 + h.x1) / 2); return cx > b0 && cx < b1; };
    const leaves = Math.min(3, 1 + verticals.filter((v) => v.type === 'leaf' && xmm(v.x) > b0 && xmm(v.x) < b1).length);
    const shelves = live.filter((h) => h.type === 'shelf' && inSec(h)).map((h) => ymm(h.y)).filter((y) => y > P + t && y < H - t).sort((a, b) => a - b);
    const drawers = live.filter((h) => h.type === 'drawer' && inSec(h)).map((h) => ymm(h.y));
    const edges = [P + t, ...shelves, H - t];
    const comps = edges.slice(0, -1).map((y0, k) => {
      const y1 = edges[k + 1];
      const nd = drawers.filter((y) => y > y0 && y < y1).length;
      const h = Math.max(60, y1 - y0);
      if (nd) return { id: `c${i}_${k}`, h, fixed: false, fill: 'drawers', drawers: nd + 1, front: 'drawer' };
      return { id: `c${i}_${k}`, h, fixed: false, fill: h > 800 ? 'rail' : 'none', drawers: 0, front: openKinds.has(dims.kind) ? 'open' : 'door' };
    });
    return { id: `s${i}`, w: Math.max(50, b1 - b0 - t), fixed: false, leaves, preset: 'custom', comps };
  });
  return m;
}
