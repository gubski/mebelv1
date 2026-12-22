// Подвкладка «Стены и окна»: форма комнаты, длины и углы стен, окна, двери, ниши, колонны, розетки и трубы.
// Левая панель (списки с числами) и правка мышью на плане и развёртках. Геометрия — walls.js и wallmarks.js.
import { OPENINGS, ROOM_TYPES, itemName, wallLen, wallName } from './room.js';
import { COLS, MARKS, colName, colQuad, isRound, newCol, newMark, setOpening, snapCol } from './wallmarks.js';
import { SHAPES, addPoint, adopt, angleAt, badOutline, delPoint, drawn, floorArea, isPoly, movePoint, moveWall, outline, resizeRoom, setAngle, setLen, shapeRoom, snapPoint, toWall, wallIds, wallOf, wallTitle } from './walls.js';
import { kitOf } from './roomset.js';
import { newId } from './model.js';

const R = Math.round, esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (t) => `<p class="cap">${t}</p>`;
export const WALL_SHORT = { b: 'Задняя', l: 'Левая', r: 'Правая', f: 'Передняя', free: 'Свободно' };
export const wallShort = (RM, id) => (id === 'free' ? WALL_SHORT.free : wallTitle(RM, id, WALL_SHORT));
export const newOpening = (RM, kind, wall) => {
  const L = wallLen(RM, wall), D = { window: [1200, 850, 1400], door: [900, 0, 2100], arch: [900, 0, 2100], niche: [1000, 0, 2200] }[kind], w = Math.min(D[0], R(L * 0.8));
  // первое свободное место от левого края
  let u = Math.min(300, R((L - w) / 2)); for (const o of RM.openings.filter((x) => x.wall === wall).sort((a, b) => a.u - b.u)) if (u < o.u + o.w && u + w > o.u && o.u + o.w + 100 + w <= L) u = R(o.u + o.w + 100);
  return { id: newId('o'), kind, wall, u, w, y: D[1], h: Math.min(D[2], RM.room.H - D[1]), ...(kind === 'niche' ? { d: 600 } : {}) };
};
const SHAPE_IC = { rect: 'M4 6h16v12H4z', L: 'M4 5h16v7h-8v7H4z', cut: 'M4 5h10l6 5v9H4z', bay: 'M4 9h4l2-4h4l2 4h4v10H4z' };

