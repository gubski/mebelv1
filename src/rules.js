// Правила построения: из описания шкафа получаем детали, фурнитуру, предупреждения и сводку.
// Оси: x — слева направо, y — снизу вверх, z — от задней стенки (0) к фасаду (D).

const RUNNERS = [250, 300, 350, 400, 450, 500, 550, 600];

function hingesFor(h) {
  if (h <= 900) return 2;
  if (h <= 1600) return 3;
  if (h <= 2000) return 4;
  return 5;
}

export function build(m) {
  const r = m.rules, t = r.t;
  const parts = [], hardware = {}, warnings = [], extras = [];
  const hw = (name, n = 1) => { hardware[name] = (hardware[name] || 0) + n; };
  // part: размеры детали L×W×толщина, бокс в пространстве, кромки [L1,L2,W1,W2]
  const part = (o) => { parts.push({ id: `p${parts.length + 1}`, ...o }); };
  const body = 'body', front = 'front';

  const { W, H, D } = m;
  const P = r.plinth;
  const n = m.sections.length;

  // Корпус
  part({ name: 'Бок левый', group: 'Корпус', mat: body, L: H, Wd: D, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [0, 0, 0, t, H, D] });
  part({ name: 'Бок правый', group: 'Корпус', mat: body, L: H, Wd: D, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [W - t, 0, 0, t, H, D] });
  part({ name: 'Крыша', group: 'Корпус', mat: body, L: W - 2 * t, Wd: D, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [t, H - t, 0, W - 2 * t, t, D] });
  part({ name: 'Дно', group: 'Корпус', mat: body, L: W - 2 * t, Wd: D, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [t, P, 0, W - 2 * t, t, D] });
  if (P > 0) {
    part({ name: 'Цоколь', group: 'Корпус', mat: body, L: W - 2 * t, Wd: P, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [t, 0, D - t - r.plinthSetback, W - 2 * t, P, t] });
    hw('Конфирмат', 4);
  }
  hw('Конфирмат', 8);

  // Секции
  let x = t;
  const yIn0 = P + t;
  m.sections.forEach((s, si) => {
    const x0 = x, x1 = x + s.w;
    if (si > 0) {
      part({ name: 'Перегородка', group: 'Корпус', mat: body, L: H - P - 2 * t, Wd: D, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [x0 - t, yIn0, 0, t, H - P - 2 * t, D] });
      hw('Конфирмат', 4);
    }
    if (s.w > 900 && t <= 18) warnings.push(`Секция ${si + 1}: полка ${Math.round(s.w)} мм длиннее 900 мм может прогибаться.`);
    if (s.w < 150) warnings.push(`Секция ${si + 1}: ширина ${Math.round(s.w)} мм слишком мала.`);

    // Отсеки и полки
    let y = yIn0;
    const ranges = s.comps.map((c, ci) => {
      const y0 = y, y1 = y + c.h;
      y = y1;
      if (ci < s.comps.length - 1) {
        part({ name: 'Полка', group: 'Корпус', mat: body, L: s.w, Wd: D - r.shelfSetback, T: t, edges: [r.edgeVisible, 0, 0, 0], box: [x0, y1, 0, s.w, t, D - r.shelfSetback], sec: si });
        hw('Конфирмат', 4);
        y += t;
      }
      if (c.h < 100) warnings.push(`Секция ${si + 1}: отсек ${ci + 1} ниже 100 мм.`);
      if (c.fill === 'rail') {
        hw('Штанга Ø25, мм', Math.round(s.w - 4));
        hw('Штангодержатель', 2);
        extras.push({ type: 'rail', x0: x0 + 2, x1: x1 - 2, y: y1 - 60, z: D / 2 });
      }
      return { c, ci, y0, y1 };
    });

    // Задняя стенка: накладная, по одной на секцию
    const bx0 = si === 0 ? 0 : x0 - t / 2, bx1 = si === n - 1 ? W : x1 + t / 2;
    part({ name: 'Задняя стенка', group: 'Задняя стенка', mat: 'back', L: H - P, Wd: bx1 - bx0 - 2, T: r.tBack, edges: [0, 0, 0, 0], box: [bx0 + 1, P, -r.tBack, bx1 - bx0 - 2, H - P, r.tBack] });
    hw('Гвоздь для ХДФ', Math.ceil(((H - P) * 2 + (bx1 - bx0) * 2) / 150));

    // Фасады: соседние отсеки с дверью объединяются в одну дверь (или пару створок)
    const fx0 = si === 0 ? 0 : x0 - t / 2, fx1 = si === n - 1 ? W : x1 + t / 2;
    const cover = (i0, i1) => {
      const yA = i0 === 0 ? ranges[i0].y0 - t : ranges[i0].y0 - t / 2;
      const yB = i1 === s.comps.length - 1 ? ranges[i1].y1 + t : ranges[i1].y1 + t / 2;
      return [yA, yB];
    };
    for (let i = 0; i < ranges.length; i++) {
      const c = ranges[i].c;
      if (c.front === 'door') {
        let j = i;
        while (j + 1 < ranges.length && ranges[j + 1].c.front === 'door') j++;
        const [yA, yB] = cover(i, j);
        const leaves = Math.max(1, s.leaves | 0);
        const wLeaf = (fx1 - fx0 - r.gap * leaves) / leaves;
        const hDoor = yB - yA - r.gap;
        for (let k = 0; k < leaves; k++) {
          const lx = fx0 + r.gap / 2 + k * (wLeaf + r.gap);
          const hingeLeft = leaves === 1 ? si % 2 === 0 : k === 0;
          part({ name: 'Дверь', group: 'Фасады', mat: front, L: hDoor, Wd: wLeaf, T: r.tFront, edges: [r.edgeVisible, r.edgeVisible, r.edgeVisible, r.edgeVisible], box: [lx, yA + r.gap / 2, D, wLeaf, hDoor, r.tFront], door: { hingeLeft }, sec: si });
          hw('Петля накладная', hingesFor(hDoor));
          hw('Ручка', 1);
          if (wLeaf > 600) warnings.push(`Секция ${si + 1}: створка шириной ${Math.round(wLeaf)} мм шире 600 мм.`);
          if (wLeaf < 250) warnings.push(`Секция ${si + 1}: створка шириной ${Math.round(wLeaf)} мм уже 250 мм.`);
        }
        if (hDoor > 2400) warnings.push(`Секция ${si + 1}: дверь высотой ${Math.round(hDoor)} мм выше 2400 мм.`);
        i = j;
      } else if (c.front === 'drawer' && c.fill === 'drawers' && c.drawers > 0) {
        const [yA, yB] = cover(i, i);
        const nd = c.drawers;
        const hF = (yB - yA - r.gap * nd) / nd;
        const wF = fx1 - fx0 - r.gap;
        const L = [...RUNNERS].reverse().find((v) => v <= D - 10) || RUNNERS[0];
        const bw = s.w - 2 * r.runnerGap;
        const hb = Math.max(60, Math.round(hF - 50));
        if (wF > 1000) warnings.push(`Секция ${si + 1}: фасад ящика ${Math.round(wF)} мм шире 1000 мм.`);
        if (hF < 100) warnings.push(`Секция ${si + 1}: фасад ящика ниже 100 мм.`);
        for (let k = 0; k < nd; k++) {
          const fy = yA + r.gap / 2 + k * (hF + r.gap);
          part({ name: 'Фасад ящика', group: 'Фасады', mat: front, L: wF, Wd: hF, T: r.tFront, edges: [r.edgeVisible, r.edgeVisible, r.edgeVisible, r.edgeVisible], box: [fx0 + r.gap / 2, fy, D, wF, hF, r.tFront], sec: si });
          const by = Math.max(ranges[i].y0 + 5, fy + 15);
          const bx = x0 + r.runnerGap, bz = D - L;
          part({ name: 'Бок ящика', group: 'Ящики', mat: 'box', L, Wd: hb, T: r.tBox, edges: [r.edgeHidden, 0, 0, 0], box: [bx, by, bz, r.tBox, hb, L], sec: si });
          part({ name: 'Бок ящика', group: 'Ящики', mat: 'box', L, Wd: hb, T: r.tBox, edges: [r.edgeHidden, 0, 0, 0], box: [bx + bw - r.tBox, by, bz, r.tBox, hb, L], sec: si });
          part({ name: 'Лоб ящика', group: 'Ящики', mat: 'box', L: bw - 2 * r.tBox, Wd: hb, T: r.tBox, edges: [r.edgeHidden, 0, 0, 0], box: [bx + r.tBox, by, D - r.tBox, bw - 2 * r.tBox, hb, r.tBox], sec: si });
          part({ name: 'Задняя стенка ящика', group: 'Ящики', mat: 'box', L: bw - 2 * r.tBox, Wd: hb, T: r.tBox, edges: [r.edgeHidden, 0, 0, 0], box: [bx + r.tBox, by, bz, bw - 2 * r.tBox, hb, r.tBox], sec: si });
          part({ name: 'Дно ящика', group: 'Ящики', mat: 'back', L: bw, Wd: L, T: r.tBack, edges: [0, 0, 0, 0], box: [bx, by - r.tBack, bz, bw, r.tBack, L], sec: si });
          hw(`Направляющие ${L} мм (пара)`, 1);
          hw('Ручка', 1);
          hw('Конфирмат', 4);
        }
      }
    }
    x = x1 + t;
  });

  // Проверка формата листа
  for (const p of parts) {
    if (p.mat === 'back') continue;
    const fits = (p.L <= r.sheetL && p.Wd <= r.sheetW) || (p.L <= r.sheetW && p.Wd <= r.sheetL);
    if (!fits) warnings.push(`«${p.name}» ${Math.round(p.L)}×${Math.round(p.Wd)} не помещается на лист ${r.sheetL}×${r.sheetW}.`);
  }

  return { parts, hardware, warnings: [...new Set(warnings)], extras, summary: summarize(m, parts) };
}

