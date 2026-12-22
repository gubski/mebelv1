// «Форма детали» в редакторе детали: контур из прямых, дуг и кривых. Точки тянут на чертеже или набирают числами.
// Хранится в m.shape[key].p (shape.js); тот же контур идёт в 3D, раскрой, чертежи, DXF и кромку.
import { arcH, arcR, area, isShaped, nodeAt, setNode, shapeNodes, tracePath, segPts } from './shape.js';
import { parseLen } from './partops.js';
import { ANCHORS } from './machine.js';

const R1 = (v) => Math.round(v * 10) / 10;
const n1 = (v) => String(R1(v)).replace('.', ',');
const clone = (o) => JSON.parse(JSON.stringify(o));
export const OUT_PRESETS = [
  ['notch', 'Вырез угла', 'M4 4h16v16H10v-6H4z'], ['round', 'Скругление угла', 'M4 4h16v16H12a8 8 0 0 1-8-8z'], ['cut', 'Срез угла', 'M4 4h16v16H11l-7-7z'],
  ['arch', 'Арка сверху', 'M4 20V11a8 6 0 0 1 16 0v9z'], ['end', 'Круглый торец', 'M4 5h9a7 7 0 0 1 0 14H4z'], ['wave', 'Плавная волна', 'M4 20V9c6-7 9 5 16-2v13z'],
  ['trap', 'Скос стороны', 'M4 5l16 5v10H4z'], ['oval', 'Круг или овал', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z'], ['cutin', 'Вырез сбоку', 'M4 4h16v5h-6v6h6v5H4z'],
];
const K = 0.5522847498; // четверть эллипса кривой Безье
// Готовая форма H × V. corner — какой угол (0 низ-лево, 1 низ-право, 2 верх-право, 3 верх-лево), a, b — размеры
export function preset(k, H, V, base, { corner = 0, a = 100, b = 50, r = 100 } = {}) {
  const P = (x, y, o = {}) => ({ x, y, ...o });
  if (k === 'oval') {
    if (Math.abs(H - V) < 0.5) { const h = arcR2(H / 2); return [P(H / 2, 0, { h }), P(H, V / 2, { h }), P(H / 2, V, { h }), P(0, V / 2, { h })]; }
    const u = (H / 2) * K, v = (V / 2) * K;
    return [P(H / 2, 0, { k: [u, 0, 0, -v] }), P(H, V / 2, { k: [0, v, u, 0] }), P(H / 2, V, { k: [-u, 0, 0, v] }), P(0, V / 2, { k: [0, -v, -u, 0] })];
  }
  if (k === 'arch') { const h = Math.min(V * 0.6, H / 2, b * 3); return [P(0, 0), P(H, 0), P(H, V - h, { h }), P(0, V - h)]; }
  if (k === 'end') { const h = Math.min(H * 0.6, V / 2); return [P(0, 0), P(H - h, 0, { h }), P(H - h, V), P(0, V)]; }
  if (k === 'wave') { const w = Math.min(V * 0.18, 120); return [P(0, 0), P(H, 0), P(H, V - w, { k: [-H * 0.35, w * 1.1, H * 0.35, -w * 1.1] }), P(0, V - w)]; }
  if (k === 'trap') return [P(0, 0), P(H, 0), P(H, V - Math.min(V * 0.5, 200)), P(0, V)];
  if (k === 'cutin') { const y = V / 2, w = Math.min(a, H * 0.6), h = Math.min(Math.max(b, 60), V * 0.6); return [P(0, 0), P(H, 0), P(H, y - h / 2), P(H - w, y - h / 2), P(H - w, y + h / 2), P(H, y + h / 2), P(H, V), P(0, V)]; }
  // угол: правим то, что уже есть — остальные точки остаются
  const C = [[0, 0], [H, 0], [H, V], [0, V]][corner], dx = corner === 0 || corner === 3 ? 1 : -1, dy = corner < 2 ? 1 : -1;
  const list = base.map(clone), i = list.findIndex((n) => Math.abs(n.x - C[0]) < 0.5 && Math.abs(n.y - C[1]) < 0.5);
  if (i < 0) return null; // угла уже нет
  const o = { ...list[i], x: C[0], y: C[1] }; delete o.r;
  if (k === 'round') { list[i] = { ...o, r }; return list; }
  // против часовой у углов 0 и 2 приходим по вертикали, у 1 и 3 — по горизонтали
  const V0 = P(C[0], C[1] + dy * b), H0 = P(C[0] + dx * a, C[1]), [first, last] = (corner % 2 === 0) === (area(list.map((n) => [n.x, n.y])) >= 0) ? [V0, H0] : [H0, V0];
  list.splice(i, 1, first, ...(k === 'notch' ? [P(C[0] + dx * a, C[1] + dy * b)] : []), { ...o, ...last });
  return list;
}
const arcR2 = (r) => r * (1 - Math.SQRT1_2); // выгиб четверти круга

export function createOutline({ part, get, commit, note, G, X, Y, k, setPart }) {
  const st = { i: -1, seg: false, live: null, corner: 0, a: 100, b: 50, r: 100 };
  const key = () => part().key;
  const sh = () => get().m.shape?.[key()];
  const nodes = () => st.live || shapeNodes(sh(), G().H, G().V, G().ax === 0).map(clone);
  const write = (list) => { const { H, V } = G(), kk = key(); commit((m) => { const s = ((m.shape ||= {})[kk] ||= {}); s.p = list.map((n) => { const { x, y, ax, ay, ...o } = n; for (const f of ['r', 'h', 'k', 'e']) if (o[f] == null || o[f] === 0 && f !== 'e') delete o[f]; return setNode({ ...o }, x, y, H, V); }); delete s.c; }); };
  const reset = () => { const kk = key(); st.i = -1; commit((m) => { const s = m.shape?.[kk]; if (!s) return; delete s.p; delete s.c; if (!Object.keys(s).length) delete m.shape[kk]; }); };
  const wrap = (i, n) => ((i % n) + n) % n;

  // ---------- на чертеже ----------
  function svg() {
    const N = nodes(), t = tracePath(N), n = N.length, out = [], pt = ([h, v]) => `${R1(X(h))} ${R1(Y(v))}`;
    out.push(`<path class="po-line ${t.cross ? 'bad' : ''}" d="M${t.pts.map(pt).join('L')}Z"/>`);
    for (const s of t.segs) if (s.i != null) {
      const P = [...segPts(s), s.b], on = st.seg && st.i === s.i, mid = P[Math.floor(P.length / 2)], m2 = s.t === 'line' ? [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2] : mid;
      out.push(`<path class="po-seg ${on ? 'on' : ''}" data-po-seg="${s.i}" d="M${P.map(pt).join('L')}"/>`);
      if (s.len * k() > 46) { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l = Math.hypot(dx, dy) || 1, ox = (dy / l) * 16, oy = (dx / l) * 16; out.push(`<text class="po-len" x="${R1(X(m2[0]) + ox)}" y="${R1(Y(m2[1]) + oy + 4)}">${s.t === 'arc' ? `R${n1(s.r)}` : n1(s.len)}</text>`); }
      if (s.t === 'arc') out.push(`<rect class="po-mid" data-po-bow="${s.i}" x="${X(mid[0]) - 5}" y="${Y(mid[1]) - 5}" width="10" height="10" transform="rotate(45 ${X(mid[0])} ${Y(mid[1])})"/>`);
    }
    for (const s of t.segs) if (s.node != null && s.r * k() > 14) { const c = segPts(s), q = c[Math.floor(c.length / 2)]; out.push(`<text class="po-len" x="${R1(X(q[0] + (s.c[0] - q[0]) * 0.35))}" y="${R1(Y(q[1] + (s.c[1] - q[1]) * 0.35) + 4)}">R${n1(s.r)}</text>`); }
    N.forEach((q, i) => {
      if (q.k && (st.i === i || st.i === wrap(i + 1, n))) { const b = N[(i + 1) % n], c1 = [q.x + q.k[0], q.y + q.k[1]], c2 = [b.x + q.k[2], b.y + q.k[3]]; out.push(`<path class="po-wh" d="M${pt([q.x, q.y])}L${pt(c1)}M${pt([b.x, b.y])}L${pt(c2)}"/><circle class="po-ctl" data-po-ctl="${i}-0" cx="${X(c1[0])}" cy="${Y(c1[1])}" r="5"/><circle class="po-ctl" data-po-ctl="${i}-1" cx="${X(c2[0])}" cy="${Y(c2[1])}" r="5"/>`); }
      out.push(`<circle class="po-pt ${st.i === i && !st.seg ? 'on' : ''}" data-po-pt="${i}" cx="${R1(X(q.x))}" cy="${R1(Y(q.y))}" r="6"/>`);
    });
    return out.join('');
  }
  // прилипание точки: другие точки, края, середины, целые мм
  function snapTo([h, v], i, free) {
    if (free) return [R1(h), R1(v)];
    const { H, V } = G(), N = nodes(), thr = 7 / k(), one = (x, L, f) => { const c = [0, L, L / 2, ...N.filter((_, j) => j !== i).map((q) => q[f])].filter((z) => Math.abs(z - x) < thr).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]; return c ?? Math.round(x); };
    return [Math.min(H, Math.max(0, one(h, H, 'x'))), Math.min(V, Math.max(0, one(v, V, 'y')))];
  }
  function down(e, at) {
    const t = e.target, P = t.closest('[data-po-pt]'), S = t.closest('[data-po-seg]'), C = t.closest('[data-po-ctl]'), B = t.closest('[data-po-bow]');
    if (P) { st.i = +P.dataset.poPt; st.seg = false; return { out: 'pt', i: st.i, N: nodes(), at }; }
    if (C) { const [i, j] = C.dataset.poCtl.split('-').map(Number); return { out: 'ctl', i, j, N: nodes(), at }; }
    if (B) { st.i = +B.dataset.poBow; st.seg = true; return { out: 'bow', i: st.i, N: nodes(), at }; }
    if (S) { st.i = +S.dataset.poSeg; st.seg = true; return { out: 'seg', i: st.i, N: nodes(), at }; }
    return null;
  }
  function moveTo(d, at, e) {
    const N = d.N.map(clone), n = N.length, a = N[d.i], b = N[(d.i + 1) % n];
    if (d.out === 'pt') { let [x, y] = snapTo([d.N[d.i].x + at[0] - d.at[0], d.N[d.i].y + at[1] - d.at[1]], d.i, e.altKey); if (e.shiftKey) { if (Math.abs(at[0] - d.at[0]) > Math.abs(at[1] - d.at[1])) y = d.N[d.i].y; else x = d.N[d.i].x; } a.x = x; a.y = y; }
    else if (d.out === 'ctl') { const o = d.j ? b : a, [x, y] = e.altKey ? at : at.map(Math.round); a.k[d.j * 2] = R1(x - o.x); a.k[d.j * 2 + 1] = R1(y - o.y); }
    else if (d.out === 'bow') { const c = Math.hypot(b.x - a.x, b.y - a.y) || 1, sg = Math.sign(area(N.map((q) => [q.x, q.y]))) || 1, h = (((at[0] - (a.x + b.x) / 2) * (b.y - a.y) - (at[1] - (a.y + b.y) / 2) * (b.x - a.x)) / c) * sg; a.h = Math.abs(h) < 2 ? 0 : Math.round(Math.max(-c, Math.min(c, h))); }
    else { // сторона целиком — поперёк себя
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, s = Math.round(((at[0] - d.at[0]) * -dy + (at[1] - d.at[1]) * dx) / l), { H, V } = G();
      const m = [(-dy / l) * s, (dx / l) * s], ok = [a, b].every((q) => q.x + m[0] >= -0.01 && q.x + m[0] <= H + 0.01 && q.y + m[1] >= -0.01 && q.y + m[1] <= V + 0.01); if (!ok) return;
      for (const q of [a, b]) { q.x = R1(q.x + m[0]); q.y = R1(q.y + m[1]); }
    }
    st.live = N;
  }
  function up(d) { const L = st.live; st.live = null; if (L) { if (JSON.stringify(L) === JSON.stringify(d.N)) return true; if (tracePath(L).cross) note('Линии пересекаются: так деталь не вырезать.'); write(L); return true; } return false; }
  // двойной щелчок по стороне — новая точка
  function insert(i, at) {
    const N = nodes(), a = N[i], b = N[(i + 1) % N.length], p = at ? snapTo(at, -1) : [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (!at) p.forEach((v, j) => { p[j] = R1(v); });
    delete a.h; delete a.k; N.splice(i + 1, 0, { x: p[0], y: p[1], ...(a.e != null ? { e: a.e } : {}) }); st.i = i + 1; st.seg = false; write(N);
  }
  function remove(i = st.i) { const N = nodes(); if (i < 0 || st.seg) return; if (N.length <= 3) { note('Нужно хотя бы три точки.'); return; } N.splice(i, 1); st.i = -1; write(N); }

  // ---------- справа ----------
  const num = (l, f, v, ph = '') => `<label class="ins-v ed"><span>${l}</span><input type="text" inputmode="decimal" autocomplete="off" data-ou="${f}" value="${v === '' || v == null ? '' : n1(v)}" placeholder="${ph}"></label>`;
  const EDG = { '': 'как у стороны', 0: 'без кромки', 0.4: '0,4 мм', 1: '1 мм', 2: '2 мм' };
  function html() {
    const N = nodes(), t = tracePath(N), n = N.length, on = isShaped(sh()), { H, V } = G(), q = N[st.i], ph = part();
    const cap = (z) => z[0].toUpperCase() + z.slice(1), Q = ANCHORS[G().ax], A = { h: [cap(Q.h[0]), cap(Q.h[2])], v: [cap(Q.v[0]), cap(Q.v[2])] }, names = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([a, b]) => `${Q.v[b]}, ${Q.h[a]}`);
    let one = '';
    if (q && !st.seg) one = `<section class="blk pu-cur"><h3>Точка ${st.i + 1}</h3><div class="ins-grid2">${num(A.h[0], 'x', q.x)}${num(A.v[0], 'y', q.y)}${num(A.h[1], 'x2', H - q.x)}${num(A.v[1], 'y2', V - q.y)}${num('Скругление, R', 'r', q.r || '', 'нет')}</div>
      <div class="row2"><button class="danger" data-ou-do="del">Удалить точку</button><button data-ou-do="none">Готово</button></div></section>`;
    else if (q) {
      const b = N[(st.i + 1) % n], c = Math.hypot(b.x - q.x, b.y - q.y), type = q.k ? 'k' : q.h ? (q.h > 0 ? 'o' : 'i') : 'l', s = t.segs.find((z) => z.i === st.i);
      one = `<section class="blk pu-cur"><h3>Сторона ${st.i + 1}–${((st.i + 1) % n) + 1}</h3><p class="hint">Длина ${n1(s?.len ?? c)} мм${type === 'l' ? '' : `, по прямой ${n1(c)} мм`}</p>
        <div class="seg g2">${[['l', 'Прямая'], ['o', 'Дуга наружу'], ['i', 'Дуга внутрь'], ['k', 'Кривая']].map(([v, l]) => `<button data-ou-seg="${v}" aria-pressed="${type === v}">${l}</button>`).join('')}</div>
        ${q.h ? `<div class="ins-grid2">${num('Радиус', 'R', arcR(c, q.h))}${num('Выгиб', 'h', Math.abs(q.h))}</div>` : ''}
        ${type === 'l' ? `<div class="ins-grid2">${num('Длина стороны', 'len', c)}</div>` : ''}
        <label class="ins-v ed"><span>Кромка на этой стороне</span><select data-ou="e">${Object.entries(EDG).map(([v, l]) => `<option value="${v}" ${String(q.e ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="row2"><button data-ou-do="add">Добавить точку</button><button data-ou-do="none">Готово</button></div></section>`;
    }
    const band = ph.band ? ph.band.filter((b) => b.e > 0).reduce((a, b) => a + b.len, 0) : null;
    return `${one}<section class="blk pu-cur"><h3>Форма детали</h3>
      <dl class="kv po-kv"><dt>Площадь</dt><dd>${(t.area / 1e6).toFixed(3).replace('.', ',')} м²</dd><dt>Длина контура</dt><dd>${n1(t.len)} мм</dd>${band != null ? `<dt>Кромка</dt><dd>${(band / 1000).toFixed(2).replace('.', ',')} м</dd>` : ''}</dl>
      ${t.cross ? '<p class="warn-t">Контур пересекает сам себя — подвиньте точки.</p>' : ''}${t.fixed ? '<p class="hint">Скругление больше стороны — уменьшено, чтобы поместилось.</p>' : ''}
      <div class="po-pre">${OUT_PRESETS.map(([kk, l, d]) => `<button data-ou-pre="${kk}" title="${l}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${l}</span></button>`).join('')}</div>
      <details class="more" data-open="po-sz" open><summary>Какой угол и размеры заготовок</summary><div class="more-in"><label class="ins-v ed"><span>Который угол</span><select data-ou="corner">${names.map((l, i) => `<option value="${i}" ${st.corner === i ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="ins-grid3">${num('Ширина', 'pa', st.a)}${num('Высота', 'pb', st.b)}${num('Радиус', 'pr', st.r)}</div></div></details>
      <table class="po-tab"><thead><tr><th>№</th><th>${A.h[0]}</th><th>${A.v[0]}</th><th>R</th><th></th></tr></thead><tbody>${N.map((z, i) => `<tr class="${i === st.i && !st.seg ? 'on' : ''}"><td><button data-ou-pt="${i}" aria-label="Точка ${i + 1}">${i + 1}</button></td>${[['x', z.x], ['y', z.y], ['r', z.r || '']].map(([f, v]) => `<td><input type="text" inputmode="decimal" autocomplete="off" data-ou="${f}" data-i="${i}" value="${v === '' ? '' : n1(v)}" aria-label="${{ x: A.h[0], y: A.v[0], r: 'Скругление, R' }[f]}"></td>`).join('')}<td class="po-t">${z.k ? 'кривая' : z.h ? `дуга R${n1(arcR(Math.hypot(N[(i + 1) % n].x - z.x, N[(i + 1) % n].y - z.y), z.h))}` : ''}</td></tr>`).join('')}</tbody></table>
      ${on ? '<div class="row2"><button data-ou-do="reset">Вернуть прямоугольник</button></div>' : ''}</section>`;
  }
  function change(el) {
    const f = el.dataset.ou; if (!f) return false;
    const N = nodes(), i = el.dataset.i != null ? +el.dataset.i : st.i, raw = el.value.trim();
    if (f === 'corner') { st.corner = +raw; return 'panel'; }
    if (f === 'e') { if (raw === '') delete N[i].e; else N[i].e = +raw; write(N); return true; }
    const v = raw === '' ? 0 : parseLen(raw), { H, V } = G();
    if (v == null || v < 0) { note('Не понял число.'); return 'panel'; }
    if (f === 'pa') { st.a = v || 100; return 'panel'; } if (f === 'pb') { st.b = v || 50; return 'panel'; } if (f === 'pr') { st.r = v || 100; return 'panel'; }
    const q = N[i]; if (!q) return true;
    const b = N[(i + 1) % N.length], c = Math.hypot(b.x - q.x, b.y - q.y);
    if (f === 'x' || f === 'x2') q.x = Math.min(H, f === 'x' ? v : Math.max(0, H - v)); else if (f === 'y' || f === 'y2') q.y = Math.min(V, f === 'y' ? v : Math.max(0, V - v));
    else if (f === 'r') { if (v > 0) q.r = v; else delete q.r; }
    else if (f === 'R') { if (v < c / 2 - 0.05) note(`Радиус не меньше половины стороны: ${n1(c / 2)} мм.`); q.h = Math.sign(q.h) * arcH(c, Math.max(v, c / 2)); }
    else if (f === 'h') q.h = Math.sign(q.h) * Math.min(v, c);
    else if (f === 'len' && v > 0 && c > 0) { b.x = Math.min(H, Math.max(0, q.x + ((b.x - q.x) * v) / c)); b.y = Math.min(V, Math.max(0, q.y + ((b.y - q.y) * v) / c)); }
    write(N); return true;
  }
  function click(t) {
    const p = t.closest('[data-ou-pre]'), s = t.closest('[data-ou-seg]'), d = t.closest('[data-ou-do]'), q = t.closest('[data-ou-pt]');
    if (q) { st.i = +q.dataset.ouPt; st.seg = false; return true; }
    if (p) {
      const { H, V } = G(), L = preset(p.dataset.ouPre, H, V, nodes(), st);
      if (!L) note('Этот угол уже изменён. Выберите другой угол или верните прямоугольник.'); else { st.i = -1; write(L); }
      return true;
    }
    if (s) {
      const N = nodes(), a = N[st.i], b = N[(st.i + 1) % N.length], c = Math.hypot(b.x - a.x, b.y - a.y), v = s.dataset.ouSeg; if (!a) return true;
      delete a.k; if (v === 'l') delete a.h; else if (v === 'k') { delete a.h; const x = (b.x - a.x) / 3, y = (b.y - a.y) / 3, w = c * 0.15, sg = Math.sign(area(N.map((z) => [z.x, z.y]))) || 1; a.k = [R1(x + (y / c) * 3 * w * sg), R1(y - (x / c) * 3 * w * sg), R1(-x - (y / c) * 3 * w * sg), R1(-y + (x / c) * 3 * w * sg)]; } else a.h = (v === 'o' ? 1 : -1) * R1(Math.abs(a.h || c * 0.2));
      write(N); return true;
    }
    if (d) { const a = d.dataset.ouDo; if (a === 'del') remove(); else if (a === 'add') insert(st.i); else if (a === 'reset') reset(); else st.i = -1; return true; }
    return false;
  }
  return { st, svg, down, moveTo, up, insert, remove, html, change, click, nodes, write };
}
export { nodeAt };
