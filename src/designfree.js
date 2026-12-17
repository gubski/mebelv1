// «Дизайнер» для своего изделия (собранного с нуля или открытого из Базиса):
// вид спереди с подписями деталей, фасады — контуром (или скрыты), чтобы было видно, что внутри.
// Любую деталь можно тянуть мышью: полку — вверх-вниз, бок и перегородку — влево-вправо,
// фасад и заднюю стенку — куда угодно. Справа — всё о детали: позиция, размеры, материал, кромки.

import { FREE_MATS } from './model.js';
import { freeDims } from './rules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (v) => Math.round(v * 10) / 10;
const isFront = (p) => p.role === 'door' || p.mat === 'front';
export const FRONTS_VIEW = { line: 'Контуром', hide: 'Скрыть', show: 'Показать' };
// куда деталь можно тянуть на виде спереди: [по X, по Y]
export const freeAxes = (p) => (p.ax === 'y' ? [false, true] : p.ax === 'x' ? [true, false] : [true, true]);
// цвет детали, разбавленный белым: на светлом фоне видны и контуры, и подписи
function light(c, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  const n = parseInt(m[1], 16), f = (v) => Math.round(v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const fmtE = (v) => (v ? String(v).replace('.', ',') : '—');

export function freeElevation(m, built, st, mmpx = 0, vb = null) {
  const fs = m.free || [];
  const W = Math.max(m.W, 100), H = Math.max(m.H, 100);
  // u — высота подписи в мм: 13 пикселей экрана, если знаем масштаб
  const u = mmpx ? mmpx * 13 : Math.max(14, (Math.max(H, W * 0.8) + 200) / 60), pad = u * 2;
  const Y = (y) => H - y;
  const col = new Map(built.parts.map((p) => [p.key, p.color]));
  const parts = [...fs].sort((a, b) => (a.box[2] + a.box[5]) - (b.box[2] + b.box[5]));
  let s = '', labels = '';
  for (const p of parts) {
    const front = isFront(p);
    if (front && st.fronts === 'hide' && p.id !== st.fid) continue;
    const [x, y, , w, h] = p.box;
    const cls = `df-p m-${p.mat} ${front ? `df-front df-${st.fronts}` : ''} ${p.id === st.fid ? 'on' : ''}`;
    const fill = front && st.fronts === 'line' ? 'none' : light(col.get(p.id) || '#dddddd', front ? 0.35 : p.mat === 'back' ? 0.8 : 0.6);
    const [mx, my] = freeAxes(p);
    const cur = mx && my ? 'move' : mx ? 'ew-resize' : 'ns-resize';
    s += `<rect class="${cls}" data-df="${p.id}" x="${x}" y="${Y(y + h)}" width="${Math.max(w, 1)}" height="${Math.max(h, 1)}" style="fill:${fill};cursor:${cur}"><title>${esc(title(p))}</title></rect>`;
    if (front && st.fronts === 'line' && p.role === 'door') {
      // знак открывания: вершина галочки — у петель
      const hx = p.hinge === 'r' ? x + w : x, fx = p.hinge === 'r' ? x : x + w;
      s += `<path d="M${fx} ${Y(y + h)} L${hx} ${Y(y + h / 2)} L${fx} ${Y(y)}" class="dz-swing"/>`;
    }
    if (front && st.fronts !== 'show') continue;
    // подпись: название и размер, если помещается; узкие вертикальные — повёрнутые
    const d = freeDims(p), text = `${p.art ? `${p.art}. ` : ''}${p.name}`, size = `${R(d.L)}×${R(d.Wd)}`;
    const vert = h > w * 2.5, len = vert ? h : w, thick = vert ? w : h;
    const n = Math.max(text.length, size.length);
    let fs1 = Math.min(u * 0.9, (len * 0.92) / (n * 0.56), thick * 0.42);
    const two = fs1 >= u * 0.4;
    if (!two) fs1 = Math.min(u * 0.9, (len * 0.92) / (text.length * 0.56), thick * 0.8);
    if (fs1 < u * 0.4) continue;
    const cx = x + w / 2, cy = Y(y + h / 2), rot = vert ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
    labels += `<text class="df-t" x="${cx}" y="${cy}" font-size="${fs1}"${rot}>${two ? `<tspan x="${cx}" dy="${-0.15 * fs1}">${esc(text)}</tspan><tspan x="${cx}" dy="${1.1 * fs1}" class="df-ts">${size}</tspan>` : esc(text)}</text>`;
  }
  s += `<text x="${W / 2}" y="${-u * 0.9}" class="dz-dim dz-big" font-size="${u * 1.05}">${R(m.W)} × ${R(m.H)} × ${R(m.D)}</text>`;
  return `<svg class="dz-svg df-svg" viewBox="${(vb || [-pad, -pad - u * 1.6, W + 2 * pad, H + 2 * pad + u * 1.6]).join(' ')}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Вид спереди">${s}<g class="df-labels">${labels}</g><text class="dz-live" font-size="${u}" visibility="hidden"></text></svg>`;
}

function title(p) {
  const d = freeDims(p);
  return `${p.art ? `Поз. ${p.art} · ` : ''}${p.name}\n${R(d.L)} × ${R(d.Wd)} × ${R(d.T)} мм\n${p.matName || FREE_MATS[p.mat] || ''}`;
}

export function freeInspector(m, built, st) {
  const p = (m.free || []).find((x) => x.id === st.fid);
  if (!p) return summary(m, built);
  const d = freeDims(p);
  const edges = ['Д1', 'Д2', 'Ш1', 'Ш2'].map((n, i) => {
    const [em, sg] = (p.edgeMat?.[i] || '').split('\n');
    return `<tr><td>${n}</td><td>${fmtE(p.edges[i])}</td><td class="hint">${esc([sg, em].filter(Boolean).join(' · ') || (p.edges[i] ? 'кромка ПВХ' : ''))}</td></tr>`;
  }).join('');
  const [mx, my] = freeAxes(p);
  const pos = [['X', 0, 'от левого края', mx], ['Y', 1, 'от пола', my], ['Z', 2, 'от задней стороны', true]];
  return `<div class="dz-head"><h2>${esc(p.name)}</h2>
      <p class="hint">${p.art ? `Позиция № ${esc(p.art)} · ` : ''}${p.role === 'door' ? `дверь, петли ${p.hinge === 'r' ? 'справа' : 'слева'}` : FREE_MATS[p.mat] || ''}</p></div>
    <div class="dz-blk"><h3>Размеры, мм</h3><dl class="kv"><dt>Длина</dt><dd>${R(d.L)}</dd><dt>Ширина</dt><dd>${R(d.Wd)}</dd><dt>Толщина</dt><dd>${R(d.T)}</dd></dl>
      ${p.shaped ? '<p class="hint">Фигурная деталь (вырез или скругление) — здесь показана по габариту.</p>' : ''}</div>
    <div class="dz-blk"><h3>Материал</h3><div class="df-mat"><b>${esc(p.matName || FREE_MATS[p.mat] || '—')}</b></div></div>
    <div class="dz-blk"><h3>Кромка, мм</h3><table class="df-edges">${edges}</table><p class="hint">Д — длинные стороны, Ш — короткие.</p></div>
    <div class="dz-blk"><h3>Положение, мм</h3><div class="dims">${pos.map(([n, i, hint]) => `<label title="${hint}">${n}<input type="number" step="any" data-dfp="${i}" value="${R(p.box[i])}"></label>`).join('')}</div>
      <p class="hint">${mx && my ? 'Тяните мышью в любую сторону.' : mx ? 'Тяните мышью влево-вправо.' : 'Тяните мышью вверх-вниз — хоть на самый низ, хоть наверх.'} X — от левого края, Y — от пола, Z — от задней стороны.</p></div>
    <div class="dz-blk row2"><button data-dfa="free">Править во вкладке «С нуля»</button><button data-dfa="none">Снять выделение</button></div>`;
}

// Без выбранной детали: материалы и все позиции, как в спецификации.
function summary(m, built) {
  const fs = m.free || [];
  const mats = new Map(), rows = new Map();
  for (const p of fs) {
    const d = freeDims(p), name = p.matName || FREE_MATS[p.mat] || '—';
    const a = mats.get(name) || { n: 0, area: 0 };
    a.n++; a.area += (d.L * d.Wd) / 1e6; mats.set(name, a);
    const k = p.art ? `#${p.art}` : `${p.name}|${R(d.L)}|${R(d.Wd)}|${R(d.T)}|${name}`;
    const r = rows.get(k) || { art: p.art, name: p.name, d, mat: name, n: 0, id: p.id, edges: p.edges };
    r.n++; rows.set(k, r);
  }
  const list = [...rows.values()].sort((a, b) => (+a.art || 1e9) - (+b.art || 1e9) || a.name.localeCompare(b.name));
  const hw = Object.entries(built.hardware || {});
  return `<div class="dz-head"><h2>${esc(m.name)}</h2><p class="hint">${R(m.W)} × ${R(m.H)} × ${R(m.D)} мм · деталей: ${fs.length} · позиций: ${list.length}</p>
      <p class="hint">Щёлкните деталь на виде — здесь будет всё о ней. Тяните мышью, чтобы переставить.</p></div>
    <div class="dz-blk"><h3>Материалы</h3>${[...mats].map(([k, v]) => `<div class="df-mat"><b>${esc(k)}</b><span>${v.n} шт · ${v.area.toFixed(2).replace('.', ',')} м²</span></div>`).join('')}</div>
    <div class="dz-blk"><h3>Позиции</h3><table class="df-list"><thead><tr><th>№</th><th>Деталь</th><th>Размер</th><th>Кол.</th></tr></thead><tbody>
      ${list.map((r) => `<tr data-dfpick="${r.id}" title="${esc(r.mat)}"><td>${esc(r.art || '')}</td><td>${esc(r.name)}</td><td>${R(r.d.L)}×${R(r.d.Wd)}×${R(r.d.T)}</td><td>${r.n}</td></tr>`).join('')}
    </tbody></table></div>
    ${hw.length ? `<div class="dz-blk"><h3>Фурнитура</h3><table class="df-list">${hw.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</table></div>` : ''}`;
}

// Куда поставить деталь при перетаскивании: шаг 1 мм, прилипание к краям других деталей,
// не дальше габаритов изделия.
export function freeDragTo(m, id, dx, dy, thr, free) {
  const p = m.free.find((x) => x.id === id);
  const [mx, my] = freeAxes(p);
  const b = [...p.box];
  const others = m.free.filter((x) => x.id !== id);
  const W = Math.max(...m.free.map((x) => x.box[0] + x.box[3])), H = Math.max(...m.free.map((x) => x.box[1] + x.box[4]));
  const minX = Math.min(...m.free.map((x) => x.box[0])), minY = Math.min(...m.free.map((x) => x.box[1]));
  const go = (a, delta) => {
    let v = p.box[a] + delta;
    if (!free) {
      v = Math.round(v);
      let best = null;
      for (const o of others) for (const c of [o.box[a], o.box[a] + o.box[a + 3]]) for (const e of [v, v + p.box[a + 3]]) {
        const dd = c - e;
        if (Math.abs(dd) <= thr && (best === null || Math.abs(dd) < Math.abs(best))) best = dd;
      }
      if (best !== null) v += best;
    }
    const lo = a === 0 ? minX : minY, hi = (a === 0 ? W : H) - p.box[a + 3];
    return Math.max(lo, Math.min(hi, v));
  };
  if (mx) b[0] = go(0, dx);
  if (my) b[1] = go(1, dy);
  return b;
}
