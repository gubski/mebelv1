// ИИ-помощник в интерфейсе: настройки (ключ, модель, вкл/выкл) в «Мои файлы» и окно
// «Построить по фото» — изделие по фото/эскизу или помещение по фото комнаты.
// Ничего не отправляется без нажатия: окно заранее показывает, что именно уйдёт в Anthropic.
import { aiSettings, setAiSettings, aiKey, setAiKey, clearAiKey, keySafe, maskKey, listModels, pickDefault, aiError, ask,
  DESCRIBE_SCHEMA, DESCRIBE_SYSTEM, describeRequest, aiToModel, ROOM_SCHEMA, ROOM_SYSTEM, roomRequest, aiToRoom, imagePart,
  PLAN_SCHEMA, PLAN_SYSTEM, planRequest, planRooms, planToRoom } from './ai.js';
import { pdfPageCanvas } from './sketchui.js';
import { ROOM_TYPES, itemName } from './room.js';
import { PRODUCTS } from './model.js';
import { openLegal } from './legal.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);
const MAXIMG = 3;

// ---------- Настройки (раздел «ИИ-помощник» во вкладке «Мои файлы») ----------
export function createAiSettings({ onChanged } = {}) {
  const st = { key: '', busy: '', err: '', ok: '' };
  let host = null;
  async function load() { st.key = await aiKey(); draw(); }
  function draw() {
    if (!host) return;
    const s = aiSettings(), has = !!st.key;
    host.innerHTML = `<p class="fl-note">По желанию. Помощник строит изделие по фото или эскизу и помещение по фото комнаты, а в Конструкторе выполняет просьбы своими словами из строки команд под 3D.
      Работает через Claude (компания Anthropic) по <b>вашему ключу</b>: запросы идут прямо с этого компьютера в Anthropic, оплата — по счёту Anthropic.
      Пока помощник выключен, программа ничего в интернет не отправляет. <button class="lnk" data-ai="terms">Условия ИИ-помощника</button></p>
      <div class="ai-set">
        <div class="ai-row"><b>Состояние:</b> <span class="${s.on ? 'ai-on' : 'ai-off'}">${s.on ? `включён${s.model ? ` · модель ${esc(s.model)}` : ''}` : 'выключен'}</span></div>
        <div class="ai-row"><b>Ключ:</b> ${has ? `сохранён <code>${esc(maskKey(st.key))}</code> <button class="ghost" data-ai="delkey">Удалить ключ</button>`
          : `<input type="password" data-ai-key placeholder="sk-ant-…" autocomplete="off" spellcheck="false"><button data-ai="savekey">Сохранить ключ</button>`}</div>
        <p class="fl-dim">${keySafe() ? 'Ключ хранится только на этом компьютере, зашифрованным средствами системы. В проекты и в Google Диск он не попадает.'
          : 'Ключ хранится только в этом браузере (его хранилище). В проекты он не попадает. Надёжнее — настольная версия: там ключ шифруется системой.'}
          Ключ создаётся в кабинете Anthropic: console.anthropic.com → API Keys. Советуем сразу установить там месячный лимит расходов.</p>
        ${has ? `<div class="ai-row"><b>Модель:</b> ${s.models.length ? `<select data-ai-model>${s.models.map((m) => `<option value="${esc(m.id)}" ${m.id === s.model ? 'selected' : ''}>${esc(m.name)}${m.img ? '' : ' (без картинок)'}</option>`).join('')}</select>` : '<span class="fl-dim">список ещё не загружен</span>'}
          <button class="ghost" data-ai="models">Проверить ключ и обновить список</button></div>
          <div class="ai-row"><label class="ai-chk"><input type="checkbox" data-ai-cmdask ${s.cmdAuto ? '' : 'checked'}> Строка команд: перед каждой отправкой показывать, что уйдёт</label></div>
          <div class="ai-row">${s.on ? '<button data-ai="off">Выключить помощника</button>' : '<button class="pri" data-ai="on">Включить помощника</button>'}</div>` : ''}
        ${st.busy ? `<p class="fl-dim">${esc(st.busy)}</p>` : ''}${st.err ? `<p class="fl-err">${esc(st.err)}</p>` : ''}${st.ok ? `<p class="ai-ok">${esc(st.ok)}</p>` : ''}
      </div>`;
  }
  async function refresh(key) {
    st.busy = 'Проверяю ключ…'; st.err = ''; st.ok = ''; draw();
    try {
      const models = await listModels(key), s = aiSettings();
      setAiSettings({ models, model: models.some((m) => m.id === s.model) ? s.model : pickDefault(models) });
      st.ok = `Ключ работает. Доступно моделей: ${models.length}.`;
    } catch (e) { st.err = aiError(e); }
    st.busy = ''; draw();
  }
  async function onClick(b) {
    const a = b.dataset.ai; if (!a) return false;
    if (a === 'terms') openLegal('ai');
    if (a === 'savekey') {
      const k = host.querySelector('[data-ai-key]')?.value.trim() || '';
      if (!/^sk-ant-/.test(k)) { st.err = 'Это не похоже на ключ Anthropic: он начинается с «sk-ant-».'; draw(); return true; }
      if (!(await setAiKey(k))) { st.err = 'Система не дала зашифровать ключ, поэтому он не сохранён.'; draw(); return true; }
      st.key = k; await refresh(k);
    }
    if (a === 'delkey' && confirm('Удалить ключ с этого компьютера? Помощник выключится.')) { await clearAiKey(); setAiSettings({ on: false }); st.key = ''; st.ok = 'Ключ удалён.'; st.err = ''; draw(); onChanged?.(); }
    if (a === 'models') await refresh(st.key);
    if (a === 'on') {
      if (!aiSettings().models.length) await refresh(st.key);
      if (!aiSettings().model) return true;
      if (!confirm('Включить ИИ-помощника? Данные (ваши фото, эскизы, размеры) будут уходить в Anthropic только когда вы сами нажмёте «Отправить», и программа каждый раз покажет, что именно уйдёт. Продолжая, вы принимаете «Условия ИИ-помощника».')) return true;
      setAiSettings({ on: true }); st.ok = 'Помощник включён.'; draw(); onChanged?.();
    }
    if (a === 'off') { setAiSettings({ on: false }); st.ok = 'Помощник выключен.'; draw(); onChanged?.(); }
    return true;
  }
  function onChange(t) {
    if (t.dataset.aiModel !== undefined) { setAiSettings({ model: t.value }); draw(); return true; }
    if (t.dataset.aiCmdask !== undefined) { setAiSettings({ cmdAuto: !t.checked }); return true; }
    return false;
  }
  return { mount(el) { host = el; draw(); load(); }, onClick, onChange };
}

