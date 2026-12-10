import { exampleWardrobe, fromWizard, compartment, section, newId, DECORS, FILLS, FRONTS, DEFAULT_RULES } from './model.js';
import { solve, setSectionWidth, setCompHeight } from './layout.js';
import { build, cutList } from './rules.js';
import { createView } from './view3d.js';
import { download, toCSV, toOBJ, toDXF, MAT_NAMES } from './export.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
const KEY = 'mebel3d.project';

let m, built, layoutWarnings = [], picked = null;
const undo = [], redo = [];

function load() {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* нет хранилища */ }
  return exampleWardrobe();
}

function recompute() {
  layoutWarnings = solve(m);
  built = build(m);
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* нет хранилища */ }
}

// Любая правка проходит через commit: история, пересчёт, перерисовка.
function commit(fn) {
  undo.push(JSON.stringify(m));
  if (undo.length > 100) undo.shift();
  redo.length = 0;
  const extra = fn(m) || [];
  recompute();
  layoutWarnings = [...new Set([...extra, ...layoutWarnings])];
  render();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(m));
  m = JSON.parse(from.pop());
  recompute();
  render();
}

const view = createView($('#view'), { onPick: (p) => { picked = p; renderSpecs(); } });

// ---------- Левая панель ----------
const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.name)}</option>`).join('');
const lock = (fixed, act, attrs) => `<button class="lock ${fixed ? 'on' : ''}" data-act="${act}" ${attrs} title="${fixed ? 'Зафиксировано' : 'Тянется'}" aria-pressed="${fixed}">${fixed ? 'фикс' : 'тянется'}</button>`;

function renderPanel() {
  const r = m.rules;
  $('#panel').innerHTML = `
  <section class="blk">
    <h2>Габариты, мм</h2>
    <div class="dims">
      <label>Ширина<input type="number" data-act="dim" data-k="W" value="${Math.round(m.W)}"></label>
      <label>Высота<input type="number" data-act="dim" data-k="H" value="${Math.round(m.H)}"></label>
      <label>Глубина<input type="number" data-act="dim" data-k="D" value="${Math.round(m.D)}"></label>
    </div>
    <label class="tog"><input type="checkbox" data-act="linked" ${m.linked ? 'checked' : ''}> Связанные изменения <span class="hint">правка одного размера подгоняет соседние, габарит не меняется</span></label>
    <div class="row2"><button data-act="open-stretch">Растяжение и фиксация…</button><button data-act="open-rules">Правила…</button></div>
  </section>
  <section class="blk">
    <h2>Материалы</h2>
    <div class="dims two">
      <label>Корпус<select data-act="decor" data-k="body">${opt(DECORS, m.decor.body)}</select></label>
      <label>Фасады<select data-act="decor" data-k="front">${opt(DECORS, m.decor.front)}</select></label>
    </div>
    <p class="hint">ЛДСП ${r.t} мм, фасады ${r.tFront} мм, задняя стенка ХДФ ${r.tBack} мм, кромка ${String(r.edgeVisible).replace('.', ',')} / ${String(r.edgeHidden).replace('.', ',')} мм</p>
  </section>
  <section class="blk">
    <div class="hrow"><h2>Секции</h2><button data-act="add-sec">+ секция</button></div>
    ${m.sections.map((s, si) => `
    <div class="sec">
      <div class="shead">
        <b>Секция ${si + 1}</b>
        <label class="inl">ширина<input type="number" data-act="sec-w" data-s="${si}" value="${Math.round(s.w)}"></label>
        ${lock(s.fixed, 'sec-lock', `data-s="${si}"`)}
        <button class="x" data-act="del-sec" data-s="${si}" ${m.sections.length < 2 ? 'disabled' : ''} aria-label="Удалить секцию ${si + 1}">×</button>
      </div>
      <label class="inl">Створок на дверь
        <select data-act="leaves" data-s="${si}">${[1, 2, 3].map((k) => `<option ${k === s.leaves ? 'selected' : ''}>${k}</option>`).join('')}</select>
      </label>
      <div class="comps">
        ${s.comps.map((c, ci) => ({ c, ci })).reverse().map(({ c, ci }) => `
        <div class="comp">
          <span class="cn">${ci + 1}</span>
          <input type="number" class="ch" data-act="comp-h" data-s="${si}" data-c="${ci}" value="${Math.round(c.h)}" aria-label="Высота отсека ${ci + 1}">
          ${lock(c.fixed, 'comp-lock', `data-s="${si}" data-c="${ci}"`)}
          <button class="x" data-act="del-comp" data-s="${si}" data-c="${ci}" ${s.comps.length < 2 ? 'disabled' : ''} aria-label="Удалить отсек">×</button>
          <div class="fr">
            <select data-act="fill" data-s="${si}" data-c="${ci}" aria-label="Наполнение">${opt(FILLS, c.fill)}</select>
            ${c.fill === 'drawers' ? `<input type="number" class="nd" min="1" max="8" data-act="ndr" data-s="${si}" data-c="${ci}" value="${c.drawers}" aria-label="Количество ящиков" title="Ящиков">` : ''}
            <select data-act="front" data-s="${si}" data-c="${ci}" aria-label="Фасад">${opt(FRONTS, c.front)}</select>
          </div>
        </div>`).join('')}
      </div>
      <button class="add" data-act="add-comp" data-s="${si}">+ отсек сверху</button>
    </div>`).join('')}
  </section>`;
}

// ---------- Правая панель: спецификация ----------
function renderSpecs() {
  const s = built.summary;
  const warns = [...layoutWarnings, ...built.warnings];
  const cl = cutList(built.parts);
  $('#specs').innerHTML = `
  <section class="blk main">
    <h2>${esc(m.name)}</h2>
    <dl class="kv">
      <dt>Габариты</dt><dd>${s.size} мм</dd>
      <dt>Секций</dt><dd>${s.sections}</dd>
      <dt>Дверей</dt><dd>${s.doors}</dd>
      <dt>Ящиков</dt><dd>${s.drawers}</dd>
      <dt>Деталей</dt><dd>${s.parts}</dd>
      <dt>ЛДСП</dt><dd>${n1((s.area.body || 0) + (s.area.front || 0) + (s.area.box || 0))} м²</dd>
      <dt>Кромка</dt><dd>${Object.entries(s.edge).map(([k, v]) => `${String(k).replace('.', ',')} мм: ${n1(v)} м`).join('<br>')}</dd>
    </dl>
  </section>
  ${warns.length ? `<section class="blk warn"><h3>Проверка</h3><ul>${warns.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : '<section class="blk ok">Ограничения соблюдены</section>'}
  ${picked ? `<section class="blk pick"><h3>Выбрано: ${esc(picked.name)}</h3><p>${n1(picked.L)} × ${n1(picked.Wd)} × ${picked.T} мм · ${MAT_NAMES[picked.mat]}<br>Кромка: ${picked.edges.map((e) => (e ? String(e).replace('.', ',') : '–')).join(' / ')}</p></section>` : '<p class="hint pad">Нажмите на деталь в 3D, чтобы увидеть её размеры.</p>'}
  <details class="blk"><summary>Материалы</summary>
    <dl class="kv">${Object.entries(s.area).map(([k, v]) => `<dt>${MAT_NAMES[k]}</dt><dd>${n1(v)} м²</dd>`).join('')}</dl>
  </details>
  <details class="blk"><summary>Фурнитура</summary>
    <dl class="kv">${Object.entries(built.hardware).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
  </details>
  <details class="blk"><summary>Детали (${cl.length} позиций)</summary>
    <div class="tw"><table><thead><tr><th>Деталь</th><th>Д</th><th>Ш</th><th>Т</th><th>Шт</th></tr></thead>
    <tbody>${cl.map((r) => `<tr><td>${esc(r.name)}</td><td>${n1(r.L)}</td><td>${n1(r.Wd)}</td><td>${r.T}</td><td>${r.qty}</td></tr>`).join('')}</tbody></table></div>
  </details>`;
}

