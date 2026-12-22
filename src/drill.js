// Карта присадки: отверстия на каждой детали по типовым правилам.
// Координаты в системе детали: x — вдоль длины (L), y — вдоль ширины (Wd), мм.
// face: 'A' — пласть (рисуется сплошным кругом), 'B' — внутренняя сторона фасада (пунктир), 'E1'…'E4' — торцы (x = 0, x = L, y = 0, y = Wd); side — понятное название стороны.
// Правила упрощённые (система 32): конфирмат Ø7/Ø5, чашка петли Ø35, планка петли и направляющие Ø5.

import { at } from './cfg.js';
import { HINGES } from './compat.js';
import { actOf, handleOf, HANDLES, runGap, hwSysOf } from './model.js';
import { hingeAt } from './rules.js';
import { pointHoles, thickAx, uvOf, holeVol } from './joints.js';
import { SIDES, toPart } from './machine.js';
import { hangHoles } from './hang.js';
import { faceAxes } from './shape.js';

const R1 = (v) => Math.round(v * 10) / 10;
const thinAxis = (b) => { const [, , , w, h, d] = b; return w <= h && w <= d ? 'x' : h <= d ? 'y' : 'z'; };

// где полкодержатели по глубине: сзади — от края полки, спереди — от передней кромки боковины (pinFront) или тоже от края полки
export const pinRow = (r, sz, sd, vp) => [sz + (r.pinBack || 50), r.pinFront > 0 ? Math.min(sz + sd - 6, vp.box[2] + vp.box[5] - r.pinFront) : sz + sd - 50];
// Толкатель push-to-open: корпус 76 × 14 мм лежит под крышей или полкой (если их нет — на дне) у края двери, дальнего от петель.
// Типовой, на двух саморезах; у Blum TIP-ON место и сверление — по паспорту. → { p — деталь, x, z — середина корпуса, y — её пласть, n — куда от неё } или null
export function pushAt(m, dp, parts) {
  if (dp.name !== 'Дверь' || dp.ang || (dp.mech || 'hinge') !== 'hinge' || actOf(m, dp.key) !== 'push') return null;
  const [dx, dy, dz, dw, dh] = dp.box, h0 = dp.hs || dh, x = dp.hinge === 'r' ? dx + 70 : dx + dw - 70;
  const flat = parts.filter((p) => p.group === 'Корпус' && p.mat === 'body' && !p.tilt && !p.form && thinAxis(p.box) === 'y' && p.box[0] < x - 10 && p.box[0] + p.box[3] > x + 10 && p.box[2] + p.box[5] > dz - 90);
  const up = flat.filter((p) => Math.abs(p.box[1] - dy - h0) < 45).sort((a, b) => Math.abs(a.box[1] - dy - h0) - Math.abs(b.box[1] - dy - h0))[0];
  const dn = !up && flat.filter((p) => Math.abs(p.box[1] + p.box[4] - dy) < 45)[0], p = up || dn;
  return p ? { p, x, y: up ? p.box[1] : p.box[1] + p.box[4], z: Math.min(p.box[2] + p.box[5], dz) - 42, n: up ? -1 : 1 } : null;
}
export function drillMap(m, built) {
  const parts = built.parts, holes = new Map(parts.map((p) => [p.key, []]));
  const add = (p, h) => holes.get(p.key).push(h);
  const vert = parts.filter((p) => (p.group === 'Корпус') && thinAxis(p.box) === 'x');

  // 1. Крепёж стыков: отверстия в обеих деталях каждого стыка (joints.js)
  for (const j of built.joints || []) for (const q of j.pts) for (const h of pointHoles(j, q, m.H)) {
    const p = h.p, ax = thickAx(p), [ua, va] = faceAxes(ax), loc = toPart(p, p.box[3 + ua], p.box[3 + va]);
    const uv = uvOf(p, h.at), [x, y] = loc(uv), o = { x: R1(x), y: R1(y), d: h.d, depth: h.depth, note: h.note, by: h.by, ...(h.open ? { open: true } : {}) };
    if (h.len) { const st = [0, 0]; st[h.run === ua ? 0 : 1] = 1; const z = loc([uv[0] + st[0], uv[1] + st[1]]); o.len = R1(h.len); o.dir = Math.abs(z[0] - x) > 0.5 ? 'x' : 'y'; }
    if (h.on !== 'end') { add(p, { ...o, face: 'A', side: SIDES[ax][h.n > 0 ? '+' : '-'] }); continue; }
    // торец: по какой стороне детали стык
    const step = [0, 0]; step[j.ax === ua ? 0 : 1] = -h.n; // внутрь детали
    const inn = loc([uv[0] + step[0], uv[1] + step[1]]), e = inn[0] > x + 0.5 ? 0 : inn[0] < x - 0.5 ? 1 : inn[1] > y + 0.5 ? 2 : 3;
    add(p, { ...o, ...(e === 0 ? { x: 0 } : e === 1 ? { x: p.L } : e === 2 ? { y: 0 } : { y: p.Wd }), face: `E${e + 1}`, side: `торец ${SIDES[j.ax][h.n > 0 ? '+' : '-']}` });
  }

  // 2. Двери: чашки петель Ø35 на двери, ответные планки Ø5 на боковине/перегородке.
  for (const dp of parts.filter((p) => p.name === 'Дверь')) {
    const [dx, dy, , dw, dh] = dp.box;
    const n = dp.hinges ?? 2;
    if (dp.mech === 'lift' || dp.mech === 'flap') {
      // подъёмная — петли по верхнему краю, откидная — по нижнему; ответные планки ставит механизм
      const xs = Array.from({ length: n }, (_, i) => 100 + ((dw - 200) * i) / Math.max(1, n - 1));
      for (const xx of xs) add(dp, { x: dp.mech === 'lift' ? dh - 22.5 : 22.5, y: xx, d: 35, depth: 12, face: 'B', side: 'внутренняя сторона', note: 'чашка петли' });
      handleHoles(m, dp, add, 'door');
      continue;
    }
    const ys = hingeAt(dp, dh);
    if (dp.ang && dp.ang !== 'std') { cornerHinge(dp, ys, parts, add); handleHoles(m, dp, add, 'door'); continue; }
    const edgeX = dp.hinge === 'r' ? dx + dw : dx;
    if (HINGES[dp.hm]?.flat) { // без чашки: крыло на двух саморезах
      for (const yy of ys) for (const o of [-16, 16]) add(dp, { x: yy + o, y: dp.hinge === 'r' ? dw - 25 : 25, d: 2.5, depth: Math.min(10, dp.T - 3), face: 'B', side: 'внутренняя сторона', note: 'саморез петли' });
    } else for (const yy of ys) add(dp, { x: yy, y: dp.hinge === 'r' ? dw - 22.5 : 22.5, d: 35, depth: 12, face: 'B', side: 'внутренняя сторона', note: 'чашка петли' });
    // стойка, на которой висит дверь: ближайшая к кромке петель (боковина или перегородка; перегородка
    // может быть чуть ниже двери — дверь накладывается на крышу), не дальше 60 мм от кромки
    const vp = vert.filter((v) => v.box[1] <= dy + dh / 2 && v.box[1] + v.box[4] >= dy + dh / 2 && Math.abs(v.box[0] + v.box[3] / 2 - edgeX) < 60)
      .sort((a, b) => Math.abs(a.box[0] + a.box[3] / 2 - edgeX) - Math.abs(b.box[0] + b.box[3] / 2 - edgeX))[0];
    if (vp && dp.fold !== 2) { // у второй половины гармошки петли к первой половине, не к корпусу
      // планка — на той пласти стойки, что смотрит внутрь проёма двери: петли слева → правая сторона стойки
      const side = dp.hinge === 'r' ? 'левая сторона' : 'правая сторона';
      for (const yy of ys) for (const o of [-16, 16]) add(vp, { x: dy + yy + o - vp.box[1], y: plateY(dp, vp), d: 5, depth: 12, face: 'A', side, note: 'планка петли' });
    }
    handleHoles(m, dp, add, 'door');
  }

  // Навесы: два самореза в пласть боковины или в её задний торец (ушко)
  for (const q of built.hang?.thru || []) {
    const p = parts.find((x) => x.key === q.p.key); if (!p) continue;
    const [fa, fb] = faceAxes(q.ax), [x, y] = toPart(p, p.box[3 + fa], p.box[3 + fb])(uvOf(p, q.v));
    add(p, { x: R1(x), y: R1(y), d: 8, depth: 'сквозное', face: 'A', side: SIDES[q.ax][q.s > 0 ? '+' : '-'], note: 'к стене' });
  }
  for (const q0 of built.hang?.items || []) {
    const p = parts.find((x) => x.key === q0.p.key); if (!p) continue;
    const q = { ...q0, p }, [fa, fb] = faceAxes(q.ax), locOf = toPart(p, p.box[3 + fa], p.box[3 + fb]);
    for (const v of hangHoles(q)) {
      const uv = uvOf(p, v), [x, y] = locOf(uv);
      if (!q.flat) add(p, { x: R1(x), y: R1(y), d: 2.5, depth: 12, face: 'A', side: SIDES[q.ax][q.s > 0 ? '+' : '-'], note: 'навес' });
      else { const e = x < 0.6 ? 1 : x > p.L - 0.6 ? 2 : y < 0.6 ? 3 : 4; add(p, { x: R1(x), y: R1(y), d: 2.5, depth: 25, face: `E${e}`, side: 'задний торец', note: 'ушко навеса' }); }
    }
  }
  // Толкатели «от нажатия» — под крышей или полкой
  for (const dp of parts) {
    const q = pushAt(m, dp, parts); if (!q) continue;
    const loc = toPart(q.p, q.p.box[3], q.p.box[5]);
    for (const o of [-23, 23]) { const [x, y] = loc(uvOf(q.p, [q.x, q.y, q.z + o])); add(q.p, { x: R1(x), y: R1(y), d: 2.5, depth: 10, face: 'A', side: SIDES[1][q.n > 0 ? '+' : '-'], note: 'толкатель push-to-open' }); }
  }

  // 3. Ящики: направляющие на боковине/перегородке, ручка на фасаде.
  for (const bs of parts.filter((p) => p.name === 'Бок ящика')) {
    const [bx, by, bz, bw, , bd] = bs.box;
    const left = bs.key.endsWith('side-l');
    const M = at(m, bs.key.replace(/-side-[lr]$/, '')), gap = runGap(M) + (bs.spacer || 0), under = !!hwSysOf(M).under;
    const faceX = left ? bx - gap : bx + bw + gap;
    const vp = vert.find((v) => Math.abs((left ? v.box[0] + v.box[3] : v.box[0]) - faceX) < 3 && v.box[1] <= by && v.box[1] + v.box[4] >= by);
    if (!vp) continue;
    const front = bz + bd;
    for (const off of [37, 37 + 224, 37 + 448]) if (off < bd - 20) add(vp, { x: by + (under ? 2 : 10) - vp.box[1], y: front - off - vp.box[2], d: 5, depth: 12, face: 'A', side: left ? 'правая сторона' : 'левая сторона', note: under ? 'скрытая направляющая' : 'направляющая' });
  }
  for (const fp of parts.filter((p) => p.name === 'Фасад ящика')) handleHoles(m, fp, add, 'drawer');

  // 4. Съёмные полки: полкодержатели Ø5×10 в боковинах/перегородках по обе стороны полки.
  for (const sp of parts.filter((p) => p.adjustable)) {
    const [sx, sy, sz, sw, , sd] = sp.box;
    for (const [edge, left] of [[sx, true], [sx + sw, false]]) {
      const vp = vert.find((v) => Math.abs((left ? v.box[0] + v.box[3] : v.box[0]) - edge) < 4 && v.box[1] <= sy && v.box[1] + v.box[4] >= sy);
      if (!vp) continue;
      for (const z of pinRow(m.rules, sz, sd, vp)) add(vp, { x: sy - 6 - vp.box[1], y: z - vp.box[2], d: m.rules.pinD || 5, depth: 10, face: 'A', side: left ? 'правая сторона' : 'левая сторона', note: 'полкодержатель' });
    }
  }

  // 5. Обработка вручную и присадка под свою фурнитуру (rules.js кладёт готовое сверление в p.drills)
  for (const p of parts) for (const h of p.drills || []) add(p, { ...h, own: true });

  return holes;
}
// 37 мм от плоскости двери: дверь вкладная или рядом с выступающей секцией — считаем от неё, а не от торца стойки
const plateY = (dp, vp) => vp.Wd - 37 - Math.max(dp.hk === 'inset' ? dp.box[5] : 0, dp.fc > 0 ? vp.box[2] + vp.box[5] - dp.box[2] : 0);
// Петли угловых модулей: чашка на двери, планка — на боку корпуса (dp.post) или на соседней створке (dp.on)
function cornerHinge(dp, ys, parts, add) {
  const tpl = 'по шаблону петли', dw = dp.box[3];
  for (const y of ys) add(dp, { x: y, y: dp.hinge === 'r' ? dw - 22.5 : 22.5, d: 35, depth: 12, face: 'B', side: 'внутренняя сторона', note: 'чашка петли' });
  const post = dp.post && parts.find((q) => q.key === dp.post.key);
  if (dp.on) { // вторая створка: планка на первой, у того края, где они сходятся
    const q = parts.find((x) => x.key === dp.on);
    if (q) for (const y of ys) for (const o of [-16, 16]) add(q, { x: y + o, y: q.hinge === 'r' ? 37 : q.box[3] - 37, d: 5, depth: 12, face: 'B', side: 'внутренняя сторона', note: `планка петли, ${tpl}` });
  }
  if (post) {
    const ax = thickAx(post), low = post.box[ax] + post.box[ax + 3] / 2 < (ax ? dp.box[2] : dp.box[0]) + (ax ? dp.box[5] : dp.box[3]) / 2, n = low ? '+' : '-';
    const back = post.edges[1] > post.edges[0]; // зеркальный бок: передний край — в начале ширины
    for (const y of ys) for (const o of [-16, 16]) add(post, { x: dp.box[1] + y + o - post.box[1], y: back ? 37 : post.Wd - 37, d: 5, depth: 12, face: 'A', side: SIDES[ax][n], note: dp.post.skew ? `планка петли, ${tpl}` : 'планка петли' });
  }
}
// Отверстия под фурнитуру в боковинах и перегородках как объёмы в мм изделия — их обходит крепёж стыков (joints.js)
export function takenHoles(m, parts) {
  const out = [];
  for (const [key, hs] of drillMap(m, { parts, joints: [] })) {
    const p = parts.find((q) => q.key === key);
    if (!p || p.tilt || (thickAx(p) !== 0 && !(m.type === 'corner' && thickAx(p) === 2 && /^side/.test(p.key)))) continue;
    const z2 = thickAx(p) === 2;
    for (const h of hs) if (!h.own && h.face === 'A') {
      const n = /правая|справа|спереди/.test(h.side || '') ? 1 : -1;
      if (z2) out.push(holeVol({ p, at: [p.box[0] + h.y, p.box[1] + h.x, p.box[2] + (n > 0 ? p.box[5] : 0)], d: h.d, depth: h.depth, n }, 2));
      else out.push(holeVol({ p, at: [p.box[0] + (n > 0 ? p.box[3] : 0), p.box[1] + h.x, p.box[2] + h.y], d: h.d, depth: h.depth, n }, 0));
    }
  }
  return out;
}
// сколько сверлений (перфорация — одна запись на много отверстий)
// Паз под ламель, рейку или скрытую стяжку (h.len) — прямоугольник [x, y, w, h] в системе детали; в торце — вглубь детали
export function slotRect(h, p) {
  const L = h.len / 2, r = h.d / 2, d = +h.depth || 0;
  if (h.face[0] === 'E') return { E1: [0, h.y - L, d, h.len], E2: [p.L - d, h.y - L, d, h.len], E3: [h.x - L, 0, h.len, d], E4: [h.x - L, p.Wd - d, h.len, d] }[h.face];
  return h.dir === 'x' ? [h.x - L, h.y - r, h.len, h.d] : [h.x - r, h.y - L, h.d, h.len];
}
export const holeName = (h) => (h.len ? `паз ${String(Math.round(h.len)).replace('.', ',')}×${String(h.d).replace('.', ',')}` : `Ø${String(Math.round(h.d * 10) / 10).replace('.', ',')}`);
export const holeCount = (hs) => hs.reduce((a, h) => a + (h.all ? h.all.length : 1), 0);

