// Окно «Комната по фото»: отметки линий комнаты на снимке, один настоящий размер, проёмы и мебель прямоугольниками.
// Размеры считает геометрия (phroom.js), помещение собирает photo2room.js. ИИ (если включён) только ставит отметки —
// каждую можно подвинуть; без ИИ всё размечается руками.
import { EDGES, boxWire, hit, missing, planeOf, project, snapLine, solveRoom, wire } from './phroom.js';
import { depthOf, fitSides, isFreeRow, photoToRoom, rowFor, rowRef, softMeasures } from './photo2room.js';
import { APPLIANCES, OPENINGS, ROOM_TYPES, WALLS, dimsOf, itemBox } from './room.js';
import { PRODUCTS } from './model.js';
import { PHOTO_SCHEMA, PHOTO_SYSTEM, aiError, aiKey, aiSettings, ask, cleanPhoto, imagePart, photoRequest } from './ai.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round, MAXPX = 1600;
const COL = { b: '#e0793a', l: '#3b8fd0', r: '#8a5fc4', free: '#3f9a62' };
const FACE = { door: 'Дверца', drawer: 'Ящик', glass: 'Стекло', open: 'Открыто' };

export function createPhotoRoom({ onRoom, onSettings }) {
  let ov = null, st = null, mute = false;
  const fresh = () => ({ img: null, name: '', type: 'kitchen', marks: [], openings: [], items: [], ms: { H: '', W: '', D: '' }, segs: [], cur: null, snap: true, boxes: true, busy: false, err: '', note: null, view: null, sol: null, R: null, map: [], hist: [], comment: '' });

  // ---------- снимок ----------
  async function load(src, name) {
    try {
      const bmp = src instanceof Blob ? await createImageBitmap(src) : src, k = Math.min(1, MAXPX / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = R(bmp.width * k); c.height = R(bmp.height * k);
      const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data, gray = new Float32Array(c.width * c.height); for (let i = 0; i < gray.length; i++) gray[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
      const type = st.type; st = fresh(); st.type = type;
      Object.assign(st, { name: name || 'фото', img: { c, w: c.width, h: c.height, url: c.toDataURL('image/jpeg', 0.9), px: d, gray: { w: c.width, h: c.height, d: gray } } });
      box0(); calc();
    } catch { st.err = `«${name || 'Картинка'}» не открылась. Подойдут JPG, PNG или WebP.`; }
    draw();
  }
  // начальные линии: рамка задней стены и четыре линии к краям — их остаётся подвинуть
  function box0() {
    const { w, h } = st.img, x0 = w * 0.25, x1 = w * 0.75, y0 = h * 0.22, y1 = h * 0.72, L = (e, a, b, c, d) => ({ e, x1: a, y1: b, x2: c, y2: d });
    st.marks = [L('bc', x0, y0, x1, y0), L('bf', x0, y1, x1, y1), L('bl', x0, y0, x0, y1), L('br', x1, y0, x1, y1), L('lc', w * 0.04, h * 0.05, x0, y0), L('lf', w * 0.04, h * 0.95, x0, y1), L('rc', x1, y0, w * 0.96, h * 0.05), L('rf', x1, y1, w * 0.96, h * 0.95)];
  }
  const data = () => ({ roomType: st.type, lines: st.marks, openings: st.openings, items: st.items, seen: st.note?.seen, notes: st.note?.notes });
  const measures = () => [...(+st.ms.H > 0 ? [{ t: 'H', v: +st.ms.H / 1000 }] : []), ...(+st.ms.W > 0 ? [{ t: 'W', v: +st.ms.W / 1000 }] : []), ...st.segs.filter((s) => +s.v > 0).map((s) => ({ t: 'seg', v: +s.v / 1000, wall: s.wall === 'floor' ? null : s.wall, d: (+s.d || 0) / 1000, a: [s.x1, s.y1], b: [s.x2, s.y2] })), ...softMeasures(data())];
  function calc(full = true) {
    if (!st.img) return;
    st.miss = missing(st.marks);
    try { st.sol = st.miss.length > 1 && !st.sol ? null : solveRoom({ w: st.img.w, h: st.img.h, marks: st.marks, measures: measures() }); if (st.sol) fitSides(st.sol, data()); } catch { st.sol = null; }
    if (full && st.sol) build();
  }
  function build() {
    try { st.map = []; st.R = photoToRoom(data(), st.sol, { D: +st.ms.D || 0, colors: true, map: st.map }); } catch (e) { st.R = null; st.berr = e.message; }
  }
  const depthNow = () => st.R?.room.D || +st.ms.D || 4000;
  // средний цвет фасада на снимке (середина прямоугольника, без ручек и бликов — медиана)
  function colorOf(it) {
    const { w, h, px } = st.img, q = it.q, a = [[], [], []];
    for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const u = i / 16, v = j / 16, f = (k) => (q[k] * (1 - u) + q[k + 2] * u) * (1 - v) + (q[k + 6 - 0] * (1 - u) + q[k + 4] * u) * v, x = R(f(0)), y = R(f(1)); if (x < 0 || y < 0 || x >= w || y >= h) continue; const p = (y * w + x) * 4; for (let c = 0; c < 3; c++) a[c].push(px[p + c]); }
    if (a[0].length < 20) return null;
    return '#' + a.map((v) => { v.sort((x, y) => x - y); return (R(v[v.length >> 1] / 6) * 6).toString(16).padStart(2, '0'); }).join('');
  }
  const push = () => { st.hist.push(JSON.stringify({ marks: st.marks, openings: st.openings, items: st.items, segs: st.segs })); if (st.hist.length > 60) st.hist.shift(); };
  const undo = () => { const h = st.hist.pop(); if (h) { Object.assign(st, JSON.parse(h)); st.cur = null; calc(); draw(); } };

  // ---------- картинка ----------
  const objs = () => [...st.openings.map((o, i) => ({ k: 'o', i, o })), ...st.items.map((o, i) => ({ k: 'i', i, o }))];
  const curObj = () => (st.cur?.k === 'o' ? st.openings[st.cur.i] : st.cur?.k === 'i' ? st.items[st.cur.i] : null);
  function svgHtml() {
    const { w, h } = st.img, V = st.view || [0, 0, w, h], host = ov?.querySelector('.pr-stage'), z = Math.max(V[2] / (host?.clientWidth || 900), V[3] / (host?.clientHeight || 640)), px = (n) => n * z;
    const seg = (a, b, c) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${c}/>`;
    let s = `<image href="${st.img.url}" width="${w}" height="${h}"/>`;
    if (st.sol) for (const e of wire(st.sol.cam, depthNow() / 1000)) s += seg(e.a, e.b, `class="pr-w" stroke-width="${px(1.4)}" stroke-dasharray="${px(5)} ${px(5)}"`);
    if (st.boxes && st.sol && st.R) for (const it of st.R.items) { const b = itemBox(st.R, it), c = COL[it.wall] || COL.free; for (const [a, e] of boxWire(st.sol.cam, [b[0], b[1], b[2], b[3], b[4], b[5]])) s += seg(a, e, `stroke="${c}" stroke-opacity=".75" stroke-width="${px(1)}"`); }
    for (const { k, i, o } of objs()) {
      const on = st.cur?.k === k && st.cur.i === i, c = COL[o.wall] || COL.free, p = []; for (let j = 0; j < 4; j++) p.push([o.q[j * 2], o.q[j * 2 + 1]]);
      s += `<polygon points="${p.map((v) => v.join()).join(' ')}" data-pq="${k}${i}" fill="${c}" fill-opacity="${on ? 0.22 : 0.07}" stroke="${c}" stroke-width="${px(on ? 2.4 : 1.4)}" ${k === 'o' ? `stroke-dasharray="${px(7)} ${px(3)}"` : ''}/>`;
      if (on) s += p.map((v, j) => `<circle class="pr-h" data-pc="${k}${i}.${j}" cx="${v[0]}" cy="${v[1]}" r="${px(7)}" stroke="${c}" stroke-width="${px(2.5)}"/>`).join('');
    }
    st.marks.forEach((m, i) => {
      const on = st.cur?.k === 'm' && st.cur.i === i, bad = st.sol && st.sol.per[i] > 12;
      s += `<g class="pr-m${on ? ' on' : ''}${bad ? ' bad' : ''}"><line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke="transparent" stroke-width="${px(14)}" data-pm="${i}"/><line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" class="ln" stroke-width="${px(on ? 3.4 : 2.2)}"/>
        ${[1, 2].map((n) => `<circle class="pr-h" data-pe="${i}.${n}" cx="${m['x' + n]}" cy="${m['y' + n]}" r="${px(on ? 7 : 5)}" stroke-width="${px(2)}"/>`).join('')}</g>`;
    });
    st.segs.forEach((m, i) => { const on = st.cur?.k === 's' && st.cur.i === i; s += `<g class="pr-s${on ? ' on' : ''}"><line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke-width="${px(3)}" data-ps="${i}"/>${[1, 2].map((n) => `<circle class="pr-h" data-pse="${i}.${n}" cx="${m['x' + n]}" cy="${m['y' + n]}" r="${px(7)}" stroke-width="${px(2.5)}"/>`).join('')}<text x="${(m.x1 + m.x2) / 2}" y="${(m.y1 + m.y2) / 2 - px(8)}" font-size="${px(13)}" text-anchor="middle">${esc(m.v || '?')} мм</text></g>`; });
    const lab = curLabel(); if (lab) s += `<text class="pr-l" x="${lab[1]}" y="${lab[2] - px(9)}" font-size="${px(13)}" stroke-width="${px(3)}" text-anchor="middle">${esc(lab[0])}</text>`;
    return `<svg viewBox="${V.join(' ')}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Фото с отметками">${s}</svg>`;
  }
  const sizeText = (o, k) => { if (k === 'i') { const it = st.map[st.items.indexOf(o)]; if (it) { const d = dimsOf(it); return `${d.W} × ${d.H} × ${d.D}`; } } else { const e = st.R?.openings.find((v) => v.src === st.openings.indexOf(o)); if (e) return `${e.w} × ${e.h}`; } return '—'; };
  function curLabel() { const o = curObj(); return o ? [sizeText(o, st.cur.k) + ' мм', (o.q[0] + o.q[2]) / 2, Math.min(o.q[1], o.q[3])] : null; }

  // ---------- панель ----------
  const refOptions = (type, cur) => { // весь каталог этого вида помещения, затем остальные
    const g = {}, seen = new Set(), add = (t) => { for (const [n, rows] of Object.entries(ROOM_TYPES[t].catalog)) for (const c of rows) { const r = rowRef(c); if (seen.has(r)) continue; seen.add(r); (g[n] ||= []).push([r, c.name || (c.a ? APPLIANCES[c.a].name : PRODUCTS[c.k].name)]); } };
    add(type); for (const t of Object.keys(ROOM_TYPES)) add(t);
    if (cur && !seen.has(cur)) (g['Другое'] ||= []).push([cur, cur]);
    return Object.entries(g).map(([n, rows]) => `<optgroup label="${esc(n)}">${rows.map(([r, t]) => `<option value="${r}" ${r === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join('');
  };
  const objName = (o) => o.name || (o.kind ? OPENINGS[o.kind] : (() => { const c = rowFor(st.type, o.ref, 600); return c?.name || (c?.a ? APPLIANCES[c.a].name : PRODUCTS[c?.k]?.name) || 'Предмет'; })());
  function resHtml() {
    const s = st.sol, r = st.R; if (!s) return `<p class="fl-err">Не хватает: ${st.miss.map((t) => `<span>${t}</span>`).join(', ')}.</p>`;
    const W = r?.room.W ?? R(s.W), H = r?.room.H ?? R(s.H), D = r?.room.D ?? 0;
    const worst = Math.max(0, ...s.per), out = [];
    if (!s.scaled) out.push('<p class="pr-warn"><b>Это примерные размеры.</b> По снимку без линейки размер узнать нельзя. Впишите один настоящий размер — остальные пересчитаются.</p>');
    if (!s.okW) out.push('<p class="fl-dim">Одной из боковых стен на снимке нет: ширина взята по последнему предмету. Измерьте и впишите ширину комнаты.</p>');
    if (!+st.ms.D) out.push('<p class="fl-dim">Глубина — сколько видно на снимке: стена за спиной у фотографа не видна.</p>');
    if (s.off) out.push('<p class="fl-err">Введённые размеры не сходятся со снимком или между собой. Проверьте числа и концы отрезков.</p>');
    else if (s.weak) out.push('<p class="fl-dim">Чтобы посчитать точнее, добавьте ещё линии в глубину: край столешницы, бок шкафа, стык стены с полом.</p>');
    if (worst > 12) out.push('<p class="fl-err">Красная линия не сходится с остальными: проверьте, где она стоит, или уберите её.</p>');
    return `<div class="pr-res"><div><b>${W}</b><span>ширина</span></div><div><b>${H}</b><span>высота</span></div><div><b>${D}</b><span>глубина</span></div></div>${out.join('')}`;
  }
  function curHtml() {
    const c = st.cur; if (!c) return '';
    if (c.k === 'm') { const m = st.marks[c.i]; return `<div class="pr-cur"><label>Что это за линия<select data-pf="e">${Object.entries(EDGES).map(([k, e]) => `<option value="${k}" ${k === m.e ? 'selected' : ''}>${e.name}</option>`).join('')}</select></label><button data-p="del">Убрать линию</button></div>`; }
    if (c.k === 's') { const m = st.segs[c.i]; return `<div class="pr-cur"><label>Длина отрезка, мм<input type="number" data-pf="v" value="${esc(m.v)}"></label><label>Где он лежит<select data-pf="wall">${[['b', 'Задняя стена'], ['l', 'Левая стена'], ['r', 'Правая стена'], ['floor', 'Пол']].map(([k, t]) => `<option value="${k}" ${k === m.wall ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${m.wall === 'floor' ? '' : `<label>От стены, мм<input type="number" data-pf="d" value="${esc(m.d || 0)}" title="0 — на самой стене; фасады нижних шкафов — около 580"></label>`}<button data-p="del">Убрать отрезок</button></div>`; }
    const o = curObj(); if (!o) return '';
    const wallSel = (list) => `<label>Стена<select data-pf="wall">${list.map((k) => `<option value="${k}" ${k === o.wall ? 'selected' : ''}>${k === 'free' ? 'Стоит отдельно' : WALLS[k]}</option>`).join('')}</select></label>`;
    if (c.k === 'o') return `<div class="pr-cur"><label>Что это<select data-pf="kind">${Object.entries(OPENINGS).map(([k, t]) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${wallSel(['b', 'l', 'r'])}<p class="fl-dim">${sizeText(o, 'o')} мм</p><button data-p="del">Убрать</button></div>`;
    const row = rowFor(st.type, o.ref, 600), cab = row?.k && PRODUCTS[row.k].type === 'cabinet';
    return `<div class="pr-cur"><label>Что это<select data-pf="ref">${refOptions(st.type, o.ref)}</select></label><label>Название<input data-pf="name" value="${esc(o.name || '')}" placeholder="как в каталоге"></label>${wallSel(['b', 'l', 'r', 'free'])}<p class="fl-dim">${sizeText(o, 'i')} мм</p>
      ${cab ? `<div class="pr-rows"><b>Фасад сверху вниз</b>${(o.rows || []).map((_, i, a) => { const j = a.length - 1 - i, r = a[j]; return `<div><select data-pr="${j}.kind" aria-label="Вид фасада">${Object.entries(FACE).map(([k, t]) => `<option value="${k}" ${k === r.kind ? 'selected' : ''}>${t}</option>`).join('')}</select><input type="number" data-pr="${j}.h" value="${R(r.h)}" title="Доля по высоте" aria-label="Доля по высоте">${r.kind === 'door' || r.kind === 'glass' ? `<select data-pr="${j}.n" aria-label="Створок">${[1, 2, 3].map((n) => `<option ${n === (r.n || 1) ? 'selected' : ''}>${n}</option>`).join('')}</select>` : '<i></i>'}<button class="x" data-prx="${j}" aria-label="Убрать ряд">×</button></div>`; }).join('')}<button data-p="row">+ ряд</button></div>` : ''}
      <button data-p="del">Убрать предмет</button></div>`;
  }
  function aiHtml() {
    const s = aiSettings();
    if (!s.on || !s.model) return `<details class="pr-ai"><summary>Разметить с помощью ИИ</summary><p class="fl-dim">Помощник сам расставит линии, окна и мебель по снимку, а вы поправите. Он выключен: нужен ваш ключ Claude.</p><button data-p="settings">Настроить ИИ-помощника</button></details>`;
    const p = st.part, busy = st.busy;
    return `<details class="pr-ai" open><summary>Разметить с помощью ИИ</summary>
      <label class="ai-cm">Пояснение (необязательно)<textarea data-pc-t rows="2" placeholder="Например: холодильник встроен в левый пенал">${esc(st.comment)}</textarea></label>
      <p class="fl-dim">Будет отправлено в Anthropic по вашему ключу: этот снимок${p ? ` (JPEG ${p.w} × ${p.h}, ${Math.max(1, R(p.bytes / 1024))} КБ)` : ''}, вид помещения, пояснение и список каталога. Убедитесь, что на снимке нет людей и чужих личных данных. Модель: ${esc(s.model)}.</p>
      <button class="pri" data-p="ai" ${busy ? 'disabled' : ''}>${busy ? 'ИИ смотрит… (до минуты)' : 'Отправить и разметить'}</button></details>`;
  }
  function panelHtml() {
    const nM = st.marks.length, sel = (k, i) => (st.cur?.k === k && st.cur.i === i ? ' on' : '');
    return `${st.err ? `<p class="fl-err">${esc(st.err)}</p>` : ''}${aiHtml()}
      ${st.note?.seen ? `<p class="fl-dim"><b>Что увидел ИИ:</b> ${esc(st.note.seen)}${st.note.notes ? `<br><b>Что пришлось додумать:</b> ${esc(st.note.notes)}` : ''}</p>` : ''}
      <section><h3>1. Линии комнаты</h3><p class="fl-dim">Подвиньте линии на стыки стен, пола и потолка. Каких не видно — уберите. Пунктир — комната, как её поняла программа.</p>
        <div class="pr-chips">${st.marks.map((m, i) => `<button data-psel="m${i}" class="${sel('m', i)}${st.sol?.per[i] > 12 ? ' bad' : ''}">${EDGES[m.e].name}</button>`).join('')}</div>
        ${st.cur?.k === 'm' ? curHtml() : ''}
        <select data-padd aria-label="Добавить линию"><option value="">+ добавить линию…</option>${Object.entries(EDGES).map(([k, e]) => `<option value="${k}">${e.name}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" data-pt="snap" ${st.snap ? 'checked' : ''}> Прилипать к границам на снимке</label></section>
      <section><h3>2. Настоящий размер</h3><p class="fl-dim">Достаточно одного — чем он длиннее, тем точнее.</p>
        <div class="pr-ms">${[['H', 'Потолок'], ['W', 'Задняя стена'], ['D', 'Глубина']].map(([k, t]) => `<label>${t}<input type="number" data-pms="${k}" value="${esc(st.ms[k])}" placeholder="мм"></label>`).join('')}</div>
        <div class="pr-chips">${st.segs.map((s, i) => `<button data-psel="s${i}" class="${sel('s', i)}">Отрезок ${i + 1}: ${esc(s.v || '?')} мм</button>`).join('')}<button data-p="seg">+ отрезок на фото</button></div>
        ${st.cur?.k === 's' ? curHtml() : ''}<div data-pres>${resHtml()}</div></section>
      <section><h3>3. Окна, двери и мебель</h3>
        <label>Вид помещения<select data-pt="type">${Object.entries(ROOM_TYPES).map(([k, t]) => `<option value="${k}" ${k === st.type ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label>
        <div class="pr-list">${objs().map(({ k, i, o }) => `<button data-psel="${k}${i}" class="${sel(k, i)}"><i style="background:${COL[o.wall] || COL.free}"></i><span>${esc(objName(o))}</span><small>${sizeText(o, k)}</small></button>${sel(k, i) ? curHtml() : ''}`).join('')}</div>
        <div class="pr-chips"><button data-p="add-item">+ предмет</button><button data-p="add-window">+ окно</button><button data-p="add-door">+ дверь</button></div></section>`;
  }
  function draw() {
    if (!ov) return;
    const y = ov.querySelector('.pr-side')?.scrollTop || 0, f = document.activeElement;
    if (ov.contains(f) && f !== ov) { mute = true; f.blur(); mute = false; } // иначе уход фокуса во время перерисовки вызовет ещё одну
    ov.innerHTML = `<div class="pr-dlg" role="dialog" aria-modal="true" aria-label="Комната по фото"><div class="pr-top"><h2>Комната по фото</h2>${st.img ? `<button data-p="other">Другое фото</button><button data-p="undo" ${st.hist.length ? '' : 'disabled'}>Отменить</button><button data-p="fit" ${st.view ? '' : 'disabled'}>Весь снимок</button><label class="chk"><input type="checkbox" data-pt="boxes" ${st.boxes ? 'checked' : ''}> Показать, что получится</label>` : ''}<span></span>${st.img ? `<button class="pri" data-p="open" ${st.R && st.sol ? '' : 'disabled'}>Построить комнату</button>` : ''}<button class="x" data-p="close" aria-label="Закрыть">×</button></div>
      ${st.img ? `<div class="pr-main"><div class="pr-stage">${''}</div><div class="pr-side">${panelHtml()}</div></div>` : `<div class="pr-empty"><div class="ai-drop" data-p="pick" tabindex="0"><span class="ai-dhint">Перетащите сюда фото комнаты или нажмите, чтобы выбрать. Лучше всего снимок, где видны задняя стена, пол, потолок и хотя бы одна боковая стена.</span></div>${st.err ? `<p class="fl-err">${esc(st.err)}</p>` : ''}</div>`}
      <input type="file" accept="image/*" hidden data-pfile></div>`;
    if (st.img) stage(); const p = ov.querySelector('.pr-side'); if (p) p.scrollTop = y;
  }
  const stage = () => { const s = ov?.querySelector('.pr-stage'); if (s) s.innerHTML = svgHtml(); };
  const live = () => { stage(); const r = ov?.querySelector('[data-pres]'); if (r) r.innerHTML = resHtml(); };

  // ---------- правка мышью ----------
  const at = (e) => { const s = ov.querySelector('.pr-stage svg'), M = s.getScreenCTM().inverse(); return [e.clientX * M.a + M.e, e.clientY * M.d + M.f]; };
  const setQ = (o, p) => { o.q = p.flat(); };
  // угол тянут — прямоугольник остаётся прямоугольником на своей стене (по найденной камере)
  function dragCorner(o, j, pt, k) {
    const P = [0, 1, 2, 3].map((i) => [o.q[i * 2], o.q[i * 2 + 1]]); P[j] = pt;
    if (st.sol && o.wall !== 'free') {
      const c = k === 'i' && rowFor(st.type, o.ref, 600), d = c ? o.d || depthOf(c) : 0, [ax, v] = planeOf(st.sol.cam, o.wall, d / 1000), A = hit(st.sol.cam, pt, ax, v), B = hit(st.sol.cam, P[(j + 2) % 4], ax, v);
      if (A && B) { const h = ax === 2 ? 0 : 2, mk = (s, y) => { const q = [0, 0, 0]; q[ax] = v; q[h] = s; q[1] = y; return project(st.sol.cam, q); }; const N = [[0, 0], [1, 0], [1, 1], [0, 1]], s = [], y = []; s[N[j][0]] = A[h]; s[1 - N[j][0]] = B[h]; y[N[j][1]] = A[1]; y[1 - N[j][1]] = B[1]; const Q = N.map(([a, b]) => mk(s[a], y[b])); if (Q.every(Boolean)) { setQ(o, Q); return; } }
    }
    if (j === 0 || j === 3) P[j === 0 ? 3 : 0][0] = pt[0]; else P[j === 1 ? 2 : 1][0] = pt[0];
    setQ(o, P);
  }
  let drag = null;
  function down(e) {
    const t = e.target, D = t.dataset || {}; if (!t.closest?.('.pr-stage')) return;
    const p = at(e); e.preventDefault(); ov.querySelector('.pr-side :focus')?.blur();
    const pick = (k, i) => { if (st.cur?.k !== k || st.cur.i !== i) { st.cur = { k, i }; } };
    if (D.pe) { const [i, n] = D.pe.split('.').map(Number); pick('m', i); drag = { o: st.marks[i], n, m: true }; }
    else if (D.pse) { const [i, n] = D.pse.split('.').map(Number); pick('s', i); drag = { o: st.segs[i], n }; }
    else if (D.pc) { const [a, j] = D.pc.split('.'), k = a[0], i = +a.slice(1); drag = { q: true, o: (k === 'o' ? st.openings : st.items)[i], j: +j, k }; }
    else if (D.pm !== undefined) { pick('m', +D.pm); drag = { o: st.marks[+D.pm], n: 0, m: true, p }; }
    else if (D.ps !== undefined) { pick('s', +D.ps); drag = { o: st.segs[+D.ps], n: 0, p }; }
    else if (D.pq) { const k = D.pq[0], i = +D.pq.slice(1); pick(k, i); drag = { q: true, o: (k === 'o' ? st.openings : st.items)[i], j: -1, k, p }; }
    else { drag = { pan: [e.clientX, e.clientY], v: (st.view || [0, 0, st.img.w, st.img.h]).slice() }; }
    if (!drag.pan) push(); drag.id = e.pointerId; ov.querySelector('.pr-stage').setPointerCapture?.(e.pointerId); stage();
  }
  let raf = 0;
  function move(e) {
    if (!drag) return;
    if (drag.pan) { if (!st.view) return; const s = ov.querySelector('.pr-stage svg').getScreenCTM().a; st.view = [drag.v[0] - (e.clientX - drag.pan[0]) / s, drag.v[1] - (e.clientY - drag.pan[1]) / s, drag.v[2], drag.v[3]]; stage(); return; }
    const p = at(e), o = drag.o; drag.moved = true;
    if (drag.q) { if (drag.j >= 0) dragCorner(o, drag.j, p, drag.k); else { const d = [p[0] - drag.p[0], p[1] - drag.p[1]]; o.q = o.q.map((v, i) => v + d[i % 2]); drag.p = p; } }
    else if (drag.n) { o['x' + drag.n] = p[0]; o['y' + drag.n] = p[1]; } else { const d = [p[0] - drag.p[0], p[1] - drag.p[1]]; o.x1 += d[0]; o.x2 += d[0]; o.y1 += d[1]; o.y2 += d[1]; drag.p = p; }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!ov) return; if (drag && !drag.q) calc(false); live(); });
  }
  function up() {
    if (!drag) return; const d = drag; drag = null; if (d.pan) return;
    if (!d.moved) st.hist.pop(); else if (d.m && st.snap) Object.assign(d.o, snapLine(st.img.gray, d.o, 7));
    if (d.moved && d.k === 'i' && d.q) d.o.color = colorOf(d.o);
    calc(); draw();
  }
  function wheel(e) {
    if (!e.target.closest('.pr-stage') || !st.img) return; e.preventDefault();
    const { w, h } = st.img, V = st.view || [0, 0, w, h], p = at(e), k = Math.max(0.12, Math.min(1, (V[2] / w) * Math.exp(e.deltaY * 0.0015))) / (V[2] / w);
    st.view = V[2] * k >= w * 0.999 ? null : [p[0] - (p[0] - V[0]) * k, p[1] - (p[1] - V[1]) * k, V[2] * k, V[3] * k]; stage(); ov.querySelector('[data-p="fit"]').disabled = !st.view;
  }

  // ---------- добавить ----------
  function addQuad(wall, w, h, y, d) { // обычный размер на стене, посередине
    const s = st.sol; if (!s) { const { w: a, h: b } = st.img; return [a * 0.4, b * 0.4, a * 0.6, b * 0.4, a * 0.6, b * 0.7, a * 0.4, b * 0.7]; }
    const x = s.cam.W / 2, Q = [[x - w / 2, y + h], [x + w / 2, y + h], [x + w / 2, y], [x - w / 2, y]].map(([a, b]) => project(s.cam, [a, b, d])); return Q.every(Boolean) ? Q.flat() : [100, 100, 300, 100, 300, 300, 100, 300];
  }
  function act(a) {
    const T = ROOM_TYPES[st.type];
    if (a === 'close') return close();
    if (a === 'settings') { close(); onSettings?.(); return; }
    if (a === 'pick' || a === 'other') { ov.querySelector('[data-pfile]').click(); return; }
    if (a === 'undo') return undo();
    if (a === 'fit') { st.view = null; draw(); return; }
    if (a === 'ai') return goAi();
    if (a === 'open') { const r = st.R; close(true); onRoom(r); return; }
    push();
    if (a === 'del') { const L = { m: st.marks, s: st.segs, o: st.openings, i: st.items }[st.cur.k]; L.splice(st.cur.i, 1); st.cur = null; }
    if (a === 'seg') { const { w, h } = st.img; st.segs.push({ x1: w * 0.4, y1: h * 0.5, x2: w * 0.6, y2: h * 0.5, wall: 'b', d: 0, v: '' }); st.cur = { k: 's', i: st.segs.length - 1 }; }
    if (a === 'add-window' || a === 'add-door') { const win = a === 'add-window'; st.openings.push({ kind: win ? 'window' : 'door', wall: 'b', q: addQuad('b', win ? 1.2 : 0.8, win ? 1.4 : 2.05, win ? 0.85 : 0, 0) }); st.cur = { k: 'o', i: st.openings.length - 1 }; }
    if (a === 'add-item') { const c = Object.values(T.catalog).flat().find((x) => x.k && !isFreeRow(x)) || Object.values(T.catalog).flat()[0], P = c.k ? PRODUCTS[c.k] : APPLIANCES[c.a]; st.items.push({ ref: rowRef(c), wall: 'b', name: '', rows: [], q: addQuad('b', (c.W || P.W) / 1000, P.H / 1000, 0, depthOf(c) / 1000) }); const o = st.items[st.items.length - 1]; o.color = colorOf(o); st.cur = { k: 'i', i: st.items.length - 1 }; }
    if (a === 'row') { const o = curObj(); (o.rows ||= []).push({ kind: 'door', n: 1, h: o.rows.length ? R(o.rows.reduce((s, r) => s + r.h, 0) / o.rows.length) : 700 }); }
    calc(); draw();
  }
  async function goAi() {
    const s = aiSettings(), key = await aiKey();
    if (!key) { st.err = 'Ключ не найден. Откройте настройки ИИ-помощника.'; draw(); return; }
    const caps = s.models.find((m) => m.id === s.model) || null, me = st, type = st.type;
    st.busy = true; st.err = ''; draw();
    try {
      const p = await part(), r = await ask({ key, model: s.model, caps, system: PHOTO_SYSTEM, text: photoRequest({ w: p.w, h: p.h, type, comment: st.comment.trim(), H: +st.ms.H || 0 }), images: [{ type: p.type, data: p.data }], schema: PHOTO_SCHEMA });
      if (st !== me) return;
      apply(cleanPhoto(r.data, st.img.w / p.w, st.img.w, st.img.h));
    } catch (e) { if (st === me) st.err = aiError(e); }
    me.busy = false; if (st === me) draw();
  }
  async function part() { const { w, h, c } = st.img, k = Math.min(1568, Math.sqrt((1.15e6 * Math.max(w, h)) / Math.min(w, h))); return (st.part = await imagePart(c, Math.floor(k))); }
  // разметка (от ИИ) → на снимок; линии подтягиваются к границам рядом
  function apply(d) {
    push(); if (ROOM_TYPES[d.roomType]) st.type = d.roomType;
    const near = st.img.w * 0.007;
    if (d.lines.length >= 3) st.marks = d.lines.map((m) => (st.snap ? snapLine(st.img.gray, m, Math.max(4, R(near))) : m));
    st.openings = d.openings; st.items = d.items; st.items.forEach((o) => { o.color = colorOf(o); });
    st.note = { seen: d.seen, notes: d.notes }; st.cur = null; calc();
  }

  function close(keep) { ov?.remove(); ov = null; document.removeEventListener('keydown', onKey, true); if (!keep && !st?.img) st = null; }
  const onKey = (e) => {
    if (e.key === 'Escape' && !st.busy) { if (st.cur) { st.cur = null; draw(); } else close(); e.stopPropagation(); return; }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.cur) { e.preventDefault(); act('del'); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    e.stopPropagation();
  };
  // o: { image (Blob | canvas), name, type, data (готовая разметка) }
  async function open(o = {}) {
    if (ov) close(true);
    if (!st) st = fresh(); if (o.type && ROOM_TYPES[o.type] && !st.img) st.type = o.type;
    ov = document.createElement('div'); ov.className = 'pr-ov'; document.body.appendChild(ov);
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('pointerdown', down); ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
    ov.addEventListener('wheel', wheel, { passive: false });
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p],[data-psel],[data-prx]'); if (!b || b.disabled) return;
      if (b.dataset.psel) { const k = b.dataset.psel[0], i = +b.dataset.psel.slice(1); st.cur = st.cur?.k === k && st.cur.i === i ? null : { k, i }; draw(); return; }
      if (b.dataset.prx) { push(); curObj().rows.splice(+b.dataset.prx, 1); calc(); draw(); return; }
      act(b.dataset.p);
    });
    ov.addEventListener('change', (e) => {
      if (mute) return;
      const D = e.target.dataset, v = e.target.value;
      if (D.pfile !== undefined) { const f = e.target.files[0]; if (f) load(f, f.name); return; }
      if (D.padd !== undefined && v) { push(); const { w, h } = st.img, y = v[1] === 'y' || v === 'bl' || v === 'br'; st.marks.push(y ? { e: v, x1: w / 2, y1: h * 0.3, x2: w / 2, y2: h * 0.7 } : { e: v, x1: w * 0.35, y1: h / 2, x2: w * 0.65, y2: h / 2 }); st.cur = { k: 'm', i: st.marks.length - 1 }; calc(); draw(); return; }
      if (D.pt) { if (D.pt === 'type') st.type = v; else st[D.pt] = e.target.checked; calc(); draw(); return; }
      if (D.pms) { st.ms[D.pms] = v; calc(); draw(); return; }
      if (D.pr) { push(); const [j, f] = D.pr.split('.'); curObj().rows[+j][f] = f === 'kind' ? v : Math.max(1, +v || 1); calc(); draw(); return; }
      if (D.pf) { push(); const o1 = st.cur.k === 'm' ? st.marks[st.cur.i] : st.cur.k === 's' ? st.segs[st.cur.i] : curObj(); o1[D.pf] = v; calc(); draw(); }
    });
    ov.addEventListener('input', (e) => { const D = e.target.dataset; if (D.pcT !== undefined) st.comment = e.target.value; if (D.pms) { st.ms[D.pms] = e.target.value; calc(); live(); } });
    ov.addEventListener('dragover', (e) => { e.preventDefault(); ov.querySelector('.ai-drop')?.classList.add('over'); });
    ov.addEventListener('drop', (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].find((x) => /^image\//.test(x.type)); if (f) load(f, f.name); });
    ov.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) load(f, f.name); });
    draw();
    if (o.image) await load(o.image, o.name);
    if (st.img && aiSettings().on) { await part(); draw(); }
  }
  return { open, close, st: () => st, apply: (d) => { apply(cleanPhoto(d, 1, st.img.w, st.img.h)); draw(); } };
}