// ---------- Окно «Построить по фото» ----------
// mode 'piece' — изделие по фото или эскизу; 'room' — помещение по фото комнаты.
export function createAiGen({ onPiece, onRoom, onSettings }) {
  let ov = null, st = null;
  const fresh = (mode, o = {}) => ({ mode, imgs: [], W: o.W || '', H: o.H || '', D: o.D || '', type: o.type || '', want: '', comment: '', busy: false, err: '', res: null });

  async function addImage(src, name) {
    if (st.imgs.length >= MAXIMG) { st.err = `Не больше ${MAXIMG} картинок.`; return; }
    try { st.imgs.push({ name: name || 'картинка', ...(await imagePart(src)) }); st.err = ''; }
    catch { st.err = `«${name || 'картинка'}» не открылась. Подойдут JPG, PNG или WebP.`; }
  }
  async function addFiles(files) {
    for (const f of files) {
      if (st.mode === 'plan' && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) {
        try { const { canvas, pages } = await pdfPageCanvas(f, 1); await addImage(canvas, f.name); if (pages > 1) st.err = `В PDF ${pages} стр. — взята первая. Если план на другой странице, сделайте её снимок экрана.`; }
        catch { st.err = `«${f.name}» не открылся.`; }
        continue;
      }
      if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) await addImage(f, f.name); else st.err = `«${f.name}»: нужна картинка (JPG, PNG, WebP). PDF откройте в окне «Из эскиза» и нажмите там «Через ИИ».`; }
    draw();
  }
  const reqText = () => (st.mode === 'plan' ? planRequest({ want: st.want.trim(), H: +st.H || 0, comment: st.comment.trim() }) : st.mode === 'room' ? roomRequest({ W: +st.W || 0, D: +st.D || 0, H: +st.H || 0, type: st.type, comment: st.comment.trim() })
    : describeRequest({ W: +st.W || 0, H: +st.H || 0, D: +st.D || 0, comment: st.comment.trim() }));

  function bodyHtml() {
    const s = aiSettings(), room = st.mode === 'room';
    if (!s.on || !s.model) {
      return `<p>ИИ-помощник выключен. Он необязательный: строит ${st.mode === 'plan' ? 'помещение по плану квартиры' : room ? 'помещение по фото комнаты' : 'изделие по фото или эскизу'} через Claude (Anthropic) по вашему собственному ключу.</p>
        <p class="fl-dim">Без него можно: ${room ? 'выбрать вид помещения и расставить модули из каталога' : 'открыть «Из эскиза» (распознаёт чертёж без интернета) или выбрать изделие из каталога'}.</p>
        <div class="ai-acts"><button class="pri" data-ag="settings">Настроить ИИ-помощника</button><button data-ag="close">Закрыть</button></div>`;
    }
    if (st.res?.rooms) {
      const r = st.res;
      if (!r.rooms.length) return `<p class="fl-err">На картинке не нашлось помещений с размерами.</p>${r.seen ? `<p><b>Что увидел ИИ:</b> ${esc(r.seen)}</p>` : ''}${r.notes ? `<p class="fl-dim">${esc(r.notes)}</p>` : ''}
        <div class="ai-acts"><button class="pri" data-ag="again">Попробовать ещё раз</button><button data-ag="close">Закрыть</button></div>`;
      const OPN = { window: 'окно', door: 'дверь', arch: 'проём' };
      return `<div class="ai-res">${r.seen ? `<p><b>Что увидел ИИ:</b> ${esc(r.seen)}</p>` : ''}
        <p>Какое помещение построить?</p>
        <div class="ai-rooms">${r.rooms.map((x, i) => {
          const ops = Object.entries((x.openings || []).reduce((a, o) => ((a[o.kind] = (a[o.kind] || 0) + 1), a), {})).map(([k, n]) => `${OPN[k] || k}${n > 1 ? ' × ' + n : ''}`).join(', ');
          return `<label class="ai-room${i === r.pick ? ' on' : ''}"><input type="radio" name="agroom" data-ag-pick="${i}" ${i === r.pick ? 'checked' : ''}>
            <span><b>${esc(x.name)}</b> · ${esc(ROOM_TYPES[x.roomType]?.name || '')} · ${x.W} × ${x.D} мм${ops ? ` · ${ops}` : ''}${x.shape === 'other' ? ' · <i>не прямоугольное — взят описывающий прямоугольник</i>' : ''}
            ${x.note ? `<br><small class="fl-dim">${esc(x.note)}</small>` : ''}</span></label>`; }).join('')}</div>
        ${r.notes ? `<p class="fl-dim"><b>Что не удалось прочитать:</b> ${esc(r.notes)}</p>` : ''}
        <p class="fl-dim">Размеры прочитаны с плана ИИ — перед заказом проверьте их замером на месте. Потолок: ${+st.H || 'обычный для этого вида помещения'}${+st.H ? ' мм' : ''}.${r.usage ? ` Израсходовано: ${r.usage.input_tokens + (r.usage.output_tokens || 0)} токенов (${esc(r.model)}).` : ''}</p>
        <div class="ai-acts"><button class="pri" data-ag="open">Открыть помещение</button><button data-ag="again">Попробовать ещё раз</button><button data-ag="close">Закрыть</button></div></div>`;
    }
    if (st.res) {
      const r = st.res, note = r.note || {};
      return `<div class="ai-res"><p class="ai-ok">${room ? `Помещение готово: ${esc(ROOM_TYPES[r.R.roomType].name)} ${r.R.room.W} × ${r.R.room.D} мм, модулей и техники: ${r.R.items.length}.` : `Изделие готово: ${esc(PRODUCTS[r.m.kind]?.name || '')} ${r.m.W} × ${r.m.H} × ${r.m.D} мм.`}</p>
        ${note.seen ? `<p><b>Что увидел ИИ:</b> ${esc(note.seen)}</p>` : ''}${note.notes ? `<p><b>Что пришлось додумать:</b> ${esc(note.notes)}</p>` : ''}
        ${room && r.R.items.length ? `<p class="fl-dim">${r.R.items.map((it) => esc(itemName(it))).join(' · ')}</p>` : ''}
        ${note.skipped?.length ? `<p class="fl-dim">Нет в каталоге, пропущено: ${note.skipped.map(esc).join(', ')}</p>` : ''}
        <p class="fl-dim">Модель собрана по правилам программы. Проверьте размеры и устройство перед производством.${r.usage ? ` Израсходовано: ${r.usage.input_tokens + (r.usage.output_tokens || 0)} токенов (${esc(r.model)}).` : ''}</p>
        <div class="ai-acts"><button class="pri" data-ag="open">Открыть ${room ? 'помещение' : 'изделие'}</button><button data-ag="again">Попробовать ещё раз</button><button data-ag="close">Закрыть</button></div></div>`;
    }
    const plan = st.mode === 'plan';
    const dims = plan
      ? `<label class="ai-want">Какое помещение нужно<input data-ag-f="want" value="${esc(st.want)}" placeholder="например: кухня"></label><label>Потолок<input type="number" data-ag-f="H" value="${esc(st.H)}" placeholder="мм"></label>`
      : room
      ? `<label>Вид<select data-ag-f="type"><option value="">определит ИИ</option>${Object.entries(ROOM_TYPES).map(([k, t]) => `<option value="${k}" ${k === st.type ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
         <label>Ширина<input type="number" data-ag-f="W" value="${esc(st.W)}" placeholder="мм"></label><label>Глубина<input type="number" data-ag-f="D" value="${esc(st.D)}" placeholder="мм"></label><label>Потолок<input type="number" data-ag-f="H" value="${esc(st.H)}" placeholder="мм"></label>`
      : `<label>Ширина<input type="number" data-ag-f="W" value="${esc(st.W)}" placeholder="мм"></label><label>Высота<input type="number" data-ag-f="H" value="${esc(st.H)}" placeholder="мм"></label><label>Глубина<input type="number" data-ag-f="D" value="${esc(st.D)}" placeholder="мм"></label>`;
    const bytes = st.imgs.reduce((a, x) => a + x.bytes, 0);
    return `<div class="ai-drop" data-ag="pick" tabindex="0">${st.imgs.length ? st.imgs.map((x, i) => `<span class="ai-im"><img src="${x.url}" alt=""><button class="x" data-ag="rm" data-i="${i}" aria-label="Убрать">×</button></span>`).join('') : ''}
        <span class="ai-dhint">${st.imgs.length ? (st.imgs.length < MAXIMG ? '+ ещё фото' : '') : (plan ? 'Перетащите сюда план квартиры: картинку, скан или PDF (можно снимок экрана с сайта застройщика), или нажмите, чтобы выбрать' : room ? 'Перетащите сюда фото комнаты (1–3 ракурса) или нажмите, чтобы выбрать' : 'Перетащите сюда фото мебели или эскиз (можно 2–3 ракурса) или нажмите, чтобы выбрать')}</span></div>
      <input type="file" accept="${plan ? 'image/*,application/pdf,.pdf' : 'image/*'}" multiple hidden data-ag-file>
      <p class="fl-dim">${plan ? 'Необязательно: какое помещение строить и высота потолка (на плане её обычно нет).' : 'Известные размеры (необязательно — иначе ИИ оценит сам):'}</p>
      <div class="dims ai-dims">${dims}</div>
      <label class="ai-cm">Пояснение (необязательно)<textarea data-ag-f="comment" rows="2" placeholder="${plan ? 'Например: размеры на плане в сантиметрах' : room ? 'Например: угловая кухня, холодильник слева, нужен остров' : 'Например: ящики внизу, справа штанга, ДСП белое'}">${esc(st.comment)}</textarea></label>
      <details class="ai-send" open><summary>Что будет отправлено в Anthropic</summary><ul>
        <li>Картинки: ${st.imgs.length ? `${st.imgs.length} шт., JPEG до 1568 точек по длинной стороне, всего ${kb(bytes)}` : 'пока нет'}. ${plan ? 'На плане не должно быть адреса и фамилий — закройте их, если есть.' : 'Сначала убедитесь, что на них нет людей и чужих личных данных.'}</li>
        <li>Текст запроса: «<span data-ag-req>${esc(reqText())}</span>» ${plan ? 'и список видов помещений программы' : 'и описание каталога программы (виды изделий и модулей)'}.</li>
        <li>Модель: ${esc(s.model)}; ключ: ваш. Больше ничего — ни проекты, ни имя компьютера.</li></ul></details>
      ${st.err ? `<p class="fl-err">${esc(st.err)}</p>` : ''}
      <div class="ai-acts"><button class="pri" data-ag="go" ${st.imgs.length && !st.busy ? '' : 'disabled'}>${st.busy ? 'ИИ смотрит… (до минуты)' : 'Отправить и построить'}</button><button data-ag="close">Отмена</button></div>`;
  }
  function draw() {
    if (!ov) return;
    const room = st.mode === 'room';
    ov.innerHTML = `<div class="ai-dlg" role="dialog" aria-modal="true" aria-label="ИИ-помощник"><div class="ai-top"><h2>${st.mode === 'plan' ? 'Помещение по плану квартиры' : room ? 'Помещение по фото' : 'Изделие по фото или эскизу'} <span class="ai-tag">ИИ · онлайн</span></h2><button class="x" data-ag="close" aria-label="Закрыть">×</button></div>${bodyHtml()}</div>`;
  }
  async function go() {
    const s = aiSettings(), key = await aiKey();
    if (!key) { st.err = 'Ключ не найден. Откройте настройки ИИ-помощника.'; draw(); return; }
    const caps = s.models.find((m) => m.id === s.model) || null;
    st.busy = true; st.err = ''; draw();
    try {
      if (st.mode === 'plan') {
        const r = await ask({ key, model: s.model, caps, system: PLAN_SYSTEM, text: reqText(), images: st.imgs.map(({ type, data }) => ({ type, data })), schema: PLAN_SCHEMA });
        const rooms = planRooms(r.data), want = st.want.trim().toLowerCase();
        let pick = want ? rooms.findIndex((x) => x.name.toLowerCase().includes(want) || (ROOM_TYPES[x.roomType]?.name || '').toLowerCase().includes(want)) : -1;
        if (pick < 0) pick = Math.max(0, rooms.findIndex((x) => x.roomType === 'kitchen'));
        st.res = { rooms, pick, seen: String(r.data?.seen || ''), notes: String(r.data?.notes || ''), usage: r.usage, model: r.model };
        st.busy = false; draw(); return;
      }
      const room = st.mode === 'room';
      const r = await ask({ key, model: s.model, caps, system: room ? ROOM_SYSTEM : DESCRIBE_SYSTEM, text: reqText(), images: st.imgs.map(({ type, data }) => ({ type, data })), schema: room ? ROOM_SCHEMA : DESCRIBE_SCHEMA });
      if (room) { const R = aiToRoom(r.data); st.res = { R, note: R.aiNote, usage: r.usage, model: r.model }; }
      else { const m = aiToModel(r.data); st.res = { m, note: m.aiNote, usage: r.usage, model: r.model }; }
    } catch (e) { st.err = aiError(e); }
    st.busy = false; draw();
  }
  function close() { ov?.remove(); ov = null; document.removeEventListener('keydown', onKey); }
  const onKey = (e) => { if (e.key === 'Escape' && !st.busy) close(); };

  function open(mode = 'piece', o = {}) {
    close();
    st = fresh(mode, o);
    ov = document.createElement('div'); ov.className = 'ai-ov';
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', async (e) => {
      if (e.target === ov && !st.busy) { close(); return; }
      const b = e.target.closest('[data-ag]'); if (!b) return;
      const a = b.dataset.ag;
      if (a === 'close') close();
      if (a === 'settings') { close(); onSettings?.(); }
      if (a === 'rm') { e.stopPropagation(); st.imgs.splice(+b.dataset.i, 1); draw(); return; }
      if (a === 'pick' && st.imgs.length < MAXIMG) ov.querySelector('[data-ag-file]').click();
      if (a === 'go') go();
      if (a === 'again') { st.res = null; draw(); }
      if (a === 'open') {
        const r = st.res;
        if (r.rooms) { const R = planToRoom(r.rooms[r.pick], { H: +st.H || 0 }); R.aiNote.seen = r.seen; close(); onRoom(R); return; }
        close(); if (r.R) onRoom(r.R); else onPiece(r.m);
      }
    });
    // поля не перерисовывают окно (иначе теряется щелчок по кнопке сразу после ввода) — меняется только текст запроса
    const field = (e) => { const f = e.target.dataset.agF; if (!f) return; st[f] = e.target.value; const q = ov.querySelector('[data-ag-req]'); if (q) q.textContent = reqText(); };
    ov.addEventListener('change', (e) => { if (e.target.dataset.agPick !== undefined) { st.res.pick = +e.target.dataset.agPick; draw(); return; } if (e.target.dataset.agFile !== undefined) { addFiles([...e.target.files]); e.target.value = ''; } else field(e); });
    ov.addEventListener('input', field);
    ov.addEventListener('dragover', (e) => { e.preventDefault(); ov.querySelector('.ai-drop')?.classList.add('over'); });
    ov.addEventListener('dragleave', () => ov.querySelector('.ai-drop')?.classList.remove('over'));
    ov.addEventListener('drop', (e) => { e.preventDefault(); if (st.res || st.busy) return; addFiles([...(e.dataTransfer?.files || [])]); });
    ov.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) addFiles(f); });
    draw();
    if (o.image) addImage(o.image, o.name || 'эскиз').then(draw);
  }
  return { open, close };
}
