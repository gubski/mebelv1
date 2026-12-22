// Окно «Из эскиза»: загрузка картинки или PDF, рамка вокруг вида спереди, размеры, поиск линий, правка, создание модели.
// Всё работает в браузере, без интернета.

import { PRODUCTS, BASES, productOptions } from './model.js';
import { binarize, frameStroke, detectVerticals, detectHorizontals, toModel } from './sketch.js';

const MAX_SRC = 2400, MAX_DET = 1200;
const COLORS = { part: '#1f5fbf', leaf: '#e08a00', shelf: '#d23c3c', drawer: '#1d8a4a', plinth: '#8a5a2b', off: 'rgba(120,120,120,.45)' };
const NAMES = { part: 'перегородка', leaf: 'стык створок', shelf: 'полка', drawer: 'ящик', plinth: 'цоколь', off: 'не учитывать' };
const V_CYCLE = ['part', 'leaf', 'off'], H_CYCLE = ['shelf', 'drawer', 'plinth', 'off'];

let pdfjs = null;
export async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  const lib = await import('pdfjs-dist/legacy/build/pdf.min.js');
  const workerText = (await import('pdfjs-dist/legacy/build/pdf.worker.min.js')).default;
  pdfjs = lib.default || lib;
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' }));
  return pdfjs;
}

// Страница PDF → холст (для ИИ-помощника: план квартиры в PDF)
export async function pdfPageCanvas(file, n = 1, max = MAX_SRC) {
  const lib = await loadPdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const page = await pdf.getPage(Math.min(n, pdf.numPages));
  const vp1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: max / Math.max(vp1.width, vp1.height) });
  const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
  return { canvas: c, pages: pdf.numPages };
}

