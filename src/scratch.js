// Вкладка «С нуля»: изделие собирается из отдельных панелей.
// Три вида как на чертеже (спереди, слева, сверху). Деталь тянется мышью в любом виде,
// края — за квадратики; прилипает к сетке и к краям других деталей (Alt — без прилипания).
// Справа точные размеры, положение, кромка, копии и фурнитура.
// Меняет только m.free (детали), m.hwFree (фурнитура вручную) и m.paint.

import { FREE_MATS, freePart, freeBox, toFree, newProduct, normalizeFree } from './model.js';
import { freeDims } from './rules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (v) => Math.round(v * 10) / 10;
const AXI = { x: 0, y: 1, z: 2 };
const AXN = ['Ширина', 'Высота', 'Глубина'];
const POSN = ['X — от левого края', 'Y — от пола', 'Z — от задней стороны'];
const DIRS = { 'x+': 'вправо', 'x-': 'влево', 'y+': 'вверх', 'y-': 'вниз', 'z+': 'вперёд', 'z-': 'назад' };
// виды: какие оси мира лежат по горизонтали (h) и вертикали (v) экрана, и знак
const VIEWS = {
  front: { name: 'Спереди', h: 0, v: 1, vs: -1 },
  side: { name: 'Слева', h: 2, v: 1, vs: -1 },
  top: { name: 'Сверху', h: 0, v: 2, vs: 1 },
};

