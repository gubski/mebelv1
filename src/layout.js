// Раскладка размеров: «тянется» и «фиксировано».
// Свободное место делится между нефиксированными элементами пропорционально их текущим размерам.

export const MIN_SIZE = 50;

export function distribute(total, items, key, pinnedId = null) {
  const warnings = [];
  const isFixed = (it) => it.fixed || it.id === pinnedId;
  let stretch = items.filter((it) => !isFixed(it));
  if (!stretch.length && items.length) {
    stretch = [items.find((it) => it.id !== pinnedId) || items[items.length - 1]];
    warnings.push('Все размеры зафиксированы: разница отдана последнему элементу.');
  }
  const fixedSum = items.filter((it) => !stretch.includes(it)).reduce((s, it) => s + it[key], 0);
  const free = total - fixedSum;
  // уже сходится (например, секции разделены на точные доли) — ничего не округляем
  if (Math.abs(free - stretch.reduce((s, it) => s + it[key], 0)) < 0.06 && stretch.every((it) => it[key] >= MIN_SIZE)) return warnings;
  if (free < MIN_SIZE * stretch.length) warnings.push(`Не хватает места: ${Math.round(free)} мм на ${stretch.length} тянущихся элемент(а).`);
  // делим пропорционально; кто получил меньше минимума — встаёт на минимум, остальным делим заново
  let rest = stretch.slice(), left = free;
  for (let guard = 0; guard < 50 && rest.length; guard++) {
    const wSum = rest.reduce((s, it) => s + Math.max(it[key], 1), 0);
    const share = new Map(rest.map((it) => [it, (left * Math.max(it[key], 1)) / wSum]));
    const small = rest.filter((it) => share.get(it) < MIN_SIZE);
    if (!small.length || small.length === rest.length) {
      let acc = left;
      rest.forEach((it, i) => { const v = i === rest.length - 1 ? acc : Math.round(share.get(it)); it[key] = Math.max(MIN_SIZE, v); acc -= v; });
      break;
    }
    small.forEach((it) => { it[key] = MIN_SIZE; left -= MIN_SIZE; });
    rest = rest.filter((it) => !small.includes(it));
  }
  return warnings;
}

// ширина корпуса: у острова круглые торцы (радиус D/2) стоят по бокам корпуса
export const cabW = (m) => m.W - (m.island ? ({ r: 1, l: 1, both: 2, none: 0 }[m.island.ends] ?? 1) * (m.D / 2) : 0);
export const innerWidth = (m) => cabW(m) - (m.sections.length + 1) * m.rules.t;
// Высота основания (цоколь или опоры) и столешницы над корпусом.
export const baseH = (m) => (m.rules.base === 'plinth' ? m.rules.plinth : ['legs', 'clip', 'wheels'].includes(m.rules.base) ? m.rules.legH : 0);
export const topH = (m) => (m.rules.top === 'countertop' ? m.rules.topT : 0);
export const innerHeight = (m, sec) => m.H - baseH(m) - topH(m) - (sec.comps.length + 1) * m.rules.t;

// Подгоняет ширины секций и высоты отсеков под габариты. Меняет модель на месте.
export function solve(m, pin = {}) {
  const warnings = [];
  if (m.type !== 'cabinet' || !m.sections.length) return warnings;
  warnings.push(...distribute(innerWidth(m), m.sections, 'w', pin.section));
  for (const s of m.sections) warnings.push(...distribute(innerHeight(m, s), s.comps, 'h', pin.comp));
  return [...new Set(warnings)];
}

// Правки с учётом режима «связанные изменения».
// Если введённый размер не поместился, возвращается запись { asked } — проверка расскажет об этом и предложит увеличить габарит.
export function setSectionWidth(m, idx, w) {
  const s = m.sections[idx];
  if (m.linked) s.w = w; else { m.W += w - s.w; s.w = w; }
  solve(m, { section: s.id });
  const res = solve(m);
  if (Math.abs(s.w - w) > 1) res.push({ asked: 'sec', si: idx, want: w, got: s.w });
  return res;
}

export function setCompHeight(m, si, ci, h) {
  const c = m.sections[si].comps[ci];
  if (m.linked) c.h = h; else { m.H += h - c.h; c.h = h; }
  solve(m, { comp: c.id });
  const res = solve(m);
  if (Math.abs(c.h - h) > 1) res.push({ asked: 'comp', si, ci, want: h, got: c.h });
  return res;
}