// Высота ручки на двери (от низа двери): у высоких — около 1000 мм от пола, у навесных — внизу, иначе по центру.
function handleX(m, p) {
  if (m.rules.base === 'none') return Math.min(80, p.L / 2);
  if (p.L > 1200) return Math.max(150, Math.min(p.L - 150, 1000 - p.box[1]));
  return p.L / 2;
}

// Где ручка и как повёрнута, в системе детали (x — вдоль L, y — вдоль Wd).
// vertical — вертикально в мире. У двери L — высота, у фасада ящика L — ширина.
// Распашная дверь: у края против петель; подъёмная — внизу по центру; откидная — вверху по центру.
export function handleGeom(m, p) {
  const h0 = HANDLES[handleOf(m, p.key)], hp = m.doorCfg?.[p.key]?.hp;
  if (m.doorCfg?.[p.key]?.handle === 'none') return null;
  // своё межцентровое расстояние: скоба становится длиннее или короче на ту же величину
  const cc0 = h0.holes.length > 1 ? h0.holes[1] - h0.holes[0] : 0, cc = cc0 && hp?.cc > 0 ? +hp.cc : cc0;
  const h = cc === cc0 ? h0 : { ...h0, holes: [-cc / 2, cc / 2], len: h0.len + cc - cc0 };
  const g = autoHandle(m, p, h);
  // длинная ручка на низкой или узкой двери: сдвигаем к середине, чтобы отверстия не вышли за край
  if (g && h.holes.length) { const e = Math.max(...h.holes.map(Math.abs)) + 20, fit = (v, len) => (len < 2 * e ? len / 2 : Math.min(len - e, Math.max(e, v))); if ((p.name === 'Дверь') === g.vertical) g.x = fit(g.x, p.L); else g.y = fit(g.y, p.Wd); }
  if (!g || !hp) return g;
  // своё место: hp.x — от низа (двери) или от левого края (ящика), hp.y — вторая координата; ax/ay — от какого края
  const at = (a, v, len, d) => (v == null || v === '' ? d : a === 1 ? len / 2 + +v : a === 2 ? len - v : +v);
  // отверстия не выходят за фасад: место ограничено, даже если дверь потом стала меньше
  const a = ((+hp.rot || 0) * Math.PI) / 180, span = Math.max(0, ...h.holes.map(Math.abs)), alongX = (p.name === 'Дверь') === g.vertical;
  const lim = (v, len, q) => { const e = span * Math.abs(q) + 8; return len < 2 * e ? len / 2 : Math.min(len - e, Math.max(e, v)); };
  return { ...g, x: lim(at(hp.ax, hp.x, p.L, g.x), p.L, alongX ? Math.cos(a) : Math.sin(a)), y: lim(at(hp.ay, hp.y, p.Wd, g.y), p.Wd, alongX ? Math.sin(a) : Math.cos(a)), rot: +hp.rot || 0 };
}
function autoHandle(m, p, h) {
  if (p.name === 'Дверь') {
    if (p.fold === 1 || p.noHandle) return null; // у гармошки ручка на второй половине
    const mech = p.mech || 'hinge';
    const vertical = p.handleDir === 'v' ? true : p.handleDir === 'h' ? false : mech === 'hinge' || mech === 'fold';
    if (mech === 'lift') return { x: 60, y: p.Wd / 2, vertical, h };
    if (mech === 'flap') return { x: p.L - 60, y: p.Wd / 2, vertical, h };
    const half = vertical ? 0 : Math.min((h.len || 0) / 2, p.Wd / 3);
    return { x: handleX(m, p), y: p.hinge === 'r' ? 40 + half : p.Wd - 40 - half, vertical, h };
  }
  if (p.name === 'Фасад ящика') return { x: p.L / 2, y: p.Wd / 2, vertical: p.handleDir === 'v', h };
  return null;
}
// Дырки ручки: вдоль вертикали мира. У двери это ось x детали, у ящика — ось y.
function handleHoles(m, p, add) {
  const g = handleGeom(m, p);
  if (!g || !g.h.holes.length) return;
  const alongX = (p.name === 'Дверь') === g.vertical;
  const a = ((g.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), R = (v) => Math.round(v * 10) / 10;
  for (const o of g.h.holes) add(p, { x: R(g.x + (alongX ? o * c : -o * s)), y: R(g.y + (alongX ? o * s : o * c)), d: 5, depth: 'сквозное', face: 'A', side: 'лицо, насквозь', note: g.h.name.toLowerCase() });
}

// Где на детали стоит ручка (для 3D): центр в системе детали и ориентация в мире.
export function handlePlace(m, p) {
  const g = handleGeom(m, p);
  if (!g || !g.h.len) return null;
  return { x: g.x, y: g.y, vertical: g.vertical, len: g.h.len, kind: handleOf(m, p.key), rot: g.rot || 0, span: Math.max(0, ...g.h.holes.map(Math.abs)) };
}
