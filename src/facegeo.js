// Геометрия плоской детали с обработкой (p.face из rules.js): контур, сквозные вырезы и глухие карманы слоями.
// Одна и та же для сборки (view3d.js) и для вида одной детали (partview.js).
import * as THREE from 'three';

const CYC = { 2: [0, 1, 2], 0: [1, 2, 0], 1: [2, 0, 1] }; // локальные (a, b, толщина) → оси мира (перестановка чётная — грани не выворачиваются)
const layersOf = (f, T) => (f.layers?.length ? f.layers : [{ z0: 0, z1: T, polys: [{ pts: f.pts, holes: f.holes || [] }] }]);

function join(list) {
  const n = list.reduce((a, g) => a + g.attributes.position.count, 0), g = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const arr = new Float32Array(n * s);
    let o = 0;
    for (const q of list) { arr.set(q.attributes[k].array, o); o += q.attributes[k].array.length; }
    g.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  return g;
}

// face {ax, pts, holes, layers}, size [w, h, d] мм, S — масштаб. Начало координат — центр коробки детали.
export function faceGeometry(face, size, S) {
  const ax = face.ax, T = size[ax], map = CYC[ax], L = layersOf(face, T);
  // контур задан в (u, v) — по порядку осей x → y → z; для толщины по y локальные (a, b) = (z, x)
  const ab = ax === 1 ? ([u, v]) => [v, u] : ([u, v]) => [u, v];
  const V = (q) => { const [a, b] = ab(q); return new THREE.Vector2(a * S, b * S); };
  const geos = [], segs = [];
  const seen = new Map(), sk = (a, b, z) => { const f = (q) => `${Math.round(q[0] * 20)},${Math.round(q[1] * 20)}`, x = f(a), y = f(b); return `${Math.round(z * 100)}|${x < y ? `${x};${y}` : `${y};${x}`}`; };
  for (const l of L) for (const q of l.polys) {
    const sh = new THREE.Shape(q.pts.map(V));
    for (const h of q.holes || []) sh.holes.push(new THREE.Path(h.map(V)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: (l.z1 - l.z0) * S, steps: 1, curveSegments: 1, bevelEnabled: false });
    g.translate(0, 0, l.z0 * S);
    geos.push(g);
    for (const ring of [q.pts, ...(q.holes || [])]) {
      const n = ring.length;
      for (let i = 0; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n], c = ring[(i + n - 1) % n];
        for (const z of [l.z0, l.z1]) { const k = sk(a, b, z); seen.set(k, seen.has(k) ? null : [a, b, z, z]); } // линия между слоями не нужна
        const d1 = Math.atan2(a[1] - c[1], a[0] - c[0]), d2 = Math.atan2(b[1] - a[1], b[0] - a[0]);
        let t = Math.abs(d1 - d2); if (t > Math.PI) t = 2 * Math.PI - t;
        if (t > 0.5) segs.push([a, a, l.z0, l.z1]);
      }
    }
  }
  for (const v of seen.values()) if (v) segs.push(v);
  // торцы под углом: вершины у края сдвигаются внутрь тем дальше, чем глубже пласть
  if (face.bev) {
    const [U, W] = [0, 1, 2].filter((i) => i !== ax).map((i) => size[i]);
    const lim = (z) => face.bev.map((d) => Math.tan((Math.abs(d) * Math.PI) / 180) * (d > 0 ? T - z : z)), cl = ([u, v], z) => { const [a, b, c, e] = lim(z); return [Math.min(U - b, Math.max(a, u)), Math.min(W - e, Math.max(c, v))]; };
    for (const g of geos) { const at = g.attributes.position; for (let i = 0; i < at.count; i++) { const q = ab(cl(ab([at.getX(i) / S, at.getY(i) / S]), at.getZ(i) / S)); at.setXY(i, q[0] * S, q[1] * S); } g.computeVertexNormals(); }
    segs.forEach((s, i) => { segs[i] = [cl(s[0], s[2]), cl(s[1], s[3]), s[2], s[3]]; });
  }
  const geo = geos.length === 1 ? geos[0] : join(geos), half = size.map((v) => (v * S) / 2);
  for (const name of ['position', 'normal']) {
    const at = geo.attributes[name], arr = at.array;
    for (let i = 0; i < at.count; i++) {
      const l = [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]], o = [0, 0, 0];
      for (let k = 0; k < 3; k++) o[map[k]] = l[k] - (name === 'position' ? half[map[k]] : 0);
      arr[i * 3] = o[0]; arr[i * 3 + 1] = o[1]; arr[i * 3 + 2] = o[2];
    }
    at.needsUpdate = true;
  }
  const lp = new Float32Array(segs.length * 6);
  segs.forEach(([a, b, z0, z1], i) => [[a, z0], [b, z1]].forEach(([q, z], e) => {
    const [x, y] = ab(q), l = [x * S, y * S, z * S], o = [0, 0, 0];
    for (let k = 0; k < 3; k++) o[map[k]] = l[k] - half[map[k]];
    lp.set(o, i * 6 + e * 3);
  }));
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  return { geo, lines };
}

// Та же деталь, положенная плашмя: длина по X, ширина по Y, толщина по Z (partview.js)
export function flatFace(p, loc, swap) {
  const T = p.T, z = (v) => (swap ? T - v : v), m = (r) => r.map(loc);
  const L = layersOf(p.face, T).map((l) => ({ z0: Math.min(z(l.z0), z(l.z1)), z1: Math.max(z(l.z0), z(l.z1)), polys: l.polys.map((q) => ({ pts: m(q.pts), holes: (q.holes || []).map(m) })) }));
  const b = p.face.bev;
  return { ax: 2, pts: m(p.face.pts), holes: (p.face.holes || []).map(m), layers: L, ...(b ? { bev: swap ? [-b[2], -b[3], -b[0], -b[1]] : b } : {}) };
}
