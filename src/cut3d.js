// Разрез 3D-модели плоскостью, отверстия и кромка на модели. Срез деталей — точный (solid.js), а не «дырка» в сетке.
import * as THREE from 'three';
import { cutPart, OTHER } from './solid.js';
import { holeMarks, bandMarks, bandColor } from './marks.js';

export function createCut3d({ S, scene, renderer }) {
  renderer.localClippingEnabled = true;
  const G = new THREE.Group(), plane = new THREE.Plane(); scene.add(G);
  const hatch = (() => { // срез плиты: бежевая стружка с косой штриховкой, 24 мм на повтор
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e2cfae'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#a98a5c'; g.lineWidth = 3;
    for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const M = (o) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...o });
  const board = M({ map: hatch }), dark = M({ color: '#7a5f43' }), glass = M({ color: '#8fb9c4' }), stone = M({ color: '#b9b4ab' }), sel = M({ color: '#79a588' }), line = new THREE.LineBasicMaterial({ color: '#2b2a27' });
  let on = null, caps = [];
  const wipe = () => { for (const o of [...G.children]) { o.geometry.dispose(); G.remove(o); } caps = []; };
  // cut — { axis, at (мм изделия), flip }; units — «узлы» с деталями; root — всё, что режется
  function apply(root, cut, { m, parts, units = [], hidden = new Set(), picked = new Set() }) {
    wipe(); const was = on; on = cut && m ? cut : null;
    if (on) {
      const { axis, at, flip } = on, off = axis === 0 ? m.W / 2 : axis === 2 ? m.D / 2 : 0, n = [0, 0, 0]; n[axis] = flip ? 1 : -1;
      plane.normal.set(...n); plane.constant = -n[axis] * (at - off) * S;
      const byKey = new Map(units.map((u) => [u.p.key, u])), eps = flip ? 0.05 : -0.05, [i, j] = OTHER[axis];
      const V = (q) => { const w = [0, 0, 0]; w[axis] = at; w[i] = q[0]; w[j] = q[1]; return [(w[0] - m.W / 2) * S, w[1] * S, (w[2] - m.D / 2) * S]; };
      for (const p of parts) {
        if (p.fake || !p.box || hidden.has(p.key)) continue;
        for (const q of cutPart(p, axis, at + eps)) {
          const cp = (l) => l.map(([u, v]) => new THREE.Vector2(u, v)), pts = cp(q.pts), holes = q.holes.map(cp);
          if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse(); for (const h of holes) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
          const all = [...pts, ...holes.flat()], g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((v) => V([v.x, v.y])), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(all.flatMap((v) => [v.x / 24, v.y / 24]), 2));
          g.setIndex(THREE.ShapeUtils.triangulateShape(pts, holes).flat());
          const T = Math.min(...p.box.slice(3)), f = new THREE.Mesh(g, picked.has(p.key) ? sel : p.mat === 'glass' ? glass : T < 6 ? dark : p.mat === 'top' && p.T < 31 ? stone : board), u = byKey.get(p.key);
          f.userData = { part: p, u, cap: true }; G.add(f); caps.push(f);
          const seg = [pts, ...holes].flatMap((r) => r.flatMap((a, k) => { const b = r[(k + 1) % r.length]; return [...V([a.x, a.y]), ...V([b.x, b.y])]; }));
          const L = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)), line); L.userData = { u }; G.add(L);
        }
      }
      tick();
    }
    if (on || was) root.traverse((o) => { for (const mt of [].concat(o.material || [])) { mt.clippingPlanes = on ? [plane] : null; mt.clipShadows = true; } });
  }
  // срез двери или ящика, которые открыты, не рисуем: деталь уехала с этого места
  const tick = () => { for (const o of G.children) o.visible = !(o.userData.u?.t > 0.001) && !(o.userData.u?.inside && o.userData.u.t > 0.001); };
  const hidesPt = (pt) => !!on && plane.distanceToPoint(pt) < -0.0005;

  // ---------- Отверстия и кромка ----------
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14), box = new THREE.BoxGeometry(1, 1, 1), hMat = new THREE.MeshBasicMaterial({ color: '#23201c' }), bMats = new Map();
  let marks = [];
  const clearMarks = () => { for (const q of marks) { q.parent?.remove(q); q.dispose(); } marks = []; };
  function drawMarks({ m, parts, holes, bands, inner }) {
    clearMarks(); if (!m) return;
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), mt = new THREE.Matrix4();
    const inst = (geo, mat, list, key) => { if (!list.length) return; const q = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((a, i) => q.setMatrixAt(i, a)); q.frustumCulled = false; q.userData.mark = true; inner(key).add(q); marks.push(q); };
    const basis = (x, y, z, c) => mt.clone().makeBasis(x, y, z).setPosition((c[0] - m.W / 2) * S, c[1] * S, (c[2] - m.D / 2) * S);
    for (const { key, list } of holes ? holeMarks(parts, holes) : []) {
      const round = [], slots = [];
      for (const h of list) {
        Y.set(...h.dir); if (h.run) X.set(...h.run); else X.set(h.dir[1] || h.dir[2], h.dir[2] || 0, h.dir[0]).cross(Y).normalize(); if (X.lengthSq() < 0.5) X.set(1, 0, 0).cross(Y).normalize(); Z.crossVectors(X, Y);
        (h.run ? slots : round).push(basis(X.clone().multiplyScalar((h.run ? h.w : h.d) * S), Y.clone().multiplyScalar(h.len * S), Z.clone().multiplyScalar(h.d * S), h.c));
      }
      inst(cyl, hMat, round, key); inst(box, hMat, slots, key);
    }
    for (const { key, list } of bands ? bandMarks(parts) : []) {
      const by = new Map();
      for (const r of list) {
        const c = bandColor(r.e), l = Math.hypot(...r.b.map((v, i) => v - r.a[i])); if (l < 0.01) continue;
        X.set(...r.b.map((v, i) => (v - r.a[i]) / l)); Y.set(...r.en); Z.crossVectors(X, Y);
        if (!by.has(c)) by.set(c, []); by.get(c).push(basis(X.clone().multiplyScalar(l * S), Y.clone().multiplyScalar((r.T + 0.8) * S), Z.clone().multiplyScalar(2.4 * S), r.a.map((v, i) => (v + r.b[i]) / 2)));
      }
      for (const [c, l] of by) { if (!bMats.has(c)) bMats.set(c, new THREE.MeshBasicMaterial({ color: c })); inst(box, bMats.get(c), l, key); }
    }
  }
  return { apply, tick, hidesPt, drawMarks, clearMarks, caps: () => caps, on: () => on, markMats: [hMat] };
}
