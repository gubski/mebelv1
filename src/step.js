// STEP (ISO 10303-21, AP214): каждая деталь — отдельное твёрдое тело с настоящими гранями, в мм. Плоские грани и
// цилиндры отверстий; открывается в FreeCAD, SolidWorks, Fusion, Компас. Проверено ядром OpenCASCADE.
import { solidsOf, ringAt } from './solid.js';
import { holeMarks } from './marks.js';
import polygonClipping from 'polygon-clipping';

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), nrm = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
const newell = (P) => { const n = [0, 0, 0]; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }); return nrm(n); };
const area2 = (l) => l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const clean = (l) => { const o = l.filter((a, i) => { const b = l[(i + 1) % l.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.005; }); return o; };
const same = (a, b) => { if (a.length !== b.length || Math.abs(Math.abs(area2(a)) - Math.abs(area2(b))) > 0.5) return false; return a.every((p) => b.some((q) => Math.abs(p[0] - q[0]) < 0.02 && Math.abs(p[1] - q[1]) < 0.02)); };
const inPoly = (l, [x, y]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [p, q] = l[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };

// Слои разной формы (паз до края, четверть) → одно тело: стенки по слоям и полки на границах слоёв. Точки соседних
// контуров на общей границе вставляются друг в друга, чтобы грани сходились ребро в ребро.
function stack(S0) {
  const K = (v) => Math.round(v * 1000) / 1000, kr = (l) => clean(l.map((q) => q.map(K))), S = S0.map((s) => ({ ...s, pts: kr(s.pts), holes: s.holes.map(kr).filter((h) => h.length > 2) }));
  const zs = [...new Set(S.map((s) => Math.round(s.n0 * 1000)))].sort((a, b) => a - b), Ls = zs.map((z) => S.filter((s) => Math.round(s.n0 * 1000) === z)), faces = [];
  const rings = (l) => l.flatMap((s) => [s.pts, ...s.holes]), poly = (l) => l.map((s) => [s.pts, ...s.holes].map((r) => r.map((q) => q.map(K)))), base = S[0];
  const at = (l, z) => ringAt(base, l, z), up = nrm(sub(at([[0, 0]], base.n0 + 1)[0], at([[0, 0]], base.n0)[0]));
  const put = (loops, want) => { const n = newell(loops[0]), ok = dot(n, want) > 0; faces.push({ loops: ok ? loops : loops.map((l) => [...l].reverse()), n: ok ? n : n.map((v) => -v) }); };
  const on = (a, b, P) => { const e = [b[0] - a[0], b[1] - a[1]], L2 = e[0] ** 2 + e[1] ** 2; return P.map((q) => [((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1]) / L2, q]).filter(([k, q]) => k > 1e-6 && k < 1 - 1e-6 && Math.hypot(q[0] - a[0], q[1] - a[1]) > 0.004 && Math.hypot(q[0] - b[0], q[1] - b[1]) > 0.004 && Math.hypot(a[0] + e[0] * k - q[0], a[1] + e[1] * k - q[1]) < 0.004).sort((x, y) => x[0] - y[0]).map((x) => x[1]); };
  const fine = (l, P) => l.flatMap((a, i) => [a, ...on(a, l[(i + 1) % l.length], P)]);
  const mid = Ls.slice(1).map((up1, k) => { const A = poly(Ls[k]), B = poly(up1), d1 = polygonClipping.difference(A, B), d2 = polygonClipping.difference(B, A), open = (m) => m.map((q) => q.map((r) => clean(r.slice(0, -1).map((v) => v.map(K)))).filter((r) => r.length > 2 && Math.abs(area2(r)) > 0.01)).filter((q) => q.length); const o1 = open(d1), o2 = open(d2);
    return { o1, o2, P: [...rings(Ls[k]), ...rings(up1), ...o1.flat(), ...o2.flat()].flat() }; });
  const cap = (q, z, dir, P = []) => put(q.map((r, i) => at(fine((area2(r) > 0) === !i ? r : [...r].reverse(), P), z)), up.map((v) => v * dir));
  for (const s of Ls[0]) cap([s.pts, ...s.holes], s.n0, -1); for (const s of Ls.at(-1)) cap([s.pts, ...s.holes], s.n1, 1);
  mid.forEach((m, k) => { const z = Ls[k + 1][0].n0; for (const q of m.o1) cap(q, z, 1, m.P); for (const q of m.o2) cap(q, z, -1, m.P); });
  Ls.forEach((L, k) => { for (const s of L) [s.pts, ...s.holes].forEach((r0, h) => {
    const r = area2(r0) > 0 ? r0 : [...r0].reverse(), sg = h ? -1 : 1;
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], d = [b[0] - a[0], b[1] - a[1]], lo = k ? on(a, b, mid[k - 1].P) : [], hi = mid[k] ? on(a, b, mid[k].P) : [];
      put([[...at([a, ...lo, b], s.n0), ...at([a, ...hi, b], s.n1).reverse()]], sub(at([[a[0] + d[1] * sg, a[1] - d[0] * sg]], s.n0)[0], at([a], s.n0)[0])); });
  }); });
  return { faces, cyl: [] };
}
// Деталь → тела { faces: [{ loops: [[точки]…] — первый контур внешний, n: наружу }] }
export function facesOf(p, list = null) {
  const all = solidsOf(p);
  if (list?.length) { // круглые вырезы в контуре — это сверления: пробуем настоящими цилиндрами, не вышло — остаются гранёными
    const circ = [], S = all.map((s) => ({ ...s, holes: s.holes.filter((h) => { const c = circleOf(h); if (c) circ.push(ringAt({ ...s, bev: null }, [c.c], (s.n0 + s.n1) / 2)[0].concat(c.r)); return !c; }) }));
    if (circ.length) {
      const B = bodies(S), ok = list.every((h) => h.run || B.some((b) => drill(b, h))), cy = B.flatMap((b) => b.cyl);
      if (ok && circ.every((q) => cy.some((c) => { const w = sub(q.slice(0, 3), c.a), t = dot(w, c.dir); return Math.abs(c.r - q[3]) < 0.02 * c.r + 0.02 && len(sub(w, c.dir.map((v) => v * t))) < 0.05 && t > -0.05 && t < c.depth + 0.05; }))) return Object.assign(B, { done: list.filter((h) => !h.run).length });
    }
  }
  return bodies(all);
}
const circleOf = (l) => { if (l.length < 16) return null; const c = [0, 1].map((k) => l.reduce((a, q) => a + q[k], 0) / l.length), R = l.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])), r = Math.max(...R); return r - Math.min(...R) < 0.02 * r ? { c, r } : null; };
function bodies(all) {
  const S = all.map((s) => ({ ...s, pts: clean(s.pts), holes: s.holes.map(clean).filter((h) => h.length > 2) })).filter((s) => s.pts.length > 2 && s.n1 - s.n0 > 0.005);
  const flip = (l) => [...l].reverse(), ccw = (l) => (area2(l) > 0 ? l : flip(l)), cw = (l) => (area2(l) < 0 ? l : flip(l));
  // карманы: слои с одним наружным контуром сшиваются в одно тело; иначе (четверть по краю) — тело на слой
  const merge = S.length > 1 && !S[0].bev && S.every((s, i) => same(s.pts, S[0].pts) && (!i || Math.abs(s.n0 - S[i - 1].n1) < 0.01));
  if (!merge && S.length > 1 && !S[0].bev) return [stack(S)]; // паз до края, четверть: слои разной формы — всё равно одно тело
  const groups = merge ? [S] : S.map((s) => [s]);
  return groups.map((G) => {
    const faces = [], s0 = G[0], sN = G.at(-1), out = ccw(s0.pts);
    const put = (loops, want) => { const n = newell(loops[0]), ok = dot(n, want) > 0; faces.push({ loops: ok ? loops : loops.map(flip), n: ok ? n : n.map((v) => -v) }); };
    const up = (() => { const b = ringAt({ ...s0, bev: null }, [s0.pts[0]], s0.n0 + 1)[0], c = ringAt({ ...s0, bev: null }, [s0.pts[0]], s0.n0)[0]; return nrm(sub(b, c)); })();
    const wall = (ring, s, z0, z1, outer) => {
      const A = ringAt(s, ring, z0), B = ringAt(s, ring, z1), N = ring.length;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N, d = [ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]], o2 = outer ? [d[1], -d[0]] : [-d[1], d[0]], base = { ...s, bev: null };
        const w = sub(ringAt(base, [[ring[i][0] + o2[0], ring[i][1] + o2[1]]], z0)[0], ringAt(base, [ring[i]], z0)[0]);
        put([[A[i], A[j], B[j], B[i]]], w);
      }
    };
    wall(out, { ...s0, n0: s0.n0 }, s0.n0, sN.n1, true);
    const holesOf = (s) => s.holes.map((h) => ccw(h));
    const cap = (s, z, dir, outer, inner) => put([ringAt(s, outer, z), ...inner.map((h) => ringAt(s, cw(h), z))], up.map((v) => v * dir));
    cap(s0, s0.n0, -1, out, holesOf(s0)); cap(sN, sN.n1, 1, out, holesOf(sN));
    // стенки вырезов: одинаковый вырез в соседних слоях — одна стенка
    const runs = []; G.forEach((s, k) => { for (const h of holesOf(s)) { const r = runs.find((q) => q.k === k - 1 && same(q.h, h)); if (r) { r.k = k; r.z1 = s.n1; } else runs.push({ h, k, z0: s.n0, z1: s.n1, s }); } });
    for (const r of runs) wall(r.h, r.s, r.z0, r.z1, false);
    for (let k = 1; k < G.length; k++) { // дно и потолок карманов на границе слоёв
      const a = holesOf(G[k - 1]), b = holesOf(G[k]), z = G[k].n0, only = (x, y) => x.filter((h) => !y.some((q) => same(h, q)));
      const oa = only(a, b), ob = only(b, a);
      for (const h of ob) if (!oa.some((q) => inPoly(q, h[0]))) cap(G[k], z, 1, h, a.filter((q) => inPoly(h, q[0]) && !same(q, h))); // вырез есть только сверху: видно дно
      for (const h of oa) if (!ob.some((q) => inPoly(q, h[0]))) cap(G[k], z, -1, h, b.filter((q) => inPoly(h, q[0]) && !same(q, h)));
    }
    return { faces, cyl: [] };
  });
}
// Отверстие: плоская грань, на которой оно начинается, получает круглый вырез; глухое — цилиндр с дном, сквозное — до обратной грани
function drill(body, h) {
  const d = nrm(h.dir), r = h.d / 2, ends = [add(h.c, d, -h.len / 2), add(h.c, d, h.len / 2)], hit = (pt) => {
    for (const f of body.faces) {
      if (Math.abs(Math.abs(dot(f.n, d)) - 1) > 1e-4) continue;
      const o = f.loops[0][0], t = dot(sub(o, pt), f.n) * Math.sign(dot(f.n, d)); if (Math.abs(t) > 1.2) continue; // метка чуть выступает над гранью
      const c = add(pt, d, t), u = nrm(sub(f.loops[0][1], o)), v = cr(f.n, u), two = (q) => { const w = sub(q, o); return [dot(w, u), dot(w, v)]; }, L = f.loops.map((l) => l.map(two)), q = two(c);
      if (inPoly(L[0], q) && L.slice(1).some((l) => inPoly(l, q))) body.open = true; // отверстие уже прорезано контуром
      if (!inPoly(L[0], q) || L.slice(1).some((l) => inPoly(l, q))) continue;
      const near = L.some((l) => l.some((a, i) => { const b = l[(i + 1) % l.length], e = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1))); return Math.hypot(q[0] - a[0] - e[0] * k, q[1] - a[1] - e[1] * k) < r + 0.05; }));
      if (near || (f.circ || []).some((x) => len(sub(x.c, c)) < r + x.r + 0.05)) return null;
      return { f, c };
    }
    return undefined;
  };
  const a = hit(ends[0]), b = hit(ends[1]); if (a === null || b === null || (!a && !b)) return false;
  const top = a || b, dn = a ? d : d.map((v) => -v), depth = a && b ? len(sub(b.c, a.c)) : (() => { const e = a ? ends[1] : ends[0]; return Math.abs(dot(sub(e, top.c), dn)); })();
  if (depth < 0.3) return false;
  const c = { a: top.c, dir: dn, r, depth, thr: !!(a && b), far: a && b ? b.c : add(top.c, dn, depth) };
  (top.f.circ ||= []).push({ c: c.a, r, cyl: c, end: 0 }); if (c.thr) (b.f.circ ||= []).push({ c: c.far, r, cyl: c, end: 1 });
  body.cyl.push(c); return true;
}

