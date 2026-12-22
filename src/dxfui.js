// Окно «Детали из чертежа DXF»: контуры → панели изделия «С нуля» (разбор — dxfin.js).
import { panelsOf, DXF_K } from './dxfin.js';
import { freePart, FREE_MATS, newId } from './model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const GAP = 60, ROW = 3000;
// Детали встают в ряд лицом к нам, как на чертеже; ряд длиннее 3 м — следующий позади. → id новых деталей
export function partsFromDXF(m, list, { t = 18, mat = 'body' } = {}) {
  const z0 = m.free.reduce((a, p) => Math.min(a, p.box[2]), 0), ids = []; let x = 0, z = m.free.length ? z0 - 300 - t : 0;
  list.forEach((d, i) => {
    if (x && x + d.w > ROW) { x = 0; z -= 300; }
    const p = freePart({ id: newId('f'), name: `Деталь ${m.free.length + 1}`, mat, ax: 'z', box: [x, 0, z, d.w, d.h, t], edges: [0, 0, 0, 0] });
    m.free.push(p); ids.push(p.id); x += d.w + GAP;
    if (!d.rect) (m.shape ||= {})[p.id] = { p: d.nodes.map((n) => ({ ...n })) };
    if (d.ops.length) (m.ops ||= {})[p.id] = d.ops.map((o) => ({ ...JSON.parse(JSON.stringify(o)), depth: o.depth >= t ? 0 : o.depth, id: newId('o'), ax: 0, ay: 0 }));
  });
  return ids;
}

export function createDxfUI({ modal, close, model, onNew, onAdd }) {
  let st = null;
  const pic = (d) => { const s = 92 / Math.max(d.w, d.h), P = (pts) => `M${pts.map(([x, y]) => `${(x * s).toFixed(1)} ${((d.h - y) * s).toFixed(1)}`).join('L')}Z`, W = d.w * s, H = d.h * s;
    return `<svg viewBox="-4 -4 ${W + 8} ${H + 8}" width="${W + 8}" height="${H + 8}" aria-hidden="true"><path d="${P(d.pts)}"/>${d.ops.map((o) => (o.t === 'hole' ? `<circle cx="${o.x * s}" cy="${(d.h - o.y) * s}" r="${Math.max(1, (o.d / 2) * s)}"/>` : o.t === 'rect' ? `<rect x="${(o.x - o.w / 2) * s}" y="${(d.h - o.y - o.h / 2) * s}" width="${o.w * s}" height="${o.h * s}"/>` : `<path d="${P(o.pts.map(([x, y]) => [x + o.x, y + o.y]))}"/>`)).join('')}</svg>`; };
  function read() { try { st.r = panelsOf(st.text, { k: st.k }); st.err = ''; st.on = new Set(st.r.list.map((_, i) => i)); } catch (e) { st.r = null; st.err = e.message || String(e); } }
  function draw() {
    const r = st.r, L = r?.list || [], big = L.reduce((a, d) => Math.max(a, d.w, d.h), 0), free = model().type === 'free' && model().free.length;
    const odd = L.length && (big < 60 || big > 6000), miss = [r?.open ? `незамкнутых линий: ${r.open}` : '', r?.small ? `мелких и вложенных контуров: ${r.small}` : '', ...Object.entries(r?.skip || {}).map(([k, n]) => `${({ TEXT: 'подписей', MTEXT: 'подписей', DIMENSION: 'размеров', HATCH: 'штриховок', LEADER: 'выносок', '3DFACE': 'граней 3D', '3DSOLID': 'тел 3D', IMAGE: 'картинок' })[k] || k}: ${n}`)].filter(Boolean);
    modal(`Детали из DXF`, `<div class="dxi"><p class="hint">${esc(st.name)}${r ? ` · контуров деталей: ${L.length}` : ''}</p>
      ${st.err ? `<p class="iss error">Не удалось прочитать: ${esc(st.err)}.</p>` : ''}
      ${r ? `<div class="dxi-set"><label>Единицы чертежа<select data-dx="k"><option value="0"${st.k ? '' : ' selected'}>${r.known || !st.k ? (r.unitName ? `как в файле: ${r.unitName}` : 'в файле не указаны — мм') : 'как в файле'}</option>${DXF_K.map(([k, n]) => `<option value="${k}"${st.k === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Толщина, мм<input type="number" data-dx="t" min="3" max="100" step="1" value="${st.t}"></label>
        <label>Материал<select data-dx="mat">${Object.entries(FREE_MATS).map(([k, n]) => `<option value="${k}"${st.mat === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>` : ''}
      ${odd ? `<p class="iss warn">Самая большая деталь — ${n1(big)} мм. Похоже, единицы чертежа другие: выберите их выше.</p>` : ''}
      ${L.length ? `<div class="dxi-list">${L.map((d, i) => `<label class="dxi-it"><input type="checkbox" data-dx="on" data-i="${i}"${st.on.has(i) ? ' checked' : ''}>${pic(d)}<b>${n1(d.w)} × ${n1(d.h)}</b><small>${[d.rect ? 'прямоугольник' : 'свой контур', d.ops.length ? `вырезов и отверстий: ${d.ops.length}` : ''].filter(Boolean).join(', ')}</small></label>`).join('')}</div>` : r ? '<p>Замкнутых контуров нет. Деталь — это линия, которая замыкается сама на себя.</p>' : ''}
      ${miss.length ? `<p class="hint">Не вошло: ${esc(miss.join(', '))}.</p>` : ''}
      ${L.some((d) => d.drill) ? '<p class="hint">Глубина сверления в DXF не хранится: отверстия из слоёв DRILL пришли сквозными. Проверьте их в редакторе детали.</p>' : ''}
      <div class="row2"><button type="button" data-act="close">Отмена</button>${L.length && free ? `<button type="button" data-dx="add"${st.on.size ? '' : ' disabled'}>Добавить в «${esc(model().name)}»</button>` : ''}${L.length ? `<button type="button" class="pri" data-dx="new"${st.on.size ? '' : ' disabled'}>Новое изделие</button>` : ''}</div></div>`, { change, click });
  }
  const change = (e) => { const el = e.target, a = el.dataset.dx; if (!a) return; if (a === 'k') { st.k = +el.value; read(); } if (a === 't') st.t = Math.max(3, Math.min(100, +el.value || 18)); if (a === 'mat') { st.mat = el.value; if (el.value === 'back' && st.t > 10) st.t = 4; } if (a === 'on') st.on[el.checked ? 'add' : 'delete'](+el.dataset.i); draw(); };
  const click = (e) => { const a = e.target.closest('button[data-dx]')?.dataset.dx; if (a !== 'add' && a !== 'new') return; const list = st.r.list.filter((_, i) => st.on.has(i)), o = { t: st.t, mat: st.mat }, nm = st.name.replace(/\.dxf$/i, ''); close(); (a === 'new' ? onNew : onAdd)((m) => partsFromDXF(m, list, o), nm); };
  return { open(name, text) { st = { name, text, k: 0, t: model().rules?.t || 18, mat: 'body', on: new Set() }; read(); draw(); } };
}
