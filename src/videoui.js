// Окно «Видео»: ролик из 3D по готовым сценам (облёт, двери, ящики, сборка), без интернета.
// Кадры рисуются по одному (не в реальном времени — ролик всегда плавный), кодируются в MP4 (H.264)
// встроенным кодировщиком браузера (WebCodecs) и упаковываются mp4-muxer.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { SHOTS, RECIPES, FORMATS, timeline, stateAt, frameCount } from './anim.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FPS = 30;

// Какой кодек есть: H.264 (подходит везде, Instagram/Telegram/WhatsApp), иначе VP9 или AV1 в том же MP4.
export async function pickCodec(w, h, fps = FPS) {
  if (typeof VideoEncoder === 'undefined') return null;
  const bitrate = Math.round(w * h * fps * 0.14);
  const tries = [['avc', 'avc1.640033'], ['avc', 'avc1.640028'], ['avc', 'avc1.4d0033'], ['avc', 'avc1.42003e'], ['vp9', 'vp09.00.51.08'], ['av1', 'av01.0.12M.08']];
  for (const [kind, codec] of tries) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { kind, cfg }; } catch { /* следующий */ }
  }
  return null;
}

// download(name, blob), current() → { view, name, room }
export function createVideo({ download, current }) {
  const st = { fmt: 'vert', recipe: 'reel', shots: null, running: false, stop: false, res: null, i: 0, n: 0, t0: 0, err: '' };
  try { Object.assign(st, JSON.parse(localStorage.getItem('mebel3d.video') || '{}'), { running: false, res: null }); } catch { /* нет хранилища */ }
  const save = () => { try { localStorage.setItem('mebel3d.video', JSON.stringify({ fmt: st.fmt, recipe: st.recipe, shots: st.shots })); } catch { /* нет хранилища */ } };
  let ov = null;
  const shots = () => st.shots || RECIPES[st.recipe]?.shots.map((k) => ({ k, dur: SHOTS[k].dur })) || [];
  const tl = () => { const { view, room } = current(); return timeline(shots(), view.animKeys(), { room }); };
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  function listHtml() {
    const room = current().room, keys = current().view.animKeys();
    const rows = shots().map((s, i) => {
      const skip = (room && !SHOTS[s.k].room) || (s.k === 'doors' && !keys.doors.length) || (s.k === 'drawers' && !keys.drawers.length);
      return `<li class="${skip ? 'skip' : ''}"><span class="vd-n">${i + 1}</span><b>${esc(SHOTS[s.k].name)}</b>${skip ? '<span class="hint">пропустится: здесь нечего показать</span>' : ''}
        <label class="vd-sec"><input type="number" min="1" max="30" value="${s.dur}" data-vd-dur="${i}" aria-label="Секунд"> сек</label>
        <button data-vd="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Выше" title="Выше">↑</button><button data-vd="del" data-i="${i}" aria-label="Убрать сцену" title="Убрать">×</button></li>`;
    }).join('');
    return `<ol class="vd-list">${rows}</ol>
      <label class="vd-add">Добавить сцену<select data-vd-k="add"><option value="">—</option>${Object.entries(SHOTS).filter(([, v]) => !room || v.room).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('')}</select></label>`;
  }
  function draw() {
    if (!ov) return;
    const el = (s) => ov.querySelector(s);
    el('.vd-opts').hidden = st.running;
    el('[data-vd="go"]').hidden = st.running;
    el('[data-vd="stop"]').hidden = !st.running;
    el('[data-vd="save"]').hidden = !st.res;
    el('.ph-bar').hidden = !st.running && !st.res;
    const pc = st.n ? Math.round((st.i / st.n) * 100) : 0;
    el('.ph-bar i').style.width = `${st.res ? 100 : pc}%`;
    const left = st.i > 3 ? ((Date.now() - st.t0) / st.i) * (st.n - st.i) / 1000 : 0;
    const T = tl();
    el('.vd-len').textContent = `Длина ролика: ${mmss(T.total)}`;
    el('.ph-st').textContent = st.err || (st.res ? `Готово: ${st.res.w} × ${st.res.h}, ${mmss(st.res.sec)}, ${(st.res.blob.size / 1048576).toFixed(1)} МБ.`
      : st.running ? `Кадр ${st.i} из ${st.n}${left ? ` · осталось ≈ ${mmss(left)}` : ''}` : '');
  }
  function redrawList() { if (!ov) return; ov.querySelector('.vd-shots').innerHTML = listHtml(); draw(); }
  function close() { if (st.running) { st.stop = true; return; } if (st.res?.url) URL.revokeObjectURL(st.res.url); ov?.remove(); ov = null; document.removeEventListener('keydown', onKey); }
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  async function go() {
    const { view, name } = current(), f = FORMATS[st.fmt] || FORMATS.vert;
    const cm = /^(\d+)x(\d+)$/.exec(st.fmt); // свой размер (для проверок)
    const w = cm ? +cm[1] : f.w, h = cm ? +cm[2] : f.h;
    const T = tl();
    if (!T.shots.length) { st.err = 'Нет сцен — добавьте хотя бы одну.'; draw(); return; }
    const codec = await pickCodec(w, h);
    if (!codec) { st.err = 'Эта программа не умеет записывать видео (нет WebCodecs). Откройте в настольном приложении или в Chrome.'; draw(); return; }
    if (st.res?.url) URL.revokeObjectURL(st.res.url);
    Object.assign(st, { running: true, stop: false, res: null, i: 0, n: frameCount(T, FPS), t0: Date.now(), err: '' });
    draw();
    const pic = ov.querySelector('.ph-pic'), prev = document.createElement('canvas');
    prev.width = Math.round(w * Math.min(1, 640 / Math.max(w, h))); prev.height = Math.round(h * prev.width / w);
    pic.innerHTML = ''; pic.appendChild(prev);
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: codec.kind, width: codec.cfg.width, height: codec.cfg.height, frameRate: FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let encErr = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
    enc.configure(codec.cfg);
    try {
      const r = await view.record({ w, h, fps: FPS, frames: st.n, stateAt: (t) => stateAt(T, t), stop: () => st.stop || !!encErr,
        onFrame: async (cv, i) => {
          const vf = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
          enc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
          if (i % 3 === 0) { prev.getContext('2d').drawImage(cv, 0, 0, prev.width, prev.height); st.i = i + 1; draw(); }
          while (enc.encodeQueueSize > 6) await new Promise((res) => setTimeout(res, 4));
          if (i % 10 === 0) await new Promise((res) => requestAnimationFrame(res)); // даём окну перерисоваться
        } });
      await enc.flush();
      if (encErr) throw encErr;
      if (r.frames < 2) throw new Error('остановлено');
      muxer.finalize();
      const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
      st.res = { blob, url: URL.createObjectURL(blob), w: r.w, h: r.h, sec: r.frames / FPS, name };
      pic.innerHTML = `<video src="${st.res.url}" controls autoplay loop muted playsinline></video>`;
    } catch (e) {
      st.err = st.stop ? 'Остановлено.' : `Не получилось: ${e.message || e}. Попробуйте формат поменьше.`;
    } finally {
      try { enc.close(); } catch { /* уже закрыт */ }
    }
    st.running = false; draw();
  }

  function open() {
    if (ov) return;
    const { room } = current();
    ov = document.createElement('div'); ov.className = 'ph-ov';
    ov.innerHTML = `<div class="ph-dlg" role="dialog" aria-modal="true" aria-label="Видео">
      <div class="ph-top"><h2>Видео</h2><span class="ph-sub">ролик из 3D: облёт, двери, ящики${room ? '' : ', сборка из деталей'}. Работает без интернета, сохраняется в MP4.</span><button class="x" data-vd="close" aria-label="Закрыть">×</button></div>
      <div class="vd-body">
        <div class="ph-pic"><p class="ph-hint">Камера начнёт с того ракурса, что сейчас в 3D, и будет вращаться вокруг той же точки. Цвета, свет («Вид → Свет») и «Реалистично» — как на экране.</p></div>
        <div class="vd-opts">
          <label>Готовый набор<select data-vd-k="recipe">${Object.entries(RECIPES).map(([k, v]) => `<option value="${k}" ${k === st.recipe && !st.shots ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}${st.shots ? '<option value="" selected>Свой порядок</option>' : ''}</select></label>
          <div class="vd-shots">${listHtml()}</div>
          <label>Формат<select data-vd-k="fmt">${Object.entries(FORMATS).map(([k, v]) => `<option value="${k}" ${k === st.fmt ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
          <p class="vd-len hint"></p>
        </div>
      </div>
      <div class="ph-bar" hidden><i></i></div><p class="ph-st" role="status"></p>
      <div class="ph-acts"><button class="pri" data-vd="go">Снять видео</button><button data-vd="stop" hidden>Остановить</button>
        <button class="pri" data-vd="save" hidden>Сохранить MP4</button><button data-vd="close">Закрыть</button></div></div>`;
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vd]'), a = b?.dataset.vd, i = +b?.dataset.i;
      if (a === 'close') close();
      if (a === 'go') go();
      if (a === 'stop') st.stop = true;
      if (a === 'save' && st.res) download(`${st.res.name}_видео_${st.res.w}x${st.res.h}.mp4`, st.res.blob);
      if (a === 'up' || a === 'del') {
        const l = shots().map((s) => ({ ...s }));
        if (a === 'up' && i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
        if (a === 'del') l.splice(i, 1);
        st.shots = l; save(); markCustom(); redrawList();
      }
    });
    ov.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.vdK === 'recipe' && t.value) { st.recipe = t.value; st.shots = null; save(); redrawList(); }
      if (t.dataset.vdK === 'fmt') { st.fmt = t.value; save(); draw(); }
      if (t.dataset.vdK === 'add' && t.value) { st.shots = [...shots().map((s) => ({ ...s })), { k: t.value, dur: SHOTS[t.value].dur }]; save(); markCustom(); redrawList(); }
      if (t.dataset.vdDur !== undefined) { const l = shots().map((s) => ({ ...s })); l[+t.dataset.vdDur].dur = Math.max(1, Math.min(30, +t.value || 1)); st.shots = l; save(); markCustom(); draw(); }
    });
    draw();
  }
  // свой порядок: в списке наборов появляется «Свой порядок»
  function markCustom() {
    const sel = ov?.querySelector('[data-vd-k="recipe"]');
    if (sel && !sel.querySelector('option[value=""]')) sel.insertAdjacentHTML('beforeend', '<option value="">Свой порядок</option>');
    if (sel) sel.value = '';
  }
  return { open, st };
}