export function createScratch(host, { get, commit, getSel, setSel, getIssues = () => [] }) {
  const st = { step: 10, drag: null, rep: { n: 1, dir: 'x+', gap: 300 }, mv: [0, 0, 0] };
  let geo = null; // расположение видов на холсте

  function render() {
    const { m } = get();
    if (m.type !== 'free') { host.innerHTML = intro(m); return; }
    host.innerHTML = `<div class="dz-main">
        <div class="dz-bar fz-bar">
          <b>С нуля</b>
          <span class="fz-add">
            <button data-fa="add" data-v="side" title="Вертикальная панель: бок или перегородка">+ Бок</button>
            <button data-fa="add" data-v="shelf" title="Горизонтальная панель: полка, дно, крыша">+ Полка</button>
            <button data-fa="add" data-v="back" title="Задняя стенка из ХДФ за всем изделием">+ Задняя</button>
            <button data-fa="add" data-v="door" title="Дверь на петлях спереди">+ Дверь</button>
            <button data-fa="add" data-v="legs" title="Четыре опоры под изделием">+ Опоры</button>
            <button data-w-dxf title="Замкнутые контуры чертежа станут деталями">Из DXF…</button>
          </span>
          <label class="inl">Шаг<select data-fk="step">${[1, 5, 10, 32, 50].map((s) => `<option ${s === st.step ? 'selected' : ''}>${s}</option>`).join('')}</select> мм</label>
          <span class="fz-tip hint">Тяните деталь мышью · края — за квадратики · Alt — без прилипания · стрелки — сдвиг</span>
        </div>
        <div class="dz-canvas"><svg class="dz-svg fz-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      </div>
      <aside class="dz-insp">${inspector(m)}</aside>`;
    drawSvg();
  }

  function intro(m) {
    return `<div class="dz-empty fz-intro"><h2>Собрать с нуля</h2>
      <p>Здесь изделие собирается из отдельных панелей — как из конструктора: любую деталь можно поставить куда угодно, задать точные размеры, кромку и материал. Подходит для нестандартной мебели, которой нет в списке изделий.</p>
      <div class="fz-cards">
        <form class="fz-card" data-ff="box"><b>Начать с коробки</b><span>Два бока, дно, крыша и задняя стенка — дальше добавляйте полки, перегородки, двери.</span>
          <div class="dims"><label>Ширина<input name="W" type="number" value="800"></label><label>Высота<input name="H" type="number" value="720"></label><label>Глубина<input name="D" type="number" value="400"></label></div>
          <button class="pri">Создать коробку</button></form>
        <div class="fz-card"><b>Пустой лист</b><span>Ни одной детали — всё добавляете сами.</span><button data-fa="empty">Начать с пустого</button></div>
        <div class="fz-card"><b>Разобрать «${esc(m.name)}»</b><span>Текущее изделие превратится в набор деталей: их можно двигать как угодно. Правила (секции, отсеки) после этого не действуют, вернуть можно кнопкой ↶.</span><button data-fa="convert">Разобрать в детали</button></div>
      </div></div>`;
  }

  // ---------- Холст ----------
  function layout(m) {
    const W = Math.max(m.W, 100), H = Math.max(m.H, 100), D = Math.max(m.D, 100);
    const M = Math.max(W, H, D), G = 0.16 * M, pad = 0.07 * M;
    // спереди — слева вверху, вид слева — справа от него, сверху — под ним (как в ЕСКД)
    return { W, H, D, G, pad, org: { front: [0, 0], side: [W + G, 0], top: [0, H + G] }, vb: [-pad, -pad, W + G + D + 2 * pad, H + G + D + 2 * pad] };
  }
  // координаты мира → холст для вида v
  function toCanvas(v, b) {
    const V = VIEWS[v], [ox, oy] = geo.org[v];
    const lo = [b[0], b[1], b[2]], sz = [b[3], b[4], b[5]];
    const X = ox + lo[V.h];
    const Y = V.vs < 0 ? oy + geo.H - (lo[V.v] + sz[V.v]) : oy + lo[V.v];
    return [X, Y, sz[V.h], sz[V.v]];
  }
  const order = {
    front: (a, b) => (a.box[2] + a.box[5]) - (b.box[2] + b.box[5]),
    side: (a, b) => b.box[0] - a.box[0],
    top: (a, b) => (a.box[1] + a.box[4]) - (b.box[1] + b.box[4]),
  };

  function drawSvg(over) {
    const svg = host.querySelector('.fz-svg');
    if (!svg) return;
    const { m, built } = get();
    if (!over) geo = layout(m);
    const sel = new Set(getSel());
    const col = new Map(built.parts.map((p) => [p.key, p.color]));
    const bad = new Set(getIssues().filter((x) => x.level === 'error').flatMap((x) => x.keys));
    const fs = m.free.map((p) => (over?.has(p.id) ? { ...p, box: over.get(p.id) } : p));
    // u — сколько мм в одном пикселе экрана: подписи и квадратики одного размера при любом масштабе
    const cw = svg.clientWidth || 600, ch = svg.clientHeight || 500;
    const u = 1 / Math.min(cw / geo.vb[2], ch / geo.vb[3]);
    let s = '';
    for (const v of Object.keys(VIEWS)) {
      const [ox, oy] = geo.org[v], V = VIEWS[v];
      const ww = [geo.W, geo.H, geo.D][V.h], hh = [geo.W, geo.H, geo.D][V.v];
      s += `<g class="fz-view" data-view="${v}"><rect class="fz-bg" data-view="${v}" x="${ox - 6 * u}" y="${oy - 6 * u}" width="${ww + 12 * u}" height="${hh + 12 * u}"/>
        <text class="fz-vt" x="${ox - 6 * u}" y="${oy - 16 * u}" font-size="${12 * u}">${V.name} · ${R(ww)} × ${R(hh)} мм</text>`;
      for (const p of [...fs].sort(order[v])) {
        const [X, Y, w, h] = toCanvas(v, p.box);
        const on = sel.has(p.id);
        s += `<rect class="fz-p m-${p.mat} ${p.role === 'door' ? 'door' : ''} ${on ? 'on' : ''} ${bad.has(p.id) ? 'bad' : ''}" data-id="${p.id}" data-view="${v}" x="${X}" y="${Y}" width="${Math.max(w, 0.5)}" height="${Math.max(h, 0.5)}" style="fill:${col.get(p.id) || '#ddd'}"><title>${esc(p.name)} ${R(p.box[3])}×${R(p.box[4])}×${R(p.box[5])}</title></rect>`;
      }
      if (sel.size === 1) {
        const p = fs.find((x) => sel.has(x.id));
        if (p) {
          const [X, Y, w, h] = toCanvas(v, p.box), k = 10 * u;
          const hs = [];
          if (AXI[p.ax] !== V.h) hs.push([V.h, 0, X, Y + h / 2], [V.h, 1, X + w, Y + h / 2]);
          if (AXI[p.ax] !== V.v) hs.push([V.v, V.vs < 0 ? 1 : 0, X + w / 2, Y], [V.v, V.vs < 0 ? 0 : 1, X + w / 2, Y + h]);
          s += hs.map(([a, e, cx, cy]) => `<rect class="fz-h" data-ax="${a}" data-end="${e}" data-view="${v}" x="${cx - k / 2}" y="${cy - k / 2}" width="${k}" height="${k}"/>`).join('');
        }
      }
      s += '</g>';
    }
    svg.setAttribute('viewBox', geo.vb.join(' '));
    svg.innerHTML = s;
  }

  // ---------- Мышь ----------
  const svgPt = (svg, e) => { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  // сдвиг на холсте → сдвиг по осям мира
  const worldDelta = (v, dx, dy) => { const V = VIEWS[v], d = [0, 0, 0]; d[V.h] = dx; d[V.v] = dy * V.vs; return d; };
  // ближайший край другой детали в пределах порога
  function snapTo(vals, axis, others, thr) {
    let best = null;
    for (const o of others) for (const c of [o.box[axis], o.box[axis] + o.box[axis + 3]]) for (const v of vals) {
      const d = c - v;
      if (Math.abs(d) <= thr && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
    return best;
  }

  host.addEventListener('pointerdown', (e) => {
    const svg = e.target.closest('.fz-svg');
    if (!svg || e.button !== 0) return;
    const { m } = get();
    const v = e.target.dataset.view;
    const p0 = svgPt(svg, e);
    if (e.target.classList.contains('fz-h')) {
      const id = getSel()[0], p = m.free.find((x) => x.id === id);
      st.drag = { kind: 'size', v, ax: +e.target.dataset.ax, end: +e.target.dataset.end, id, orig: [...p.box], p0, svg };
    } else if (e.target.dataset.id) {
      const id = e.target.dataset.id, add = e.metaKey || e.ctrlKey || e.shiftKey;
      let sel = getSel();
      if (add) sel = sel.includes(id) ? sel.filter((k) => k !== id) : [...sel, id];
      else if (!sel.includes(id)) sel = [id];
      setSel(sel);
      if (!sel.includes(id)) { render(); return; }
      st.drag = { kind: 'move', v, ids: sel, id, add, orig: new Map(m.free.filter((x) => sel.includes(x.id)).map((x) => [x.id, [...x.box]])), p0, svg };
    } else { setSel([]); render(); return; }
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    drawSvg();
  });
  host.addEventListener('pointermove', (e) => {
    const d = st.drag;
    if (!d) return;
    const { m } = get();
    const p = svgPt(d.svg, e);
    const raw = worldDelta(d.v, p.x - d.p0.x, p.y - d.p0.y);
    const thr = 8 / d.svg.getScreenCTM().a, free = e.altKey;
    const V = VIEWS[d.v];
    const g = (x) => (free ? x : Math.round(x / st.step) * st.step);
    if (d.kind === 'move') {
      const others = m.free.filter((x) => !d.ids.includes(x.id));
      const dl = [0, 0, 0];
      for (const a of [V.h, V.v]) {
        if (Math.abs(raw[a]) < thr) continue; // по этой оси не тянули — не прилипаем
        dl[a] = g(raw[a]);
        if (!free) {
          const vals = [...d.orig.values()].flatMap((b) => [b[a] + raw[a], b[a] + b[a + 3] + raw[a]]);
          const sn = snapTo(vals, a, others, thr);
          if (sn !== null) dl[a] = raw[a] + sn;
        }
      }
      d.boxes = new Map([...d.orig].map(([id, b]) => { const n = [...b]; n[0] += dl[0]; n[1] += dl[1]; n[2] += dl[2]; return [id, n]; }));
      d.moved = dl.some((x) => Math.abs(x) > 0.01);
      const b = d.boxes.get(d.id);
      tip(`X ${R(b[0])} · Y ${R(b[1])} · Z ${R(b[2])} мм${d.ids.length > 1 ? ` · деталей: ${d.ids.length}` : ''}`);
    } else {
      const a = d.ax, b = [...d.orig];
      let edge = (d.end ? b[a] + b[a + 3] : b[a]) + raw[a];
      edge = free ? edge : Math.round(edge / st.step) * st.step;
      if (!free) { const sn = snapTo([(d.end ? d.orig[a] + d.orig[a + 3] : d.orig[a]) + raw[a]], a, m.free.filter((x) => x.id !== d.id), thr); if (sn !== null) edge = (d.end ? d.orig[a] + d.orig[a + 3] : d.orig[a]) + raw[a] + sn; }
      if (d.end) b[a + 3] = Math.max(1, edge - b[a]);
      else { const hi = b[a] + b[a + 3]; b[a] = Math.min(edge, hi - 1); b[a + 3] = hi - b[a]; }
      d.boxes = new Map([[d.id, b]]);
      d.moved = true;
      tip(`${AXN[a]}: ${R(b[a + 3])} мм`);
    }
    drawSvg(d.boxes);
  });
  const end = () => {
    const d = st.drag;
    if (!d) return;
    st.drag = null;
    if (d.moved && d.boxes) commit((m) => { m.free.forEach((x) => { if (d.boxes.has(x.id)) { x.box = d.boxes.get(x.id).map(R); delete x.src; } }); });
    else { if (d.kind === 'move' && !d.add && d.ids.length > 1) setSel([d.id]); render(); }
  };
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);
  const tip = (t) => { const el = host.querySelector('.fz-tip'); if (el) { el.textContent = t; el.classList.add('live'); } };

  // ---------- Инспектор ----------
  const num = (label, k, v, attrs = '') => `<label>${label}<input type="number" step="any" data-fb="${k}" value="${R(v)}" ${attrs}></label>`;
  function inspector(m) {
    const ids = getSel(), ps = m.free.filter((p) => ids.includes(p.id));
    const t = m.rules;
    const edgeOpt = (v) => [[0, 'нет'], ...[...new Set([t.edgeHidden, t.edgeVisible, +v || 0].filter(Boolean))].sort((a, b) => a - b).map((x) => [x, String(x).replace('.', ',')])].map(([x, l]) => `<option value="${x}" ${+v === +x ? 'selected' : ''}>${l}</option>`).join('');
    const rep = `<div class="dz-blk"><h3>Копии</h3>
      <div class="dims"><label>Сколько<input type="number" min="1" max="50" data-fr="n" value="${st.rep.n}"></label>
      <label>Куда<select data-fr="dir">${Object.entries(DIRS).map(([k, l]) => `<option value="${k}" ${k === st.rep.dir ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Промежуток<input type="number" step="any" data-fr="gap" value="${st.rep.gap}"></label></div>
      <p class="hint">Промежуток — свободное место между деталями, мм.</p>
      <div class="row2"><button class="pri" data-fa="repeat">Сделать копии</button><button data-fa="mirror" title="Отразить по ширине изделия, как левый бок → правый">Зеркально</button></div></div>`;
    if (!ps.length) {
      return `<div class="dz-head"><h2>Своё изделие</h2><p class="hint">${R(m.W)} × ${R(m.H)} × ${R(m.D)} мм · деталей: ${m.free.length}</p></div>
        <div class="dz-blk"><h3>Детали</h3><div class="fz-list">${m.free.map((p) => `<button data-fa="pick" data-id="${p.id}"><b>${esc(p.name)}</b><span>${R(freeDims(p).L)} × ${R(freeDims(p).Wd)} × ${R(freeDims(p).T)}</span></button>`).join('') || '<p class="hint">Пока пусто — добавьте панель кнопками сверху.</p>'}</div></div>
        <div class="dz-blk"><h3>Фурнитура вручную</h3>
          ${(m.hwFree || []).map((h, i) => `<div class="fz-hw"><input data-fh="name" data-i="${i}" value="${esc(h.name)}" aria-label="Название"><input type="number" min="0" data-fh="n" data-i="${i}" value="${h.n}" aria-label="Количество"><button class="x" data-fa="hw-del" data-i="${i}" aria-label="Убрать">×</button></div>`).join('')}
          <button class="add" data-fa="hw-add">+ строка</button>
          <p class="hint">Петли, ручки, конфирматы по стыкам и саморезы задней стенки считаются сами.</p></div>
        <div class="dz-blk"><h3>Начать заново</h3><div class="row2"><button data-fa="restart-box">Коробка ${R(m.W)}×${R(m.H)}×${R(m.D)}</button><button data-fa="empty">Пустой лист</button></div></div>`;
    }
    if (ps.length > 1) {
      return `<div class="dz-head"><h2>Выбрано деталей: ${ps.length}</h2><p class="hint">Cmd / Ctrl / Shift + щелчок — добавить или убрать деталь.</p></div>
        <div class="dz-blk"><h3>Материал</h3><select data-fm="mat">${opt(FREE_MATS, same(ps, 'mat'))}</select></div>
        <div class="dz-blk"><h3>Сдвинуть все</h3><div class="dims">${['X', 'Y', 'Z'].map((n, i) => `<label>${n}, мм<input type="number" step="any" data-fv="${i}" value="${st.mv[i]}"></label>`).join('')}</div><button data-fa="move-all">Сдвинуть</button></div>
        ${rep}
        <div class="dz-blk row2"><button data-fa="del">Удалить выбранные</button><button data-fa="clear">Снять выделение</button></div>`;
    }
    const p = ps[0], ai = AXI[p.ax];
    const mine = getIssues().map((x, i) => [x, i]).filter(([x]) => x.keys.includes(p.id));
    const probs = mine.length ? `<div class="dz-blk fz-probs">${mine.map(([x, i]) => `<div class="iss ${x.level}"><span class="lv">${x.level === 'error' ? 'Ошибка' : 'Замечание'}</span> ${esc(x.text)}<div class="fx">${x.fixes.map((f, fi) => `<button class="${fi ? '' : 'pri'}" data-act="iss-fix" data-i="${i}" data-f="${fi}">${esc(f.label)}</button>`).join('')}</div></div>`).join('')}</div>` : '';
    return probs + `<div class="dz-head"><h2><input class="fz-name" data-fn="name" value="${esc(p.name)}" aria-label="Название детали"></h2><p class="hint">${p.art ? `Позиция № ${esc(p.art)} · ` : ''}${R(freeDims(p).L)} × ${R(freeDims(p).Wd)} × ${R(freeDims(p).T)} мм · ${esc(p.matName || FREE_MATS[p.mat])}</p></div>
      <div class="dz-blk"><h3>Что это</h3>
        <div class="seg"><button data-fa="role" data-v="panel" aria-pressed="${p.role !== 'door'}">Панель</button><button data-fa="role" data-v="door" aria-pressed="${p.role === 'door'}">Дверь на петлях</button></div>
        ${p.role === 'door' ? `<div class="seg" style="margin-top:6px"><button data-fa="hinge" data-v="l" aria-pressed="${p.hinge !== 'r'}">Петли слева</button><button data-fa="hinge" data-v="r" aria-pressed="${p.hinge === 'r'}">Петли справа</button></div>` : ''}
        <label style="margin-top:8px">Материал<select data-fm="mat">${opt(FREE_MATS, p.mat)}</select></label></div>
      <div class="dz-blk"><h3>Как стоит</h3>
        <div class="seg">${[['x', 'Вертикально (бок)'], ['y', 'Лёжа (полка)'], ['z', 'Лицом вперёд (фасад)']].map(([k, l]) => `<button data-fa="ax" data-v="${k}" aria-pressed="${p.ax === k}">${l}</button>`).join('')}</div></div>
      <div class="dz-blk"><h3>Размеры, мм</h3><div class="dims">${[0, 1, 2].map((i) => num(i === ai ? 'Толщина' : AXN[i], i + 3, p.box[i + 3])).join('')}</div></div>
      <div class="dz-blk"><h3>Положение, мм</h3><div class="dims">${[0, 1, 2].map((i) => num(POSN[i].split(' — ')[0], i, p.box[i], `title="${POSN[i]}"`)).join('')}</div><p class="hint">X — от левого края, Y — от пола, Z — от задней стороны.</p></div>
      <div class="dz-blk"><h3>Кромка, мм</h3><div class="dims four">${['Д1', 'Д2', 'Ш1', 'Ш2'].map((n, i) => `<label>${n}<select data-fe="${i}">${edgeOpt(p.edges[i])}</select></label>`).join('')}</div><p class="hint">Д — длинные стороны, Ш — короткие.</p></div>
      ${rep}
      <div class="dz-blk row2"><button data-fa="del">Удалить деталь</button><button data-fa="clear">Снять выделение</button></div>`;
  }
  const opt = (o, cur) => `${cur == null ? '<option value="">разные</option>' : ''}${Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
  const same = (ps, k) => (ps.every((p) => p[k] === ps[0][k]) ? ps[0][k] : null);

  // ---------- Правки ----------
  const selIds = () => getSel();
  const editSel = (fn) => commit((m) => { m.free.filter((p) => selIds().includes(p.id)).forEach((p) => fn(p, m)); });
  // новая деталь: ставим по месту — полку между крайними боками, перегородку посередине и т. д.
  function newParts(kind, m) {
    const t = m.rules.t, fs = m.free;
    const W = fs.length ? m.W : 800, H = fs.length ? m.H : 720, D = fs.length ? m.D : 400;
    const sides = fs.filter((p) => p.ax === 'x' && p.role !== 'door' && p.mat === 'body').sort((a, b) => a.box[0] - b.box[0]);
    const flats = fs.filter((p) => p.ax === 'y' && p.mat === 'body').sort((a, b) => a.box[1] - b.box[1]);
    const L = sides[0], Rt = sides[sides.length - 1];
    const backZ = Math.max(0, ...fs.filter((p) => p.mat === 'back').map((p) => p.box[2] + p.box[5]));
    const z0 = L ? L.box[2] : backZ, d = L ? L.box[5] : D - backZ;
    const x0 = L && Rt !== L ? L.box[0] + L.box[3] : 0, x1 = L && Rt !== L ? Rt.box[0] : W;
    if (kind === 'side') {
      const y0 = flats.length ? flats[0].box[1] + flats[0].box[4] : 0, y1 = flats.length > 1 ? flats[flats.length - 1].box[1] : H;
      return [freePart({ name: fs.length ? 'Перегородка' : 'Бок', ax: 'x', box: [(x0 + x1) / 2 - t / 2, y0, z0, t, y1 - y0, d], edges: [2, 0, 0, 0] })];
    }
    if (kind === 'shelf') return [freePart({ name: 'Полка', ax: 'y', box: [x0, Math.round(H / 2 / st.step) * st.step, z0, x1 - x0, t, d - 20], edges: [2, 0, 0, 0] })];
    if (kind === 'back') return [freePart({ name: 'Задняя стенка', mat: 'back', ax: 'z', box: [0, flats[0] && !fs.some((p) => p.name === 'Опора') ? 0 : Math.min(...fs.map((p) => p.box[1]), H), -4, W, H, 4], edges: [0, 0, 0, 0] })];
    if (kind === 'door') {
      const bot = Math.min(...fs.filter((p) => p.mat === 'body' && p.name !== 'Опора').map((p) => p.box[1]), 0);
      return [freePart({ name: 'Дверь', mat: 'front', role: 'door', hinge: 'l', ax: 'z', box: [0, bot, D, W, H - bot, t], edges: [2, 2, 2, 2] })];
    }
    if (kind === 'legs') {
      const lw = 40, lh = 100, i = 30;
      return [[i, i], [W - i - lw, i], [i, D - i - lw], [W - i - lw, D - i - lw]].map(([x, z]) => freePart({ name: 'Опора', ax: 'x', box: [x, -lh, z, lw, lh, lw], edges: [0, 0, 0, 0] }));
    }
    return [];
  }
  function repeat(m) {
    const ids = selIds(), src = m.free.filter((p) => ids.includes(p.id));
    if (!src.length) return;
    const a = AXI[st.rep.dir[0]], sg = st.rep.dir[1] === '+' ? 1 : -1;
    const lo = Math.min(...src.map((p) => p.box[a])), hi = Math.max(...src.map((p) => p.box[a] + p.box[a + 3]));
    const stepA = (hi - lo) + (+st.rep.gap || 0);
    const made = [];
    for (let k = 1; k <= Math.max(1, Math.min(50, st.rep.n | 0)); k++) {
      for (const p of src) {
        const c = freePart({ ...JSON.parse(JSON.stringify(p)), id: undefined });
        c.id = freePart().id;
        c.box[a] += sg * k * stepA;
        if (m.paint[p.id]) m.paint[c.id] = m.paint[p.id];
        made.push(c);
      }
    }
    m.free.push(...made);
    return made.map((p) => p.id);
  }

  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fa]');
    if (!b) return;
    const a = b.dataset.fa, v = b.dataset.v;
    const { m, built } = get();
    if (a === 'empty') { commit(() => { replace(newProduct('free', { empty: true, W: 800, H: 720, D: 400 })); }); setSel([]); }
    if (a === 'restart-box') { const W = m.W, H = m.H, D = m.D; commit(() => { replace(newProduct('free', { W, H, D, t: m.rules.t })); }); setSel([]); }
    if (a === 'convert') { commit(() => { replace(toFree(m, built)); }); setSel([]); }
    if (a === 'add') { let ids = []; commit((m) => { const ps = newParts(v, m); m.free.push(...ps); ids = ps.map((p) => p.id); }); setSel(ids); render(); }
    if (a === 'pick') { setSel([b.dataset.id]); render(); }
    if (a === 'clear') { setSel([]); render(); }
    if (a === 'del') { const ids = selIds(); commit((m) => { m.free = m.free.filter((p) => !ids.includes(p.id)); ids.forEach((k) => delete m.paint[k]); }); setSel([]); render(); }
    if (a === 'role') editSel((p) => { p.role = v; if (v === 'door') { p.mat = 'front'; p.hinge ||= 'l'; if (p.name === 'Панель') p.name = 'Дверь'; } });
    if (a === 'hinge') editSel((p) => { p.hinge = v; });
    if (a === 'ax') editSel((p) => { const o = AXI[p.ax] + 3, n = AXI[v] + 3; [p.box[o], p.box[n]] = [p.box[n], p.box[o]]; p.ax = v; });
    if (a === 'repeat') { let ids = []; commit((m) => { ids = repeat(m) || []; }); setSel(ids); render(); }
    if (a === 'mirror') { let ids = []; commit((m) => { const src = m.free.filter((p) => selIds().includes(p.id)); const made = src.map((p) => { const c = freePart({ ...JSON.parse(JSON.stringify(p)), id: freePart().id }); c.box[0] = m.W - p.box[0] - p.box[3]; c.name = p.name.replace('левый', 'правый').replace('левая', 'правая'); if (c.role === 'door') c.hinge = p.hinge === 'r' ? 'l' : 'r'; return c; }); m.free.push(...made); ids = made.map((p) => p.id); }); setSel(ids); render(); }
    if (a === 'move-all') editSel((p) => { [0, 1, 2].forEach((i) => { p.box[i] += +st.mv[i] || 0; }); });
    if (a === 'hw-add') commit((m) => { m.hwFree.push({ name: 'Фурнитура', n: 1 }); });
    if (a === 'hw-del') commit((m) => { m.hwFree.splice(+b.dataset.i, 1); });
  });
  let replace = () => {};
  host.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-ff="box"]');
    if (!f) return;
    e.preventDefault();
    const v = (k, d) => +f[k].value > 50 ? +f[k].value : d;
    const { m } = get();
    commit(() => { replace(newProduct('free', { W: v('W', 800), H: v('H', 720), D: v('D', 400), body: m.decor?.body, front: m.decor?.front })); });
    setSel([]);
  });
  host.addEventListener('change', (e) => {
    const el = e.target, d = el.dataset;
    if (d.fk === 'step') { st.step = +el.value; return; }
    if (d.fr) { st.rep[d.fr] = d.fr === 'dir' ? el.value : +el.value; return; }
    if (d.fv != null) { st.mv[+d.fv] = +el.value || 0; return; }
    if (d.fn) { const v = el.value.trim(); if (v) editSel((p) => { p.name = v; }); }
    if (d.fm && el.value) editSel((p) => { p.mat = el.value; });
    if (d.fe != null) editSel((p) => { p.edges[+d.fe] = +el.value; });
    if (d.fb != null) {
      const k = +d.fb, v = parseFloat(el.value);
      if (!Number.isFinite(v) || (k >= 3 && v < 1)) { render(); return; }
      editSel((p) => { p.box[k] = v; });
    }
    if (d.fh) commit((m) => { const h = m.hwFree[+d.i]; if (h) h[d.fh] = d.fh === 'n' ? Math.max(0, +el.value || 0) : el.value; });
  });

  // клавиши: стрелки — сдвиг (Shift — ×10), PgUp/PgDn — вперёд/назад, Delete — удалить, Ctrl/Cmd+D — копия
  document.addEventListener('keydown', (e) => {
    if (host.hidden || get().m.type !== 'free' || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const ids = selIds();
    if (!ids.length) return;
    const k = st.step * (e.shiftKey ? 10 : 1);
    const mv = { ArrowLeft: [0, -k], ArrowRight: [0, k], ArrowUp: [1, k], ArrowDown: [1, -k], PageUp: [2, k], PageDown: [2, -k] }[e.key];
    if (mv) { e.preventDefault(); editSel((p) => { p.box[mv[0]] += mv[1]; }); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); commit((m) => { m.free = m.free.filter((p) => !ids.includes(p.id)); }); setSel([]); render(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); const keep = { ...st.rep }; st.rep = { n: 1, dir: 'x+', gap: st.step }; let n = []; commit((m) => { n = repeat(m) || []; }); st.rep = keep; setSel(n); render(); }
  });

  return { render, setReplace(fn) { replace = fn; } };
}

// для тестов: нормализация отдельно
export { normalizeFree, freeBox };
