// Геометрия и материалы вещей из things.js, картинки каталога и окно с вращением.
// Геометрия считается в мм (как в things.js), масштаб S — у сетки. Одинаковые вещи делят одну геометрию.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { thingBody, thingColors, thingOf, FIXED } from './things.js';
import { texSet, SURFACE } from './textures.js';
import { splitFinish } from './model.js';
import { productPrims } from './prodprims.js';
import { libItem } from './lib3d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// накопитель треугольников: точка, нормаль; развёртка — потом, по нормалям
class Acc {
  constructor() { this.p = []; this.n = []; this.uv = []; }
  tri(a, b, c, na, nb, nc) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); }
  quad(a, b, c, d, na, nb, nc, nd) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// лист точек с гладкими нормалями; wrapU — первая и последняя строки совпадают
function sheet(acc, R, { wrapU = false, wrapV = false, flip = false } = {}) {
  const n = R.length - 1, k = R[0].length - 1;
  const N = R.map((row, i) => row.map((_, j) => {
    const iu = i ? i - 1 : wrapU ? n - 1 : 0, id = i < n ? i + 1 : wrapU ? 1 : n, jl = j ? j - 1 : wrapV ? k - 1 : 0, jr = j < k ? j + 1 : wrapV ? 1 : k;
    let du = sub(R[id][j], R[iu][j]), dv = sub(R[i][jr], R[i][jl]);
    if (Math.hypot(...du) < 1e-3) { const j2 = j < k / 2 ? Math.min(k, j + 1) : Math.max(0, j - 1); du = sub(R[id][j2], R[iu][j2]); } // полюс
    if (Math.hypot(...dv) < 1e-3) { const i2 = i < n / 2 ? Math.min(n, i + 1) : Math.max(0, i - 1); dv = sub(R[i2][jr], R[i2][jl]); }
    const v = norm(cross(du, dv)); return flip ? [-v[0], -v[1], -v[2]] : v;
  }));
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const a = R[i][j], b = R[i + 1][j], c = R[i + 1][j + 1], d = R[i][j + 1], na = N[i][j], nb = N[i + 1][j], nc = N[i + 1][j + 1], nd = N[i][j + 1];
    if (flip) acc.quad(a, d, c, b, na, nd, nc, nb); else acc.quad(a, b, c, d, na, nb, nc, nd);
  }
  return N;
}
const AXES = [[1, 2, 0], [2, 0, 1], [0, 1, 2]]; // [касательная 1, касательная 2, нормаль]
function rbox(acc, [x, y, z, w, h, d], r, seg = 2, puff = 0) {
  const c = [x + w / 2, y + h / 2, z + d / 2], full = [w / 2, h / 2, d / 2], thin = full.indexOf(Math.min(...full));
  const pf = full.map((v, a) => (puff ? Math.min(puff * (a === thin ? 1 : 0.35), v * 0.6) : 0)), half = full.map((v, a) => v - pf[a]);
  r = Math.min(r, ...half.map((v) => v * 0.98)); const inn = half.map((v) => v - r), mid = puff ? 8 : 0;
  const nodes = (a) => { const o = []; for (let i = 0; i <= seg; i++) o.push([-inn[a], -1 + i / seg]); for (let i = 1; i < mid; i++) o.push([-inn[a] + (2 * inn[a] * i) / mid, 0]); for (let i = 0; i <= seg; i++) o.push([inn[a], i / seg]); return o; };
  for (const [u, v, n] of AXES) for (const s of [1, -1]) {
    const nu = nodes(u), nv = nodes(v), P = nu.map(([cu, du]) => nv.map(([cv, dv]) => {
      const dir = [0, 0, 0]; dir[u] = Math.tan((du * Math.PI) / 4); dir[v] = Math.tan((dv * Math.PI) / 4); dir[n] = s; const q = norm(dir), p = [0, 0, 0];
      p[u] = cu + r * q[u]; p[v] = cv + r * q[v]; p[n] = s * inn[n] + r * q[n];
      if (puff) { const t = p.map((e, a) => Math.min(1, Math.abs(e) / half[a])); for (let a = 0; a < 3; a++) { const [i, j] = [(a + 1) % 3, (a + 2) % 3]; p[a] += Math.sign(q[a]) * Math.abs(q[a]) ** 0.5 * pf[a] * Math.max(0, 1 - t[i] ** 2.4) ** 0.8 * Math.max(0, 1 - t[j] ** 2.4) ** 0.8; } }
      return { p: add(c, p), n: q };
    }));
    if (puff) {
      // нормали — по поверхности; на краях грани (общих с соседней) оставляем нормаль скругления
      const R = P.map((l) => l.map((e) => e.p)), tmp = new Acc(), N = sheet(tmp, R), K = nu.length - 1, J = nv.length - 1;
      const at = (i, j) => (i === 0 || j === 0 || i === K || j === J ? P[i][j].n : N[i][j].map((e) => e * (dot(N[i][j], P[i][j].n) < 0 ? -1 : 1)));
      for (let i = 0; i < K; i++) for (let j = 0; j < J; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; if (s < 0) q.reverse(); acc.quad(...q.map(([a, b]) => P[a][b].p), ...q.map(([a, b]) => at(a, b))); }
      continue;
    }
    for (let i = 0; i < nu.length - 1; i++) for (let j = 0; j < nv.length - 1; j++) { const q = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]]; if (s < 0) q.reverse(); acc.quad(...q.map((e) => e.p), ...q.map((e) => e.n)); }
  }
}
const cr = (p0, p1, p2, p3, t) => p1.map((v, i) => 0.5 * (2 * v + (p2[i] - p0[i]) * t + (2 * p0[i] - 5 * v + 4 * p2[i] - p3[i]) * t * t + (3 * v - p0[i] - 3 * p2[i] + p3[i]) * t * t * t));
// ломаная профиля → гладкие участки между резкими углами
function smoothRuns(pts, lim = 42, sub2 = 4) {
  const cut = [0]; for (let i = 1; i < pts.length - 1; i++) { const a = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]], b = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]]; const c = (a[0] * b[0] + a[1] * b[1]) / ((Math.hypot(...a) || 1) * (Math.hypot(...b) || 1)); if (Math.acos(Math.max(-1, Math.min(1, c))) > (lim * Math.PI) / 180) cut.push(i); }
  cut.push(pts.length - 1);
  return cut.slice(1).map((e, k) => { const q = pts.slice(cut[k], e + 1); if (q.length < 3) return q; const o = []; for (let i = 0; i < q.length - 1; i++) { const p0 = q[i - 1] || q[i].map((v, j) => 2 * v - q[i + 1][j]), p3 = q[i + 2] || q[i + 1].map((v, j) => 2 * v - q[i][j]); for (let s = 0; s < sub2; s++) o.push(cr(p0, q[i], q[i + 1], p3, s / sub2)); } o.push(q.at(-1)); return o; });
}
function lathe(acc, o, pts, kz = 1, seg = 40) {
  for (const run of smoothRuns(pts)) {
    const R = Array.from({ length: seg + 1 }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = i === seg ? 1 : Math.cos(a), s = i === seg ? 0 : Math.sin(a); return run.map(([r, y]) => [o[0] + Math.max(0, r) * c, o[1] + y, o[2] + Math.max(0, r) * s * kz]); });
    sheet(acc, R, { wrapU: true });
  }
}
function tube(acc, q) {
  let pts = q.pts, { closed = false, hard = false, sq = false, bend = 0 } = q; const r1 = q.r1 ?? q.r;
  if (pts.length > 2 && !hard) { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed, 'centripetal'), n = closed && pts.length > 16 ? pts.length : Math.min(64, pts.length * 6); pts = c.getPoints(n).map((v) => [v.x, v.y, v.z]); if (closed) pts.pop(); }
  else if (hard && bend) pts = pts.flatMap((p, i) => { if (!closed && (i === 0 || i === pts.length - 1)) return [p]; const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length], la = Math.hypot(...sub(a, p)), lb = Math.hypot(...sub(b, p)), k = Math.min(bend, la / 2.1, lb / 2.1), s = add(p, norm(sub(a, p)), k), e = add(p, norm(sub(b, p)), k); return Array.from({ length: 7 }, (_, j) => { const t = j / 6; return [0, 1, 2].map((m) => (1 - t) ** 2 * s[m] + 2 * t * (1 - t) * p[m] + t * t * e[m]); }); });
  const n = pts.length, dir = (i) => norm(sub(pts[(i + 1) % n], pts[i])), ns = sq ? 4 : q.r < 4 ? 8 : 16, last = closed ? n : n - 1;
  let up = null; const rings = [];
  for (let i = 0; i < n; i++) {
    const d1 = i < n - 1 || closed ? dir(i) : dir(i - 1), d0 = i || closed ? dir((i - 1 + n) % n) : d1; let t = norm(add(d0, d1)); if (dot(d0, d1) < -0.99) t = d1;
    if (!up) up = Math.abs(t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0];
    up = norm(add(up, t, -dot(up, t))); const sd = norm(cross(t, up)), bis = norm(sub(d1, d0)), k = 1 / Math.max(0.5, dot(t, d1)), r = r1 + ((q.r - r1) * i) / Math.max(1, n - 1);
    rings.push({ p: pts[i], t, off: Array.from({ length: ns }, (_, j) => { const a = sq ? Math.PI / 4 + (j * Math.PI) / 2 : (j / ns) * Math.PI * 2, R = sq ? r * Math.SQRT2 : r; let o = add([up[0] * Math.cos(a) * R, up[1] * Math.cos(a) * R, up[2] * Math.cos(a) * R], sd, Math.sin(a) * R); const m = norm(o); if (k > 1.001) o = add(o, bis, dot(o, bis) * (k - 1)); return { o, m }; }) });
  }
  const at = (g, j) => add(g.p, g.off[j % ns].o);
  for (let i = 0; i < last; i++) { const A = rings[i], Bb = rings[(i + 1) % n]; for (let j = 0; j < ns; j++) {
    const j2 = (j + 1) % ns, a = at(A, j), b = at(Bb, j), c = at(Bb, j2), d = at(A, j2);
    if (sq) { const m = norm(add(A.off[j].m, A.off[j2].m)), m2 = norm(add(Bb.off[j].m, Bb.off[j2].m)); acc.quad(a, d, c, b, m, m, m2, m2); } else acc.quad(a, d, c, b, A.off[j].m, A.off[j2].m, Bb.off[j2].m, Bb.off[j].m);
  } }
  if (!closed) for (const [g, s] of [[rings[0], -1], [rings[n - 1], 1]]) {
    const m = g.t.map((v) => v * s);
    if (q.cap) { const r = Math.hypot(...g.off[0].o); let pv = g.off.map((e) => ({ p: add(g.p, e.o), n: e.m })); for (let k = 1; k <= 5; k++) { const a = (k / 5) * Math.PI / 2, nx = g.off.map((e) => ({ p: add(add(g.p, e.o, Math.cos(a)), m, r * Math.sin(a)), n: norm(add(e.m.map((v) => v * Math.cos(a)), m, Math.sin(a))) })); for (let j = 0; j < ns; j++) { const j2 = (j + 1) % ns, l = [pv[j], pv[j2], nx[j2], nx[j]]; if (s < 0) l.reverse(); acc.quad(...l.map((e) => e.p), ...l.map((e) => e.n)); } pv = nx; } }
    else for (let j = 0; j < ns; j++) { const a = at(g, j), b = at(g, j + 1); if (s > 0) acc.tri(g.p, a, b, m, m, m); else acc.tri(g.p, b, a, m, m, m); }
  }
}
function plate(acc, { rows, th, round }) {
  const n = rows.length - 1, k = rows[0].length - 1, same = (a, b) => Math.hypot(...sub(a, b)) < 0.5;
  const wrapU = rows[0].every((p, j) => same(p, rows[n][j])), wrapV = rows.every((r) => same(r[0], r[k]));
  if (!th) { sheet(acc, rows, { wrapU, wrapV }); return; }
  const N = sheet(new Acc(), rows, { wrapU, wrapV }), h = th / 2;
  sheet(acc, rows.map((r, i) => r.map((p, j) => add(p, N[i][j], h))), { wrapU, wrapV }); sheet(acc, rows.map((r, i) => r.map((p, j) => add(p, N[i][j], -h))), { wrapU, wrapV, flip: true });
  const rim = (list, sgn) => { // list: [точка, нормаль, наружу]
    const m = round ? 6 : 1, R = list.map(([p, nn, e]) => Array.from({ length: m + 1 }, (_, s) => { const a = (s / m) * Math.PI; return round ? add(add(p, nn, h * Math.cos(a)), e, h * Math.sin(a)) : add(p, nn, h * (1 - 2 * s)); }));
    sheet(acc, R, { flip: sgn < 0, wrapU: same(list[0][0], list.at(-1)[0]) });
  };
  if (!wrapU) { rim(rows[0].map((p, j) => [p, N[0][j], norm(sub(p, rows[1][j]))]), -1); rim(rows[n].map((p, j) => [p, N[n][j], norm(sub(p, rows[n - 1][j]))]), 1); }
  if (!wrapV) { rim(rows.map((r, i) => [r[0], N[i][0], norm(sub(r[0], r[1]))]), 1); rim(rows.map((r, i) => [r[k], N[i][k], norm(sub(r[k], r[k - 1]))]), -1); }
  if (round && !wrapU && !wrapV) for (const [i, j] of [[0, 0], [0, k], [n, 0], [n, k]]) ell(acc, rows[i][j], [h * 0.9, h * 0.9, h * 0.9], 14, 10);
}
function ell(acc, o, s, nu = 28, nv = 18) {
  const p = (i, j) => { const a = (i / nu) * Math.PI * 2, b = (j / nv) * Math.PI, d = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; return { p: [o[0] + d[0] * s[0], o[1] + d[1] * s[1], o[2] + d[2] * s[2]], n: norm([d[0] / s[0], d[1] / s[1], d[2] / s[2]]) }; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const l = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; acc.quad(...l.map((e) => e.p), ...l.map((e) => e.n)); }
}
function extrude(acc, { pts, hole, ax, at, h, r }) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); if (hole) sh.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const b = Math.min(r, h / 2.2), fine = b > 0.6;
  let g = new THREE.ExtrudeGeometry(sh, { depth: h - (fine ? 2 * b : 0), steps: 1, curveSegments: 1, bevelEnabled: fine, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: b > 8 ? 4 : 2 });
  g = toCreasedNormals(g, 0.7); const p = g.attributes.position, n = g.attributes.normal, z0 = at + (fine ? b : 0);
  const m = ax === 'y' ? (x, y, z, o) => [x, z + o, y] : ax === 'x' ? (x, y, z, o) => [z + o, y, x] : (x, y, z, o) => [x, y, z + o], P = [], Nn = [];
  for (let i = 0; i < p.count; i++) { P.push(m(p.getX(i), p.getY(i), p.getZ(i), z0)); Nn.push(m(n.getX(i), n.getY(i), n.getZ(i), 0)); }
  for (let i = 0; i < p.count; i += 3) { const o = ax === 'z' ? [i, i + 1, i + 2] : [i, i + 2, i + 1]; acc.tri(...o.map((e) => P[e]), ...o.map((e) => Nn[e])); }
  g.dispose();
}
function leaf(acc, { o, a, len, w, up, droop, cut }) {
  const n = len > 150 ? 12 : 5, ca = Math.cos(a), sa = Math.sin(a), at = (t) => { const f = 1 / Math.hypot(1, up * 0.6); return [len * t * f, len * (up * t - droop * t * t) * f]; };
  const R = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, [d, y] = at(t); let ww = (w / 2) * Math.sin(Math.PI * Math.min(1, t ** 0.8 * 0.97 + 0.03)); if (cut && i > 1 && i < n - 1 && i % 2) ww *= 0.52; return [-1, -0.5, 0, 0.5, 1].map((s) => [o[0] + d * ca - s * ww * sa, o[1] + y + Math.abs(s) * ww * 0.28 - (Math.abs(s) === 1 ? ww * 0.1 : 0), o[2] + d * sa + s * ww * ca]); });
  sheet(acc, R);
}
function build1(q) {
  const acc = new Acc();
  if (q.t === 'b') rbox(acc, q.s, q.r, q.r > 12 ? 4 : q.r > 3 ? 2 : 1);
  if (q.t === 'p') rbox(acc, q.s, q.r, 4, q.puff);
  if (q.t === 'c') { const b = Math.min(2, q.h / 4, Math.max(q.r, q.r2) / 6); const l = [[0, 0], [Math.max(0, q.r - b), 0], [q.r, b], [q.r2, q.h - b], [Math.max(0, q.r2 - b), q.h], [0, q.h]], t = new Acc(); lathe(t, [0, 0, 0], l, 1, Math.max(q.r, q.r2) > 200 ? 64 : Math.max(q.r, q.r2) < 12 ? 14 : 32); const m = q.ax === 'y' ? (x, y, z) => [x, y, z] : q.ax === 'x' ? (x, y, z) => [y, z, x] : (x, y, z) => [z, x, y]; for (let i = 0; i < t.p.length; i += 3) { acc.p.push(...add(q.o, m(t.p[i], t.p[i + 1], t.p[i + 2]))); acc.n.push(...m(t.n[i], t.n[i + 1], t.n[i + 2])); } }
  if (q.t === 'e') ell(acc, q.o, q.s);
  if (q.t === 't') tube(acc, q);
  if (q.t === 'l') lathe(acc, q.o, q.pts, q.kz || 1, 48);
  if (q.t === 'x') extrude(acc, q);
  if (q.t === 'g') plate(acc, q);
  if (q.t === 'f') leaf(acc, q);
  // развёртка в мм: по главной оси нормали треугольника; волокна — вдоль длинной стороны тела
  const p = acc.p, n = acc.n, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < lo[a]) lo[a] = p[i]; if (p[i] > hi[a]) hi[a] = p[i]; }
  const sz = hi.map((v, a) => v - lo[a]), g = sz.indexOf(Math.max(...sz)), uv = acc.uv;
  for (let i = 0; i < p.length; i += 9) {
    const m = [0, 1, 2].map((a) => Math.abs(n[i + a] + n[i + 3 + a] + n[i + 6 + a])), a = m.indexOf(Math.max(...m));
    let v = g, u = [0, 1, 2].find((e) => e !== a && e !== g); if (a === g) { v = g === 1 ? 2 : 1; u = [0, 1, 2].find((e) => e !== a && e !== v); }
    for (let k = 0; k < 3; k++) uv.push(p[i + k * 3 + u], p[i + k * 3 + v]);
  }
  if (q.tilt) {
    const [ax, deg, o] = q.tilt, t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), rot = ax === 'x' ? ([x, y, z]) => [x, y * c - z * s, y * s + z * c] : ax === 'z' ? ([x, y, z]) => [x * c - y * s, x * s + y * c, z] : ([x, y, z]) => [x * c + z * s, y, -x * s + z * c];
    for (let i = 0; i < p.length; i += 3) { const a = add(rot(sub([p[i], p[i + 1], p[i + 2]], o)), o), b = rot([n[i], n[i + 1], n[i + 2]]); for (let k = 0; k < 3; k++) { p[i + k] = a[k]; n[i + k] = b[k]; } }
  }
  return acc;
}

