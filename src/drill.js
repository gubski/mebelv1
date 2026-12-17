// Карта присадки: отверстия на каждой детали по типовым правилам.
// Координаты в системе детали: x — вдоль длины (L), y — вдоль ширины (Wd), мм.
// face: 'A' — пласть (рисуется сплошным кругом), 'B' — внутренняя сторона фасада (пунктир), 'E1'/'E2' — торцы; side — понятное название стороны.
// Правила упрощённые (система 32): конфирмат Ø7/Ø5, чашка петли Ø35, планка петли и направляющие Ø5.

import { HANDLES, runGap, hwSysOf } from './model.js';

const EPS = 1.5;
const thinAxis = (b) => { const [, , , w, h, d] = b; return w <= h && w <= d ? 'x' : h <= d ? 'y' : 'z'; };
const along = (D) => (D > 600 ? [50, D / 2, D - 50] : [50, D - 50]);

export function drillMap(m, built) {
  const parts = built.parts, holes = new Map(parts.map((p) => [p.key, []]));
  const add = (p, h) => holes.get(p.key).push(h);
  const vert = parts.filter((p) => (p.group === 'Корпус') && thinAxis(p.box) === 'x');
  const horiz = parts.filter((p) => p.group === 'Корпус' && thinAxis(p.box) === 'y' && p.key !== 'countertop' && !p.adjustable);
  const t = m.rules.t;

  // 1. Конфирматы: горизонтальная деталь упирается торцом в вертикальную.
  for (const hp of horiz) {
    const [hx, hy, hz, hw, , hd] = hp.box;
    for (const vp of vert) {
      const [vx, vy, vz, vw, vh] = vp.box;
      const touchL = Math.abs(hx - (vx + vw)) < EPS, touchR = Math.abs(hx + hw - vx) < EPS;
      if (!touchL && !touchR) continue;
      if (hy + t / 2 < vy - EPS || hy + t / 2 > vy + vh + EPS) continue;
      if (m.rules.joint === 'cam') {
        // эксцентрик (минификс) + шкант рядом: шток Ø5 и шкант Ø8 в пласти вертикальной,
        // корпус эксцентрика Ø15 в пласти горизонтальной в 34 мм от торца, канал Ø8 и шкант Ø8 в торце
        const side = touchL ? 'правая сторона' : 'левая сторона', end = touchL ? 'левый торец' : 'правый торец';
        for (const z of along(hd)) {
          const zd = z + (z < hd / 2 ? 32 : -32);
          add(vp, { x: hy + t / 2 - vy, y: z + hz - vz, d: 5, depth: 11, face: 'A', side, note: `шток стяжки → ${hp.name.toLowerCase()}` });
          add(vp, { x: hy + t / 2 - vy, y: zd + hz - vz, d: 8, depth: 12, face: 'A', side, note: `шкант → ${hp.name.toLowerCase()}` });
          add(hp, { x: touchL ? 34 : hp.L - 34, y: z, d: 15, depth: 12.5, face: 'A', side: 'пласть', note: 'корпус эксцентрика' });
          add(hp, { x: touchL ? 0 : hp.L, y: z, d: 8, depth: 34, face: touchL ? 'E1' : 'E2', side: end, note: 'канал штока' });
          add(hp, { x: touchL ? 0 : hp.L, y: zd, d: 8, depth: 30, face: touchL ? 'E1' : 'E2', side: end, note: 'шкант' });
        }
        continue;
      }
      for (const z of along(hd)) {
        // в вертикальной: сквозное Ø7 с той пласти, к которой примыкает полка
        add(vp, { x: hy + t / 2 - vy, y: z + hz - vz, d: 7, depth: 'сквозное', face: 'A', side: touchL ? 'правая сторона' : 'левая сторона', note: `конфирмат → ${hp.name.toLowerCase()}` });
        // в горизонтальной: в торец Ø5×50
        add(hp, { x: touchL ? 0 : hp.L, y: z, d: 5, depth: 50, face: touchL ? 'E1' : 'E2', side: touchL ? 'левый торец' : 'правый торец', note: `конфирмат ← ${vp.name.toLowerCase()}` });
      }
    }
  }

  // 2. Двери: чашки петель Ø35 на двери, ответные планки Ø5 на боковине/перегородке.
  for (const dp of parts.filter((p) => p.name === 'Дверь')) {
    const [dx, dy, , dw, dh] = dp.box;
    const n = dp.hinges || 2;
    if (dp.mech === 'lift' || dp.mech === 'flap') {
      // подъёмная — петли по верхнему краю, откидная — по нижнему; ответные планки ставит механизм
      const xs = Array.from({ length: n }, (_, i) => 100 + ((dw - 200) * i) / Math.max(1, n - 1));
      for (const xx of xs) add(dp, { x: dp.mech === 'lift' ? dh - 22.5 : 22.5, y: xx, d: 35, depth: 12, face: 'B', side: 'внутренняя сторона', note: 'чашка петли' });
      handleHoles(m, dp, add, 'door');
      continue;
    }
    const ys = Array.from({ length: n }, (_, i) => (n === 1 ? dh / 2 : 100 + ((dh - 200) * i) / (n - 1)));
    const edgeX = dp.hinge === 'r' ? dx + dw : dx;
    for (const yy of ys) add(dp, { x: yy, y: dp.hinge === 'r' ? dw - 22.5 : 22.5, d: 35, depth: 12, face: 'B', side: 'внутренняя сторона', note: 'чашка петли' });
    // стойка, на которой висит дверь: ближайшая к кромке петель (боковина или перегородка; перегородка
    // может быть чуть ниже двери — дверь накладывается на крышу), не дальше 60 мм от кромки
    const vp = vert.filter((v) => v.box[1] <= dy + dh / 2 && v.box[1] + v.box[4] >= dy + dh / 2 && Math.abs(v.box[0] + v.box[3] / 2 - edgeX) < 60)
      .sort((a, b) => Math.abs(a.box[0] + a.box[3] / 2 - edgeX) - Math.abs(b.box[0] + b.box[3] / 2 - edgeX))[0];
    if (vp && dp.fold !== 2) { // у второй половины гармошки петли к первой половине, не к корпусу
      const side = vp.box[0] + vp.box[3] / 2 < edgeX ? 'правая сторона' : 'левая сторона';
      for (const yy of ys) for (const o of [-16, 16]) add(vp, { x: dy + yy + o - vp.box[1], y: vp.Wd - 37, d: 5, depth: 12, face: 'A', side, note: 'планка петли' });
    }
    handleHoles(m, dp, add, 'door');
  }

  // 3. Ящики: направляющие на боковине/перегородке, ручка на фасаде.
  for (const bs of parts.filter((p) => p.name === 'Бок ящика')) {
    const [bx, by, bz, bw, , bd] = bs.box;
    const left = bs.key.endsWith('side-l');
    const gap = runGap(m) + (bs.spacer || 0), under = !!hwSysOf(m).under;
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
      for (const z of [sz + 50, sz + sd - 50]) add(vp, { x: sy - 6 - vp.box[1], y: z - vp.box[2], d: 5, depth: 10, face: 'A', side: left ? 'правая сторона' : 'левая сторона', note: 'полкодержатель' });
    }
  }

  return holes;
}

