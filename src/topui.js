// Верх изделия и доборы в правой панели: столешница (стыки, вырезы под мойку и варочную), карниз, боковые планки.
// Модель: rules.top, topT, topOverFront/Side, topMax, fasciaH, fasciaSides, fillL/R; m.topCut[], m.topJoin[].
import { TOPS, newId } from './model.js';
import { CUT_SIZE, topJoints } from './rules.js';
import { openings, topDepth } from './layout.js';

const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const CUTS = { sink: 'Мойка', hob: 'Варочная' };
export function addTopCut(m, k) {
  const s = CUT_SIZE[k], used = (m.topCut || []).map((q) => q.x);
  // по середине самой широкой свободной секции
  const o = openings(m).filter((q) => !q.depth && q.ci === 0).sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0)).find((q) => !used.some((x) => x > q.x0 && x < q.x1));
  const w = Math.min(s.w, Math.max(200, (o ? o.x1 - o.x0 : m.W) - 20)), x = Math.round(o ? (o.x0 + o.x1) / 2 : m.W / 2), [z0, z1] = topDepth(m, { x, w }), h = Math.min(s.h, z1 - z0 - 100), c = { id: newId('c'), k, x, z: Math.round((z0 + z1) / 2), w: Math.round(w), h: Math.round(h) };
  (m.topCut ||= []).push(c); return c;
}
export function createTopUI({ get, commit, note, opt, more, redraw }) {
  const num = (l, k, v, a = '', t = '') => `<label${t ? ` title="${t}"` : ''}>${l}<input type="number" step="any" min="0" data-tp="${k}" ${a} value="${Math.round(v * 10) / 10}"></label>`;
  const inRoom = () => get().room;
  function html() {
    const { m } = get(), r = m.rules, top = r.top;
    let s = `<div class="dims two"><label>Верх<select data-tp="top">${opt(TOPS, top)}</select></label>${top === 'countertop' ? num('Толщина столешницы', 'topT', r.topT) : top === 'fascia' ? num('Высота планки', 'fasciaH', r.fasciaH || 80) : '<span></span>'}
      ${top === 'countertop' || top === 'cornice' ? num('Свес спереди', 'topOverFront', r.topOverFront) + num('Свес по бокам', 'topOverSide', r.topOverSide) : ''}</div>`;
    if (top === 'fascia') s += `<label class="tog"><input type="checkbox" data-tp="fasciaSides" ${r.fasciaSides === 0 ? '' : 'checked'}> Боковые планки до стены</label>`;
    if (top === 'countertop' && !m.island) {
      const xs = topJoints(m), n = xs.length - 2, cut = m.topCut || [];
      s += more('topcut', `<span class="ins-mn"><b>Столешница: стыки и вырезы</b><small>${n ? `Стыков: ${n}` : 'Одним куском'}${cut.length ? ` · вырезов: ${cut.length}` : ''}</small></span>`, `<div class="dims two">${num('Длина плиты до стыка', 'topMax', r.topMax || 3000, '', 'Столешница длиннее этого делится на куски со стяжками')}
        <label title="Расстояния стыков от левого бока, через точку с запятой. Пусто — программа выберет сама">Стыки, мм<input type="text" inputmode="decimal" autocomplete="off" data-tp="join" value="${(m.topJoin || []).join('; ')}" placeholder="${n ? xs.slice(1, -1).map(n1).join('; ') : 'сами'}"></label></div>
        ${cut.map((q) => `<div class="tcut" data-id="${q.id}"><div class="tc-h"><b>${CUTS[q.k]}</b><button data-tp="cut-del" data-id="${q.id}" title="Убрать" aria-label="Убрать вырез">×</button></div><div class="dims two">${num('Центр от левого бока', 'cut', q.x, `data-id="${q.id}" data-f="x"`)}${num('Центр от стены', 'cut', q.z, `data-id="${q.id}" data-f="z"`)}${num('Ширина выреза', 'cut', q.w, `data-id="${q.id}" data-f="w"`)}${num('Глубина выреза', 'cut', q.h, `data-id="${q.id}" data-f="h"`)}</div></div>`).join('')}
        <div class="row2"><button data-tp="cut-add" data-k="sink">+ Мойка</button><button data-tp="cut-add" data-k="hob">+ Варочная</button></div>${cut.length ? '<p class="hint">Размер выреза возьмите из паспорта мойки или панели: у каждой модели он свой.</p>' : ''}`);
    }
    if (!inRoom() && !m.island) s += `<div class="dims two">${num('Планка слева, до стены', 'fillL', r.fillL || 0, m.slope ? 'disabled' : '')}${num('Планка справа, до стены', 'fillR', r.fillR || 0, m.slope ? 'disabled' : '')}</div>${m.slope ? '<p class="hint">Боковых планок у изделия под скатом нет.</p>' : ''}`;
    return s;
  }
  const LIM = { topT: [10, 80], topOverFront: [0, 400], topOverSide: [0, 400], topMax: [600, 6000], fasciaH: [20, 600], fillL: [0, 300], fillR: [0, 300] };
  function change(el) {
    const k = el.dataset.tp, { m } = get(); if (!k) return false;
    if (k === 'top') { commit((q) => { q.rules.top = el.value; }); return true; }
    if (k === 'fasciaSides') { commit((q) => { if (el.checked) delete q.rules.fasciaSides; else q.rules.fasciaSides = 0; }); return true; }
    if (k === 'join') {
      const t = el.value.trim(), v = t ? t.split(/[;\s]+/).map((x) => parseFloat(x.replace(',', '.'))) : [];
      if (v.some((x) => !Number.isFinite(x) || x < 100 || x > m.W - 100)) { note(`Стыки — числа от 100 до ${Math.round(m.W - 100)} мм через точку с запятой.`); redraw(); return true; }
      commit((q) => { if (v.length) q.topJoin = v.sort((a, b) => a - b); else delete q.topJoin; }); return true;
    }
    const v = parseFloat(el.value);
    if (k === 'cut') { const f = el.dataset.f; if (!(v > 0) || ((f === 'w' || f === 'h') && (v < 100 || v > 1500))) { note('Размер выреза — от 100 до 1500 мм.'); redraw(); return true; } commit((q) => { const c = q.topCut.find((x) => x.id === el.dataset.id); if (c) c[f] = v; }); return true; }
    const L = LIM[k]; if (!L) return false;
    if (!(v >= L[0] && v <= L[1])) { note(`Допустимо от ${L[0]} до ${L[1]} мм.`); redraw(); return true; }
    commit((q) => { q.rules[k] = v; }); return true;
  }
  function click(b) {
    const k = b.dataset.tp;
    if (k === 'cut-add') { commit((m) => { addTopCut(m, b.dataset.k); }); return true; }
    if (k === 'cut-del') { commit((m) => { m.topCut = m.topCut.filter((q) => q.id !== b.dataset.id); if (!m.topCut.length) delete m.topCut; }); return true; }
    return false;
  }
  return { html, change, click };
}
