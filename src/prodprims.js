// Корпусная мебель из каталога → простые тела для картинок и предпросмотра в 3D-библиотеке (тот же формат, что в things.js).
// Детали берутся настоящие — те, что построили правила; m тела = отделка детали («#цвет|текстура») или 'glass' / 'mirror' / 'handle'.
import { newProduct, normalizeFree } from './model.js';
import { solve } from './layout.js';
import { build } from './rules.js';

export function productPrims(kind, over = null) {
  const m = over ? newProduct(kind, over) : newProduct(kind);
  if (m.type === 'free') normalizeFree(m);
  solve(m);
  const b = build(m), out = [], glass = /glass|reeded/.test(m.style?.front || '');
  const fin = (p) => (p.look === 'mirror' ? 'mirror' : p.mat === 'glass' || p.look === 'glass' ? 'glass' : `${p.color || '#dddddd'}${p.texture ? `|${p.texture}` : ''}`);
  for (const p of b.parts) {
    if (!p.box || p.mat === 'hw' || !(p.box[3] > 0 && p.box[4] > 0 && p.box[5] > 0)) continue;
    const [x, y, z, w, h, d] = p.box, f = fin(p), front = p.mat === 'front', door = /Двер/.test(p.name || ''), q = p.tilt ? { tilt: [p.tilt.ax, p.tilt.deg, [x + w / 2, y + h / 2, z + d / 2]] } : {};
    if (p.prism) out.push({ t: 'x', m: f, pts: p.prism.pts, hole: p.prism.holes?.[0], ax: 'y', at: p.prism.y0, h: p.prism.h, r: 1.5 });
    else if (p.face && !p.tilt) { const ax = p.face.ax, o = p.box, P = p.face.pts, pts = ax === 0 ? P.map(([u, v]) => [o[2] + v, o[1] + u]) : ax === 1 ? P.map(([u, v]) => [o[0] + u, o[2] + v]) : P.map(([u, v]) => [o[0] + u, o[1] + v]); out.push({ t: 'x', m: f, pts, ax: 'xyz'[ax], at: o[ax], h: o[ax + 3], r: 1 }); }
    else if (front && door && glass && f !== 'mirror' && w > 160 && h > 160) { // стекло в рамке
      const e = 55; out.push(...[[x, y, e, h], [x + w - e, y, e, h], [x + e, y, w - 2 * e, e], [x + e, y + h - e, w - 2 * e, e]].map(([a, c, ww, hh]) => ({ t: 'b', m: f, s: [a, c, z, ww, hh, d], r: 1.5 })), { t: 'b', m: 'glass', s: [x + e, y + e, z + d / 2 - 2, w - 2 * e, h - 2 * e, 4], r: 0.5 });
    } else out.push({ t: 'b', m: f, s: [x, y, z, w, h, d], r: front ? 2 : 1, ...q });
    // ручка — брусок: у двери против петель, у ящика посередине
    if (front && !p.noHandle && !p.tilt && !/Дверь-купе|цоколь/i.test(p.name || '') && (door || /ящик/i.test(p.name || '')) && !m.style?.gola && m.style?.handle !== 'push') {
      const Z = z + d, bar = (a, c, ww, hh) => out.push({ t: 'b', m: 'handle', s: [a, c, Z + 18, ww, hh, 9], r: 3 }, ...(ww > hh ? [[a + 8, c], [a + ww - 16, c]] : [[a, c + 8], [a, c + hh - 16]]).map(([i, j]) => ({ t: 'b', m: 'handle', s: [i, j, Z, 8, 8, 20], r: 2 })));
      if (!door || p.mech === 'lift' || p.mech === 'flap') { const l = Math.min(w * 0.4, 160); bar(x + w / 2 - l / 2, p.mech === 'lift' ? y + 36 : p.mech === 'flap' || !door ? y + h - Math.min(44, h / 2 + 4) : y + h / 2, l, 9); }
      else { const l = Math.min(h * 0.3, 180); bar(p.hinge === 'r' ? x + 36 : x + w - 45, h > 1300 ? y + Math.min(950, h / 2) : y > 1000 ? y + 40 : y + h - l - 40, 9, l); }
    }
  }
  for (const e of b.extras || []) if (e.type === 'rail' && e.x1 > e.x0) out.push({ t: 'c', m: 'steel', o: [e.x0, e.y, e.z], r: 12, r2: 12, h: e.x1 - e.x0, ax: 'x' });
  const cyl = (x, y, z, r, h) => out.push({ t: 'c', m: 'steel', o: [x, y, z], r, r2: r, h, ax: 'y' });
  if (m.frame) for (const e of b.extras || []) {
    if (e.type === 'leg') cyl(e.x, 0, e.z, e.r || 20, e.h);
    if (e.type === 'pole') { cyl(e.x, 12, e.z, 38, e.h - 12); cyl(e.x, 0, e.z, e.base, 12); }
    if (e.type === 'hook') { out.push({ t: 'b', m: 'handle', s: [e.x - 8, e.y - 45, e.z, 16, 60, 6], r: 2 }, { t: 'b', m: 'handle', s: [e.x - 5, e.y - 40, e.z + 6, 10, 10, 34], r: 3 }); }
    if (e.type === 'slab') out.push({ t: 'b', m: `${e.color}${e.soft ? '|fabric' : ''}`, s: e.box, r: e.soft || 2 });
  }
  return { prims: out, size: [m.W, m.H, m.D], place: m.rules?.base === 'none' ? 'wall' : 'floor' };
}
