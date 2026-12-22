// Уровни и настройки в «Конструкторе»: строка пути, свойства секции / отсека / ящика, откуда взялось каждое значение,
// замки, исключения, охват правки («только эта / одинаковые / все») и сводка после изменения.
import { PARAMS, SOURCES, at, chain, compAt, defaultOf, exceptions, getPath, isLocked, levelOf, lockName, nodeName, resetPath, resolve, scopes, sectionAt, setLock, setOwn, sourceOf } from './cfg.js';
import { HINGES, choices, doorCtx, drawerCtx } from './compat.js';
import { SIZE_MODES, modeOf, setMode, setNodeSize } from './layout.js';
import { FILLS, FRONTS, HW_SYSTEMS, RUN_LENS, SLIDES } from './model.js';
import { sameParts } from './rules.js';
import { exists, frontSize, isEmpty, isNode, nid, partsOf, pathOf } from './levels.js';
import { joinOpening, splitOpening } from './divide.js';
import { parseLen } from './partops.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.500" y="7" width="9" height="6.500" rx="1.500"/><path d="M5.500 7V5a2.500 2.500 0 0 1 5 0v2"/></svg>';
const opts = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(cur ?? '') ? 'selected' : ''}>${esc(v)}</option>`).join('');
const plural = (n, a, b, c) => { const d = n % 10, t = n % 100; return `${n} ${d === 1 && t !== 11 ? a : d > 1 && d < 5 && (t < 12 || t > 14) ? b : c}`; };
const cap = (t) => `<p class="cap">${t}</p>`;

// Какие значения показать исключениями на каждом уровне
const NODE_PARAMS = { sec: ['tShelf', 'shelfSetback', 'shelfGap', 'hwSys', 'hinge'], comp: ['tShelf', 'shelfSetback', 'shelfGap'], drawers: ['hwSys', 'slide', 'slideLen', 'runnerGap', 'tBox'] };
// Поле панели → путь значения (для отметок «откуда»)
const ACT_PATH = { dim: (d) => d.k, rule: (d) => `rules.${d.k}`, 'rule-s': (d) => `rules.${d.k}`, 'rule-b': (d) => `rules.${d.k}`, 'thk-in': (d) => `rules.${d.k}`, back: () => 'rules.back' };

export function createLevelUI({ get, commit, select, labelOf, note, preview, lang, block = () => '' }) {
  const S = { scope: null, pop: null };
  const M = () => get().m;
  const path = (it, w) => `${w ? 'w' : 'h'}.${it.id}`;

  // ---------- строка пути ----------
  const crumbName = (k) => {
    const { m, rootName } = get();
    if (k === '') return rootName;
    const l = levelOf(k), n = k.match(/(\d+)$/)?.[1];
    if (l === 'sec') return sectionAt(m, k)?.name || `Секция ${+n + 1}`;
    if (l === 'comp') return `Отсек ${+n + 1}`;
    if (/-[di]\d+$/.test(k)) return m.names?.[k] || (/-i\d+$/.test(k) ? `Внутренний ящик ${+n + 1}` : `Ящик ${+n + 1}`);
    return labelOf(k).split(' · ').pop();
  };
  function crumbs() {
    const { m, cur, top } = get(), p = pathOf(m, cur || ''), last = p.length - 1;
    const up = top ? `<button data-lv="top">${esc(top)}</button><i aria-hidden="true">›</i>` : '';
    return `${up}${p.map((k, i) => `<button data-lv="go" data-k="${esc(k)}" ${i === last ? 'aria-current="true"' : ''}>${esc(crumbName(k))}</button>`).join('<i aria-hidden="true">›</i>')}${last === 0 && get().deep && m.type === 'cabinet' ? '<span class="lv-hint">Двойной щелчок — глубже, Esc — назад</span>' : ''}`;
  }

  // ---------- откуда значение ----------
  function srcOf(p, node, param) {
    const { m } = get();
    if (param) { const r = resolve(m, node, param); return { k: r.src, own: r.own, from: r.from, lockable: r.own }; }
    const s = sourceOf(m, p); return { k: s.k, own: !['std', 'tpl', 'calc', 'inherit'].includes(s.k) };
  }
  const mark = (p, node = '', param = '') => {
    const s = srcOf(p, node, param), locked = isLocked(M(), p);
    return `<button type="button" class="vs vs-${s.k} ${locked ? 'locked' : ''}" data-lv="src" data-p="${esc(p)}" data-n="${esc(node)}" data-q="${param}" title="${esc(locked ? 'заперто' : SOURCES[s.k])}" aria-label="${esc(`Откуда значение: ${locked ? 'заперто' : SOURCES[s.k]}`)}">${locked ? LOCK : ''}</button>`;
  };
  // отметки у полей, которые рисует основная панель
  function decorate(root) {
    if (!root || M().type === 'free') return;
    for (const el of root.querySelectorAll('[data-act]')) {
      const f = ACT_PATH[el.dataset.act]; if (!f) continue;
      const box = el.closest('.thk') || el.closest('label'); if (!box || box.querySelector('.vs')) continue;
      let lab = el.closest('.thk') ? box.firstElementChild : [...box.childNodes].find((n) => (n.nodeType === 3 || n.tagName === 'SPAN') && n.textContent.trim()); if (!lab) continue;
      if (lab.nodeType === 3) { const s = document.createElement('span'); s.className = 'vl'; lab.replaceWith(s); s.append(lab); lab = s; } else lab.classList.add('vl');
      lab.insertAdjacentHTML('beforeend', mark(f(el.dataset)));
    }
  }
  const show = (param, v) => (param === 'hinge' && !v ? HINGES.std.title : param === 'slide' && !v ? 'по системе' : param === 'slideLen' && !(v > 0) ? 'по глубине' : v == null || v === '' ? '—' : param === 'hwSys' ? HW_SYSTEMS[v]?.name : param === 'slide' ? SLIDES[v] || 'по системе' : param === 'hinge' ? HINGES[v]?.title : typeof v === 'number' ? `${n1(v)} мм` : v);
  function popHtml(p, node, param) {
    const { m } = get(), s = srcOf(p, node, param), locked = isLocked(m, p), v = param ? resolve(m, node, param).v : getPath(m, p);
    const name = param ? PARAMS[param].name : lockName(m, p), rp = !param && p.startsWith('rules.') ? p.slice(6) : '', ex = rp && PARAMS[rp] ? exceptions(m, rp) : p === 'rules.t' ? exceptions(m, 't') : [];
    const up = param && s.own ? resolve({ ...m, own: { ...m.own, [node]: { ...m.own?.[node], [param]: undefined } } }, node, param).v : !param ? defaultOf(m, p) : null;
    const q = `data-p="${esc(p)}" data-n="${esc(node)}" data-q="${param}"`;
    const val = (x) => (typeof x === 'boolean' ? (x ? 'да' : 'нет') : param ? show(param, x) : typeof x === 'number' ? `${n1(x)} мм` : null);
    return `<b>${esc(name)}</b>${val(v) ? `<p class="lp-v">${esc(val(v))}</p>` : ''}
      <p class="lp-s"><span class="vs vs-${s.k}" aria-hidden="true"></span>${SOURCES[s.k][0].toUpperCase()}${SOURCES[s.k].slice(1)}${param && !s.own && s.from ? `: ${esc(s.from === 'prod' ? 'изделие' : s.from === 'set' ? 'набор' : s.from === 'project' ? 'всё помещение' : nodeName(s.from))}` : ''}</p>
      ${ex.length ? `<div class="lp-x"><span>Исключения: ${ex.length}</span>${ex.slice(0, 8).map((k) => `<button data-lv="go" data-k="${esc(k)}">${esc(isNode(k) ? nodeName(k) : `${nodeName(chain(k)[0])} › ${labelOf(k)}`)}: ${esc(show(rp, m.own[k][rp]))}</button>`).join('')}</div>` : ''}
      ${s.own && !locked && val(up) ? `<button data-lv="reset" ${q}>Вернуть: ${esc(val(up))}</button>` : ''}
      ${s.k !== 'inherit' ? `<button data-lv="lock" ${q}>${locked ? 'Снять замок' : 'Запереть значение'}</button>` : ''}
      <p class="hint">${locked ? 'Пересчёт и ИИ это значение не меняют.' : s.k === 'inherit' ? 'Измените поле — появится исключение только для этого места.' : 'Запертое значение не меняют ни пересчёт, ни ИИ.'}</p>`;
  }
  function closePop() { S.pop?.remove(); S.pop = null; unPreview(); }
  function openPop(b) {
    closePop();
    const d = document.createElement('div'); d.className = 'lvpop'; d.setAttribute('role', 'dialog'); d.innerHTML = popHtml(b.dataset.p, b.dataset.n, b.dataset.q);
    document.body.appendChild(d); S.pop = d;
    const r = b.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight;
    d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left - w / 2))}px`; d.style.top = `${r.bottom + h + 12 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
  }

  // ---------- исключения узла ----------
  function slideCtx(node) { const { m, built } = get(), sd = built.parts.find((p) => p.name === 'Бок ящика' && p.key.endsWith('side-l') && (p.key.startsWith(`${node}-`))); return sd ? drawerCtx(m, built, sd) : null; }
  function paramRow(node, q) {
    const { m, built } = get(), P = PARAMS[q], r = resolve(m, node, q), above = resolve(m, chain(node).slice(0, -1).pop() || '', q).v;
    const base = `Как выше: ${show(q, above)}`;
    let f;
    if (q === 'hwSys') f = `<select data-lvp="${q}" data-n="${esc(node)}">${opts({ '': base, ...Object.fromEntries(Object.entries(HW_SYSTEMS).map(([k, v]) => [k, v.name])) }, r.own ? r.v : '')}</select>`;
    else if (q === 'slide' || q === 'hinge') {
      const door = q === 'hinge' && built.parts.find((p) => p.name === 'Дверь' && chain(p.key).includes(node)), ctx = q === 'hinge' ? (door ? doorCtx(door) : {}) : slideCtx(node) || {};
      const list = choices(q, q === 'slide' ? { side: ctx.side, len: ctx.len, w: ctx.w } : ctx), cur = r.own ? r.v : '';
      f = `<select data-lvp="${q}" data-n="${esc(node)}"><option value="">${esc(base)}</option>${list.map((c) => `<option value="${c.id}" ${c.id === cur ? 'selected' : ''} ${c.ok || c.id === cur ? '' : 'disabled'}>${esc(c.name)}${c.ok ? '' : ` — ${esc(c.why)}`}</option>`).join('')}</select>`;
      const bad = list.filter((c) => !c.ok); if (bad.length) f += `<p class="hint">${bad.map((c) => `«${esc(c.name)}» недоступно: ${esc(c.why)}`).join('<br>')}</p>`;
    } else if (q === 'slideLen') f = `<select data-lvp="${q}" data-n="${esc(node)}">${opts({ '': base, 0: 'По глубине', ...Object.fromEntries(RUN_LENS.map((l) => [l, `${l} мм`])) }, r.own ? r.v : '')}</select>`;
    else f = `<input type="text" inputmode="decimal" autocomplete="off" data-lvp="${q}" data-n="${esc(node)}" value="${r.own ? n1(r.v) : ''}" placeholder="${n1(above ?? 0)}">`;
    return `<label class="lv-row ${r.own ? 'own' : ''}"><span>${P.name}${mark(r.own ? r.path : `own.${node}.${q}`, node, q)}</span>${f}</label>`;
  }
  function paramsHtml(node, list) {
    const { m, isOpen } = get(), own = list.filter((q) => m.own?.[node]?.[q] !== undefined).length;
    return `<details class="more adv" data-open="lvex" ${isOpen('lvex') || own ? 'open' : ''}><summary>Исключения для этого места${own ? `: ${own}` : ''}</summary><div class="more-in lv-rows">${list.map((q) => paramRow(node, q)).join('')}</div></details>`;
  }

  // ---------- размер секции или отсека ----------
  function sizeHtml(k) {
    const { m, built } = get(), w = levelOf(k) === 'sec', it = w ? sectionAt(m, k) : compAt(m, k), key = w ? 'w' : 'h'; if (!it) return '';
    const md = modeOf(it), z = it.sz || {}, sib = w ? sectionList(m, k) : sectionAt(m, k.replace(/-c\d+$/, '')).comps, fs = frontSize(m, built, k), fv = fs && fs[w ? 0 : 1], p = path(it, w), nm = w ? 'Ширина' : 'Высота';
    const inp = (id, v, ph = '', t = '') => `<input type="text" inputmode="${id === 'f' ? 'text' : 'decimal'}" autocomplete="off" data-lvs="${id}" data-k="${esc(k)}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" ${t ? `title="${esc(t)}"` : ''}>`;
    const lim = md !== 'fix' && (z.min || z.max || z.ser?.length);
    return `<div class="lv-size">
      <div class="ins-grid2"><label class="ins-v ed"><span>${nm} внутри${mark(p)}</span>${inp('v0', n1(it[key]))}</label>${fv ? `<label class="ins-v ed"><span>${nm} фасада</span>${inp('front', n1(fv), '', 'Размер готового фасада: внутренний размер подгонится')}</label>` : ''}</div>
      <label class="lv-row adv"><span>Как задан размер</span><select data-lvs="mode" data-k="${esc(k)}">${opts(SIZE_MODES, md)}</select></label>
      ${md === 'share' ? `<label class="lv-row adv"><span>Сколько долей</span>${inp('share', n1(z.v))}</label>` : ''}
      ${md === 'pct' ? `<label class="lv-row adv"><span>Процентов от свободного места</span>${inp('pct', n1(z.v || 0))}</label>` : ''}
      ${md === 'link' ? `<label class="lv-row adv"><span>Равен</span><select data-lvs="to" data-k="${esc(k)}"><option value="">Выберите</option>${sib.map((x, i) => (x === it ? '' : `<option value="${esc(x.id)}" ${z.to === x.id ? 'selected' : ''}>${w ? 'Секция' : 'Отсек'} ${i + 1}</option>`)).join('')}</select></label>` : ''}
      ${md === 'f' ? `<label class="lv-row adv"><span>Формула</span>${inp('f', z.f, 'sideHeight - plinth - 2 * t')}</label><p class="hint adv">Можно: W, H, D (габариты), t (толщина плиты), plinth, gap, sideHeight, числа и скобки.</p>` : ''}
      ${md !== 'fix' ? `<details class="more adv" data-open="lvlim" ${get().isOpen('lvlim') || lim ? 'open' : ''}><summary>Границы и ряд размеров</summary><div class="more-in"><div class="ins-grid2"><label class="ins-v ed"><span>Не меньше</span>${inp('min', z.min ? n1(z.min) : '', 'нет')}</label><label class="ins-v ed"><span>Не больше</span>${inp('max', z.max ? n1(z.max) : '', 'нет')}</label></div>
        <label class="lv-row"><span>Только размеры из ряда</span>${inp('ser', (z.ser || []).join('; '), '300; 400; 450; 600')}</label></div></details>` : ''}</div>`;
  }
  const sectionList = (m, k) => { const up = k.replace(/-?s\d+$/, ''); return up ? compAt(m, up)?.sub || [] : m.sections; };

  // ---------- пустой отсек: что поставить ----------
  const ADD = { drawers: 'Ящики', rail: 'Штангу', shelves: 'Полки', v: 'Перегородку', h: 'Полку-разделитель' };
  const addHtml = (k) => `<div class="lv-add">${Object.entries(ADD).map(([id, t]) => `<button data-lv="add" data-k="${esc(k)}" data-id="${id}">${t}</button>`).join('')}</div>`;
  function addTo(m, k, id) {
    if (id === 'v' || id === 'h') { splitOpening(m, k, id, '2'); return; }
    ok(m, k, (c) => { if (id === 'drawers') { c.fill = 'drawers'; c.drawers = Math.max(2, Math.min(4, Math.round(c.h / 220))); if (c.front === 'open') c.front = 'drawer'; } if (id === 'rail') c.fill = 'rail'; if (id === 'shelves') c.adj = Math.max(1, Math.min(4, Math.round(c.h / 350) - 1)); });
  }
  function openAdd(k, x, y) {
    closePop(); select(k);
    const d = document.createElement('div'); d.className = 'lvpop'; d.setAttribute('role', 'dialog'); d.innerHTML = `<b>Поставить в отсек</b>${addHtml(k)}`;
    document.body.appendChild(d); S.pop = d;
    d.style.left = `${Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, x + 14))}px`; d.style.top = `${Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, y - 20))}px`;
    // наведение на кнопку показывает результат в 3D, щелчок — ставит
    d.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-id]'); if (b && S.pv !== b.dataset.id) { S.pv = b.dataset.id; preview((m) => addTo(m, k, b.dataset.id)); } });
    d.addEventListener('pointerleave', unPreview);
  }
  const unPreview = () => { if (S.pv) { S.pv = null; preview(null); } };
  // ---------- размер прямо на 3D ----------
  function askDim(dim, x, y) {
    closePop();
    const d = document.createElement('div'); d.className = 'lvpop lvdim'; d.innerHTML = `<input type="text" inputmode="decimal" value="${n1(dim.v)}" aria-label="Размер, мм">`;
    document.body.appendChild(d); S.pop = d;
    d.style.left = `${Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, x - d.offsetWidth / 2))}px`; d.style.top = `${Math.max(8, y - 24)}px`;
    const i = d.querySelector('input'); i.focus(); i.select();
    i.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closePop();
      if (e.key !== 'Enter') return;
      const v = parseLen(i.value); closePop();
      if (!(v > 0)) { note('Не понял число.'); return; }
      commit((m) => { if (dim.path) m[dim.path] = v; else return setNodeSize(m, dim.node, v); });
    });
  }

  // ---------- свойства узла ----------
  const splitHtml = (k) => `<div class="dvd"><span class="cap">Разделить отсек</span><div class="dvd-r"><input type="text" data-lvs="split-t" placeholder="1:2:1" autocomplete="off" aria-label="На сколько частей, доли или размеры" value="2"></div>
    <div class="row2"><button data-lv="split" data-d="v" data-k="${esc(k)}">Перегородками</button><button data-lv="split" data-d="h" data-k="${esc(k)}">Полками</button></div><p class="hint">3 — поровну · 1:2:1 — доли · 600; * — размеры. Делить можно сколько угодно раз.</p></div>`;
  function compHtml(k) {
    const { m, built } = get(), c = compAt(m, k), q = /^(.*)-c(\d+)$/.exec(k), s = sectionAt(m, q[1]), ci = +q[2], n = partsOf(m, built, k).length;
    const head = `${cap('Отсек')}<h2 class="ins-h">${esc(crumbName(k))}</h2><p class="ins-sub">${n1(s.w)} × ${n1(c.h)} мм · ${plural(n, 'деталь', 'детали', 'деталей')}</p>${sizeHtml(k)}`;
    if (c.sub?.length) return `${head}${block(k)}${cap('Разделён на секции')}<div class="lv-kids">${c.sub.map((x, i) => `<button data-lv="go" data-k="${k}-s${i}">Секция ${i + 1}<small>${n1(x.w)} мм</small></button>`).join('')}</div>
      <label class="lv-row"><span>Фасад</span><select data-lvs="front-kind" data-k="${esc(k)}">${opts({ door: 'Общая дверь', open: 'Свои у каждой секции' }, c.front === 'door' ? 'door' : 'open')}</select></label>
      <div class="row2"><button data-lv="join" data-k="${esc(k)}">Убрать деление</button></div>`;
    return `${head}${isEmpty(c) ? `${cap('Поставить в отсек')}${addHtml(k)}` : ''}${c.blk ? block(k) : ''}${cap('Наполнение')}
      <label class="lv-row"><span>Внутри</span><select data-lvs="fill" data-k="${esc(k)}">${opts(FILLS, c.fill)}</select></label>
      ${c.fill === 'drawers' ? `<label class="lv-row"><span>Сколько ящиков</span><input type="number" min="1" max="8" data-lvs="drawers" data-k="${esc(k)}" value="${c.drawers}"></label>` : `<label class="lv-row"><span>Съёмных полок</span><input type="number" min="0" max="8" data-lvs="adj" data-k="${esc(k)}" value="${c.adj || 0}"></label>`}
      <label class="lv-row"><span>Фасад</span><select data-lvs="front-kind" data-k="${esc(k)}">${opts(FRONTS, c.front)}</select></label>
      ${ci < s.comps.length - 1 ? `<label class="lv-row"><span>Полка сверху</span><select data-lvs="shelf" data-k="${esc(k)}">${opts({ '': 'Закреплённая', adj: 'Съёмная', glass: 'Стеклянная' }, c.shelf || '')}</select></label>` : ''}
      ${c.blk ? '' : block(k)}${splitHtml(k)}${paramsHtml(k, c.fill === 'drawers' ? NODE_PARAMS.drawers : NODE_PARAMS.comp)}`;
  }
  function unitHtml(k) {
    const { m, built } = get(), ps = partsOf(m, built, k), f = ps.find((p) => /-front$/.test(p.key)), sd = ps.find((p) => /side-l$/.test(p.key));
    return `${cap('Ящик')}<h2 class="ins-h">${esc(crumbName(k))}</h2><p class="ins-sub">${f ? `Фасад ${n1(f.box[3])} × ${n1(f.box[4])} мм` : ''}${sd ? ` · короб ${n1(sd.L)} × ${n1(sd.Wd)} мм` : ''}</p>
      ${scopeHtml()}${cap('Направляющие и короб')}<div class="lv-rows">${NODE_PARAMS.drawers.map((q) => paramRow(k, q)).join('')}</div>
      <div class="lv-kids">${ps.map((p) => `<button data-lv="go" data-k="${esc(p.key)}">${esc(p.name)}<small>${n1(p.L)} × ${n1(p.Wd)}</small></button>`).join('')}</div>`;
  }
  const secExtra = (k) => `${sizeHtml(k)}${block(k)}${paramsHtml(k, NODE_PARAMS.sec)}`;
  function nodeHtml(k) {
    const l = levelOf(k), { m, built } = get();
    if (l === 'comp') return compHtml(k);
    if (l === 'unit') return unitHtml(k);
    const s = sectionAt(m, k); // вложенная секция
    return `${cap('Секция')}<h2 class="ins-h">${esc(crumbName(k))}</h2><p class="ins-sub">${esc(nodeName(k))} · ${plural(partsOf(m, built, k).length, 'деталь', 'детали', 'деталей')}</p>${secExtra(k)}
      ${cap('Отсеки')}<div class="lv-kids">${s.comps.map((c, i) => `<button data-lv="go" data-k="${k}-c${i}">Отсек ${i + 1}<small>${n1(c.h)} мм</small></button>`).reverse().join('')}</div>
      <label class="lv-row"><span>Створок на дверь</span><select data-lvs="leaves" data-k="${esc(k)}">${opts({ 1: '1', 2: '2', 3: '3' }, s.leaves)}</select></label>`;
  }
  // деталь: петля двери, толщина и отступы полки
  function partExtra(p) {
    if (M().type !== 'cabinet' || p.hand) return '';
    const l = p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge' ? ['hinge', 'hwSys'] : /^Полка/.test(p.name) ? ['shelfSetback', ...(p.adjustable ? ['shelfGap'] : [])] : [];
    return l.length ? `<div class="lv-rows adv">${l.map((q) => paramRow(p.key, q)).join('')}</div>` : '';
  }

  // ---------- охват ----------
  function scopeList() {
    const { m, built, cur } = get(); if (!cur || m.type !== 'cabinet') return [];
    if (levelOf(cur) === 'unit' && !built.parts.some((p) => p.key === cur)) {
      const all = [...new Set(built.parts.map((p) => /^(.*-[di]\d+)-/.exec(p.key)?.[1]).filter((k) => k && /-i\d+$/.test(k) === /-i\d+$/.test(cur)))], up = cur.replace(/-[di]\d+$/, ''), sec = chain(cur)[0];
      const out = [{ id: 'one', name: 'Только этот', keys: [cur] }], add = (id, name, keys) => { if (keys.length > out[out.length - 1].keys.length) out.push({ id, name, keys }); };
      add('comp', crumbName(up), all.filter((k) => k.startsWith(`${up}-`))); add('sec', nodeName(sec), all.filter((k) => chain(k)[0] === sec)); add('prod', 'Все в изделии', all);
      return out;
    }
    const p = built.parts.find((x) => x.key === cur); if (!p || p.hand) return [];
    return scopes(m, built, p, sameParts(built.parts, p));
  }
  const scope = () => { const { cur } = get(); return S.scope?.at === cur ? scopeList().find((x) => x.id === S.scope.id) || null : null; };
  function scopeHtml() {
    const l = scopeList(); if (l.length < 2) return '';
    const on = scope()?.id || 'one', n = scope()?.keys.length || 1;
    return `<div class="lv-scope"><span class="cap">Менять</span><div class="seg">${l.map((x) => `<button data-lv="scope" data-id="${x.id}" aria-pressed="${x.id === on}">${esc(x.name)}${x.keys.length > 1 ? ` (${x.keys.length})` : ''}</button>`).join('')}</div>${n > 1 ? `<p class="hint">Правка коснётся ${n} шт. — они подсвечены в 3D.</p>` : ''}</div>`;
  }

  // ---------- события ----------
  const ok = (m, k, fn) => { const c = compAt(m, k); if (c) { fn(c, sectionAt(m, k.replace(/-c\d+$/, ''))); sectionAt(m, k.replace(/-c\d+$/, '')).preset = 'custom'; } };
  function change(t) {
    const d = t.dataset;
    if (d.lvp) {
      const q = d.lvp, node = d.n, txt = ['hwSys', 'slide', 'hinge'].includes(q);
      let v = t.value.trim();
      if (v !== '' && !txt) { v = parseLen(v); if (v == null || v < 0 || v > 1000) { note('Не понял число.'); get().refresh(); return true; } }
      commit((m) => setOwn(m, node, q, v === '' ? null : v)); return true;
    }
    if (!d.lvs || d.lvs === 'split-t') return false;
    const k = d.k, id = d.lvs, w = levelOf(k) === 'sec', it = (m) => (w ? sectionAt(m, k) : compAt(m, k)), num = () => { const v = parseLen(t.value); return v > 0 ? v : null; };
    if (id === 'mode') commit((m) => { const x = it(m), v = x[w ? 'w' : 'h'], sib = w ? sectionList(m, k) : sectionAt(m, k.replace(/-c\d+$/, '')).comps; setMode(x, t.value, t.value === 'pct' ? { v: Math.round((v / sib.reduce((a, y) => a + y[w ? 'w' : 'h'], 0)) * 1000) / 10 } : t.value === 'link' ? { to: sib.find((y) => y !== x)?.id } : t.value === 'f' ? { f: String(Math.round(v * 10) / 10) } : t.value === 'share' ? { v: 1 } : {}); });
    else if (['share', 'pct', 'min', 'max', 'to', 'f', 'ser'].includes(id)) {
      const v = id === 'to' || id === 'f' ? t.value.trim() : id === 'ser' ? t.value.split(/[;\s]+/).map((x) => +x.replace(',', '.')).filter((x) => x > 0).sort((a, b) => a - b) : num();
      commit((m) => { const x = it(m); setMode(x, modeOf(x), { ...(x.sz || {}), [id === 'share' || id === 'pct' ? 'v' : id]: v ?? '' }); });
    } else if (id === 'v0' || id === 'front') {
      const v = num(); if (!v) { note('Не понял число.'); get().refresh(); return true; }
      commit((m) => { const x = it(m), now = x[w ? 'w' : 'h'], f = id === 'front' ? frontSize(m, get().built, k)[w ? 0 : 1] : now; return setNodeSize(m, k, Math.max(1, now + v - f)); });
    } else if (id === 'leaves') commit((m) => { it(m).leaves = +t.value; });
    else if (id === 'fill') commit((m) => ok(m, k, (c) => { c.fill = t.value; if (c.fill === 'drawers') { c.drawers ||= 2; if (c.front === 'open') c.front = 'drawer'; delete c.adj; } else { c.drawers = 0; if (c.front === 'drawer') c.front = 'open'; } }));
    else if (id === 'drawers') commit((m) => ok(m, k, (c) => { c.drawers = Math.max(1, Math.min(8, Math.round(+t.value) || 1)); }));
    else if (id === 'adj') commit((m) => ok(m, k, (c) => { const n = Math.max(0, Math.min(8, Math.round(+t.value) || 0)); if (n) c.adj = n; else delete c.adj; delete c.adjY; }));
    else if (id === 'front-kind') commit((m) => ok(m, k, (c) => { c.front = t.value; if (c.front === 'drawer' && c.fill !== 'drawers') { c.fill = 'drawers'; c.drawers ||= 2; } }));
    else if (id === 'shelf') commit((m) => ok(m, k, (c) => { if (t.value) c.shelf = t.value; else delete c.shelf; }));
    return true;
  }
  function click(b) {
    const d = b.dataset, a = d.lv;
    if (a === 'src') { const same = S.pop?.dataset.of === `${d.p}|${d.n}|${d.q}`; closePop(); if (!same) { openPop(b); S.pop.dataset.of = `${d.p}|${d.n}|${d.q}`; } return true; }
    closePop();
    if (a === 'go') select(d.k);
    if (a === 'top') get().goTop();
    if (a === 'scope') { S.scope = { at: get().cur, id: d.id }; get().refresh(); }
    if (a === 'add') { commit((m) => addTo(m, d.k, d.id)); select(d.k); }
    if (a === 'reset') commit((m) => resetPath(m, d.p));
    if (a === 'lock') { const on = !isLocked(M(), d.p); commit((m) => setLock(m, d.p, on)); }
    if (a === 'split') { const tx = b.closest('.dvd').querySelector('[data-lvs="split-t"]').value; let r; const c = JSON.parse(JSON.stringify(M())); r = splitOpening(c, d.k, d.d, tx); if (r.err) { note(r.err); return true; } commit((m) => { splitOpening(m, d.k, d.d, tx); }); select(d.d === 'v' ? `${d.k}-s0` : d.k); }
    if (a === 'join') commit((m) => { joinOpening(m, d.k); });
    return true;
  }
  addEventListener('pointerdown', (e) => { if (S.pop && !S.pop.contains(e.target) && !e.target.closest?.('[data-lv="src"]')) closePop(); }, true);

  // ---------- сводка правки ----------
  function summaryText(s, warns) {
    if (!s) return '';
    const n = s.changed.length, t = [];
    if (n) t.push(`изменено деталей: ${n}`);
    if (s.added.length) t.push(`добавлено: ${s.added.length}`);
    if (s.removed.length) t.push(`убрано: ${s.removed.length}`);
    const kinds = {};
    for (const [nm, d] of s.hw) { const k = /^Петля/.test(nm) ? 'петли' : /^Направляющие/.test(nm) ? 'направляющие' : /^Ручка/.test(nm) ? 'ручки' : /онфирмат|ксцентр|кант|аморез|винт/i.test(nm) ? 'крепёж' : 'другая фурнитура'; const q = (kinds[k] ||= { d: 0, plus: 0 }); q.d += d; if (d > 0) q.plus += d; }
    for (const [k, { d, plus }] of Object.entries(kinds)) t.push(Math.round(d) ? `${k}: ${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}` : `${k}: заменено ${Math.round(plus)}`);
    if (warns) t.push(`новых замечаний: ${warns}`);
    return t.join(' · ');
  }
  return { openAdd, askDim, crumbs, crumbName, decorate, nodeHtml, secExtra, partExtra, scopeHtml, scope, scopeList, clearScope() { S.scope = null; }, change, click, closePop, summaryText, exists: (k) => exists(M(), get().built, k), nid, lang };
}
