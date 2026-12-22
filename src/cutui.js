// Панель «Разрез» над 3D и запомненные виды камеры.
import { extent, autoCut } from './sheet.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const CUT_AXES = [[0, 'Сбоку', 'От левого края'], [2, 'Спереди', 'От задней стенки'], [1, 'Сверху', 'От пола']];
export const VIEW_MAX = 12;
// запомненный вид из сохранения: только числа и имя
export const cleanView = (v) => (v && Array.isArray(v.p) && Array.isArray(v.t) && [...v.p, ...v.t].length === 6 && [...v.p, ...v.t].every((x) => Number.isFinite(x) && Math.abs(x) < 1e8) ? { id: String(v.id || '').slice(0, 24), name: String(v.name || '').slice(0, 60), p: v.p, t: v.t, ...(v.o ? { o: true } : {}), ...(v.cut && [0, 1, 2].includes(v.cut.axis) && Number.isFinite(v.cut.at) ? { cut: { axis: v.cut.axis, at: v.cut.at, flip: !!v.cut.flip } } : {}) } : null);

export function createCutUI({ bar, views, view, get, commit, openDraw, onChange = () => {} }) {
  let cut = null; const pos = new Map(); // место разреза помнится для каждого изделия и направления
  const key = (ax) => `${get().m.pid || ''}|${ax}`;
  const lim = (ax) => { const [a, b] = extent(get().built.parts, ax); return [Math.ceil(a) + 1, Math.floor(b) - 1]; };
  const clamp = (ax, v) => { const [a, b] = lim(ax); return Math.min(b, Math.max(a, Math.round(v * 10) / 10)); };
  function set(ax, at, flip = cut?.flip ?? false) {
    const { m, built } = get(); cut = { axis: ax, at: clamp(ax, at ?? pos.get(key(ax)) ?? (ax === 2 ? extent(built.parts, 2)[0] + m.D / 2 : autoCut(m, built, ax))), flip };
    pos.set(key(ax), cut.at); view.setLook({ cut });
  }
  function draw() {
    bar.hidden = !cut; if (!cut) return;
    const [a, b] = lim(cut.axis), t = CUT_AXES.find((q) => q[0] === cut.axis)[2];
    bar.innerHTML = `<span class="seg">${CUT_AXES.map(([k, n]) => `<button data-cu-ax="${k}" aria-pressed="${k === cut.axis}">${n}</button>`).join('')}</span>
      <input type="range" data-cu-at min="${a}" max="${b}" step="1" value="${cut.at}" aria-label="${t}"><label title="${t}, мм"><input type="number" data-cu-at min="${a}" max="${b}" value="${cut.at}"> мм</label>
      <button class="tb-ic" data-cu="flip" aria-pressed="${cut.flip}" title="Показать другую половину" aria-label="Показать другую половину"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7L3 12l4 5M17 7l4 5-4 5M12 4v16"/></svg></button>
      ${cut.axis === 2 ? '' : '<button class="link" data-cu="draw">Чертёж</button>'}<button class="tb-ic" data-cu="off" title="Убрать разрез (Esc)" aria-label="Убрать разрез"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  }
  const off = () => { if (!cut) return false; cut = null; view.setLook({ cut: null }); draw(); onChange(); return true; };
  const toggle = () => { if (cut) { off(); return; } set(0); draw(); onChange(); };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cuAx) set(+b.dataset.cuAx);
    if (b.dataset.cu === 'flip') set(cut.axis, cut.at, !cut.flip);
    if (b.dataset.cu === 'off') { off(); return; }
    if (b.dataset.cu === 'draw') { openDraw(cut.axis === 0 ? 'secV' : 'secH', cut.axis === 0 ? 'x' : 'y', cut.at); return; }
    draw();
  });
  bar.addEventListener('input', (e) => { if (e.target.dataset.cuAt === undefined || e.target.type !== 'range') return; set(cut.axis, +e.target.value); bar.querySelector('input[type=number]').value = cut.at; });
  bar.addEventListener('change', (e) => { if (e.target.type !== 'number' || e.target.value === '' || !Number.isFinite(+e.target.value)) { draw(); return; } set(cut.axis, +e.target.value); draw(); });
  // изделие изменилось: место разреза остаётся внутри новых габаритов
  function sync() { if (!cut) return; if (!get().built) { off(); return; } const at = clamp(cut.axis, cut.at); if (at !== cut.at) { cut = { ...cut, at }; view.setLook({ cut }); } draw(); }

  // ---------- Запомненные виды ----------
  const list = () => (get().m.views || []).map(cleanView).filter(Boolean);
  function drawViews() {
    const l = list();
    views.innerHTML = `${l.length ? `<b>Запомненные виды</b>${l.map((v) => `<span class="vs-row"><button data-vs-go="${esc(v.id)}">${esc(v.name)}${v.cut ? ' · разрез' : ''}</button><button class="x" data-vs-del="${esc(v.id)}" aria-label="Удалить вид" title="Удалить вид">×</button></span>`).join('')}` : ''}
      ${l.length < VIEW_MAX ? `<form class="vs-new"><input type="text" maxlength="60" placeholder="Название вида" aria-label="Название вида" value=""><button type="submit">Запомнить вид</button></form>` : ''}`;
  }
  views.addEventListener('click', (e) => {
    const go = e.target.closest('[data-vs-go]'), del = e.target.closest('[data-vs-del]');
    if (del) { e.stopPropagation(); commit((m) => { m.views = (m.views || []).filter((v) => v.id !== del.dataset.vsDel); if (!m.views.length) delete m.views; }); drawViews(); }
    if (go) { const v = list().find((x) => x.id === go.dataset.vsGo); if (!v) return; if (v.cut) { set(v.cut.axis, v.cut.at, v.cut.flip); draw(); onChange(); } else off(); view.fly(v); }
  });
  views.addEventListener('submit', (e) => {
    e.preventDefault(); const c = view.camera(); if (!c) return;
    const name = e.target.querySelector('input').value.trim(), n = list().length + 1;
    commit((m) => { (m.views ||= []).push({ id: `v${Date.now().toString(36)}`, name: name || `Вид ${n}`, ...c, ...(cut ? { cut: { ...cut } } : {}) }); }); drawViews();
  });
  return { toggle, off, sync, drawViews, cut: () => cut };
}
