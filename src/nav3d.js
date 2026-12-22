// Удобное управление 3D: камера, которую нельзя «потерять», плавные виды, тачпад,
// подсветка того, что выберет щелчок, ручки с числами и кнопки рядом с выбранным.
import * as THREE from 'three';

export const NAVKEY = 'mebel3d.nav';
// ---------- чистые функции (test/nav3d.test.mjs) ----------
// угол камеры от вертикали, при котором она не уходит под пол
export function maxPolar(targetY, dist, floor = 0.04) {
  return Math.acos(Math.max(-1, Math.min(1, (floor - targetY) / Math.max(dist, 1e-6))));
}
// точка вращения не дальше, чем в полразмера за пределами изделия: box = [min, max] по осям
export function clampTarget(t, box, k = 0.5) {
  return t.map((v, i) => { const e = (box[1][i] - box[0][i]) * k + 0.2; return Math.max(box[0][i] - e, Math.min(box[1][i] + e, v)); });
}
// сдвиг мыши (px) → сдвиг вдоль оси (мм); ax — куда на экране идёт ось, px на 1 мм
export function alongScreen(dx, dy, ax) {
  const q = ax[0] * ax[0] + ax[1] * ax[1];
  return q < 1e-9 ? 0 : (dx * ax[0] + dy * ax[1]) / q;
}
// где поставить панель w×h рядом с прямоугольником r = [x0, y0, x1, y1]: сверху, иначе снизу, иначе у верхнего края
export function barPlace(r, w, h, view) {
  const { W, H, l = 96, t = 112, rt = 64, b = 84 } = view, gap = 14;
  const x = Math.max(l, Math.min(Math.max(l, W - rt - w), (r[0] + r[2]) / 2 - w / 2));
  const up = r[1] - gap - h, dn = r[3] + gap;
  return [Math.round(x), Math.round(up >= t ? Math.min(up, H - b - h) : dn + h <= H - b ? Math.max(t, dn) : t)];
}
// угол по кратчайшему пути
export const lerpAngle = (a, b, k) => a + ((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * k;

export const readNav = () => { try { return JSON.parse(localStorage.getItem(NAVKEY)) || {}; } catch { return {}; } };
export const saveNav = (o) => { const n = { ...readNav(), ...o }; try { localStorage.setItem(NAVKEY, JSON.stringify(n)); } catch { /* нет хранилища */ } dispatchEvent(new CustomEvent('mebel-nav')); return n; };

const ARR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>';

// box() → [[x,y,z],[x,y,z]] сцены; hit(e) → точка сцены под курсором или null
export function createNav3d({ host, dom, scene, camera, controls, S, box, hit, ortho = () => false, topOf = () => 112, onPad = () => {} }) {
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  controls.rotateSpeed = 0.75; controls.dampingFactor = 0.14; controls.zoomSpeed = 1.1;
  const ov = document.createElement('div'); ov.className = 'v3-ov no-pres'; host.appendChild(ov);
  const st = { under: false, fly: null, knobs: [], bar: null, on: true, ctrl: false, lastAim: 0 };
  const V = new THREE.Vector3();

  // ---------- камера ----------
  const dirOf = () => camera.getWorldDirection(new THREE.Vector3());
  // Точка вращения — на глубине того, на что смотрим: вид не «улетает» после приближения к углу.
  function aim(e) {
    if (ortho()) return;
    const d = dirOf(), p = hit(e), b = box(), c = p || (b && new THREE.Vector3((b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2));
    if (!c) return;
    const q = c.clone().sub(camera.position).dot(d); if (q < 0.15) return;
    controls.target.copy(camera.position).addScaledVector(d, q);
  }
  let busy = false;
  function guard() {
    if (busy || st.fly) return; const b = box(); if (!b) return;
    const k = ortho() ? 60 : 1, size = Math.hypot(...b[1].map((v, i) => v - b[0][i]));
    controls.minDistance = 0.12 * k; controls.maxDistance = Math.max(3, size * 4.5) * k;
    const t = controls.target, n = clampTarget([t.x, t.y, t.z], b);
    if (Math.abs(n[0] - t.x) + Math.abs(n[1] - t.y) + Math.abs(n[2] - t.z) > 1e-4) { V.set(n[0] - t.x, n[1] - t.y, n[2] - t.z); busy = true; t.add(V); camera.position.add(V); busy = false; }
    controls.maxPolarAngle = st.under ? Math.PI : Math.max(0.2, maxPolar(t.y, camera.position.distanceTo(t), 0.04));
  }
  controls.addEventListener('change', guard);
  // плавный переход: fn мгновенно ставит новый вид, мы проезжаем до него за треть секунды
  function smooth(fn) {
    const p0 = camera.position.clone().sub(controls.target), t0 = controls.target.clone(); st.fly = null; busy = true; controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; controls.maxDistance = Infinity;
    try { fn(); } finally { busy = false; }
    if (document.hidden || matchMedia?.('(prefers-reduced-motion: reduce)').matches) { guard(); return; }
    const t1 = controls.target.clone(), p1 = camera.position.clone().sub(t1), a = new THREE.Spherical().setFromVector3(p0), b = new THREE.Spherical().setFromVector3(p1);
    if (a.phi < 0.02) a.theta = b.theta;
    if (b.phi < 0.02) b.theta = 0;
    st.fly = { a, b, t0, t1, s: performance.now(), at: camera.position.clone() };
    camera.position.copy(t0).add(p0); controls.target.copy(t0);
  }
  function tick() {
    const f = st.fly; if (!f) return;
    const k = Math.min(1, (performance.now() - f.s) / 320), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    controls.target.lerpVectors(f.t0, f.t1, e);
    if (k >= 1) { camera.position.copy(f.at); st.fly = null; return; }
    camera.position.copy(controls.target).add(V.setFromSpherical(new THREE.Spherical(f.a.radius * (f.b.radius / f.a.radius) ** e, f.a.phi + (f.b.phi - f.a.phi) * e, lerpAngle(f.a.theta, f.b.theta, e))));
    camera.lookAt(controls.target);
  }
  const land = () => { const f = st.fly; if (!f) return; st.fly = null; };
  host.addEventListener('pointerdown', (e) => { if (e.target !== dom) return; land(); if (controls.enabled) aim(e); }, true);
  // ---------- колесо и тачпад ----------
  addEventListener('keydown', (e) => { if (e.key === 'Control') st.ctrl = true; }); addEventListener('keyup', (e) => { if (e.key === 'Control') st.ctrl = false; }); addEventListener('blur', () => { st.ctrl = false; });
  function pan(dx, dy) {
    const k = (2 * camera.position.distanceTo(controls.target) * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, dom.clientHeight);
    V.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(dx * k).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), -dy * k);
    camera.position.add(V); controls.target.add(V); controls.update();
  }
  host.addEventListener('wheel', (e) => {
    if (e.target !== dom) return; land();
    const now = performance.now(); if (now - st.lastAim > 180) aim(e); st.lastAim = now;
    // щипок приходит как «колесо с Ctrl», хотя клавишу никто не держит, — значит, это тачпад
    if (e.ctrlKey && !st.ctrl && !readNav().dev) { saveNav({ dev: 'pad' }); onPad(); }
    if (e.ctrlKey || e.metaKey || readNav().dev !== 'pad') return;
    e.preventDefault(); e.stopPropagation(); pan(e.deltaX, e.deltaY);
  }, { capture: true, passive: false });

  // ---------- подсветка под курсором ----------
  const hovG = new THREE.Group(); scene.add(hovG);
  const hovLine = new THREE.LineBasicMaterial({ color: '#d0803a', depthTest: false, transparent: true }), hovFill = new THREE.MeshBasicMaterial({ color: '#d0803a', transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const unit = new THREE.BoxGeometry(1, 1, 1), unitE = new THREE.EdgesGeometry(unit);
  const chip = document.createElement('div'); chip.className = 'v3-chip'; chip.hidden = true; ov.appendChild(chip);
  // frames: [{ min, max (Vector3), mx (Matrix4) }]
  function frames(list, g = hovG, fill = true) {
    g.clear();
    for (const f of list || []) {
      const c = f.min.clone().add(f.max).multiplyScalar(0.5), s = f.max.clone().sub(f.min).addScalar(0.003), mx = new THREE.Matrix4().multiplyMatrices(f.mx, new THREE.Matrix4().compose(c, new THREE.Quaternion(), s));
      for (const o of [new THREE.LineSegments(unitE, hovLine), fill && new THREE.Mesh(unit, hovFill)]) if (o) { o.matrixAutoUpdate = false; o.matrix.copy(mx); o.renderOrder = 14; o.raycast = () => {}; g.add(o); }
    }
  }
  function hover(list, text, e) {
    frames(list); chip.hidden = !text;
    if (text) { const r = host.getBoundingClientRect(); if (chip.dataset.t !== text) { chip.dataset.t = text; chip.textContent = text; } chip.style.transform = `translate(${Math.round(Math.min(e.clientX - r.left + 16, r.width - chip.offsetWidth - 8))}px,${Math.round(Math.min(e.clientY - r.top + 18, r.height - chip.offsetHeight - 8))}px)`; }
  }

  // ---------- ручки ----------
  // k = { id, at (Vector3 сцены), axis 0|1|2, text, title, live(d, alt) → { text, frames } , done(d, alt), click(x, y) }
  const liveG = new THREE.Group(); scene.add(liveG);
  const proj = (v) => { const w = V.copy(v).project(camera); return [((w.x + 1) / 2) * host.clientWidth, ((1 - w.y) / 2) * host.clientHeight, w.z]; };
  const axisPx = (at, i) => { const s = Math.max(0.02, camera.position.distanceTo(at) * 0.02), a = proj(at), n = at.clone(); n.setComponent(i, n.getComponent(i) + s); const b = proj(n), q = s / S; return [(b[0] - a[0]) / q, (b[1] - a[1]) / q]; };
  let kd = null;
  function setKnobs(list) {
    if (kd) return;
    st.knobs.forEach((k) => k.el.remove());
    st.knobs = (list || []).map((k) => {
      const el = document.createElement('button'); el.type = 'button'; el.className = 'v3-knob'; el.dataset.knob = k.id; el.title = k.title || ''; el.setAttribute('aria-label', k.title || k.text);
      el.innerHTML = `${ARR}<span></span>`; el.querySelector('span').textContent = k.text; ov.appendChild(el);
      const q = { ...k, el };
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); land(); el.setPointerCapture(e.pointerId);
        kd = { k: q, x: e.clientX, y: e.clientY, ax: axisPx(q.at, q.axis), d: 0, moved: false }; el.classList.add('on'); controls.enabled = false;
      });
      el.addEventListener('pointermove', (e) => {
        if (kd?.k !== q) return;
        if (!kd.moved && Math.hypot(e.clientX - kd.x, e.clientY - kd.y) < 4) return;
        kd.moved = true; kd.alt = e.altKey; kd.raw = alongScreen(e.clientX - kd.x, e.clientY - kd.y, kd.ax);
        const r = q.live(kd.raw, e.altKey); if (!r) return;
        kd.d = r.d; kd.off = r.d; el.querySelector('span').textContent = r.text; frames(r.frames, liveG, false);
      });
      const end = (ok) => (e) => {
        if (kd?.k !== q) return; const z = kd; kd = null; el.classList.remove('on'); controls.enabled = true; frames(null, liveG);
        if (!ok || !z.moved) { el.querySelector('span').textContent = q.text; q.cancel?.(); }
        if (ok && z.moved) q.done(z.d, z.alt); else if (ok) q.click?.(e.clientX, e.clientY);
      };
      el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
      return q;
    });
    place();
  }
  const cancelKnob = () => { if (!kd) return false; const k = kd.k; kd = null; k.el.classList.remove('on'); controls.enabled = true; frames(null, liveG); k.el.querySelector('span').textContent = k.text; k.cancel?.(); return true; };
  // el — готовая панель (HTML), pts() — точки сцены, рядом с которыми ей стоять
  function setBar(el, pts) { if (st.bar && st.bar.el !== el) { st.bar.el.style.left = st.bar.el.style.top = ''; } st.bar = el ? { el, pts, w: 0, h: 0 } : null; if (el) place(); }

  function place() {
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    ov.hidden = !st.on; if (!st.on) return;
    camera.updateMatrixWorld();
    const top = topOf();
    for (const k of st.knobs) {
      const a = axisPx(k.at, k.axis), p = proj(k.at), px = Math.hypot(...a), full = (H / (2 * camera.position.distanceTo(k.at) * Math.tan((camera.fov * Math.PI) / 360))) * S;
      const w = k.el.offsetWidth / 2, far = p[0] < -60 || p[0] > W + 60 || p[1] < -60 || p[1] > H + 60, vis = p[2] < 1 && !far && px > full * 0.22; // ось смотрит прямо на нас — тянуть нечем
      k.el.style.visibility = vis || kd?.k === k ? '' : 'hidden';
      const q = kd?.k === k && kd.moved ? [p[0] + kd.ax[0] * kd.off, p[1] + kd.ax[1] * kd.off] : p;
      q[0] = Math.max((W > 700 ? 98 : 8) + w, Math.min(W - (W > 700 ? 62 : 8) - w, q[0])); q[1] = Math.max(top + 18, Math.min(H - 92, q[1])); // не под панелями
      k.el.style.transform = `translate(${Math.round(q[0])}px,${Math.round(q[1])}px) translate(-50%,-50%)`;
      k.el.style.setProperty('--a', `${Math.round((Math.atan2(a[1], a[0]) * 180) / Math.PI)}deg`);
    }
    const b = st.bar;
    if (b && !b.el.hidden) {
      const ps = b.pts(); if (!ps.length) return;
      const q = ps.map(proj), r = [Math.min(...q.map((v) => v[0])), Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[0])), Math.max(...q.map((v) => v[1]))];
      const kn = st.knobs.length ? 26 : 0; // не накрыть ручку выбранной полки
      const [x, y] = barPlace([r[0], r[1] - kn, r[2], r[3] + kn], b.el.offsetWidth, b.el.offsetHeight, { W, H, t: top });
      if (b.x !== x || b.y !== y) { b.x = x; b.y = y; b.el.style.left = `${x}px`; b.el.style.top = `${y}px`; }
    }
  }
  return { st, ov, smooth, tick, place, land, hover, setKnobs, setBar, cancelKnob, guard, dragging: () => !!kd,
    show(on) { st.on = on; hovG.visible = liveG.visible = on; ov.hidden = !on; }, under(v) { st.under = v; } };
}