// геометрия вещи: [{ m: материал, geo }] в мм; развёртка тоже в мм
const geoCache = new Map();
export function primsGeo(prims) {
  const by = new Map();
  for (const q of prims) { const a = build1(q); if (!by.has(q.m)) by.set(q.m, []); by.get(q.m).push(a); }
  return [...by].map(([m, l]) => {
    const cnt = l.reduce((s, a) => s + a.p.length, 0), p = new Float32Array(cnt), n = new Float32Array(cnt), uv = new Float32Array((cnt / 3) * 2); let i = 0;
    for (const a of l) { p.set(a.p, i); n.set(a.n, i); uv.set(a.uv, (i / 3) * 2); i += a.p.length; }
    return { m, p, n, uv };
  });
}
export function thingGeo(id, W, H, D, keep = true) {
  const key = `${id}|${W}|${H}|${D}`; let r = geoCache.get(key);
  if (r) { geoCache.delete(key); geoCache.set(key, r); return r; }
  const { prims, k } = thingBody(id, W, H, D); r = primsGeo(prims);
  if (k.some((v) => v !== 1)) for (const e of r) for (let i = 0; i < e.p.length; i += 3) {
    let n = 0; for (let a = 0; a < 3; a++) { e.p[i + a] *= k[a]; e.n[i + a] /= k[a]; n += e.n[i + a] ** 2; }
    n = Math.sqrt(n) || 1; for (let a = 0; a < 3; a++) e.n[i + a] /= n;
  }
  if (keep) {
    geoCache.set(key, r);
    if (geoCache.size > 60) { const [k0, old] = geoCache.entries().next().value; geoCache.delete(k0); old.forEach((e) => e.geos?.forEach((g) => g.dispose())); }
  }
  return r;
}