// Высота ручки на двери (от низа двери): у высоких — около 1000 мм от пола, у навесных — внизу, иначе по центру.
function handleX(m, p) {
  if (m.rules.base === 'none') return Math.min(80, p.L / 2);
  if (p.L > 1200) return Math.max(150, Math.min(p.L - 150, 1000 - p.box[1]));
  return p.L / 2;
}

// Где ручка и как повёрнута, в системе детали (x — вдоль L, y — вдоль Wd).
// vertical — вертикально в мире. У двери L — высота, у фасада ящика L — ширина.
// Распашная дверь: у края против петель; подъёмная — внизу по центру; откидная — вверху по центру.
function handleGeom(m, p) {
  const h = HANDLES[m.style?.handle] || HANDLES.any;
  if (p.name === 'Дверь') {
    if (p.fold === 1) return null; // у гармошки ручка на второй половине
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
  for (const o of g.h.holes) add(p, { x: g.x + (alongX ? o : 0), y: g.y + (alongX ? 0 : o), d: 5, depth: 'сквозное', face: 'A', side: 'лицо, насквозь', note: g.h.name.toLowerCase() });
}

// Где на детали стоит ручка (для 3D): центр в системе детали и ориентация в мире.
export function handlePlace(m, p) {
  const g = handleGeom(m, p);
  if (!g || !g.h.len) return null;
  return { x: g.x, y: g.y, vertical: g.vertical, len: g.h.len, kind: m.style.handle };
}
