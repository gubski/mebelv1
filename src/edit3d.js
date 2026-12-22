// Правка мышью прямо в 3D: сдвиг, поворот, размер за сторону, зеркало, рамка, измерения, панель в проём, сверление.
// Здесь только жесты, прилипание и подсказки; сами изменения модели делает partops.js через onEdit(...) — одним шагом отмены.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { snapDelta, bounds, measure } from './partops.js';
import { acrossOf, guideBoxes } from './guides.js';

const AX = 'xyz', NAME = ['X', 'Y', 'Z'], COL = ['#c0504d', '#5c8a4a', '#4a78b0'];
const f1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');

export function createEdit3d({ host, renderer, scene, camera, controls, S, tip, get, onEdit = () => {}, onPick = () => {}, onLive = () => {}, panelAt = () => null, own = () => false }) {
  const st = { tool: 'sel', keys: [], snap: true, grid: 0, pivot: null, pickPivot: false, mirror: { axis: 0, at: 0, copy: true }, pts: [], hidden: new Set() };
  const G = new THREE.Group(), hintG = new THREE.Group(), guideG = new THREE.Group(); scene.add(G, hintG, guideG);
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), dom = renderer.domElement;
  let drag = null, ghost = null;
  // координаты: модель (мм) ↔ сцена (м)
  const V = (p) => { const { m } = get(); return new THREE.Vector3((p[0] - m.W / 2) * S, p[1] * S, (p[2] - m.D / 2) * S); };
  const mm = (v) => { const { m } = get(); return [v.x / S + m.W / 2, v.y / S, v.z / S + m.D / 2]; };
  const active = () => { const g = get(); return !!g.m && !g.room && !g.holo; };
  const unitOf = (k) => get().units.find((u) => u.p.key === k && u.p.box);
  const boxOf = (k) => unitOf(k)?.p.box;
  const boxes = () => st.keys.map(boxOf).filter(Boolean);
  const others = () => get().units.filter((u) => u.p.box && u.p.key && !st.keys.includes(u.p.key) && !u.p.key.startsWith('extra') && !st.hidden.has(u.p.key)).map((u) => u.p.box);
  const setRay = (e) => {
    const r = dom.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
  };
  const mmPx = (at) => (2 * camera.position.distanceTo(at) * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, dom.clientHeight) / S;
  const showTip = (e, text) => { const r = dom.getBoundingClientRect(); tip.hidden = !text; tip.textContent = text || ''; if (e) { tip.style.left = `${e.clientX - r.left + 16}px`; tip.style.top = `${e.clientY - r.top + 16}px`; } };
  const wipe = (g) => { for (const o of [...g.children]) { g.remove(o); o.traverse?.((q) => { q.geometry?.dispose(); if (q.material && !q.userData.keep) q.material.dispose(); }); } };
  const line = (pts, color, w = 1) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, linewidth: w })); l.renderOrder = 20; return l; };
  const wire = (b, color) => { const g = new THREE.BoxGeometry(b[3] * S, b[4] * S, b[5] * S), l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })); g.dispose(); l.position.copy(V([b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2])); l.renderOrder = 20; return l; };
  const dot = (p, color, r = 5) => { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })); s.position.copy(V(p)); s.renderOrder = 22; s.userData.px = r; return s; };

  // ---------- стрелки и кольца ----------
  const tc = new TransformControls(camera, dom), pt = new THREE.Object3D(); scene.add(pt);
  tc.setSpace('world'); tc.setSize(0.75); tc.setColors?.(COL[0], COL[1], COL[2], '#d0803a');
  const helper = tc.getHelper(); scene.add(helper); helper.visible = false; tc.enabled = false;
  { const rm = []; helper.traverse((o) => { if (['E', 'XYZE', 'XYZ'].includes(o.name)) rm.push(o); }); for (const o of rm) o.parent?.remove(o); }
  let lastEv = null, live = null;
  dom.addEventListener('pointermove', (e) => { lastEv = e; tc.setRotationSnap(e.altKey ? null : Math.PI / 12); }, true);
  const center = () => { const b = bounds(boxes()); return [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2]; };
  const pivotMm = () => st.pivot || center();
  tc.addEventListener('dragging-changed', (ev) => {
    controls.enabled = !ev.value;
    if (ev.value) { live = null; return; }
    const r = live; live = null; showTip(null, ''); wipe(hintG); resetPose();
    if (!r) return;
    if (r.kind === 'move' && r.d.some((v) => Math.abs(v) > 0.05)) onEdit({ kind: 'move', d: r.d, copy: !!lastEv?.altKey });
    else if (r.kind === 'rotate' && Math.abs(r.deg) > 0.05) onEdit({ kind: 'rotate', axis: r.axis, deg: r.deg, pivot: st.pivot });
    else refresh();
  });
  tc.addEventListener('objectChange', () => {
    if (!tc.dragging) return;
    const c = pivotMm();
    if (st.tool === 'rotate') {
      const axis = 'XYZ'.indexOf(tc.axis); if (axis < 0) return;
      const q = pt.quaternion; let deg = (2 * Math.atan2([q.x, q.y, q.z][axis], q.w) * 180) / Math.PI;
      deg = Math.round((((deg + 540) % 360) - 180) * 10) / 10;
      live = { kind: 'rotate', axis, deg }; poseRot(axis, deg, c);
      showTip(lastEv, `Поворот вокруг ${NAME[axis]}: ${f1(deg)}°`); onLive(live);
      return;
    }
    const p = mm(pt.position); let d = p.map((v, i) => v - c[i]);
    const axes = [0, 1, 2].filter((i) => tc.axis?.includes(NAME[i]));
    d = d.map((v, i) => (axes.includes(i) ? v : 0));
    const s = snapped(d, axes); live = { kind: 'move', d: s.d }; poseMove(s.d); hints(s.hints, s.d);
    showTip(lastEv, moveText(s)); onLive(live);
  });
  const moveText = (s) => [0, 1, 2].filter((i) => Math.abs(s.d[i]) > 0.04).map((i) => `${NAME[i]} ${s.d[i] > 0 ? '+' : ''}${f1(s.d[i])}`).join(' · ') + (s.hints.length ? ` — ${[...new Set(s.hints.map((h) => h.kind))].join(', ')}` : '');
  function snapped(d, axes) {
    const q = d.map((v) => Math.round(v));
    if (!st.snap || lastEv?.ctrlKey) return { d: q, hints: [] };
    const bs = boxes(), c = bounds(bs), thr = 9 * mmPx(V([c[0], c[1], c[2]]));
    const r = snapDelta(bs, d, [...others(), [0, 0, 0, get().m.W, get().m.H, get().m.D], ...marks()], { thr, grid: st.grid, axes });
    return { d: r.d.map((v, i) => (r.hints.some((h) => h.axis === i) ? Math.round(v * 100) / 100 : axes.includes(i) ? Math.round(v) : 0)), hints: r.hints };
  }
  // подсказка прилипания: тонкие линии по найденной грани
  function hints(list, d) {
    wipe(hintG);
    const b0 = bounds(boxes()), b = b0.map((v, i) => (i < 3 ? v + (d?.[i] || 0) : v));
    for (const h of list) {
      const [a, z] = [0, 1, 2].filter((i) => i !== h.axis), p = (u, w) => { const o = [0, 0, 0]; o[h.axis] = h.at; o[a] = u; o[z] = w; return V(o); }, e = 120;
      const [a0, a1, z0, z1] = [b[a] - e, b[a] + b[a + 3] + e, b[z] - e, b[z] + b[z + 3] + e];
      const col = h.kind === 'разметка' ? '#2f7fa8' : h.kind === 'середина' ? '#8a5fb0' : h.kind === 'сетка' ? '#8a8378' : '#d0803a';
      hintG.add(line([p(a0, z0), p(a1, z0), p(a1, z1), p(a0, z1), p(a0, z0)], col));
    }
  }
  const outers = () => st.keys.map((k) => unitOf(k)?.outer).filter(Boolean);
  function resetPose() { for (const o of outers()) { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); } }
  function poseMove(d) { for (const o of outers()) o.position.set(d[0] * S, d[1] * S, d[2] * S); }
  function poseRot(axis, deg, c) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(+(axis === 0), +(axis === 1), +(axis === 2)), (deg * Math.PI) / 180), p = V(c), off = p.clone().sub(p.clone().applyQuaternion(q));
    for (const o of outers()) { o.quaternion.copy(q); o.position.copy(off); }
  }

  // ---------- ручки размера ----------
  const face = (b, f) => { const i = f % 3, p = [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2]; p[i] = f < 3 ? b[i] : b[i] + b[i + 3]; return p; };
  function buildHandles() {
    const b = st.keys.length === 1 && boxOf(st.keys[0]);
    if (!b) return;
    G.add(wire(b, '#5c7a67'));
    for (let f = 0; f < 6; f++) { const h = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: COL[f % 3], depthTest: false, transparent: true })); h.position.copy(V(face(b, f))); h.renderOrder = 21; h.userData = { px: 11, face: f }; G.add(h); }
  }
  // ---------- плоскость зеркала ----------
  function buildMirror() {
    const { m } = get(), a = st.mirror.axis, bs = boxes(), all = bounds([[0, 0, 0, m.W, m.H, m.D], ...(bs.length ? bs : [])]), [u, w] = [0, 1, 2].filter((i) => i !== a), e = 80;
    const p = (x, y) => { const o = [0, 0, 0]; o[a] = st.mirror.at; o[u] = x; o[w] = y; return V(o); };
    const q = [p(all[u] - e, all[w] - e), p(all[u] + all[u + 3] + e, all[w] - e), p(all[u] + all[u + 3] + e, all[w] + all[w + 3] + e), p(all[u] - e, all[w] + all[w + 3] + e)];
    const g = new THREE.BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#8a5fb0', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    mesh.renderOrder = 19; mesh.userData.plane = true; G.add(mesh, line([...q, q[0]], '#8a5fb0'));
    for (const b of bs) { const n = [...b]; n[a] = 2 * st.mirror.at - b[a] - b[a + 3]; G.add(wire(n, '#8a5fb0')); }
  }
  // ---------- измерения ----------
  function buildMeasure() {
    const P = st.pts;
    for (const p of P) G.add(dot(p, '#b0523e', 4));
    if (P.length > 1) G.add(line(P.map(V), '#b0523e'));
    if (P.length > 2) G.add(line([V(P[P.length - 1]), V(P[0])], '#d9a79b'));
  }
  // место на детали под курсором с прилипанием к углам, серединам рёбер и центру пласти
  function pointAt(e) {
    const hit = hitPart(e, true);
    if (!hit) return null;
    const p = hit.object.userData.part, u = unitOf(p.key), raw = mm(u ? u.inner.worldToLocal(hit.point.clone()) : hit.point), b = p.box;
    if (!b || !st.snap || e.ctrlKey || p.tilt) return { p: raw, kind: '', part: p };
    const r = dom.getBoundingClientRect(), scr = (q) => { const w = V(q); u?.inner.localToWorld(w); w.project(camera); return [((w.x + 1) / 2) * r.width + r.left, ((1 - w.y) / 2) * r.height + r.top]; };
    let best = null;
    for (const i of [0, 0.5, 1]) for (const j of [0, 0.5, 1]) for (const k of [0, 0.5, 1]) {
      const n = [i, j, k].filter((v) => v === 0.5).length; if (n === 3) continue;
      const q = [b[0] + b[3] * i, b[1] + b[4] * j, b[2] + b[5] * k], s = scr(q), d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY) + n * 2;
      if (d < 14 && (!best || d < best.d) && q.every((v, x) => Math.abs(v - raw[x]) < 40 * mmPx(hit.point))) best = { d, p: q, kind: ['угол', 'середина', 'центр'][n], part: p };
    }
    return best || { p: raw.map((v) => Math.round(v * 10) / 10), kind: 'пласть', part: p };
  }
  const hitPart = (e, fronts = false) => { setRay(e); return ray.intersectObjects(get().meshes.filter((q) => q.visible && !q.userData.part.hw && q.userData.part.key && !st.hidden.has(q.userData.part.key)), false).filter((h) => !get().cut?.(h.point)).find((h) => fronts ? h.object.material.opacity > 0.05 || !h.object.material.transparent : h.object.userData.part.mat !== 'front' || st.keys.includes(h.object.userData.part.key)); };

  // ---------- линии разметки ----------
  const marks = () => (st.guides === false ? [] : guideBoxes(get().m));
  function drawGuides() {
    wipe(guideG); const { m } = get(); if (!active() || st.guides === false || !m.guides?.length) return;
    const B = [m.W, m.H, m.D], e = 120, C = '#2f7fa8', dash = (p, q, on) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, q]), new THREE.LineDashedMaterial({ color: C, dashSize: 40 * S, gapSize: 22 * S, transparent: true, opacity: on ? 1 : 0.75, depthTest: false })); l.computeLineDistances(); l.renderOrder = 18; return l; };
    for (const g of m.guides) {
      const on = st.guideSel === g.id;
      if (g.k === 'line') { const [u, w] = acrossOf(g), p = (t) => { const o = [0, 0, 0]; o[g.ax] = t; o[u] = g.at; o[w] = g.at2; return V(o); }; guideG.add(dash(p(-e), p(B[g.ax] + e), on)); continue; }
      const [u, w] = acrossOf(g), p = (x, y) => { const o = [0, 0, 0]; o[g.ax] = g.at; o[u] = x; o[w] = y; return V(o); }, q = [p(-e, -e), p(B[u] + e, -e), p(B[u] + e, B[w] + e), p(-e, B[w] + e)];
      for (let i = 0; i < 4; i++) guideG.add(dash(q[i], q[(i + 1) % 4], on));
      const f = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]), new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: on ? 0.12 : 0.05, side: THREE.DoubleSide, depthWrite: false })); f.renderOrder = 17; guideG.add(f);
    }
  }
  function refresh() {
    drawGuides(); wipe(G); if (!drag && !tc.dragging) wipe(hintG);
    const on = active(), has = on && boxes().length > 0, giz = has && (st.tool === 'move' || st.tool === 'rotate') && !st.pickPivot;
    if (giz) {
      pt.position.copy(V(st.tool === 'rotate' ? pivotMm() : center())); pt.quaternion.identity();
      tc.setMode(st.tool === 'rotate' ? 'rotate' : 'translate'); tc.attach(pt);
    } else tc.detach();
    tc.enabled = giz; helper.visible = giz;
    if (!on) return;
    if (st.tool === 'rotate' && st.pivot && has) G.add(dot(st.pivot, '#b0523e', 5));
    if (st.tool === 'size' && has) buildHandles();
    if (st.tool === 'mirror' && has) buildMirror();
    if (st.tool === 'measure') buildMeasure();
    scale();
  }
  // ручки и точки всегда одного размера на экране
  function scale() { for (const o of [...G.children, ...hintG.children]) if (o.userData.px) o.scale.setScalar(o.userData.px * mmPx(o.position) * S); }
  controls.addEventListener('change', scale);

  // сдвиг вдоль оси по лучу мыши (ближайшая точка луча к оси)
  function alongAxis(p0, axis) {
    const o = V(p0), d = new THREE.Vector3(+(axis === 0), +(axis === 1), +(axis === 2)), w = o.clone().sub(ray.ray.origin), b = d.dot(ray.ray.direction), den = 1 - b * b;
    if (den < 1e-4) return null;
    return (b * w.dot(ray.ray.direction) - w.dot(d)) / den / S;
  }
  // нажатие: true — жест наш, камеру не крутим
  function down(e) {
    if (!active() || e.button !== 0 || e.target !== dom || tc.axis) return false;
    setRay(e);
    if (st.tool === 'size' || st.tool === 'mirror') {
      const h = ray.intersectObjects(G.children.filter((o) => o.isMesh && (o.userData.face != null || o.userData.plane)), false).sort((a, b) => (b.object.userData.face != null) - (a.object.userData.face != null) || a.distance - b.distance)[0];
      if (!h) return false;
      if (h.object.userData.plane) { const p0 = mm(h.point); drag = { t: 'plane', p0, at0: st.mirror.at, off: alongAxis(p0, st.mirror.axis) || 0 }; }
      else { const f = h.object.userData.face, b = boxOf(st.keys[0]), p0 = face(b, f); drag = { t: 'size', f, b, p0, off: alongAxis(p0, f % 3) || 0, d: 0 }; }
    } else if (st.tool === 'frame') {
      const el = document.createElement('div'); el.className = 'ed-frame'; host.appendChild(el);
      drag = { t: 'frame', el, x: e.clientX, y: e.clientY, add: e.metaKey || e.ctrlKey || e.shiftKey };
    } else if (st.tool === 'move') {
      const hit = hitPart(e), p = hit?.object.userData.part;
      if (!p || !st.keys.includes(p.key) || (st.keys.length === 1 && own(p))) return false; // полки и перегородки двигаются вместе с отсеками (view3d)
      const n = camera.getWorldDirection(new THREE.Vector3()), a = [n.x, n.y, n.z].map(Math.abs), k = a.indexOf(Math.max(...a)), nn = new THREE.Vector3(+(k === 0), +(k === 1), +(k === 2));
      drag = { t: 'move', plane: new THREE.Plane().setFromNormalAndCoplanarPoint(nn, hit.point), start: hit.point.clone(), axes: [0, 1, 2].filter((i) => i !== k), x: e.clientX, y: e.clientY, d: [0, 0, 0] };
    } else return false;
    controls.enabled = false;
    return true;
  }
  function move(e) {
    if (!drag) { hover(e); return; }
    setRay(e);
    if (drag.t === 'frame') {
      const r = dom.getBoundingClientRect(), x0 = Math.min(drag.x, e.clientX), y0 = Math.min(drag.y, e.clientY);
      Object.assign(drag.el.style, { left: `${x0 - r.left}px`, top: `${y0 - r.top}px`, width: `${Math.abs(e.clientX - drag.x)}px`, height: `${Math.abs(e.clientY - drag.y)}px` });
      drag.el.classList.toggle('cross', e.clientX < drag.x); drag.r = [x0, y0, x0 + Math.abs(e.clientX - drag.x), y0 + Math.abs(e.clientY - drag.y), e.clientX < drag.x];
    } else if (drag.t === 'move') {
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.on = true; dom.style.cursor = 'grabbing';
      const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
      let d = [p.x - drag.start.x, p.y - drag.start.y, p.z - drag.start.z].map((v, i) => (drag.axes.includes(i) ? v / S : 0)), axes = drag.axes;
      if (e.shiftKey) { const k = axes.reduce((a, i) => (Math.abs(d[i]) > Math.abs(d[a]) ? i : a), axes[0]); d = d.map((v, i) => (i === k ? v : 0)); axes = [k]; }
      const s = snapped(d, axes); drag.d = s.d; poseMove(s.d); hints(s.hints, s.d); showTip(e, moveText(s) || '0'); onLive({ kind: 'move', d: s.d });
    } else if (drag.t === 'plane') {
      const v = alongAxis(drag.p0, st.mirror.axis); if (v == null) return;
      let at = drag.at0 + v - drag.off; const a = st.mirror.axis, thr = 9 * mmPx(V(drag.p0)), dim = [get().m.W, get().m.H, get().m.D][a]; let kind = '';
      if (st.snap && !e.ctrlKey) { let bd = thr; for (const b of [...boxes(), ...others(), [0, 0, 0, get().m.W, get().m.H, get().m.D], ...marks()]) for (const [q, n] of [[b[a], 'край'], [b[a] + b[a + 3] / 2, 'середина'], [b[a] + b[a + 3], 'край']]) { const g = Math.abs(q - (drag.at0 + v - drag.off)); if (g < bd) { bd = g; at = q; kind = b.nm || n; } } }
      st.mirror.at = kind ? Math.round(at * 100) / 100 : Math.round(at); refresh(); showTip(e, `${NAME[a]} ${f1(st.mirror.at)}${kind ? ` — ${kind}` : ''}${Math.abs(at - dim / 2) < 0.6 ? ' (середина изделия)' : ''}`); onLive({ kind: 'mirror', at: st.mirror.at });
    } else if (drag.t === 'size') {
      const i = drag.f % 3, v = alongAxis(drag.p0, i); if (v == null) return;
      const lo = drag.f < 3, b = drag.b; let d = v - drag.off, at = (lo ? b[i] : b[i] + b[i + 3]) + d, kind = '';
      if (st.snap && !e.ctrlKey) { let bd = 9 * mmPx(V(drag.p0)); for (const o of [...others(), [0, 0, 0, get().m.W, get().m.H, get().m.D], ...marks()]) for (const [q, n] of [[o[i], 'край'], [o[i] + o[i + 3] / 2, 'середина'], [o[i] + o[i + 3], 'край']]) { const g = Math.abs(q - at); if (g < bd) { bd = g; d = q - (lo ? b[i] : b[i] + b[i + 3]); kind = o.nm || n; } } }
      if (!kind) d = Math.round(d); d = lo ? Math.min(d, b[i + 3] - 5) : Math.max(d, 5 - b[i + 3]);
      drag.d = d; const n = b[i + 3] + (lo ? -d : d), k = n / b[i + 3], fix = [0, 0, 0]; fix[i] = lo ? b[i] + b[i + 3] : b[i];
      for (const o of outers()) { o.scale.setComponent(i, k); o.position.setComponent(i, V(fix).getComponent(i) * (1 - k)); }
      const h = G.children.find((q) => q.userData.face === drag.f); if (h) h.position.setComponent(i, V(face(b, drag.f)).getComponent(i) + d * S);
      if (kind) hints([{ axis: i, at: (lo ? b[i] : b[i] + b[i + 3]) + d, kind }], [0, 0, 0]); else wipe(hintG);
      showTip(e, `${['Ширина', 'Высота', 'Глубина'][i]} ${f1(n)}${kind ? ` — ${kind}` : ''}`); onLive({ kind: 'size', axis: i, size: n });
    }
  }
  function up(e) {
    if (!drag) return false;
    const d = drag; drag = null; controls.enabled = true; dom.style.cursor = ''; showTip(null, ''); wipe(hintG);
    if (d.t === 'frame') { d.el.remove(); if (d.r && (d.r[2] - d.r[0] > 4 || d.r[3] - d.r[1] > 4)) onEdit({ kind: 'frame', keys: inFrame(d.r), add: d.add }); }
    if (d.t === 'move') { resetPose(); if (d.on && d.d.some((v) => Math.abs(v) > 0.05)) onEdit({ kind: 'move', d: d.d, copy: e.altKey }); else if (d.on) refresh(); else return false; }
    if (d.t === 'size') { resetPose(); if (Math.abs(d.d) > 0.05) onEdit({ kind: 'face', f: d.f, d: d.d }); else refresh(); }
    if (d.t === 'plane') onEdit({ kind: 'plane', at: st.mirror.at });
    return true;
  }
  // слева направо — детали целиком в рамке; справа налево — все, кого рамка задела
  function inFrame([x0, y0, x1, y1, cross]) {
    const r = dom.getBoundingClientRect(), out = [];
    for (const u of get().units) {
      const b = u.p.box; if (!b || !u.p.key || u.p.key.startsWith('extra') || u.p.fake || st.hidden.has(u.p.key)) continue;
      const q = []; for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) { const w = V([b[0] + b[3] * i, b[1] + b[4] * j, b[2] + b[5] * k]); u.inner.localToWorld(w); w.project(camera); q.push([((w.x + 1) / 2) * r.width + r.left, ((1 - w.y) / 2) * r.height + r.top]); }
      const a = [Math.min(...q.map((v) => v[0])), Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[0])), Math.max(...q.map((v) => v[1]))];
      if (cross ? a[0] < x1 && a[2] > x0 && a[1] < y1 && a[3] > y0 : a[0] >= x0 && a[2] <= x1 && a[1] >= y0 && a[3] <= y1) out.push(u.p.key);
    }
    return [...new Set(out)];
  }
  // подсветка под курсором: точка измерения, панель в проёме, место отверстия
  function hover(e) {
    if (!active() || e.target !== dom || e.buttons) return;
    if (st.tool === 'measure' || st.pickPivot) {
      const q = pointAt(e); wipe(hintG); dom.style.cursor = 'crosshair';
      if (!q) return showTip(null, '');
      const d = dot(q.p, '#d0803a', 5); hintG.add(d); scale();
      const L = st.pts[st.pts.length - 1];
      if (L && st.tool === 'measure') hintG.add(line([V(L), V(q.p)], '#d0803a'));
      showTip(e, `${q.kind}${L && st.tool === 'measure' ? `${q.kind ? ' · ' : ''}${f1(Math.hypot(...q.p.map((v, i) => v - L[i])))} мм` : ''}`);
    } else if (st.tool === 'panel') {
      const r = openPoint(e); wipe(hintG); ghost = null; dom.style.cursor = r ? 'copy' : 'not-allowed';
      if (!r) return showTip(null, '');
      ghost = r; const b = r.box, mesh = new THREE.Mesh(new THREE.BoxGeometry(b[3] * S, b[4] * S, b[5] * S), new THREE.MeshBasicMaterial({ color: '#5c7a67', transparent: true, opacity: 0.45, depthWrite: false }));
      mesh.position.copy(V([b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2])); mesh.renderOrder = 18; hintG.add(mesh, wire(b, '#5c7a67')); showTip(e, r.text);
    } else if (st.tool === 'drill') {
      const r = drillPoint(e); wipe(hintG); dom.style.cursor = r ? 'crosshair' : '';
      if (!r) return showTip(null, '');
      const rad = (st.drillD || 5) / 2, o = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(rad, 1.5) * S, Math.max(rad, 1.5) * S, 1.5 * S, 24), new THREE.MeshBasicMaterial({ color: '#b0523e', depthTest: false, transparent: true, opacity: 0.8 }));
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), r.normal); o.position.copy(r.world); o.renderOrder = 22; hintG.add(o); showTip(e, r.text);
    }
  }
  // Проём под курсором: идём по лучу от детали, на которую смотрим, немного назад — это и есть точка внутри
  function openPoint(e) {
    const hit = hitPart(e); const { m } = get();
    const pts = [];
    if (hit) for (const k of [12, 40, 90]) pts.push(mm(hit.point.clone().addScaledVector(ray.ray.direction, -k * S)));
    const pl = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3()); if (pl) pts.push(mm(pl));
    for (const p of pts) if (p.every((v, i) => v > 0 && v < [m.W, m.H, m.D][i])) { const r = panelAt(p); if (r) return { ...r, pt: p }; }
    return null;
  }
  // Точка сверления: на пласти или на торце; координаты — в мм изделия, у наклонной детали — в её собственных осях
  function drillPoint(e) {
    const hit = hitPart(e, true), p = hit?.object.userData.part, u = p && unitOf(p.key); if (!u || p.prism) return null;
    const b = p.box, c = [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2];
    let at; if (p.tilt) { const q = hit.object.worldToLocal(hit.point.clone()); at = [q.x / S + c[0], q.y / S + c[1], q.z / S + c[2]]; } else at = mm(u.inner.worldToLocal(hit.point.clone()));
    const df = [0, 1, 2, 3, 4, 5].map((f) => Math.abs((f < 3 ? b[f] : b[f - 3] + b[f]) - at[f % 3])), f = df.indexOf(Math.min(...df));
    if (df[f] > 6) return null;
    const o = [0, 1, 2].filter((i) => i !== f % 3), near = (i) => { const a = at[i] - b[i], z = b[i] + b[i + 3] - at[i]; return Math.round(Math.min(a, z)); };
    const n = new THREE.Vector3(); n.setComponent(f % 3, f < 3 ? -1 : 1); n.transformDirection(p.tilt ? hit.object.matrixWorld : u.inner.matrixWorld);
    return { key: p.key, at: at.map((v) => Math.round(v)), f, normal: n, world: hit.point.clone(), text: `${near(o[0])} × ${near(o[1])} мм от краёв` };
  }
  // щелчок (без сдвига мыши): true — обработан инструментом
  function click(e) {
    if (!active()) return false;
    if (st.pickPivot) { const q = pointAt(e); if (q) { st.pivot = q.p; st.pickPivot = false; refresh(); onLive({ kind: 'pivot', p: q.p }); } return true; }
    if (st.tool === 'measure') { const q = pointAt(e); if (q) { if (e.detail > 1) return true; st.pts.push(q.p); (st.on ||= []).push([q.part, q.p]); if (st.pts.length === 1) st.on = [[q.part, q.p]]; refresh(); onLive({ kind: 'measure', r: measure(st.pts), n: st.pts.length }); } return true; }
    if (st.tool === 'panel') { const r = openPoint(e); if (r) onEdit({ kind: 'panel', op: r.op, pt: r.pt }); wipe(hintG); return true; }
    if (st.tool === 'drill') { const r = drillPoint(e); if (r) onEdit({ kind: 'drill', key: r.key, at: r.at, f: r.f }); return true; }
    if (st.tool === 'frame') return false;
    return !!tc.axis;
  }
  host.addEventListener('pointerdown', (e) => { if (down(e)) e.preventDefault(); }, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', (e) => { up(e); });
  dom.addEventListener('pointerleave', () => { if (!drag && !tc.dragging) { showTip(null, ''); wipe(hintG); } });
  return {
    st, refresh, click,
    partAt: (x, y) => { const r = dom.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom ? null : hitPart({ clientX: x, clientY: y }, true)?.object.userData.part || null; },
    busy: () => !!drag || tc.dragging || !!tc.axis,
    clickTool: () => active() && (st.pickPivot || ['measure', 'panel', 'drill'].includes(st.tool)),
    dragging: () => !!drag || tc.dragging,
    setTool(t) { st.tool = t; st.pickPivot = false; if (t !== 'measure') st.pts = []; if (t !== 'rotate') st.pivot = null; dom.style.cursor = ''; showTip(null, ''); wipe(hintG); refresh(); },
    setKeys(k) { const same = k.length === st.keys.length && k.every((x, i) => x === st.keys[i]); st.keys = [...k]; if (!same) st.pivot = null; refresh(); },
    cancel() { if (drag) { resetPose(); drag.el?.remove(); drag = null; controls.enabled = true; showTip(null, ''); wipe(hintG); refresh(); return true; } if (st.pickPivot) { st.pickPivot = false; refresh(); return true; } if (st.pts.length) { st.pts = []; refresh(); return true; } return false; },
    hide(on) { G.visible = hintG.visible = guideG.visible = !on; if (on) helper.visible = false; else refresh(); },
  };
}
