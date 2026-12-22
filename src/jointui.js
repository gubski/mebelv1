// Редактор стыка (правая панель): чертёж стыка с крепежом, который можно двигать, шаг, отступ, число и точные места.
import { JOINTS, JOINT_NAMES, JOINT_RULE, meeting } from './joints.js';
import { hasSide, jointOf, lineJoint, places, scopeJoints, setJoints, setPlaces, spreadJoint } from './jointset.js';
import { setJointPoint } from './hwcat.js';
import { flipJoint, parseLen } from './partops.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const opt = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${String(cur ?? '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('');
const W = 300, X0 = 14, X1 = W - 14;

export function createJointUI({ get, commit, note, rerender, nameOf }) {
  const st = { scope: 'one', drag: null };
  const X = (J, v) => X0 + ((X1 - X0) * v) / (J.hi - J.lo);
  const J0 = () => { const { built, hw } = get(); return hw?.joint ? jointOf(built, hw.joint) : null; };

  // Вид на стык: сверху — деталь, которая накрывает, снизу — торец второй
  function svg(J, sel) {
    const P = places(J), len = J.hi - J.lo, line = JOINTS[J.kind].line, L = JOINTS[J.kind].len || 0;
    const marks = P.map((v, i) => {
      const x = X(J, v), w = line ? X1 - X0 - 12 : Math.max(8, ((X1 - X0) * (L || 9)) / len);
      return `<g class="je-pt ${i === sel ? 'on' : ''}" data-je-pt="${i}"><rect class="je-hit" x="${x - Math.max(w / 2, 11)}" y="18" width="${Math.max(w, 22)}" height="48"/><rect x="${x - w / 2}" y="28" width="${w}" height="28" rx="${L || line ? 2 : 3}"/>${line ? '' : `<text x="${x}" y="80">${n1(v)}</text>`}</g>`;
    }).join('');
    // шаги между точками
    const gaps = line ? '' : P.slice(1).map((v, i) => { const a = X(J, P[i]), b = X(J, v); return b - a > 34 ? `<text class="je-gap" x="${(a + b) / 2}" y="13">${n1(v - P[i])}</text><path d="M${a + 2} 17H${b - 2}"/>` : ''; }).join('');
    return `<svg class="je-svg" viewBox="0 0 ${W} 88" data-je="svg" role="img" aria-label="Стык с крепежом"><rect class="je-face" x="${X0}" y="24" width="${X1 - X0}" height="18"/><rect class="je-end" x="${X0}" y="42" width="${X1 - X0}" height="18"/>${gaps}${marks}</svg>`;
  }
  function html(h) {
    const { m, built } = get(), J = jointOf(built, h.joint);
    if (!J) return '<p class="hint">Этого стыка больше нет: детали не касаются.</p>';
    const own = m.joints?.[J.id] || {}, sel = J.pts[h.pt] ? h.pt : -1, P = places(J), like = scopeJoints(built, J, 'like').length, all = scopeJoints(built, J, 'all').length;
    const num = (l, k, v, ph = '') => `<label class="ins-v ed"><span>${l}</span><input type="text" inputmode="decimal" autocomplete="off" data-je="${k}" value="${v === '' || v == null ? '' : typeof v === 'string' ? v : n1(v)}" placeholder="${ph}"></label>`;
    const row = (l, h2) => `<label class="ins-v ed"><span>${l}</span>${h2}</label>`;
    const sc = (k, l, n) => `<button data-je-scope="${k}" aria-pressed="${st.scope === k}">${l}${n > 1 ? ` (${n})` : ''}</button>`;
    const fixed = lineJoint(J.kind);
    return `<div class="hu-j"><h4>${esc(nameOf(J.end))} → ${esc(nameOf(J.face))}</h4>
      <p class="hint">${meeting(J)} стык, длина ${n1(J.hi - J.lo)} мм${J.pts.length && !fixed ? `, крепежа: ${J.pts.length}` : ''}</p>
      ${svg(J, sel)}
      <div class="lbl2">Менять</div><div class="seg je-sc ${like > 1 && all > like ? 'g2' : ''}">${sc('one', 'Этот стык', 1)}${like > 1 ? sc('like', 'Такие же', like) : ''}${all > like ? sc('all', 'Все', all) : ''}</div>
      ${row('Крепёж', `<select data-je="k">${opt({ '': `По правилу (${JOINT_NAMES[m.rules.joint || 'confirmat']})`, ...JOINT_NAMES }, st.scope === 'all' ? m.rules.joint : own.k)}</select>`)}
      <p class="hint">${esc(JOINTS[J.kind].note)}</p>
      ${fixed ? '' : `<div class="ins-grid2">${num('Наибольший шаг', 'pitch', J.rule.pitch, String(m.rules.jointPitch || JOINT_RULE.pitch))}${num('Отступ от края', 'edge', J.rule.edge, String(m.rules.jointEdge || JOINT_RULE.edge))}${num('Сколько штук', 'n', own.n || '', `${J.pts.length} — по шагу`)}</div>
      ${num('Места от начала стыка, мм', 'pts', P.map(n1).join('; '))}
      <div class="row2"><button data-je-do="add">Добавить крепёж</button>${own.pts || own.n || own.pitch || own.edge ? '<button data-je-do="reset">По правилу</button>' : ''}</div>`}
      ${sel >= 0 && !fixed ? `<div class="je-one"><h4>Крепёж ${sel + 1}</h4><div class="ins-grid2">${num('От начала', 'at', P[sel])}${num('От конца', 'at2', J.hi - J.lo - P[sel])}</div>
        ${row('Только этот', `<select data-je="one">${opt(Object.fromEntries(Object.entries(JOINT_NAMES).filter(([k]) => !lineJoint(k))), J.pts[sel].k)}</select>`)}
        ${J.pts.length > 1 ? '<button class="danger" data-je-do="del">Убрать этот крепёж</button>' : ''}</div>` : ''}
      <div class="row2">${hasSide(J.kind) ? '<button data-je-do="side" title="Корпус стяжки или уголок — с другой стороны детали">На другую сторону</button>' : ''}<button data-je-do="flip" title="Какая деталь идёт на всю длину, а какая упирается в неё">Поменять перекрытие</button></div>
      ${st.scope !== 'one' ? `<button class="pri je-all" data-je-do="spread">Перенести настройки на стыки: ${st.scope === 'all' ? all : like}</button>` : ''}
      <div class="row2"><button data-hu="cat" data-type="joint">Выбрать в каталоге…</button></div></div>`;
  }
  const put = (patch) => { const J = J0(); if (!J) return; const n = scopeJoints(get().built, J, st.scope).length; commit((m) => { setJoints(m, get().built, J.id, patch, st.scope); }); if (n > 1) note(`Изменено стыков: ${n}.`); };
  const move = (i, v) => { const J = J0(), P = places(J); P[i] = Math.max(0, Math.min(J.hi - J.lo, v)); commit((m) => { setPlaces(m, J, P); }); };
  function change(t) {
    const k = t.dataset.je; if (!k || k === 'svg') return false;
    const J = J0(); if (!J) return true;
    const { hw } = get(), raw = t.value.trim();
    if (k === 'k') { put({ k: raw || null }); return true; }
    if (k === 'one') { commit((m) => setJointPoint(m, J.id, hw.pt, raw)); return true; }
    if (k === 'pts') {
      const a = raw.split(/[;\s]+|,\s+/).map((x) => parseFloat(x.replace(',', '.'))).filter((x) => Number.isFinite(x)), len = J.hi - J.lo;
      if (raw && (!a.length || a.some((x) => x < 0 || x > len))) { note(`Места — числа от 0 до ${n1(len)}, через точку с запятой.`); rerender(); return true; }
      commit((m) => { setPlaces(m, J, a); if (st.scope !== 'one') { const pts = m.joints?.[J.id]?.pts || null; setJoints(m, get().built, J.id, { pts }, st.scope); } }); return true;
    }
    const v = raw === '' ? null : parseLen(raw);
    if (raw !== '' && !(v >= 0)) { note('Не понял число.'); rerender(); return true; }
    if (k === 'at' || k === 'at2') { if (v != null) move(hw.pt, k === 'at' ? v : J.hi - J.lo - v); return true; }
    if (k === 'pitch') put({ pitch: v == null ? null : Math.max(64, Math.min(2000, v)) });
    if (k === 'edge') put({ edge: v == null ? null : Math.max(8, Math.min(300, v)) });
    if (k === 'n') put({ n: v == null ? null : Math.max(0, Math.min(60, Math.round(v))) });
    return true;
  }
  function click(t) {
    const s = t.closest('[data-je-scope]'), d = t.closest('[data-je-do]');
    if (s) { st.scope = s.dataset.jeScope; rerender(); return true; }
    if (!d) return false;
    const J = J0(), a = d.dataset.jeDo, { hw } = get(); if (!J) return true;
    if (a === 'add') { // в самый большой промежуток
      const P = places(J), len = J.hi - J.lo, E = P.length > 1 ? P.slice(1).map((v, i) => [v - P[i], (v + P[i]) / 2]) : [[P[0] ?? len, (P[0] ?? len) / 2], [len - (P[0] ?? 0), (len + (P[0] ?? 0)) / 2]];
      const [, at] = E.sort((x, y) => y[0] - x[0])[0]; commit((m) => { setPlaces(m, J, [...P, at]); });
    } else if (a === 'del') { const P = places(J); P.splice(hw.pt, 1); commit((m) => { setPlaces(m, J, P); }); }
    else if (a === 'reset') put({ pts: null, n: null, pitch: null, edge: null });
    else if (a === 'side') { const on = J.side < 0; put({ side: on ? null : 1 }); }
    else if (a === 'flip') commit((m) => { flipJoint(m, J); });
    else if (a === 'spread') { let n = 0; commit((m) => { n = spreadJoint(m, get().built, J.id, st.scope); }); note(`Одинаковых стыков теперь: ${n}.`); }
    return true;
  }
  // тянуть крепёж вдоль стыка
  document.addEventListener('pointerdown', (e) => {
    const g = e.target.closest?.('[data-je-pt]'); if (!g) return;
    const J = J0(); if (!J || lineJoint(J.kind)) return;
    const el = g.closest('svg'), i = +g.dataset.jePt, r = el.getBoundingClientRect(), k = ((X1 - X0) / (J.hi - J.lo)) * (r.width / W);
    e.preventDefault(); st.drag = { J, i, x: e.clientX, k, v0: places(J)[i], v: null, g, w: r.width / W };
  });
  window.addEventListener('pointermove', (e) => {
    const d = st.drag; if (!d) return;
    const dx = e.clientX - d.x; if (d.v == null && Math.abs(dx) < 3) return;
    const s = e.altKey ? 1 : 5; d.v = Math.max(0, Math.min(d.J.hi - d.J.lo, Math.round((d.v0 + dx / d.k) / s) * s));
    d.g.setAttribute('transform', `translate(${((d.v - d.v0) * d.k) / d.w} 0)`); const t = d.g.querySelector('text'); if (t) t.textContent = n1(d.v);
  });
  window.addEventListener('pointerup', () => {
    const d = st.drag; if (!d) return; st.drag = null;
    if (d.v == null) { get().hw.pt = d.i; rerender(); return; }
    if (get().hw) get().hw.pt = d.i;
    move(d.i, d.v);
  });
  return { html, change, click, st };
}
