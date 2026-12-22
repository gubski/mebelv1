// Фурнитура в конструкторе: каталог с поиском, замена (место / стык / все такие), настройки петель, ручек,
// направляющих и крепежа стыков. Правила замены — в hwcat.js, здесь только экран.
import { catalogItems, filterHw, applyHw, HW_TYPES } from './hwcat.js';
import { JOINT_RULE } from './joints.js';
import { createJointUI } from './jointui.js';
import { handleGeom } from './drill.js';
import { hingeAt } from './rules.js';
import { hingeWhy } from './hinges.js';
import { at } from './cfg.js';
import { ACTS, actOf, setAct, hwSysOf, HANDLES, HINGE_KINDS, SLIDES, RUN_LENS, FRONT_FITS, handleOf, slideOf } from './model.js';
import { FITS } from './fittings.js';
import { parseLen } from './partops.js';
import { loadPrices, savePrices } from './prices.js';
import { tr } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const opt = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${String(cur ?? '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('');
const same = (a) => (a.length && a.every((x) => x === a[0]) ? a[0] : null);

export function createHwUI({ get, books, commit, note, openModal, modal, closeModal, place, openPart, lang, rerender, nameOf }) {
  const JU = createJointUI({ get, commit, note, rerender, nameOf });
  const q = { text: '', type: '', brand: '', min: '', max: '', price: '', sort: '' };
  let ctx = {};
  // ---------- каталог ----------
  function openCatalog(o = {}) {
    if (o.mine) { openBooks(); return; }
    ctx = o; if (o.type != null) Object.assign(q, { type: o.type, text: '', brand: '', min: '', max: '', price: '' });
    ctx.scope = o.joint ? 'joint' : o.keys?.length ? 'sel' : 'all';
    openModal('Каталог фурнитуры', `<div class="hwc">${srcSeg('built')}
      <div class="hwc-f"><input type="search" data-hq="text" value="${esc(q.text)}" placeholder="Поиск: петля Blum, 450, конфирмат…" aria-label="Поиск по каталогу">
        <select data-hq="brand" aria-label="Марка">${opt({ '': 'Любая марка', '-': 'Без марки', Blum: 'Blum', Hettich: 'Hettich' }, q.brand)}</select>
        <label>Размер, мм<input inputmode="numeric" data-hq="min" value="${esc(q.min)}" placeholder="от"><input inputmode="numeric" data-hq="max" value="${esc(q.max)}" placeholder="до" aria-label="Размер до, мм"></label>
        <label>Цена до<input inputmode="numeric" data-hq="price" value="${esc(q.price)}" placeholder="любая"></label>
        <select data-hq="sort" aria-label="Порядок">${opt({ '': 'По видам', size: 'По размеру', price: 'По цене' }, q.sort)}</select></div>
      <div class="chips hwc-t"></div><div class="hwc-s"></div><div class="hwc-l"></div>
      <p class="hint">Цены — из вашего прайса мастерской: впишите цену в строку, и она попадёт в расчёт. Модели в 3D — наши, упрощённые.</p></div>`);
    modal.querySelector('.box').classList.add('wide');
    list(); modal.querySelector('[data-hq="text"]').focus();
  }
  const srcSeg = (cur) => `<div class="seg hwc-src">${[['built', 'Встроенный каталог'], ['mine', 'Мои каталоги']].map(([k, n]) => `<button data-hu="src" data-v="${k}" aria-pressed="${cur === k}">${n}</button>`).join('')}</div>`;
  // каталоги, загруженные человеком: PDF производителя, прайс поставщика
  function openBooks() {
    openModal('Каталог фурнитуры', `<div class="hwb">${srcSeg('mine')}<div class="hwb-in"></div></div>`);
    modal.querySelector('.box').classList.add('wide'); books.mount(modal.querySelector('.hwb-in'));
  }
  function list() {
    const P = loadPrices(), host = modal.querySelector('.hwc'); if (!host) return;
    const num = (v) => (v === '' ? 0 : parseFloat(String(v).replace(',', '.')) || 0), f = { ...q, min: num(q.min), max: num(q.max), price: num(q.price) };
    const TR = lang() === 'en' ? tr : (s) => s, all = catalogItems(), hits = filterHw(all, f, P, TR), of = (t) => filterHw(all, { ...f, type: t }, P, TR).length;
    host.querySelector('.hwc-t').innerHTML = [['', 'Все'], ...Object.entries(HW_TYPES)].map(([k, n]) => `<button data-hu="type" data-v="${k}" class="${q.type === k ? 'on' : ''}">${n} <small>${of(k)}</small></button>`).join('');
    host.querySelector('.hwc-s').innerHTML = ctx.joint ? seg('scope', { pt: 'Только это место', joint: 'Весь стык', all: 'Все такие стыки' }, ctx.scope) : ctx.keys?.length ? seg('scope', { sel: 'Выбранные фасады', all: 'Всё изделие' }, ctx.scope) : '';
    const { m } = get(), cur = (it) => { const d = it.do; return (d.joint && (m.rules.joint || 'confirmat') === d.joint) || (d.handle && m.style?.handle === d.handle) || (d.base && m.rules.base === d.base) || (d.slide && slideOf(m) === d.slide && (m.rules.hwSys || 'std') === d.sys && +m.rules.slideLen === d.len); };
    host.querySelector('.hwc-l').innerHTML = hits.length ? hits.slice(0, 160).map((it) => `<div class="hwc-i ${cur(it) ? 'cur' : ''}"><span class="hwc-p">${it.pic}</span><span class="hwc-n"><b>${esc(it.name)}</b><small>${it.brand ? `<i>${it.brand}</i> · ` : ''}${esc(it.note)}</small></span>
      <label class="hwc-c" title="Цена за штуку из прайса мастерской"><input inputmode="decimal" data-hp="${esc(it.spec)}" value="${P.items[`hw|${it.spec}`] ?? ''}" placeholder="цена"><span>${esc(P.cur || '')}</span></label>
      <button data-hu="use" data-id="${esc(it.id)}">${it.do.fit ? 'Поставить' : 'Применить'}</button></div>`).join('') : '<p class="hint">Ничего не нашлось. Уберите часть условий.</p>';
  }
  const seg = (act, o, cur) => `<div class="seg">${Object.entries(o).map(([k, n]) => `<button data-hu="${act}" data-v="${k}" aria-pressed="${String(cur ?? '') === k}">${esc(n)}</button>`).join('')}</div>`;
  function use(id) {
    const it = catalogItems().find((x) => x.id === id); if (!it) return;
    const { m } = get();
    if (it.do.fit) { closeModal(); place(it.do.fit, { p: it.do.p }); return; }
    if (m.type === 'free' && !it.do.joint) { note('В изделии «С нуля» петли, направляющие и опоры ставятся по одной: выберите строку с кнопкой «Поставить».'); return; }
    const all = ctx.scope === 'all' || ctx.scope === 'sel' && !it.do.hinge && !it.do.handle || ctx.scope === 'joint' && !it.do.joint;
    commit((m) => { applyHw(m, it, { keys: ctx.keys || [], all, joint: ctx.joint, pt: ctx.scope === 'pt' ? ctx.pt : null }); });
    note(`${it.name}: применено${all ? ' ко всему изделию' : ''}. Отверстия пересчитаны.`);
    closeModal();
  }

  // ---------- настройки в правой панели ----------
  const row = (l, inner) => `<label class="lbl">${l}</label>${inner}`;
  const num = (l, k, v, ph = '') => `<label class="ins-v ed"><span>${l}</span><input type="text" inputmode="decimal" data-hc="${k}" value="${v == null || v === '' ? '' : n1(+v)}" placeholder="${ph}"></label>`;
  // петли и ручка выбранных дверей / фасадов ящиков
  function frontHtml(ps) {
    const { m } = get(), doors = ps.filter((p) => p.name === 'Дверь'), C = (p) => m.doorCfg?.[p.key] || {}, one = ps.length === 1 ? ps[0] : null;
    let h = '';
    const plain = ps.filter((p) => (p.name === 'Фасад ящика' || (p.mech || 'hinge') === 'hinge') && !p.ang);
    if (plain.length && m.type === 'cabinet' && !HANDLES[m.style?.handle]?.gola) {
      const acts = plain.map((p) => actOf(m, p.key, at(m, p.key))), brand = plain.some((p) => hwSysOf(at(m, p.key)).hinge), a = same(acts);
      h += row('Закрывание', seg('act', Object.fromEntries(Object.entries(ACTS).filter(([k]) => !brand || k !== 'std')), a)) + `<p class="hint">${a === 'push' ? 'Без ручки: нажали — открылось. Петли без пружины, толкатель под крышей или полкой; у ящика механизм в направляющих.' : brand ? `У ${hwSysOf(at(m, plain[0].key)).name} доводчик встроен в петли и направляющие.` : a === 'soft' ? 'Дверь и ящик плавно закрываются сами.' : 'Простая петля с пружиной, направляющие без доводчика.'}</p>`;
    }
    if (doors.length === ps.length && doors.some((d) => (d.mech || 'hinge') === 'hinge' || d.mech === 'fold')) {
      const hy = one && hingeAt(one, one.box[4]);
      h += `${row('Вид петель', seg('hk', { '': 'Сами', ...HINGE_KINDS }, same(doors.map((d) => C(d).hk || ''))))}
        <div class="ins-grid2">${num('Петель', 'hn', same(doors.map((d) => d.hinges)), 'сами')}${one ? `<label class="ins-v ed"><span>Высоты от низа</span><input type="text" data-hc="hy" value="${hy.map((v) => Math.round(v)).join('; ')}" title="Через точку с запятой. Пусто — поровну"></label>` : ''}</div>${one?.need ? `<p class="hint">${hingeWhy(one)}</p>` : ''}`;
    }
    if (one && FITS && m.type === 'cabinet') {
      const H = handleOf(m, one.key), D = HANDLES[H], g = D.holes.length ? handleGeom(m, one) : null, hp = C(one).hp || {}, door = one.name === 'Дверь';
      h += row('Модель ручки', `<select data-hc="hm">${opt({ '': 'Как у всего изделия', ...Object.fromEntries(Object.entries(HANDLES).filter(([k, v]) => k !== 'any' && !v.gola).map(([k, v]) => [k, v.name])) }, C(one).hm)}</select>`);
      if (g) {
        const [bot, left] = door ? [g.x, g.y] : [g.y, g.x], W = door ? one.Wd : one.L;
        h += `<div class="ins-grid2">${num('От низа', 'hbot', bot)}${num('От левого края', 'hleft', left)}${num('Поворот, °', 'hrot', hp.rot || 0)}${D.holes.length > 1 ? num('Между отверстиями', 'hcc', g.h.holes[1] - g.h.holes[0]) : '<span></span>'}</div>
          <div class="row2"><button data-hu="hmid" title="${Math.round(W / 2)} мм">По центру</button>${Object.keys(hp).length ? '<button data-hu="hreset">Вернуть по правилу</button>' : ''}</div>`;
      }
    }
    return `${h}<div class="row2"><button data-hu="cat" data-type="${doors.length ? 'hinge' : 'handle'}">Каталог фурнитуры…</button></div>`;
  }
  // карточка выбранной в 3D фурнитуры: чем заменить
  function itemHtml(h) {
    const { m, built } = get(), out = [];
    if (h.joint) {
      return JU.html(h);
    }
    if (h.fit) return `<div class="row2"><button class="pri" data-hu="fitedit" title="Размер, цвет, поворот и точное место">Настроить на чертеже детали</button><button class="danger" data-hu="fitdel">Удалить</button></div>`;
    if (/^Направляющие/.test(h.name)) return `${slideHtml()}<div class="row2"><button data-hu="cat" data-type="slide" class="pri">Заменить из каталога…</button></div>`;
    if (/^(Петля|Ответная)/.test(h.name)) return '<div class="row2"><button data-hu="cat" data-type="hinge" class="pri">Заменить из каталога…</button></div>';
    return '';
  }
  const slideHtml = () => { const { m } = get(), r = m.rules; return `<div class="dims two"><label>Направляющие<select data-act="rule-s" data-k="slide">${opt({ '': 'По системе фурнитуры', ...SLIDES }, SLIDES[r.slide] ? r.slide : '')}</select></label>
      <label>Длина<select data-act="rule" data-k="slideLen">${opt({ 0: 'По глубине', ...Object.fromEntries(RUN_LENS.map((v) => [v, `${v} мм`])) }, r.slideLen || 0)}</select></label></div>
      ${hwSysOf(m).hinge ? `<p class="hint">У ${hwSysOf(m).name} доводчик встроен в петли и направляющие.</p>` : `<label>Закрывание дверей и ящиков<select data-act="rule-s" data-k="act">${opt({ std: ACTS.std, soft: ACTS.soft }, r.act === 'soft' ? 'soft' : 'std')}</select></label>`}`; };
  // правила крепежа и фасадов для панели «Конструкция»
  function rulesHtml() {
    const { m } = get(), r = m.rules, n = (l, k, v) => `<label>${l}<input type="number" step="any" min="0" data-act="rule" data-k="${k}" value="${v}"></label>`;
    return `<div class="dims two">${n('Отступ крепежа от края', 'jointEdge', r.jointEdge || JOINT_RULE.edge)}${n('Шаг крепежа, не больше', 'jointPitch', r.jointPitch || JOINT_RULE.pitch)}</div>
      <div class="dims two"><label>Фасады<select data-act="rule-s" data-k="fronts">${opt(FRONT_FITS, r.fronts || 'overlay')}</select></label>${n('Зазор между фасадами', 'gap', r.gap)}</div>
      ${slideHtml()}<div class="row2"><button data-hu="cat" data-type="">Каталог фурнитуры…</button></div>`;
  }

  // ---------- события ----------
  const fronts = () => get().sel.map((k) => get().built.parts.find((p) => p.key === k)).filter((p) => p && (p.name === 'Дверь' || p.name === 'Фасад ящика')).map((p) => p.key.replace(/b$/, ''));
  const setD = (fn) => { const ks = fronts(); commit((m) => { for (const k of ks) { const c = ((m.doorCfg ||= {})[k] ||= {}); fn(c, m, k); if (!Object.keys(c).length) delete m.doorCfg[k]; } }); };
  const put = (c, k, v) => { if (v == null || v === '') delete c[k]; else c[k] = v; };
  function change(t) {
    if (t.dataset.hq) { if (q[t.dataset.hq] !== t.value) { q[t.dataset.hq] = t.value; list(); } return true; } // то же значение — не перерисовываем: иначе теряется щелчок по кнопке
    if (t.dataset.hp) { const P = loadPrices(), v = parseFloat(t.value.replace(',', '.')); if (v >= 0) P.items[`hw|${t.dataset.hp}`] = v; else delete P.items[`hw|${t.dataset.hp}`]; savePrices(P); return true; }
    if (books.change(t)) return true;
    if (JU.change(t)) return true;
    const k = t.dataset.hc; if (!k) return false;
    const h = get().hw, v = t.tagName === 'SELECT' ? t.value : t.value.trim() === '' ? null : parseLen(t.value);
    if (k === 'hm') setD((c) => put(c, 'hm', v));
    else if (k === 'hn') setD((c) => { delete c.hy; put(c, 'hn', v > 0 ? Math.min(12, Math.round(v)) : null); });
    else if (k === 'hy') { const a = (t.value.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => +x.replace(',', '.')); setD((c) => { delete c.hn; put(c, 'hy', a.length ? a : null); }); }
    else if (/^h(bot|left|rot|cc)$/.test(k)) {
      if (v == null && k !== 'hcc') { note('Не понял число.'); return true; }
      const p = get().built.parts.find((x) => x.key === get().sel[0]), door = p?.name === 'Дверь';
      setD((c) => { const hp = (c.hp ||= {}); if (k === 'hrot') put(hp, 'rot', v % 360 || null); else if (k === 'hcc') put(hp, 'cc', v > 0 ? Math.max(16, v) : null); else { const a = (k === 'hbot') === door ? 'x' : 'y'; hp[a] = v; hp[`a${a}`] = 0; } if (!Object.keys(hp).length) delete c.hp; });
    } else return false;
    return true;
  }
  function click(b) {
    if (b.dataset.hbdel) { books.remove(b.dataset.hbdel); return true; }
    if (!b.dataset.hu) return JU.click(b);
    const a = b.dataset.hu, h = get().hw;
    if (a === 'src') { if (b.dataset.v === 'mine') openBooks(); else openCatalog({ ...ctx, type: undefined }); } else if (a === 'books') openBooks(); else if (a === 'order') books.order(); else if (a === 'type') { q.type = b.dataset.v; list(); } else if (a === 'scope') { ctx.scope = b.dataset.v; list(); } else if (a === 'use') use(b.dataset.id);
    else if (a === 'cat') openCatalog({ type: b.dataset.type, ...(h?.joint ? { joint: h.joint, pt: h.pt } : {}), keys: h && !h.joint && h.key ? [h.key].filter((k) => get().built.parts.some((p) => p.key === k && p.name === 'Дверь')) : fronts() });
    else if (a === 'act') { const ks = fronts(); commit((m) => { for (const k of ks) setAct(m, k, b.dataset.v, at(m, k)); }); } else if (a === 'hk') setD((c) => put(c, 'hk', b.dataset.v)); else if (a === 'hreset') setD((c) => { delete c.hp; });
    else if (a === 'hmid') { const p = get().built.parts.find((x) => x.key === get().sel[0]), door = p?.name === 'Дверь'; setD((c) => { const hp = (c.hp ||= {}); if (door) { hp.x = 0; hp.ax = 1; } else { hp.x = hp.y = 0; hp.ax = hp.ay = 1; } }); }
    else if (a === 'fitedit') openPart(h.key, h.fit); else if (a === 'fitdel') commit((m) => { m.fit = (m.fit || []).filter((f) => f.id !== h.fit); });
    else return false;
    return true;
  }
  return { openCatalog, openBooks, frontHtml, itemHtml, rulesHtml, slideHtml, change, click, q };
}