function render() {
  renderPanel();
  renderSpecs();
  view.update(m, built);
  $('#name').value = m.name;
  $('#undo').disabled = !undo.length;
  $('#redo').disabled = !redo.length;
}

// ---------- События ----------
const num = (el) => { const v = parseFloat(el.value); return Number.isFinite(v) && v > 0 ? v : null; };
const comp = (el) => m.sections[+el.dataset.s].comps[+el.dataset.c];

document.addEventListener('change', (e) => {
  const el = e.target, a = el.dataset.act;
  if (!a) return;
  const v = num(el);
  if (a === 'dim' && v) commit((m) => { m[el.dataset.k] = v; });
  if (a === 'linked') commit((m) => { m.linked = el.checked; });
  if (a === 'decor') commit((m) => { m.decor[el.dataset.k] = el.value; });
  if (a === 'sec-w' && v) commit((m) => setSectionWidth(m, +el.dataset.s, v));
  if (a === 'comp-h' && v) commit((m) => setCompHeight(m, +el.dataset.s, +el.dataset.c, v));
  if (a === 'leaves') commit((m) => { m.sections[+el.dataset.s].leaves = +el.value; });
  if (a === 'ndr' && v) commit(() => { comp(el).drawers = Math.min(8, Math.round(v)); });
  if (a === 'fill') commit(() => {
    const c = comp(el); c.fill = el.value;
    if (c.fill === 'drawers') { c.drawers = c.drawers || 2; c.front = 'drawer'; } else if (c.front === 'drawer') c.front = 'door';
  });
  if (a === 'front') commit(() => {
    const c = comp(el); c.front = el.value;
    if (c.front === 'drawer') { c.fill = 'drawers'; c.drawers = c.drawers || 2; } else if (c.fill === 'drawers') c.fill = 'none';
  });
  if (a === 'rule' && v !== null) commit((m) => { m.rules[el.dataset.k] = parseFloat(el.value); });
  if (a === 'fronts-view') { view.setFronts(el.value); view.update(m, built); }
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const a = el.dataset.act, si = +el.dataset.s, ci = +el.dataset.c;
  if (a === 'sec-lock') commit((m) => { m.sections[si].fixed = !m.sections[si].fixed; });
  if (a === 'comp-lock') commit((m) => { const c = m.sections[si].comps[ci]; c.fixed = !c.fixed; });
  if (a === 'del-comp') commit((m) => { m.sections[si].comps.splice(ci, 1); });
  if (a === 'add-comp') commit((m) => { m.sections[si].comps.push(compartment(300, 'none', false, { front: m.sections[si].comps.at(-1)?.front || 'door' })); });
  if (a === 'del-sec') commit((m) => { m.sections.splice(si, 1); });
  if (a === 'add-sec') commit((m) => {
    const last = JSON.parse(JSON.stringify(m.sections.at(-1)));
    last.id = newId('s'); last.fixed = false;
    last.comps.forEach((c) => { c.id = newId('c'); });
    if (m.linked) { m.sections.push(last); } else { m.W += last.w + m.rules.t; m.sections.push(last); }
  });
  if (a === 'open-stretch') openStretch();
  if (a === 'open-rules') openRules();
  if (a === 'close') closeModal();
});

