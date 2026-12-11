// Вкладка «Дизайнер»: интерьер шкафа на виде спереди без фасадов.
// Щелчок по отсеку — выбрать; полку можно тянуть мышью (шаг 32 мм, с Alt — без шага);
// справа точные размеры, наполнение, съёмные полки, внутренние ящики и аксессуары.
// Меняет только поля отсеков (h, fixed, fill, front, drawers, adj, inner, acc) и состав отсеков.

import { ACCESSORIES, INNER_SLOT, FILLS, FRONTS, DOOR_SYSTEMS, DOOR_MECH, compartment } from './model.js';
import { baseH, setCompHeight, setSectionWidth } from './layout.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;
const ACC_ICON = {
  basket: '<path d="M3 8h18l-2 11H5z"/><path d="M7 8v11M11 8v11M15 8v11M19 8l-1 11"/>',
  shoes: '<path d="M3 16h12l6-3v4H3z"/><path d="M3 12h7l3 2"/>',
  trousers: '<path d="M4 5h16"/><path d="M6 5v14M10 5v14M14 5v14M18 5v14"/>',
  lift: '<path d="M5 18h14"/><path d="M7 18l5-8 5 8"/><path d="M12 10V4"/>',
  led: '<path d="M4 6h16"/><path d="M7 9l-2 4M12 9v5M17 9l2 4"/>',
  mirror: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M9 7l3-2M9 11l6-4"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="dz-ic">${ACC_ICON[k]}</svg>`;

// Геометрия отсеков — так же, как в rules.js.
export function compRects(m) {
  const t = m.rules.t, P = baseH(m);
  const out = [];
  let x = t;
  m.sections.forEach((s, si) => {
    let y = P + t;
    s.comps.forEach((c, ci) => {
      out.push({ si, ci, x0: x, x1: x + s.w, y0: y, y1: y + c.h });
      y += c.h + t;
    });
    x += s.w + t;
  });
  return out;
}

export function createDesigner(host, { get, commit, show3d }) {
  const st = { si: 0, ci: 0, doors: true, grid: false, more: [] }; // more — ещё выбранные отсеки (Cmd/Ctrl + щелчок): ['si:ci']
  let drag = null;

  function render() {
    const { m, built } = get();
    if (m.type !== 'cabinet' || !m.sections.length) {
      host.innerHTML = '<div class="dz-empty"><h2>Дизайнер</h2><p class="hint">Внутреннее наполнение настраивается у корпусной мебели: шкафов, комодов, тумб и стеллажей.</p></div>';
      return;
    }
    st.si = Math.min(st.si, m.sections.length - 1);
    st.ci = Math.min(st.ci, m.sections[st.si].comps.length - 1);
    st.more = st.more.filter((k) => { const [a, b] = k.split(':').map(Number); return m.sections[a]?.comps[b] && !(a === st.si && b === st.ci); });
    host.innerHTML = `<div class="dz-main">
        <div class="dz-bar">
          <b>Интерьер</b><span class="hint">Щёлкните отсек · полку тяните за ◆ (шаг 32 мм, Alt — без шага)</span>
          <span class="seg dz-sys">${Object.entries(DOOR_SYSTEMS).map(([k, v]) => `<button data-dza="sys" data-v="${k}" aria-pressed="${m.rules.doors === k}">${v}</button>`).join('')}</span>
          <label class="tog"><input type="checkbox" data-dzk="doors" ${st.doors ? 'checked' : ''}> Двери контуром</label>
          <label class="tog"><input type="checkbox" data-dzk="grid" ${st.grid ? 'checked' : ''}> Сетка 32 мм</label>
        </div>
        <div class="dz-canvas">${elevation(m, built)}</div>
      </div>
      <aside class="dz-insp">${inspector(m, built)}</aside>`;
  }

  // ---------- Вид спереди ----------
  function elevation(m, built) {
    const H = m.H, u = Math.max(28, (Math.max(m.H, m.W * 0.8) + 200) / 48), pad = u * 2;
    const Y = (y) => H - y;
    const rect = (x, y, w, h, cls, extra = '') => `<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" class="${cls}" ${extra}/>`;
    const rects = compRects(m);
    let s = '';
    // фон внутри (задняя стенка)
    for (const r of rects) s += rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, 'dz-back');
    if (st.grid) {
      for (const r of rects) for (let y = r.y0 + 32; y < r.y1; y += 32) s += `<line x1="${r.x0}" x2="${r.x1}" y1="${Y(y)}" y2="${Y(y)}" class="dz-grid"/>`;
    }
    // отсеки (кликабельные)
    for (const r of rects) {
      const on = (r.si === st.si && r.ci === st.ci) || st.more.includes(`${r.si}:${r.ci}`);
      s += `<rect x="${r.x0}" y="${Y(r.y1)}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}" class="dz-comp ${on ? 'on' : ''}" data-dzs="${r.si}" data-dzc="${r.ci}"><title>Секция ${r.si + 1}, отсек ${r.ci + 1}</title></rect>`;
    }
    // наполнение
    for (const e of built.extras) {
      if (e.type === 'rail' || e.type === 'lift') s += `<line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y)}" y2="${Y(e.y)}" class="dz-rail"/>`;
      if (e.type === 'lift') s += `<path d="M${e.x0 + 30} ${Y(e.y)} L${e.x0 + 30} ${Y(e.y + 520)} M${e.x1 - 30} ${Y(e.y)} L${e.x1 - 30} ${Y(e.y + 520)}" class="dz-lift"/>`;
      if (e.type === 'led') s += `<line x1="${e.x0}" x2="${e.x1}" y1="${Y(e.y) + 6}" y2="${Y(e.y) + 6}" class="dz-led"/>`;
      if (e.box) {
        const [x, y, , w, h] = e.box;
        s += rect(x, y, w, h, `dz-acc dz-${e.type}`);
        s += `<text x="${x + w / 2}" y="${Y(y + h / 2)}" class="dz-acc-t" font-size="${Math.min(u * 0.8, h * 0.45, w / 9)}">${esc(ACCESSORIES[e.type].name)}</text>`;
      }
    }
    for (const p of built.parts) {
      const [x, y, , w, h] = p.box;
      if (p.group === 'Корпус') s += rect(x, y, w, h, p.adjustable ? 'dz-adj' : 'dz-body', p.adjustable ? '' : `fill="${esc(p.color)}"`);
      if (p.name === 'Фасад внутр. ящика') s += rect(x, y, w, h, 'dz-inner') + `<text x="${x + w / 2}" y="${Y(y + h / 2)}" class="dz-acc-t" font-size="${Math.min(u * 0.8, h * 0.45)}">внутренний ящик</text>`;
      if (p.name === 'Фасад ящика') s += rect(x, y, w, h, 'dz-drw');
    }
    // двери контуром со знаком открывания (линии сходятся к петлям)
    if (st.doors) for (const p of built.parts.filter((q) => q.name === 'Дверь')) {
      const [x, y, , w, h] = p.box;
      const hx = p.hinge === 'r' ? x + w : x, fx = p.hinge === 'r' ? x : x + w;
      // знак открывания: вершина «галочки» — на стороне петель (у подъёмной — сверху, у откидной — снизу)
      const sw = p.mech === 'lift' ? `M${x} ${Y(y)} L${x + w / 2} ${Y(y + h)} L${x + w} ${Y(y)}` : p.mech === 'flap' ? `M${x} ${Y(y + h)} L${x + w / 2} ${Y(y)} L${x + w} ${Y(y + h)}` : `M${fx} ${Y(y + h)} L${hx} ${Y(y + h / 2)} L${fx} ${Y(y)}`;
      s += rect(x, y, w, h, 'dz-door') + `<path d="${sw}" class="dz-swing"/>`;
    }
    if (st.doors) for (const p of built.parts.filter((q) => q.name === 'Дверь-купе')) {
      const [x, y, , w, h] = p.box;
      s += rect(x, y, w, h, 'dz-door') + `<text x="${x + w / 2}" y="${Y(y + h * 0.08)}" class="dz-acc-t" font-size="${u * 0.8}">купе ${p.slot + 1} ${p.track ? '(ближняя)' : '(дальняя)'}</text>`;
    }
    // ручки перегородок: тянуть влево-вправо
    for (let si = 1; si < m.sections.length; si++) {
      const r = rects.find((q) => q.si === si), px = r.x0 - m.rules.t / 2, cy = Y((r.y0 + Math.max(...rects.filter((q) => q.si === si).map((q) => q.y1))) / 2);
      const gw = u * 1.1, gh = u * 2.6;
      s += `<g class="dz-pgrip" data-dzp="${si}"><rect class="dz-pill" x="${px - gw / 2}" y="${cy - gh / 2}" width="${gw}" height="${gh}" rx="${gw / 2}"/><path d="M${px} ${cy - gw * 0.4} l${gw * 0.3} ${gw * 0.4} l${-gw * 0.3} ${gw * 0.4} l${-gw * 0.3} ${-gw * 0.4}z"/><title>Потяните перегородку</title></g>`;
    }
    // подписи размеров отсеков и ручки полок
    for (const r of rects) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0, fs = Math.min(u, w / 6, h / 2.4);
      if (h > 70) s += `<text x="${r.x0 + fs * 0.4}" y="${Y(r.y1) + fs * 0.95}" style="text-anchor:start" class="dz-dim" font-size="${fs}">${R(h)}${m.sections[r.si].comps[r.ci].fixed ? ' 🔒' : ''}</text>`;
      const s0 = m.sections[r.si];
      if (r.ci < s0.comps.length - 1) {
        const cx = (r.x0 + r.x1) / 2, cy = Y(r.y1 + m.rules.t / 2);
        const gw = u * 2.6, gh = u * 1.1;
        s += `<g class="dz-grip" data-dzs="${r.si}" data-dzc="${r.ci}"><rect class="dz-ghost" x="${r.x0}" y="${cy - m.rules.t / 2}" width="${w}" height="${m.rules.t}"/><rect class="dz-pill" x="${cx - gw / 2}" y="${cy - gh / 2}" width="${gw}" height="${gh}" rx="${gh / 2}"/><path d="M${cx - gh * 0.4} ${cy} l${gh * 0.4} ${-gh * 0.3} l${gh * 0.4} ${gh * 0.3} l${-gh * 0.4} ${gh * 0.3}z"/><title>Потяните полку</title></g>`;
      }
    }
    // ширины секций сверху и общие габариты
    const top = m.H + 10;
    m.sections.forEach((sec, si) => { const r = rects.find((q) => q.si === si); s += `<text x="${(r.x0 + r.x1) / 2}" y="${Y(top) - u * 0.6}" class="dz-dim" font-size="${u}">${R(sec.w)}</text>`; });
    s += `<text x="${m.W / 2}" y="${Y(top) - u * 1.9}" class="dz-dim dz-big" font-size="${u * 1.05}">${R(m.W)} × ${R(m.H)} × ${R(m.D)}</text>`;
    return `<svg class="dz-svg" viewBox="${-pad} ${-pad - u * 1.6} ${m.W + 2 * pad} ${H + 2 * pad + u * 1.6}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Интерьер, вид спереди">${s}<text class="dz-live" font-size="${u}" visibility="hidden"></text></svg>`;
  }

  // ---------- Свойства отсека ----------
  function inspector(m, built) {
    const s = m.sections[st.si], c = s.comps[st.ci];
    const D = m.D;
    const acc = new Set(c.acc || []);
    const drawers = c.fill === 'drawers';
    const fitIn = Math.max(0, Math.floor((c.h - 20) / INNER_SLOT));
    const seg = (act, obj, cur) => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-dza="${act}" data-v="${k}" aria-pressed="${k === cur}">${esc(v)}</button>`).join('')}</div>`;
    const stepper = (act, v, max, label) => `<div class="dz-step"><span>${label}</span><button data-dza="${act}" data-v="${v - 1}" ${v <= 0 ? 'disabled' : ''} aria-label="Меньше">−</button><b>${v}</b><button data-dza="${act}" data-v="${v + 1}" ${v >= max ? 'disabled' : ''} aria-label="Больше">+</button></div>`;
    const hwList = Object.entries(built.hardware).filter(([k]) => /Корзина|обуви|Брючница|Пантограф|Светодиодная|Блок питания|Зеркало|Полкодержатель|Проставка/.test(k));
    return `
      <div class="dz-head"><h2>Секция ${st.si + 1} · отсек ${st.ci + 1}${st.more.length ? ` <small>+ ещё ${st.more.length}</small>` : ''}</h2>
        ${st.more.length ? '<p class="hint">Изменения наполнения и фасада применяются ко всем выбранным отсекам.</p>' : '<p class="hint">Cmd (Mac) / Ctrl (Windows) + щелчок — выбрать несколько отсеков.</p>'}
        <p class="hint">Внутри: ${R(s.w)} × ${R(c.h)} × ${R(D)} мм</p></div>
      <div class="dz-blk">
        <div class="dims two">
          <label>Высота отсека, мм<input type="number" data-dzi="h" value="${R(c.h)}"></label>
          <label>Ширина секции, мм<input type="number" data-dzi="w" value="${R(s.w)}"></label>
        </div>
        <label class="tog"><input type="checkbox" data-dzi="fixed" ${c.fixed ? 'checked' : ''}> Зафиксировать высоту <span class="hint">не меняется при изменении габаритов</span></label>
        <div class="row2"><button data-dza="split">Разделить полкой</button><button data-dza="merge" ${st.ci >= s.comps.length - 1 ? 'disabled' : ''}>Убрать полку сверху</button></div>
      </div>
      <div class="dz-blk"><h3>Наполнение</h3>${seg('fill', FILLS, c.fill)}
        ${drawers ? stepper('drawers', c.drawers || 1, 8, 'Ящиков') : ''}
        <h3>Спереди</h3>${seg('front', FRONTS, c.front)}</div>
      ${doorBlock(m, built, s, c)}
      ${drawers ? '<div class="dz-blk"><p class="hint">В отсеке с ящиками другое наполнение не ставится. Выберите «Пусто» или «Штанга», чтобы добавить полки и аксессуары.</p></div>' : `
      <div class="dz-blk"><h3>Полки и внутренние ящики</h3>
        ${stepper('adj', c.adj | 0, 8, 'Съёмные полки')}
        <p class="hint">Стоят на полкодержателях, переставляются по сетке 32 мм. Отверстия попадут в «Мастерская → Присадка».</p>
        ${stepper('inner', c.inner | 0, Math.max(fitIn, c.inner | 0), 'Внутренние ящики')}
        <p class="hint">Прячутся за дверью, ставятся снизу отсека. Помещается: ${fitIn}.</p>
      </div>
      <div class="dz-blk"><h3>Аксессуары</h3><div class="dz-accs">
        ${Object.entries(ACCESSORIES).map(([k, a]) => {
          const why = a.minH && c.h < a.minH ? `нужно от ${a.minH} мм` : k === 'mirror' && c.front !== 'door' ? 'нужна дверь' : '';
          return `<button class="dz-accb" data-dza="acc" data-v="${k}" aria-pressed="${acc.has(k)}" ${why && !acc.has(k) ? 'disabled' : ''} title="${esc(a.hint)}">${icon(k)}<span><b>${esc(a.name)}</b><small>${esc(why || a.hint)}</small></span></button>`;
        }).join('')}
      </div></div>`}
      <div class="dz-blk"><button class="pri" data-dza="show3d">Показать отсек в 3D</button></div>
      ${hwList.length ? `<div class="dz-blk"><h3>Фурнитура наполнения (всё изделие)</h3><dl class="kv">${hwList.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl></div>` : ''}`;
  }

  // Дверь этого отсека: отдельная или общая с нижней, створки, петли, механизм.
  function doorBlock(m, built, s, c) {
    if (c.front !== 'door') return '';
    if (m.rules.doors === 'slide') return '<div class="dz-blk"><h3>Дверь</h3><p class="hint">Двери купе — на всё изделие. Настройки — щелчок по двери в 3D или переключатель «Распашные» вверху.</p></div>';
    const doors = built.parts.filter((p) => p.name === 'Дверь' && p.fold !== 2 && p.sec === st.si && p.comps[0] <= st.ci && st.ci <= p.comps[1]);
    const joinedIn = built.parts.find((p) => p.name === 'Дверь' && p.secs?.includes(st.si) && p.sec !== st.si && p.comps[0] <= st.ci && st.ci <= p.comps[1]);
    if (joinedIn) return `<div class="dz-blk"><h3>Дверь</h3><p class="hint">Этот отсек закрывает общая дверь секций ${joinedIn.secs.map((x) => x + 1).join('–')}. Настройки — у секции ${joinedIn.sec + 1}.</p></div>`;
    if (!doors.length) return '';
    const [i, j] = doors[0].comps;
    const below = st.ci > 0 && s.comps[st.ci - 1].front === 'door';
    const sg = (act, obj, cur, extra = '') => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-dza="${act}" data-v="${k}" ${extra} aria-pressed="${k === cur}">${esc(v)}</button>`).join('')}</div>`;
    return `<div class="dz-blk"><h3>Дверь (отсеки ${i + 1}${j > i ? `–${j + 1}` : ''})</h3>
      ${below ? `<label class="tog"><input type="checkbox" data-dzi="split" ${c.split ? 'checked' : ''}> Своя дверь у этого отсека <span class="hint">иначе одна дверь с нижним</span></label>` : ''}
      ${st.si < m.sections.length - 1 ? `<label class="tog"><input type="checkbox" data-dzi="joinNext" ${s.joinNext ? 'checked' : ''}> Одна дверь с секцией справа <span class="hint">если двери совпадают по высоте</span></label>` : ''}
      <span class="lbl">Створок</span>${sg('leaves', { 1: 'Одна', 2: 'Две', 3: 'Три' }, String(s.leaves))}
      ${doors.map((d, q) => `<span class="lbl">Створка ${q + 1}: петли</span>${sg('hinge', { l: 'Слева', r: 'Справа' }, d.hinge, `data-k="${d.key}"`)}`).join('')}
      <span class="lbl">Открывание</span>${sg('mech', DOOR_MECH, doors[0].mech || 'hinge')}
    </div>`;
  }

  // ---------- Правки ----------
  const edit = (fn) => commit((m) => { const s = m.sections[st.si]; const c = s.comps[st.ci]; s.preset = 'custom'; return fn(m, s, c); });
  // для всех выбранных отсеков (основной + Cmd/Ctrl)
  const editAll = (fn) => commit((m) => {
    for (const [si, ci] of [[st.si, st.ci], ...st.more.map((k) => k.split(':').map(Number))]) {
      const s = m.sections[si], c = s?.comps[ci];
      if (c) { s.preset = 'custom'; fn(m, s, c); }
    }
  });
  const doorKeys = () => get().built.parts.filter((p) => p.name === 'Дверь' && p.fold !== 2 && p.sec === st.si && p.comps[0] <= st.ci && st.ci <= p.comps[1]).map((p) => p.key);

  host.addEventListener('click', (e) => {
    const cmp = e.target.closest('[data-dzs]');
    if (cmp && !cmp.classList.contains('dz-grip')) {
      const si = +cmp.dataset.dzs, ci = +cmp.dataset.dzc, k = `${si}:${ci}`;
      if (e.metaKey || e.ctrlKey) {
        if (si === st.si && ci === st.ci) { if (st.more.length) { [st.si, st.ci] = st.more.shift().split(':').map(Number); } }
        else st.more = st.more.includes(k) ? st.more.filter((x) => x !== k) : [...st.more, k];
      } else { st.si = si; st.ci = ci; st.more = []; }
      render(); return;
    }
    const b = e.target.closest('[data-dza]');
    if (!b) return;
    const a = b.dataset.dza, v = b.dataset.v;
    if (a === 'fill') editAll((m, s, c) => { c.fill = v; if (v === 'drawers') { c.drawers = c.drawers || 2; c.front = 'drawer'; } else if (c.front === 'drawer') c.front = 'door'; });
    if (a === 'front') editAll((m, s, c) => { c.front = v; if (v === 'drawer') { c.fill = 'drawers'; c.drawers = c.drawers || 2; } else if (c.fill === 'drawers') c.fill = 'none'; });
    if (a === 'drawers') editAll((m, s, c) => { c.drawers = Math.max(1, Math.min(8, +v)); });
    if (a === 'adj') editAll((m, s, c) => { c.adj = Math.max(0, +v); });
    if (a === 'inner') editAll((m, s, c) => { c.inner = Math.max(0, +v); });
    if (a === 'acc') { const on = !(get().m.sections[st.si].comps[st.ci].acc || []).includes(v); editAll((m, s, c) => { const set = new Set(c.acc || []); if (on) set.add(v); else set.delete(v); c.acc = [...set]; }); }
    if (a === 'sys') commit((m) => { m.rules.doors = v; });
    if (a === 'leaves') edit((m, s) => { s.leaves = +v; });
    if (a === 'hinge') commit((m) => { m.doorCfg ||= {}; m.doorCfg[b.dataset.k] = { ...(m.doorCfg[b.dataset.k] || {}), hinge: v }; });
    if (a === 'mech') { const ks = doorKeys(); commit((m) => { m.doorCfg ||= {}; ks.forEach((k) => { const c = { ...(m.doorCfg[k] || {}) }; if (v === 'hinge') delete c.mech; else c.mech = v; m.doorCfg[k] = c; }); }); }
    if (a === 'split') edit((m, s, c) => {
      const h = Math.max(50, (c.h - m.rules.t) / 2);
      const nc = compartment(h, 'none', false, { front: c.front === 'drawer' ? 'door' : c.front });
      c.h = h; s.comps.splice(st.ci + 1, 0, nc);
    });
    if (a === 'merge') edit((m, s, c) => { const nx = s.comps[st.ci + 1]; if (!nx) return; c.h += nx.h + m.rules.t; s.comps.splice(st.ci + 1, 1); });
    if (a === 'show3d') show3d(`s${st.si}-c${st.ci}-`, st.si, st.ci);
  });
  host.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.dzk) { st[el.dataset.dzk] = el.checked; render(); return; }
    const k = el.dataset.dzi;
    if (!k) return;
    const v = parseFloat(el.value);
    if (k === 'fixed') editAll((m, s, c) => { c.fixed = el.checked; });
    else if (k === 'split') edit((m, s, c) => { c.split = el.checked; });
    else if (k === 'joinNext') edit((m, s) => { s.joinNext = el.checked; });
    else if (Number.isFinite(v) && v > 0) commit((m) => { m.sections[st.si].preset = 'custom'; return k === 'h' ? setCompHeight(m, st.si, st.ci, v) : setSectionWidth(m, st.si, v); });
  });

  // Перетаскивание полки: меняются только два соседних отсека, общая высота та же.
  host.addEventListener('pointerdown', (e) => {
    const pg = e.target.closest('.dz-pgrip');
    if (pg) {
      e.preventDefault();
      const { m } = get(), si = +pg.dataset.dzp;
      drag = { part: true, si, a: m.sections[si - 1].w, total: m.sections[si - 1].w + m.sections[si].w, svg: host.querySelector('.dz-svg'), g: pg };
      const pt = drag.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      drag.x0 = pt.matrixTransform(drag.svg.getScreenCTM().inverse()).x;
      pg.setPointerCapture(e.pointerId);
      return;
    }
    const g = e.target.closest('.dz-grip');
    if (!g) return;
    e.preventDefault();
    const { m } = get();
    const si = +g.dataset.dzs, ci = +g.dataset.dzc;
    const r = compRects(m).find((q) => q.si === si && q.ci === ci);
    const a = m.sections[si].comps[ci], b = m.sections[si].comps[ci + 1];
    const svg = host.querySelector('.dz-svg');
    drag = { si, ci, y0: r.y0, total: a.h + b.h, h: a.h, svg, g, H: m.H, t: m.rules.t };
    g.setPointerCapture(e.pointerId);
    g.classList.add('drag');
    st.si = si; st.ci = ci;
  });
  host.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pt = drag.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(drag.svg.getScreenCTM().inverse());
    if (drag.part) {
      // перегородка: ширина левой секции с шагом 10 мм (Alt — без шага)
      let w = drag.a + (p.x - drag.x0);
      if (!e.altKey) w = Math.round(w / 10) * 10;
      w = Math.max(100, Math.min(drag.total - 100, w));
      drag.nh = w; drag.h = drag.a;
      drag.g.setAttribute('transform', `translate(${w - drag.a} 0)`);
      const live = drag.svg.querySelector('.dz-live'), box = drag.g.querySelector('.dz-pill').getBBox();
      live.setAttribute('x', box.x + box.width + 12 + (w - drag.a)); live.setAttribute('y', box.y);
      live.setAttribute('visibility', 'visible');
      live.textContent = `${R(w)} | ${R(drag.total - w)} мм`;
      return;
    }
    let h = drag.H - p.y - drag.t / 2 - drag.y0;
    if (!e.altKey) h = Math.round(h / 32) * 32;
    h = Math.max(60, Math.min(drag.total - 60, h));
    const dy = h - drag.h;
    drag.g.setAttribute('transform', `translate(0 ${-dy})`);
    drag.nh = h;
    const live = drag.svg.querySelector('.dz-live');
    const box = drag.g.querySelector('.dz-pill').getBBox();
    live.setAttribute('x', box.x + box.width + 12); live.setAttribute('y', box.y + box.height / 2 - dy);
    live.setAttribute('visibility', 'visible');
    live.textContent = `${R(h)} / ${R(drag.total - h)} мм`;
  });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.nh === undefined || Math.abs(d.nh - d.h) < 1) { render(); return; }
    if (d.part) { commit((m) => { m.sections[d.si - 1].w = d.nh; m.sections[d.si].w = d.total - d.nh; m.sections[d.si - 1].fixed = true; }); return; }
    commit((m) => {
      const s = m.sections[d.si], a = s.comps[d.ci], b = s.comps[d.ci + 1];
      a.h = d.nh; b.h = d.total - d.nh; a.fixed = true; s.preset = 'custom';
    });
  };
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);

  return { render };
}
