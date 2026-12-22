// i18n: prompts — здесь слова, которые понимает строка команд (не интерфейс); подсказки CMD_EX переведены в lang-en.js
// Строка команд под 3D: короткие фразы по-русски или по-английски → действие над изделием.
// Без интернета: простые правила. Что правила не поняли, уходит ИИ-помощнику, если он включён (aicmd.js).
// parseCommand(text, ctx) → { t: тип, ... } | null. ctx: { shelf: {si, ci} | null } — выбранная полка.

const NUM = '(\\d+(?:[.,]\\d+)?)';
const n = (s) => parseFloat(String(s).replace(',', '.'));

const DIMS = [
  ['W', /(?:ширин\S*|width|wide)\s*(?:=|:|до|на|to)?\s*/i],
  ['H', /(?:высот\S*|height|high|tall)\s*(?:=|:|до|на|to)?\s*/i],
  ['D', /(?:глубин\S*|depth|deep)\s*(?:=|:|до|на|to)?\s*/i],
];
const VIEWS = [
  ['front', /спереди|фронт|front/i], ['side', /сбоку|сбок|side/i], ['top', /сверху|top/i],
  ['eye', /как фото|photo|eye/i], ['iso', /\b3d\b|3\/4|общий|iso/i],
];
const UP = /подн|подним|выше|вверх|\bup\b|raise|higher/i, DOWN = /опуст|ниже|вниз|\bdown\b|lower/i;

export function parseCommand(text, ctx = {}) {
  const s = String(text || '').trim().toLowerCase().replace(/ё/g, 'е');
  if (!s) return null;
  if (/^(отмен|undo|назад)/.test(s)) return { t: 'undo' };
  if (/^(повтор|redo)/.test(s)) return { t: 'redo' };

  // все три размера сразу: «2000 x 2400 x 600», «2000 на 2400 на 600»
  const all = s.match(new RegExp(`${NUM}\\s*(?:x|х|×|\\*|на|by)\\s*${NUM}\\s*(?:x|х|×|\\*|на|by)\\s*${NUM}`));
  if (all) return { t: 'size', W: n(all[1]), H: n(all[2]), D: n(all[3]) };

  // полка: «подними полку 2 на 64», «полка 3 ниже на 32 в секции 2», «shelf 2 up 64»
  const sh = s.match(/(?:полк\S*|shelf)\s*(?:№\s*)?(\d+)?/);
  if (sh && (UP.test(s) || DOWN.test(s))) {
    const by = s.match(new RegExp(`(?:на|by)\\s*${NUM}`)) || s.match(new RegExp(`${NUM}\\s*мм`));
    const sec = s.match(/(?:секци\S*|section)\s*(\d+)/);
    const sel = ctx.shelf;
    const si = sec ? +sec[1] - 1 : sel ? sel.si : 0;
    const ci = sh[1] ? +sh[1] - 1 : sel && sel.si === si ? sel.ci : null;
    if (ci == null) return { t: 'help', why: 'Какую полку? Например: «подними полку 2 на 64».' };
    const d = by ? n(by[1]) : 32;
    return { t: 'shelf', si, ci, dy: UP.test(s) ? d : -d };
  }

  // секции
  if (/(добав|add)\S*.*(секци|section)/.test(s)) return { t: 'add-sec' };
  const del = s.match(/(убер|удал|убрать|remove|delete)\S*.*(?:секци|section)\S*\s*(\d+)?/);
  if (del) return { t: 'del-sec', si: del[2] ? +del[2] - 1 : null };

  // двери
  if (/купе|sliding/.test(s)) return { t: 'doors', v: 'slide' };
  if (/распашн|hinged/.test(s)) return { t: 'doors', v: 'hinged' };
  if (/(откр|open)\S*/.test(s) && /(двер|ящик|door|drawer|все|all)/.test(s)) return { t: 'open', on: true };
  if (/(закр|close)\S*/.test(s)) return { t: 'open', on: false };

  // вид
  if (/(^|\s)(вид|view|покажи|show)(\s|$)/.test(s) || /^(спереди|сбоку|сверху|как фото|front|side|top)$/.test(s)) {
    for (const [v, re] of VIEWS) if (re.test(s)) return { t: 'view', v };
  }

  // цвет: «корпус белый», «фасады дуб», «покрась всё в графит»
  const col = s.match(/(?:покрас\S*|цвет\S*|colou?r|paint)?\s*(корпус\S*|фасад\S*|все|всё|body|fronts?|all)?\s*(?:в|in|to)?\s*([a-zа-я][a-zа-я\- ]{2,})$/);
  if (col && (/(покрас|цвет|colou?r|paint)/.test(s) || col[1])) {
    const who = col[1] ? (/^(корпус|body)/.test(col[1]) ? 'body' : /^(фасад|front)/.test(col[1]) ? 'front' : 'all') : 'all';
    return { t: 'color', who, q: col[2].trim() };
  }

  // один размер: «ширина 2000», «width 2000», «шире на 100»
  for (const [k, re] of DIMS) {
    const m = s.match(new RegExp(re.source + NUM, 'i'));
    if (m) return { t: 'dim', k, v: n(m[1]), rel: 0 };
  }
  const rel = s.match(new RegExp(`(шире|уже|выше|ниже|глубже|мельче|wider|narrower|taller|shorter|higher|lower|deeper|shallower)\\s*(?:на|by)?\\s*${NUM}`));
  if (rel) {
    const w = rel[1], v = n(rel[2]);
    const k = /шире|уже|wider|narrower/.test(w) ? 'W' : /выше|ниже|taller|shorter|higher|lower/.test(w) ? 'H' : 'D';
    const sign = /шире|выше|глубже|wider|taller|higher|deeper/.test(w) ? 1 : -1;
    return { t: 'dim', k, v: sign * v, rel: 1 };
  }
  return null;
}

// Подбор цвета по словам: имя декора, его код (H1180) или ключ. alt(d) — ещё имена (перевод).
export function findDecor(q, decors, alt = () => []) {
  const s = String(q || '').toLowerCase().replace(/ё/g, 'е').trim();
  if (!s) return null;
  const list = Object.entries(decors);
  const code = s.match(/\b([fhuw]\d{3,4})\b/i);
  if (code) { const k = code[1].toUpperCase(); if (decors[k]) return k; }
  const names = (d) => [d.name, ...alt(d)].map((x) => String(x || '').toLowerCase().replace(/ё/g, 'е'));
  return (list.find(([k, d]) => k.toLowerCase() === s || names(d).includes(s))
    || list.find(([, d]) => names(d).some((x) => x.startsWith(s)))
    || list.find(([, d]) => names(d).some((x) => x.split(/[\s,()]+/).some((w) => w.length > 2 && s.startsWith(w.slice(0, Math.max(3, w.length - 2))))))
    || [])[0] || null;
}

// примеры для подсказки над строкой (по-английски их подставляет перевод — тоже понимаются)
export const CMD_EX = [
  'ширина 2000', 'высота 2400', 'глубина 600', '2000 x 2400 x 600', 'шире на 100',
  'подними полку 2 на 64', 'опусти полку 3 в секции 2', 'добавь секцию', 'убери секцию 2',
  'открой двери', 'закрой двери', 'двери купе', 'распашные двери', 'корпус белый', 'фасады дуб',
  'вид спереди', 'вид сверху', 'отменить',
];