// ---------- Окна ----------
const modal = $('#modal');
function openModal(title, html) {
  modal.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Закрыть">×</button></div>${html}</div>`;
  modal.hidden = false;
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

function openStretch() {
  const html = () => `<p class="hint">«Фикс» — размер не меняется при изменении габаритов. «Тянется» — забирает или отдаёт разницу.</p>
    <h3>Ширины секций</h3>
    <table class="st">${m.sections.map((s, si) => `<tr><td>Секция ${si + 1}</td><td>${Math.round(s.w)} мм</td><td>${lock(s.fixed, 'sec-lock', `data-s="${si}"`)}</td></tr>`).join('')}</table>
    ${m.sections.map((s, si) => `<h3>Секция ${si + 1}: высоты отсеков</h3>
    <table class="st">${s.comps.map((c, ci) => ({ c, ci })).reverse().map(({ c, ci }) => `<tr><td>Отсек ${ci + 1} · ${FILLS[c.fill]}</td><td>${Math.round(c.h)} мм</td><td>${lock(c.fixed, 'comp-lock', `data-s="${si}" data-c="${ci}"`)}</td></tr>`).join('')}</table>`).join('')}
    <div class="row2"><button data-act="all-stretch">Всё тянется</button><button data-act="close" class="pri">Готово</button></div>`;
  openModal('Растяжение и фиксация', html());
  modal.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'all-stretch') commit((m) => { m.sections.forEach((s) => { s.fixed = false; s.comps.forEach((c) => { c.fixed = false; }); }); });
    if (['sec-lock', 'comp-lock', 'all-stretch'].includes(b.dataset.act)) setTimeout(() => { if (!modal.hidden) modal.querySelector('.box').innerHTML = modal.querySelector('.box .mh').outerHTML + html(); });
  };
}

const RULE_LABELS = {
  t: 'Толщина корпуса', tFront: 'Толщина фасадов', tBox: 'Толщина ЛДСП ящиков', tBack: 'Толщина задней стенки',
  plinth: 'Высота цоколя', plinthSetback: 'Отступ цоколя', gap: 'Зазор между фасадами', shelfSetback: 'Отступ полки спереди',
  runnerGap: 'Зазор под направляющую (на сторону)', edgeVisible: 'Кромка видимая', edgeHidden: 'Кромка скрытая', sheetL: 'Лист, длина', sheetW: 'Лист, ширина',
};
function openRules() {
  modal.onclick = null;
  openModal('Правила построения', `<div class="rules">${Object.keys(DEFAULT_RULES).map((k) => `<label>${RULE_LABELS[k]}, мм<input type="number" step="any" data-act="rule" data-k="${k}" value="${m.rules[k]}"></label>`).join('')}</div>
    <div class="row2"><button data-act="rules-reset">Сбросить</button><button data-act="close" class="pri">Готово</button></div>`);
  modal.onclick = (e) => { if (e.target.dataset.act === 'rules-reset') { commit((m) => { m.rules = { ...DEFAULT_RULES }; }); openRules(); } };
}