// ---------- материалы ----------
const mats = new Map();
export function thingMat(kind, fin) {
  const key = `${kind}|${fin}`; if (mats.has(key)) return mats.get(key);
  const { c, t } = splitFinish(fin), ts = t ? texSet(t) : null, sf = SURFACE[t], side = THREE.DoubleSide;
  const o = { color: /^#/.test(c) ? c : '#cccccc', side };
  let mt;
  if (ts) Object.assign(o, { map: ts.map || null, normalMap: ts.normalMap || null, normalScale: new THREE.Vector2(ts.bump, ts.bump), roughnessMap: ts.roughnessMap || null, ...(ts.metalnessMap ? { metalnessMap: ts.metalnessMap, metalness: 1 } : {}) });
  const std = (q) => new THREE.MeshStandardMaterial({ ...o, ...q }), phy = (q) => new THREE.MeshPhysicalMaterial({ ...o, ...q });
  const see = (op, q = {}) => phy({ map: null, normalMap: null, roughnessMap: null, transparent: true, opacity: op, depthWrite: false, roughness: 0.06, ...q });
  if (kind === 'fabric') mt = phy({ roughness: 1, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color(o.color).lerp(new THREE.Color('#fff'), 0.5) });
  else if (kind === 'leather') mt = phy({ roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  else if (kind === 'gloss') mt = phy({ roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
  else if (kind === 'plastic') mt = std({ roughness: 0.55 });
  else if (kind === 'metal2') mt = std({ roughness: 0.28, metalness: 0.92 });
  else if (kind === 'glass') mt = see(0.2, { opacity: 0.2 });
  else if (kind === 'smoke') mt = see(0.72);
  else if (kind === 'sheer') mt = see(0.5, { roughness: 1 });
  else if (kind === 'mirror') mt = std({ roughness: 0.05, metalness: 0.9, emissive: '#7c878c', emissiveIntensity: 0.42 });
  else if (kind === 'screen') mt = phy({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
  else if (kind === 'screenb') mt = std({ roughness: 0.3, emissive: o.color, emissiveIntensity: 0.35 });
  else if (kind === 'lamp') mt = std({ roughness: 0.5, emissive: o.color, emissiveIntensity: 0.75 });
  else if (kind === 'flame') mt = see(0.85, { emissive: o.color, emissiveIntensity: 1.6 });
  else if (kind === 'leaf') mt = phy({ roughness: 0.5, sheen: 0.3, sheenColor: '#bcd79a' });
  else mt = std({ roughness: sf ? Math.min(1, sf.roughness / 0.7) : 0.6, metalness: ts?.metalnessMap ? 1 : sf ? sf.metalness : 0 });
  if (ts?.pbr) mt.roughness = ts.roughnessMap ? 1 : 0.6;
  if (t === 'metal') { mt.roughness = 0.42; mt.metalness = 0.85; }
  mt.userData = { ...mt.userData, tile: ts?.tile || null, shared: true, thin: /glass|smoke|sheer|lamp|flame/.test(kind) };
  mats.set(key, mt); return mt;
}
// текстуры библиотеки и пакетов догружаются: материалы собираются заново
export const forgetThingMats = () => mats.clear();
const leafDark = (c) => `#${new THREE.Color(c).multiplyScalar(0.72).getHexString()}`;
function finishOf(cols, m) {
  if (cols[m]) return [cols[m].kind, cols[m].v];
  if (m === 'leaf2') return ['leaf', leafDark(splitFinish(cols.leaf?.v || FIXED.leaf[1]).c)];
  return FIXED[m] || ['plastic', '#c9c9c9'];
}
// готовая вещь: группа с углом коробки в 0 (как в things.js), S — мм → единицы сцены
// keep — геометрия остаётся в памяти до следующей перерисовки (комната), иначе её освобождает тот, кто попросил
export function thingObject(id, W, H, D, colors, S = 0.001, keep = false) {
  const g = new THREE.Group(), cols = thingColors(id, colors);
  for (const e of thingGeo(id, W, H, D, keep)) {
    const mt = thingMat(...finishOf(cols, e.m)), t = mt.userData.tile || [500, 500], tk = t.join('x');
    let geo = keep ? (e.geos ||= new Map()).get(tk) : null;
    if (!geo) { geo = partGeo(e, t); if (keep) e.geos.set(tk, geo); }
    const mesh = new THREE.Mesh(geo, mt); mesh.castShadow = !mt.userData.thin; mesh.receiveShadow = true; mesh.userData.slot = e.m; g.add(mesh);
  }
  g.scale.setScalar(S); return g;
}
// корпусная мебель из каталога — по настоящим деталям (prodprims.js)
export function productObject(kind, size, S = 0.001) {
  const { prims, place, size: sz } = productPrims(kind, size ? { W: size[0], H: size[1], D: size[2] } : null), g = new THREE.Group();
  for (const e of primsGeo(prims)) {
    const mt = e.m === 'handle' ? thingMat('metal2', '#3a3d42') : FIXED[e.m] ? thingMat(...FIXED[e.m]) : thingMat('solid', e.m), mesh = new THREE.Mesh(partGeo(e, mt.userData.tile || [500, 500]), mt);
    mesh.castShadow = !mt.userData.thin; mesh.receiveShadow = true; g.add(mesh);
  }
  g.scale.setScalar(S); g.userData = { place, size: sz }; return g;
}
// запись библиотеки ('t:…' | 'm:…' | 'k:…') → готовая группа; модели пакета грузятся отдельно (assets.js)
export function entryObject(id, own = {}) {
  const e = libItem(id); if (!e || e.src === 'pack') return null;
  if (e.src === 'product') return productObject(e.ref, own.s || null);
  const [W, H, D] = own.s || e.dims; return thingObject(e.thing || e.ref, W, H, D, { ...(e.own?.c || {}), ...(own.c || {}) });
}
function partGeo(e, t) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(e.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(e.n, 3));
  const uv = new Float32Array(e.uv.length); for (let i = 0; i < uv.length; i += 2) { uv[i] = e.uv[i] / t[0]; uv[i + 1] = e.uv[i + 1] / t[1]; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
export const triCount = (id, W, H, D) => thingGeo(id, W, H, D).reduce((s, e) => s + e.p.length / 9, 0);

// ---------- картинки и окно с вращением ----------
function studio(renderer) {
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
  const sun = new THREE.DirectionalLight('#fff4e6', 1.35); sun.position.set(-2.2, 4, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6; sun.shadow.bias = -0.0008;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(sun, sun.target, floor); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.84; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  return { scene, sun, floor };
}
function frame(st, cam, obj, place, az = -0.62, el = 0.3) {
  const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(V(0, 0, 0)), s = b.getSize(V(0, 0, 0)), R = Math.max(s.length() / 2, 0.05);
  if (place === 'ceiling') el = -0.12; if (place === 'wall') { el = 0.12; }
  const flat = s.y < 0.07 && s.x > 0.4; if (flat) el = 0.85;
  const d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); cam.position.copy(c).addScaledVector(d, R * 5); cam.lookAt(c); cam.updateMatrixWorld();
  // подогнать расстояние по углам коробки
  let k = 0; const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * cam.aspect;
  for (let i = 0; i < 8; i++) { const p = V(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv); k = Math.max(k, p.z + R * 5 + Math.max(Math.abs(p.x) / th, Math.abs(p.y) / tv)); }
  const dist = k * 1.08; cam.position.copy(c).addScaledVector(d, dist); cam.near = Math.max(0.01, dist - R * 3); cam.far = dist + R * 12; cam.lookAt(c); cam.updateProjectionMatrix();
  st.sun.position.copy(c).add(V(-1.1, 2, 1.6).multiplyScalar(R * 2.2)); st.sun.target.position.copy(c); Object.assign(st.sun.shadow.camera, { left: -R * 1.6, right: R * 1.6, top: R * 1.6, bottom: -R * 1.6, near: 0.01, far: R * 12 }); st.sun.shadow.normalBias = R * 0.012; st.sun.shadow.camera.updateProjectionMatrix();
  st.floor.visible = !place || place === 'floor' || place === 'top'; st.floor.position.y = b.min.y - 0.0005; return { c, R, dist, d };
}
const drop = (o) => o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
let shop = null; const pics = new Map(), queue = []; let busy = false;
function shot(id, colors) {
  if (!shop) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(360, 288, false); shop = { r, st: studio(r), cam: new THREE.PerspectiveCamera(24, 360 / 288, 0.1, 100) }; }
  const o = entryObject(id, { c: colors }); if (!o) return ''; shop.st.scene.add(o); frame(shop.st, shop.cam, o, o.userData.place || libItem(id).place); shop.r.render(shop.st.scene, shop.cam);
  const url = shop.r.domElement.toDataURL('image/webp', 0.86); shop.st.scene.remove(o); drop(o); return url;
}
const picKey = (id, colors) => `${id}|${Object.entries(colors || {}).map((e) => e.join('=')).join(',')}`;
export const picNow = (id, colors) => pics.get(picKey(id, colors)) || null;
// картинка вещи: очередь по одной за кадр, чтобы список прокручивался плавно
export function thingPic(id, colors) {
  const k = picKey(id, colors); if (pics.has(k)) return Promise.resolve(pics.get(k));
  return new Promise((ok) => { queue.push({ id, colors, k, ok }); pump(); });
}
function pump() {
  if (busy || !queue.length) return; busy = true;
  setTimeout(() => { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 24) { const q = queue.shift(); let u = pics.get(q.k); if (!u) { try { u = shot(q.id, q.colors); } catch (e) { console.warn('картинка вещи', q.id, e); u = ''; } if (u) pics.set(q.k, u); } q.ok(u); } busy = false; pump(); }, 0);
}
// заполнить <img data-th="id"> по мере появления на экране
const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { seen.unobserve(e.target); const im = e.target; thingPic(im.dataset.th).then((u) => { if (u) { im.src = u; im.classList.add('on'); } }); } }, { rootMargin: '300px' }) : null;
export function fillPics(host) { host.querySelectorAll('img[data-th]:not(.on)').forEach((im) => { const u = picNow(im.dataset.th); if (u) { im.src = u; im.classList.add('on'); } else seen?.observe(im); }); }

// окно «покрутить»: свой небольшой вид; load — готовая группа (для вещей и моделей из пакета)
export function createStage(host) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); host.append(r.domElement); r.domElement.className = 'th-canvas';
  const st = studio(r), cam = new THREE.PerspectiveCamera(28, 1, 0.01, 100); let obj = null, own = false, place = 'floor', az = -0.62, el = 0.28, zoom = 1, auto = true, raf = 0, drag = null, dead = false, born = 0; // сам вращается 9 секунд, дальше ждёт руки
  const size = () => { const w = host.clientWidth || 300, h = host.clientHeight || 260; if (r.domElement.width !== Math.round(w * r.getPixelRatio()) || r.domElement.height !== Math.round(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; } };
  const draw = () => { if (!obj) return; size(); const f = frame(st, cam, obj, null, az, el); cam.position.copy(f.c).addScaledVector(f.d, f.dist * zoom); cam.near = 0.01; cam.updateProjectionMatrix(); st.floor.visible = place === 'floor' || place === 'top'; r.render(st.scene, cam); };
  const loop = () => { raf = 0; if (dead || !host.isConnected) return; if (host.offsetParent) { if (auto && !drag) az += 0.006; draw(); } if (auto && performance.now() - born > 9000) auto = false; if (auto) raf = requestAnimationFrame(loop); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const dom = r.domElement;
  dom.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, az, el]; auto = false; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener('pointermove', (e) => { if (!drag) return; az = drag[2] - (e.clientX - drag[0]) * 0.01; el = Math.max(-0.4, Math.min(1.45, drag[3] + (e.clientY - drag[1]) * 0.008)); kick(); });
  dom.addEventListener('pointerup', () => { drag = null; }); dom.addEventListener('pointercancel', () => { drag = null; });
  dom.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.45, Math.min(2.2, zoom * Math.exp(e.deltaY * 0.0012))); auto = false; kick(); }, { passive: false });
  return {
    show(o, { place: pl = 'floor', keep = false, mine = true } = {}) { if (obj) { st.scene.remove(obj); if (own) drop(obj); } obj = o; own = mine; place = pl; st.scene.add(o); if (!keep) { born = performance.now(); az = -0.62; el = pl === 'ceiling' ? -0.05 : 0.28; zoom = 1; auto = !matchMedia('(prefers-reduced-motion: reduce)').matches; } kick(); draw(); },
    redraw: kick,
    dispose() { dead = true; cancelAnimationFrame(raf); if (obj && own) drop(obj); st.scene.environment?.dispose(); r.dispose(); r.forceContextLoss?.(); dom.remove(); },
  };
}
