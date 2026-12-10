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
  if (free < MIN_SIZE * stretch.length) warnings.push(`Не хватает места: ${Math.round(free)} мм на ${stretch.length} тянущихся элемент(а).`);
  const wSum = stretch.reduce((s, it) => s + Math.max(it[key], 1), 0);
  let left = free;
  stretch.forEach((it, i) => {
    const v = i === stretch.length - 1 ? left : Math.round((free * Math.max(it[key], 1)) / wSum);
    it[key] = Math.max(MIN_SIZE, v);
    left -= v;
  });
  return warnings;
}

export const innerWidth = (m) => m.W - (m.sections.length + 1) * m.rules.t;
export const innerHeight = (m, sec) => m.H - m.rules.plinth - (sec.comps.length + 1) * m.rules.t;

// Подгоняет ширины секций и высоты отсеков под габариты. Меняет модель на месте.
export function solve(m, pin = {}) {
  const warnings = [];
  warnings.push(...distribute(innerWidth(m), m.sections, 'w', pin.section));
  for (const s of m.sections) warnings.push(...distribute(innerHeight(m, s), s.comps, 'h', pin.comp));
  return [...new Set(warnings)];
}

// Правки с учётом режима «связанные изменения».
export function setSectionWidth(m, idx, w) {
  const s = m.sections[idx];
  if (m.linked) { s.w = w; return solve(m, { section: s.id }); }
  m.W += w - s.w; s.w = w;
  return solve(m, { section: s.id });
}

export function setCompHeight(m, si, ci, h) {
  const c = m.sections[si].comps[ci];
  if (m.linked) { c.h = h; return solve(m, { comp: c.id }); }
  m.H += h - c.h; c.h = h;
  return solve(m, { comp: c.id });
}
