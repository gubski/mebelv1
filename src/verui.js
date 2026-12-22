// Окно «История версий»: список снимков проекта, чем отличаются от нынешнего, вернуть, открыть копией, назвать, удалить.
import { verDrop, verList, verName, verRead, verSave } from './versions.js';
import { fromProject, isRoomProject, whenText } from './projects.js';
import { FACT_ROWS, facts } from './compare.js';
import { summary } from './cfg.js';
import { loadPrices, money } from './prices.js';
import { frontSvg } from './thumb.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const clone = (o) => JSON.parse(JSON.stringify(o));
const val = (f, k) => { const v = f[k]; return Array.isArray(v) ? v.join(' × ') : k === 'price' ? (v ? money(v, f.cur) : '—') : k === 'kg' ? `≈ ${n1(v)}` : typeof v === 'number' ? n1(v) : String(v ?? '—'); };

export function createVersionUI({ modal, openModal, closeModal, now, restore, copy, note }) {
  const S = { list: [], id: '', data: null, cmp: null, ask: '', err: '' };
  const box = () => modal.querySelector('.verw');
  const roomFacts = (R) => [['Размер, мм', `${R.room.W} × ${R.room.D} × ${R.room.H}`], ['Вещей и модулей', R.items.length], ['Модулей мебели', R.items.filter((x) => x.m).length], ['Окон и дверей', (R.openings || []).length]];
  async function pick(id) {
    S.id = id; S.cmp = null; S.data = null; S.err = '';
    const v = S.list.find((x) => x.id === id); if (!v) { draw(); return; }
    try {
      S.data = await verRead(v); const cur = await now(), P = loadPrices(), old = fromProject(clone(S.data)), nw = fromProject(clone(cur));
      if (isRoomProject(cur)) { const a = roomFacts(old.RM), b = roomFacts(nw.RM); S.cmp = { rows: a.map(([n, x], i) => [n, x, b[i][1]]) }; }
      else { const a = facts(old.m, P), b = facts(nw.m, P); S.cmp = { rows: FACT_ROWS.map(([k, n]) => [n, val(a, k), val(b, k)]), sum: summary(a.b, b.b), pic: frontSvg(a.b.parts, a.m.W, a.m.H) }; }
    } catch (e) { S.err = `Эта версия не читается: ${e.message || e}`; }
    draw();
  }
  const load = async () => { S.list = await verList((await now()).pid).catch(() => []); };
  async function open() {
    await load(); S.ask = ''; openModal('История версий', '<div class="verw"></div>'); modal.onclick = click; modal.onsubmit = submit;
    await pick(S.list[0]?.id || '');
  }
  function draw() {
    const el = box(); if (!el) return;
    const at = el.querySelector('.ver-list')?.scrollTop || 0, v = S.list.find((x) => x.id === S.id), c = S.cmp, s = c?.sum, same = c && (s ? !(s.changed.length || s.added.length || s.removed.length || s.hw.length) : true) && c.rows.every((r) => String(r[1]) === String(r[2]));
    const thing = (n, w) => (n ? `<li>${w}: ${n}</li>` : '');
    el.innerHTML = `<form class="ver-new" data-ver="save"><input name="n" maxlength="80" placeholder="Название: «показал клиенту», «перед переделкой»…" aria-label="Название версии"><button class="pri">Сохранить версию</button></form>
      <p class="hint">Программа сама запоминает версию каждые 10 минут работы, если что-то изменилось. Версии с названием не удаляются.</p>
      ${S.list.length ? `<div class="ver-in"><div class="ver-list" role="listbox" aria-label="Версии">${S.list.map((x) => `<button role="option" aria-selected="${x.id === S.id}" data-ver-id="${esc(x.id)}">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : '<i class="ver-no"></i>'}<span><b>${x.name ? esc(x.name) : whenText(x.at)}</b><em>${x.name ? whenText(x.at) : esc(x.why || 'сама программа')}${x.by?.name ? ` · ${esc(x.by.name)}` : ''}</em></span></button>`).join('')}</div>
      <div class="ver-one">${S.err ? `<p class="iss-err">${esc(S.err)}</p>` : !v || !c ? '<p class="hint">Читаю…</p>' : `
        ${v.thumb ? `<img class="ver-pic" src="${esc(v.thumb)}" alt="">` : c.pic ? `<div class="ver-pic">${c.pic}</div>` : ''}
        ${S.ask === 'name' ? `<form class="ver-new" data-ver="name"><input name="n" maxlength="80" value="${esc(v.name)}" aria-label="Название версии"><button class="pri">Готово</button></form>` : ''}
        <div class="tw"><table><thead><tr><th></th><th>Эта версия</th><th>Сейчас</th></tr></thead><tbody>${c.rows.map(([n, a, b]) => `<tr${String(a) !== String(b) ? ' class="df"' : ''}><td>${n}</td><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
        ${same ? '<p class="hint">Совпадает с тем, что открыто сейчас.</p>' : s ? `<ul class="ver-df">${thing(s.changed.length, 'С тех пор изменено деталей')}${thing(s.added.length, 'Добавлено деталей')}${thing(s.removed.length, 'Убрано деталей')}${thing(s.hw.length, 'Изменилось видов фурнитуры')}</ul>` : ''}
        <div class="row2"><button class="pri" data-ver="back"${same ? ' disabled' : ''}>Вернуть эту версию</button><button data-ver="copy">Открыть копией</button><button data-ver="rename">${v.name ? 'Переименовать' : 'Назвать'}</button><button class="link danger" data-ver="del">Удалить</button></div>`}</div></div>` : '<p class="ver-empty">Версий пока нет. Первая появится сама через несколько минут работы — или сохраните её сейчас.</p>'}`;
    const l = el.querySelector('.ver-list'); if (l) l.scrollTop = at;
    if (S.ask === 'name') el.querySelector('[data-ver=name] input').focus();
  }
  async function submit(e) {
    const f = e.target.closest('[data-ver]'); if (!f) return; e.preventDefault();
    const n = String(new FormData(f).get('n') || '').trim();
    try {
      if (f.dataset.ver === 'name') { const v = S.list.find((x) => x.id === S.id); await verName(v, n); S.ask = ''; await load(); draw(); return; }
      const d = await now(), r = await verSave(d, { name: n || 'Без названия' }); await load(); await pick(r?.id || S.list[0]?.id);
    } catch (err) { note(`Не сохранилось: ${err.message || err}`); }
  }
  async function click(e) {
    const o = e.target.closest('[data-ver-id]'); if (o) { S.ask = ''; await pick(o.dataset.verId); return; }
    const b = e.target.closest('button[data-ver]'), v = S.list.find((x) => x.id === S.id); if (!b || !v || !S.data) return;
    const k = b.dataset.ver;
    if (k === 'rename') { S.ask = 'name'; draw(); }
    if (k === 'del') { if (!confirm(`Удалить версию «${v.name || whenText(v.at)}»? Её нельзя будет вернуть.`)) return; await verDrop(v); await load(); await pick(S.list[0]?.id || ''); }
    if (k === 'copy') { const d = S.data; closeModal(); await copy(d, v); }
    if (k === 'back') {
      // нынешнее состояние — тоже в историю, чтобы вернуться и оттуда; сам возврат — один шаг отмены
      const d = S.data; try { await verSave(await now(), { why: 'перед возвратом к версии' }); } catch (err) { /* история не записалась — отмена всё равно вернёт */ }
      closeModal(); restore(d); note(`Вернулись к версии «${v.name || whenText(v.at)}». Отменить — Ctrl + Z.`);
    }
  }
  return { open };
}
