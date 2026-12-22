// Инструменты правки в «Конструкторе»: полоса инструментов, строка значений под 3D, действия с выбранным,
// клавиши, буфер обмена, группы, цифровая клавиатура и точные поля детали справа. Жесты — edit3d.js, изменения — partops.js.
import { unit as appUnit } from './units.js';
import { anchor, addDim } from './dims.js';
import { noEdgeMat, grainAcross, hasGrain } from './materials.js';
import * as P from './partops.js';
import { thickAx } from './joints.js';
import { newId } from './model.js';

import { GUIDE_KINDS, GUIDE_MAX, acrossOf, addGuide, delGuide, setGuide } from './guides.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const AXN = ['X', 'Y', 'Z'], AXT = ['По ширине (X)', 'По высоте (Y)', 'По глубине (Z)'];
const CLIP = 'mebel3d.clip', UNIT = 'mebel3d.unit', PAD = 'mebel3d.pad';
const get0 = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set0 = (k, v) => { try { localStorage.setItem(k, v); } catch { /* нет хранилища */ } };

// главные инструменты — в полосе с подписями, остальные — под «Ещё»
export const MAIN_TOOLS = ['sel', 'move', 'size', 'measure'];
export const ED_TOOLS = [
  ['sel', 'Выбор (V): щелчок по детали, Cmd / Ctrl + щелчок — несколько', 'Выбор', '<path d="M6 3.5l12 7.2-5.3 1.2 3.2 6.1-2.4 1.3-3.2-6.2L6 17z"/>'],
  ['frame', 'Рамка (S): слева направо — детали целиком внутри, справа налево — все задетые', 'Рамка', '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><path d="M9 9h6v6H9z"/>'],
  0,
  ['move', 'Двигать (M): тяните деталь или стрелки. Shift — по одной оси, Alt — копия, Ctrl — без прилипания', 'Двигать', '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>'],
  ['rotate', 'Повернуть (Q): шаг 15°, с Alt — любой угол', 'Повернуть', '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M19.5 3.5v4h-4"/>'],
  ['size', 'Размер (R): тяните ручку на стороне детали или введите число', 'Растянуть', '<path d="M5 5h14v14H5z"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>'],
  ['mirror', 'Зеркало (E): плоскость можно тянуть мышью', 'Зеркало', '<path d="M12 3v18" stroke-dasharray="2.5 2.5"/><path d="M9 6.5v11L3.5 17.5zM15 6.5v11l5.5 0z"/>'],
  0,
  ['panel', 'Панель в проём (P): щёлкните по пустому месту', 'Панель в проём', '<path d="M4 4h16v16H4z"/><path d="M12 8v8M8 12h8"/>'],
  ['drill', 'Сверлить (D): щёлкните по пласти или торцу детали', 'Сверлить', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5"/>'],
  ['measure', 'Измерить (T): точка за точкой — расстояние, угол, площадь', 'Измерить', '<path d="M3 15.5L15.5 3 21 8.5 8.5 21z"/><path d="M7 11.5l2 2M10 8.5l3 3M13 5.5l2 2"/>'],
  ['guide', 'Линии разметки (L): плоскости и линии, к которым прилипают детали', 'Разметка', '<path d="M3 8h18M8 3v18" stroke-dasharray="3 2.4"/><path d="M12.5 12.5h7v7h-7z"/>'],
];

export function createEditUI({ view, bar, get, setSel, commit, stepBack, note, onDrill, afterTool = () => {}, addPanelExtra = null, labelOf = null, ctx = () => null, onCtx = () => {} }) {
  const S = {
    tool: 'sel', axis: 0, from: 0, sub: null, group: null, hidden: new Set(), last: null, unit: { cm: 'cm', in: 'in', fr: 'in' }[appUnit] || get0(UNIT) || 'mm', pad: get0(PAD) === '1' || matchMedia?.('(pointer:coarse)').matches,
    panel: { kind: 'v', t: '', setback: 0 }, arr: { mode: 'row', n: [2, 1, 1], step: [100, 100, 100], cn: 6, total: 360, axis: 1, turn: true }, drill: { d: 5, depth: 12, n: 1, step: 32, dir: 'v' }, meas: null, angle: 90, gd: { k: 'plane', ax: 0 },
  };
  const ed = view.edit, keysNow = () => get().sel, ps = () => keysNow().map((k) => P.partOf(get().built, k)).filter(Boolean);
  const len = (s) => P.parseLen(s, S.unit), kU = { mm: 1, cm: 10, m: 1000, in: 25.4 }[S.unit] || 1;
  const show = (v) => n1(v / ({ mm: 1, cm: 10, m: 1000, in: 25.4 }[S.unit])), uName = () => ({ mm: 'мм', cm: 'см', m: 'м', in: '″' })[S.unit];
  // одно действие = один шаг отмены; fn возвращает ключи, которые станут выбранными
  function act(fn, keep = true) {
    let r = null; const b = get().built;
    commit((m) => { r = fn(m, b); });
    const has = new Set(get().built.parts.map((p) => p.key)), k = (Array.isArray(r) ? r : keep ? keysNow() : []).filter((x) => has.has(x));
    setSel(k); return r;
  }
  const ready = () => { if (!keysNow().length) { note('Сначала выберите деталь — щёлкните по ней.'); return false; } return true; };

  // ---------- изменения из 3D ----------
  function onEdit(e) {
    const { m } = get();
    if (e.kind === 'frame') { const all = expand(e.keys); setSel(e.add ? [...new Set([...keysNow(), ...all])] : all); return; }
    if (e.kind === 'move') { doMove(e.d, e.copy); return; }
    if (e.kind === 'rotate') { S.angle = e.deg; S.axis = e.axis; act((q, b) => P.rotateParts(q, b, keysNow(), e.axis, e.deg, e.pivot)); return; }
    if (e.kind === 'face') { const key = keysNow()[0], p = P.partOf(get().built, key); if (!p) return; const i = e.f % 3, v = p.box[i + 3] + (e.f < 3 ? -e.d : e.d); act((q, b) => { P.resizePart(q, b, key, i, v, e.f < 3 ? 2 : 0); }); return; }
    if (e.kind === 'plane') { renderBar(); return; }
    if (e.kind === 'panel') {
      const t = len(S.panel.t) || m.rules.t || 18, back = +S.panel.setback || 0;
      act((q, b) => [P.addPanel(q, b, S.panel.kind, e.op, e.pt, { t, setback: back })]);
      return;
    }
    if (e.kind === 'drill') onDrill(e, S.drill);
  }
  function doMove(d, copy) {
    const keys = keysNow(); if (!keys.length) return;
    S.axis = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)));
    if (copy) act((q, b) => P.copyParts(q, b, keys, d)); else act((q, b) => P.moveParts(q, b, keys, d));
    S.last = { d, copy, src: keys }; renderBar();
  }
  // набранное после сдвига число: «300» — точное расстояние, «x25» — 25 копий с тем же шагом, «/4» — разделить расстояние на 4 части
  function typed(raw) {
    const s = raw.trim().toLowerCase(), L = S.last, cnt = /^[xх*×]\s*(\d+)$|^(\d+)\s*[xх×]$/.exec(s), div = /^\/\s*(\d+)$/.exec(s);
    if (cnt || div) {
      const n = +(cnt ? cnt[1] || cnt[2] : div[1]);
      if (!L?.copy) return note('Сначала скопируйте деталь: потяните с Alt или нажмите «Копия». Потом «x25» — сделает 25 копий с тем же шагом.');
      if (!(n >= 1 && n <= 300)) return note('Копий можно сделать от 1 до 300.');
      stepBack(); setSel(L.src.filter((k) => P.partOf(get().built, k)));
      const d = div ? L.d.map((v) => v / n) : L.d;
      act((q, b) => { const ids = []; for (let i = 1; i <= n; i++) ids.push(...P.copyParts(q, b, L.src, d.map((v) => v * i))); return ids; });
      S.last = { ...L, d, n }; note(`Копий: ${n}, шаг ${n1(Math.hypot(...d))} мм.`); return;
    }
    const v = len(s);
    if (v == null) return note('Не понял число. Можно: 300 · 30 см · 600/2 · x25');
    if (L && !L.n && L.fresh !== false) { // точное расстояние для только что сделанного сдвига
      const h = Math.hypot(...L.d) || 1, d = L.d.map((q) => (q / h) * v);
      stepBack(); setSel(L.src.filter((k) => P.partOf(get().built, k))); doMove(d, L.copy); S.last.fresh = false; return;
    }
    if (!ready()) return;
    const d = [0, 0, 0]; d[S.axis] = v; doMove(d, false); S.last.fresh = false;
  }

  // ---------- группы ----------
  // щелчок по детали группы выбирает всю группу; двойной щелчок — войти в неё и править отдельные детали
  const expand = (keys) => { const { m } = get(), out = new Set(); for (const k of keys) { const g = P.groupOf(m, k); if (g && g.id !== S.group) g.keys.forEach((q) => out.add(q)); else out.add(k); } return [...out]; };
  function pickKeys(key) { const { m } = get(), g = P.groupOf(m, key); if (S.group && g?.id !== S.group) S.group = null; return expand([key]); }
  function dbl(key) { const g = P.groupOf(get().m, key); if (!g || g.id === S.group) return false; S.group = g.id; setSel([key]); note(`Вы внутри группы «${g.name}». Esc — выйти.`); return true; }

  // ---------- видимость ----------
  function applyHidden() { const has = new Set(get().built.parts.map((p) => p.key)); view.setHidden([...S.hidden].filter((k) => has.has(k))); }
  function hide(keys) { keys.forEach((k) => S.hidden.add(k)); applyHidden(); setSel([]); renderBar(); }
  function isolate(keys) { ed.st.only = true; S.hidden = new Set(get().built.parts.map((p) => p.key).filter((k) => !keys.includes(k))); applyHidden(); renderBar(); view.focus(keys); }
  // глаз в дереве: спрятать или показать
  function toggleHidden(keys) { const off = keys.length && keys.every((k) => S.hidden.has(k)); keys.forEach((k) => (off ? S.hidden.delete(k) : S.hidden.add(k))); if (!S.hidden.size) ed.st.only = false; applyHidden(); if (!off && keysNow().some((k) => S.hidden.has(k))) setSel(keysNow().filter((k) => !S.hidden.has(k))); renderBar(); }
  function showAll() { const back = ed.st.only; ed.st.only = false; S.hidden.clear(); applyHidden(); if (back) view.fit(); renderBar(); afterTool(); }

  // ---------- буфер обмена (общий для всех проектов на этом компьютере) ----------
  function copy(cut = false) {
    if (!ready()) return; const c = P.toClip(get().m, get().built, keysNow());
    if (!c) return note('Эту деталь скопировать нельзя: она гнутая и строится правилами.');
    c.from = get().m.pid || ''; set0(CLIP, JSON.stringify(c));
    if (cut) act((m) => { P.deleteParts(m, keysNow()); return []; });
    note(`${cut ? 'Вырезано' : 'Скопировано'}: ${c.items.length}. Вставить — Ctrl + V, можно в другом проекте.`);
  }
  function paste() {
    let c = null; try { c = JSON.parse(get0(CLIP)); } catch { /* пусто */ }
    if (!c?.items?.length) return note('В буфере пусто: выберите деталь и нажмите Ctrl + C.');
    const { m } = get(), same = c.from === (m.pid || '');
    act((q, b) => P.pasteClip(q, b, c, same ? null : [0, 0, 0])); setTool('move', true);
    note('Вставлено на то же место — передвиньте стрелками или введите расстояние.');
  }
  function dup() { if (!ready()) return; const k = keysNow(), b = P.bounds(ps().map((p) => p.box)), i = b[3] <= b[4] && b[3] <= b[5] ? 0 : b[4] <= b[5] ? 1 : 2, d = [0, 0, 0]; d[i] = Math.max(b[i + 3] + 32, 50); setTool('move', true); doMove(d, true); S.last.src = k; }
  function del() {
    const k = keysNow(); if (!k.length) return;
    act((m) => { P.deleteParts(m, k); return []; }, false);
    note(`Удалено: ${k.length}. Крепёж и отверстия под эти детали убраны. Вернуть — Ctrl + Z.`);
  }

  // ---------- инструмент ----------
  function setTool(t, keep = false) {
    if (S.tool === t && t !== 'sel') { if (keep) { renderBar(); return; } t = 'sel'; }
    if (!keep || t !== 'drill') S.fit = null;
    S.tool = t; S.sub = null; S.meas = null;
    if (t === 'mirror') { const { m } = get(); ed.st.mirror = { ...ed.st.mirror, at: [m.W, m.H, m.D][ed.st.mirror.axis] / 2 }; }
    ed.st.drillD = S.drill.d; ed.setTool(t); afterTool(t); renderBar();
    if (['rotate', 'size', 'mirror'].includes(t) && !keysNow().length) note('Теперь выберите деталь — щёлкните по ней.');
  }
  const axBtns = (cur, a = 'axis') => `<div class="seg vb-ax">${[0, 1, 2].map((i) => `<button data-ed="${a}" data-v="${i}" aria-pressed="${i === cur}" title="${AXT[i]}">${AXN[i]}</button>`).join('')}</div>`;
  const inp = (id, v, ph = '', w = 76, title = '') => `<input class="vb-in" type="text" inputmode="decimal" autocomplete="off" data-ed-in="${id}" value="${esc(v)}" placeholder="${esc(ph)}" style="width:${w}px" aria-label="${esc(title || ph || id)}" title="${esc(title)}">`;
  const lab = (t, h) => `<label class="vb-l"><span>${t}</span>${h}</label>`;
  const btn = (a, t, title = '', cls = '') => `<button class="${cls}" data-ed="${a}" title="${esc(title)}">${t}</button>`;
  function renderBar() {
    const { m, sel, active } = get(), n = sel.length, C = active && S.tool === 'sel' ? ctx() : null, on = active && !(S.tool === 'sel' && !n && !C && !S.hidden.size && !S.group);
    bar.hidden = !on; bar.classList.toggle('near', !!C); view.setBar(on && C ? bar : null, C?.at); if (!on) return;
    if (C) { const id = (C.keys || []).join(); if (id !== S.barId) { S.barId = id; S.sub = null; } nearBar(C, n); return; } // «Ещё» закрывается, когда выбрано другое
    const one = n === 1 ? ps()[0] : null, r = [];
    if (S.tool === 'sel' || S.tool === 'frame') {
      if (n) {
        r.push(btn('dup', 'Копия', 'Сделать копию рядом (Ctrl + D)'), btn('sub-arr', 'Массив', 'Ряд, сетка или круг копий'), n > 1 ? btn('sub-align', 'Выровнять', 'Края, середины, равные промежутки') : '',
          n > 1 ? btn('group', 'Группа', 'Объединить в группу (Ctrl + G)') : '', P.groupOf(m, sel[0]) ? btn('ungroup', 'Разгруппировать', 'Ctrl + Shift + G') : '',
          '<i></i>', btn('hide', 'Скрыть', 'Спрятать в 3D (H). В спецификации деталь остаётся'), btn('iso', 'Только это', 'Показать только выбранное (I)'), btn('zoomsel', 'Приблизить', 'Показать выбранное крупно (F)'), '<i></i>', btn('del', 'Удалить', 'Delete — вместе с крепежом и отверстиями', 'danger'));
      } else if (S.tool === 'frame') r.push('<span class="vb-t">Обведите детали рамкой</span>');
    }
    if (S.tool === 'move') r.push(axBtns(S.axis), lab(S.last?.fresh !== false && S.last ? 'Сдвинуто на' : 'Сдвинуть на', inp('move', S.last ? show(Math.hypot(...S.last.d)) : '', '300', 84, 'Число и Enter. После копии: x25 — 25 копий, /4 — разделить расстояние')), btn('dup', 'Копия', 'Копия рядом; с Alt можно тянуть сразу копию'), btn('sub-arr', 'Массив'), snapHtml());
    if (S.tool === 'rotate') r.push(axBtns(S.axis), lab('Угол', inp('rot', n1(S.angle), '90', 60, 'Градусы, Enter — повернуть')), btn('rot-', '−90°'), btn('rot+', '+90°'), btn('pivot', ed.st.pickPivot ? 'Щёлкните точку…' : ed.st.pivot ? 'Точка ✓' : 'Точка поворота', 'Вокруг какой точки вращать: угол, середина ребра', ed.st.pickPivot ? 'on' : ''), ed.st.pivot ? btn('pivot0', 'Вокруг центра') : '');
    if (S.tool === 'size') r.push(...(one ? [0, 1, 2].map((i) => lab(AXN[i], inp(`sz${i}`, show(one.box[3 + i]), '', 72, AXT[i]))) : ['<span class="vb-t">Выберите одну деталь</span>']), one ? `<select data-ed-s="from" title="Какая сторона остаётся на месте">${[['0', 'Держать начало'], ['1', 'Держать середину'], ['2', 'Держать конец']].map(([v, t]) => `<option value="${v}" ${+v === S.from ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '', snapHtml());
    if (S.tool === 'mirror') r.push(axBtns(ed.st.mirror.axis, 'maxis'), lab('Плоскость', inp('mir', show(ed.st.mirror.at), '', 72, 'Где стоит плоскость, от начала изделия')), btn('mir-mid', 'Середина', 'Плоскость — посередине изделия'), `<label class="tog"><input type="checkbox" data-ed-c="mcopy" ${ed.st.mirror.copy ? 'checked' : ''}> Оставить оригинал</label>`, btn('mir-go', 'Отразить', '', 'primary'));
    if (S.tool === 'panel') r.push(`<div class="seg">${Object.entries(P.PANEL_KINDS).map(([k, v]) => `<button data-ed="pkind" data-v="${k}" aria-pressed="${S.panel.kind === k}">${v}</button>`).join('')}</div>`, lab('Толщина', inp('pt', S.panel.t || show(m.rules.t || 18), '', 56)), S.panel.kind === 'f' ? '' : lab('Отступ спереди', inp('pback', show(+S.panel.setback || 0), '0', 56)), '<span class="vb-t">Щёлкните по проёму</span>');
    if (S.tool === 'drill' && S.fit) r.push(`<span class="vb-t">Щёлкните по детали, где поставить: <b>${esc(S.fit.name)}</b></span>`, btn('fit-done', 'Готово'));
    else if (S.tool === 'drill') r.push(lab('Ø', inp('dd', show(S.drill.d), '', 50, 'Диаметр')), lab('Глубина', inp('ddep', S.drill.depth ? show(S.drill.depth) : '', 'насквозь', 70, 'Пусто — насквозь')), lab('Штук', inp('dn', String(S.drill.n), '', 44)), ...(S.drill.n > 1 ? [lab('Шаг', inp('dst', show(S.drill.step), '', 50)), `<div class="seg">${[['v', '↕'], ['h', '↔']].map(([k, t]) => `<button data-ed="ddir" data-v="${k}" aria-pressed="${S.drill.dir === k}" title="${k === 'v' ? 'Ряд вверх' : 'Ряд вбок'}">${t}</button>`).join('')}</div>`] : []), btn('dpins', 'Ряд под полки 5/32', 'Отверстия под полкодержатели: Ø5, шаг 32 мм'));
    if (S.tool === 'measure') { const q = S.meas; r.push(q ? `<span class="vb-m">${q.dist != null ? `<b>${show(q.dist)} ${uName()}</b> <small>${AXN.map((a, i) => `${a} ${show(q.dx[i])}`).join(' · ')}</small>` : 'Щёлкните вторую точку'}${q.angle != null ? ` · угол <b>${n1(q.angle)}°</b> · площадь <b>${(Math.round(q.area * 1000) / 1000).toString().replace('.', ',')} м²</b> · путь ${show(q.path)}` : ''}</span>` : '<span class="vb-t">Щёлкните точку: углы и середины подсвечиваются</span>', q?.dist != null ? btn('meas+', 'Оставить на модели', 'Размер останется в 3D и будет меняться вместе с изделием') : '', q ? btn('meas0', 'Сначала') : ''); }
    if (S.tool === 'guide') r.push(...guideBar(m));
    if (S.tool !== 'sel' && S.tool !== 'guide' && S.tool !== 'frame' && S.tool !== 'measure' && S.tool !== 'panel' && S.tool !== 'drill' && !n) { r.length = 0; r.push('<span class="vb-t">Выберите деталь щелчком. Несколько — с Ctrl или рамкой</span>'); }
    if (S.group) r.push(`<span class="vb-t">Внутри группы</span>${btn('gout', 'Выйти', 'Esc')}`);
    if (S.hidden.size) r.push('<i></i>', btn('showall', `Показать всё (${S.hidden.size})`, 'Shift + H', 'on'));
    r.push(`<button class="vb-pad ${S.pad ? 'on' : ''}" data-ed="pad" title="Цифровая клавиатура для чисел: мм, см, м" aria-label="Цифровая клавиатура" aria-pressed="${!!S.pad}">${I('<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>')}</button>`);
    bar.innerHTML = (S.sub ? `<div class="vb-sub">${S.sub === 'arr' ? arrHtml() : alignHtml()}</div>` : '') + `<div class="vb-row">${r.filter(Boolean).join('')}</div>`;
  }
  // линии разметки: новая по числу, список поставленных — место правится тут же или перетаскиванием в 3D
  const GP = ['от левого края', 'от пола', 'от стены'];
  function guideBar(m) {
    const g = S.gd, two = [0, 1, 2].filter((i) => i !== g.ax), list = m.guides || [];
    return [`<div class="seg">${Object.entries(GUIDE_KINDS).map(([k, v]) => `<button data-ed="gkind" data-v="${k}" aria-pressed="${g.k === k}">${v}</button>`).join('')}</div>`, `<span class="vb-t">${g.k === 'plane' ? 'Поперёк оси' : 'Вдоль оси'}</span>`, axBtns(g.ax, 'gax'),
      ...(g.k === 'plane' ? [lab(`Место, ${uName()}`, inp('gat', '', '0', 66, GP[g.ax]))] : two.map((i, n) => lab(AXN[i], inp(n ? 'gat2' : 'gat', S.gd[n ? 'v2' : 'v1'] ?? '', '0', 60, GP[i])))), btn('gadd', 'Добавить', '', 'on'),
      ...(list.length ? ['<i></i>', ...list.map((q) => `<span class="vb-g ${ed.st.guideSel === q.id ? 'on' : ''}"><b>${q.k === 'plane' ? AXN[q.ax] : `↔ ${AXN[q.ax]}`}</b>${inp(`g:${q.id}:at`, show(q.at), '', 58, q.k === 'plane' ? GP[q.ax] : GP[acrossOf(q)[0]])}${q.k === 'line' ? inp(`g:${q.id}:at2`, show(q.at2), '', 58, GP[acrossOf(q)[1]]) : ''}<button data-ed="gdel" data-v="${q.id}" title="Убрать" aria-label="Убрать">×</button></span>`), list.length > 1 ? btn('gdel', 'Убрать все') : '', `<label class="tog"><input type="checkbox" data-ed-c="gshow" ${ed.st.guides === false ? '' : 'checked'}> Показывать и прилипать</label>`] : ['<span class="vb-t">Детали и полки прилипнут к разметке при перетаскивании</span>'])];
  }
  function putGuide() {
    const f = (k) => { const v = len(bar.querySelector(`[data-ed-in="${k}"]`)?.value || ''); return v; }, a = f('gat'), b = S.gd.k === 'line' ? f('gat2') : 0;
    if (a == null || b == null) { note('Введите место разметки — число в миллиметрах.'); return; }
    let g = null; commit((m) => { g = addGuide(m, S.gd.k, S.gd.ax, a, b); }); if (!g) note(`Линий разметки может быть до ${GUIDE_MAX}.`);
    ed.st.guides = true; ed.refresh(); S.gd.v1 = S.gd.v2 = undefined; renderBar(); onCtx('guides');
  }
  // Панель рядом с выбранным: названные действия, редкое — под «Ещё»
  function nearBar(C, n) {
    const { m, sel } = get(), r = [`<b class="vb-name">${esc(C.name)}${C.size ? `<small>${esc(C.size)}</small>` : ''}</b>`];
    if (C.open != null) r.push(btn('x-open', C.open ? 'Закрыть' : 'Открыть', 'O или двойной щелчок', 'on'));
    if (C.add) r.push(btn('x-add', 'Поставить внутрь', 'Полка, ящик, штанга…', 'on'));
    if (n) r.push(btn('x-move', 'Двигать', 'Стрелки и точное расстояние (M)'), n === 1 ? btn('x-size', 'Растянуть', 'Тянуть за сторону или ввести размер (R)') : btn('sub-align', 'Выровнять', 'Края, середины, равные промежутки'), n > 1 ? btn('group', 'Группа', 'Объединить в группу (Ctrl + G)') : '', btn('dup', 'Копия', 'Сделать копию рядом (Ctrl + D)'));
    if (n) r.push(btn('del', 'Удалить', 'Delete', 'danger'));
    r.push(btn('sub-more', 'Ещё', '', S.sub === 'more' ? 'on' : ''));
    if (C.up) r.push(`<button class="up" data-ed="x-up" title="На уровень выше (Esc)" aria-label="На уровень выше (Esc)">↑</button>`);
    if (S.hidden.size) r.push(btn('showall', `Показать всё (${S.hidden.size})`, 'Shift + H', 'on'));
    const more = () => `<div class="vb-row">${[n === 1 ? btn('x-edit', 'Отверстия и вырезы', 'Открыть деталь: отверстия, пазы, кромка, форма') : '', n ? btn('x-rotate', 'Повернуть', 'Q') : '', n ? btn('x-mirror', 'Зеркало', 'E') : '', n ? btn('sub-arr', 'Массив', 'Ряд, сетка или круг копий') : '', P.groupOf(m, sel[0]) ? btn('ungroup', 'Разгруппировать', 'Ctrl + Shift + G') : '', btn('x-hide', 'Скрыть', 'Спрятать в 3D (H). В спецификации деталь остаётся'), btn('x-iso', 'Только это', 'Показать только выбранное (I)'), btn('x-zoom', 'Приблизить', 'Показать выбранное крупно (F)')].filter(Boolean).join('')}</div>`;
    bar.innerHTML = (S.sub ? `<div class="vb-sub">${S.sub === 'arr' ? arrHtml() : S.sub === 'align' ? alignHtml() : more()}</div>` : '') + `<div class="vb-row">${r.filter(Boolean).join('')}</div>`;
  }
  const snapHtml = () => `<label class="tog" title="Прилипать к углам, краям и серединам соседних деталей. Ctrl — временно без прилипания"><input type="checkbox" data-ed-c="snap" ${ed.st.snap ? 'checked' : ''}> Прилипать</label><select data-ed-s="grid" title="Сетка">${[0, 1, 5, 10, 32, 50, 100].map((g) => `<option value="${g}" ${ed.st.grid === g ? 'selected' : ''}>${g ? `Сетка ${g}` : 'Без сетки'}</option>`).join('')}</select>`;
  function arrHtml() {
    const a = S.arr;
    return `<div class="seg">${[['row', 'Ряд и сетка'], ['circle', 'По кругу']].map(([k, t]) => `<button data-ed="arr-m" data-v="${k}" aria-pressed="${a.mode === k}">${t}</button>`).join('')}</div>
      ${a.mode === 'row' ? `<div class="vb-grid"><span></span><span>Штук</span><span>Шаг, ${uName()}</span>${[0, 1, 2].map((i) => `<span>${AXT[i]}</span>${inp(`an${i}`, String(a.n[i]), '', 52)}${inp(`as${i}`, show(a.step[i]), '', 72)}`).join('')}</div><p class="hint">Штук — вместе с выбранной деталью. Шаг со знаком минус — в другую сторону.</p>`
    : `<div class="vb-row">${lab('Штук', inp('acn', String(a.cn), '', 52))}${lab('Угол', inp('atot', n1(a.total), '', 56))}${axBtns(a.axis, 'arr-ax')}<label class="tog"><input type="checkbox" data-ed-c="aturn" ${a.turn ? 'checked' : ''}> Поворачивать</label></div><p class="hint">Вокруг середины изделия или точки, выбранной в «Повернуть».</p>`}
      <div class="vb-row">${btn('arr-go', 'Сделать', '', 'primary')}${btn('sub0', 'Отмена')}</div>`;
  }
  const alignHtml = () => `<div class="vb-grid al">${[['Лево', 'Центр', 'Право'], ['Низ', 'Середина', 'Верх'], ['Зад', 'Середина', 'Перед']].map((r, i) => `<span>${AXN[i]}</span>${r.map((t, s) => btn(`al-${i}-${s}`, t)).join('')}${keysNow().length > 2 ? btn(`dist-${i}`, 'Поровну', 'Равные промежутки между деталями') : ''}`).join('')}</div><p class="hint">Все выстраиваются по детали, которую выбрали первой.</p><div class="vb-row">${btn('sub0', 'Готово')}</div>`;

  function clickAct(a, v) {
    const { m } = get(), k = keysNow();
    if (a === 'dup') dup();
    if (a === 'gkind') { S.gd.k = v; renderBar(); } if (a === 'gax') { S.gd.ax = +v; renderBar(); } if (a === 'gadd') putGuide();
    if (a === 'gdel') { commit((m) => delGuide(m, v)); ed.refresh(); renderBar(); onCtx('guides'); }
    if (a === 'sub-more') { S.sub = S.sub === 'more' ? null : 'more'; renderBar(); }
    if (/^x-/.test(a)) {
      const C = ctx(), T = { 'x-move': 'move', 'x-size': 'size', 'x-rotate': 'rotate', 'x-mirror': 'mirror' }[a]; if (!C) return;
      if (T) setTool(T); else if (a === 'x-hide') hide(C.keys); else if (a === 'x-iso') isolate(C.keys); else if (a === 'x-zoom') view.focus(C.keys); else onCtx(a.slice(2));
      return;
    }
    if (a === 'sub-arr') { S.sub = S.sub === 'arr' ? null : 'arr'; const b = ps().length && P.bounds(ps().map((p) => p.box)); if (b) S.arr.step = [0, 1, 2].map((i) => Math.round(b[i + 3] + 50)); renderBar(); }
    if (a === 'sub-align') { S.sub = S.sub === 'align' ? null : 'align'; renderBar(); }
    if (a === 'sub0') { S.sub = null; renderBar(); }
    if (a === 'arr-m') { S.arr.mode = v; renderBar(); }
    if (a === 'arr-ax') { S.arr.axis = +v; renderBar(); }
    if (a === 'arr-go' && ready()) {
      const A = S.arr, total = A.mode === 'row' ? A.n.reduce((q, x) => q * Math.max(1, x), 1) : A.cn;
      if (total < 2) return note('Укажите, сколько штук сделать: хотя бы 2.');
      if (total * k.length > 500) return note('Слишком много деталей сразу: не больше 500.');
      const c = ed.st.pivot || [m.W / 2, m.H / 2, m.D / 2]; S.sub = null;
      act((q, b) => [...k, ...(A.mode === 'row' ? P.arrayGrid(q, b, k, A.n, A.step) : P.arrayCircle(q, b, k, A.cn, A.axis, c, A.total, A.turn))]);
    }
    if (/^al-/.test(a)) { const [, i, s] = a.split('-').map(Number); act((q, b) => P.alignParts(q, b, k, i, s)); }
    if (/^dist-/.test(a)) { let g = 0; act((q, b) => { g = P.distributeParts(q, b, k, +a.split('-')[1]); }); note(`Промежутки по ${n1(g)} мм.`); }
    if (a === 'group' && k.length > 1) { act((q) => { P.groupParts(q, k); }); note('Группа собрана. Двойной щелчок — править внутри.'); }
    if (a === 'ungroup') { const g = P.groupOf(m, k[0]); if (g) act((q) => { P.ungroup(q, g.id); }); }
    if (a === 'fit-done') setTool('sel');
    if (a === 'gout') { S.group = null; setSel([]); }
    if (a === 'hide') hide(k); if (a === 'iso') isolate(k); if (a === 'showall') showAll(); if (a === 'zoomsel') view.focus(k); if (a === 'del') del();
    if (a === 'axis') { S.axis = +v; if (S.last) S.last.fresh = false; renderBar(); }
    if (a === 'rot-' || a === 'rot+') { if (ready()) { const pv = ed.st.pivot; act((q, b) => P.rotateParts(q, b, k, S.axis, a === 'rot+' ? 90 : -90, pv)); keepPivot(pv); } }
    if (a === 'pivot') { ed.st.pickPivot = !ed.st.pickPivot; ed.refresh(); renderBar(); }
    if (a === 'pivot0') { ed.st.pivot = null; ed.refresh(); renderBar(); }
    if (a === 'maxis') { ed.st.mirror.axis = +v; ed.st.mirror.at = [m.W, m.H, m.D][+v] / 2; ed.refresh(); renderBar(); }
    if (a === 'mir-mid') { ed.st.mirror.at = [m.W, m.H, m.D][ed.st.mirror.axis] / 2; ed.refresh(); renderBar(); }
    if (a === 'mir-go' && ready()) { const q0 = ed.st.mirror; act((q, b) => P.mirrorParts(q, b, k, q0.axis, q0.at, q0.copy)); }
    if (a === 'pkind') { S.panel.kind = v; renderBar(); }
    if (a === 'ddir') { S.drill.dir = v; renderBar(); }
    if (a === 'dpins') { S.drill = { ...S.drill, d: 5, depth: 12, n: S.drill.n > 1 ? S.drill.n : 10, step: 32, dir: 'v' }; ed.st.drillD = 5; renderBar(); }
    if (a === 'meas+') { const L = ed.st.on.slice(-2).map(([p, at]) => anchor(p, at)); if (L.length === 2) { act((q) => { addDim(q, L[0], L[1]); }); ed.st.pts = []; S.meas = null; ed.refresh(); renderBar(); note('Размер остался на модели. Список и удаление — в свойствах изделия, «Размеры на модели».'); } }
    if (a === 'meas0') { ed.st.pts = []; S.meas = null; ed.refresh(); renderBar(); }
    if (a === 'pad') { S.pad = !S.pad; set0(PAD, S.pad ? '1' : '0'); if (!S.pad) closePad(); renderBar(); }
  }
  const keepPivot = (pv) => { if (pv) { ed.st.pivot = pv; ed.refresh(); renderBar(); } };
  function input(id, raw) {
    const k = keysNow(), v = len(raw), i = +id.slice(-1);
    if (id === 'gat' || id === 'gat2') { S.gd[id === 'gat' ? 'v1' : 'v2'] = raw; return; }
    if (id.startsWith('g:')) { const [, q, f] = id.split(':'); if (v == null) { renderBar(); return; } commit((m) => { setGuide(m, q, f, v); }); ed.refresh(); renderBar(); onCtx('guides'); return; }
    if (id === 'move') return typed(raw);
    if (id === 'rot') { const d = P.parseLen(raw); if (d == null || !ready()) return; S.angle = d; const pv = ed.st.pivot; act((q, b) => P.rotateParts(q, b, k, S.axis, d, pv)); keepPivot(pv); return; }
    if (/^sz\d/.test(id)) { if (v >= 1 && k.length === 1) act((q, b) => { P.resizePart(q, b, k[0], i, v, S.from); }); return; }
    if (id === 'mir') { if (v != null) { ed.st.mirror.at = v; ed.refresh(); } return; }
    if (id === 'pt') { S.panel.t = v > 0 ? raw : ''; return; }
    if (id === 'pback') { S.panel.setback = Math.max(0, v || 0); return; }
    if (id === 'dd') { S.drill.d = Math.max(0.5, v || 5); ed.st.drillD = S.drill.d; return; }
    if (id === 'ddep') { S.drill.depth = Math.max(0, v || 0); return; }
    if (id === 'dn') { S.drill.n = Math.max(1, Math.min(200, Math.round(+raw) || 1)); renderBar(); return; }
    if (id === 'dst') { S.drill.step = Math.max(1, v || 32); return; }
    if (/^an\d/.test(id)) { S.arr.n[i] = Math.max(1, Math.min(200, Math.round(+raw) || 1)); return; }
    if (/^as\d/.test(id)) { if (v != null) S.arr.step[i] = v; return; }
    if (id === 'acn') S.arr.cn = Math.max(2, Math.min(200, Math.round(+raw) || 2));
    if (id === 'atot') S.arr.total = P.parseLen(raw) || 360;
  }
  bar.addEventListener('click', (e) => { const b = e.target.closest('[data-ed]'); if (b) { e.preventDefault(); clickAct(b.dataset.ed, b.dataset.v); } });
  bar.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.edC) { const c = t.checked; if (t.dataset.edC === 'snap') ed.st.snap = c; if (t.dataset.edC === 'gshow') { ed.st.guides = c; ed.refresh(); onCtx('guides'); } if (t.dataset.edC === 'mcopy') ed.st.mirror.copy = c; if (t.dataset.edC === 'aturn') S.arr.turn = c; }
    if (t.dataset.edS === 'grid') ed.st.grid = +t.value;
    if (t.dataset.edS === 'from') S.from = +t.value;
    if (t.dataset.edIn && !['move', 'rot'].includes(t.dataset.edIn) && !t.dataset.done) input(t.dataset.edIn, t.value);
  });
  bar.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t.dataset?.edIn) return;
    if (e.key === 'Enter' && /^gat2?$/.test(t.dataset.edIn)) { e.preventDefault(); putGuide(); return; }
    if (e.key === 'Enter') { e.preventDefault(); t.dataset.done = '1'; input(t.dataset.edIn, t.value); setTimeout(() => { delete t.dataset.done; bar.querySelector(`[data-ed-in="${t.dataset.edIn}"]`)?.blur(); }); }
    if (e.key === 'Escape') { t.blur(); e.stopPropagation(); }
  });
  bar.addEventListener('focusin', (e) => { if (e.target.dataset?.edIn) e.target.select(); });

  // ---------- клавиши ----------
  const inField = () => { const a = document.activeElement; return ['INPUT', 'SELECT', 'TEXTAREA'].includes(a?.tagName) || a?.isContentEditable; };
  function key(e) {
    if (!get().active || inField()) return false;
    const mod = e.ctrlKey || e.metaKey, c = e.code, n = keysNow().length;
    const did = (f) => { e.preventDefault(); f(); return true; };
    if (mod) {
      if (c === 'KeyC') return n ? did(() => copy()) : false; if (c === 'KeyX') return n ? did(() => copy(true)) : false; if (c === 'KeyV') return did(paste); if (c === 'KeyD') return did(dup);
      if (c === 'KeyA') return did(() => setSel(get().built.parts.filter((p) => !S.hidden.has(p.key)).map((p) => p.key)));
      if (c === 'KeyG') return did(() => clickAct(e.shiftKey ? 'ungroup' : 'group')); return false;
    }
    if (c === 'Delete' || c === 'Backspace') return n ? did(del) : false;
    if (c === 'Escape') { if (ed.cancel()) { S.meas = null; renderBar(); return true; } if (S.sub) { S.sub = null; renderBar(); return true; } if (S.group) { S.group = null; setSel([]); return true; } if (S.tool !== 'sel') { setTool('sel'); return true; } return false; }
    // цифры сразу после действия — точное значение (как в SketchUp)
    const f = { move: 'move', rotate: 'rot', size: 'sz0', mirror: 'mir' }[S.tool];
    if (f && n && (/^[\d.,\-+/*]$/.test(e.key) || (S.tool === 'move' && S.last?.copy && /^[xх]$/i.test(e.key)))) { const el = bar.querySelector(`[data-ed-in="${f}"]`); if (el) { e.preventDefault(); el.focus(); el.value = e.key; el.setSelectionRange(1, 1); return true; } }
    if (e.altKey) return false;
    const T = { KeyV: 'sel', KeyS: 'frame', KeyM: 'move', KeyQ: 'rotate', KeyR: 'size', KeyE: 'mirror', KeyP: 'panel', KeyD: 'drill', KeyT: 'measure', KeyL: 'guide' }[c];
    if (T) return did(() => { if (S.tool !== T) setTool(T); });
    if (c === 'KeyH') return did(() => (e.shiftKey ? showAll() : n && hide(keysNow()))); if (c === 'KeyI') return n ? did(() => isolate(keysNow())) : false; if (c === 'KeyF') return did(() => view.focus(ctx()?.keys || keysNow()));
    if (c === 'Digit0' || c === 'Numpad0') return did(() => view.fit()); if (e.key === '+' || e.key === '=') return did(() => view.zoomBy(1.25)); if (e.key === '-' || e.key === '−') return did(() => view.zoomBy(0.8));
    if (/^Arrow/.test(c) && S.tool === 'sel') return did(() => view.turn(c === 'ArrowLeft' ? -Math.PI / 12 : c === 'ArrowRight' ? Math.PI / 12 : 0, c === 'ArrowUp' ? -Math.PI / 18 : c === 'ArrowDown' ? Math.PI / 18 : 0));
    const arrow = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 1], ArrowDown: [1, -1] }[c];
    if (arrow && n && S.tool === 'move') return did(() => { const d = [0, 0, 0]; d[e.shiftKey && arrow[0] ? 2 : arrow[0]] = arrow[1] * (ed.st.grid || 1) * (e.shiftKey && arrow[0] ? -1 : 1); doMove(d, false); });
    return false;
  }

  // ---------- цифровая клавиатура ----------
  let pad = null, padEl = null, buf = '';
  const padFor = (t) => t?.tagName === 'INPUT' && !t.readOnly && (t.type === 'number' || t.inputMode === 'decimal') && !t.closest('.npad');
  function closePad() { pad?.remove(); pad = null; padEl = null; }
  function openPad(t) {
    if (padEl === t) return; closePad(); padEl = t; buf = '';
    pad = document.createElement('div'); pad.className = 'npad'; pad.setAttribute('role', 'dialog'); pad.setAttribute('aria-label', 'Цифровая клавиатура');
    document.body.appendChild(pad); drawPad();
    const r = t.getBoundingClientRect(), w = 236, h = pad.offsetHeight;
    pad.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; pad.style.top = `${r.top - h - 10 > 8 ? r.top - h - 10 : Math.min(innerHeight - h - 8, r.bottom + 10)}px`;
    pad.addEventListener('pointerdown', (e) => e.preventDefault()); // поле не теряет фокус
    pad.addEventListener('click', (e) => { const b = e.target.closest('[data-pk]'); if (b) padKey(b.dataset.pk); });
  }
  function drawPad() {
    const isLen = !padEl.dataset.edIn || !/^(rot|atot|acn|an\d|dn)$/.test(padEl.dataset.edIn), v = buf ? P.parseLen(buf, isLen ? S.unit : 'mm') : null;
    pad.innerHTML = `<div class="np-d"><b>${esc(buf || padEl.value || '0')}</b><small>${v != null && isLen ? `${n1(v)} мм` : '&nbsp;'}</small></div>
      ${isLen ? `<div class="seg np-u">${[['mm', 'мм'], ['cm', 'см'], ['m', 'м'], ['in', '″']].map(([k, t]) => `<button data-pk="u-${k}" aria-pressed="${S.unit === k}">${t}</button>`).join('')}</div>` : ''}
      <div class="np-g">${['7', '8', '9', '⌫', '4', '5', '6', '÷', '1', '2', '3', '×', '0', ',', '−', '+'].map((k) => `<button data-pk="${k}">${k}</button>`).join('')}</div><div class="np-f"><button data-pk="esc">Отмена</button><button class="primary" data-pk="ok">Готово</button></div>`;
  }
  function padKey(k) {
    const t = padEl;
    if (k === 'esc') { closePad(); t.blur(); return; }
    if (k.startsWith('u-')) { S.unit = k.slice(2); set0(UNIT, S.unit); drawPad(); renderBar(); if (!document.contains(t)) { const q = bar.querySelector(`[data-ed-in="${t.dataset.edIn}"]`); if (q) { padEl = q; q.focus(); } } return; }
    if (k === '⌫') buf = buf.slice(0, -1);
    else if (k === 'ok') {
      const el = padEl, own = !!el.dataset.edIn, isLen = !own || !/^(rot|atot|acn|an\d|dn)$/.test(el.dataset.edIn), v = P.parseLen(buf || el.value, isLen && buf ? S.unit : own && isLen ? S.unit : 'mm');
      closePad();
      if (buf && v != null) { el.value = own ? buf : String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); el.blur(); return;
    } else buf += { '÷': '/', '×': '*', '−': '-' }[k] || k;
    drawPad();
  }
  document.addEventListener('focusin', (e) => { if (S.pad && padFor(e.target)) openPad(e.target); else if (pad && !pad.contains(e.target)) closePad(); });
  document.addEventListener('focusout', () => setTimeout(() => { if (pad && document.activeElement !== padEl) closePad(); }, 60));

  // ---------- точные поля детали (правая панель) ----------
  const EDGE = [0, 0.4, 1, 2];
  function partHtml(p) {
    const { m, built } = get(), t = thickAx(p), ax = [0, 1, 2].filter((i) => i !== t), la = Math.abs(p.box[3 + ax[0]] - p.L) <= Math.abs(p.box[3 + ax[1]] - p.L) ? ax[0] : ax[1], wa = ax.find((i) => i !== la), lock = !!p.prism;
    const f = (l, id, v, title = '') => (lock ? `<div class="ins-v"><span>${l}</span><b>${n1(v)}</b></div>` : `<label class="ins-v ed"><span>${l}</span><input type="text" inputmode="decimal" autocomplete="off" data-pf="${id}" value="${n1(v)}" title="${esc(title)}"></label>`);
    const g = lock ? null : P.gapsOf(m, built, p.key), GN = ['Слева', 'Снизу', 'Сзади', 'Справа', 'Сверху', 'Спереди'];
    const ed4 = lock || noEdgeMat(p) || p.sheet ? '' : `<div class="pf-edges"><span class="cap">Кромка</span>${[0, 1, 2, 3].map((i) => { const v = +p.edges[i] || 0, own = !EDGE.includes(v); return `<label title="${esc(edgeName(p, i))}"><span>${esc(edgeName(p, i))}</span><select data-pe="${i}">${EDGE.map((q) => `<option value="${q}" ${q === v ? 'selected' : ''}>${q ? `${n1(q)} мм` : 'нет'}</option>`).join('')}${own ? `<option value="${v}" selected>${n1(v)} мм</option>` : ''}<option value="own">своя…</option></select></label>`; }).join('')}
      <div class="pf-all"><span>Все стороны</span><span class="seg">${EDGE.map((q) => `<button data-ed2="edges-${q}" aria-pressed="${[0, 1, 2, 3].every((i) => (+p.edges[i] || 0) === q)}">${q ? n1(q) : 'нет'}</button>`).join('')}</span></div></div>`;
    const thk = lock ? '' : `<div class="pf-all pf-t"><span>Толщина</span><span class="seg">${[16, 18, 22].map((q) => `<button data-ed2="t-${q}" aria-pressed="${Math.abs(p.box[3 + t] - q) < 0.05}">${q}</button>`).join('')}</span></div>`;
    const across = grainAcross(p), gr = lock || p.mat === 'back' || !p.decor ? '' : `<div class="pf-all"><span>${hasGrain(p) ? 'Волокна' : 'Рисунок'}</span><span class="seg"><button data-ed2="grain-l" aria-pressed="${!across}">вдоль длины</button><button data-ed2="grain-w" aria-pressed="${across}">поперёк</button></span></div>`;
    const cut = p.cutL != null && !p.order && p.mat !== 'back' ? `<p class="pf-cut">Чистовой <b>${n1(p.L)} × ${n1(p.Wd)}</b><br>Пильный <b>${n1(p.cutL)} × ${n1(p.cutWd)}</b>${p.cutL !== p.L || p.cutWd !== p.Wd ? ' — за вычетом кромки' : ''}</p>` : '';
    return `<label class="pf-name"><span class="cap">Название</span><input type="text" data-pf="name" value="${esc(p.label || ((get().m.free || []).some((x) => x.id === p.key) ? p.name : ''))}" placeholder="${esc(labelOf ? labelOf(p.key) : p.name)}" maxlength="60"></label>
      <div class="ins-grid3 pf">${f('Длина', `s${la}`, p.box[3 + la])}${f('Ширина', `s${wa}`, p.box[3 + wa])}${f('Толщина', `s${t}`, p.box[3 + t], 'Соседние детали подгонятся')}</div>${thk}
      <div class="ins-grid3 pf">${f('X — слева', 'x0', p.box[0])}${f('Y — от пола', 'x1', p.box[1])}${f('Z — сзади', 'x2', p.box[2])}</div>
      ${g ? `<details class="more pf-g" data-open="gaps"><summary>Отступы до соседей</summary><div class="more-in"><div class="ins-grid2">${[0, 3, 1, 4, 2, 5].map((i) => f(GN[i], `g${i}`, g[i].d, 'Точный зазор: сдвинется только эта сторона')).join('')}</div></div></details>` : ''}
      ${ed4}${gr}${cut}`;
  }
  // кромка по сторонам детали: человеческое имя стороны в изделии
  function edgeName(p, i) {
    const t = thickAx(p), ax = [0, 1, 2].filter((q) => q !== t), la = Math.abs(p.box[3 + ax[0]] - p.L) <= Math.abs(p.box[3 + ax[1]] - p.L) ? ax[0] : ax[1], wa = ax.find((q) => q !== la);
    const N = [['левая', 'правая'], ['нижняя', 'верхняя'], ['задняя', 'передняя']], a = i < 2 ? wa : la, far = i === 0 || i === 3;
    return N[a][far ? 1 : 0];
  }
  function specsChange(t) {
    const k = keysNow(), key1 = k[0];
    if (t.dataset.pf === 'name') { const v = t.value.trim().slice(0, 60); act((m) => { const fp = (m.free || []).find((x) => x.id === key1); if (fp) fp.name = v || fp.name; else { const e = ((m.edit ||= {})[key1] ||= {}); if (v) e.name = v; else delete e.name; } }); return true; }
    if (t.dataset.pf) {
      const id = t.dataset.pf, i = +id[1], v = P.parseLen(t.value); if (v == null) { note('Не понял число.'); setSel(k); return true; }
      if (id[0] === 's') act((m, b) => { P.resizePart(m, b, key1, i, v, i === thickAx(P.partOf(b, key1)) ? null : 0); });
      if (id[0] === 'x') act((m, b) => { const d = [0, 0, 0]; d[i] = v - P.partOf(b, key1).box[i]; P.moveParts(m, b, [key1], d); });
      if (id[0] === 'g') act((m, b) => { P.setGap(m, b, key1, i, v); });
      return true;
    }
    if (t.dataset.pe != null) {
      if (t.value === 'own') { const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.dataset.pe = t.dataset.pe; i.placeholder = 'мм'; i.setAttribute('aria-label', 'Толщина кромки, мм'); t.replaceWith(i); i.focus(); return true; }
      const v = P.parseLen(t.value); if (v == null || v < 0 || v > 20) { note('Кромка — от 0 до 20 мм.'); setSel(k); return true; }
      setEdges(k, +t.dataset.pe, v); return true;
    }
    return false;
  }
  function setEdges(keys, side, v) {
    act((m, b) => { for (const q of keys) { const p = P.partOf(b, q), fp = (m.free || []).find((x) => x.id === q); if (!p) continue; if (fp) { fp.edges = [0, 1, 2, 3].map((i) => (side === 'all' || i === side ? v : +fp.edges?.[i] || 0)); continue; } const e = ((m.edit ||= {})[q] ||= {}); e.edges = [0, 1, 2, 3].map((i) => (side === 'all' || i === side ? v : e.edges?.[i] ?? null)); } });
  }
  function specsClick(a) {
    const k = keysNow(), q = a.split('-');
    if (q[0] === 'edges') { setEdges(k, 'all', +q[1]); return true; }
    if (q[0] === 't') { act((m, b) => { for (const x of k) P.setThickness(m, b, x, +q[1]); }); return true; }
    if (q[0] === 'grain') { act((m) => { for (const x of k) { const fp = (m.free || []).find((y) => y.id === x), e = fp || ((m.edit ||= {})[x] ||= {}); if (q[1] === 'w') e.grain = 'w'; else delete e.grain; } }); return true; }
    return false;
  }
  return {
    S, onEdit, renderBar, setTool, pickKeys, dbl, key, partHtml, specsChange, specsClick, setEdges, applyHidden, act, hide, toggleHidden, isolate, showAll, note,
    onLive(e) { if (e.kind === 'measure') { S.meas = e.r; if (e.n < 2) S.meas = {}; renderBar(); } if (e.kind === 'pivot') renderBar(); if (e.kind === 'mirror') { const q = bar.querySelector('[data-ed-in="mir"]'); if (q) q.value = show(e.at); } },
    // после каждой перерисовки: выбранное и спрятанное — в 3D
    sync() { ed.setKeys(keysNow()); applyHidden(); renderBar(); },
    reset() { ed.st.only = false; S.hidden.clear(); S.group = null; S.last = null; S.sub = null; if (S.tool !== 'sel') setTool('sel'); },
  };
}
export { newId };
