// Планшет и сенсорный экран: крупные кнопки, жесты, перо.
//  · щипок и сдвиг двумя пальцами в чертежах (в 3D это умеет сама камера);
//  · касание двумя пальцами — отменить, тремя — вернуть;
//  · долгое касание в 3D — добавить к выделению (как Ctrl + щелчок);
//  · когда работает перо, палец чертёж только двигает, а ладонь не рисует.
export const TKEY = 'mebel3d.touch';
const TAP = 320, HOLD = 480, SLOP = 12;

// ---------- чистая часть (test/touch.test.mjs) ----------
// seq = { max — сколько пальцев было сразу, far — наибольший сдвиг, ms — от первого касания до последнего отрыва }
export const tapKind = ({ max, far, ms }) => (ms > TAP || far > SLOP ? null : max === 2 ? 'undo' : max === 3 ? 'redo' : null);
// два пальца: было [[x,y],[x,y]] → стало; масштаб, середина и её сдвиг
export function pinch(a, b) {
  const mid = (q) => [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], len = (q) => Math.max(1, Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1])), m0 = mid(a), m1 = mid(b);
  return { k: len(b) / len(a), at: m1, from: m0, dx: m1[0] - m0[0], dy: m1[1] - m0[1] };
}
export const readTouch = () => { try { const o = JSON.parse(localStorage.getItem(TKEY)) || {}; return { big: ['on', 'off'].includes(o.big) ? o.big : 'auto', pen: o.pen !== false }; } catch { return { big: 'auto', pen: true }; } };

const S = { pts: new Map(), max: 0, far: 0, t0: 0, long: false, pin: null, pen: false, penDown: false, set: null, block: new Set() };
// для 3D: касание несколькими пальцами — не щелчок; долгое касание — «добавить»
export const manyFingers = (e) => e.pointerType === 'touch' && S.max > 1;
export const longTouch = (e) => e.pointerType === 'touch' && S.long;

export function applyTouch() {
  S.set = readTouch();
  document.body.classList.toggle('touch', S.set.big === 'on' || (S.set.big === 'auto' && matchMedia('(pointer: coarse)').matches));
}
export function saveTouch(o) { try { localStorage.setItem(TKEY, JSON.stringify({ ...readTouch(), ...o })); } catch { /* нет хранилища */ } if (o.pen === false) S.pen = false; applyTouch(); }

// 2D-редакторы: где палец рисует; из них — где есть сдвиг вида
const DRAW = '.dz-svg,.pu-svg,.draw-svg,.je-svg,.sk-stage canvas,.pr-stage', PAN = '.pu-svg,.sk-stage canvas,.pr-stage', STEP = '.df-svg', V3 = '#view canvas,.r3d canvas';
const ptr = (type, id, x, y, o = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...o });

export function startTouch({ undo, redo, note }) {
  applyTouch(); matchMedia('(pointer: coarse)').addEventListener?.('change', applyTouch);
  let hold = 0, ring = null, acc = 1;
  const cancelHold = () => { clearTimeout(hold); ring?.remove(); ring = null; };
  const pan = (el, id, x0, y0, x1, y1) => { const o = { button: 1, buttons: 4 }; el.dispatchEvent(ptr('pointerdown', id, x0, y0, o)); el.dispatchEvent(ptr('pointermove', id, x1, y1, { ...o, button: -1 })); el.dispatchEvent(ptr('pointerup', id, x1, y1, { button: 1 })); };
  const zoom = (el, x, y, k) => {
    if (el.matches(STEP)) { acc *= k; if (acc > 0.82 && acc < 1.22) return; k = acc; acc = 1; }
    el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY: -Math.log(k) / 0.0015 }));
  };
  const stop = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };

  addEventListener('pointerdown', (e) => {
    if (!e.isTrusted) return;
    const el = e.target.closest?.(DRAW), d3 = e.target.closest?.(V3);
    if (e.pointerType === 'pen') { S.penDown = true; if (S.set.pen && !S.pen && el) { S.pen = true; note('Перо найдено: оно рисует, а палец двигает чертёж.'); } return; }
    if (e.pointerType !== 'touch') return;
    if (S.penDown && (el || d3)) { S.block.add(e.pointerId); stop(e); return; } // ладонь на экране
    if (!S.pts.size) { S.max = 0; S.far = 0; S.t0 = e.timeStamp; S.long = false; S.pin = null; S.area = !!(el || d3); acc = 1; }
    S.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, el, t: e.target }); S.max = Math.max(S.max, S.pts.size);
    cancelHold();
    if (S.pts.size === 1 && d3) hold = setTimeout(() => { S.long = true; navigator.vibrate?.(12); ring = document.createElement('i'); ring.className = 'hold-ring'; ring.style.left = `${e.clientX}px`; ring.style.top = `${e.clientY}px`; document.body.appendChild(ring); }, HOLD);
    if (!el) return;
    if (S.pts.size === 1 && S.pen) { S.pin = { el: el.matches(PAN) ? el : null }; stop(e); return; }
    if (S.pts.size >= 2) {
      // первый палец ещё не потянул — отпускаем его на месте, и дальше это щипок; уже тянет — второй палец не мешает
      const a = [...S.pts.values()][0];
      if (!S.pin && S.far <= SLOP && a.el) { a.t.dispatchEvent(ptr('pointerup', [...S.pts.keys()][0], a.x0, a.y0)); S.pin = { el: a.el }; }
      stop(e);
    }
  }, { capture: true, passive: false });

  addEventListener('pointermove', (e) => {
    if (!e.isTrusted || e.pointerType !== 'touch') return;
    if (S.block.has(e.pointerId)) { stop(e); return; }
    const p = S.pts.get(e.pointerId); if (!p) return;
    const old = [...S.pts.values()].slice(0, 2).map((q) => [q.x, q.y]), px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY;
    S.far = Math.max(S.far, Math.hypot(p.x - p.x0, p.y - p.y0)); if (S.far > SLOP && !S.long) cancelHold();
    if (!S.pin) return;
    stop(e); const el = S.pin.el, ids = [...S.pts.keys()]; if (!el?.isConnected || S.far <= SLOP) return;
    if (S.pts.size === 1) { if (el.matches(PAN)) pan(el, ids[0], px, py, p.x, p.y); return; }
    if (!ids.slice(0, 2).includes(e.pointerId)) return;
    const q = pinch(old, [...S.pts.values()].slice(0, 2).map((v) => [v.x, v.y]));
    if (el.matches(PAN)) pan(el, ids[0], q.from[0], q.from[1], q.at[0], q.at[1]);
    if (Math.abs(q.k - 1) > 0.001) zoom(el, q.at[0], q.at[1], q.k);
  }, { capture: true, passive: false });

  const up = (e) => {
    if (!e.isTrusted) return;
    if (e.pointerType === 'pen') { S.penDown = false; return; }
    if (e.pointerType !== 'touch') return;
    if (S.block.delete(e.pointerId)) { stop(e); return; }
    if (!S.pts.has(e.pointerId)) return;
    S.pts.delete(e.pointerId); if (S.pin) stop(e); cancelHold();
    if (S.pts.size) return;
    S.pin = null;
    const k = e.type === 'pointerup' && S.area && tapKind({ max: S.max, far: S.far, ms: e.timeStamp - S.t0 });
    if (k) setTimeout(() => (k === 'undo' ? undo() : redo()), 0);
  };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
