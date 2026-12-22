// Вкладка «Детали»: большой чертёж одной детали, на котором её обрабатывают — отверстия и ряды, вырезы, пазы,
// перфорация, фигуры, свой контур, отверстия в торцах, фурнитура. Всё, что можно потянуть, можно и ввести числом справа.
// Чертёж показывает и присадку под фурнитуру (она считается сама) — теми же координатами, что у станка.
// Координаты (h, v) — «как на чертеже», см. machine.js: v растёт вверх.
import { OPS, FIGURES, PERF_SHAPES, SIDES, ANCHORS, sizeHV, opCenter, setCenter, opRings, opSize, opNote, edgePos, fromPart, mirrorOp, atSide, setRebate, nearSide } from './machine.js';
import { fitTo, resolveFit, FITS, FIT_COLORS, fitParams, fitPrims, fitOps, fitName, normHoles, newFit } from './fittings.js';
import { thickAx, sameParts } from './rules.js';
import { matName } from './export.js';
import { drillMap, slotRect } from './drill.js';
import { opsTpl } from './templates.js';
import { createOutline } from './outlineui.js';
import { parseLen } from './partops.js';
import { newId } from './model.js';

const R1 = (v) => Math.round(v * 10) / 10;
const n1 = (v) => String(R1(v)).replace('.', ',');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
// [ключ, название, подсказка, иконка]
export const PU_TOOLS = [
  ['sel', 'Выбор', 'Выбор: щёлкните по отверстию или вырезу, потяните, чтобы сдвинуть (V)', I('<path d="M6 4l12 9-6 1-3 6z"/>')],
  ['form', 'Форма', 'Форма детали: тяните точки и стороны, дуги, скругления, вырез угла (B)', I('<path d="M4 20V8h6V4h10v9a7 7 0 0 1-7 7z"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="4" r="1.6"/>')],
  ['hole', 'Отверстие', 'Отверстие: щёлкните по детали (O)', I('<circle cx="12" cy="12" r="6"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>')],
  ['row', 'Ряд', 'Ряд отверстий с шагом 32 мм (R)', I('<circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>')],
  ['edge', 'В торец', 'Отверстие в торце: щёлкните у края детали (E)', I('<path d="M4 7h9v10H4zM13 10h7M13 14h7"/>')],
  ['rect', 'Вырез', 'Прямоугольный вырез: щелчок или растянуть рамкой (C)', I('<path d="M4 4h16v16H4z"/><path d="M8 9h8v6H8z"/>')],
  ['slot', 'Прорезь', 'Продолговатый вырез (S)', I('<rect x="3" y="9" width="18" height="6" rx="3"/>')],
  ['groove', 'Паз', 'Паз во всю деталь или с остановкой (G)', I('<path d="M4 5h16v14H4zM4 10h16M4 13h16"/>')],
  ['rebate', 'Четверть', 'Четверть вдоль стороны: щёлкните у нужного края (T)', I('<path d="M4 5h16v8h-6v6H4z"/><path d="M14 13V5" stroke-dasharray="2 2"/>')],
  ['figure', 'Фигура', 'Фигурный вырез: овал, арка, сердце… (F)', I('<path d="M12 19c-5-4-8-6-8-10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 4-3 6-8 10z"/>')],
  ['poly', 'Контур', 'Свой контур: точки по щелчку, двойной щелчок замыкает (P)', I('<path d="M5 18L4 8l8-4 8 6-4 9z"/>')],
  ['perf', 'Перфорация', 'Перфорация: поле отверстий (N)', I('<g fill="currentColor" stroke="none"><circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/></g>')],
  ['fit', 'Фурнитура', 'Фурнитура из каталога: ручка, замок, заглушка… (H)', I('<path d="M4 9h16M7 9v5M17 9v5"/><circle cx="7" cy="16" r="1.5"/><circle cx="17" cy="16" r="1.5"/>')],
];
const KEYS = { v: 'sel', o: 'hole', r: 'row', e: 'edge', c: 'rect', s: 'slot', g: 'groove', f: 'figure', p: 'poly', n: 'perf', h: 'fit', b: 'form', t: 'rebate' };
const DEF = {
  hole: { t: 'hole', d: 5, depth: 12 }, row: { t: 'hole', d: 5, depth: 12, n: 6, s: 32, dir: 'v' }, edge: { t: 'edge', d: 8, depth: 30, z: 0 },
  rect: { t: 'rect', w: 200, h: 100, r: 5, depth: 0 }, slot: { t: 'slot', w: 160, h: 30, depth: 0 }, groove: { t: 'groove', dir: 'h', h: 4, depth: 8, a0: 0, a1: 0 },
  rebate: { t: 'groove', rebate: 'v0', dir: 'h', h: 10, depth: 10, a0: 0, a1: 0 },
  figure: { t: 'figure', fig: 'oval', w: 160, h: 80, depth: 0 }, poly: { t: 'poly', depth: 0 }, perf: { t: 'perf', w: 300, h: 200, d: 10, s: 32, shape: 'round', stagger: true, depth: 0 },
};

