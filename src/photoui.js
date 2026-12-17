// Окно «Фото»: реалистичная картинка с честным расчётом света (трассировка путей, без интернета).
// Видно, как картинка «проявляется»: сначала шумная, с каждым проходом чище. Можно остановить в любой момент.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const PHOTO_SIZES = { screen: 'Как на экране', hd: 'Full HD 1920 × 1080', '4k': '4K 3840 × 2160', sq: 'Квадрат 2000 × 2000' };
export const PHOTO_QUALITY = { draft: ['Черновик — секунды', 64], good: ['Хорошо — до минуты', 300], best: ['Отлично — несколько минут', 1000] };

// download(name, blob), current() → { view, name, host (элемент 3D для размера «как на экране») }
export function createPhoto({ download, current }) {
  const st = { size: 'hd', q: 'good', running: false, stop: false, res: null, n: 0, total: 0, t0: 0, err: '' };
  let ov = null;
  try { Object.assign(st, JSON.parse(localStorage.getItem('mebel3d.photo') || '{}'), { running: false, res: null }); } catch { /* нет хранилища */ }
  const save = () => { try { localStorage.setItem('mebel3d.photo', JSON.stringify({ size: st.size, q: st.q })); } catch { /* нет хранилища */ } };

  function dims() {
    const cm = /^(\d+)x(\d+)$/.exec(st.size); if (cm) return { w: +cm[1], h: +cm[2] }; // свой размер (для проверок)
    if (st.size === '4k') return { w: 3840, h: 2160 };
    if (st.size === 'sq') return { w: 2000, h: 2000 };
    if (st.size === 'screen') { const h = current().host; const k = 1920 / Math.max(1, h.clientWidth); return { w: Math.round(h.clientWidth * k), h: Math.round(h.clientHeight * k) }; }
    return { w: 1920, h: 1080 };
  }
  const mmss = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function draw() {
    if (!ov) return;
    const el = (s) => ov.querySelector(s);
    el('.ph-opts').hidden = st.running;
    el('[data-ph="go"]').hidden = st.running;
    el('[data-ph="stop"]').hidden = !st.running;
    el('[data-ph="save"]').hidden = !st.res;
    el('.ph-bar').hidden = !st.running && !st.res;
    const pc = st.total ? Math.min(100, Math.round((st.n / st.total) * 100)) : 0;
    el('.ph-bar i').style.width = `${st.res ? 100 : pc}%`;
    const left = st.n > 2 ? ((Date.now() - st.t0) / st.n) * (st.total - st.n) : 0;
    el('.ph-st').textContent = st.err || (st.res ? `Готово: ${st.res.w} × ${st.res.h}, проходов ${st.res.samples}.`
      : st.running ? `Проход ${st.n} из ${st.total}${left ? ` · осталось ≈ ${mmss(left)}` : ''}. Можно остановить раньше — картинка сохранится как есть.` : '');
  }
  function close() { if (st.running) { st.stop = true; return; } ov?.remove(); ov = null; document.removeEventListener('keydown', onKey); }
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  async function go() {
    const { view, name } = current(), { w, h } = dims(), [, total] = PHOTO_QUALITY[st.q] || [0, +st.q || 64]; // число — своё количество проходов (для проверок)
    Object.assign(st, { running: true, stop: false, res: null, n: 0, total, t0: Date.now(), err: '' });
    draw();
    try {
      st.res = await view.photo({ w, h, samples: total, host: ov.querySelector('.ph-pic'), stop: () => st.stop, onProgress: (n) => { st.n = n; draw(); } });
      st.res.name = name;
      const pic = ov.querySelector('.ph-pic'); pic.innerHTML = `<img src="${st.res.url}" alt="">`;
    } catch (e) {
      st.err = `Не получилось: ${e.message || e}. Попробуйте размер поменьше.`;
    }
    st.running = false; draw();
    if (st.stop && !st.res) close();
  }

  function open() {
    if (ov) return;
    ov = document.createElement('div'); ov.className = 'ph-ov';
    ov.innerHTML = `<div class="ph-dlg" role="dialog" aria-modal="true" aria-label="Фото">
      <div class="ph-top"><h2>Фото</h2><span class="ph-sub">реалистичный расчёт света: отражения, мягкие тени, свет от стен. Работает без интернета.</span><button class="x" data-ph="close" aria-label="Закрыть">×</button></div>
      <div class="ph-pic"><p class="ph-hint">Картинка будет из того же ракурса, что сейчас в 3D. Поверните вид как нужно, потом нажмите «Начать».</p></div>
      <div class="ph-bar" hidden><i></i></div><p class="ph-st" role="status"></p>
      <div class="ph-opts">
        <label>Размер<select data-ph-k="size">${Object.entries(PHOTO_SIZES).map(([k, v]) => `<option value="${k}" ${k === st.size ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label>Качество<select data-ph-k="q">${Object.entries(PHOTO_QUALITY).map(([k, [v]]) => `<option value="${k}" ${k === st.q ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      </div>
      <div class="ph-acts"><button class="pri" data-ph="go">Начать</button><button data-ph="stop" hidden>Остановить</button>
        <button class="pri" data-ph="save" hidden>Сохранить PNG</button><button data-ph="close">Закрыть</button></div></div>`;
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', (e) => {
      const a = e.target.closest('[data-ph]')?.dataset.ph;
      if (a === 'close') close();
      if (a === 'go') go();
      if (a === 'stop') st.stop = true;
      if (a === 'save' && st.res) fetch(st.res.url).then((r) => r.blob()).then((b) => download(`${st.res.name}_фото_${st.res.w}x${st.res.h}.png`, b));
    });
    ov.addEventListener('change', (e) => { const k = e.target.dataset.phK; if (k) { st[k] = e.target.value; save(); } });
    draw();
  }
  return { open, close };
}