function summarize(m, parts) {
  const area = {}, edge = {};
  for (const p of parts) {
    area[p.mat] = (area[p.mat] || 0) + (p.L * p.Wd) / 1e6;
    p.edges.forEach((e, i) => {
      if (!e) return;
      const len = i < 2 ? p.L : p.Wd;
      edge[e] = (edge[e] || 0) + len / 1000;
    });
  }
  const count = (name) => parts.filter((p) => p.name === name).length;
  return {
    size: `${Math.round(m.W)} × ${Math.round(m.H)} × ${Math.round(m.D)}`,
    sections: m.sections.length,
    doors: count('Дверь'),
    drawers: count('Фасад ящика'),
    parts: parts.length,
    area, edge,
  };
}

// Карта раскроя: одинаковые детали объединяются с количеством.
export function cutList(parts) {
  const map = new Map();
  for (const p of parts) {
    const L = Math.round(p.L * 10) / 10, Wd = Math.round(p.Wd * 10) / 10;
    const key = [p.name, p.mat, L, Wd, p.T, p.edges.join('/')].join('|');
    const row = map.get(key) || { name: p.name, group: p.group, mat: p.mat, L, Wd, T: p.T, edges: p.edges, qty: 0 };
    row.qty++;
    map.set(key, row);
  }
  return [...map.values()];
}
