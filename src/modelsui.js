// «Библиотека › 3D-модели»: разделы, поиск, картинки, вращение, размеры и цвета, «В помещение» / «Создать изделие».
import { libFind, libCounts, catsOf, catTitle, libItem, libRow, similar, isFav, toggleFav, myThings, saveMine, LIB_SRC } from './lib3d.js';
import { thingOf, thingColors, clampDim, LIM } from './things.js';
import { fillPics, createStage, entryObject } from './things3d.js';
import { loadModel, placeModel } from './assets.js';
import { assetById } from './packs.js';
import { newId } from './model.js';
import { tr } from './i18n.js';
import { esc, picHtml, slotsHtml, tintOf } from './thingui.js';

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.8 5.4-.7z"/></svg>';
const PLACE = { floor: 'Стоит на полу', wall: 'Висит на стене', ceiling: 'Висит на потолке', top: 'Стоит на столе или полке' };
const PAGE = 120;

export function createModels(host, { onNew, onRoom, note = () => {} }) {
  const st = { q: '', cat: '', src: '', sel: null, own: {}, open: new Set(), prop: false, more: PAGE };
  let stage = null, drawnFor = '', raf = 0;
  host.innerHTML = `<div class="m3"><nav class="m3-cats" aria-label="Разделы"></nav>
    <section class="m3-main"><div class="m3-bar"><input type="search" data-mq placeholder="Найти: диван, люстра, фикус, холодильник…" aria-label="Найти модель"><div class="seg m3-src" role="group" aria-label="Какие модели"></div></div><div class="m3-body"></div></section>
    <aside class="m3-ins" hidden><button class="x m3-close" data-mclose aria-label="Закрыть">×</button><div class="m3-stage"></div><div class="m3-form"></div></aside></div>`;
  const $h = (s) => host.querySelector(s), body = $h('.m3-body'), ins = $h('.m3-ins'), form = $h('.m3-form');

  const card = (e) => `<div class="m3-card ${st.sel === e.id ? 'on' : ''}"><button class="m3-open" data-mi="${esc(e.id)}" title="${esc(e.name)}"><span class="m3-pic">${picHtml(e)}</span><b>${esc(e.name)}</b><span class="m3-dim">${e.dims.join(' × ')}</span></button><button class="m3-fav" data-mfav="${esc(e.id)}" aria-pressed="${isFav(e.id)}" aria-label="В избранное" title="В избранное">${STAR}</button></div>`;
  function drawCats() {
    const n = libCounts(st.src), b = (c, t, k) => `<button data-mcat="${esc(c)}" aria-pressed="${!st.q && st.cat === c}"><span>${esc(t)}</span><small>${k}</small></button>`;
    $h('.m3-cats').innerHTML = `${b('', 'Все модели', n.all)}${n.fav ? b('*fav', 'Избранное', n.fav) : ''}${n.mine ? b('*mine', 'Мои варианты', n.mine) : ''}${catsOf(n).map(([g, l]) => `<h5>${esc(g)}</h5>${l.map((c) => b(c, catTitle(c), n.by[c])).join('')}`).join('')}`;
    const all = libCounts();
    const by = (s) => libFind({ src: s }).length;
    $h('.m3-src').innerHTML = [['', 'Все'], ['thing', LIB_SRC.thing], ['product', LIB_SRC.product], ['pack', LIB_SRC.pack]].filter(([k]) => !k || by(k)).map(([k, t]) => `<button data-msrc="${k}" aria-pressed="${st.src === k}" title="${k ? by(k) : all.all}">${esc(t)}</button>`).join('');
  }
  function drawBody() {
    let html = '';
    if (!st.q && !st.cat) {
      // обзор: у каждого раздела первые модели и «Все»
      const n = libCounts(st.src);
      html = catsOf(n).map(([g, l]) => `<h3>${esc(g)}</h3>${l.map((c) => { const it = libFind({ cat: c, src: st.src }); return `<div class="m3-sec"><h4>${esc(catTitle(c))}</h4>${it.length > 6 ? `<button class="link" data-mcat="${esc(c)}">Все ${it.length}</button>` : ''}</div><div class="m3-grid row">${it.slice(0, 6).map(card).join('')}</div>`; }).join('')}`).join('');
    } else {
      const l = libFind(st, tr);
      html = `<div class="m3-sec"><h3>${st.q ? 'Найдено' : esc(st.cat === '*fav' ? 'Избранное' : st.cat === '*mine' ? 'Мои варианты' : catTitle(st.cat))} <small>${l.length}</small></h3></div>${l.length ? `<div class="m3-grid">${l.slice(0, st.more).map(card).join('')}</div>${l.length > st.more ? `<button data-mmore>Показать ещё ${Math.min(PAGE, l.length - st.more)}</button>` : ''}` : '<p class="hint">Ничего не нашлось. Попробуйте другое слово: «стол», «лампа», «растение».</p>'}`;
    }
    body.innerHTML = html; fillPics(body);
  }
  const dims = (e) => st.own.s || e.dims;
  function drawForm() {
    const e = st.sel && libItem(st.sel); ins.hidden = !e; host.firstElementChild.classList.toggle('with-ins', !!e); if (!e) { drawnFor = ''; return; }
    const d = dims(e), th = e.thing || (e.src === 'thing' ? e.ref : null), a = e.src === 'pack' ? assetById(e.ref) : null;
    const cols = th ? thingColors(th, { ...(e.own?.c || {}), ...(st.own.c || {}) }) : null, changed = !!(st.own.s || st.own.c), sim = similar(e, 6);
    form.innerHTML = `<h2 class="ins-h">${esc(e.name)}</h2><p class="ins-sub">${esc(catTitle(e.cat))} · ${PLACE[e.place] || PLACE.floor}</p>
      <div class="m3-act">${e.src === 'product' ? '<button class="pri" data-mact="new">Создать изделие</button><button data-mact="room">В помещение</button>' : '<button class="pri" data-mact="room">В помещение</button>'}${th ? `<button data-mact="save" ${changed ? '' : 'disabled'} title="Сохранить эти размеры и цвета в раздел «Мои варианты»">Сохранить вариант</button>` : ''}</div>
      <p class="cap">Размеры, мм</p><div class="ins-grid3">${['Ширина', 'Высота', 'Глубина'].map((l, i) => `<label>${l}<input type="number" data-mdim="${i}" value="${d[i]}"></label>`).join('')}</div>
      ${th ? `<div class="m3-opt"><label class="tog"><input type="checkbox" data-mprop ${st.prop ? 'checked' : ''}> Сохранять пропорции</label>${changed ? '<button class="link" data-mact="reset">Как было</button>' : ''}</div>` : e.src === 'product' ? '<p class="hint">Секции, полки, ящики, фасады и фурнитура меняются в «Конструкторе».</p>' : ''}
      ${cols && Object.keys(cols).length ? `<p class="cap">Цвета и материалы</p>${slotsHtml(cols, 'data-ms', st.open)}` : ''}
      ${a ? `<p class="hint">${a.author ? `${esc(a.author)}, ` : ''}${a.source ? `<a href="${esc(a.source)}" target="_blank" rel="noopener">${/ambientcg/i.test(a.source) ? 'ambientCG' : 'Poly Haven'} ↗</a>` : ''}. Лицензия: ${esc(a.license || 'CC0')}.</p>` : ''}
      ${e.src === 'mine' ? '<button class="danger" data-mact="del">Удалить вариант</button>' : ''}
      ${sim.length ? `<p class="cap">Похожие</p><div class="m3-sim">${sim.map((x) => `<button data-mi="${esc(x.id)}" title="${esc(x.name)}">${picHtml(x)}</button>`).join('')}</div>` : ''}`;
    fillPics(form); showStage(e);
  }
  // 3D: одна сцена на всё время, меняется только предмет
  function showStage(e) {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(async () => {
      stage ||= createStage($h('.m3-stage'));
      const keep = drawnFor === e.id, id = e.id; drawnFor = id;
      try {
        if (e.src === 'pack') { const d = dims(e), t = await loadModel(e.ref); if (!t || st.sel !== id) return; stage.show(placeModel(t, ...d, 0.001), { place: e.place, keep, mine: false }); return; }
        const o = entryObject(id, st.own); if (o) stage.show(o, { place: o.userData.place || e.place, keep });
      } catch (err) { console.warn('3D-модель', id, err); }
    });
  }
  function pick(id) {
    const same = st.sel === id; st.sel = id; if (!same) { st.own = {}; st.open = new Set(); }
    body.querySelectorAll('.m3-card').forEach((c) => c.classList.toggle('on', c.querySelector('[data-mi]').dataset.mi === id));
    drawForm(); ins.scrollTop = 0;
  }
  function setColor(k, v) { st.own = { ...st.own, c: { ...(st.own.c || {}), [k]: v } }; drawForm(); }
  host.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-mi],[data-mfav],[data-mcat],[data-msrc],[data-mmore],[data-mact],[data-mclose],[data-ms][data-slot]'); if (!t) return;
    const D = t.dataset;
    if (D.mfav) { t.setAttribute('aria-pressed', String(toggleFav(D.mfav))); drawCats(); if (st.cat === '*fav') drawBody(); return; }
    if (D.mi) { pick(D.mi); return; }
    if (D.mcat !== undefined) { st.cat = D.mcat; st.q = ''; $h('[data-mq]').value = ''; st.more = PAGE; drawCats(); drawBody(); body.scrollTop = 0; return; }
    if (D.msrc !== undefined) { st.src = D.msrc; if (st.cat && !/^\*(fav|mine)$/.test(st.cat) && !libCounts(st.src).by[st.cat]) st.cat = ''; st.more = PAGE; drawCats(); drawBody(); return; }
    if (D.mmore !== undefined) { st.more += PAGE; drawBody(); return; }
    if (D.mclose !== undefined) { st.sel = null; drawForm(); drawBody(); return; }
    if (D.slot) { setColor(D.slot, D.v); return; }
    const e = libItem(st.sel); if (!e) return;
    if (D.mact === 'new') onNew(e.ref, st.own.s);
    if (D.mact === 'room') onRoom(libRow(e, st.own), e);
    if (D.mact === 'reset') { st.own = {}; drawForm(); }
    if (D.mact === 'save') { const [W, H, Dp] = dims(e), id = newId('v'), o = myThings(), n = o.mine.filter((x) => x.thing === (e.thing || e.ref)).length + 1; saveMine({ ...o, mine: [{ id, thing: e.thing || e.ref, name: `${thingOf(e.thing || e.ref).n}, вариант ${n}`, W, H, D: Dp, c: { ...(e.own?.c || {}), ...(st.own.c || {}) } }, ...o.mine] }); note('Вариант сохранён в «Мои варианты».'); st.sel = `m:${id}`; st.own = {}; drawCats(); drawBody(); drawForm(); }
    if (D.mact === 'del') { const o = myThings(); saveMine({ fav: o.fav.filter((x) => x !== e.id), mine: o.mine.filter((x) => x.id !== e.ref) }); st.sel = null; if (st.cat === '*mine' && !myThings().mine.length) st.cat = ''; drawCats(); drawBody(); drawForm(); }
  });
  host.addEventListener('toggle', (ev) => { const k = ev.target.dataset?.slotD; if (!k) return; const on = ev.target.open; if (on === st.open.has(k)) return; st.open[on ? 'add' : 'delete'](k); if (on) drawForm(); }, true);
  host.addEventListener('input', (ev) => { if (ev.target.dataset.mq !== undefined) { st.q = ev.target.value; st.more = PAGE; drawCats(); drawBody(); } });
  host.addEventListener('change', (ev) => {
    const D = ev.target.dataset, e = libItem(st.sel); if (!e) return;
    if (D.mprop !== undefined) { st.prop = ev.target.checked; return; }
    if (D.slotC) { const cols = thingColors(e.thing || e.ref, { ...(e.own?.c || {}), ...(st.own.c || {}) }); setColor(D.slotC, tintOf(cols[D.slotC].v, ev.target.value)); return; }
    if (D.mdim === undefined) return;
    const i = +D.mdim, d = [...dims(e)], v = Math.round(+ev.target.value), th = e.thing || (e.src === 'thing' ? e.ref : null);
    if (!(v > 0)) { drawForm(); return; }
    if (th) { const c = clampDim(th, i, v); if (c !== v) note(`Размер от ${Math.round(thingOf(th).s[i] * LIM.min)} до ${Math.round(thingOf(th).s[i] * LIM.max)} мм: дальше вещь теряет вид.`); const k = c / d[i]; d[i] = c; if (st.prop) for (const j of [0, 1, 2]) if (j !== i) d[j] = clampDim(th, j, d[j] * k); }
    else d[i] = Math.max(e.src === 'product' ? 100 : 5, Math.min(6000, v));
    st.own = { ...st.own, s: d }; drawForm();
  });
  return { render() { drawCats(); drawBody(); drawForm(); }, st, pick };
}