function openWizard() {
  modal.onclick = null;
  const f = (k, label, v, t = 'number') => `<label>${label}<input type="${t}" name="${k}" value="${esc(v)}"></label>`;
  openModal('Новый проект: вопросы', `<form id="wiz" class="rules">
    ${f('name', 'Название', 'Новый шкаф', 'text')}
    ${f('W', 'Ширина, мм', 1800)}${f('H', 'Высота, мм', 2400)}${f('D', 'Глубина, мм', 600)}
    ${f('sections', 'Секций', 2)}${f('leaves', 'Створок на секцию', 2)}
    ${f('drawers', 'Ящиков внизу (на секцию)', 2)}${f('shelves', 'Полок сверху (на секцию)', 2)}
    <label>Штанга<select name="rail"><option value="1">Да</option><option value="">Нет</option></select></label>
    <label>Двери<select name="doors"><option value="1">Да</option><option value="">Открытый шкаф</option></select></label>
    ${f('t', 'Толщина ЛДСП, мм', 18)}${f('plinth', 'Цоколь, мм', 90)}${f('gap', 'Зазор фасадов, мм', 3)}
    <label>Корпус<select name="body">${opt(DECORS, 'white')}</select></label>
    <label>Фасады<select name="front">${opt(DECORS, 'white')}</select></label>
    <div class="row2 full"><button type="button" data-act="close">Отмена</button><button class="pri">Создать</button></div>
  </form>`);
  $('#wiz').onsubmit = (e) => {
    e.preventDefault();
    const a = Object.fromEntries(new FormData(e.target));
    a.rail = !!a.rail; a.doors = !!a.doors; a.drawers = +a.drawers; a.shelves = +a.shelves;
    commit(() => { m = fromWizard(a); });
    view.reframe(m);
    closeModal();
  };
}

function openCutList() {
  modal.onclick = null;
  const cl = cutList(built.parts);
  openModal('Карта раскроя', `<div class="tw big"><table><thead><tr><th>№</th><th>Деталь</th><th>Материал</th><th>Длина</th><th>Ширина</th><th>Толщ.</th><th>Шт</th><th>Кромка Д1/Д2/Ш1/Ш2</th></tr></thead>
    <tbody>${cl.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${MAT_NAMES[r.mat]}</td><td>${n1(r.L)}</td><td>${n1(r.Wd)}</td><td>${r.T}</td><td>${r.qty}</td><td>${r.edges.map((x) => (x ? String(x).replace('.', ',') : '–')).join(' / ')}</td></tr>`).join('')}</tbody></table></div>
    <div class="row2"><button data-act="csv">Скачать для Excel (CSV)</button><button data-act="close" class="pri">Закрыть</button></div>`);
  modal.onclick = (e) => { if (e.target.dataset.act === 'csv') exportAs('csv'); };
}

const safe = () => m.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
function exportAs(kind) {
  if (kind === 'csv') download(`${safe()}_раскрой.csv`, toCSV(m, built), 'text/csv');
  if (kind === 'obj') download(`${safe()}.obj`, toOBJ(m, built));
  if (kind === 'dxf') download(`${safe()}_детали.dxf`, toDXF(m, built), 'application/dxf');
  if (kind === 'json') download(`${safe()}.mebel.json`, JSON.stringify(m, null, 1), 'application/json');
  if (kind === 'png') fetch(view.snapshot()).then((r) => r.blob()).then((b) => download(`${safe()}.png`, b));
}

// Меню работ
$('#menu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-w]');
  if (!b) return;
  const w = b.dataset.w;
  if (w === 'new') openWizard();
  if (w === 'example') { commit(() => { m = exampleWardrobe(); }); view.reframe(m); }
  if (w === 'open') $('#file').click();
  if (w === 'cut') openCutList();
  if (w === 'spec') { $('#specs').scrollTop = 0; document.querySelectorAll('#specs details').forEach((d) => { d.open = true; }); }
  if (['csv', 'obj', 'dxf', 'json', 'png'].includes(w)) exportAs(w);
  b.closest('details')?.removeAttribute('open');
});
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data.sections || !data.rules) throw new Error('не тот формат');
    commit(() => { m = data; });
    view.reframe(m);
  } catch (err) { alertBox(`Не удалось открыть файл: ${err.message}`); }
  e.target.value = '';
});
function alertBox(msg) { modal.onclick = null; openModal('Сообщение', `<p>${esc(msg)}</p><div class="row2"><button data-act="close" class="pri">OK</button></div>`); }

$('#name').addEventListener('change', (e) => commit((m) => { m.name = e.target.value.trim() || 'Без названия'; }));
$('#undo').onclick = () => step(undo, redo);
$('#redo').onclick = () => step(redo, undo);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  if (!(e.ctrlKey || e.metaKey) || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
  if (e.key.toLowerCase() === 'y') { e.preventDefault(); step(redo, undo); }
});

m = load();
recompute();
render();