const enc = (s) => { // кириллица — \X2\....\X0\, как требует стандарт
  let o = '', run = ''; const end = () => { if (run) { o += `\\X2\\${run}\\X0\\`; run = ''; } };
  for (const ch of String(s ?? '')) { const k = ch.codePointAt(0); if (k >= 32 && k < 127) { end(); o += ch === "'" ? "''" : ch === '\\' ? '\\\\' : ch; } else if (k < 0x10000) run += k.toString(16).toUpperCase().padStart(4, '0'); } end(); return o;
};
const F = (v) => { const s = (Math.round(v * 1e5) / 1e5 || 0).toString(); return /e/.test(s) ? (+s).toFixed(8) : s.includes('.') ? s : `${s}.`; }, FN = (v) => { const s = (Math.abs(v) < 1e-12 ? 0 : v).toFixed(12).replace(/0+$/, ''); return s === '-0.' ? '0.' : s; };
// parts — детали, colors: (деталь) → '#rrggbb', holes — карта присадки или null
export function toSTEP(name, parts, { colors = () => '#d9d4ca', holes = null, nameOf = (p) => p.name, date = new Date() } = {}) {
  const L = [], E = (t) => { L.push(t); return `#${L.length}`; }, dirs = new Map(), dir = (n) => { const k = [n[0], -n[2], n[1]].map(FN).join(','); if (!dirs.has(k)) dirs.set(k, E(`DIRECTION('',(${k}))`)); return dirs.get(k); }, Z = ([x, y, z]) => [x, -z, y], pt = (c) => E(`CARTESIAN_POINT('',(${Z(c).map(F).join(',')}))`); // в CAD вверх смотрит ось Z
  const axis = (c, z, x) => E(`AXIS2_PLACEMENT_3D('',${pt(c)},${dir(z)},${dir(x)})`), app = E("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
  E(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
  const prod = E(`PRODUCT('${enc(name)}','${enc(name)}','',(${E(`PRODUCT_CONTEXT('',${app},'mechanical')`)}))`); E(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${prod}))`);
  const def = E(`PRODUCT_DEFINITION('design','',${E(`PRODUCT_DEFINITION_FORMATION('','',${prod})`)},${E(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`)})`), shp = E(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
  const mm = E('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), rad = E('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), sr = E('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())'), unc = E(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03),${mm},'distance_accuracy_value','')`);
  const ctx = E(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`);
  const marks = new Map((holes ? holeMarks(parts, holes) : []).map((q) => [q.key, q.list])), solids = [], styled = [], cols = new Map(); let nh = 0, skip = 0;
  const colour = (hex) => { if (!cols.has(hex)) { const v = [1, 3, 5].map((i) => F(parseInt(hex.slice(i, i + 2), 16) / 255)); cols.set(hex, E(`PRESENTATION_STYLE_ASSIGNMENT((${E(`SURFACE_STYLE_USAGE(.BOTH.,${E(`SURFACE_SIDE_STYLE('',(${E(`SURFACE_STYLE_FILL_AREA(${E(`FILL_AREA_STYLE('',(${E(`FILL_AREA_STYLE_COLOUR('',${E(`COLOUR_RGB('',${v.join(',')})`)})`)}))`)})`)}))`)})`)}))`)); } return cols.get(hex); };
  for (const p of parts) {
    if (p.fake || !p.box || !p.box.slice(3).every((v) => v > 0)) continue;
    const list = marks.get(p.key) || [], bodies = facesOf(p, list); if (bodies.done) nh += bodies.done;
    for (const h of bodies.done ? list.filter((q) => q.run) : list) { if (h.run) { skip++; continue; } for (const b of bodies) b.open = false; if (bodies.some((b) => drill(b, h)) || bodies.some((b) => b.open)) nh++; else skip++; }
    for (const b of bodies) {
      const vs = new Map(), es = new Map(), kk = (q) => q.map((v) => Math.round(v * 200)).join(','), vtx = (q) => { const k = kk(q); if (!vs.has(k)) vs.set(k, { id: E(`VERTEX_POINT('',${pt(q)})`), p: q }); return vs.get(k); };
      const edge = (a, c) => { const A = vtx(a), B = vtx(c); if (A === B) return null; const r = es.get(`${B.id}${A.id}`); if (r) return E(`ORIENTED_EDGE('',*,*,${r},.F.)`); let e = es.get(`${A.id}${B.id}`); if (!e) { const d = sub(B.p, A.p); e = E(`EDGE_CURVE('',${A.id},${B.id},${E(`LINE('',${pt(A.p)},${E(`VECTOR('',${dir(nrm(d))},1.)`)})`)},.T.)`); es.set(`${A.id}${B.id}`, e); } return E(`ORIENTED_EDGE('',*,*,${e},.T.)`); };
      // окружности: одно ребро на торец цилиндра; направление — против часовой, если смотреть навстречу dir
      for (const c of b.cyl) { const z = c.dir, x = nrm(Math.abs(z[0]) < 0.9 ? cr(z, [1, 0, 0]) : cr(z, [0, 1, 0])); c.x = x; c.e = [c.a, c.far].map((q) => { const s = add(q, x, c.r), v = E(`VERTEX_POINT('',${pt(s)})`); return { v, s, id: E(`EDGE_CURVE('',${v},${v},${E(`CIRCLE('',${axis(q, z, x)},${F(c.r)})`)},.T.)`) }; }); c.seam = E(`EDGE_CURVE('',${c.e[0].v},${c.e[1].v},${E(`LINE('',${pt(c.e[0].s)},${E(`VECTOR('',${dir(z)},1.)`)})`)},.T.)`); }
      const oe = (id, t) => E(`ORIENTED_EDGE('',*,*,${id},${t ? '.T.' : '.F.'})`), loop = (l) => E(`EDGE_LOOP('',(${l.join(',')}))`), out = [];
      for (const f of b.faces) {
        const bounds = f.loops.map((l, i) => { const e = l.map((q, k) => edge(q, l[(k + 1) % l.length])).filter(Boolean); return e.length > 2 ? E(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${loop(e)},.T.)`) : null; }); if (!bounds[0]) continue;
        // вырез под отверстие: обход внутреннего контура — по часовой относительно нормали грани
        for (const q of f.circ || []) bounds.push(E(`FACE_BOUND('',${loop([oe(q.cyl.e[q.end].id, dot(q.cyl.dir, f.n) < 0)])},.T.)`));
        const l = f.loops[0]; let x = null; for (let i = 0; i < l.length && !x; i++) { const d = sub(l[(i + 1) % l.length], l[i]); if (len(d) > 0.5) x = nrm(d); } x ||= nrm(sub(l[1], l[0]));
        x = nrm(sub(x, f.n.map((v) => v * dot(x, f.n))));
        out.push(E(`ADVANCED_FACE('',(${bounds.filter(Boolean).join(',')}),${E(`PLANE('',${axis(l[0], f.n, x)})`)},.T.)`));
      }
      for (const c of b.cyl) {
        const cs = E(`CYLINDRICAL_SURFACE('',${axis(c.a, c.dir, c.x)},${F(c.r)})`); // материал снаружи цилиндра — нормаль внутрь отверстия (.F.)
        out.push(E(`ADVANCED_FACE('',(${E(`FACE_OUTER_BOUND('',${loop([oe(c.e[0].id, false), oe(c.seam, true), oe(c.e[1].id, true), oe(c.seam, false)])},.T.)`)}),${cs},.F.)`));
        if (!c.thr) out.push(E(`ADVANCED_FACE('',(${E(`FACE_OUTER_BOUND('',${loop([oe(c.e[1].id, false)])},.T.)`)}),${E(`PLANE('',${axis(c.far, c.dir.map((v) => -v), c.x)})`)},.T.)`));
      }
      const s = E(`MANIFOLD_SOLID_BREP('${enc(nameOf(p))}',${E(`CLOSED_SHELL('',(${out.join(',')}))`)})`); solids.push(s); styled.push(E(`STYLED_ITEM('color',(${colour(colors(p))}),${s})`));
    }
  }
  E(`SHAPE_DEFINITION_REPRESENTATION(${shp},${E(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${E(`AXIS2_PLACEMENT_3D('',${pt([0, 0, 0])},${dir([0, 1, 0])},${dir([1, 0, 0])})`)},${solids.join(',')}),${ctx})`)})`);
  E(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),${ctx})`);
  const text = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Mebel 3D model'),'2;1');\nFILE_NAME('${enc(name)}.step','${date.toISOString().slice(0, 19)}',(''),(''),'Mebel 3D','Mebel 3D','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${L.map((t, i) => `#${i + 1}=${t};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  return { text, solids: solids.length, holes: nh, skipped: skip };
}
