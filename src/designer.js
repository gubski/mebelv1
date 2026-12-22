// Вкладка «Дизайнер»: интерьер шкафа на виде спереди без фасадов.
// Щелчок по отсеку — выбрать; полку можно тянуть мышью (шаг 32 мм, с Alt — без шага);
// справа точные размеры, наполнение, съёмные полки, внутренние ящики и аксессуары.
// Меняет только поля отсеков (h, fixed, fill, front, drawers, adj, inner, acc) и состав отсеков.

import { ACCESSORIES, INNER_SLOT, FILLS, FRONTS, DOOR_SYSTEMS, DOOR_MECH, compartment } from './model.js';
import { openings, setNodeSize } from './layout.js';
import { compAt, nodeName, sectionAt, shelfT } from './cfg.js';
import { joinOpening, spliceComps, splitOpening } from './divide.js';
import { freeElevation, freeInspector, freeDragTo, FRONTS_VIEW } from './designfree.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;
const ACC_ICON = {
  basket: '<path d="M3 8h18l-2 11H5z"/><path d="M7 8v11M11 8v11M15 8v11M19 8l-1 11"/>',
  shoes: '<path d="M3 16h12l6-3v4H3z"/><path d="M3 12h7l3 2"/>',
  trousers: '<path d="M4 5h16"/><path d="M6 5v14M10 5v14M14 5v14M18 5v14"/>',
  lift: '<path d="M5 18h14"/><path d="M7 18l5-8 5 8"/><path d="M12 10V4"/>',
  led: '<path d="M4 6h16"/><path d="M7 9l-2 4M12 9v5M17 9l2 4"/>',
  mirror: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M9 7l3-2M9 11l6-4"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="dz-ic">${ACC_ICON[k]}</svg>`;

// Геометрия отсеков — так же, как в rules.js.
export const compRects = (m) => openings(m).filter((o) => !o.depth);

const MINH = 60;
const takeContent = (c) => { const { id, h, fixed, ...rest } = c; return rest; };

// Полку ci (над отсеком ci) переставить на высоту y (низ полки, мм от пола).
// Пока она между соседними полками — меняются два соседних отсека. Если её утащили дальше
// (хоть к самому дну или под крышу) — полку вынимаем (два отсека сливаются, остаётся наполнение
// большего) и ставим заново в тот отсек, куда её опустили (он делится на два, наполнение — у большей части).
// sec — номер секции или её узел ('s0', 's0-c1-s0')
export function moveShelf(m, sec, ci, y) {
  const node = typeof sec === 'number' ? `s${sec}` : sec, s = sectionAt(m, node), t = shelfT(m, node, ci);
  const rs = openings(m).filter((r) => r.sec === node);
  const lo = rs[ci].y0, hi = rs[ci + 1].y1;
  if (y >= lo + MINH && y + t <= hi - MINH) {
    const a = s.comps[ci], b = s.comps[ci + 1], tot = a.h + b.h;
    a.h = y - lo; b.h = tot - a.h; a.fixed = true; s.preset = 'custom';
    return { ci };
  }
  // 1) вынуть полку
  const a = s.comps[ci], b = s.comps[ci + 1];
  const keep = b.h > a.h ? b : a;
  const merged = { ...keep, h: a.h + t + b.h, fixed: a.fixed || b.fixed };
  s.comps.splice(ci, 2, merged);
  // 2) поставить в отсек, где теперь высота y
  const bot = rs[0].y0, top = rs[rs.length - 1].y1;
  y = Math.max(bot + MINH, Math.min(top - MINH - t, y));
  let cy = bot, k = 0;
  for (; k < s.comps.length - 1; k++) { if (y < cy + s.comps[k].h) break; cy += s.comps[k].h + t; }
  const c = s.comps[k];
  y = Math.max(cy + MINH, Math.min(cy + c.h - MINH - t, y));
  const hLow = y - cy, hUp = c.h - hLow - t;
  if (hLow < MINH || hUp < MINH) { s.comps.splice(ci, 1, a, b); return { ci, refused: true }; } // некуда — вернуть как было
  const empty = { fill: 'none', drawers: 0, front: c.front === 'drawer' ? 'door' : c.front };
  const low = { ...(hLow >= hUp ? takeContent(c) : empty), id: hLow >= hUp ? c.id : compartment(0).id, h: hLow, fixed: true };
  const up = { ...(hLow >= hUp ? empty : takeContent(c)), id: hLow >= hUp ? compartment(0).id : c.id, h: hUp, fixed: c.fixed };
  s.comps.splice(k, 1, low, up);
  s.preset = 'custom';
  return { ci: k };
}

// Отсек целиком (с ящиками, штангой, аксессуарами) переставить на место другого.
// В той же секции — меняется порядок (высоты едут вместе с отсеками); в другой — обмен наполнением.
export function moveComp(list, si, ci, sj, cj) {
  if (si === sj && ci === cj) return;
  const ss = list.sections || list, A = ss[si], B = ss[sj];
  if (si === sj) { const [c] = A.comps.splice(ci, 1); A.comps.splice(cj, 0, c); A.preset = 'custom'; return; }
  const a = A.comps[ci], b = B.comps[cj];
  const ca = takeContent(a), cb = takeContent(b);
  for (const k of new Set([...Object.keys(ca), ...Object.keys(cb)])) { delete a[k]; delete b[k]; }
  Object.assign(a, cb); Object.assign(b, ca);
  A.preset = B.preset = 'custom';
}

export function createDesigner(host, { get, commit, show3d, gotoFree = () => {} }) {
  const st = { si: 0, ci: 0, doors: true, grid: false, more: [], fronts: 'line', fid: null, zoom: 1, center: null, mmpx: 1 }; // more — ещё выбранные отсеки (Cmd/Ctrl + щелчок): ['si:ci']
  let drag = null;

  // Уровень: '' — секции изделия, иначе — секции внутри разделённого отсека ('s0-c1'). Всё ниже работает со списком секций уровня.
  st.base = '';
  const SS = (m) => (st.base ? compAt(m, st.base)?.sub : m.sections) || [];
  const secKey = (si) => `${st.base ? `${st.base}-` : ''}s${si}`;
  const cKey = (si, ci) => `${secKey(si)}-c${ci}`;
  const RS = (m) => openings(m).filter((r) => (st.base ? r.sec.startsWith(`${st.base}-s`) && r.sec.length === st.base.length + 2 + String(r.si).length : !r.depth));
  const enter = (k) => { st.base = k; st.si = 0; st.ci = 0; st.more = []; };
  // Вид своего изделия: подписи по размеру экрана; колесо — масштаб, пустое место — сдвиг.
  function drawFree() {
    const { m, built } = get();
    const cv = host.querySelector('.dz-canvas');
    if (!cv) return;
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (cw < 50 || ch < 50) return;
    const mm0 = Math.max((m.W * 1.12) / cw, (m.H * 1.25) / ch), u0 = mm0 * 13, pad = u0 * 2;
    const full = [-pad, -pad - u0 * 1.6, m.W + 2 * pad, m.H + 2 * pad + u0 * 1.6];
    st.zoom = Math.max(1, Math.min(16, st.zoom || 1));
    let vb = full;
    if (st.zoom > 1) {
      const c = st.center || [full[0] + full[2] / 2, full[1] + full[3] / 2], w = full[2] / st.zoom, h = full[3] / st.zoom;
      vb = [c[0] - w / 2, c[1] - h / 2, w, h];
    } else st.center = null;
    st.mmpx = mm0 / st.zoom;
    cv.innerHTML = freeElevation(m, built, st, st.mmpx, vb);
    const fit = host.querySelector('[data-dfa="fit"]');
    if (fit) fit.disabled = st.zoom <= 1;
  }

  function render() {
    const { m, built } = get();
    if (m.type === 'free') {
      if (st.fid && !m.free.some((p) => p.id === st.fid)) st.fid = null;
      host.innerHTML = `<div class="dz-main">
          <div class="dz-bar">
            <b>Вид спереди</b><span class="hint">Щёлкните деталь — справа всё о ней · тяните мышью: полку вверх-вниз, бок влево-вправо · колесо мыши — крупнее, пустое место — сдвинуть вид · Alt — без прилипания</span>
            <span class="seg"><button data-dfa="zin" aria-label="Крупнее">+</button><button data-dfa="zout" aria-label="Мельче">−</button></span>
            <button data-dfa="fit" ${st.zoom > 1 ? '' : 'disabled'}>Вписать</button>
            <span class="lbl">Фасады</span><span class="seg">${Object.entries(FRONTS_VIEW).map(([k, v]) => `<button data-dfa="fronts" data-v="${k}" aria-pressed="${st.fronts === k}">${v}</button>`).join('')}</span>
          </div>
          <div class="dz-canvas">${freeElevation(m, built, st)}</div>
        </div>
        <aside class="dz-insp">${freeInspector(m, built, st)}</aside>`;
      drawFree();
      return;
    }
    if (st.base && !compAt(m, st.base)?.sub?.length) enter('');
    if (m.type !== 'cabinet' || !SS(m).length) {
      host.innerHTML = '<div class="dz-empty"><h2>Дизайнер</h2><p class="hint">Внутреннее наполнение настраивается у корпусной мебели: шкафов, комодов, тумб и стеллажей.</p></div>';
      return;
    }
    st.si = Math.min(st.si, SS(m).length - 1);
    st.ci = Math.min(st.ci, SS(m)[st.si].comps.length - 1);
    st.more = st.more.filter((k) => { const [a, b] = k.split(':').map(Number); return SS(m)[a]?.comps[b] && !(a === st.si && b === st.ci); });
    host.innerHTML = `<div class="dz-main">
        <div class="dz-bar">
          <b>Интерьер</b>${st.base ? `<button data-dza="up">← Весь шкаф</button><span class="dz-lv">${esc(nodeName(st.base))}</span>` : ''}<span class="hint">Тяните мышью: полку за ◆ — куда угодно, хоть на дно · штангу и съёмные полки — вверх-вниз · отсек целиком — на место другого · Alt — без шага</span>
          <span class="seg dz-sys">${Object.entries(DOOR_SYSTEMS).map(([k, v]) => `<button data-dza="sys" data-v="${k}" aria-pressed="${m.rules.doors === k}">${v}</button>`).join('')}</span>
          <label class="tog"><input type="checkbox" data-dzk="doors" ${st.doors ? 'checked' : ''}> Двери контуром</label>
          <label class="tog"><input type="checkbox" data-dzk="grid" ${st.grid ? 'checked' : ''}> Сетка 32 мм</label>
        </div>
        <div class="dz-canvas">${elevation(m, built)}</div>
      </div>
      <aside class="dz-insp">${inspector(m, built)}</aside>`;
  }

  // ---------- Вид спереди ----------
  function elevation(m, built) {
    const H = m.H, u = Math.max(28, (Math.max(m.H, m.W * 0.8) + 200) / 48), pad = u * 2;
    const Y = (y) => H - y;
    const rect = (x, y, w, h, cls, extra = '') => `<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" class="${cls}" ${extra}/>`;
    const rects = RS(m);
    let s = '';
    // фон внутри (задняя стенка)
    for (const r of openings(m)) if (!r.depth || st.base) s += rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, 'dz-back');
    if (st.grid) {
      for (const r of rects) for (let y = r.y0 + 32; y < r.y1; y += 32) s += `<line x1="${r.x0}" x2="${r.x1}" y1="${Y(y)}" y2="${Y(y)}" class="dz-grid"/>`;
    }
    // отсеки (кликабельные)
    for (const r of rects) {
      const on = (r.si === st.si && r.ci === st.ci) || st.more.includes(`${r.si}:${r.ci}`);
      s += `<rect x="${r.x0}" y="${Y(r.y1)}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}" class="dz-comp ${on ? 'on' : ''}" data-dzs="${r.si}" data-dzc="${r.ci}"><title>Секция ${r.si + 1}, отсек ${r.ci + 1}${r.c.sub?.length ? ' — разделён, двойной щелчок — войти' : ''}</title></rect>`;
    }
    // наполнение
    for (const e of built.extras) {
      const er = rects.find((q) => q.node === e.node);
      if (e.type === 'rail' && !er) s += `<line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y)}" y2="${Y(e.y)}" class="dz-rail"/>`;
      else if (e.type === 'rail') s += `<g class="dz-rgrip" data-dzs="${er.si}" data-dzc="${er.ci}"><line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y)}" y2="${Y(e.y)}" class="dz-hit"/><line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y)}" y2="${Y(e.y)}" class="dz-rail"/><title>Штанга — потяните вверх или вниз</title></g>`;
      if (e.type === 'lift') s += `<line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y)}" y2="${Y(e.y)}" class="dz-rail"/>`;
      if (e.type === 'lift') s += `<path d="M${e.x0 + 30} ${Y(e.y)} L${e.x0 + 30} ${Y(e.y + 520)} M${e.x1 - 30} ${Y(e.y)} L${e.x1 - 30} ${Y(e.y + 520)}" class="dz-lift"/>`;
      if (e.type === 'led') s += `<line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y) + 6}" y2="${Y(e.y) + 6}" class="dz-led"/>`;
      if (e.box) {
        const [x, y, , w, h] = e.box;
        s += rect(x, y, w, h, `dz-acc dz-${e.type}`);
        s += `<text x="${x + w / 2}" y="${Y(y + h / 2)}" class="dz-acc-t" font-size="${Math.min(u * 0.8, h * 0.45, w / 9)}">${esc(ACCESSORIES[e.type].name)}</text>`;
      }
    }
    for (const p of built.parts) {
      const [x, y, , w, h] = p.box;
      const am0 = p.adjustable && p.key.match(/^(.*-c(\d+))-adj(\d+)$/), r0 = am0 && rects.find((q) => q.node === am0[1]), am = r0 && [0, r0.si, r0.ci, am0[3]];
      if (am) s += `<g class="dz-agrip" data-dzs="${am[1]}" data-dzc="${am[2]}" data-j="${am[3]}"><rect x="${x}" y="${Y(y + h) - 12}" width="${w}" height="${h + 24}" class="dz-hit"/>${rect(x, y, w, h, 'dz-adj')}<title>Съёмная полка — потяните вверх или вниз (шаг 32 мм)</title></g>`;
      else if (p.wpoly) s += `<path d="M${p.wpoly.map(([a, b]) => `${a} ${Y(b)}`).join(' L')} Z" class="dz-body" fill="${esc(p.color)}"/>`; // крыша по скату
      else if (p.group === 'Корпус') s += rect(x, y, w, h, 'dz-body', `fill="${esc(p.color)}"`);
      if (p.name === 'Фасад внутр. ящика') s += rect(x, y, w, h, 'dz-inner') + `<text x="${x + w / 2}" y="${Y(y + h / 2)}" class="dz-acc-t" font-size="${Math.min(u * 0.8, h * 0.45)}">внутренний ящик</text>`;
      if (p.name === 'Фасад ящика') s += rect(x, y, w, h, 'dz-drw');
    }
    // двери контуром со знаком открывания (линии сходятся к петлям)
    if (st.doors) for (const p of built.parts.filter((q) => q.name === 'Дверь')) {
      const [x, y, , w, h] = p.box;
      const hx = p.hinge === 'r' ? x + w : x, fx = p.hinge === 'r' ? x : x + w;
      // знак открывания: вершина «галочки» — на стороне петель (у подъёмной — сверху, у откидной — снизу)
      const sw = p.mech === 'lift' ? `M${x} ${Y(y)} L${x + w / 2} ${Y(y + h)} L${x + w} ${Y(y)}` : p.mech === 'flap' ? `M${x} ${Y(y + h)} L${x + w / 2} ${Y(y)} L${x + w} ${Y(y + h)}` : `M${fx} ${Y(y + h)} L${hx} ${Y(y + h / 2)} L${fx} ${Y(y)}`;
      s += (p.under && p.form?.p ? `<path d="M${p.form.p.map((q) => `${x + q.x} ${Y(y + q.y)}`).join(' L')} Z" class="dz-door"/>` : rect(x, y, w, h, 'dz-door')) + `<path d="${sw}" class="dz-swing"/>`;
    }
    if (st.doors) for (const p of built.parts.filter((q) => q.name === 'Дверь-купе')) {
      const [x, y, , w, h] = p.box;
      s += rect(x, y, w, h, 'dz-door') + `<text x="${x + w / 2}" y="${Y(y + h * 0.08)}" class="dz-acc-t" font-size="${u * 0.8}">купе ${p.slot + 1} ${p.track ? '(ближняя)' : '(дальняя)'}</text>`;
    }
    // ручки перегородок: тянуть влево-вправо
    for (let si = 1; si < SS(m).length; si++) {
      const r = rects.find((q) => q.si === si), px = r.x0 - m.rules.t / 2, cy = Y((r.y0 + Math.max(...rects.filter((q) => q.si === si).map((q) => q.y1))) / 2);
      const gw = u * 1.1, gh = u * 2.6;
      s += `<g class="dz-pgrip" data-dzp="${si}"><rect class="dz-pill" x="${px - gw / 2}" y="${cy - gh / 2}" width="${gw}" height="${gh}" rx="${gw / 2}"/><path d="M${px} ${cy - gw * 0.4} l${gw * 0.3} ${gw * 0.4} l${-gw * 0.3} ${gw * 0.4} l${-gw * 0.3} ${-gw * 0.4}z"/><title>Потяните перегородку</title></g>`;
    }
    // подписи размеров отсеков и ручки полок
    for (const r of rects) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0, fs = Math.min(u, w / 6, h / 2.4);
      if (h > 70) s += `<text x="${r.x0 + fs * 0.4}" y="${Y(r.y1) + fs * 0.95}" style="text-anchor:start" class="dz-dim" font-size="${fs}">${R(h)}${SS(m)[r.si].comps[r.ci].fixed ? ' 🔒' : ''}</text>`;
      const s0 = SS(m)[r.si];
      if (r.ci < s0.comps.length - 1) {
        const cx = (r.x0 + r.x1) / 2, cy = Y(r.y1 + m.rules.t / 2);
        const gw = u * 2.6, gh = u * 1.1;
        s += `<g class="dz-grip" data-dzs="${r.si}" data-dzc="${r.ci}"><rect class="dz-ghost" x="${r.x0}" y="${cy - m.rules.t / 2}" width="${w}" height="${m.rules.t}"/><rect class="dz-pill" x="${cx - gw / 2}" y="${cy - gh / 2}" width="${gw}" height="${gh}" rx="${gh / 2}"/><path d="M${cx - gh * 0.4} ${cy} l${gh * 0.4} ${-gh * 0.3} l${gh * 0.4} ${gh * 0.3} l${-gh * 0.4} ${gh * 0.3}z"/><title>Потяните полку</title></g>`;
      }
    }
    // ширины секций сверху и общие габариты
    const top = m.H + 10;
    SS(m).forEach((sec, si) => { const r = rects.find((q) => q.si === si); s += `<text x="${(r.x0 + r.x1) / 2}" y="${Y(top) - u * 0.6}" class="dz-dim" font-size="${u}">${R(sec.w)}</text>`; });
    s += `<text x="${m.W / 2}" y="${Y(top) - u * 1.9}" class="dz-dim dz-big" font-size="${u * 1.05}">${R(m.W)} × ${R(m.H)} × ${R(m.D)}</text>`;
    return `<svg class="dz-svg" viewBox="${-pad} ${-pad - u * 1.6} ${m.W + 2 * pad} ${H + 2 * pad + u * 1.6}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Интерьер, вид спереди">${s}<text class="dz-live" font-size="${u}" visibility="hidden"></text></svg>`;
  }

  // ---------- Свойства отсека ----------
  function inspector(m, built) {
    const s = SS(m)[st.si], c = s.comps[st.ci];
    const D = m.D;
    const acc = new Set(c.acc || []);
    const drawers = c.fill === 'drawers';
    const fitIn = Math.max(0, Math.floor((c.h - 20) / INNER_SLOT));
    const seg = (act, obj, cur) => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-dza="${act}" data-v="${k}" aria-pressed="${k === cur}">${esc(v)}</button>`).join('')}</div>`;
    const stepper = (act, v, max, label) => `<div class="dz-step"><span>${label}</span><button data-dza="${act}" data-v="${v - 1}" ${v <= 0 ? 'disabled' : ''} aria-label="Меньше">−</button><b>${v}</b><button data-dza="${act}" data-v="${v + 1}" ${v >= max ? 'disabled' : ''} aria-label="Больше">+</button></div>`;
    const hwList = Object.entries(built.hardware).filter(([k]) => /Корзина|обуви|Брючница|Пантограф|Светодиодная|Блок питания|Зеркало|Полкодержатель|Проставка/.test(k));
    if (c.sub?.length) return `<div class="dz-head"><h2>Секция ${st.si + 1} · отсек ${st.ci + 1}</h2><p class="hint">Внутри: ${R(s.w)} × ${R(c.h)} × ${R(D)} мм. Отсек разделён на секции: ${c.sub.length}.</p></div>
      <div class="dz-blk"><label>Высота отсека, мм<input type="number" data-dzi="h" value="${R(c.h)}"></label><div class="row2"><button class="pri" data-dza="enter">Войти в отсек</button><button data-dza="unsub">Убрать деление</button></div></div>`;
    return `
      <div class="dz-head"><h2>Секция ${st.si + 1} · отсек ${st.ci + 1}${st.more.length ? ` <small>+ ещё ${st.more.length}</small>` : ''}</h2>
        ${st.more.length ? '<p class="hint">Изменения наполнения и фасада применяются ко всем выбранным отсекам.</p>' : '<p class="hint">Cmd (Mac) / Ctrl (Windows) + щелчок — выбрать несколько отсеков.</p>'}
        <p class="hint">Внутри: ${R(s.w)} × ${R(c.h)} × ${R(D)} мм</p></div>
      <div class="dz-blk">
        <div class="dims two">
          <label>Высота отсека, мм<input type="number" data-dzi="h" value="${R(c.h)}"></label>
          <label>Ширина секции, мм<input type="number" data-dzi="w" value="${R(s.w)}"></label>
        </div>
        <label class="tog"><input type="checkbox" data-dzi="fixed" ${c.fixed ? 'checked' : ''}> Зафиксировать высоту <span class="hint">не меняется при изменении габаритов</span></label>
        <div class="row2"><button data-dza="split">Разделить полкой</button><button data-dza="splitv">Разделить перегородкой</button><button data-dza="merge" ${st.ci >= s.comps.length - 1 ? 'disabled' : ''}>Убрать полку сверху</button></div>
      </div>
      <div class="dz-blk"><h3>Наполнение</h3>${seg('fill', FILLS, c.fill)}
        ${drawers ? stepper('drawers', c.drawers || 1, 8, 'Ящиков') : ''}
        <h3>Спереди</h3>${seg('front', FRONTS, c.front)}</div>
      ${doorBlock(m, built, s, c)}
      ${drawers ? '<div class="dz-blk"><p class="hint">В отсеке с ящиками другое наполнение не ставится. Выберите «Пусто» или «Штанга», чтобы добавить полки и аксессуары.</p></div>' : `
      <div class="dz-blk"><h3>Полки и внутренние ящики</h3>
        ${stepper('adj', c.adj | 0, 8, 'Съёмные полки')}
        <p class="hint">Стоят на полкодержателях, переставляются по сетке 32 мм. Отверстия попадут в «Мастерская → Присадка».</p>
        ${stepper('inner', c.inner | 0, Math.max(fitIn, c.inner | 0), 'Внутренние ящики')}
        <p class="hint">Прячутся за дверью, ставятся снизу отсека. Помещается: ${fitIn}.</p>
      </div>
      <div class="dz-blk"><h3>Аксессуары</h3><div class="dz-accs">
        ${Object.entries(ACCESSORIES).map(([k, a]) => {
          const why = a.minH && c.h < a.minH ? `нужно от ${a.minH} мм` : k === 'mirror' && c.front !== 'door' ? 'нужна дверь' : '';
          return `<button class="dz-accb" data-dza="acc" data-v="${k}" aria-pressed="${acc.has(k)}" ${why && !acc.has(k) ? 'disabled' : ''} title="${esc(a.hint)}">${icon(k)}<span><b>${esc(a.name)}</b><small>${esc(why || a.hint)}</small></span></button>`;
        }).join('')}
      </div></div>`}
      <div class="dz-blk"><button class="pri" data-dza="show3d">Показать отсек в 3D</button></div>
      ${hwList.length ? `<div class="dz-blk"><h3>Фурнитура наполнения (всё изделие)</h3><dl class="kv">${hwList.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl></div>` : ''}`;
  }

  // Дверь этого отсека: отдельная или общая с нижней, створки, петли, механизм.
  function doorBlock(m, built, s, c) {
    if (c.front !== 'door') return '';
    if (m.rules.doors === 'slide') return '<div class="dz-blk"><h3>Дверь</h3><p class="hint">Двери купе — на всё изделие. Настройки — щелчок по двери в 3D или переключатель «Распашные» вверху.</p></div>';
    const doors = built.parts.filter((p) => p.name === 'Дверь' && p.fold !== 2 && p.key.startsWith(`${secKey(st.si)}-door`) && p.comps[0] <= st.ci && st.ci <= p.comps[1]);
    const joinedIn = !st.base && built.parts.find((p) => p.name === 'Дверь' && p.secs?.includes(st.si) && p.sec !== st.si && p.comps[0] <= st.ci && st.ci <= p.comps[1]);
    if (joinedIn) return `<div class="dz-blk"><h3>Дверь</h3><p class="hint">Этот отсек закрывает общая дверь секций ${joinedIn.secs.map((x) => x + 1).join('–')}. Настройки — у секции ${joinedIn.sec + 1}.</p></div>`;
    if (!doors.length) return '';
    const [i, j] = doors[0].comps;
    const below = st.ci > 0 && s.comps[st.ci - 1].front === 'door';
    const sg = (act, obj, cur, extra = '') => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-dza="${act}" data-v="${k}" ${extra} aria-pressed="${k === cur}">${esc(v)}</button>`).join('')}</div>`;
    return `<div class="dz-blk"><h3>Дверь (отсеки ${i + 1}${j > i ? `–${j + 1}` : ''})</h3>
      ${below ? `<label class="tog"><input type="checkbox" data-dzi="split" ${c.split ? 'checked' : ''}> Своя дверь у этого отсека <span class="hint">иначе одна дверь с нижним</span></label>` : ''}
      ${st.si < SS(m).length - 1 ? `<label class="tog"><input type="checkbox" data-dzi="joinNext" ${s.joinNext ? 'checked' : ''}> Одна дверь с секцией справа <span class="hint">если двери совпадают по высоте</span></label>` : ''}
      <span class="lbl">Створок</span>${sg('leaves', { 1: 'Одна', 2: 'Две', 3: 'Три' }, String(s.leaves))}
      ${doors.map((d, q) => `<span class="lbl">Створка ${q + 1}: петли</span>${sg('hinge', { l: 'Слева', r: 'Справа' }, d.hinge, `data-k="${d.key}"`)}`).join('')}
      <span class="lbl">Открывание</span>${sg('mech', DOOR_MECH, doors[0].mech || 'hinge')}
    </div>`;
  }

  // ---------- Правки ----------
  const edit = (fn) => commit((m) => { const s = SS(m)[st.si]; const c = s.comps[st.ci]; s.preset = 'custom'; return fn(m, s, c); });
  // для всех выбранных отсеков (основной + Cmd/Ctrl)
  const editAll = (fn) => commit((m) => {
    for (const [si, ci] of [[st.si, st.ci], ...st.more.map((k) => k.split(':').map(Number))]) {
      const s = SS(m)[si], c = s?.comps[ci];
      if (c) { s.preset = 'custom'; fn(m, s, c); }
    }
  });
  const doorKeys = () => get().built.parts.filter((p) => p.name === 'Дверь' && p.fold !== 2 && p.key.startsWith(`${secKey(st.si)}-door`) && p.comps[0] <= st.ci && st.ci <= p.comps[1]).map((p) => p.key);

  host.addEventListener('click', (e) => {
    const fa = e.target.closest('[data-dfa]'), pick = e.target.closest('[data-dfpick]');
    if (pick) { st.fid = pick.dataset.dfpick; render(); return; }
    if (fa) {
      const v = fa.dataset.dfa;
      if (v === 'fronts') st.fronts = fa.dataset.v;
      if (v === 'none') st.fid = null;
      if (v === 'fit') { st.zoom = 1; st.center = null; drawFree(); return; }
      if (v === 'zin' || v === 'zout') { st.zoom = Math.max(1, Math.min(16, (st.zoom || 1) * (v === 'zin' ? 1.5 : 1 / 1.5))); drawFree(); return; }
      if (v === 'free') { gotoFree(st.fid); return; }
      render(); return;
    }
    const cmp = e.target.closest('[data-dzs]');
    if (cmp && !cmp.classList.contains('dz-grip')) {
      const si = +cmp.dataset.dzs, ci = +cmp.dataset.dzc, k = `${si}:${ci}`;
      if (e.metaKey || e.ctrlKey) {
        if (si === st.si && ci === st.ci) { if (st.more.length) { [st.si, st.ci] = st.more.shift().split(':').map(Number); } }
        else st.more = st.more.includes(k) ? st.more.filter((x) => x !== k) : [...st.more, k];
      } else if (e.detail > 1 && SS(get().m)[si]?.comps[ci]?.sub?.length) enter(cKey(si, ci)); // двойной щелчок по разделённому отсеку — внутрь
      else { st.si = si; st.ci = ci; st.more = []; }
      render(); return;
    }
    const b = e.target.closest('[data-dza]');
    if (!b) return;
    const a = b.dataset.dza, v = b.dataset.v;
    if (a === 'fill') editAll((m, s, c) => { c.fill = v; if (v === 'drawers') { c.drawers = c.drawers || 2; c.front = 'drawer'; } else if (c.front === 'drawer') c.front = 'door'; });
    if (a === 'front') editAll((m, s, c) => { c.front = v; if (v === 'drawer') { c.fill = 'drawers'; c.drawers = c.drawers || 2; } else if (c.fill === 'drawers') c.fill = 'none'; });
    if (a === 'drawers') editAll((m, s, c) => { c.drawers = Math.max(1, Math.min(8, +v)); });
    if (a === 'adj') editAll((m, s, c) => { c.adj = Math.max(0, +v); delete c.adjY; });
    if (a === 'inner') editAll((m, s, c) => { c.inner = Math.max(0, +v); });
    if (a === 'acc') { const on = !(SS(get().m)[st.si].comps[st.ci].acc || []).includes(v); editAll((m, s, c) => { const set = new Set(c.acc || []); if (on) set.add(v); else set.delete(v); c.acc = [...set]; }); }
    if (a === 'sys') commit((m) => { m.rules.doors = v; });
    if (a === 'leaves') edit((m, s) => { s.leaves = +v; });
    if (a === 'hinge') commit((m) => { m.doorCfg ||= {}; m.doorCfg[b.dataset.k] = { ...(m.doorCfg[b.dataset.k] || {}), hinge: v }; });
    if (a === 'mech') { const ks = doorKeys(); commit((m) => { m.doorCfg ||= {}; ks.forEach((k) => { const c = { ...(m.doorCfg[k] || {}) }; if (v === 'hinge') delete c.mech; else c.mech = v; m.doorCfg[k] = c; }); }); }
    if (a === 'split') edit((m, s, c) => {
      const h = Math.max(50, (c.h - m.rules.t) / 2);
      const nc = compartment(h, 'none', false, { front: c.front === 'drawer' ? 'door' : c.front });
      c.h = h; spliceComps(m, secKey(st.si), st.ci + 1, 0, nc);
    });
    if (a === 'merge') edit((m, s, c) => { const nx = s.comps[st.ci + 1]; if (!nx) return; c.h += nx.h + shelfT(m, secKey(st.si), st.ci); spliceComps(m, secKey(st.si), st.ci + 1, 1); });
    if (a === 'splitv') { const k = cKey(st.si, st.ci); commit((m) => { splitOpening(m, k, 'v', '2'); }); enter(k); render(); }
    if (a === 'enter') { enter(cKey(st.si, st.ci)); render(); }
    if (a === 'unsub') { const k = cKey(st.si, st.ci); commit((m) => { joinOpening(m, k); }); }
    if (a === 'up') { const q = /^(.*?)-?s(\d+)-c(\d+)$/.exec(st.base); enter(q[1]); st.si = +q[2]; st.ci = +q[3]; render(); }
    if (a === 'show3d') show3d(cKey(st.si, st.ci));
  });
  host.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.dzk) { st[el.dataset.dzk] = el.checked; render(); return; }
    if (el.dataset.dfp != null) {
      const i = +el.dataset.dfp, v = parseFloat(el.value);
      if (Number.isFinite(v)) commit((m) => { const p = m.free.find((x) => x.id === st.fid); if (p) { p.box[i] = v; delete p.src; } });
      return;
    }
    const k = el.dataset.dzi;
    if (!k) return;
    const v = parseFloat(el.value);
    if (k === 'fixed') editAll((m, s, c) => { c.fixed = el.checked; });
    else if (k === 'split') edit((m, s, c) => { c.split = el.checked; });
    else if (k === 'joinNext') edit((m, s) => { s.joinNext = el.checked; });
    else if (Number.isFinite(v) && v > 0) commit((m) => { SS(m)[st.si].preset = 'custom'; return setNodeSize(m, k === 'h' ? cKey(st.si, st.ci) : secKey(st.si), v, false); });
  });

  // ---------- Мышь: тянуть можно всё ----------
  // ◆ полки — в любое место секции (хоть на дно, хоть под крышу); штангу и съёмные полки — внутри отсека;
  // сам отсек (ящики, штанга, аксессуары) — на место другого; перегородку — влево-вправо.
  const svgY = (e, svg) => { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  const snap = (v, base, e, stepMm = 32) => (e.altKey ? v : base + Math.round((v - base) / stepMm) * stepMm);
  const liveAt = (svg, x, y, text) => { const l = svg.querySelector('.dz-live'); l.setAttribute('x', x); l.setAttribute('y', y); l.setAttribute('visibility', 'visible'); l.textContent = text; };
  let noClick = false;

  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const svg = host.querySelector('.dz-svg');
    if (!svg || !e.target.closest('.dz-svg')) return;
    const { m, built } = get();
    const rects = RS(m), p0 = svgY(e, svg);
    const fp = e.target.closest('[data-df]');
    if (fp) {
      e.preventDefault();
      const id = fp.dataset.df;
      drag = { kind: 'free', id, el: fp, svg, p0, orig: [...m.free.find((x) => x.id === id).box] };
      fp.setPointerCapture(e.pointerId); return;
    }
    if (m.type === 'free') {
      if (st.zoom <= 1) { if (st.fid) { st.fid = null; render(); } return; }
      const vb = svg.viewBox.baseVal;
      drag = { kind: 'pan', cx: e.clientX, cy: e.clientY, c0: [vb.x + vb.width / 2, vb.y + vb.height / 2], svg };
      svg.setPointerCapture(e.pointerId); svg.classList.add('df-dragging'); return;
    }
    const pg = e.target.closest('.dz-pgrip');
    if (pg) {
      e.preventDefault();
      const si = +pg.dataset.dzp;
      drag = { kind: 'part', si, a: SS(m)[si - 1].w, total: SS(m)[si - 1].w + SS(m)[si].w, svg, g: pg, x0: p0.x };
      pg.setPointerCapture(e.pointerId); return;
    }
    const g = e.target.closest('.dz-grip');
    if (g) {
      e.preventDefault();
      const si = +g.dataset.dzs, ci = +g.dataset.dzc, rs = rects.filter((q) => q.si === si);
      drag = { kind: 'shelf', si, ci, y: rs[ci].y1, yStart: rs[ci].y1, bot: rs[0].y0, top: rs[rs.length - 1].y1 - m.rules.t, svg, g, H: m.H, p0 };
      g.setPointerCapture(e.pointerId); g.classList.add('drag');
      st.si = si; st.ci = ci; return;
    }
    const rg = e.target.closest('.dz-rgrip');
    if (rg) {
      e.preventDefault();
      const si = +rg.dataset.dzs, ci = +rg.dataset.dzc, r = rects.find((q) => q.si === si && q.ci === ci);
      const y = r.y1 - Math.max(30, Math.min(SS(m)[si].comps[ci].h - 30, SS(m)[si].comps[ci].railY ?? 60));
      drag = { kind: 'rail', si, ci, r, y, yStart: y, svg, g: rg, H: m.H, p0 };
      rg.setPointerCapture(e.pointerId); st.si = si; st.ci = ci; return;
    }
    const ag = e.target.closest('.dz-agrip');
    if (ag) {
      e.preventDefault();
      const si = +ag.dataset.dzs, ci = +ag.dataset.dzc, j = +ag.dataset.j, r = rects.find((q) => q.si === si && q.ci === ci);
      const ys = built.parts.filter((q) => q.adjustable && q.key.startsWith(`${cKey(si, ci)}-adj`)).sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true })).map((q) => q.box[1]);
      drag = { kind: 'adj', si, ci, j, r, ys, y: ys[j], yStart: ys[j], svg, g: ag, H: m.H, p0, t: m.rules.t };
      ag.setPointerCapture(e.pointerId); st.si = si; st.ci = ci; return;
    }
    const cmp = e.target.closest('.dz-comp');
    if (cmp && !(e.metaKey || e.ctrlKey)) drag = { kind: 'comp', si: +cmp.dataset.dzs, ci: +cmp.dataset.dzc, svg, p0, el: cmp, armed: false };
  });

  host.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const d = drag, p = svgY(e, d.svg), dy = d.p0 ? d.p0.y - p.y : 0; // вверх — плюс
    if (d.kind === 'pan') {
      const k = 1 / d.svg.getScreenCTM().a;
      st.center = [d.c0[0] - (e.clientX - d.cx) * k, d.c0[1] - (e.clientY - d.cy) * k];
      const vb = d.svg.viewBox.baseVal;
      d.svg.setAttribute('viewBox', `${st.center[0] - vb.width / 2} ${st.center[1] - vb.height / 2} ${vb.width} ${vb.height}`);
      return;
    }
    if (d.kind === 'free') {
      const sc = d.svg.getScreenCTM().a, dxp = p.x - d.p0.x, dyp = d.p0.y - p.y;
      if (!d.moved && Math.hypot(dxp, dyp) * sc < 4) return;
      const b = freeDragTo(get().m, d.id, dxp, dyp, 8 / sc, e.altKey);
      d.box = b; d.moved = true;
      d.svg.classList.add('df-dragging');
      d.el.setAttribute('transform', `translate(${b[0] - d.orig[0]} ${-(b[1] - d.orig[1])})`);
      liveAt(d.svg, p.x + 16 / sc, p.y - 10 / sc, `X ${R(b[0])} · Y ${R(b[1])} мм`);
      return;
    }
    if (d.kind === 'part') {
      let w = d.a + (p.x - d.x0);
      if (!e.altKey) w = Math.round(w / 10) * 10;
      w = Math.max(100, Math.min(d.total - 100, w));
      d.nh = w; d.h = d.a;
      d.g.setAttribute('transform', `translate(${w - d.a} 0)`);
      const box = d.g.querySelector('.dz-pill').getBBox();
      liveAt(d.svg, box.x + box.width + 12 + (w - d.a), box.y, `${R(w)} | ${R(d.total - w)} мм`);
      return;
    }
    if (d.kind === 'comp') {
      if (!d.armed && Math.hypot(p.x - d.p0.x, p.y - d.p0.y) < 12 / d.svg.getScreenCTM().a) return;
      if (!d.armed) { d.armed = true; d.el.classList.add('dz-moving'); d.svg.classList.add('dz-dragging'); }
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.dz-comp');
      d.svg.querySelectorAll('.dz-comp.dz-target').forEach((x) => x.classList.remove('dz-target'));
      if (t && t !== d.el) t.classList.add('dz-target');
      d.to = t && t !== d.el ? [+t.dataset.dzs, +t.dataset.dzc] : null;
      liveAt(d.svg, p.x + 20, p.y, d.to ? (d.to[0] === d.si ? `сюда: отсек ${d.to[1] + 1}` : `обменять с секцией ${d.to[0] + 1}, отсек ${d.to[1] + 1}`) : 'отпустите на другом отсеке');
      return;
    }
    let y;
    if (d.kind === 'shelf') y = Math.max(d.bot, Math.min(d.top, snap(d.yStart + dy, d.bot, e)));
    if (d.kind === 'rail') y = Math.max(d.r.y0 + 30, Math.min(d.r.y1 - 30, snap(d.yStart + dy, d.r.y1, e, 10)));
    if (d.kind === 'adj') y = Math.max(d.r.y0, Math.min(d.r.y1 - d.t, snap(d.yStart + dy, d.r.y0, e)));
    d.y = y; d.moved = Math.abs(y - d.yStart) >= 1;
    d.g.setAttribute('transform', `translate(0 ${-(y - d.yStart)})`);
    const box = d.g.getBBox();
    const txt = d.kind === 'rail' ? `штанга: ${R(d.r.y1 - y)} мм от верха отсека` : d.kind === 'adj' ? `${R(y - d.r.y0)} мм от низа отсека` : `${R(y)} мм от пола`;
    liveAt(d.svg, box.x + box.width + 12, box.y + box.height / 2 - (y - d.yStart), txt);
  });

  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === 'pan') { d.svg.classList.remove('df-dragging'); return; }
    if (d.kind === 'free') {
      st.fid = d.id;
      if (d.moved && d.box) commit((m) => { const p = m.free.find((x) => x.id === d.id); if (p) { p.box[0] = R(d.box[0]); p.box[1] = R(d.box[1]); delete p.src; } }); // переставленная деталь проверяется строго, как своя
      else render();
      return;
    }
    if (d.kind === 'comp') {
      if (!d.armed) return; // обычный щелчок — выбор отсека
      noClick = true; setTimeout(() => { noClick = false; }, 0);
      if (!d.to) { render(); return; }
      const [sj, cj] = d.to;
      commit((m) => moveComp(SS(m), d.si, d.ci, sj, cj));
      st.si = sj; st.ci = cj; st.more = []; render(); return;
    }
    if (d.kind === 'part') {
      if (d.nh === undefined || Math.abs(d.nh - d.h) < 1) { render(); return; }
      commit((m) => { SS(m)[d.si - 1].w = d.nh; SS(m)[d.si].w = d.total - d.nh; SS(m)[d.si - 1].fixed = true; }); return;
    }
    if (!d.moved) { render(); return; }
    if (d.kind === 'shelf') { let r; commit((m) => { r = moveShelf(m, secKey(d.si), d.ci, d.y); }); if (r) { st.ci = r.ci; render(); } return; }
    if (d.kind === 'rail') { commit((m) => { SS(m)[d.si].comps[d.ci].railY = R(d.r.y1 - d.y); SS(m)[d.si].preset = 'custom'; }); return; }
    if (d.kind === 'adj') {
      commit((m) => { const c = SS(m)[d.si].comps[d.ci]; const ys = d.ys.map((y) => R(y - d.r.y0)); ys[d.j] = R(d.y - d.r.y0); c.adjY = ys.sort((a, b) => a - b); SS(m)[d.si].preset = 'custom'; });
    }
  };
  host.addEventListener('wheel', (e) => {
    const svg = e.target.closest?.('.df-svg');
    if (!svg) return;
    e.preventDefault();
    const p = svgY(e, svg), vb = svg.viewBox.baseVal;
    const c = [vb.x + vb.width / 2, vb.y + vb.height / 2];
    const z0 = st.zoom || 1, z = Math.max(1, Math.min(16, z0 * (e.deltaY < 0 ? 1.25 : 0.8)));
    if (z === z0) return;
    st.center = [p.x + (c[0] - p.x) * (z0 / z), p.y + (c[1] - p.y) * (z0 / z)];
    st.zoom = z; drawFree();
  }, { passive: false });
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);
  host.addEventListener('click', (e) => { if (noClick) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  return { render };
}