export function createWallsUI({ get, commit, notify, redraw }) {
  const ui = { sel: null, pen: null, ref: null }; // sel — 'wall:b' | 'pt:b' | 'op:id' | 'col:id' | 'mark:id'
  const on = (k) => (ui.sel === k ? ' on' : '');
  const num = (attr, v, label = '') => `<label>${label}<input type="number" ${attr} value="${R(v * 10) / 10}"></label>`;
  const wallSel = (RM, attr, v) => `<label>Стена<select ${attr}>${wallIds(RM).map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(wallShort(RM, k))}</option>`).join('')}</select></label>`;

  // ---------- левая панель ----------
  function html(RM) {
    const T = ROOM_TYPES[RM.roomType], ids = wallIds(RM), poly = isPoly(RM), pen = ui.pen;
    if (pen) return `${cap('Рисуем стены')}<p class="hint">Щёлкайте углы на плане. Стена ложится по 45°, длина — по 50 мм; Alt — свободно. Замкните контур щелчком по первому углу.</p>
      <label class="wpen">Длина следующей стены, мм<input type="number" data-wpen placeholder="например 3200" ${pen.pts.length ? '' : 'disabled'}></label>
      <p class="hint">Наведите мышь в нужную сторону, впишите длину и нажмите Enter.</p>
      <div class="row2"><button data-wa="pen-back" ${pen.pts.length ? '' : 'disabled'}>Убрать угол</button><button class="pri" data-wa="pen-close" ${pen.pts.length > 2 ? '' : 'disabled'}>Замкнуть</button></div><button data-wa="pen-off">Отмена</button>`;
    return `${cap('Форма комнаты')}<div class="wshapes">${Object.entries(SHAPES).map(([k, n]) => `<button data-wa="shape" data-k="${k}" title="${n}" aria-label="${n}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SHAPE_IC[k]}"/></svg></button>`).join('')}<button class="wdraw" data-wa="pen">Нарисовать стены</button></div>
      <div class="ins-grid3">${num('data-rdim="W"', RM.room.W, 'Ширина')}${num('data-rdim="D"', RM.room.D, 'Глубина')}${num('data-rdim="H"', RM.room.H, 'Потолок')}</div>
      <p class="hint">Пол ${(R(floorArea(RM) * 100) / 100).toLocaleString('ru-RU')} м². На плане можно тянуть углы и стены.</p>
      ${cap('Стены, мм')}<div class="wlist"><div class="wrow wh"><span></span><span>Длина</span><span>Угол</span><span></span></div>${ids.map((k) => `<div class="wrow${on(`wall:${k}`)}${on(`pt:${k}`)}" data-wsel="wall:${k}"><b>${esc(wallShort(RM, k))}</b><input type="number" data-wlen="${k}" value="${R(wallLen(RM, k))}" aria-label="Длина стены"><input type="number" step="0.5" data-wang="${k}" value="${R(angleAt(RM, wallOf(RM, k).i) * 10) / 10}" aria-label="Угол в начале стены, градусы"><span class="wb"><button data-wa="pt-add" data-id="${k}" title="Разделить стену новым углом" aria-label="Добавить угол">+</button>${poly && ids.length > 3 ? `<button data-wa="pt-del" data-id="${k}" title="Убрать угол в начале этой стены" aria-label="Убрать угол">×</button>` : ''}</span></div>`).join('')}</div>
      ${cap('Окна, двери, ниши')}
      ${RM.openings.map((o, i) => `<div class="rop${on(`op:${o.id}`)}" data-wsel="op:${o.id}"><div class="rop-h"><select data-rop="kind" data-i="${i}" aria-label="Что это">${Object.entries(OPENINGS).map(([k, v]) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <button class="x" data-wa="op-del" data-i="${i}" aria-label="Удалить">×</button></div>
        <div class="rop-g">${wallSel(RM, `data-rop="wall" data-i="${i}"`, o.wall)}${num(`data-rop="u" data-i="${i}"`, o.u, 'От угла')}${num(`data-rop="w" data-i="${i}"`, o.w, 'Ширина')}${num(`data-rop="h" data-i="${i}"`, o.h, 'Высота')}${o.kind === 'window' || o.kind === 'niche' ? num(`data-rop="y" data-i="${i}"`, o.y || 0, 'От пола') : ''}${o.kind === 'niche' ? num(`data-rop="d" data-i="${i}"`, o.d || 600, 'Глубина') : ''}</div></div>`).join('') || '<p class="hint">Пока глухие стены.</p>'}
      <div class="wadd">${[['window', 'Окно'], ['door', 'Дверь'], ['arch', 'Проём'], ['niche', 'Ниша']].map(([k, n]) => `<button data-wa="op-add" data-k="${k}">+ ${n}</button>`).join('')}</div>
      ${cap('Колонны и короба')}
      ${(RM.cols || []).map((c, i) => `<div class="rop${on(`col:${c.id}`)}" data-wsel="col:${c.id}"><div class="rop-h"><b>${colName(c)}</b><button class="x" data-wa="col-del" data-i="${i}" aria-label="Удалить">×</button></div>
        <div class="rop-g">${num(`data-wcol="w" data-i="${i}"`, c.w, isRound(c) ? 'Диаметр' : 'Ширина')}${isRound(c) ? '' : num(`data-wcol="d" data-i="${i}"`, c.d, 'Глубина')}${num(`data-wcol="x" data-i="${i}"`, Math.min(...colQuad(c).map((p) => p[0])), 'От левого края')}${num(`data-wcol="z" data-i="${i}"`, Math.min(...colQuad(c).map((p) => p[1])), 'От заднего края')}${num(`data-wcol="h" data-i="${i}"`, c.h || RM.room.H - (c.y || 0), 'Высота')}${num(`data-wcol="y" data-i="${i}"`, c.y || 0, 'От пола')}${isRound(c) ? '' : num(`data-wcol="rot" data-i="${i}"`, c.rot || 0, 'Поворот, °')}</div></div>`).join('')}
      <div class="wadd">${Object.entries(COLS).map(([k, c]) => `<button data-wa="col-add" data-k="${k}">+ ${c.name}</button>`).join('')}</div>
      ${cap('Розетки, трубы, вентиляция')}
      ${(RM.marks || []).map((k, i) => `<div class="wmk${on(`mark:${k.id}`)}" data-wsel="mark:${k.id}"><div class="rop-h"><b><i style="background:${MARKS[k.kind].c}"></i>${MARKS[k.kind].name}</b><button class="x" data-wa="mark-del" data-i="${i}" aria-label="Удалить">×</button></div>
        <div class="rop-g">${wallSel(RM, `data-wmark="wall" data-i="${i}"`, k.wall)}${num(`data-wmark="u" data-i="${i}"`, k.u, 'От угла')}${num(`data-wmark="y" data-i="${i}"`, k.y, 'От пола')}${num(`data-wmark="w" data-i="${i}"`, k.w, MARKS[k.kind].round ? 'Диаметр' : 'Ширина')}</div></div>`).join('')}
      <div class="wadd">${Object.entries(MARKS).map(([k, c]) => `<button data-wa="mark-add" data-k="${k}">+ ${c.name}</button>`).join('')}</div>
      <p class="hint">Размеры отметок — до их центра. По ним проверяется, не закрыта ли розетка, далеко ли вода и есть ли питание для техники.</p>
      <label class="kindsel">Вид помещения<select data-rset="type">${Object.entries(ROOM_TYPES).map(([k, t]) => `<option value="${k}" ${k === RM.roomType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      ${T.worktop || RM.worktop.on ? `${cap('Кухня целиком')}
        <label class="tog"><input type="checkbox" data-rset="worktop" ${RM.worktop.on ? 'checked' : ''}> Общая столешница</label>
        ${RM.worktop.on ? `<div class="ins-grid2"><label>Толщина<select data-rset="topT">${[26, 28, 38, 40].map((v) => `<option ${v === RM.worktop.T ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Свес спереди<input type="number" data-rset="topOver" value="${RM.worktop.over}"></label></div>
        <label class="tog"><input type="checkbox" data-rset="splash" ${RM.worktop.splash ? 'checked' : ''}> Фартук из материала столешницы</label>
        ${RM.worktop.splash ? `<div class="ins-grid2"><label>Высота фартука<input type="number" data-rset="splashH" value="${R(RM.worktop.splashH || kitOf(RM).upperY - kitOf(RM).baseH)}"></label><label>Толщина фартука<input type="number" data-rset="splashT" value="${R(RM.worktop.splashT || 10)}"></label></div>` : ''}` : ''}
        <label class="tog"><input type="checkbox" data-rset="plinth" ${RM.plinth.on ? 'checked' : ''}> Общий цоколь, ${RM.plinth.h} мм</label>` : ''}`;
  }
  // правка контура: сначала на копии — причина отказа показывается, в комнату плохое не попадает
  const light = (RM) => ({ ...RM, room: JSON.parse(JSON.stringify(RM.room)), openings: RM.openings.map((o) => ({ ...o })), items: RM.items.map((i) => ({ ...i })), cols: (RM.cols || []).map((o) => ({ ...o })), marks: (RM.marks || []).map((o) => ({ ...o })) });
  function edit(fn) { const err = fn(light(get().R)); if (err) { notify(err); redraw(); notify('panel'); return false; } commit((RM) => { fn(RM); }); return true; }
  const wallNow = (to) => { const { R: RM } = get(), k = ui.sel?.startsWith('wall:') ? ui.sel.slice(5) : to; return wallIds(RM).includes(k) ? k : wallIds(RM)[0]; };
  function pick(k, scroll = true) { if (ui.sel === k) return; ui.sel = k; redraw(); notify('panel'); if (scroll) document.querySelector(`#panel [data-wsel="${(k || '').replace('pt:', 'wall:')}"]`)?.scrollIntoView({ block: 'nearest' }); }

  function click(t, to) {
    const a = t.dataset.wa, { R: RM } = get(), i = +t.dataset.i, k = t.dataset.k;
    if (a === 'shape') { edit((Q) => shapeRoom(Q, k)); ui.sel = null; }
    if (a === 'pen') { ui.pen = { pts: [], cur: null }; ui.sel = null; redraw(); notify('panel'); }
    if (a === 'pen-off') { ui.pen = null; redraw(); notify('panel'); }
    if (a === 'pen-back') { ui.pen.pts.pop(); redraw(); notify('panel'); }
    if (a === 'pen-close') close();
    if (a === 'pt-add') { let id; edit((Q) => { const r = addPoint(Q, t.dataset.id, R(wallLen(Q, t.dataset.id) / 2)); id = r.id; return r.err; }); if (id) notify('Угол добавлен посередине стены. Потяните его на плане или впишите длины.'); }
    if (a === 'pt-del') { edit((Q) => delPoint(Q, t.dataset.id)); ui.sel = null; }
    if (a === 'op-add') commit((Q) => { const o = newOpening(Q, k, wallNow(k === 'window' || k === 'niche' ? to : isPoly(RM) ? to : 'f')); Q.openings.push(o); ui.sel = `op:${o.id}`; });
    if (a === 'op-del') commit((Q) => { const [o] = Q.openings.splice(i, 1); Q.items.forEach((x) => { if (x.niche === o.id) delete x.niche; }); });
    if (a === 'col-add') commit((Q) => { const c = newCol(Q, k, wallNow(to)); (Q.cols ||= []).push(c); ui.sel = `col:${c.id}`; });
    if (a === 'col-del') commit((Q) => { Q.cols.splice(i, 1); });
    if (a === 'mark-add') commit((Q) => { const c = newMark(Q, k, wallNow(to)); (Q.marks ||= []).push(c); ui.sel = `mark:${c.id}`; });
    if (a === 'mark-del') commit((Q) => { Q.marks.splice(i, 1); });
  }
  function change(el) {
    const v = parseFloat(el.value), d = el.dataset, bad = () => { notify('panel'); };
    if (d.rdim) { if (!(v >= (d.rdim === 'H' ? 1000 : 600) && v <= 30000)) { notify('Размер комнаты — в миллиметрах, от 600 до 30 000.'); bad(); } else if (d.rdim === 'H') commit((Q) => { Q.room.H = v; }); else edit((Q) => resizeRoom(Q, d.rdim, v)); return true; }
    if (d.wlen) { edit((Q) => setLen(Q, d.wlen, v)); return true; }
    if (d.wang) { edit((Q) => setAngle(Q, d.wang, v)); return true; }
    if (d.rop) { commit((Q) => { const o = Q.openings[+d.i], k = d.rop, text = k === 'kind' || k === 'wall'; if (!text && !Number.isFinite(v)) return; const p = { [k]: text ? el.value : Math.max(k === 'u' || k === 'y' ? 0 : 50, v) }; if (k === 'wall') p.u = Math.max(0, Math.min(o.u, wallLen(Q, el.value) - o.w)); setOpening(Q, o.id, p); }); return true; }
    if (d.wcol) { if (!Number.isFinite(v)) { bad(); return true; } commit((Q) => { const c = Q.cols[+d.i], k = d.wcol, q = colQuad(c); if (k === 'x') c.x += v - Math.min(...q.map((p) => p[0])); else if (k === 'z') c.z += v - Math.min(...q.map((p) => p[1])); else if (k === 'h') c.h = v >= Q.room.H - (c.y || 0) - 1 ? 0 : Math.max(20, v); else c[k] = k === 'rot' ? ((v % 360) + 360) % 360 : k === 'y' ? Math.max(0, v) : Math.max(20, v); if (k === 'w' && isRound(c)) c.d = c.w; }); return true; }
    if (d.wmark) { commit((Q) => { const c = Q.marks[+d.i], k = d.wmark; if (k === 'wall') { c.wall = el.value; c.u = Math.min(c.u, wallLen(Q, c.wall) - c.w / 2); } else if (Number.isFinite(v)) { c[k] = Math.max(k === 'w' ? 10 : 0, v); if (k === 'w') c.h = c.w; } }); return true; }
    return false;
  }

  // ---------- план: углы, стены, проёмы, колонны, отметки ----------
  const tag = (k, body, cls = '') => `<g data-wh="${k}" class="wh ${cls}${on(k)}">${body}</g>`;
  // k — мм на пиксель; edit — подвкладка «Стены и окна» открыта
  function planEls(RM, k, live) {
    const out = [];
    for (const c of RM.cols || []) { const q = colQuad(c), up = (c.y || 0) > 1800, body = isRound(c) ? `<circle cx="${R(c.x)}" cy="${R(c.z)}" r="${R(c.w / 2)}"/>` : `<polygon points="${q.map((p) => p.map(R).join(',')).join(' ')}"/>`; out.push(tag(`col:${c.id}`, `<title>${colName(c)} ${R(c.w)}${isRound(c) ? '' : ` × ${R(c.d)}`}</title>${body}`, `pl-col${up ? ' up' : ''}${live ? '' : ' off'}`)); }
    for (const m of RM.marks || []) { const w = wallOf(RM, m.wall), a = at(w, m.u, 7 * k), b = at(w, m.u, -3 * k); out.push(tag(`mark:${m.id}`, `<title>${MARKS[m.kind].name} · ${R(m.u)} · ${R(m.y)}</title><path d="M${a.map(R).join(' ')}L${b.map(R).join(' ')}" style="stroke:${MARKS[m.kind].c};stroke-width:3"/><circle cx="${R(a[0])}" cy="${R(a[1])}" r="${(4.5 * k).toFixed(1)}" style="fill:${MARKS[m.kind].c}"/>`, `pl-mk${live ? '' : ' off'}`)); }
    if (!live) return out;
    for (const o of RM.openings) { const w = wallOf(RM, o.wall), P = [at(w, o.u, 5 * k), at(w, o.u + o.w, 5 * k), at(w, o.u + o.w, -Math.max(o.d || 0, 9 * k)), at(w, o.u, -Math.max(o.d || 0, 9 * k))]; out.push(tag(`op:${o.id}`, `<polygon points="${P.map((p) => p.map(R).join(',')).join(' ')}"/>`, 'pl-hop')); }
    for (const id of wallIds(RM)) { const w = wallOf(RM, id); out.unshift(tag(`wall:${id}`, `<path d="M${w.a.map(R).join(' ')}L${w.b.map(R).join(' ')}"/>`, 'pl-hw')); }
    for (const id of wallIds(RM)) { const w = wallOf(RM, id), deg = angleAt(RM, w.i); out.push(tag(`pt:${id}`, `<title>${R(deg * 10) / 10}°</title><circle cx="${R(w.a[0])}" cy="${R(w.a[1])}" r="${(6 * k).toFixed(1)}"/>`, 'pl-hp')); if (Math.abs(deg - 90) > 0.6 && Math.abs(deg - 270) > 0.6) { const p = outline(RM), n = p.length, v = p[(w.i - 1 + n) % n], b = [w.t[0] + (v.x - w.a[0]) / Math.hypot(v.x - w.a[0], v.z - w.a[1]), w.t[1] + (v.z - w.a[1]) / Math.hypot(v.x - w.a[0], v.z - w.a[1])], l = (Math.hypot(...b) || 1) * (deg > 180 ? -1 : 1); out.push(`<text x="${R(w.a[0] + (b[0] / l) * 26 * k)}" y="${R(w.a[1] + (b[1] / l) * 26 * k)}" font-size="${(10.5 * k).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="pl-wl">${R(deg * 10) / 10}°</text>`); } }
    return out;
  }
  const at = (w, u, v) => [w.a[0] + w.t[0] * u + w.n[0] * v, w.a[1] + w.t[1] * u + w.n[1] * v];
  // отметки и колонны на развёртке стены
  function wallEls(RM, id, k, live) {
    const H = RM.room.H, out = [];
    for (const m of (RM.marks || []).filter((q) => q.wall === id)) { const K = MARKS[m.kind], r = Math.max(m.w / 2, 4 * k); out.push(tag(`mark:${m.id}`, `<title>${K.name} · ${R(m.u)} · ${R(m.y)}</title>${K.round ? `<circle cx="${R(m.u)}" cy="${R(H - m.y)}" r="${R(r)}" style="fill:${K.c}"/>` : `<rect x="${R(m.u - r)}" y="${R(H - m.y - Math.max(m.h / 2, 4 * k))}" width="${R(2 * r)}" height="${R(Math.max(m.h, 8 * k))}" rx="${R(2 * k)}" style="fill:${K.c}"/>`}<text x="${R(m.u)}" y="${R(H - m.y - Math.max(m.h / 2, 4 * k) - 8 * k)}" font-size="${(10.5 * k).toFixed(1)}" text-anchor="middle" class="pl-wl">${K.name}</text>`, `pl-mk${live ? '' : ' off'}`)); }
    if (live) for (const o of RM.openings.filter((q) => q.wall === id)) { const y = o.kind === 'window' || o.kind === 'niche' ? o.y || 0 : 0; out.unshift(tag(`op:${o.id}`, `<rect x="${R(o.u)}" y="${R(H - y - o.h)}" width="${R(o.w)}" height="${R(o.h)}"/>`, 'pl-hop')); }
    return out;
  }

  // ---------- перетаскивание: каждый шаг считается от исходной комнаты; возвращает функцию правки ----------
  // p0, p — точки в мм чертежа; plan — план (иначе развёртка стены wall)
  function dragFn(key, p0, p, { alt = false, plan = true, wall = null } = {}) {
    const [t, id] = key.split(':'), dx = p[0] - p0[0], dz = p[1] - p0[1], r10 = (v) => (alt ? R(v) : R(v / 10) * 10);
    if (t === 'pt') return (Q) => { const q = outline(Q).find((x) => x.id === id), [x, z] = snapPoint(Q, id, q.x + dx, q.z + dz, { free: alt }); return movePoint(Q, id, x, z); };
    if (t === 'wall') return (Q) => { const w = wallOf(Q, id), d = dx * w.n[0] + dz * w.n[1], s = alt ? R(d) : R(d / 50) * 50; return s ? moveWall(Q, id, s) : ''; };
    if (t === 'col') return (Q) => { const c = Q.cols.find((x) => x.id === id); Object.assign(c, snapCol(Q, c, c.x + dx, c.z + dz, wallIds(Q), alt)); return ''; };
    const near = (Q, x, z, L) => wallIds(Q).map((k) => wallOf(Q, k)).filter((w) => w.len >= L).map((w) => { const [u, v] = toWall(w, x, z); return { w, u, d: Math.hypot(Math.max(0, -u, u - w.len), v) }; }).sort((a, b) => a.d - b.d)[0];
    if (t === 'op') return (Q) => {
      const o = Q.openings.find((x) => x.id === id); if (!plan) { const y = o.kind === 'window' || o.kind === 'niche' ? Math.max(0, Math.min(Q.room.H - o.h, r10((o.y || 0) - dz))) : o.y; setOpening(Q, id, { u: Math.max(0, Math.min(wallLen(Q, wall) - o.w, r10(o.u + dx))), y }); return ''; }
      const w0 = wallOf(Q, o.wall), c = at(w0, o.u + o.w / 2, 0), n = near(Q, c[0] + dx, c[1] + dz, o.w); if (!n) return ''; setOpening(Q, id, { wall: n.w.id, u: Math.max(0, Math.min(n.w.len - o.w, r10(n.u - o.w / 2))) }); return '';
    };
    return (Q) => {
      const m = Q.marks.find((x) => x.id === id), clamp = (u, L) => Math.max(m.w / 2, Math.min(L - m.w / 2, r10(u))); if (!plan) { m.u = clamp(m.u + dx, wallLen(Q, wall)); m.y = Math.max(m.h / 2, Math.min(Q.room.H - m.h / 2, r10(m.y - dz))); return ''; }
      const w0 = wallOf(Q, m.wall), c = at(w0, m.u, 0), n = near(Q, c[0] + dx, c[1] + dz, m.w); if (n) { m.wall = n.w.id; m.u = clamp(n.u, n.w.len); } return '';
    };
  }
  // комната «как будет» — для показа во время перетаскивания; ref — куда сдвинулось начало координат
  function preview(fn) { const Q = light(get().R), ref = { id: '_ref', x: 0, z: 0, w: 1, d: 1, kind: 'pipe' }; Q.cols.push(ref); const err = fn(Q); Q.cols.pop(); return err ? null : { R: Q, ref: [ref.x, ref.z] }; }

  // ---------- «Нарисовать стены» ----------
  const penSnap = (p, alt) => {
    const P = ui.pen.pts, a = P.at(-1); if (!a) return alt ? p.map(R) : p.map((v) => R(v / 50) * 50);
    if (alt) return p.map(R);
    const dx = p[0] - a[0], dz = p[1] - a[1], g = (R((Math.atan2(dz, dx) * 4) / Math.PI) * Math.PI) / 4, l = R(Math.hypot(dx, dz) / 50) * 50; let q = [a[0] + Math.cos(g) * l, a[1] + Math.sin(g) * l];
    // выровнять по первому углу, если стена идёт прямо
    const f = P[0]; if (P.length > 1) { if (Math.abs(Math.sin(g)) < 0.01 && Math.abs(q[0] - f[0]) < 80) q[0] = f[0]; if (Math.abs(Math.cos(g)) < 0.01 && Math.abs(q[1] - f[1]) < 80) q[1] = f[1]; }
    return q.map((v) => R(v * 10) / 10);
  };
  function close() { const P = drawn(ui.pen.pts), err = P.length < 3 ? 'Нужно хотя бы три стены.' : badOutline(P); if (err) { notify(err); return; } if (edit((Q) => adopt(Q, P))) { ui.pen = null; redraw(); notify('panel'); } }
  function penClick(p, alt, k) {
    const P = ui.pen.pts, f = P[0]; if (P.length > 2 && Math.hypot(p[0] - f[0], p[1] - f[1]) < 14 * k) { close(); return; }
    const q = penSnap(p, alt), l = P.at(-1); if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < 100) return;
    P.push(q); redraw(); if (P.length < 4) notify('panel');
  }
  function penEls(k) {
    const { pts, cur } = ui.pen, q = cur && penSnap(cur, ui.pen.alt), all = q ? [...pts, q] : pts, out = [];
    if (all.length > 1) out.push(`<path d="M${all.map((p) => p.map(R).join(' ')).join('L')}" class="pen-l"/>`);
    all.forEach((p, i) => { if (!i) return; const a = all[i - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 1) return; const n = [-(p[1] - a[1]) / l, (p[0] - a[0]) / l]; out.push(`<text x="${R((a[0] + p[0]) / 2 + n[0] * 13 * k)}" y="${R((a[1] + p[1]) / 2 + n[1] * 13 * k)}" font-size="${(12 * k).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="pl-dim">${R(l)}</text>`); });
    pts.forEach((p, i) => out.push(`<circle cx="${R(p[0])}" cy="${R(p[1])}" r="${((i ? 4 : 7) * k).toFixed(1)}" class="pen-p"/>`));
    return out;
  }
  // Enter в поле длины: угол ставится по направлению к мыши
  function penLen(v) { const { pts, cur } = ui.pen, a = pts.at(-1); if (!(v >= 100 && v <= 30000) || !a) { notify('Длина стены — от 100 до 30 000 мм.'); return; } const c = cur ? penSnap(cur) : [a[0] + 1000, a[1]], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; pts.push([a[0] + ((c[0] - a[0]) / l) * v, a[1] + ((c[1] - a[1]) / l) * v].map((x) => R(x * 10) / 10)); redraw(); notify('panel'); document.querySelector('[data-wpen]')?.focus(); }
  function key(e) {
    if (ui.pen && e.key === 'Escape') { ui.pen = null; redraw(); notify('panel'); return true; }
    if (ui.pen && e.key === 'Backspace' && e.target.tagName !== 'INPUT') { ui.pen.pts.pop(); redraw(); notify('panel'); return true; }
    if (e.target.dataset?.wpen !== undefined && e.key === 'Enter') { penLen(parseFloat(e.target.value)); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) {
      const [t, id] = ui.sel.split(':'); if (t === 'wall') return false; ui.sel = null;
      if (t === 'pt') edit((Q) => delPoint(Q, id)); else commit((Q) => { const l = { op: 'openings', col: 'cols', mark: 'marks' }[t]; Q[l] = Q[l].filter((x) => x.id !== id); if (t === 'op') Q.items.forEach((x) => { if (x.niche === id) delete x.niche; }); });
      return true;
    }
    return false;
  }
  return { ui, html, click, change, pick, planEls, wallEls, dragFn, preview, edit, penEls, penClick, key, itemsIn: (id) => get().R.items.filter((x) => x.niche === id).map(itemName) };
}