export function createPartUI({ host, side, get, commit, setSel, note, partHtml, paintHtml, show3d, catalog, patterns, nameOf = (p) => p.name }) {
  host.innerHTML = `<div class="pu"><div class="pu-tools" role="toolbar" aria-label="Обработка детали">${PU_TOOLS.map((t) => `<button class="tb-ic" data-pt="${t[0]}" title="${t[2]}" aria-label="${t[1]}">${t[3]}<span>${t[1]}</span></button>`).join('')}</div>
    <div class="pu-top"><b class="pu-name"></b><span class="pu-dim"></span><span class="seg pu-side"></span><button class="ic-btn" data-pt-act="fit" title="Показать целиком" aria-label="Показать целиком">${I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')}</button></div>
    <svg class="pu-svg" tabindex="0" aria-label="Чертёж детали"></svg><div class="pu-hint"></div><div class="pu-3d" title="Деталь в 3D: можно вращать"></div></div>`;
  const svg = host.querySelector('.pu-svg'), $ = (q) => host.querySelector(q);
  const st = { key: null, tool: 'sel', id: null, def: clone(DEF), fit: { k: 'bar', p: {}, col: FITS.bar.col }, side: {}, view: null, fitKey: '', hov: null, drag: null, live: null, draft: [], on: false, pan: false, guide: [] };
  let G = null; // геометрия текущей детали

  const part = () => { const { built, sel } = get(), P = built.parts; return (sel?.length && P.find((p) => p.key === sel[0])) || P.find((p) => p.key === st.key) || P.find((p) => !p.prism) || P[0]; };
  const opsOf = (m) => m.ops?.[st.key] || [];
  const fitsOf = (m) => (m.fit || []).filter((f) => f.key === st.key);
  const cur = () => { const { m } = get(); return opsOf(m).find((o) => o.id === st.id) || fitsOf(m).find((o) => o.id === st.id) || null; };
  const isFit = (o) => !!o && !!o.k;
  const sideOf = (p) => st.side[p.key] || (thickAx(p) === 0 && p.box[0] + p.box[3] / 2 > get().m.W / 2 ? '-' : '+');
  // правка модели: list — операции детали (или фурнитура)
  const edit = (fn) => { const key = st.key, id = st.id; commit((m) => { const o = (m.ops?.[key] || []).find((x) => x.id === id) || (m.fit || []).find((x) => x.id === id); if (o) fn(o, m); }); };
  const addOp = (o) => { const key = st.key; o.id ||= newId('o'); commit((m) => { ((m.ops ||= {})[key] ||= []).push(o); }); st.id = o.id; };
  const drop = (id) => { const key = st.key; commit((m) => { if (m.ops?.[key]) { m.ops[key] = m.ops[key].filter((o) => o.id !== id); if (!m.ops[key].length) delete m.ops[key]; } if (m.fit) m.fit = m.fit.filter((f) => f.id !== id); }); if (st.id === id) st.id = null; };

  // ---------- чертёж ----------
  const OU = createOutline({ part, get, commit, note, G: () => G, X: (h) => X(h), Y: (v) => Y(v), k: () => G.k });
  const X = (h) => G.ox + h * G.k, Y = (v) => G.oy + (G.V - v) * G.k;
  const toHV = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left - G.ox) / G.k, G.V - (e.clientY - r.top - G.oy) / G.k]; };
  const path = (pts) => `M${pts.map(([h, v]) => `${R1(X(h))} ${R1(Y(v))}`).join('L')}Z`;
  function geom(p) {
    const ax = thickAx(p), [H, V] = sizeHV(ax, p.box), W = svg.clientWidth || 800, hh = svg.clientHeight || 600, T = p.box[3 + ax];
    const id = `${p.key}|${R1(H)}|${R1(V)}|${W}|${hh}`;
    if (st.fitKey !== id) { st.fitKey = id; st.view = null; }
    if (!st.view) { const k = Math.min((W - 190 - (W > 560 ? 200 : 0)) / H, (hh - 170) / V, 6); st.view = { k, ox: (W - (W > 560 ? 200 : 0) - H * k) / 2 + 20, oy: (hh - V * k) / 2 + 4 }; }
    G = { p, ax, H, V, T, W, hh, ...st.view };
  }
  const dim = (a, b, at, vert, text, cls = '') => {
    const m = (a + b) / 2, w = String(text).length * 7 + 8;
    return vert ? `<g class="pu-dm ${cls}"><path d="M${at} ${a}V${b}M${at - 4} ${a + 4}l8 -8M${at - 4} ${b + 4}l8 -8"/><rect x="${at - w / 2}" y="${m - 8}" width="${w}" height="16" rx="3"/><text x="${at}" y="${m + 4}">${text}</text></g>`
      : `<g class="pu-dm ${cls}"><path d="M${a} ${at}H${b}M${a - 4} ${at + 4}l8 -8M${b - 4} ${at + 4}l8 -8"/><rect x="${m - w / 2}" y="${at - 8}" width="${w}" height="16" rx="3"/><text x="${m}" y="${at + 4}">${text}</text></g>`;
  };
  // операция: сквозная — белая дыра, глухая — заливка, с другой стороны — пунктир
  function opSvg(o, cls = '') {
    if (o.t === 'edge') {
      const out = [];
      for (let i = 0; i < Math.max(1, o.n | 0 || 1); i++) {
        const q = edgePos(o, G.ax, G.p.box, i); if (!q.ok) continue;
        const v = o.s[0] === 'v', far = o.s[1] === '1', u = q.u, d = +o.d || 5, L = +o.depth || 30, e = v ? (far ? G.V : 0) : far ? G.H : 0, s = far ? -1 : 1;
        const a = v ? [[u - d / 2, e], [u + d / 2, e], [u + d / 2, e + s * L], [u - d / 2, e + s * L]] : [[e, u - d / 2], [e, u + d / 2], [e + s * L, u + d / 2], [e + s * L, u - d / 2]];
        out.push(`<path d="${path(a)}" class="pu-op edge ${cls}"/>`);
      }
      return out.join('');
    }
    const blind = +o.depth > 0 && +o.depth < G.T, back = blind && (o.side || '+') !== sideOf(G.p);
    return opRings(o, G.H, G.V).map((r) => (r.c ? `<circle cx="${R1(X(r.c[0]))}" cy="${R1(Y(r.c[1]))}" r="${Math.max(1.6, R1((r.c[2] / 2) * G.k))}" class="pu-op ${blind ? 'blind' : ''} ${back ? 'back' : ''} ${cls}"/>` : `<path d="${path(r.pts)}" class="pu-op ${blind ? 'blind' : ''} ${back ? 'back' : ''} ${cls}"/>`)).join('');
  }
  function fitSvg(f, cls = '') {
    f = resolveFit(f, G.ax, G.p.box);
    const [cx, cy] = opCenter(f, G.H, G.V), pr = fitPrims(f, G.T), k = G.k, col = { steel: '#a9aeb6', nickel: '#c3c7cd', black: '#4a4d52', brass: '#c9a45c', white: '#f4f3ef' }[f.col] || '#b9bec6';
    const shape = (x) => {
      if (x.t !== 'cyl') return `<rect x="${R1(x.box[0] * k)}" y="${R1(-(x.box[1] + x.box[4]) * k)}" width="${R1(x.box[3] * k)}" height="${R1(x.box[4] * k)}" rx="1"/>`;
      if (Math.abs(x.a[0] - x.b[0]) + Math.abs(x.a[1] - x.b[1]) < 0.1) return `<circle cx="${R1(x.a[0] * k)}" cy="${R1(-x.a[1] * k)}" r="${R1(Math.max(x.r, x.r2 || 0) * k)}"/>`;
      const x0 = Math.min(x.a[0], x.b[0]), y0 = Math.min(x.a[1], x.b[1]), w = Math.abs(x.a[0] - x.b[0]) || 2 * x.r, h = Math.abs(x.a[1] - x.b[1]) || 2 * x.r, hz = Math.abs(x.a[0] - x.b[0]) > Math.abs(x.a[1] - x.b[1]);
      return `<rect x="${R1((hz ? x0 : x0 - x.r) * k)}" y="${R1(-(hz ? y0 + x.r : y0 + h) * k)}" width="${R1(w * k)}" height="${R1(h * k)}" rx="1"/>`;
    };
    return `<g class="pu-fit ${(f.side || '+') !== sideOf(G.p) ? 'back' : ''} ${cls}" transform="translate(${R1(X(cx))} ${R1(Y(cy))}) rotate(${-(+f.rot || 0)})" fill="${col}">${pr.map(shape).join('')}</g>`;
  }
  // размеры от центра операции до двух краёв, от которых она отсчитывается
  function opDims(o, cls = '') {
    if (FITS[o.k]?.edge || atSide(o)) return '';
    if (o.t === 'edge') { const q = edgePos(o, G.ax, G.p.box), v = o.s[0] === 'v', u = q.u, far = o.au === 2, z0 = far ? u : 0, z1 = far ? (v ? G.H : G.V) : u; return v ? dim(X(z0), X(z1), o.s[1] === '1' ? Y(G.V) - 22 : Y(0) + 22, false, n1(z1 - z0), cls) : dim(Y(z1), Y(z0), o.s[1] === '1' ? X(G.H) + 24 : X(0) - 24, true, n1(z1 - z0), cls); }
    const [h, v] = opCenter(o, G.H, G.V), out = [];
    const a = o.ax === 2 ? [h, G.H] : o.ax === 1 ? [G.H / 2, h] : [0, h], b = o.ay === 2 ? [v, G.V] : o.ay === 1 ? [G.V / 2, v] : [0, v];
    if (!(o.t === 'groove' && o.dir !== 'v') && Math.abs(a[1] - a[0]) > 0.05) out.push(dim(X(Math.min(...a)), X(Math.max(...a)), Y(v), false, n1(Math.abs(a[1] - a[0])), cls));
    if (!(o.t === 'groove' && o.dir === 'v') && Math.abs(b[1] - b[0]) > 0.05) out.push(dim(Y(Math.max(...b)), Y(Math.min(...b)), X(h), true, n1(Math.abs(b[1] - b[0])), cls));
    return out.join('');
  }
  const sized = (o) => ['rect', 'slot', 'figure', 'perf'].includes(o?.t);
  function handles(o) {
    if (!sized(o) || o.rot) return '';
    const [cx, cy] = opCenter(o, G.H, G.V);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => `<rect class="pu-hd" data-hd="${i}" x="${R1(X(cx + (a * o.w) / 2)) - 5}" y="${R1(Y(cy + (b * o.h) / 2)) - 5}" width="10" height="10" rx="2"/>`).join('');
  }
  function autoHoles() {
    const { m, built } = get(), list = drillMap(m, built).get(G.p.key) || [], back = fromPart(G.p, G.ax, G.p.box), out = []; let n = 0;
    const plus = SIDES[G.ax][sideOf(G.p)];
    for (const h of list) {
      if (h.own) continue;
      n++;
      if (h.len) { const [a, b, c, g] = slotRect(h, G.p), e = h.face[0] === 'E'; out.push(`<path class="pu-au ${e ? 'edge' : ''}" d="${path([[a, b], [a + c, b], [a + c, b + g], [a, b + g]].map(back))}"><title>${esc(h.note)}</title></path>`); continue; }
      const [x, y] = back([h.x, h.y]);
      if (/^E/.test(h.face)) { const d = h.d, L = h.depth === 'насквозь' ? 30 : +h.depth || 30, q = [x < 1 ? [1, 0] : x > G.H - 1 ? [-1, 0] : y < 1 ? [0, 1] : [0, -1]][0]; out.push(`<path class="pu-au edge" d="${path(q[0] ? [[x, y - d / 2], [x + q[0] * L, y - d / 2], [x + q[0] * L, y + d / 2], [x, y + d / 2]] : [[x - d / 2, y], [x - d / 2, y + q[1] * L], [x + d / 2, y + q[1] * L], [x + d / 2, y]])}"><title>${esc(h.note)} Ø${n1(h.d)}</title></path>`); continue; }
      const other = typeof h.depth === 'number' && h.side && !h.side.includes(plus.slice(0, 5)) && !/насквозь/.test(h.side) && !(h.face === 'B' && sideOf(G.p) === '-') && !(h.face === 'A' && !/сторона/.test(h.side) && h.side === plus);
      out.push(`<circle class="pu-au ${other ? 'back' : ''}" cx="${R1(X(x))}" cy="${R1(Y(y))}" r="${Math.max(1.5, R1((h.d / 2) * G.k))}"><title>${esc(h.note)} Ø${n1(h.d)}</title></circle>`);
    }
    return { svg: out.join(''), n };
  }
  // кромка по сторонам: какая сторона чертежа — какой номер в p.edges
  function edgeSides() {
    const b = fromPart(G.p, G.ax, G.p.box), { L, Wd } = G.p;
    return [[L / 2, Wd], [L / 2, 0], [0, Wd / 2], [L, Wd / 2]].map((q, i) => { const [h, v] = b(q); return { i, w: +G.p.edges[i] || 0, s: Math.abs(h) < 1 ? 'h0' : Math.abs(h - G.H) < 1 ? 'h1' : Math.abs(v) < 1 ? 'v0' : 'v1' }; });
  }
  function draw() {
    if (!st.on) return;
    const p = part(); if (!p) return;
    if (st.key !== p.key) { st.key = p.key; OU.st.i = -1; OU.st.live = null; if (!st.keep) st.id = null; st.keep = false; st.draft = []; st.live = null; }
    geom(p);
    const { m } = get(), S = SIDES[G.ax], A = ANCHORS[G.ax], c = cur();
    const base = p.face && !p.prism ? [p.face.pts, ...(p.face.holes || [])].map((r) => path(r.map(([u, v]) => (G.ax === 0 ? [v, u] : [u, v])))).join('') : path([[0, 0], [G.H, 0], [G.H, G.V], [0, G.V]]);
    const sw = (o) => (st.live?.id === o.id ? st.live : o);
    const au = p.prism ? { svg: '', n: 0 } : autoHoles();
    const eg = p.prism ? '' : p.band ? p.band.filter((b) => b.e > 0).map((b) => { const bk = fromPart(G.p, G.ax, G.p.box); return `<path class="pu-eg ${b.e >= (m.rules.edgeVisible || 2) ? 'th' : ''}" d="M${b.pts.map((q) => { const [h, v] = bk(q); return `${R1(X(h))} ${R1(Y(v))}`; }).join('L')}"><title>кромка ${n1(b.e)} мм</title></path>`; }).join('') : edgeSides().filter((e) => e.w > 0).map((e) => { const [a, b] = e.s === 'h0' ? [[0, 0], [0, G.V]] : e.s === 'h1' ? [[G.H, 0], [G.H, G.V]] : e.s === 'v0' ? [[0, 0], [G.H, 0]] : [[0, G.V], [G.H, G.V]]; return `<path class="pu-eg ${e.w >= (m.rules.edgeVisible || 2) ? 'th' : ''}" d="M${X(a[0])} ${Y(a[1])}L${X(b[0])} ${Y(b[1])}"><title>кромка ${n1(e.w)} мм</title></path>`; }).join('');
    const hit = (o) => { if (o.t === 'edge') return ''; if (isFit(o)) o = resolveFit(o, G.ax, G.p.box); const [cx, cy] = opCenter(o, G.H, G.V), [w, h] = isFit(o) ? [30, 30] : opSize(o, G.H, G.V), g = o.t === 'groove', q = Math.max(16, 0); const W = Math.max(w * G.k, q), Hh = Math.max(h * G.k, q); return `<rect class="pu-hit" data-op="${o.id}" x="${R1((g && o.dir !== 'v' ? X(0) : X(cx) - W / 2))}" y="${R1(g && o.dir === 'v' ? Y(G.V) : Y(cy) - Hh / 2)}" width="${R1(W)}" height="${R1(Hh)}"/>`; };
    const ops = opsOf(m), fits = fitsOf(m), all = [...ops, ...fits];
    const rowHit = (o) => (o.t === 'hole' && o.n > 1 ? opRings(o, G.H, G.V).map((r) => `<circle class="pu-hit" data-op="${o.id}" cx="${R1(X(r.c[0]))}" cy="${R1(Y(r.c[1]))}" r="9"/>`).join('') : o.t === 'edge' ? opSvg(o, 'pu-hit').replace(/<path/g, `<path data-op="${o.id}"`) : hit(o));
    svg.innerHTML = `<path class="pu-body" fill="${esc(p.color || '#eee')}" fill-rule="evenodd" d="${base}"/>${eg}${au.svg}
      ${ops.map(sw).map((o) => opSvg(o, o.id === st.id ? 'on' : '')).join('')}${fits.map(sw).map((f) => fitOps(f, G.ax, p.box, G.T).map((o) => opSvg(o, f.id === st.id ? 'on' : '')).join('') + fitSvg(f, f.id === st.id ? 'on' : '')).join('')}
      ${dim(X(0), X(G.H), Y(0) + 46, false, n1(G.H), 'big')}${dim(Y(G.V), Y(0), X(0) - 50, true, n1(G.V), 'big')}
      <g class="pu-sd"><text x="${X(G.H / 2)}" y="${Y(G.V) - 34}">${A.v[2]}</text><text x="${X(G.H / 2)}" y="${Y(0) + 74}">${A.v[0]}</text><text x="${X(0) - 74}" y="${Y(G.V / 2)}" transform="rotate(-90 ${X(0) - 74} ${Y(G.V / 2)})">${A.h[0]}</text><text x="${X(G.H) + 40}" y="${Y(G.V / 2)}" transform="rotate(90 ${X(G.H) + 40} ${Y(G.V / 2)})">${A.h[2]}</text></g>
      ${all.map(rowHit).join('')}${c ? opDims(sw(c)) + handles(sw(c)) : ''}${st.tool === 'form' && !p.prism ? `<g class="po">${OU.svg()}</g>` : ''}<g class="pu-over"></g>`;
    host.querySelector('.pu').dataset.tool = st.tool;
    $('.pu-name').textContent = p.label || nameOf(p);
    $('.pu-dim').textContent = `${n1(p.L)} × ${n1(p.Wd)} × ${n1(p.T)}`;
    $('.pu-side').innerHTML = p.prism ? '' : ['+', '-'].map((s) => `<button data-pt-side="${s}" aria-pressed="${sideOf(p) === s}" class="${sideOf(p) === s ? 'on' : ''}" title="С какой стороны сверлить и фрезеровать">${S[s]}</button>`).join('');
    host.querySelectorAll('[data-pt]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.pt === st.tool); b.disabled = !!p.prism && b.dataset.pt !== 'sel'; });
    st.au = au.n;
    over(); hint();
  }
  // то, что меняется под курсором: будущая операция, её отступы, линии совпадения
  function over() {
    const g = svg.querySelector('.pu-over'); if (!g) return;
    let out = '';
    for (const [ax, v] of st.guide) out += ax ? `<path class="pu-gd" d="M${X(0) - 20} ${Y(v)}H${X(G.H) + 20}"/>` : `<path class="pu-gd" d="M${X(v)} ${Y(0) + 20}V${Y(G.V) - 20}"/>`;
    const o = st.hov && ghost(st.hov);
    if (o) out += (isFit(o) ? fitSvg(o, 'ghost') : opSvg(o, 'ghost')) + opDims(o, 'ghost');
    if (st.tool === 'poly' && (st.draft.length || st.hov)) { const P = [...st.draft, ...(st.hov ? [st.hov] : [])]; out += `<path class="pu-dr" d="M${P.map(([h, v]) => `${X(h)} ${Y(v)}`).join('L')}"/>${st.draft.map(([h, v]) => `<circle class="pu-dp" cx="${X(h)}" cy="${Y(v)}" r="4"/>`).join('')}`; if (st.draft.length && st.hov) { const a = st.draft[st.draft.length - 1], l = Math.hypot(st.hov[0] - a[0], st.hov[1] - a[1]); out += `<text class="pu-ln" x="${(X(a[0]) + X(st.hov[0])) / 2 + 8}" y="${(Y(a[1]) + Y(st.hov[1])) / 2 - 6}">${n1(l)}</text>`; } }
    g.innerHTML = out;
  }
  // операция, которая появится в точке at
  function ghost(at, size) {
    const T = st.tool, sd = sideOf(G.p);
    if (T === 'sel' || T === 'poly' || T === 'form') return null;
    if (T === 'edge') {
      const d = [at[0], G.H - at[0], at[1], G.V - at[1]], i = d.indexOf(Math.min(...d)), s = ['h0', 'h1', 'v0', 'v1'][i], len = i < 2 ? G.V : G.H, u = i < 2 ? at[1] : at[0];
      if (u < 0 || u > len) return null;
      const o = clone(st.def.edge); o.d = Math.min(o.d, G.T - 4);
      return { ...o, s, au: u > len / 2 ? 2 : 0, u: R1(u > len / 2 ? len - u : u) };
    }
    if (!size && (at[0] < 0 || at[1] < 0 || at[0] > G.H || at[1] > G.V)) return null;
    const base = T === 'fit' ? newFit(st.fit.k, st.key, { p: { ...st.fit.p }, col: st.fit.col, rot: st.fit.rot || 0 }) : { ...clone(st.def[T]), ...(size || {}) };
    const o = { ...base, ax: at[0] > G.H / 2 + 0.5 ? 2 : Math.abs(at[0] - G.H / 2) <= 0.5 ? 1 : 0, ay: at[1] > G.V / 2 + 0.5 ? 2 : Math.abs(at[1] - G.V / 2) <= 0.5 ? 1 : 0, side: sd };
    if (o.depth >= G.T) o.depth = 0;
    if (T === 'row') { const len = o.dir === 'h' ? G.H - at[0] : G.V - at[1]; o.n = Math.max(1, Math.min(o.n, Math.floor(len / (o.s || 32) + 1e-6) + 1)); }
    if (T === 'rebate') setRebate(o, nearSide(at[0], at[1], G.H, G.V));
    return (isFit(o) ? fitTo : setCenter)(o, at[0], at[1], G.H, G.V);
  }
  function hint() {
    const T = st.tool, q = { sel: st.id ? 'Потяните, чтобы сдвинуть; точные числа — справа. Ctrl+D — копия, Delete — удалить.' : 'Щёлкните по отверстию или вырезу — или выберите инструмент слева.', hole: 'Щёлкните, где сверлить. Диаметр и глубина — справа.', row: 'Щёлкните, где первое отверстие. Шаг и число — справа.', edge: 'Щёлкните у края детали — отверстие будет в торце.', rect: 'Щёлкните или растяните рамку.', slot: 'Щёлкните или растяните рамку.', groove: 'Щёлкните, где середина паза.', rebate: 'Щёлкните у стороны, вдоль которой нужна четверть.', form: 'Тяните точку или сторону. Двойной щелчок по стороне — новая точка, Delete — убрать. Точные числа — справа.', figure: 'Щёлкните или растяните рамку.', poly: st.draft.length ? 'Двойной щелчок или Enter — замкнуть, Esc — отменить.' : 'Ставьте точки контура щелчками.', perf: 'Щёлкните или растяните рамку поля.', fit: `Щёлкните, где поставить: ${FITS[st.fit.k].name.toLowerCase()}.` }[T];
    $('.pu-hint').textContent = G?.p.prism ? 'Гнутая или круглая деталь: её контур задаёт изделие, обработка здесь недоступна.' : q;
  }
  // прилипание: центры других операций, середина детали, целые миллиметры
  function snap([h, v], skip, free) {
    st.guide = [];
    if (free) return [R1(h), R1(v)];
    const { m } = get(), thr = 7 / G.k, C = [[G.H / 2, G.V / 2]];
    for (const o of [...opsOf(m), ...fitsOf(m)]) if (o.id !== skip && o.t !== 'edge') for (const r of o.t === 'hole' ? opRings(o, G.H, G.V).map((q) => q.c) : [opCenter(o, G.H, G.V)]) C.push(r);
    const near = (x, i) => { let b = null; for (const c of C) if (Math.abs(c[i] - x) < thr && (b == null || Math.abs(c[i] - x) < Math.abs(b - x))) b = c[i]; if (b != null) { st.guide.push([i, b]); return b; } return Math.round(x); };
    return [near(h, 0), near(v, 1)];
  }

  // ---------- мышь ----------
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, V = st.view, k = Math.min(30, Math.max(0.05, V.k * Math.exp(-e.deltaY * 0.0015))), f = k / V.k; st.view = { k, ox: x - (x - V.ox) * f, oy: y - (y - V.oy) * f }; draw(); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => {
    if (!G) return;
    svg.focus({ preventScroll: true }); svg.setPointerCapture(e.pointerId);
    if (e.button === 1 || e.button === 2 || st.pan) { st.drag = { pan: 1, x: e.clientX, y: e.clientY, v: { ...st.view } }; return; }
    if (G.p.prism) return;
    const at = toHV(e), hd = e.target.closest('[data-hd]'), op = e.target.closest('[data-op]');
    if (hd) { const o = clone(cur()); st.drag = { hd: +hd.dataset.hd, o, c: opCenter(o, G.H, G.V) }; return; }
    if (st.tool === 'sel') {
      if (!op) { st.id = null; st.drag = { pan: 1, x: e.clientX, y: e.clientY, v: { ...st.view } }; draw(); side.render(); return; }
      if (st.id !== op.dataset.op) { st.id = op.dataset.op; draw(); side.render(); }
      const o = clone(cur()); st.drag = { o, at, c: o.t === 'edge' ? null : opCenter(o, G.H, G.V), moved: false }; return;
    }
    if (st.tool === 'form') { const d = OU.down(e, at); if (d) { st.drag = d; draw(); side.render(); } else { OU.st.i = -1; st.drag = { pan: 1, x: e.clientX, y: e.clientY, v: { ...st.view } }; draw(); side.render(); } return; }
    const s = snap(at, null, e.altKey);
    if (st.tool === 'poly') { const a = st.draft[0]; if (a && st.draft.length > 2 && Math.hypot(s[0] - a[0], s[1] - a[1]) * G.k < 9) return closePoly(); st.draft.push(s); over(); hint(); return; }
    st.drag = { put: s, sz: ['rect', 'slot', 'figure', 'perf'].includes(st.tool) };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!G) return;
    const d = st.drag, at = toHV(e);
    if (d?.pan) { st.view = { ...d.v, ox: d.v.ox + e.clientX - d.x, oy: d.v.oy + e.clientY - d.y }; draw(); return; }
    if (d?.out) { if (!d.moved && Math.hypot(at[0] - d.at[0], at[1] - d.at[1]) * G.k < 3) return; d.moved = true; OU.moveTo(d, at, e); draw(); return; }
    if (d?.hd != null) { // угол тянут — противоположный на месте
      const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][d.hd], fx = d.c[0] - (a * d.o.w) / 2, fy = d.c[1] - (b * d.o.h) / 2, p = snap(at, d.o.id, e.altKey);
      const w = Math.max(3, (p[0] - fx) * a), h = Math.max(3, (p[1] - fy) * b);
      st.live = setCenter({ ...d.o, w: R1(w), h: R1(h) }, fx + (a * w) / 2, fy + (b * h) / 2, G.H, G.V); draw(); return;
    }
    if (d?.o) {
      if (!d.moved && Math.hypot(at[0] - d.at[0], at[1] - d.at[1]) * G.k < 3) return;
      d.moved = true;
      if (d.o.t === 'edge') { const v = d.o.s[0] === 'v', len = v ? G.H : G.V, u = Math.min(len, Math.max(0, Math.round(edgePos(d.o, G.ax, G.p.box).u + (v ? at[0] - d.at[0] : at[1] - d.at[1])))); st.live = { ...d.o, u: R1(d.o.au === 2 ? len - u : d.o.au === 1 ? u - len / 2 : u) }; }
      else { const p = snap([d.c[0] + at[0] - d.at[0], d.c[1] + at[1] - d.at[1]], d.o.id, e.altKey); if (e.shiftKey) { if (Math.abs(at[0] - d.at[0]) > Math.abs(at[1] - d.at[1])) p[1] = d.c[1]; else p[0] = d.c[0]; } st.live = (isFit(d.o) ? fitTo : setCenter)({ ...d.o }, p[0], p[1], G.H, G.V); }
      draw(); return;
    }
    if (d?.put && d.sz) { const p = snap(at, null, e.altKey), w = Math.abs(p[0] - d.put[0]), h = Math.abs(p[1] - d.put[1]); if (w * G.k > 6 && h * G.k > 6) { d.box = { c: [(p[0] + d.put[0]) / 2, (p[1] + d.put[1]) / 2], w: R1(w), h: R1(h) }; const g = svg.querySelector('.pu-over'), o = ghost(d.box.c, { w: d.box.w, h: d.box.h }); g.innerHTML = opSvg(o, 'ghost') + dim(X(d.box.c[0] - w / 2), X(d.box.c[0] + w / 2), Y(d.box.c[1] + h / 2) - 14, false, n1(w)) + dim(Y(d.box.c[1] + h / 2), Y(d.box.c[1] - h / 2), X(d.box.c[0] - w / 2) - 16, true, n1(h)); } return; }
    if (st.tool !== 'sel') { st.hov = snap(at, null, e.altKey); over(); }
  });
  svg.addEventListener('pointerup', () => {
    const d = st.drag; st.drag = null; st.guide = [];
    if (!d || d.pan) return;
    if (d.out) { if (!OU.up(d)) draw(); side.render(); return; }
    if (d.o) { const L = st.live; st.live = null; if (L) edit((o) => Object.assign(o, L)); else draw(); return; }
    if (d.put) { const o = d.box ? ghost(d.box.c, { w: d.box.w, h: d.box.h }) : ghost(d.put); if (o) place(o); }
  });
  svg.addEventListener('pointerleave', () => { st.hov = null; st.guide = []; if (G) over(); });
  svg.addEventListener('dblclick', (e) => { const sg = st.tool === 'form' && e.target.closest('[data-po-seg]'); if (sg) { e.preventDefault(); OU.insert(+sg.dataset.poSeg, toHV(e)); draw(); side.render(); return; } if (st.tool === 'poly') { e.preventDefault(); st.draft.pop(); closePoly(); } });
  function place(o) {
    if (isFit(o)) { o.id = newId('f'); commit((m) => { (m.fit ||= []).push(o); }); st.id = o.id; } else addOp(o);
    st.hov = null; draw(); side.render();
  }
  function closePoly() {
    const P = st.draft; st.draft = [];
    if (P.length < 3) { note('Нужно хотя бы три точки.'); draw(); return; }
    const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    place(setCenter({ ...clone(st.def.poly), t: 'poly', side: sideOf(G.p), ax: cx > G.H / 2 ? 2 : 0, ay: cy > G.V / 2 ? 2 : 0, pts: P.map(([x, y]) => [R1(x - cx), R1(y - cy)]) }, cx, cy, G.H, G.V));
  }
  host.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pt]'), s = e.target.closest('[data-pt-side]');
    if (t) setTool(t.dataset.pt);
    if (s) { st.side[st.key] = s.dataset.ptSide; draw(); side.render(); }
    if (e.target.closest('[data-pt-act="fit"]')) { st.view = null; draw(); }
  });
  function setTool(t) { st.tool = t; st.draft = []; st.hov = null; if (t !== 'sel') st.id = null; draw(); side.render(); }

  // ---------- правая панель ----------
  const num = (l, k, v, at, extra = '') => `<label class="ins-v ed"><span>${l}</span><input type="text" inputmode="decimal" autocomplete="off" ${at}="${k}" value="${v === '' || v == null ? '' : n1(+v)}" ${extra}></label>`;
  const pick = (l, k, v, at, opts) => `<label class="ins-v ed"><span>${l}</span><select ${at}="${k}">${Object.entries(opts).map(([q, n]) => `<option value="${q}" ${String(v) === q ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  // поля операции o; at — data-po (выбранная) или data-pd (настройки инструмента); place — показывать ли место
  function fields(o, at, place) {
    const A = ANCHORS[G.ax], t = o.t, f = [];
    if (isFit(o)) {
      const F = FITS[o.k], pr = fitParams(o);
      for (const [k, d] of Object.entries(F.ps || {})) f.push(d.opts ? pick(d.label, `p.${k}`, pr[k], at, d.opts) : num(d.label, `p.${k}`, pr[k], at));
      if (o.k === 'own' && pr.hl) for (let i = f.length; i--;) if (/"p\.(n|hd|hz)"/.test(f[i])) f.splice(i, 1);
      if (!F.noCol) f.push(pick('Цвет', 'col', o.col || F.col, at, FIT_COLORS));
      if (!F.edge) f.push(num('Поворот, °', 'rot', o.rot || 0, at));
    } else {
      if (['hole', 'edge', 'perf'].includes(t)) f.push(num('Диаметр', 'd', o.d, at));
      if (['rect', 'slot', 'figure', 'perf'].includes(t)) f.push(num('Ширина', 'w', o.w, at), num('Высота', 'h', o.h, at));
      const rb = atSide(o);
      if (rb) f.push(pick('Вдоль стороны', 'rebate', o.rebate, at, { v1: A.v[2], v0: A.v[0], h0: A.h[0], h1: A.h[2] }));
      if (t === 'groove') f.push(num(rb ? 'Ширина' : 'Ширина паза', 'h', o.h, at));
      if (t === 'rect') f.push(num('Радиус углов', 'r', o.r || 0, at));
      if (t === 'figure') f.push(pick('Фигура', 'fig', o.fig, at, FIGURES));
      if (t === 'perf') f.push(pick('Форма', 'shape', o.shape || 'round', at, PERF_SHAPES), num('Шаг', 's', o.s, at), ...(o.shape === 'slot' ? [num('Длина щели', 'len', o.len || 40, at)] : []), pick('Ряды', 'stagger', o.stagger ? 1 : 0, at, { 1: 'со сдвигом', 0: 'ровно' }));
      f.push(num(t === 'edge' ? 'Глубина' : 'Глубина', 'depth', +o.depth > 0 ? o.depth : '', at, 'placeholder="насквозь"'));
      if (t === 'hole') f.push(num('Зенковка, Ø', 'cs', o.cs || '', at, 'placeholder="нет"'));
      if (t === 'groove') f.push(rb ? '' : pick('Направление', 'dir', o.dir === 'v' ? 'v' : 'h', at, { h: 'по ширине', v: 'по высоте' }), num(`Не доходит: ${o.dir === 'v' ? A.v[0] : A.h[0]}`, 'a0', o.a0 || 0, at), num(`Не доходит: ${o.dir === 'v' ? A.v[2] : A.h[2]}`, 'a1', o.a1 || 0, at));
      if (t === 'hole' || t === 'edge') { f.push(num('Сколько в ряд', 'n', o.n || 1, at)); if (o.n > 1) { f.push(num('Шаг', t === 'edge' ? 's2' : 's', (t === 'edge' ? o.s2 : o.s) || 32, at)); if (t === 'hole') f.push(pick('Ряд идёт', 'dir', o.dir === 'v' ? 'v' : 'h', at, { v: 'вверх', h: 'вправо' })); } }
      if (t === 'edge') f.push(num('От середины толщины', 'z', o.z || 0, at));
      if (['rect', 'slot', 'figure', 'poly', 'perf'].includes(t)) f.push(num('Поворот, °', 'rot', o.rot || 0, at));
    }
    let pos = '';
    if (place && t === 'edge') { const v = o.s[0] === 'v'; pos = `<div class="pu-pos">${num('Отступ', 'u', o.u, at)}${pick('Откуда', 'au', o.au || 0, at, { ...(v ? A.h : A.v) })}</div>`; }
    else if (place) {
      const row = (ax, k, on) => (on ? `<div class="pu-pos">${num(k === 'x' ? 'По горизонтали' : 'По вертикали', k, o[k] || 0, at)}${pick('Откуда', `a${k}`, o[`a${k}`] || 0, at, { ...ax })}</div>` : '');
      pos = FITS[o.k]?.edge ? '' : atSide(o) ? '' : row(A.h, 'x', !(t === 'groove' && o.dir !== 'v')) + row(A.v, 'y', !(t === 'groove' && o.dir === 'v')) + '';
      pos += (+o.depth > 0 || isFit(o) || o.cs > 0 ? `<div class="pu-pos one">${pick('Сторона', 'side', o.side || '+', at, SIDES[G.ax])}</div>` : '');
    }
    return `${o.k === 'own' && place ? `<label class="ins-v ed"><span>Название</span><input type="text" maxlength="60" ${at}="name" value="${esc(o.name || '')}" placeholder="Своя фурнитура"></label>` : ''}${pos}<div class="ins-grid2 pu-f">${f.join('')}</div>${o.k === 'own' ? ownHolesHtml(o, at) : ''}`;
  }
  // «Своя фурнитура»: каждое отверстие отдельно — место от середины изделия, диаметр, глубина
  function ownHolesHtml(o, at) {
    const hl = fitParams(o).hl, c = (i, j, l) => `<input type="text" inputmode="decimal" aria-label="${l} ${i + 1}" ${at}="hl.${i}.${j}" value="${hl[i][j]}">`;
    if (!hl) return `<button data-pu="hl" data-at="${at}" title="Задать место, диаметр и глубину каждого отверстия">Своя схема отверстий…</button>`;
    return `<div class="pu-hl"><div class="pu-hlh"><span>Вдоль</span><span>Поперёк</span><span>Ø</span><span>Глубина</span><span></span></div>${hl.map((h, i) => `<div>${c(i, 0, 'Вдоль, отверстие')}${c(i, 1, 'Поперёк, отверстие')}${c(i, 2, 'Диаметр, отверстие')}${c(i, 3, 'Глубина, отверстие')}<button class="x" data-pu="hlx" data-at="${at}" data-i="${i}" aria-label="Удалить отверстие" title="Удалить отверстие">×</button></div>`).join('')}</div>
      <p class="hint">Миллиметры от середины изделия. Глубина 0 — насквозь.</p><div class="row2"><button data-pu="hla" data-at="${at}">Добавить отверстие</button><button data-pu="hl0" data-at="${at}">Обычный ряд</button></div>`;
  }
  const PRESETS = [[5, 12, 'Полкодержатель'], [8, 12, 'Шкант'], [15, 13, 'Эксцентрик'], [35, 12, 'Чашка петли'], [60, 0, 'Кабель-канал'], [68, 0, 'Розетка']];
  const CUTS = [[560, 490, 6, 'Варочная 60 см'], [560, 480, 15, 'Мойка'], [300, 60, 5, 'Решётка вытяжки'], [200, 80, 5, 'Вывод труб']];
  function specsHtml() {
    const p = part(); if (!p) return '';
    if (!G || G.p.key !== p.key) { st.key = p.key; geom(p); }
    const { m, built } = get(), same = sameParts(built.parts, p), c = cur(), ops = opsOf(m), fits = fitsOf(m), F = c && isFit(c);
    let body = '';
    if (p.prism) body = '<p class="hint">Контур этой детали задаёт само изделие (гнутая или круглая).</p>';
    else if (c) {
      const tw = twin(p);
      body = `<section class="blk pu-cur"><h3>${esc(F ? FITS[c.k].name : c.t === 'edge' ? 'Отверстие в торце' : c.n > 1 ? 'Ряд отверстий' : atSide(c) ? 'Четверть' : OPS[c.t].name)}</h3>${fields(c, 'data-po', true)}
        <div class="row2"><button data-pu="copy">Копия рядом</button><button data-pu="mir" title="Такая же — с другой стороны от середины детали">Симметрично</button></div>
        ${same.length > 1 || tw ? `<div class="row2">${same.length > 1 ? `<button data-pu="same">На такие же (${same.length - 1})</button>` : ''}${tw ? `<button data-pu="twin" title="${esc(tw.label || tw.name)}">На парную деталь</button>` : ''}</div>` : ''}
        <div class="row2"><button class="danger" data-pu="del">Удалить</button><button data-pu="none">Готово</button></div></section>`;
    } else if (st.tool === 'fit') body = `<section class="blk pu-cur"><h3>${esc(FITS[st.fit.k].name)}</h3><p class="hint">Щёлкните по детали — фурнитура встанет туда вместе со своими отверстиями.</p>${fields({ ...st.fit }, 'data-pd', false)}<div class="row2"><button data-pu="cat">Выбрать в каталоге…</button></div></section>`;
    else if (st.tool === 'form') body = OU.html();
    else if (st.tool !== 'sel') { const o = st.def[st.tool]; body = `<section class="blk pu-cur"><h3>${PU_TOOLS.find((t) => t[0] === st.tool)[1]}</h3>${st.tool === 'hole' ? `<div class="chips">${PRESETS.map(([d, dep, n], i) => `<button data-pu="pre" data-i="${i}" class="${o.d === d && (o.depth || 0) === dep ? 'on' : ''}" title="Ø${d}${dep ? `, глубина ${dep}` : ', насквозь'}">${n}</button>`).join('')}</div>` : ''}${st.tool === 'rect' ? `<div class="chips">${CUTS.map(([w, h, , n], i) => `<button data-pu="cut" data-i="${i}" class="${o.w === w && o.h === h ? 'on' : ''}" title="${w} × ${h} мм">${n}</button>`).join('')}</div><p class="hint">Размеры типовые: сверьте с шаблоном своего прибора.</p>` : ''}${fields(o, 'data-pd', false)}</section>`; }
    const li = (o, n) => `<li class="${o.id === st.id ? 'on' : ''}"><button data-pu="pick" data-id="${o.id}">${esc(n)}</button><button class="x" data-pu="rm" data-id="${o.id}" aria-label="Удалить" title="Удалить">×</button></li>`;
    return `<section class="blk pick"><h3>${esc(p.label || nameOf(p))}</h3><p class="hint">${n1(p.L)} × ${n1(p.Wd)} × ${n1(p.T)} мм · ${esc(matName(p))}${same.length > 1 ? ` · ${same.length} шт` : ''}</p></section>${body}
      ${p.prism ? '' : `<section class="blk"><h3>Обработка</h3>${ops.length + fits.length ? `<ul class="pu-list">${ops.map((o) => li(o, opNote(o))).join('')}${fits.map((f) => li(f, fitName(f))).join('')}</ul>` : '<p class="hint">Своей обработки пока нет: выберите инструмент слева от чертежа.</p>'}
      <div class="row2 pu-pat">${ops.length + fits.length ? `${twin(p) ? '<button data-pu="twall" title="Повторить все отверстия, вырезы и фурнитуру на парной детали">Всё на парную</button>' : ''}<button data-pu="psave" title="Сохранить все отверстия и вырезы этой детали как шаблон">Сохранить присадку</button>` : ''}<button data-pu="pload" title="Поставить сохранённую присадку на эту деталь">Из сохранённых…</button></div>
      ${st.au ? `<p class="hint">Присадка под фурнитуру изделия: ${st.au} отв. — считается сама и меняется вместе с ней.</p>` : ''}</section>`}
      <details class="more" data-open="pu-size" ${side.isOpen('pu-size') ? 'open' : ''}><summary>Размеры, место и кромка</summary><div class="more-in">${partHtml(p)}</div></details>
      <details class="more" data-open="pu-paint" ${side.isOpen('pu-paint') ? 'open' : ''}><summary>Материал и цвет</summary><div class="more-in">${side.isOpen('pu-paint') ? paintHtml(p) : ''}</div></details>`;
  }
  // парная деталь: левый ↔ правый бок (изделия или ящика)
  function twin(p) {
    const sw = (k) => (/side-l$/.test(k) ? k.replace(/side-l$/, 'side-r') : /side-r$/.test(k) ? k.replace(/side-r$/, 'side-l') : k === 'leg-l' ? 'leg-r' : k === 'leg-r' ? 'leg-l' : null), k = sw(p.key);
    return (k && get().built.parts.find((q) => q.key === k)) || null;
  }
  function setField(o, k, raw, apply) {
    if (k === 'name') { apply((q) => { const t = raw.trim().slice(0, 60); if (t) q.name = t; else delete q.name; }); return; }
    if (k.startsWith('hl.')) { const [, i, j] = k.split('.'), v = raw.trim() === '' ? 0 : parseLen(raw); if (v == null) { note('Не понял число.'); side.render(); return; } const hl = fitParams(o).hl.map((h) => [...h]); hl[i][j] = v; apply((q) => { (q.p ||= {}).hl = normHoles(hl); }); return; }
    const nums = !['rebate', 'fig', 'shape', 'dir', 'side', 'col'].includes(k) && !(k.startsWith('p.') && FITS[o.k]?.ps?.[k.slice(2)]?.opts);
    let v = raw;
    if (nums) { v = raw.trim() === '' || /^нас|^thr/i.test(raw) ? 0 : parseLen(raw); if (v == null) { note('Не понял число.'); side.render(); return; } }
    if (['ax', 'ay', 'au'].includes(k)) v = +raw;
    if (['d', 'w', 'h', 's', 'len'].includes(k) && !(v > 0.4) && !(k === 's' && v < 0)) { note('Размер должен быть больше нуля.'); side.render(); return; }
    if (k === 'n') v = Math.max(1, Math.min(200, Math.round(v)));
    if (k === 'depth' && v >= G.T && o.t !== 'edge') { v = 0; note('Глубина не меньше толщины детали — отверстие стало сквозным.'); }
    if (k === 'stagger') v = !!v;
    apply((q) => {
      if (k.startsWith('p.')) { (q.p ||= {})[k.slice(2)] = v; return; }
      // «откуда» меняет только отсчёт — сама операция остаётся на месте
      if ((k === 'ax' || k === 'ay') && q.x != null) { const c = opCenter(q, G.H, G.V); q[k] = v; setCenter(q, c[0], c[1], G.H, G.V); return; }
      if (k === 'au') { const u = edgePos(q, G.ax, G.p.box).u, len = q.s[0] === 'v' ? G.H : G.V; q.au = v; q.u = R1(v === 2 ? len - u : v === 1 ? u - len / 2 : u); return; }
      if (k === 'rebate') { setRebate(q, v); return; }
      if (k === 'cs') { if (v > q.d) q.cs = v; else { delete q.cs; if (v > 0) note('Зенковка должна быть шире отверстия.'); } return; }
      if (k === 'dir' && q.t === 'groove') { [q.x, q.y] = [q.y, q.x]; [q.ax, q.ay] = [q.ay, q.ax]; }
      q[k] = v;
    });
  }
  function specsChange(t) {
    if (t.dataset.ou) { const r = OU.change(t); draw(); side.render(); return !!r; }
    if (t.dataset.po) { const o = cur(); if (o) setField(o, t.dataset.po, t.value, (fn) => edit(fn)); return true; }
    if (t.dataset.pd) { const o = st.tool === 'fit' ? st.fit : st.def[st.tool]; setField(o, t.dataset.pd, t.value, (fn) => fn(o)); side.render(); return true; }
    return false;
  }
  // схема отверстий своей фурнитуры: у выбранной — через отмену, у инструмента — просто настройка
  function holeList(b, fn) { const o = b.dataset.at === 'data-pd' ? st.fit : cur(); if (!o) return; const hl = normHoles(fn(fitParams(o).hl || [], o)), set = (q) => { q.p = { ...q.p }; if (hl.length) q.p.hl = hl; else delete q.p.hl; }; if (o === st.fit) set(o); else edit(set); }
  const act = {
    pick: (b) => { st.tool = 'sel'; st.id = b.dataset.id; }, none: () => { st.id = null; }, rm: (b) => drop(b.dataset.id), del: () => drop(st.id), cat: () => catalog(),
    pre: (b) => { const [d, dep] = PRESETS[+b.dataset.i]; Object.assign(st.def.hole, { d, depth: dep }); },
    cut: (b) => { const [w, h, r] = CUTS[+b.dataset.i]; Object.assign(st.def.rect, { w, h, r, depth: 0 }); },
    hl: (b) => holeList(b, (hl, o) => { const p = fitParams(o); return fitOps({ ...o, rot: 0, p: { ...o.p, cut: 0, hl: undefined } }, G.ax, G.p.box, G.T).map((h) => [h.x, h.y, h.d, h.depth || 0]).map(([x, y, d, z], i, A) => [R1(x - (A[0][0] + A[A.length - 1][0]) / 2), R1(y - (A[0][1] + A[A.length - 1][1]) / 2), d, z]).concat(p.n ? [] : [[0, 0, p.hd, p.hz]]); }),
    hla: (b) => holeList(b, (hl) => { const l = hl[hl.length - 1] || [0, 0, 4, 12]; return [...hl, [l[0] + 32, l[1], l[2], l[3]]]; }), hlx: (b) => holeList(b, (hl) => hl.filter((_, i) => i !== +b.dataset.i)), hl0: (b) => holeList(b, () => []),
    twall: () => { const q = twin(part()), { m } = get(); spread([...opsOf(m), ...fitsOf(m)].map((c) => [q.key, flipSide(clone(c))])); note('Вся обработка повторена на парной детали.'); },
    psave: () => { const { m } = get(), t = opsTpl(m, st.key, part()); if (t) patterns.save(t, `Присадка: ${nameOf(part())}`); }, pload: () => patterns.open(),
    copy: () => dup((c) => { if (c.t === 'edge') { c.u = R1(c.u + 32); return c; } const [h, v] = opCenter(c, G.H, G.V), [w, hh] = isFit(c) ? [32, 32] : opSize(c, G.H, G.V), hz = c.t === 'groove' ? c.dir === 'v' : true, s = Math.max(32, Math.round((hz ? w : hh) + 10)), k = (hz ? h : v) + s < (hz ? G.H : G.V) ? s : -s; return setCenter(c, h + (hz ? k : 0), v + (hz ? 0 : k), G.H, G.V); }),
    mir: () => dup((c) => { const q = mirrorOp(c, c.t === 'groove' && c.dir !== 'v' ? 'v' : 'h'); if (q.p?.hl) q.p = { ...q.p, hl: q.p.hl.map(([x, ...h]) => [-x, ...h]) }; return q; }),
    same: () => { const { built } = get(), o = cur(), p = part(), to = sameParts(built.parts, p).filter((q) => q.key !== p.key).map((q) => q.key); spread(to.map((k) => [k, clone(o)])); note('Повторено на такие же детали.'); },
    twin: () => { const o = flipSide(clone(cur())), q = twin(part()); spread([[q.key, o]]); note('Повторено на парную деталь.'); },
  };
  const flipSide = (o) => { if (o.t !== 'edge') o.side = (o.side || '+') === '-' ? '+' : '-'; else if (o.z) o.z = -o.z; return o; };
  function dup(fn) { const o = fn(clone(cur())); if (isFit(o)) { o.id = newId('f'); commit((m) => { m.fit.push(o); }); st.id = o.id; } else { delete o.id; addOp(o); } }
  function spread(list) { commit((m) => { for (const [k, o] of list) { if (isFit(o)) (m.fit ||= []).push({ ...o, id: newId('f'), key: k }); else ((m.ops ||= {})[k] ||= []).push({ ...o, id: newId('o') }); } }); }
  function specsClick(b) { if (!b.dataset.pu) { if (!OU.click(b)) return false; draw(); side.render(); return true; } const f = act[b.dataset.pu]; if (!f) return false; f(b); draw(); side.render(); return true; }
  function key(e) {
    if (!st.on || e.target.closest?.('input,select,textarea')) return false;
    const c = cur(), mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyD' && c) { act.copy(); draw(); side.render(); return true; }
    if (mod || e.altKey) return false;
    if (e.key === 'Escape') { if (st.draft.length) { st.draft = []; draw(); } else if (st.id) { st.id = null; draw(); side.render(); } else if (st.tool === 'form' && OU.st.i >= 0) { OU.st.i = -1; draw(); side.render(); } else setTool('sel'); return true; }
    if (e.key === 'Enter' && st.draft.length) { closePoly(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.tool === 'form') { OU.remove(); draw(); side.render(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace')) { if (st.draft.length) { st.draft.pop(); over(); } else if (c) { drop(st.id); draw(); side.render(); } return true; }
    const ar = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (ar && c) { const s = e.shiftKey ? 10 : 1; edit((o) => { if (o.t === 'edge') { const k = o.s[0] === 'v' ? ar[0] : ar[1]; o.u = R1(o.u + (o.au === 2 ? -k : k) * s); return; } const [h, v] = opCenter(o, G.H, G.V); if (FITS[o.k]?.edge) return; setCenter(o, h + ar[0] * s, v + ar[1] * s, G.H, G.V); }); return true; }
    const T = Object.entries({ KeyV: 'v', KeyO: 'o', KeyR: 'r', KeyE: 'e', KeyC: 'c', KeyS: 's', KeyG: 'g', KeyF: 'f', KeyP: 'p', KeyN: 'n', KeyH: 'h', KeyB: 'b', KeyT: 't' }).find(([k]) => k === e.code);
    if (T && !G?.p.prism) { setTool(KEYS[T[1]]); return true; }
    return false;
  }
  new ResizeObserver(() => draw()).observe(svg);
  return {
    st, draw, specsHtml, specsChange, specsClick, key, setTool, host3d: $('.pu-3d'),
    setActive(v) { st.on = v; if (v) draw(); },
    pickFit(k, o = {}) { st.fit = { k, p: { ...(o.p || {}) }, col: o.col || FITS[k].col, rot: 0 }; setTool('fit'); },
    // показать операцию или фурнитуру (щелчок по ней в 3D)
    current: () => part(),
    openAt(k, id) { st.key = k; st.id = id || null; st.tool = 'sel'; },
    render() { draw(); const p = part(); if (p) show3d(p); },
  };
}
