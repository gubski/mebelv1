// Вкладка «Помещение» (v2): слева — каталог или комната, в центре — 3D и под ним чертёж (план и развёртки стен),
// справа — выбранный модуль или материалы всего помещения. Подвкладки: Обстановка · Стены и окна · Проверка (st.sub).
// Помещение хранится отдельно от «текущего изделия»: модуль открывается в обычном редакторе кнопкой «Открыть модуль».

import { createNavHelp } from './navhelp.js';
import { cornerOf, cornerTop, mirrorPts } from './corner.js';
import { SCOPES, applySet, countOf, fieldOf, kitOf, markOwn, ownOf, planSet, scopesOf, setFields, setValue } from './roomset.js';
import { ROOM_TYPES, APPLIANCES, WALLS, OPENINGS, newRoom, nextSpot, addItem, dimsOf, itemName, wallLen, spanOf, placeOf, xf, xfBox, itemBox, itemFrom, isFlat, moveItem, roomFloor, eggerFloors, applyRoomStyle, ROOM_STYLE0, cutOf } from './room.js';
import { newId, PRODUCTS, CATEGORIES, splitFinish, FRONT_STYLES, HANDLES } from './model.js';
import { styleHtml, hwSysHtml } from './styleui.js';
import { decorInfo } from './rules.js';
import { decorPal } from './decorpal.js';
import { productThumb } from './thumb.js';
import { texKey } from './packs.js';
import { APPL_THING, clampDim, isThing, slotColor, thingColors, thingFlat, thingOf } from './things.js';
import { catsOf, libAllItems, libCounts, libFind, libItem, libRow, similar } from './lib3d.js';
import { picHtml, slotsHtml, tintOf } from './thingui.js';
import { fillPics } from './things3d.js';
import { packMatsHtml } from './packui.js';
import { copyItem, rotItem, toFree } from './roomops.js';
import { tr, lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;
const WALL_SHORT = { b: 'Задняя', l: 'Левая', r: 'Правая', f: 'Передняя', free: 'Свободно' };
const cap = (t) => `<p class="cap">${t}</p>`;
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = {
  plus: ic('<path d="M12 5v14M5 12h14"/>'), minus: ic('<path d="M5 12h14"/>'), fit: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), help: ic('<path d="M9 9.2a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 17.6h.01"/>'),
  doors: ic('<path d="M5 20.5V3.5h9v17"/><path d="M14 4.5l5 2v14l-5-1"/><path d="M11 12v1.5"/>'),
  walls: ic('<path d="M4 20V7l8-3 8 3v13"/><path d="M4 20l4-3h8l4 3M8 17V8.5M16 17V8.5"/>'),
  video: ic('<rect x="3" y="6.5" width="12" height="11" rx="2"/><path d="M15 10.5l6-3v9l-6-3"/>'),
  full: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  small: ic('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
  rot: ic('<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.5 3.5v4h-4"/>'),
  copy: ic('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
  del: ic('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 10.5v6M13.5 10.5v6"/>'),
};
// ряды каталога для этого помещения: сначала подобранные для комнаты, потом техника и все изделия — для поиска и команд
export function roomRows(type) {
  const T = ROOM_TYPES[type] || ROOM_TYPES.kitchen;
  const own = Object.values(T.catalog).flat().map((c) => ({ c, name: c.name || PRODUCTS[c.k]?.name || APPLIANCES[c.a]?.name }));
  const has = new Set(own.map((r) => r.c.a).filter(Boolean));
  return [...own,
    ...Object.entries(APPLIANCES).filter(([k]) => !has.has(k) && !APPL_THING[k]).map(([k, a]) => ({ c: { a: k }, name: a.name })),
    ...libAllItems().filter((e) => e.src !== 'product').map((e) => ({ c: libRow(e), name: e.name, en: e.en, e })),
    ...Object.entries(PRODUCTS).filter(([, p]) => p.type !== 'free').map(([k, p]) => ({ c: { k, level: p.rules?.base === 'none' ? 'wall' : 'floor' }, name: p.name }))];
}

export function createRoomUI({ host, get, commit, tpl, onEdit, onSelect, notify, onAi }) {
  let view = null;
  // st.view: split (3D и чертёж) | 3d | plan (только чертёж); st.draw — что на чертеже: plan или стена b|l|r|f;
  // st.sub — подвкладка; st.cat, st.q — раздел каталога и поиск; st.to — к какой стене добавлять
  const st = { view: 'split', draw: 'plan', sub: 'furnish', cat: '', lib: '', slots: new Set(), q: '', to: 'b', walls: true, props: (() => { try { return localStorage.getItem('mebel3d.props') !== '0'; } catch (e) { return true; } })() };
  host.innerHTML = `<div class="rgrid" data-lay="split">
      <section class="rcard r3d" aria-label="3D">
        <div class="tools cx-tools rtools">
          <div class="tb-float no-pres" role="toolbar" aria-label="Инструменты">
            <button class="tb-ic" data-ra="doors" aria-pressed="false" title="Открыть все двери и ящики. Одну дверь — двойной щелчок по ней">${IC.doors}<span>Открыть</span></button>
            <button class="tb-ic" data-ra="walls" aria-pressed="true" title="Показать или скрыть стены">${IC.walls}<span>Стены</span></button>
          </div>
          <div class="views seg" role="group" aria-label="Вид"><button data-ra="v-iso">3D</button><button data-ra="v-front">Спереди</button><button data-ra="v-top">Сверху</button><button data-ra="v-eye" title="Камера на высоте глаз, вертикали прямые — как на фото">Как фото</button></div>
          <div class="tb-right no-pres">
            <details class="dd look"><summary title="Свет, декор, столкновения">Вид</summary><div class="ddm look-m">
              <label>Свет<select data-look="light"><option value="studio">Студия</option><option value="day">День</option><option value="evening">Вечер</option></select></label>
              <label class="tog" title="Чайник, книги, посуда, подушки, растения — только для красоты, в спецификацию не попадают"><input type="checkbox" data-rk="props" ${st.props ? 'checked' : ''}> Декор</label>
              <label class="tog" title="Вкл: модули не заходят друг в друга и в стены. Выкл: ставьте куда угодно, хоть внахлёст"><input type="checkbox" data-rrule="collide" checked> Столкновения</label>
              <p class="hint">Сначала выберите модуль щелчком, потом тяните по полу; Shift — вверх-вниз. Ближе 20 см к стене он прилипает и разворачивается, Alt — без прилипания.</p></div></details>
            <button class="photobtn" data-act="photo" title="Реалистичная картинка помещения: честный расчёт света, отражения, мягкие тени. Без интернета">Фото</button>
            <button class="photobtn ic-btn" data-act="video" title="Ролик помещения: облёт, двери, ящики — MP4. Без интернета" aria-label="Видео">${IC.video}</button>
            <button class="photobtn ic-btn" data-rv="3d" aria-label="Развернуть 3D">${IC.full}</button>
          </div>
        </div>
        <div class="rview view"></div><div class="rsel-bar no-pres" hidden></div>
        <div class="v3-nav" role="group" aria-label="Масштаб"><button data-ra="z-in" title="Ближе" aria-label="Приблизить">${IC.plus}</button><button data-ra="z-out" title="Дальше" aria-label="Отдалить">${IC.minus}</button><button data-ra="z-fit" title="Показать целиком" aria-label="Показать целиком">${IC.fit}</button><button class="no-pres" data-ra="help" title="Как управлять 3D" aria-label="Как управлять 3D">${IC.help}</button></div>
      </section>
      <section class="rcard rdraw no-pres" aria-label="Чертёж">
        <div class="rd-head"><div class="seg" role="group" aria-label="Что на чертеже"><button data-rdraw="plan">План</button>${['b', 'l', 'r', 'f'].map((k) => `<button data-rdraw="${k}">${WALL_SHORT[k]}</button>`).join('')}</div>
          <button class="ic-btn" data-rv="plan" aria-label="Развернуть чертёж">${IC.full}</button></div>
        <div class="rsvg"></div>
      </section>
    </div>
    <div class="rnew" hidden></div>`;
  const $h = (q) => host.querySelector(q), svgHost = $h('.rsvg'), viewHost = $h('.rview');
  const help = createNavHelp($h('.r3d'), { room: true });
  const is3d = () => !!get().R && st.view !== 'plan';

  // ---------- Центр ----------
  function render() {
    const { R: RM, b, sel } = get();
    host.classList.toggle('no-room', !RM);
    document.body.classList.toggle('room-new', !RM);
    $h('.rgrid').hidden = !RM; $h('.rnew').hidden = !!RM;
    if (!RM) { $h('.rnew').innerHTML = chooserHtml(); return; }
    $h('.rgrid').dataset.lay = st.view;
    host.querySelectorAll('[data-rv]').forEach((x) => {
      const on = x.dataset.rv === st.view;
      x.innerHTML = on ? IC.small : IC.full;
      x.title = on ? 'Вернуть 3D и чертёж рядом' : x.dataset.rv === '3d' ? 'Только 3D, на всю ширину' : 'Только чертёж, крупно';
      x.setAttribute('aria-pressed', String(on));
    });
    host.querySelectorAll('[data-rdraw]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.rdraw === st.draw)));
    $h('[data-ra="walls"]').setAttribute('aria-pressed', String(st.walls));
    // выбранная вещь: имя и быстрые действия поверх 3D
    const bar = $h('.rsel-bar'), sit = sel ? RM.items.find((x) => x.id === sel) : null;
    bar.hidden = !sit; view?.setBar(sit ? bar : null, sit ? { item: sit.id } : null);
    if (sit) bar.innerHTML = `<b>${esc(shortName(sit))}</b><button data-ra="rot" data-d="90" data-id="${sit.id}" title="Повернуть на 90°">${IC.rot}<span>Повернуть</span></button><button data-ra="dup" data-id="${sit.id}" title="Копия рядом">${IC.copy}<span>Копия</span></button><button class="danger" data-ra="del" data-id="${sit.id}" title="Удалить (клавиша Delete)">${IC.del}<span>Удалить</span></button>`;
    const cb = $h('[data-rrule="collide"]'); if (cb) cb.checked = RM.rules?.collide !== false;
    if (is3d()) { view.updateRoom(RM, b, { walls: st.walls, props: st.props, sel, floor: roomFloor(RM) }); view.select(sel ? b.parts.filter((p) => p.item === sel).map((p) => p.id).concat([`${sel}:appl`]) : null); }
    draw();
  }
  function draw() {
    const { R: RM, b, sel } = get();
    if (!RM || st.view === '3d') return;
    svgHost.innerHTML = st.draw === 'plan' ? planSvg(RM, b, sel) : wallSvg(RM, b, st.draw, sel);
  }
  // чертёж подстраивается под карточку: подписи всегда одного размера на экране
  if (typeof ResizeObserver !== 'undefined') { let w0 = 0, h0 = 0; new ResizeObserver(() => { const w = svgHost.clientWidth, h = svgHost.clientHeight; if ((w !== w0 || h !== h0) && !drag) { w0 = w; h0 = h; if (w && h) draw(); } }).observe(svgHost); }

  // Первый экран: по фото или плану (ИИ) и виды помещений с маленьким планом
  // [x, y, ширина, глубина, вид] в долях комнаты: m — мебель, a — покупное
  const MINI = { kitchen: [[0, 0, 0.8, 0.2, 'm'], [0.83, 0, 0.17, 0.62, 'm']], living: [[0.2, 0, 0.55, 0.12, 'm'], [0.25, 0.62, 0.45, 0.22, 'a'], [0.36, 0.36, 0.24, 0.14, 'm']], bedroom: [[0, 0.22, 0.52, 0.46, 'a'], [0.84, 0.1, 0.16, 0.7, 'm']], hall: [[0, 0, 0.6, 0.26, 'm']], kids: [[0, 0.45, 0.26, 0.5, 'a'], [0, 0, 0.42, 0.16, 'm'], [0.84, 0, 0.16, 0.5, 'm']],
    office: [[0.26, 0.4, 0.46, 0.22, 'm'], [0, 0, 1, 0.12, 'm']], dressing: [[0, 0, 0.24, 1, 'm'], [0.76, 0, 0.24, 1, 'm'], [0.24, 0, 0.52, 0.22, 'm']], dining: [[0.28, 0.34, 0.44, 0.34, 'm'], [0, 0, 0.5, 0.13, 'm']], bath: [[0, 0, 0.32, 1, 'a'], [0.45, 0, 0.38, 0.26, 'm']], laundry: [[0, 0, 0.3, 0.34, 'a'], [0.3, 0, 0.3, 0.34, 'a'], [0.6, 0, 0.4, 0.34, 'm']], balcony: [[0, 0, 0.22, 1, 'm'], [0.7, 0.3, 0.2, 0.45, 'a']] };
  const miniPlan = (t, key) => {
    const k = 86 / Math.max(t.W, t.D * 1.35), w = t.W * k, d = t.D * k, x = (100 - w) / 2, y = (72 - d) / 2;
    return `<svg viewBox="0 0 100 72" aria-hidden="true"><rect x="${x}" y="${y}" width="${w}" height="${d}" class="mp-f"/>${(MINI[key] || []).map(([a, c, e, f, g]) => `<rect x="${x + a * w}" y="${y + c * d}" width="${e * w}" height="${f * d}" class="mp-${g}"/>`).join('')}<rect x="${x}" y="${y}" width="${w}" height="${d}" class="mp-w"/><path d="M${x + w * 0.3} ${y}h${w * 0.32}" class="mp-o"/><path d="M${x + w * 0.62} ${y + d}h${w * 0.2}" class="mp-d"/></svg>`;
  };
  const chooserHtml = () => `<div class="rchoose"><h2>Новое помещение</h2>
    ${onAi ? `<div class="rai"><button data-rai="plan"><b>По плану квартиры</b><span>План от застройщика, скан или PDF: комната с размерами, окнами и дверями</span><i>ИИ</i></button><button data-rai="1"><b>По фото комнаты</b><span>Отметьте углы на снимке и впишите один размер — остальные посчитаются</span></button></div>` : ''}
    ${cap('С чистого листа')}
    <div class="rtypes">${Object.entries(ROOM_TYPES).map(([k, t]) => `<button data-rnew="${k}">${miniPlan(t, k)}<b>${esc(t.name)}</b><span>${fmtM(t.W)} × ${fmtM(t.D)} м</span></button>`).join('')}</div></div>`;
  const fmtM = (v) => (R(v / 10) / 100).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

  // ---------- Чертежи: масштаб k = мм на пиксель, отступы и шрифты — в пикселях экрана ----------
  const FS = 11.5;
  const box = () => ({ cw: Math.max(240, svgHost.clientWidth || 760), ch: Math.max(120, (svgHost.clientHeight || 280) - 44) }); // 44 — полоса кнопок над чертежом
  const txt = (x, y, s, k, cls = 'pl-dim', rot = 0, fs = FS) => `<text x="${R(x)}" y="${R(y)}" font-size="${(fs * k).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="${cls}"${rot ? ` transform="rotate(${rot} ${R(x)} ${R(y)})"` : ''}>${esc(s)}</text>`;
  const wide = (s, fs = FS) => String(s).length * fs * 0.58; // ширина подписи, px

  function planSvg(RM, b, sel) {
    const { W: RW, D: RD } = RM.room, { cw, ch } = box(), big = ch > 400, pad = big ? 88 : 54;
    const k = Math.max(RW / (cw - 2 * pad), RD / (ch - 2 * pad)), T = Math.max(60, 5 * k);
    const els = [`<rect x="${-T}" y="${-T}" width="${RW + 2 * T}" height="${RD + 2 * T}" class="pl-wall"/><rect x="0" y="0" width="${RW}" height="${RD}" class="pl-floor"/>`];
    for (const o of RM.openings) {
      els.push(`<rect ${wallSeg(RM, o.wall, o.u, o.w, T)} class="pl-op ${o.kind}"/>`);
      const [x0, z0, x1, z1] = wallLine(RM, o.wall, o.u, o.u + o.w), n = OUT[o.wall];
      if (o.kind === 'door') els.push(`<path d="M ${x0} ${z0} L ${x0 - n[0] * o.w} ${z0 - n[1] * o.w} A ${o.w} ${o.w} 0 0 ${o.wall === 'b' || o.wall === 'r' ? 0 : 1} ${x1} ${z1}" class="pl-swing"/>`);
      const s = `${tr(OPENINGS[o.kind])} ${R(o.w)}`, off = T + 11 * k;
      if (o.w / k > wide(s) - 8) els.push(txt((x0 + x1) / 2 + n[0] * off, (z0 + z1) / 2 + n[1] * off, s, k, 'pl-wl', n[0] ? -90 : 0));
    }
    // модули: сначала нижние, потом навесные (пунктиром) поверх
    const lay = (it) => (isFlat(it) && it.wall === 'free' ? 0 : it.level === 'wall' || it.place === 'ceiling' ? 3 : it.place === 'top' ? 2 : 1); // ковры — под мебелью, лампы и навесное — сверху
    const ord = [...b.items].sort((a, c) => lay(a.it) - lay(c.it));
    const ups = b.items.filter((e) => e.it.level === 'wall' && e.it.wall !== 'free');
    for (const e of ord) {
      const [x, , z, w, , d] = e.box, it = e.it, up = lay(it) === 3, on = it.id === sel, vert = w < d;
      const under = !up && ups.some((u) => u.box[0] < x + w - 1 && x < u.box[0] + u.box[3] - 1 && u.box[2] < z + d - 1 && z < u.box[2] + u.box[5] - 1);
      const n = OUT[it.wall] || [0, 0], al = (vert ? d : w) / k, ac = (vert ? w : d) / k, sh = under ? (vert ? w : d) * 0.2 : 0;
      const nm = tr(shortName(it, false)), wd = String(R(dimsOf(it).W)), glyph = glyphs(e);
      const s = [`${nm} ${wd}`, nm, wd].find((q) => wide(q) < al - 6);
      const pic = up ? '' : thingSvg(RM, e), show = s && !(pic && isFlat(it)) && ac > (glyph && !big ? 90 : 17) && (!up || big);
      const cx = x + w / 2 - n[0] * (glyph ? (vert ? w : d) * 0.385 : sh), cz = z + d / 2 - n[1] * (glyph ? (vert ? w : d) * 0.385 : sh);
      const fr = frontLine(e), poly = it.m?.type === 'corner' && cornerPlan(RM, it);
      els.push(`<g data-rit="${it.id}" class="pl-g"><title>${esc(tr(itemName(it)))} · ${R(dimsOf(it).W)} × ${R(dimsOf(it).D)}</title>${poly ? `<polygon points="${poly}"` : `<rect x="${x}" y="${z}" width="${w}" height="${d}"`} class="pl-it ${up ? 'up' : ''} ${it.m ? '' : 'ap'} ${pic ? 'th' : ''} ${on ? 'on' : ''}"/>${pic}${up ? '' : glyph}${fr && it.m && !up && !poly ? `<line ${fr} class="pl-front"/>` : ''}${show ? txt(cx, cz, s, k, `pl-t ${up ? 'up' : ''}`, vert ? -90 : 0) : ''}</g>`);
    }
    if (big) for (const w of ['b', 'l', 'r', 'f']) els.push(chain(RM, b, w, T, k));
    // габариты комнаты: снизу и справа
    const o = T + (big ? 56 : 28) * k;
    els.push(dimLine(0, RD + o, RW, RD + o, R(RW), k), dimLine(RW + o, 0, RW + o, RD, R(RD), k));
    return svgOf(-(cw * k - RW) / 2, -(ch * k - RD) / 2, cw * k, ch * k, els, 'data-plan="1"');
  }
  // вещь 3D-библиотеки на чертеже: вид сверху или спереди теми же телами и цветами, что в 3D
  const thingBody = (it, th, view) => {
    const d = dimsOf(it), cols = thingColors(th, it.c);
    return thingFlat(th, d.W, d.H, d.D, view).map((q) => { const f = `style="fill:${esc(slotColor(cols, q.m))}"`; return q.k === 'r' ? `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="${q.r}" ${f}/>` : q.k === 'e' ? `<ellipse cx="${q.x + q.w / 2}" cy="${q.y + q.h / 2}" rx="${q.w / 2}" ry="${q.h / 2}" ${f}/>` : `<path d="M${q.pts.map((p) => p.join(' ')).join('L')}Z" ${f}/>`; }).join('');
  };
  function thingSvg(RM, e) {
    const th = thingIdOf(e.it); if (!th) return '';
    const { O, r } = placeOf(RM, e.it), M = { 0: [1, 0, 0, 1], 90: [0, -1, 1, 0], 180: [-1, 0, 0, -1], 270: [0, 1, -1, 0] }[r]; if (!M) return '';
    return `<g class="pl-th" transform="matrix(${M.join(' ')} ${R(O[0])} ${R(O[2])})">${thingBody(e.it, th, 'top')}</g>`;
  }
  // угловой модуль на плане — его настоящим контуром
  const cornerPlan = (RM, it) => { const m = it.m, a = placeOf(RM, it), P = cornerTop(m, 0); return (cornerOf(m).side === 'r' ? mirrorPts(P, m.W) : P).map(([x, z]) => { const q = xf([x, 0, z], a.O, a.r); return `${R(q[0])},${R(q[2])}`; }).join(' '); };
  const OUT = { b: [0, -1], f: [0, 1], l: [-1, 0], r: [1, 0] };
  const svgOf = (x, y, w, h, els, attr) => `<svg class="draw-svg" viewBox="${R(x)} ${R(y)} ${R(w)} ${R(h)}" ${attr}>${els.join('')}</svg>`;
  function dimLine(x0, y0, x1, y1, s, k, side = 1) {
    const v = x0 === x1, t = 4 * k, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return `<path d="M${R(x0)} ${R(y0)}L${R(x1)} ${R(y1)}${v ? `M${R(x0 - t)} ${R(y0)}h${R(2 * t)}M${R(x0 - t)} ${R(y1)}h${R(2 * t)}` : `M${R(x0)} ${R(y0 - t)}v${R(2 * t)}M${R(x1)} ${R(y0 - t)}v${R(2 * t)}`}" class="pl-ch"/>${txt(v ? mx + side * 9 * k : mx, v ? my : my + side * 9 * k, s, k, 'pl-dim', v ? -90 : 0)}`;
  }
  // мойка и варочная — значками, как на обычном плане кухни
  function glyphs(e) {
    const it = e.it; if (!it.sink && !it.hob) return '';
    const a = placeOf(get().R, it), { W, D } = dimsOf(it), q = (x, z, w, d) => { const c = xfBox([x, 0, z, w, 1, d], a.O, a.r); return [R(c[0]), R(c[2]), R(c[3]), R(c[5])]; };
    if (it.sink) { const w = Math.min(500, W - 100), d = Math.min(340, D - 220), [x, y, sw, sd] = q((W - w) / 2, 90, w, d); return `<rect x="${x}" y="${y}" width="${sw}" height="${sd}" rx="50" class="pl-gl"/>`; }
    return [[-0.24, 0.24, 72], [0.24, 0.24, 88], [-0.24, 0.57, 88], [0.24, 0.57, 72]].map(([dx, dz, r]) => { const [x, y] = q(W / 2 + dx * Math.min(W, 600), dz * D, 0, 0); return `<circle cx="${x}" cy="${y}" r="${r}" class="pl-gl"/>`; }).join('');
  }
  const shortName = (it, w = true) => `${itemName(it).replace(/\s*\(.*?\)/g, '').replace(/,.*/, '')}${w ? ` ${R(dimsOf(it).W)}` : ''}`;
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
    const { W, D } = dimsOf(e.it), a = placeOf(get().R, e.it);
    const p0 = xfBox([0, 0, D, W, 1, 1], a.O, a.r);
    if (p0[3] > p0[5]) return `x1="${p0[0]}" y1="${p0[2]}" x2="${p0[0] + p0[3]}" y2="${p0[2]}"`;
    return `x1="${p0[0]}" y1="${p0[2]}" x2="${p0[0]}" y2="${p0[2] + p0[5]}"`;
  }
  function chain(RM, b, w, T, k) {
    const list = b.items.filter((e) => e.it.wall === w && e.it.level !== 'wall' && !isFlat(e.it)).map((e) => spanOf(e.it));
    if (!list.length) return '';
    const n = OUT[w], off = T + 30 * k, L = wallLen(RM, w), out = [];
    const pts = [...new Set([0, ...list.flat(), L].map(R))].sort((a, c) => a - c);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0, x1, z1] = wallLine(RM, w, pts[i], pts[i + 1]), len = pts[i + 1] - pts[i], v = n[0] !== 0, sd = v ? n[0] : n[1];
      out.push(dimLine(x0 + n[0] * off, z0 + n[1] * off, x1 + n[0] * off, z1 + n[1] * off, len / k > wide(len) ? len : '', k, sd));
    }
    return out.join('');
  }

  // ---------- Развёртка стены ----------
  function wallSvg(RM, b, w, sel) {
    const L = wallLen(RM, w), H = RM.room.H, { cw, ch } = box(), big = ch > 400, padX = big ? 130 : 60, top = 30, bot = 58;
    const k = Math.max(L / (cw - 2 * padX), H / (ch - top - bot));
    const els = [`<rect x="0" y="0" width="${L}" height="${H}" class="wl-bg"/>`], Y = (y) => H - y;
    for (const o of RM.openings.filter((o) => o.wall === w)) {
      const y0 = o.kind === 'window' ? o.y : 0, s = `${tr(OPENINGS[o.kind])} ${R(o.w)} × ${R(o.h)}`;
      els.push(`<rect x="${o.u}" y="${Y(y0 + o.h)}" width="${o.w}" height="${o.h}" class="wl-op ${o.kind}"/>${o.w / k > wide(s) ? txt(o.u + o.w / 2, Y(y0 + o.h / 2), s, k, 'pl-wl') : ''}`);
    }
    // столешница и цоколь — общие детали помещения
    for (const p of b.parts.filter((p) => !p.item && (p.mat === 'top' || p.name === 'Цоколь кухни'))) {
      const u = toU(RM, w, p.box);
      if (u) els.push(`<rect x="${u[0]}" y="${Y(p.box[1] + p.box[4])}" width="${u[1]}" height="${p.box[4]}" class="wl-p" style="fill:${esc(p.color)}"/>`);
    }
    for (const e of b.items.filter((e) => e.it.wall === w)) {
      const it = e.it, u0 = it.u || 0, y0 = it.y || 0, d = dimsOf(it), nm = tr(shortName(it)), th = thingIdOf(it);
      const inner = e.built ? [...e.built.parts].sort((a, c) => a.box[2] + a.box[5] - (c.box[2] + c.box[5])).map((p) => `<rect x="${u0 + p.box[0]}" y="${Y(y0 + p.box[1] + p.box[4])}" width="${p.box[3]}" height="${p.box[4]}" class="wl-p" style="fill:${esc(p.color)}"/>`).join('')
        : th ? `<g class="pl-th" transform="translate(${R(u0)} ${R(Y(y0 + d.H))})">${thingBody(it, th, 'front')}</g>` : `<rect x="${u0}" y="${Y(y0 + d.H)}" width="${d.W}" height="${d.H}" class="wl-ap"/>${d.W / k > wide(nm) ? txt(u0 + d.W / 2, Y(y0 + d.H / 2), nm, k, 'pl-t') : ''}`;
      els.push(`<g data-rit="${it.id}" class="wl-g ${it.id === sel ? 'on' : ''}"><title>${esc(tr(itemName(it)))} · ${R(d.W)} × ${R(d.H)}</title>${inner}<rect x="${u0}" y="${Y(y0 + d.H)}" width="${d.W}" height="${d.H}" class="wl-box"/></g>`);
    }
    // цепочки: снизу — нижние модули и вся стена, сверху — навесные
    const row = (up, yy, sd) => {
      const list = b.items.filter((e) => e.it.wall === w && !isFlat(e.it) && ((e.it.level === 'wall') === up)).map((e) => spanOf(e.it));
      if (!list.length) return '';
      const pts = [...new Set([0, ...list.flat(), L].map(R))].sort((a, c) => a - c);
      return pts.slice(0, -1).map((p, i) => { const len = pts[i + 1] - p; return dimLine(p, yy, pts[i + 1], yy, len / k > wide(len) ? len : '', k, sd); }).join('');
    };
    const low = row(false, H + 12 * k, 1);
    els.push(low, row(true, -10 * k, -1), dimLine(0, H + (low ? 36 : 14) * k, L, H + (low ? 36 : 14) * k, R(L), k), dimLine(-16 * k, 0, -16 * k, H, R(H), k, -1));
    if (big) {
      const note = (y, s) => `<text x="${R(L + 10 * k)}" y="${R(Y(y))}" font-size="${(FS * k).toFixed(1)}" dominant-baseline="central" class="pl-wl">${esc(s)}</text>`;
      if (RM.worktop.on && b.parts.some((p) => p.mat === 'top')) els.push(note(kitOf(RM).baseH, `${tr('столешница')} ${kitOf(RM).baseH}`));
      const ups = b.items.filter((e) => e.it.wall === w && e.it.level === 'wall');
      if (ups.length) { const yb = Math.min(...ups.map((e) => e.it.y)); els.push(note(yb, `${tr('низ навесных')} ${R(yb)}`)); }
    }
    return svgOf(-(cw * k - L) / 2, -top * k - (ch - top - bot - H / k) * k / 2, cw * k, ch * k, els, 'data-wallsvg="1"');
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

  // ---------- Левая панель ----------
  const dd = (id, title, body, cls = '') => `<details class="more ${cls}" data-open="${id}" ${openSet().has(id) ? 'open' : ''}><summary>${title}</summary><div class="more-in">${body}</div></details>`;
  const openSet = () => new Set(get().openIds || []);
  function panelHtml() {
    const { R: RM } = get();
    if (!RM) return '';
    return `<div class="rl">${st.sub === 'walls' ? wallsHtml(RM) : st.sub === 'check' ? checkHtml() : furnishHtml(RM)}</div>`;
  }
  const catTitle = (g) => g.replace(/ модули$/, '');
  function furnishHtml(RM) {
    const T = ROOM_TYPES[RM.roomType];
    if (!st.cat || (!T.catalog[st.cat] && !['*all', '*lib', '*tpl'].includes(st.cat))) st.cat = Object.keys(T.catalog)[0];
    const chip = (k, n) => `<button data-rcat="${esc(k)}" aria-pressed="${st.cat === k && !st.q}">${esc(n)}</button>`;
    return `<input type="search" class="rl-q" data-rq value="${esc(st.q)}" placeholder="Найти модуль, мебель, декор" aria-label="Найти модуль, мебель, декор">
      <div class="rl-chips">${chip('*lib', '3D-библиотека')}${Object.keys(T.catalog).map((g) => chip(g, catTitle(g))).join('')}${tpl?.list().length ? chip('*tpl', 'Мои шаблоны') : ''}${chip('*all', 'Все изделия')}</div>
      <div class="rl-to"><span>К стене</span><div class="seg">${['b', 'l', 'r', 'f'].map((w) => `<button data-rto="${w}" aria-pressed="${st.to === w}" title="${WALLS[w]}">${WALL_SHORT[w]}</button>`).join('')}</div></div>
      <div class="rl-list">${tilesHtml(RM)}</div>`;
  }
  // плитки раздела или найденное по словам
  function tilesHtml(RM) {
    const T = ROOM_TYPES[RM.roomType], grid = (l) => `<div class="rtiles">${l.join('')}</div>`;
    const q = st.q.trim().toLowerCase();
    if (q) {
      const ws = q.split(/\s+/), l = roomRows(RM.roomType).filter((r) => { const h = `${r.name} ${tr(r.name)} ${r.en || ''}`.toLowerCase(); return ws.every((w) => h.includes(w)); }).slice(0, 60);
      return l.length ? grid(l.map((r) => { const e = r.e; if (e) return libTile(e); const g = Object.keys(T.catalog).find((g) => T.catalog[g].includes(r.c)); return g ? tile(r.c, `data-radd="${esc(g)}" data-i="${T.catalog[g].indexOf(r.c)}"`) : tile(r.c, r.c.a ? `data-radd-a="${r.c.a}"` : `data-radd-k="${r.c.k}"`); })) : '<p class="hint">Ничего не нашлось. Попробуйте другое слово: «шкаф», «стол», «холодильник».</p>';
    }
    if (st.cat === '*tpl') { const l = tpl?.list() || []; return l.length ? grid(l.map(tplTile)) : '<p class="hint">Своих шаблонов изделий пока нет.</p>'; }
    if (st.cat === '*lib') {
      // разделы 3D-библиотеки; внутри раздела — его модели
      const n = libCounts();
      if (!st.lib) return catsOf(n).map(([g, l]) => { const cs = l.filter((c) => c[0] !== '*'); return cs.length ? `${cap(esc(g))}${grid(cs.map((c) => { const f = libFind({ cat: c }).find((e) => e.src === 'thing') || libFind({ cat: c })[0]; return `<button class="rtile mdl" data-rlib="${esc(c)}"><span class="rtp">${picHtml(f)}</span><b>${esc(c)}</b><span>${n.by[c]}</span></button>`; }))}` : ''; }).join('');
      const l = st.lib === '*fav' ? libFind({ cat: '*fav' }) : libFind({ cat: st.lib });
      return `<button class="link rl-back" data-rlib="">← Все разделы</button>${cap(esc(st.lib))}${grid(l.map(libTile))}`;
    }
    if (st.cat === '*all') return CATEGORIES.map((c) => { const l = Object.entries(PRODUCTS).filter(([, p]) => p.cat === c && p.type !== 'free'); return l.length ? cap(esc(c)) + grid(l.map(([k]) => tile({ k }, `data-radd-k="${k}"`))) : ''; }).join('');
    return `${grid(T.catalog[st.cat].map((c, i) => tile(c, `data-radd="${esc(st.cat)}" data-i="${i}"`)))}<button class="link rl-back" data-rcat="*lib">Диваны, техника, свет, декор — в 3D-библиотеке →</button>`;
  }
  const over = (c) => { const o = {}; for (const f of ['W', 'H', 'D', 'preset', 'leaves', 'sec']) if (c[f]) o[f] = c[f]; return Object.keys(o).length ? o : null; };
  const libTile = (e) => `<button class="rtile mdl" data-radd-m="${esc(e.id)}" title="${esc(e.name)} · ${e.dims.join(' × ')} мм"><span class="rtp">${picHtml(e)}</span><b>${esc(e.name)}</b><span>${e.dims[0]} мм</span></button>`;
  const tplTile = (x) => { const p = tpl.pic(x); return `<button class="rtile" data-radd-t="${esc(x.e.id)}" title="${esc(x.e.name)} · ${p.size} мм"><span class="rtp">${p.svg}</span><b>${esc(x.e.name)}</b><span>${p.size}</span></button>`; };
  function tile(c, attr) {
    const P = c.k ? PRODUCTS[c.k] : null, A = c.a ? APPLIANCES[c.a] : null;
    const name = c.name || P?.name || A?.name, W = c.W || P?.W || A?.W;
    return `<button class="rtile" ${attr} title="${esc(name)}"><span class="rtp">${A ? (APPL_THING[c.a] ? `<img data-th="t:${APPL_THING[c.a]}" alt="">` : applPic(A)) : productThumb(c.k, 72, over(c))}</span><b>${esc(name)}</b><span>${R(W)} мм</span></button>`;
  }
  // встраиваемая посудомойка: снаружи виден только фасад кухни
  function applPic({ W, H }) {
    const s = Math.max(W, H), P = s * 0.06, q = (x, y, w, h, c) => `<rect x="${R(P + x)}" y="${R(P + y)}" width="${R(w)}" height="${R(h)}" fill="${c}" stroke="var(--ts)" stroke-width="${R(s / 150)}"/>`;
    return `<svg viewBox="0 0 ${R(W + 2 * P)} ${R(H + 2 * P)}" width="72" height="72" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${q(0, 0, W, H, 'var(--ta)')}${q(0, 0, W, 110, 'var(--ta)')}${q(W * 0.3, 45, W * 0.4, 20, 'var(--td)')}</svg>`;
  }
  // «Стены и окна»: размеры, пол, проёмы, общая столешница и цоколь
  function wallsHtml(RM) {
    const T = ROOM_TYPES[RM.roomType];
    return `${cap('Комната, мм')}
      <div class="ins-grid3"><label>Ширина<input type="number" data-rdim="W" value="${R(RM.room.W)}"></label><label>Глубина<input type="number" data-rdim="D" value="${R(RM.room.D)}"></label><label>Потолок<input type="number" data-rdim="H" value="${R(RM.room.H)}"></label></div>
      <p class="hint">Задняя стена — вверху плана. Глубина — левая и правая стены.</p>
      <label class="kindsel">Вид помещения<select data-rset="type">${Object.entries(ROOM_TYPES).map(([k, t]) => `<option value="${k}" ${k === RM.roomType ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      ${cap('Окна и двери')}
      ${RM.openings.map((o, i) => `<div class="rop"><div class="rop-h"><select data-rop="kind" data-i="${i}" aria-label="Что это">${Object.entries(OPENINGS).map(([k, v]) => `<option value="${k}" ${k === o.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <button class="x" data-ra="op-del" data-i="${i}" aria-label="Удалить">×</button></div>
        <div class="rop-g"><label>Стена<select data-rop="wall" data-i="${i}">${Object.entries(WALL_SHORT).filter(([k]) => k !== 'free').map(([k, v]) => `<option value="${k}" ${k === o.wall ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>От угла<input type="number" data-rop="u" data-i="${i}" value="${R(o.u)}"></label><label>Ширина<input type="number" data-rop="w" data-i="${i}" value="${R(o.w)}"></label><label>Высота<input type="number" data-rop="h" data-i="${i}" value="${R(o.h)}"></label>${o.kind === 'window' ? `<label>От пола<input type="number" data-rop="y" data-i="${i}" value="${R(o.y)}"></label>` : ''}</div></div>`).join('') || '<p class="hint">Пока глухие стены.</p>'}
      <div class="row3"><button data-ra="op-add" data-k="window">+ Окно</button><button data-ra="op-add" data-k="door">+ Дверь</button><button data-ra="op-add" data-k="arch">+ Проём</button></div>
      ${T.worktop || RM.worktop.on ? `${cap('Кухня целиком')}
        <label class="tog"><input type="checkbox" data-rset="worktop" ${RM.worktop.on ? 'checked' : ''}> Общая столешница</label>
        ${RM.worktop.on ? `<div class="ins-grid2"><label>Толщина<select data-rset="topT">${[26, 28, 38, 40].map((v) => `<option ${v === RM.worktop.T ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Свес спереди<input type="number" data-rset="topOver" value="${RM.worktop.over}"></label></div>
        <label class="tog"><input type="checkbox" data-rset="splash" ${RM.worktop.splash ? 'checked' : ''}> Фартук из материала столешницы</label>
        ${RM.worktop.splash ? `<div class="ins-grid2"><label>Высота фартука<input type="number" data-rset="splashH" value="${R(RM.worktop.splashH || kitOf(RM).upperY - kitOf(RM).baseH)}"></label><label>Толщина фартука<input type="number" data-rset="splashT" value="${R(RM.worktop.splashT || 10)}"></label></div>` : ''}` : ''}
        <label class="tog"><input type="checkbox" data-rset="plinth" ${RM.plinth.on ? 'checked' : ''}> Общий цоколь, ${RM.plinth.h} мм</label>` : ''}`;
  }
  // «Проверка»: все замечания с кнопками исправления
  const issHtml = (x, i) => `<li class="iss ${x.level}"><span class="lv">${x.level === 'error' ? 'Ошибка' : 'Замечание'}</span> ${esc(x.text)}${x.why ? `<span class="why">${esc(x.why)}</span>` : ''}
    <div class="fx">${x.fixes.map((f, fi) => `<button class="${fi ? '' : 'pri'}" data-ra="rfix" data-i="${i}" data-f="${fi}">${esc(f.label)}</button>`).join('')}${x.items.length ? `<button data-ra="rshow" data-i="${i}">Показать</button>` : ''}</div></li>`;
  function checkHtml() {
    const { issues } = get();
    if (!issues.length) return '<div class="rok"><b>Всё в порядке</b><p>Проходы, окна и двери, мойка и варочная, сами модули — замечаний нет.</p></div>';
    const er = issues.filter((x) => x.level === 'error').length;
    return `${cap(er ? 'Сначала ошибки' : 'Можно лучше')}<ol class="riss">${issues.map(issHtml).join('')}</ol>`;
  }

  // ---------- Правая панель: выбранный модуль или всё помещение ----------
  const matName = (v) => decorInfo(v)?.name || v;
  const matCard = (RM, k, name) => dd(`r-fin-${k}`, `<span class="ins-sw" style="background:${decorInfo(RM.decor[k])?.color || '#ccc'}"></span><span class="ins-mn"><b>${name}</b><small>${esc(matName(RM.decor[k]))}</small></span>`,
    `${decorPal(RM.decor[k], (d) => `data-rdec="${k}" data-c="${d}"`)}${packMatsHtml(splitFinish(RM.decor[k]).t, (e) => `data-rdec="${k}" data-c="#ffffff|${texKey(e)}"`, k === 'top' ? ['Камень', 'Дерево', 'Металл', 'Плитка'] : ['Дерево', 'Камень', 'Металл', 'Кожа', 'Ткани'])}`);
  const styleName = (s) => `${FRONT_STYLES[s.front]?.name || ''}${s.handle && s.handle !== 'any' ? `, ${(HANDLES[s.handle]?.name || '').toLowerCase()}` : ''}`;
  // Общие размеры и правила: набор или всё помещение; исключения модулей остаются
  const setCard = (RM) => {
    const list = scopesOf(RM), sc = list.includes(st.scope) ? st.scope : list[0], own = ownOf(RM, sc), ids = new Set(own.map((x) => x.it.id));
    return dd('r-set', `<span class="ins-mn"><b>Общие размеры и правила</b><small>${esc(SCOPES[sc].name)}: ${countOf(RM, sc)}</small></span>`, `
      <div class="seg rscope" role="group" aria-label="Где менять">${list.map((k) => `<button data-rscope="${k}" aria-pressed="${k === sc}"><span>${SCOPES[k].name}</span><small>${countOf(RM, k)}</small></button>`).join('')}</div>
      <div class="rset-rows">${setFields(sc).map((f) => { const v = setValue(RM, sc, f.id); if (v === undefined) return ''; return `<label class="lv-row"><span>${f.name}</span>${f.opts ? `<select data-rsetv="${f.id}" data-sc="${sc}">${Object.entries(f.opts).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : `<input type="number" data-rsetv="${f.id}" data-sc="${sc}" value="${Math.round(v * 10) / 10}" min="${f.min}" max="${f.max}" ${f.max <= 3 ? 'step="0.1"' : ''}>`}</label>`; }).join('')}</div>
      <p class="hint" data-rplan aria-live="polite">${st.setNote ? esc(st.setNote) : 'Меняется сразу во всех модулях. Значения, которые заданы в самом модуле, остаются.'}</p>
      ${own.length ? `<p class="hint">Свои значения: ${ids.size}</p><div class="rlist">${own.slice(0, 12).map(({ it, f }) => `<div class="rrow" data-rsel="${it.id}"><span class="rn">${esc(itemName(it))}</span><i>${esc(f.name)}</i></div>`).join('')}</div><button data-rforce="${sc}">Сделать как у всех</button>` : ''}`);
  };
  const styleCard = (RM) => { const s = RM.style || ROOM_STYLE0; return dd('r-style', `<span class="ins-mn"><b>Фасады и ручки</b><small>${esc(styleName(s))}</small></span>`,
    `${styleHtml(s, (k, v) => `data-rstyle="${k}" data-v="${v}"`, { compact: true })}${cap('Фурнитура')}${hwSysHtml(s.hwSys, (k, v) => `data-rstyle="${k}" data-v="${v}"`)}<p class="hint">Витрины и шкафы со стеклом из каталога оставляют свой вид фасада, ручки меняются у всех.</p>`); };
  const floorCard = (RM) => { const f = roomFloor(RM); return dd('r-floor', `<span class="ins-sw" style="background:${f.color}"></span><span class="ins-mn"><b>Пол</b><small>${esc(f.name)}</small></span>`,
    `<label class="kindsel">Покрытие<select data-rset="floor"><option value="auto" ${(RM.floor || 'auto') === 'auto' ? 'selected' : ''}>Под мебель (пол EGGER к декору)</option><option value="plain" ${RM.floor === 'plain' ? 'selected' : ''}>Обычный (${RM.roomType === 'bath' ? 'плитка' : 'паркет'})</option>
      <optgroup label="Полы EGGER">${Object.values(eggerFloors()).map((x) => `<option value="${x.code}" ${RM.floor === x.code ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup></select></label>`); };

  function specsHtml() {
    const { R: RM, b, sel, issues } = get();
    if (!RM) return '';
    const e = sel ? b.items.find((x) => x.it.id === sel) : null;
    // замечание о выбранном — прямо под его размерами; остальные свёрнуты в строку
    const mine = e ? issues.findIndex((x) => x.items.includes(sel)) : -1, x = issues[mine];
    const note = x ? `<div class="rnote ${x.level}"><p>${esc(x.text)}</p>${x.fixes[0] ? `<button data-ra="rfix" data-i="${mine}" data-f="0">${esc(x.fixes[0].label)}</button>` : ''}</div>` : '';
    const er = issues.some((q) => q.level === 'error');
    const all = st.sub === 'check' || e ? '' : issues.length ? `<button class="rcheck ${er ? 'error' : 'warn'}" data-ra="to-check">Проверка: ${issues.length}<span>Разобрать</span></button>` : '<div class="blk ok">Проверка помещения: всё в порядке ✓</div>';
    const foot = e ? `${note}<div class="rfoot"><button data-ra="edit">${e.it.m ? 'Открыть модуль' : 'Открыть отдельно'}</button><button class="danger" data-ra="del" data-id="${sel}">Удалить</button></div>` : all;
    return `<div class="ins">${e ? itemHtml(RM, e) : roomHtml(RM, b)}</div><div class="ins-foot">${foot}</div>`;
  }
  function itemHtml(RM, e) {
    const it = e.it, d = dimsOf(it), free = it.wall === 'free', f = (k, l, v) => `<label>${l}<input type="number" data-rit="${k}" value="${R(v)}"></label>`;
    const th = thingIdOf(it), lvl = th ? 'Из 3D-библиотеки' : !it.m ? 'Не изготавливается, для плана' : it.level === 'wall' ? 'Навесной модуль' : free ? 'Стоит свободно' : 'Нижний модуль';
    return `${cap('Выбрано')}<h2 class="ins-h">${esc(itemName(it))}</h2><p class="ins-sub">${lvl}${free ? '' : ` · ${WALLS[it.wall]}`}</p>
      <div class="ins-grid2">${f('W', 'Ширина', d.W)}${free ? f('cx', 'От левой стены', e.box[0]) : f('u', 'От угла', it.u || 0)}</div>
      <div class="ins-grid3">${f('H', 'Высота', d.H)}${f('D', 'Глубина', d.D)}${f('y', 'От пола', it.y || 0)}</div>
      ${cap('Стена')}<div class="seg rwalls">${['b', 'l', 'r', 'f'].map((w) => `<button data-ra="to-wall" data-w="${w}" aria-pressed="${it.wall === w}">${WALL_SHORT[w]}</button>`).join('')}</div>
      <div class="rtogs"><label><input type="checkbox" data-ritf="free" ${free ? 'checked' : ''}> Не у стены</label>${it.m && it.level !== 'wall' && RM.roomType === 'kitchen' ? `<label><input type="checkbox" data-ritf="sink" ${it.sink ? 'checked' : ''}> Мойка</label><label><input type="checkbox" data-ritf="hob" ${it.hob ? 'checked' : ''}> Варочная</label>` : ''}</div>
      ${cutOf(it) && it.underTop ? `${cap(it.sink ? 'Вырез под мойку' : 'Вырез под варочную')}<div class="ins-grid2"><label>Ширина выреза<input type="number" data-rcut="w" value="${R(cutOf(it).w)}"></label><label>Глубина выреза<input type="number" data-rcut="h" value="${R(cutOf(it).h)}"></label></div>${cutOf(it).typical ? '<p class="hint">Размер типовой. Впишите размер из паспорта вашей модели.</p>' : ''}` : ''}
      ${th && Object.keys(thingOf(th).k || {}).length ? `${cap('Цвета и материалы')}${slotsHtml(thingColors(th, it.c), 'data-rs', st.slots)}` : ''}
      ${it.m ? '' : swapHtml(it, th)}
      ${it.m ? `${cap('Фасады всех модулей')}${matCard(RM, 'front', 'Фасады')}${styleCard(RM)}` : ''}`;
  }
  function roomHtml(RM, b) {
    const s = b.summary, area = R(((s.area.body || 0) + (s.area.front || 0) + (s.area.box || 0)) * 10) / 10;
    const row = (k, v) => `<div class="ins-row"><span>${k}</span><b>${v}</b></div>`;
    const byWall = ['b', 'l', 'r', 'f', 'free'].map((w) => [w, b.items.filter((x) => x.it.wall === w).sort((a, c) => (a.it.level === 'wall') - (c.it.level === 'wall') || (a.it.u || 0) - (c.it.u || 0))]).filter(([, l]) => l.length);
    const list = byWall.map(([w, l]) => `${cap(WALL_SHORT[w])}<div class="rlist">${l.map((x) => `<div class="rrow" data-rsel="${x.it.id}"><span class="rn">${x.it.level === 'wall' ? '↑ ' : ''}${esc(itemName(x.it))}</span><i>${R(dimsOf(x.it).W)}</i>${w !== 'free' ? `<button class="x" data-ra="mv-l" data-id="${x.it.id}" title="Поменять с соседом слева" aria-label="Левее">‹</button><button class="x" data-ra="mv-r" data-id="${x.it.id}" title="Поменять с соседом справа" aria-label="Правее">›</button>` : ''}</div>`).join('')}</div>`).join('');
    return `<h2 class="ins-h">${esc(ROOM_TYPES[RM.roomType].name)}</h2><p class="ins-sub">${b.items.length ? 'Щёлкните модуль, чтобы изменить его.' : 'Пока пусто — выберите модуль слева.'}</p>
      ${cap('Материалы всех модулей')}${matCard(RM, 'front', 'Фасады')}${matCard(RM, 'body', 'Корпус')}${RM.worktop.on ? matCard(RM, 'top', 'Столешница') : ''}${floorCard(RM)}
      ${cap('Вид')}${styleCard(RM)}${s.modules ? setCard(RM) : ''}
      ${b.items.length ? `<div class="ins-rows">${row('Модулей', s.modules)}${s.appliances ? row('Техника и мебель', s.appliances) : ''}${row('Деталей', s.parts)}${row('ЛДСП', `${area.toLocaleString('ru-RU')} м²`)}</div>${dd('r-list', `<span class="ins-mn"><b>Модули по стенам</b><small>${b.items.length}</small></span>`, list)}` : ''}`;
  }

  // вещь библиотеки, которой нарисован предмет (старая техника «для плана» — тоже)
  const thingIdOf = (it) => (isThing(it.thing) ? it.thing : APPL_THING[it.a] || null);
  // «Заменить»: похожие вещи того же раздела встают на это же место
  function swapHtml(it, th) {
    const e = libItem(th ? `t:${th}` : `p:${it.asset}`), l = e ? similar(e, 9) : [];
    return l.length ? `${cap('Заменить на похожее')}<div class="m3-sim">${l.map((x) => `<button data-rswap="${esc(x.id)}" title="${esc(x.name)} · ${x.dims.join(' × ')} мм">${picHtml(x)}</button>`).join('')}</div>` : '';
  }
  function swapThing(id) {
    const row = libRow(libItem(id)), { sel } = get(); if (!row) return;
    commit((RM) => {
      const i = RM.items.findIndex((x) => x.id === sel); if (i < 0) return;
      const o = RM.items[i], b0 = itemBox(RM, o), it = itemFrom(RM, row), d0 = dimsOf(o), d1 = dimsOf(it);
      Object.assign(it, { id: o.id, wall: o.wall, rot: o.rot, cx: o.cx, cz: o.cz, u: Math.max(0, (o.u || 0) + (d0.W - d1.W) / 2) });
      if (it.place === 'ceiling') it.y = Math.max(0, RM.room.H - d1.H); else if (o.wall !== 'free' && it.place === 'wall') it.y = Math.max(0, Math.min(RM.room.H - d1.H, b0[1] + (d0.H - d1.H) / 2)); else it.y = o.y || 0;
      if (o.wall !== 'free') it.u = Math.min(it.u, Math.max(0, wallLen(RM, o.wall) - d1.W));
      RM.items[i] = it;
      // новая вещь крупнее — отодвигается от соседей, если есть куда
      const b = itemBox(RM, it); if (it.place !== 'top') { const np = moveItem(RM, it, { x: b[0] + b[3] / 2, z: b[2] + b[5] / 2, y: it.y || 0 }, { snap: false, collide: true }); if (np) Object.assign(it, np); }
    });
  }
  function paintThing(k, v) { commit((RM) => { const it = item(RM, get().sel); if (it) it.c = { ...(it.c || {}), [k]: v }; }); }

  // ---------- Действия ----------
  const item = (RM, id) => RM.items.find((x) => x.id === id);
  function addFrom(c) {
    let fits = true;
    commit((RM) => { const r = addItem(RM, c, st.to); fits = r.fits; onSelect(r.it.id); });
    if (!fits) notify('У стен нет свободного места — элемент поставлен с наложением. Сдвиньте его или уберите лишнее.');
  }
  function onClick(e) {
    const t = e.target.closest('[data-rai],[data-rv],[data-rdraw],[data-rcat],[data-ra],[data-rnew],[data-radd],[data-radd-k],[data-radd-a],[data-radd-m],[data-rlib],[data-rs][data-slot],[data-rswap],[data-radd-t],[data-rto],[data-rsel],[data-rdec],[data-rstyle],[data-rit]');
    if (!t) return;
    const { R: RM, sel, issues } = get();
    if (t.dataset.rai) { onAi?.(t.dataset.rai); return; }
    if (t.dataset.rv) { st.view = st.view === t.dataset.rv ? 'split' : t.dataset.rv; render(); return; }
    if (t.dataset.rdraw) { st.draw = t.dataset.rdraw; if (st.draw !== 'plan') st.to = st.draw; render(); if (st.sub === 'furnish') notify('panel'); return; }
    if (t.dataset.rcat) { st.cat = t.dataset.rcat; st.lib = ''; st.q = ''; notify('panel'); return; }
    if (t.dataset.rnew) { commit(() => ({ replace: newRoom(t.dataset.rnew) })); return; }
    if (t.dataset.rto) { st.to = t.dataset.rto; notify('panel'); return; }
    if (t.dataset.raddT) { const x = tpl.byId(t.dataset.raddT); if (x) addFrom({ m: x.t.m, name: x.e.name }); return; }
    if (t.dataset.raddM) { const e = libItem(t.dataset.raddM); if (e) addFrom(libRow(e)); return; }
    if (t.dataset.rlib !== undefined) { st.lib = t.dataset.rlib; notify('panel'); return; }
    if (t.dataset.slot) { paintThing(t.dataset.slot, t.dataset.v); return; }
    if (t.dataset.rswap) { swapThing(t.dataset.rswap); return; }
    if (t.dataset.radd !== undefined) { addFrom(ROOM_TYPES[RM.roomType].catalog[t.dataset.radd][+t.dataset.i]); return; }
    if (t.dataset.raddK) { const P = PRODUCTS[t.dataset.raddK]; addFrom({ k: t.dataset.raddK, level: P.rules?.base === 'none' ? 'wall' : 'floor' }); return; }
    if (t.dataset.raddA) { addFrom({ a: t.dataset.raddA }); return; }
    if (t.dataset.rsel) { if (e.target.closest('button')) return; onSelect(t.dataset.rsel === sel ? null : t.dataset.rsel); return; }
    if (t.dataset.rstyle) { const k = t.dataset.rstyle, v = t.dataset.v; commit((RM) => { RM.style = { ...(RM.style || ROOM_STYLE0), [k]: v }; if (fieldOf(k)) said(RM, 'all', k, v); else RM.items.forEach((x) => { if (x.m) applyRoomStyle(x.m, { [k]: v }); }); }); return; }
    if (t.dataset.rdec) { const k = t.dataset.rdec, c = t.dataset.c; commit((RM) => { RM.decor[k] = c; if (k !== 'top') said(RM, 'all', k === 'body' ? 'dBody' : 'dFront', c); }); return; }
    if (t.dataset.rscope) { st.scope = t.dataset.rscope; st.setNote = ''; notify('specs'); return; }
    if (t.dataset.rforce) { const sc = t.dataset.rforce; commit((RM) => { const own = ownOf(RM, sc); for (const f of new Set(own.map((x) => x.f))) applySet(RM, sc, f.id, RM.sets[sc][f.id], { force: true }); st.setNote = ''; }); return; }
    if (t.tagName === 'g' || t.closest('g[data-rit]')) { const g = t.closest('[data-rit]'); if (g?.tagName === 'g') { onSelect(g.dataset.rit); } return; }
    const a = t.dataset.ra;
    if (!a) return;
    const id = t.dataset.id || sel;
    if (a === 'doors') { const on = !view.isOpen(); view.setOpen(on); t.setAttribute('aria-pressed', String(on)); }
    if (a === 'walls') { st.walls = !st.walls; render(); }
    if (a === 'to-check') notify('check');
    if (a === 'z-in') view.zoomBy(1.25); if (a === 'z-out') view.zoomBy(0.8); if (a === 'z-fit') view.fit(); if (a === 'help') help.toggle();
    if (a === 'v-iso') view.go('iso');
    if (a === 'v-front') view.go('front');
    if (a === 'v-top') view.go('top');
    if (a === 'v-eye') view.go('eye');
    if (a === 'op-add') commit((RM) => { const k = t.dataset.k; RM.openings.push({ id: newId('o'), kind: k, wall: k === 'window' ? 'b' : 'f', u: 300, w: k === 'window' ? 1200 : 900, y: 850, h: k === 'window' ? 1400 : 2100 }); });
    if (a === 'op-del') commit((RM) => { RM.openings.splice(+t.dataset.i, 1); });
    if (a === 'del') { commit((RM) => { RM.items = RM.items.filter((x) => x.id !== id); }); if (id === sel) onSelect(null); }
    if (a === 'edit') onEdit(id);
    if (a === 'dup') commit((RM) => { onSelect(copyItem(RM, item(RM, id)).id); });
    if (a === 'mv-l' || a === 'mv-r') commit((RM) => swapNeighbour(RM, item(RM, id), a === 'mv-l' ? -1 : 1));
    if (a === 'to-wall') commit((RM) => { const it = item(RM, id); Object.assign(it, nextSpot(RM, it, t.dataset.w)); });
    if (a === 'rot') commit((RM) => rotItem(RM, item(RM, id), +t.dataset.d));
    if (a === 'rfix') { const x = issues[+t.dataset.i]; commit((RM) => { x.fixes[+t.dataset.f].apply(RM); }); }
    if (a === 'rshow') { const x = issues[+t.dataset.i]; onSelect(x.items[0]); }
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
  // применить общее значение и сказать, сколько модулей изменилось
  function said(RM, sc, id, v) { const p = applySet(RM, sc, id, v); st.setNote = `Изменено модулей: ${p.hit.length}.${p.kept.length ? ` Оставлено как есть: ${p.kept.length} — значение задано в самом модуле.` : ''}`; return p; }
  function onInput2(e) { const el = e.target, id = el.dataset.rsetv, out = document.querySelector('[data-rplan]'); if (!id || !out) return; const f = fieldOf(id), v = f.opts ? el.value : parseFloat(el.value); if (f.opts || (v >= f.min && v <= f.max)) { const p = planSet(get().R, el.dataset.sc, id, v); out.textContent = `Изменится модулей: ${p.hit.length}${p.kept.length ? `, останутся со своим значением: ${p.kept.length}` : ''}`; } else out.textContent = `От ${f.min} до ${f.max} мм`; }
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
      if (k === 'splash') RM.worktop.splash = el.checked;
      if ((k === 'splashH' || k === 'splashT') && v > 0) RM.worktop[k] = v;
    });
    if (el.dataset.rop) commit((RM) => { const o = RM.openings[+el.dataset.i], k = el.dataset.rop; o[k] = k === 'kind' || k === 'wall' ? el.value : Math.max(0, v || 0); });
    if (el.dataset.slotC) { const it = item(get().R, sel), th = thingIdOf(it); paintThing(el.dataset.slotC, tintOf(thingColors(th, it.c)[el.dataset.slotC].v, el.value)); return; }
    if (el.dataset.rit && Number.isFinite(v)) commit((RM) => {
      const it = item(RM, sel), k = el.dataset.rit;
      if (['W', 'H', 'D'].includes(k)) { if (v <= 0) return; if (it.m) { it.m[k] = v; if (k !== 'W') markOwn(it, k); } else { const th = thingIdOf(it); it[k] = th ? clampDim(th, 'WHD'.indexOf(k), v) : v; if (k === 'H' && it.place === 'ceiling') it.y = Math.max(0, RM.room.H - it.H); } }
      else if (k === 'cx') it.cx = v + (get().b.items.find((x) => x.it.id === sel)?.box[3] ?? dimsOf(it).W) / 2;
      else { it[k] = v; if (k === 'y') markOwn(it, 'y'); }
    });
    if (el.dataset.rsetv) { const id = el.dataset.rsetv, f = fieldOf(id), x = f.opts ? el.value : v; if (!f.opts && !(x >= f.min && x <= f.max)) { el.value = setValue(get().R, el.dataset.sc, id); st.setNote = `${f.name}: от ${f.min} до ${f.max} мм`; notify('specs'); return; } commit((RM) => { said(RM, el.dataset.sc, id, x); if (['front', 'handle', 'hwSys'].includes(id) && el.dataset.sc === 'all') RM.style = { ...(RM.style || ROOM_STYLE0), [id]: x }; }); return; }
    if (el.dataset.rcut && v > 0) commit((RM) => { const it = item(RM, sel), c = cutOf(it); it.cut = { w: c.w, h: c.h, [el.dataset.rcut]: v }; });
    if (el.dataset.ritf === 'free') commit((RM) => { const it = item(RM, sel); if (el.checked) toFree(RM, it, { b: 0, l: 90, r: 270, f: 180 }[it.wall]); else Object.assign(it, nextSpot(RM, it, st.to)); });
    else if (el.dataset.ritf) commit((RM) => { item(RM, sel)[el.dataset.ritf] = el.checked; });
  }
  // общая столешница: у нижних кухонных модулей крыша ЛДСП, высота — до столешницы
  function applyWorktop(RM) {
    for (const it of RM.items) {
      if (!it.m || it.level === 'wall' || !PRODUCTS[it.m.kind]?.rules?.top) continue;
      if (PRODUCTS[it.m.kind].rules.top !== 'countertop') continue;
      if (RM.worktop.on) { it.m.rules.top = 'panel'; it.m.H = kitOf(RM).baseH - RM.worktop.T; it.underTop = true; }
      else { it.m.rules.top = 'countertop'; it.m.H = kitOf(RM).baseH; it.underTop = false; }
    }
  }

  // ---------- Перетаскивание на плане ----------
  let drag = null;
  function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
  svgHost.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('g[data-rit]'), svg = e.target.closest('svg.draw-svg');
    if (svg && !g && get().sel) { onSelect(null); return; }
    if (!g || !svg) return;
    const { R: RM } = get(), it = item(RM, g.dataset.rit);
    if (!it) return;
    onSelectSoft(it.id, g);
    drag = { it, g, svg, p0: svgPt(svg, e), box: itemBox(RM, it), wall: st.draw !== 'plan', moved: false, np: null, ghost: null };
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  // Правила те же, что в 3D (moveItem): прилипает к стенам и соседям, не заходит в другие модули.
  // На развёртке — вдоль этой стены, навесной ещё и вверх-вниз. Тень показывает, куда встанет.
  svgHost.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = svgPt(drag.svg, e), dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, { R: RM } = get(), it = drag.it;
    if (Math.hypot(dx, dy) > 25) drag.moved = true;
    if (!drag.moved) return;
    let bx = drag.box, at;
    if (drag.wall) {
      const c = itemBox(RM, { ...it, u: (it.u || 0) + dx });
      at = { x: c[0] + c[3] / 2, z: c[2] + c[5] / 2, y: it.level === 'wall' ? Math.max(0, (it.y || 0) - dy) : it.y || 0 };
    } else at = { x: bx[0] + bx[3] / 2 + dx, z: bx[2] + bx[5] / 2 + dy, y: it.y || 0 };
    const np = moveItem(RM, it, at, { snap: !e.altKey });
    if (!np || (drag.wall && np.wall !== it.wall)) return;
    drag.np = np;
    const n = { ...it, ...np }, d = dimsOf(it);
    bx = itemBox(RM, n);
    const r = drag.wall ? [n.u || 0, RM.room.H - (n.y || 0) - d.H, d.W, d.H] : [bx[0], bx[2], bx[3], bx[5]];
    if (!drag.ghost) { drag.ghost = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); drag.ghost.setAttribute('class', 'pl-it on ghost'); drag.svg.append(drag.ghost); drag.g.style.opacity = '.35'; }
    ['x', 'y', 'width', 'height'].forEach((k, i) => drag.ghost.setAttribute(k, R(r[i])));
  });
  svgHost.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.np) dragCommit(d.it.id, d.np); else { if (d.moved) draw(); onSelect(d.it.id); }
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
  function onSelectSoft(id, g) { svgHost.querySelectorAll('.pl-it.on,.wl-g.on').forEach((x) => x.classList.remove('on')); (g.querySelector('.pl-it') || g).classList.add('on'); }
  // поиск по каталогу: перерисовываем только плитки, поле не теряет фокус
  function onInput(e) {
    if (e.target.dataset.rsetv) { onInput2(e); return; }
    if (e.target.dataset.rq === undefined) return;
    st.q = e.target.value;
    const box = document.querySelector('#panel .rl-list'), RM = get().R;
    if (box && RM) { box.innerHTML = tilesHtml(RM); fillPics(box); }
    document.querySelectorAll('#panel [data-rcat]').forEach((x) => x.setAttribute('aria-pressed', String(!st.q && x.dataset.rcat === st.cat)));
  }

  host.addEventListener('click', onClick);
  // раскрытая часть цвета показывает и фотоматериалы (панель справа — вне этого блока)
  document.addEventListener('toggle', (e) => { const k = e.target.dataset?.slotD; if (!k || !e.target.closest('#specs')) return; const on = e.target.open; if (on === st.slots.has(k)) return; st.slots[on ? 'add' : 'delete'](k); if (on) notify('specs'); }, true);
  return { help, render, panelHtml, specsHtml, onClick, onChange, onInput, is3d, st, viewHost, dragCalc, dragCommit, setView(v) { view = v; } };
}