export function createSketchUI({ current, onBuild, onAi }) {
  const root = document.createElement('div');
  root.className = 'sk';
  root.hidden = true;
  root.innerHTML = `
  <aside class="sk-side">
    <div class="sk-head"><button class="back" data-a="back">← Назад</button><h2>Модель из эскиза</h2></div>
    <section data-step="1"><h3>1. Чертёж</h3>
      <button class="pri" data-a="file">Выбрать картинку или PDF…</button>
      <p class="hint">или вставьте снимок экрана: <b>Ctrl+V</b></p>
      <label class="sk-page" hidden>Страница PDF <select data-k="page"></select></label>
      <input type="file" accept="image/*,.pdf,application/pdf" hidden>
    </section>
    <section data-step="2"><h3>2. Вид спереди</h3>
      <p class="hint">Обведите мышью рамкой только вид спереди, по наружному контуру изделия. Колесо — масштаб, правая кнопка — сдвиг.</p>
      <button data-a="all">Весь лист</button>
    </section>
    <section data-step="3"><h3>3. Размеры, мм</h3>
      <label>Изделие <select data-k="kind">${productOptions('wardrobe', 'cabinet')}</select></label>
      <div class="sk-dims">
        <label>Ширина <input data-k="W" type="number" min="200" max="5000"></label>
        <label>Высота <input data-k="H" type="number" min="200" max="3000"></label>
        <label>Глубина <input data-k="D" type="number" min="150" max="1200"></label>
      </div>
      <label>Основание <select data-k="base"><option value="auto">Определить по чертежу</option>${Object.entries(BASES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    </section>
    <section data-step="4"><h3>4. Проверьте линии</h3>
      <ul class="sk-legend">${Object.entries(NAMES).map(([k, v]) => `<li><i style="background:${COLORS[k]}"></i>${v}</li>`).join('')}</ul>
      <p class="hint">Щелчок по линии меняет её тип. Двойной щелчок — добавить полку, с Shift — перегородку.</p>
      <details class="more"><summary>Тонкая настройка</summary><div class="more-in">
        <label>Чувствительность <input data-k="sens" type="range" min="0" max="100" value="50"></label>
        <button data-a="detect">Найти линии заново</button>
      </div></details>
    </section>
    <div class="sk-act"><p class="sk-stat" role="status"></p><div><button data-a="close">Отмена</button><button class="pri" data-a="build" disabled>Создать модель</button></div>
      ${onAi ? '<button class="ghost sk-ai" data-a="ai" disabled title="Отправить эскиз ИИ-помощнику (Claude, ваш ключ): он сам поймёт секции, ящики и двери">Не получается? Через ИИ (онлайн)…</button>' : ''}</div>
  </aside>
  <div class="sk-stage"><canvas></canvas><p class="sk-empty">Перетащите сюда чертёж, эскиз, фото или PDF<br>или нажмите «Выбрать картинку или PDF…» слева</p></div>`;
  document.body.append(root);

  const $ = (s) => root.querySelector(s);
  const cv = $('canvas'), ctx = cv.getContext('2d'), fileIn = $('input[type=file]');
  const field = (k) => $(`[data-k="${k}"]`);
  const S = { img: null, crop: null, v: [], h: [], det: null, pdf: null, scale: 1, ox: 0, oy: 0, mode: 'crop' };

  // --- вид: масштаб и сдвиг ---
  const toImg = (sx, sy) => [(sx - S.ox) / S.scale, (sy - S.oy) / S.scale];
  const toScr = (x, y) => [x * S.scale + S.ox, y * S.scale + S.oy];
  function fit() {
    if (!S.img) return;
    const r = cv.getBoundingClientRect();
    S.scale = Math.min(r.width / S.img.width, r.height / S.img.height) * 0.95;
    S.ox = (r.width - S.img.width * S.scale) / 2; S.oy = (r.height - S.img.height * S.scale) / 2;
  }
  function draw() {
    const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = r.width * dpr; cv.height = r.height * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    $('.sk-empty').hidden = !!S.img;
    if (!S.img) return;
    ctx.save(); ctx.translate(S.ox, S.oy); ctx.scale(S.scale, S.scale);
    ctx.drawImage(S.img, 0, 0);
    ctx.restore();
    if (S.crop) {
      const [x0, y0] = toScr(S.crop.x, S.crop.y), [x1, y1] = toScr(S.crop.x + S.crop.w, S.crop.y + S.crop.h);
      ctx.fillStyle = 'rgba(20,25,35,.35)';
      ctx.beginPath(); ctx.rect(0, 0, r.width, r.height); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.fill('evenodd');
      ctx.strokeStyle = '#1f5fbf'; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = '#1f5fbf';
      for (const [hx, hy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) ctx.fillRect(hx - 5, hy - 5, 10, 10);
      for (const l of S.v) {
        const [x, ya] = toScr(l.x, S.crop.y), [, yb] = toScr(l.x, S.crop.y + S.crop.h);
        line(x, ya, x, yb, l.type);
      }
      for (const l of S.h) {
        const [xa, y] = toScr(l.x0, l.y), [xb] = toScr(l.x1, l.y);
        line(xa, y, xb, y, l.type);
      }
    }
  }
  function line(x0, y0, x1, y1, type) {
    ctx.strokeStyle = COLORS[type]; ctx.lineWidth = type === 'off' ? 2 : 3.5;
    ctx.setLineDash(type === 'leaf' ? [10, 6] : type === 'off' ? [4, 6] : []);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }

  // --- загрузка ---
  async function setImage(source) {
    const k = Math.min(1, MAX_SRC / Math.max(source.width, source.height));
    const c = document.createElement('canvas');
    c.width = Math.round(source.width * k); c.height = Math.round(source.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(source, 0, 0, c.width, c.height);
    S.img = c; S.crop = null; S.v = []; S.h = []; S.det = null;
    fit(); update(); draw();
  }
  async function renderPdfPage(n) {
    const page = await S.pdf.getPage(n);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: MAX_SRC / Math.max(vp1.width, vp1.height) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
    await setImage(c);
  }
  async function loadFile(f) {
    stat('Загрузка…');
    try {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        const lib = await loadPdfjs();
        S.pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise;
        const sel = field('page');
        sel.innerHTML = Array.from({ length: S.pdf.numPages }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
        $('.sk-page').hidden = S.pdf.numPages < 2;
        await renderPdfPage(1);
      } else {
        S.pdf = null; $('.sk-page').hidden = true;
        await setImage(await createImageBitmap(f));
      }
      stat('Обведите рамкой вид спереди.');
    } catch (e) { stat(`Не удалось открыть файл: ${e.message}`); }
  }

  // --- поиск линий ---
  function dims() {
    const n = (k) => Math.max(1, +field(k).value || 0);
    return { W: n('W'), H: n('H'), D: n('D'), kind: field('kind').value, base: field('base').value };
  }
  function sens() { return +field('sens').value / 100; }
  function detect() {
    if (!S.img || !S.crop) return stat('Сначала обведите вид спереди рамкой.');
    const { crop } = S;
    const k = Math.min(1, MAX_DET / Math.max(crop.w, crop.h));
    const w = Math.max(8, Math.round(crop.w * k)), h = Math.max(8, Math.round(crop.h * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(S.img, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    const bin = binarize(g.getImageData(0, 0, w, h).data, w, h);
    const ref = frameStroke(bin, w, { x: 0, y: 0, w, h });
    S.det = { bin, w, h, k, ref };
    const sv = 0.75 - sens() * 0.5; // 0 → 0.75 (строго), 1 → 0.25 (всё подряд)
    S.v = detectVerticals(bin, w, { x: 0, y: 0, w, h }, sv, ref).map((l) => ({ ...l, x: crop.x + l.x / k }));
    redetectH();
  }
  function redetectH() {
    if (!S.det) return;
    const { bin, w, h, k, ref } = S.det, { crop } = S;
    const vs = S.v.filter((l) => l.type === 'part').map((l) => ({ ...l, x: (l.x - crop.x) * k }));
    const mmPerPx = dims().H / h;
    const sh = 0.8 - sens() * 0.5;
    S.h = detectHorizontals(bin, w, { x: 0, y: 0, w, h }, vs, mmPerPx, sh, ref)
      .map((l) => ({ ...l, y: crop.y + l.y / k, x0: crop.x + (l.x0) / k, x1: crop.x + l.x1 / k }));
    update(); draw();
  }
  function sections() {
    const xs = [S.crop.x, ...S.v.filter((l) => l.type === 'part').map((l) => l.x).sort((a, b) => a - b), S.crop.x + S.crop.w];
    return xs.slice(0, -1).map((x, i) => [x, xs[i + 1]]);
  }
  // После ручной правки перегородок полки переносятся в новые секции, типы угадываются заново только у новых линий.
  function resection() {
    const secs = sections();
    S.h = S.h.flatMap((l) => {
      const out = [];
      secs.forEach(([a, b], i) => { if (Math.min(b, l.x1) - Math.max(a, l.x0) > (b - a) * 0.5) out.push({ ...l, sec: i, x0: a, x1: b }); });
      return out.length ? out : [l];
    });
    const seen = new Set();
    S.h = S.h.filter((l) => { const key = `${l.sec}:${Math.round(l.y / 4)}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  function update() {
    const ready = !!(S.img && S.crop);
    const reached = !S.img ? 1 : !S.crop ? 2 : !(S.v.length || S.h.length) ? 3 : 4;
    root.querySelectorAll('[data-step]').forEach((el) => { const n = +el.dataset.step; el.hidden = n > reached; el.classList.toggle('done', n < reached && n < 3); });
    $('[data-a="build"]').disabled = !ready;
    $('[data-a="detect"]').disabled = !ready;
    const ai = $('[data-a="ai"]'); if (ai) ai.disabled = !S.img;
    if (S.v.length || S.h.length) {
      const cnt = (arr, t) => arr.filter((l) => l.type === t).length;
      stat(`Найдено: перегородок ${cnt(S.v, 'part')}, стыков створок ${cnt(S.v, 'leaf')}, полок ${cnt(S.h, 'shelf')}, линий ящиков ${cnt(S.h, 'drawer')}${cnt(S.h, 'plinth') ? ', есть цоколь' : ''}.`);
    }
  }
  function stat(t) { $('.sk-stat').textContent = t; }

  // --- мышь ---
  let drag = null;
  function hitLine(sx, sy) {
    if (!S.crop) return null;
    let best = null, bd = 7;
    for (const l of S.v) {
      const [x, ya] = toScr(l.x, S.crop.y), [, yb] = toScr(l.x, S.crop.y + S.crop.h);
      const d = Math.abs(sx - x);
      if (d < bd && sy >= ya && sy <= yb) { bd = d; best = l; }
    }
    for (const l of S.h) {
      const [xa, y] = toScr(l.x0, l.y), [xb] = toScr(l.x1, l.y);
      const d = Math.abs(sy - y);
      if (d < bd && sx >= xa && sx <= xb) { bd = d; best = l; }
    }
    return best;
  }
  function hitHandle(sx, sy) {
    if (!S.crop) return null;
    const [x0, y0] = toScr(S.crop.x, S.crop.y), [x1, y1] = toScr(S.crop.x + S.crop.w, S.crop.y + S.crop.h);
    const near = (a, b) => Math.abs(a - b) < 9;
    const hx = near(sx, x0) ? 'l' : near(sx, x1) ? 'r' : '', hy = near(sy, y0) ? 't' : near(sy, y1) ? 'b' : '';
    const inX = sx > x0 - 9 && sx < x1 + 9, inY = sy > y0 - 9 && sy < y1 + 9;
    if ((hx && inY) || (hy && inX)) return { hx: inY ? hx : '', hy: inX ? hy : '' };
    return null;
  }
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (!S.img) return;
    cv.setPointerCapture(e.pointerId);
    const [sx, sy] = pos(e);
    if (e.button === 1 || e.button === 2) { drag = { kind: 'pan', sx, sy, ox: S.ox, oy: S.oy }; return; }
    const ln = hitLine(sx, sy);
    if (ln) { drag = { kind: 'click', line: ln, sx, sy }; return; }
    const hd = hitHandle(sx, sy);
    if (hd) { drag = { kind: 'edge', ...hd, start: { ...S.crop } }; return; }
    const [ix, iy] = toImg(sx, sy);
    drag = { kind: 'new', ix, iy, moved: false };
  });
  cv.addEventListener('pointermove', (e) => {
    const [sx, sy] = pos(e);
    if (!drag) {
      const hd = hitLine(sx, sy) ? null : hitHandle(sx, sy);
      cv.style.cursor = hitLine(sx, sy) ? 'pointer' : hd ? (hd.hx && hd.hy ? 'move' : hd.hx ? 'ew-resize' : 'ns-resize') : 'crosshair';
      return;
    }
    if (drag.kind === 'pan') { S.ox = drag.ox + sx - drag.sx; S.oy = drag.oy + sy - drag.sy; draw(); return; }
    const [ix, iy] = toImg(sx, sy);
    const cx = Math.max(0, Math.min(S.img.width, ix)), cy = Math.max(0, Math.min(S.img.height, iy));
    if (drag.kind === 'new') {
      if (Math.abs(cx - drag.ix) * S.scale < 6 && Math.abs(cy - drag.iy) * S.scale < 6) return;
      drag.moved = true;
      S.crop = { x: Math.min(drag.ix, cx), y: Math.min(drag.iy, cy), w: Math.abs(cx - drag.ix), h: Math.abs(cy - drag.iy) };
      S.v = []; S.h = []; S.det = null; draw();
    }
    if (drag.kind === 'edge') {
      const s = drag.start; let x0 = s.x, y0 = s.y, x1 = s.x + s.w, y1 = s.y + s.h;
      if (drag.hx === 'l') x0 = Math.min(cx, x1 - 10); if (drag.hx === 'r') x1 = Math.max(cx, x0 + 10);
      if (drag.hy === 't') y0 = Math.min(cy, y1 - 10); if (drag.hy === 'b') y1 = Math.max(cy, y0 + 10);
      S.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; S.v = []; S.h = []; S.det = null; draw();
    }
  });
  cv.addEventListener('pointerup', () => {
    if (drag?.kind === 'click') {
      const l = drag.line, cyc = 'x' in l && !('x0' in l) ? V_CYCLE : H_CYCLE;
      l.type = cyc[(cyc.indexOf(l.type) + 1) % cyc.length];
      if (cyc === V_CYCLE) resection();
      draw(); update();
    }
    if (drag && (drag.kind === 'new' || drag.kind === 'edge')) {
      if (S.crop && (S.crop.w < 20 || S.crop.h < 20)) S.crop = null;
      if (S.crop) detect();
      update();
    }
    drag = null;
  });
  cv.addEventListener('dblclick', (e) => {
    if (!S.crop) return;
    const [sx, sy] = pos(e);
    if (hitLine(sx, sy)) return;
    const [ix, iy] = toImg(sx, sy);
    if (ix <= S.crop.x || ix >= S.crop.x + S.crop.w || iy <= S.crop.y || iy >= S.crop.y + S.crop.h) return;
    if (e.shiftKey) { S.v.push({ x: ix, type: 'part', ratio: 1 }); resection(); }
    else {
      const secs = sections(), i = secs.findIndex(([a, b]) => ix > a && ix < b);
      S.h.push({ y: iy, sec: i, x0: secs[i][0], x1: secs[i][1], type: 'shelf', ratio: 1 });
    }
    update(); draw();
  });
  cv.addEventListener('wheel', (e) => {
    if (!S.img) return;
    e.preventDefault();
    const [sx, sy] = pos(e), f = Math.exp(-e.deltaY * 0.0015);
    const ns = Math.max(0.05, Math.min(20, S.scale * f));
    S.ox = sx - (sx - S.ox) * (ns / S.scale); S.oy = sy - (sy - S.oy) * (ns / S.scale); S.scale = ns;
    draw();
  }, { passive: false });

  // --- кнопки и поля ---
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'file') fileIn.click();
    if (a === 'close') close(true);
    if (a === 'back') back();
    if (a === 'all' && S.img) { S.crop = { x: 0, y: 0, w: S.img.width, h: S.img.height }; S.v = []; S.h = []; S.det = null; detect(); }
    if (a === 'detect') detect();
    if (a === 'ai' && S.img && onAi) {
      // в ИИ уходит обведённый вид (или весь лист), размеры — как введены
      const r = S.crop || { x: 0, y: 0, w: S.img.width, h: S.img.height }, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(r.w)); c.height = Math.max(1, Math.round(r.h));
      c.getContext('2d').drawImage(S.img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
      const d = dims(); close(); onAi(c, { W: d.W, H: d.H, D: d.D });
    }
    if (a === 'build') {
      const d = dims();
      if (!S.crop) return;
      try { onBuild(toModel(S.crop, S.v, S.h, { ...d, name: `${PRODUCTS[d.kind].name} по эскизу` })); close(); }
      catch (err) { stat(`Не получилось: ${err.message}`); }
    }
  });
  fileIn.addEventListener('change', () => { if (fileIn.files[0]) loadFile(fileIn.files[0]); fileIn.value = ''; });
  field('page').addEventListener('change', (e) => renderPdfPage(+e.target.value));
  field('sens').addEventListener('change', () => { if (S.det) detect(); });
  field('H').addEventListener('change', () => redetectH());
  field('base').addEventListener('change', () => update());
  field('kind').addEventListener('change', (e) => {
    const p = PRODUCTS[e.target.value];
    field('W').value = p.W; field('H').value = p.H; field('D').value = p.D;
  });
  const onPaste = (e) => {
    if (root.hidden) return;
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/') || i.type === 'application/pdf');
    if (item) { e.preventDefault(); loadFile(item.getAsFile()); }
  };
  const onKey = (e) => { if (!root.hidden && e.key === 'Escape') close(true); };
  const onResize = () => { if (!root.hidden) draw(); };
  document.addEventListener('paste', onPaste);
  document.addEventListener('keydown', onKey);
  addEventListener('resize', onResize);
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadFile(f); });

  // Назад: на шаг раньше; с первого шага — закрыть окно и вернуться туда, откуда пришли.
  function back() {
    if (S.crop) { S.crop = null; S.v = []; S.h = []; S.det = null; stat(''); }
    else if (S.img) { S.img = null; S.pdf = null; $('.sk-page').hidden = true; stat(''); }
    else return close(true);
    update(); draw();
  }
  let onBack = null;
  function open(opts = {}) {
    onBack = opts.onBack || null;
    const m = current();
    field('kind').value = PRODUCTS[m.kind]?.type === 'cabinet' ? m.kind : 'wardrobe';
    field('W').value = m.W; field('H').value = m.H; field('D').value = m.D;
    root.hidden = false;
    requestAnimationFrame(() => { if (S.img && !S.crop) fit(); draw(); });
    update();
  }
  function close(cancelled) { root.hidden = true; if (cancelled && onBack) onBack(); }
  return { open, close, loadFile, _state: S, _detect: detect };
}

