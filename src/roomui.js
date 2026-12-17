// Вкладка «Помещение»: план сверху, развёртки стен, 3D всей комнаты; слева — комната и каталог, справа — модули и проверка.
// Помещение хранится отдельно от «текущего изделия»: модуль открывается в обычном редакторе кнопкой «Изменить».

import { ROOM_TYPES, APPLIANCES, WALLS, OPENINGS, newRoom, itemFrom, nextSpot, addItem, freeSpot, dimsOf, itemName, wallLen, spanOf, placeOf, xfBox, KITCHEN, snapU, moveItem, roomFloor, eggerFloors, applyRoomStyle, ROOM_STYLE0 } from './room.js';
import { DECORS, newId, PRODUCTS, splitFinish, FRONT_STYLES, HANDLES } from './model.js';
import { styleHtml, hwSysHtml } from './styleui.js';
import { decorInfo } from './rules.js';
import { decorPal } from './decorpal.js';
import { productThumb } from './thumb.js';
import { packModels, byCat, assetById, assetRow, texKey } from './packs.js';
import { packMatsHtml } from './packui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;
const WALL_SHORT = { b: 'Задняя', l: 'Левая', r: 'Правая', f: 'Передняя', free: 'Свободно' };

export function createRoomUI({ host, get, commit, onEdit, onSelect, notify, onAi }) {
  let view = null;
  // st.view: 3d | plan | wall; st.wall — какая стена на развёртке; st.to — куда добавлять
  const st = { view: '3d', wall: 'b', to: 'b', walls: true, props: (() => { try { return localStorage.getItem('mebel3d.props') !== '0'; } catch (e) { return true; } })() };
  host.innerHTML = `<div class="tools rtools">
      <div class="seg" role="group" aria-label="Как показать">
        <button data-rv="3d">3D</button><button data-rv="plan">План</button><button data-rv="wall">Развёртка стены</button></div>
      <span class="rt-3d"><button data-ra="doors">Открыть двери</button><button data-act="photo" title="Реалистичная картинка помещения: честный расчёт света, отражения, мягкие тени. Без интернета">Фото</button><button data-act="video" title="Ролик помещения: облёт, двери, ящики — MP4. Без интернета">Видео</button>
        <label class="tog inl"><input type="checkbox" data-rk="walls" checked> Стены</label>
        <label class="tog inl" title="Чайник, книги, посуда, подушки, растения — только для красоты, в спецификацию не попадают"><input type="checkbox" data-rk="props" ${st.props ? 'checked' : ''}> Декор</label>
        <label class="tog inl" title="Вкл: модули не заходят друг в друга и в стены. Выкл: ставьте куда угодно, хоть внахлёст"><input type="checkbox" data-rrule="collide" checked> Столкновения</label>
        <span class="seg"><button data-ra="v-iso">3/4</button><button data-ra="v-front">Спереди</button><button data-ra="v-top">Сверху</button><button data-ra="v-eye" title="Камера на высоте глаз, вертикали прямые — как на фото">Как фото</button></span>
        <select data-look="light" title="Свет"><option value="studio">Студия</option><option value="day">День</option><option value="evening">Вечер</option></select></span>
      <span class="rt-wall seg" role="group" aria-label="Стена">${Object.entries(WALLS).map(([k, v]) => `<button data-rw="${k}">${esc(v.replace(' стена', ''))}</button>`).join('')}</span>
      <span class="hint rt-hint"></span>
    </div>
    <div class="rstage"><div class="rview view"></div><div class="rsvg" hidden></div><div class="rsel-bar" hidden></div></div>`;
  const svgHost = host.querySelector('.rsvg'), viewHost = host.querySelector('.rview');

  // ---------- Центр ----------
  function render() {
    const { R: RM, b, sel } = get();
    host.querySelectorAll('[data-rv]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.rv === st.view));
    host.querySelectorAll('[data-rw]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.rw === st.wall));
    host.querySelector('.rt-3d').hidden = st.view !== '3d';
    host.querySelector('.rt-wall').hidden = st.view !== 'wall';
    host.querySelector('.rt-hint').textContent = !RM ? '' : st.view === 'plan' ? 'Тяните модуль мышью вдоль стены; свободно стоящий — куда угодно. Щелчок — выбрать.' : st.view === '3d' ? 'Тяните модуль по полу; Shift — вверх-вниз; стрелки у выбранного — по одной оси. У стены (ближе 20 см) прилипает и разворачивается, дальше — стоит свободно; Alt — без прилипания. Щелчок — выбрать, двойной — открыть двери.' : '';
    viewHost.hidden = st.view !== '3d' || !RM;
    svgHost.hidden = st.view === '3d' && !!RM;
    if (!RM) { svgHost.innerHTML = chooserHtml(); return; }
    // выбранная вещь: панель действий поверх 3D и плана
    const bar = host.querySelector('.rsel-bar'), sit = sel ? RM.items.find((x) => x.id === sel) : null;
    bar.hidden = !sit;
    if (sit) {
      const d = dimsOf(sit);
      bar.innerHTML = `<span class="rsb-n"><b>${esc(itemName(sit))}</b><span class="hint">${R(d.W)} × ${R(d.H)} × ${R(d.D)}</span></span>
        <button class="pri" data-ra="edit" data-id="${sit.id}" title="${sit.m ? 'Открыть модуль на вкладках «Модуль», «Дизайнер», «Мастерская»' : 'Открыть эту вещь отдельно'}">Открыть</button>
        <button data-ra="dup" data-id="${sit.id}">Копия</button>
        <button data-ra="rot" data-d="90" data-id="${sit.id}" title="Повернуть на 90°">↻</button>
        <button class="danger" data-ra="del" data-id="${sit.id}" title="Удалить (клавиша Delete)">Удалить</button>
        <button class="x" data-ra="unsel" aria-label="Снять выбор">×</button>`;
    }
    const cb = host.querySelector('[data-rrule="collide"]'); if (cb) cb.checked = RM.rules?.collide !== false;
    if (st.view === '3d') { view.updateRoom(RM, b, { walls: st.walls, props: st.props, sel, floor: roomFloor(RM) }); view.select(sel ? b.parts.filter((p) => p.item === sel).map((p) => p.id).concat([`${sel}:appl`]) : null); return; }
    svgHost.innerHTML = st.view === 'plan' ? planSvg(RM, b, sel) : wallSvg(RM, b, st.wall, sel);
  }
  const chooserHtml = () => `<div class="rchoose"><h2>Какое помещение планируем?</h2>
    <p class="hint">Комната со стенами, окнами и дверями. Модули ставятся вдоль стен, каждый потом настраивается как обычное изделие.</p>
    <div class="rtypes">${Object.entries(ROOM_TYPES).map(([k, t]) => `<button class="card" data-rnew="${k}"><b>${esc(t.name)}</b><span>${R(t.W)} × ${R(t.D)} мм · ${Object.values(t.catalog).flat().length} видов модулей и техники</span></button>`).join('')}
      ${onAi ? '<button class="card ai-card" data-rai="plan"><b>По плану квартиры <span class="ai-tag">ИИ</span></b><span>План от застройщика, скан или PDF → комната с размерами, окнами и дверями. Онлайн, по вашему ключу Claude.</span></button>' : ''}
      ${onAi ? '<button class="card ai-card" data-rai="1"><b>По фото комнаты <span class="ai-tag">ИИ</span></b><span>ИИ-помощник сам определит вид помещения, окна и модули. Онлайн, по вашему ключу Claude.</span></button>' : ''}</div></div>`;

  // ---------- План сверху ----------
  function planSvg(RM, b, sel) {
    const { W: RW, D: RD } = RM.room, pad = 420, T = 80;
    const els = [];
    els.push(`<rect x="${-T}" y="${-T}" width="${RW + 2 * T}" height="${RD + 2 * T}" class="pl-wall"/><rect x="0" y="0" width="${RW}" height="${RD}" class="pl-floor"/>`);
    // проёмы
    for (const o of RM.openings) {
      const L = wallLen(RM, o.wall);
      const seg = wallSeg(RM, o.wall, o.u, o.w, T);
      els.push(`<rect ${seg} class="pl-op ${o.kind}"/>`);
      if (o.kind === 'door') {
        const [x0, z0, x1, z1] = wallLine(RM, o.wall, o.u, o.u + o.w);
        const inward = { b: [0, 1], f: [0, -1], l: [1, 0], r: [-1, 0] }[o.wall];
        const r = o.w;
        els.push(`<path d="M ${x0} ${z0} L ${x0 + inward[0] * r} ${z0 + inward[1] * r} A ${r} ${r} 0 0 ${o.wall === 'b' || o.wall === 'r' ? 0 : 1} ${x1} ${z1}" class="pl-swing"/>`);
      }
      void L;
    }
    // элементы: сначала нижние, потом навесные (пунктиром) поверх
    const ord = [...b.items].sort((a, c) => (a.it.level === 'wall') - (c.it.level === 'wall'));
    for (const e of ord) {
      const [x, , z, w, , d] = e.box, it = e.it, on = it.id === sel;
      const cls = `pl-it ${it.level === 'wall' ? 'up' : ''} ${it.m ? '' : 'ap'} ${on ? 'on' : ''}`;
      const txt = shortName(it), vert = w < d, along = vert ? d : w, across = vert ? w : d;
      const fs = Math.max(36, Math.min(100, (along * 0.88) / (txt.length * 0.56), across * 0.32));
      // нижний под навесным: подпись ближе к комнате, навесной — у стены
      const inw = { b: [0, 1], f: [0, -1], l: [1, 0], r: [-1, 0] }[it.wall] || [0, 0], sh = it.level === 'wall' ? 0 : across * 0.24;
      const cx = x + w / 2 + inw[0] * sh, cz = z + d / 2 + inw[1] * sh;
      const lbl = across > 200 ? `<text x="${cx}" y="${cz}" font-size="${fs.toFixed(0)}" text-anchor="middle" dominant-baseline="middle" class="pl-t ${it.level === 'wall' ? 'up' : ''}" ${vert ? `transform="rotate(-90 ${cx} ${cz})"` : ''}>${esc(txt)}</text>` : '';
      // лицевая сторона — жирная линия
      const fr = frontLine(e);
      els.push(`<g data-rit="${it.id}" class="pl-g"><rect x="${x}" y="${z}" width="${w}" height="${d}" class="${cls}"/>${fr ? `<line ${fr} class="pl-front"/>` : ''}${lbl}</g>`);
    }
    // размерные цепочки нижних модулей вдоль стен
    for (const w of ['b', 'l', 'r', 'f']) els.push(chain(RM, b, w, T));
    els.push(`<text x="${RW / 2}" y="${-T - pad + 60}" font-size="100" text-anchor="middle" class="pl-dim">${R(RW)}</text>`);
    els.push(`<text x="${-T - pad + 60}" y="${RD / 2}" font-size="100" text-anchor="middle" class="pl-dim" transform="rotate(-90 ${-T - pad + 60} ${RD / 2})">${R(RD)}</text>`);
    els.push(`<text x="${RW / 2}" y="${RD + T + 170}" font-size="80" text-anchor="middle" class="pl-wl">${esc(WALLS.f)}</text><text x="${RW / 2}" y="${-T - 60}" font-size="80" text-anchor="middle" class="pl-wl">${esc(WALLS.b)}</text>`);
    return `<svg class="plan-svg" viewBox="${-T - pad} ${-T - pad} ${RW + 2 * T + 2 * pad} ${RD + 2 * T + 2 * pad}" data-plan="1">${els.join('')}</svg>`;
  }
  const shortName = (it) => `${itemName(it).replace(/\s*\(.*?\)/g, '').replace(/,.*/, '')} ${R(dimsOf(it).W)}`;
  // отрезок стены → прямоугольник в плане (толщина стены T, снаружи комнаты)
  function wallSeg(RM, w, u, len, T) {
    const { W: RW, D: RD } = RM.room;
    if (w === 'b') return `x="${u}" y="${-T}" width="${len}" height="${T}"`;
    if (w === 'f') return `x="${RW - u - len}" y="${RD}" width="${len}" height="${T}"`;
    if (w === 'l') return `x="${-T}" y="${RD - u - len}" width="${T}" height="${len}"`;
    return `x="${RW}" y="${u}" width="${T}" height="${len}"`;
  }
  function wallLine(RM, w, u0, u1) {
    const { W: RW, D: RD } = RM.room;
    if (w === 'b') return [u0, 0, u1, 0];
    if (w === 'f') return [RW - u0, RD, RW - u1, RD];
    if (w === 'l') return [0, RD - u0, 0, RD - u1];
    return [RW, u0, RW, u1];
  }
  function frontLine(e) {
    const { W, D } = dimsOf(e.it);
    const a = placeOf(get().R, e.it);
    const p0 = xfBox([0, 0, D, W, 1, 1], a.O, a.r);
    if (p0[3] > p0[5]) return `x1="${p0[0]}" y1="${p0[2]}" x2="${p0[0] + p0[3]}" y2="${p0[2]}"`;
    return `x1="${p0[0]}" y1="${p0[2]}" x2="${p0[0]}" y2="${p0[2] + p0[5]}"`;
  }
  function chain(RM, b, w, T) {
    const list = b.items.filter((e) => e.it.wall === w && e.it.level !== 'wall').map((e) => spanOf(e.it)).sort((a, c) => a[0] - c[0]);
    if (!list.length) return '';
    const out = [], off = T + 150;
    const L = wallLen(RM, w);
    const pts = [...new Set([0, ...list.flat(), L].map((v) => R(v)))].sort((a, c) => a - c);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0, x1, z1] = wallLine(RM, w, pts[i], pts[i + 1]);
      const n = { b: [0, -1], f: [0, 1], l: [-1, 0], r: [1, 0] }[w];
      const ox = n[0] * off, oz = n[1] * off, mx = (x0 + x1) / 2 + ox + n[0] * 60, mz = (z0 + z1) / 2 + oz + n[1] * 60;
      out.push(`<line x1="${x0 + ox}" y1="${z0 + oz}" x2="${x1 + ox}" y2="${z1 + oz}" class="pl-ch"/><line x1="${x0 + ox - n[1] * 0}" y1="${z0 + oz}" x2="${x0}" y2="${z0}" class="pl-tick"/>`);
      if (pts[i + 1] - pts[i] > 120) out.push(`<text x="${mx}" y="${mz}" font-size="70" text-anchor="middle" dominant-baseline="middle" class="pl-dim" ${w === 'l' || w === 'r' ? `transform="rotate(-90 ${mx} ${mz})"` : ''}>${pts[i + 1] - pts[i]}</text>`);
    }
    return out.join('');
  }

  // ---------- Развёртка стены ----------
  function wallSvg(RM, b, w, sel) {
    const L = wallLen(RM, w), H = RM.room.H, pad = 380;
    const els = [`<rect x="0" y="0" width="${L}" height="${H}" class="wl-bg"/>`];
    const Y = (y) => H - y;
    for (const o of RM.openings.filter((o) => o.wall === w)) {
      const y0 = o.kind === 'window' ? o.y : 0;
      els.push(`<rect x="${o.u}" y="${Y(y0 + o.h)}" width="${o.w}" height="${o.h}" class="wl-op ${o.kind}"/><text x="${o.u + o.w / 2}" y="${Y(y0 + o.h / 2)}" font-size="70" text-anchor="middle" class="pl-wl">${esc(OPENINGS[o.kind])} ${R(o.w)}×${R(o.h)}</text>`);
    }
    // столешница и цоколь — общие детали помещения
    for (const p of b.parts.filter((p) => !p.item && (p.mat === 'top' || p.name === 'Цоколь кухни'))) {
      const u = toU(RM, w, p.box);
      if (u) els.push(`<rect x="${u[0]}" y="${Y(p.box[1] + p.box[4])}" width="${u[1]}" height="${p.box[4]}" class="wl-p ${p.mat === 'top' ? 'top' : ''}" style="fill:${esc(p.color)}"/>`);
    }
    for (const e of b.items.filter((e) => e.it.wall === w)) {
      const it = e.it, u0 = it.u || 0, y0 = it.y || 0, on = it.id === sel;
      if (e.built) {
        const ps = [...e.built.parts].sort((a, c) => a.box[2] + a.box[5] - (c.box[2] + c.box[5]));
        els.push(`<g data-rit="${it.id}" class="wl-g ${on ? 'on' : ''}">${ps.map((p) => `<rect x="${u0 + p.box[0]}" y="${Y(y0 + p.box[1] + p.box[4])}" width="${p.box[3]}" height="${p.box[4]}" class="wl-p" style="fill:${esc(p.color)}"/>`).join('')}
          <rect x="${u0}" y="${Y(y0 + e.m.H)}" width="${e.m.W}" height="${e.m.H}" class="wl-box"/></g>`);
      } else {
        const d = dimsOf(it);
        els.push(`<g data-rit="${it.id}" class="wl-g ${on ? 'on' : ''}"><rect x="${u0}" y="${Y(y0 + d.H)}" width="${d.W}" height="${d.H}" class="wl-ap"/><text x="${u0 + d.W / 2}" y="${Y(y0 + d.H / 2)}" font-size="60" text-anchor="middle" class="pl-wl">${esc(itemName(it))}</text></g>`);
      }
    }
    // цепочки: низ — нижние модули, верх — навесные
    const dimRow = (lvl, yy) => {
      const list = b.items.filter((e) => e.it.wall === w && ((e.it.level === 'wall') === lvl)).map((e) => spanOf(e.it));
      if (!list.length) return '';
      const pts = [...new Set([0, ...list.flat(), L].map(R))].sort((a, c) => a - c);
      return pts.slice(0, -1).map((p, i) => `<line x1="${p}" y1="${yy}" x2="${pts[i + 1]}" y2="${yy}" class="pl-ch"/><line x1="${p}" y1="${yy - 40}" x2="${p}" y2="${yy + 40}" class="pl-tick"/>${pts[i + 1] - p > 110 ? `<text x="${(p + pts[i + 1]) / 2}" y="${yy - 30}" font-size="68" text-anchor="middle" class="pl-dim">${pts[i + 1] - p}</text>` : ''}`).join('') + `<line x1="${L}" y1="${yy - 40}" x2="${L}" y2="${yy + 40}" class="pl-tick"/>`;
    };
    els.push(dimRow(false, H + 150), dimRow(true, -110));
    els.push(`<line x1="0" y1="${H + 300}" x2="${L}" y2="${H + 300}" class="pl-ch"/><text x="${L / 2}" y="${H + 280}" font-size="80" text-anchor="middle" class="pl-dim">${R(L)}</text>`);
    els.push(`<line x1="${-150}" y1="0" x2="${-150}" y2="${H}" class="pl-ch"/><text x="${-180}" y="${H / 2}" font-size="80" text-anchor="middle" class="pl-dim" transform="rotate(-90 ${-180} ${H / 2})">${R(H)}</text>`);
    if (RM.worktop.on && b.parts.some((p) => p.mat === 'top')) els.push(`<text x="${L + 40}" y="${Y(KITCHEN.baseH)}" font-size="60" class="pl-wl">столешница ${KITCHEN.baseH}</text>`);
    const ups = b.items.filter((e) => e.it.wall === w && e.it.level === 'wall');
    if (ups.length) { const yb = Math.min(...ups.map((e) => e.it.y)); els.push(`<text x="${L + 40}" y="${Y(yb)}" font-size="60" class="pl-wl">низ навесных ${R(yb)}</text>`); }
    return `<svg class="wall-svg" viewBox="${-pad} ${-pad} ${L + pad * 3.2} ${H + pad * 2}" data-wallsvg="1">${els.join('')}</svg>`;
  }
  // коробка в комнате → [u, ширина] вдоль стены w (если лежит у этой стены)
  function toU(RM, w, bx) {
    const { W: RW, D: RD } = RM.room, [x, , z, bw, , bd] = bx;
    if (w === 'b' && z < 5) return [x, bw];
    if (w === 'f' && z + bd > RD - 5) return [RW - x - bw, bw];
    if (w === 'l' && x < 5) return [RD - z - bd, bd];
    if (w === 'r' && x + bw > RW - 5) return [z, bd];
    return null;
  }

  // ---------- Левая панель: комната, окна и двери, каталог ----------
  function panelHtml() {
    const { R: RM } = get();
    if (!RM) return `<section class="blk"><h2>Помещение</h2><p class="hint">Выберите вид помещения в центре: кухня, гостиная, спальня, прихожая, детская, кабинет, гардеробная, столовая, ванная, постирочная, балкон.</p></section>`;
    const T = ROOM_TYPES[RM.roomType];
    const room = `<section class="blk">
      <div class="hrow"><h2>${esc(T.name)}: комната</h2><span class="hint">мм</span></div>
      <label class="kindsel">Вид помещения<select data-rset="type">${Object.entries(ROOM_TYPES).map(([k, t]) => `<option value="${k}" ${k === RM.roomType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      <div class="dims"><label>Ширина<input type="number" data-rdim="W" value="${R(RM.room.W)}"></label><label>Глубина<input type="number" data-rdim="D" value="${R(RM.room.D)}"></label><label>Потолок<input type="number" data-rdim="H" value="${R(RM.room.H)}"></label></div>
      <p class="hint">Ширина — задняя стена (вверху плана), глубина — левая и правая стены.</p>
      <label class="kindsel">Пол<select data-rset="floor">
        <option value="auto" ${(RM.floor || 'auto') === 'auto' ? 'selected' : ''}>Под мебель (пол EGGER к декору)</option>
        <option value="plain" ${RM.floor === 'plain' ? 'selected' : ''}>Обычный (${RM.roomType === 'bath' ? 'плитка' : 'паркет'})</option>
        <optgroup label="Полы EGGER">${Object.values(eggerFloors()).map((f) => `<option value="${f.code}" ${RM.floor === f.code ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup></select></label>
      <p class="hint">Сейчас: ${esc(roomFloor(RM).name)}</p></section>`;
    const ops = `<details class="blk" data-open="r-ops" ${openSet().has('r-ops') ? 'open' : ''}><summary>Окна и двери (${RM.openings.length})</summary>
      ${RM.openings.map((o, i) => `<div class="rop"><select data-rop="kind" data-i="${i}">${Object.entries(OPENINGS).map(([k, v]) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select data-rop="wall" data-i="${i}">${Object.entries(WALLS).map(([k, v]) => `<option value="${k}" ${k === o.wall ? 'selected' : ''}>${esc(v.replace(' стена', ''))}</option>`).join('')}</select>
        <button class="x" data-ra="op-del" data-i="${i}" aria-label="Удалить">×</button>
        <label>От левого края<input type="number" data-rop="u" data-i="${i}" value="${R(o.u)}"></label><label>Ширина<input type="number" data-rop="w" data-i="${i}" value="${R(o.w)}"></label>
        ${o.kind === 'window' ? `<label>Подоконник<input type="number" data-rop="y" data-i="${i}" value="${R(o.y)}"></label>` : '<span></span>'}<label>Высота<input type="number" data-rop="h" data-i="${i}" value="${R(o.h)}"></label></div>`).join('')}
      <div class="row2"><button data-ra="op-add" data-k="window">+ Окно</button><button data-ra="op-add" data-k="door">+ Дверь</button><button data-ra="op-add" data-k="arch">+ Проём</button></div></details>`;
    const cat = `<section class="blk rcat"><div class="hrow"><h2>Добавить</h2></div>
      <label class="lbl">Куда ставить</label><div class="seg">${['b', 'l', 'r', 'f'].map((w) => `<button data-rto="${w}" aria-pressed="${st.to === w}">${WALL_SHORT[w]}</button>`).join('')}</div>
      ${Object.entries(T.catalog).map(([g, list]) => `<h3 class="rcat-h">${esc(g)}</h3><div class="rtiles">${list.map((c, i) => tile(c, g, i)).join('')}</div>`).join('')}
      ${modelsHtml()}
      <details class="more" data-open="r-all" ${openSet().has('r-all') ? 'open' : ''}><summary>Другие изделия и техника</summary><div class="more-in">
        <div class="rtiles">${Object.entries(PRODUCTS).filter(([k, p]) => p.type !== 'free').map(([k, p]) => `<button class="rtile" data-radd-k="${k}" title="${esc(p.name)}">${icon(p.cat)}<b>${esc(p.name)}</b><span>${p.W}</span></button>`).join('')}
        ${Object.entries(APPLIANCES).map(([k, a]) => `<button class="rtile ap" data-radd-a="${k}" title="${esc(a.name)}">${icon(a.cat)}<b>${esc(a.name)}</b><span>${a.W}</span></button>`).join('')}</div></div></details></section>`;
    const kit = RM.roomType === 'kitchen' || RM.worktop.on ? `<section class="blk"><h2>Кухня целиком</h2>
      <label class="tog"><input type="checkbox" data-rset="worktop" ${RM.worktop.on ? 'checked' : ''}> Общая столешница на нижние модули</label>
      ${RM.worktop.on ? `<div class="dims two"><label>Толщина столешницы<select data-rset="topT">${[26, 28, 38, 40].map((v) => `<option ${v === RM.worktop.T ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Свес спереди<input type="number" data-rset="topOver" value="${RM.worktop.over}"></label></div>` : ''}
      <label class="tog"><input type="checkbox" data-rset="plinth" ${RM.plinth.on ? 'checked' : ''}> Общий цоколь (планка спереди, ${RM.plinth.h} мм)</label></section>` : '';
    const colors = `<section class="blk"><h2>Цвет всех модулей</h2>
      ${['body', 'front', 'top'].filter((k) => k !== 'top' || RM.worktop.on).map((k) => `<h3 class="cl">${{ body: 'Корпус', front: 'Фасады', top: 'Столешница' }[k]} <span class="hint">${esc(DECORS[RM.decor[k]]?.name || decorInfo(RM.decor[k])?.name || RM.decor[k])}</span></h3>
        ${decorPal(RM.decor[k], (dk) => `data-rdec="${k}" data-c="${dk}"`)}
        ${packMatsHtml(splitFinish(RM.decor[k]).t, (e) => `data-rdec="${k}" data-c="#ffffff|${texKey(e)}"`, k === 'top' ? ['Камень', 'Дерево', 'Металл', 'Плитка'] : ['Дерево', 'Камень', 'Металл', 'Кожа', 'Ткани'])}`).join('')}
      <p class="hint">Меняет цвет у всех модулей сразу. Свой цвет у отдельного модуля — «Изменить» и вкладка «Сборка».</p></section>
      <section class="blk"><h2>Фасады и ручки всех модулей</h2>
        <details class="more" ${RM.style ? 'open' : ''}><summary>${esc(FRONT_STYLES[(RM.style || ROOM_STYLE0).front]?.name || '')}, ${esc((HANDLES[(RM.style || ROOM_STYLE0).handle]?.name || '').toLowerCase())}</summary><div class="more-in">
        ${styleHtml(RM.style || ROOM_STYLE0, (k, v) => `data-rstyle="${k}" data-v="${v}"`, { compact: true })}
        <h3>Фурнитура</h3>${hwSysHtml((RM.style || ROOM_STYLE0).hwSys, (k, v) => `data-rstyle="${k}" data-v="${v}"`)}
        <p class="hint">Витрины и шкафы со стеклом из каталога оставляют свой вид фасада, ручки меняются у всех.</p></div></details></section>`;
    return room + cat + kit + colors + ops;
  }
  // модели из пакета (стулья, столы, свет, декор): картинки-плитки по категориям
  const modelsHtml = () => {
    const ms = packModels();
    if (!ms.length) return `<p class="hint">Стулья, столы, светильники и декор (настоящие 3D-модели) — в настольной программе.</p>`;
    return `<details class="more mdl" data-open="r-mdl" ${openSet().has('r-mdl') ? 'open' : ''}><summary>Мебель, свет и декор — 3D-модели (${ms.length})</summary><div class="more-in">
      ${byCat(ms).map(([g, l]) => `<h3 class="rcat-h">${esc(g)}</h3><div class="rtiles">${l.map((e) => `<button class="rtile mdl" data-radd-m="${esc(e.id)}" title="${esc(e.name)} · ${e.dims.join(' × ')} мм"><img src="${esc(e.thumbUrl || '')}" alt="" loading="lazy"><b>${esc(e.name)}</b><span>${e.dims[0]}</span></button>`).join('')}</div>`).join('')}
      <p class="hint">Модели Poly Haven (CC0, бесплатно). Свои пакеты — в папку «Мебель 3D/Пакеты».</p></div></details>`;
  };
  const tile = (c, g, i) => {
    const P = c.k ? PRODUCTS[c.k] : null, A = c.a ? APPLIANCES[c.a] : null;
    const name = c.name || P?.name || A?.name, W = c.W || P?.W || A?.W;
    const pic = P && !c.sink && !c.hob && !c.oven && !c.corner ? `<span class="rtp">${productThumb(c.k, 44)}</span>` : icon(A ? A.cat : P?.cat, c);
    return `<button class="rtile ${A ? 'ap' : ''}" data-radd="${esc(g)}" data-i="${i}" title="${esc(name)}">${pic}<b>${esc(name)}</b><span>${W}</span><i class="cnt"></i></button>`;
  };
  const icon = (cat, c = {}) => {
    const k = c.sink ? 'sink' : c.hob ? 'hob' : c.oven ? 'oven' : c.level === 'wall' ? 'up' : c.level === 'free' ? 'free' : cat === 'Техника' ? 'appl' : cat === 'Мебель (для плана)' || cat === 'Сантехника' ? 'plan' : 'cab';
    const g = { cab: '<rect x="4" y="3" width="16" height="18" rx="1"/><line x1="12" y1="3" x2="12" y2="21"/>', up: '<rect x="4" y="3" width="16" height="10" rx="1"/><line x1="4" y1="18" x2="20" y2="18" stroke-dasharray="2 2"/>', sink: '<rect x="4" y="8" width="16" height="13" rx="1"/><path d="M8 8v-3h4v3"/><rect x="7" y="10" width="10" height="3"/>', hob: '<rect x="4" y="8" width="16" height="13" rx="1"/><circle cx="9" cy="5" r="1.6"/><circle cx="15" cy="5" r="1.6"/>', oven: '<rect x="4" y="3" width="16" height="18" rx="1"/><rect x="7" y="9" width="10" height="8"/>', appl: '<rect x="6" y="2" width="12" height="20" rx="1.5"/><line x1="6" y1="9" x2="18" y2="9"/>', free: '<rect x="3" y="7" width="18" height="10" rx="1"/>', plan: '<rect x="3" y="9" width="18" height="9" rx="3"/><rect x="3" y="6" width="18" height="4" rx="2"/>' }[k];
    return `<svg viewBox="0 0 24 24" class="rti" aria-hidden="true">${g}</svg>`;
  };
  const openSet = () => new Set(get().openIds || []);

  // ---------- Правая панель: модули, выбранный модуль, проверка ----------
  function specsHtml() {
    const { R: RM, b, sel, issues } = get();
    if (!RM) return '<section class="blk"><p class="hint">Здесь будет список модулей помещения и проверка.</p></section>';
    const e = sel ? b.items.find((x) => x.it.id === sel) : null;
    const s = b.summary;
    const head = `<section class="blk main"><h2>${esc(RM.name)}</h2><dl class="kv"><dt>Комната</dt><dd>${R(RM.room.W)} × ${R(RM.room.D)}, h ${R(RM.room.H)}</dd><dt>Модулей</dt><dd>${s.modules}</dd><dt>Техника и др.</dt><dd>${s.appliances}</dd><dt>Деталей</dt><dd>${s.parts}</dd>
      <dt>ЛДСП</dt><dd>${(Math.round(((s.area.body || 0) + (s.area.front || 0) + (s.area.box || 0)) * 10) / 10).toLocaleString('ru-RU')} м²</dd></dl>
      <div class="row2"><button data-ra="ws-room">Раскрой всего помещения</button></div></section>`;
    const insp = e ? inspHtml(RM, e) : '<p class="hint pad">Щёлкните модуль на плане, в 3D или в списке ниже.</p>';
    const iss = !issues.length ? '<section class="blk ok">Проверка помещения: всё в порядке ✓</section>'
      : `<section class="blk issues"><h3>Проверка помещения: ${issues.length}</h3><ol>${issues.map((x, i) => `<li class="iss ${x.level}"><span class="lv">${x.level === 'error' ? 'Ошибка' : 'Замечание'}</span> ${esc(x.text)}${x.why ? `<span class="why">${esc(x.why)}</span>` : ''}
        <div class="fx">${x.fixes.map((f, fi) => `<button class="${fi ? '' : 'pri'}" data-ra="rfix" data-i="${i}" data-f="${fi}">${esc(f.label)}</button>`).join('')}${x.items.length ? `<button data-ra="rshow" data-i="${i}">Показать</button>` : ''}</div></li>`).join('')}</ol></section>`;
    const byWall = ['b', 'l', 'r', 'f', 'free'].map((w) => [w, b.items.filter((x) => x.it.wall === w).sort((a, c) => (a.it.level === 'wall') - (c.it.level === 'wall') || (a.it.u || 0) - (c.it.u || 0))]).filter(([, l]) => l.length);
    const list = `<section class="blk"><h2>Модули по стенам</h2>${byWall.map(([w, l]) => `<h3 class="rcat-h">${WALL_SHORT[w]}${w !== 'free' ? ` · ${R(wallLen(RM, w))} мм` : ''}</h3>
      <div class="rlist">${l.map((x) => `<div class="rrow ${x.it.id === sel ? 'on' : ''}" data-rsel="${x.it.id}"><span class="rn">${x.it.level === 'wall' ? '↑ ' : ''}${esc(itemName(x.it))}</span><span class="hint">${R(dimsOf(x.it).W)}</span>
        ${w !== 'free' ? `<button class="x" data-ra="mv-l" data-id="${x.it.id}" title="Поменять с соседом слева" aria-label="Левее">‹</button><button class="x" data-ra="mv-r" data-id="${x.it.id}" title="Поменять с соседом справа" aria-label="Правее">›</button>` : ''}
        <button class="x" data-ra="del" data-id="${x.it.id}" aria-label="Удалить">✕</button></div>`).join('')}</div>`).join('') || '<p class="hint">Пока пусто — добавьте модули из каталога слева.</p>'}</section>`;
    return head + insp + iss + list;
  }
  function inspHtml(RM, e) {
    const it = e.it, d = dimsOf(it), free = it.wall === 'free';
    return `<section class="blk pick"><h3>${esc(itemName(it))}</h3>
      <p class="hint">${R(d.W)} × ${R(d.H)} × ${R(d.D)} мм${it.m ? ` · ${esc(PRODUCTS[it.m.kind]?.name || '')}` : ' · не изготавливается, для плана'}</p>
      <label class="lbl">Стена</label><div class="seg">${['b', 'l', 'r', 'f', 'free'].map((w) => `<button data-ra="to-wall" data-w="${w}" aria-pressed="${it.wall === w}">${WALL_SHORT[w]}</button>`).join('')}</div>
      <div class="dims">
        ${free ? `<label>Центр X<input type="number" data-rit="cx" value="${R(it.cx)}"></label><label>Центр Z<input type="number" data-rit="cz" value="${R(it.cz)}"></label>` : `<label>От левого края<input type="number" data-rit="u" value="${R(it.u)}"></label>`}
        <label>От пола<input type="number" data-rit="y" value="${R(it.y || 0)}"></label>
        <label>Ширина<input type="number" data-rit="W" value="${R(d.W)}"></label>
        <label>Высота<input type="number" data-rit="H" value="${R(d.H)}"></label>
        <label>Глубина<input type="number" data-rit="D" value="${R(d.D)}"></label>
      </div>
      ${free ? `<div class="row2"><button data-ra="rot" data-d="-90">↺ Повернуть</button><button data-ra="rot" data-d="90">↻ Повернуть</button></div>` : ''}
      ${it.m && it.level !== 'wall' && RM.roomType === 'kitchen' ? `<div class="row2"><label class="tog inl"><input type="checkbox" data-ritf="sink" ${it.sink ? 'checked' : ''}> Мойка</label><label class="tog inl"><input type="checkbox" data-ritf="hob" ${it.hob ? 'checked' : ''}> Варочная</label></div>` : ''}
      <div class="row2">${it.m ? '<button class="pri" data-ra="edit">Изменить модуль…</button>' : ''}<button data-ra="dup">Копия рядом</button><button data-ra="del" data-id="${it.id}">Удалить</button></div>
      ${it.m ? '<p class="hint">«Изменить» открывает модуль на вкладках «Модуль», «Дизайнер», «Мастерская» этого помещения. Отдельное изделие (вверху «Изделие») при этом не меняется.</p>' : ''}</section>`;
  }

  // ---------- Действия ----------
  const item = (RM, id) => RM.items.find((x) => x.id === id);
  function addFrom(c) {
    let fits = true;
    commit((RM) => { const r = addItem(RM, c, st.to); fits = r.fits; onSelect(r.it.id); });
    if (!fits) notify('У стен нет свободного места — элемент поставлен с наложением. Сдвиньте его или уберите лишнее.');
  }
  function onClick(e) {
    const t = e.target.closest('[data-rai],[data-rv],[data-rw],[data-ra],[data-rnew],[data-radd],[data-radd-k],[data-radd-a],[data-radd-m],[data-rto],[data-rsel],[data-rdec],[data-rstyle],[data-rit]');
    if (!t) return;
    const { R: RM, sel, issues } = get();
    if (t.dataset.rai) { onAi?.(t.dataset.rai); return; }
    if (t.dataset.rv) { st.view = t.dataset.rv; render(); return; }
    if (t.dataset.rw) { st.wall = t.dataset.rw; render(); return; }
    if (t.dataset.rnew) { commit(() => ({ replace: newRoom(t.dataset.rnew) })); return; }
    if (t.dataset.rto) { st.to = t.dataset.rto; notify('panel'); return; }
    if (t.dataset.raddM) { const a = assetById(t.dataset.raddM); if (a) addFrom(assetRow(a)); return; }
    if (t.dataset.radd !== undefined) { addFrom(ROOM_TYPES[RM.roomType].catalog[t.dataset.radd][+t.dataset.i]); return; }
    if (t.dataset.raddK) { const P = PRODUCTS[t.dataset.raddK]; addFrom({ k: t.dataset.raddK, level: P.rules?.base === 'none' ? 'wall' : 'floor' }); return; }
    if (t.dataset.raddA) { addFrom({ a: t.dataset.raddA }); return; }
    if (t.dataset.rsel) { if (e.target.closest('button')) return; onSelect(t.dataset.rsel === sel ? null : t.dataset.rsel); return; }
    if (t.dataset.rstyle) { const k = t.dataset.rstyle, v = t.dataset.v; commit((RM) => { RM.style = { ...(RM.style || ROOM_STYLE0), [k]: v }; RM.items.forEach((x) => { if (x.m) applyRoomStyle(x.m, { [k]: v }); }); }); return; }
    if (t.dataset.rdec) { const k = t.dataset.rdec, c = t.dataset.c; commit((RM) => { RM.decor[k] = c; if (k !== 'top') RM.items.forEach((x) => { if (x.m) x.m.decor[k] = c; }); }); return; }
    if (t.tagName === 'g' || t.closest('g[data-rit]')) { const g = t.closest('[data-rit]'); if (g?.tagName === 'g') { onSelect(g.dataset.rit); } return; }
    const a = t.dataset.ra;
    if (!a) return;
    const id = t.dataset.id || sel;
    if (a === 'doors') view.setOpen(!view.isOpen());
    if (a === 'v-iso') view.viewPreset('iso');
    if (a === 'v-front') view.viewPreset('front');
    if (a === 'v-top') view.viewPreset('top');
    if (a === 'v-eye') view.viewPreset('eye');
    if (a === 'op-add') commit((RM) => { const k = t.dataset.k; RM.openings.push({ id: newId('o'), kind: k, wall: k === 'window' ? 'b' : 'f', u: 300, w: k === 'window' ? 1200 : 900, y: 850, h: k === 'window' ? 1400 : 2100 }); });
    if (a === 'op-del') commit((RM) => { RM.openings.splice(+t.dataset.i, 1); });
    if (a === 'del') { commit((RM) => { RM.items = RM.items.filter((x) => x.id !== id); }); if (id === sel) onSelect(null); }
    if (a === 'edit') onEdit(id);
    if (a === 'dup') commit((RM) => { const src = item(RM, id); const c = JSON.parse(JSON.stringify(src)); c.id = newId('i'); if (c.wall === 'free') { c.cx += dimsOf(c).W + 50; } else Object.assign(c, nextSpot(RM, c, c.wall)); RM.items.push(c); onSelect(c.id); });
    if (a === 'mv-l' || a === 'mv-r') commit((RM) => swapNeighbour(RM, item(RM, id), a === 'mv-l' ? -1 : 1));
    if (a === 'to-wall') commit((RM) => { const it = item(RM, id), w = t.dataset.w; if (w === 'free') { const bx = get().b.items.find((x) => x.it.id === id)?.box; it.wall = 'free'; it.cx = bx ? bx[0] + bx[3] / 2 : RM.room.W / 2; it.cz = bx ? bx[2] + bx[5] / 2 : RM.room.D / 2; it.rot = 0; } else Object.assign(it, nextSpot(RM, it, w)); });
    if (a === 'rot') commit((RM) => { const it = item(RM, id); if (it.wall !== 'free') { const bx = get().b.items.find((x) => x.it.id === id)?.box; it.cx = bx ? bx[0] + bx[3] / 2 : RM.room.W / 2; it.cz = bx ? bx[2] + bx[5] / 2 : RM.room.D / 2; it.rot = { b: 0, l: 90, r: 270, f: 180 }[it.wall] || 0; it.wall = 'free'; } it.rot = ((it.rot || 0) + +t.dataset.d + 360) % 360; });
    if (a === 'unsel') onSelect(null);
    if (a === 'rfix') { const x = issues[+t.dataset.i]; commit((RM) => { x.fixes[+t.dataset.f].apply(RM); }); }
    if (a === 'rshow') { const x = issues[+t.dataset.i]; onSelect(x.items[0]); }
    if (a === 'ws-room') notify('ws-room');
  }
  // поменять местами с соседом по стене (того же уровня)
  function swapNeighbour(RM, it, dir) {
    const row = RM.items.filter((x) => x.wall === it.wall && (x.level || 'floor') === (it.level || 'floor')).sort((a, c) => a.u - c.u);
    const i = row.indexOf(it), j = i + dir;
    if (j < 0 || j >= row.length) return;
    const o = row[j], a = Math.min(it.u, o.u);
    const [first, second] = dir < 0 ? [it, o] : [o, it];
    first.u = a; second.u = a + dimsOf(first).W;
  }
  function onChange(e) {
    const el = e.target, { sel } = get();
    const v = parseFloat(el.value);
    if (el.dataset.rk) { st[el.dataset.rk] = el.checked; if (el.dataset.rk === 'props') try { localStorage.setItem('mebel3d.props', el.checked ? '1' : '0'); } catch (e2) { /* нет хранилища */ } render(); return; }
    if (el.dataset.rrule) { commit((RM) => { RM.rules[el.dataset.rrule] = el.checked; }); return; }
    if (el.dataset.rdim && v > 0) commit((RM) => { RM.room[el.dataset.rdim] = v; });
    if (el.dataset.rset) commit((RM) => {
      const k = el.dataset.rset;
      if (k === 'type') { RM.roomType = el.value; if (!RM.items.length) { const T = ROOM_TYPES[el.value]; RM.room = { W: T.W, D: T.D, H: T.H }; RM.name = T.name; RM.worktop.on = RM.plinth.on = !!T.worktop; } }
      if (k === 'worktop') { RM.worktop.on = el.checked; applyWorktop(RM); }
      if (k === 'plinth') RM.plinth.on = el.checked;
      if (k === 'floor') RM.floor = el.value;
      if (k === 'topT') { RM.worktop.T = +el.value; applyWorktop(RM); }
      if (k === 'topOver' && Number.isFinite(v)) RM.worktop.over = v;
    });
    if (el.dataset.rop) commit((RM) => { const o = RM.openings[+el.dataset.i], k = el.dataset.rop; o[k] = k === 'kind' || k === 'wall' ? el.value : Math.max(0, v || 0); });
    if (el.dataset.rit && Number.isFinite(v)) commit((RM) => {
      const it = item(RM, sel), k = el.dataset.rit;
      if (['W', 'H', 'D'].includes(k)) { if (v <= 0) return; if (it.m) it.m[k] = v; else it[k] = v; }
      else it[k] = v;
    });
    if (el.dataset.ritf) commit((RM) => { item(RM, sel)[el.dataset.ritf] = el.checked; });
  }
  // общая столешница: у нижних кухонных модулей крыша ЛДСП, высота — до столешницы
  function applyWorktop(RM) {
    for (const it of RM.items) {
      if (!it.m || it.level === 'wall' || !PRODUCTS[it.m.kind]?.rules?.top) continue;
      if (PRODUCTS[it.m.kind].rules.top !== 'countertop') continue;
      if (RM.worktop.on) { it.m.rules.top = 'panel'; it.m.H = KITCHEN.baseH - RM.worktop.T; it.underTop = true; }
      else { it.m.rules.top = 'countertop'; it.m.H = KITCHEN.baseH; it.underTop = false; }
    }
  }

  // ---------- Перетаскивание на плане ----------
  let drag = null;
  function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
  svgHost.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('g[data-rit]'), svg = e.target.closest('svg[data-plan]');
    if (!g || !svg) return;
    const { R: RM } = get(), it = item(RM, g.dataset.rit);
    if (!it) return;
    onSelectSoft(it.id, g);
    drag = { it, g, svg, p0: svgPt(svg, e), u0: it.u || 0, cx0: it.cx, cz0: it.cz, d: [0, 0], moved: false };
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  svgHost.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = svgPt(drag.svg, e), dx = p.x - drag.p0.x, dz = p.y - drag.p0.y;
    if (Math.hypot(dx, dz) > 8) drag.moved = true;
    if (!drag.moved) return;
    const { R: RM } = get(), it = drag.it;
    if (it.wall === 'free') { drag.d = [R(dx / 10) * 10, R(dz / 10) * 10]; drag.g.setAttribute('transform', `translate(${drag.d[0]} ${drag.d[1]})`); return; }
    const du = { b: dx, f: -dx, l: -dz, r: dz }[it.wall];
    let u = snapU(RM, it, drag.u0 + du, e.altKey);
    const dd = u - drag.u0, vec = { b: [dd, 0], f: [-dd, 0], l: [0, -dd], r: [0, dd] }[it.wall];
    drag.u = u;
    drag.g.setAttribute('transform', `translate(${vec[0]} ${vec[1]})`);
  });
  svgHost.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) { onSelect(d.it.id); return; }
    commit((RM) => { const it = item(RM, d.it.id); if (it.wall === 'free') { it.cx = d.cx0 + d.d[0]; it.cz = d.cz0 + d.d[1]; } else if (d.u !== undefined) it.u = d.u; });
  });
  // 3D: модуль тянут мышью, (x, z) — где сейчас должен быть его центр в плане
  // 3D: at = { x, z, y } в мм; alt — без прилипания. null — туда нельзя (столкновение).
  function dragCalc(id, at, alt) {
    const { R: RM } = get(), it = item(RM, id);
    if (!it) return null;
    const np = moveItem(RM, it, at, { snap: !alt });
    if (!np) return null;
    const pl = placeOf(RM, { ...it, ...np }), h = R(np.y || 0);
    const text = (np.wall === 'free' ? `Свободно · центр ${R(np.cx)} × ${R(np.cz)} мм` : `${WALL_SHORT[np.wall]} стена · от левого края ${R(np.u)} мм`) + ` · от пола ${h} мм`;
    return { O: pl.O, r: pl.r, text, np };
  }
  function dragCommit(id, np) { commit((RM) => { const it = item(RM, id); if (it && np) Object.assign(it, np); }); onSelect(id); }
  function onSelectSoft(id, g) { svgHost.querySelectorAll('.pl-it.on').forEach((x) => x.classList.remove('on')); g.querySelector('.pl-it')?.classList.add('on'); }

  host.addEventListener('click', onClick);
  return { render, panelHtml, specsHtml, onClick, onChange, st, viewHost, dragCalc, dragCommit, setView(v) { view = v; } };
}
