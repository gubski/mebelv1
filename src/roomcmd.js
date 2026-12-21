// i18n: prompts — слова, которые понимает строка команд в «Помещении» (не интерфейс); подсказки ROOM_EX переведены в lang-en.js
// «поставь посудомойку справа от мойки», «сдвинь мойку влево на 100», «комната 4000 x 3000» → { t: тип, ... } | null.
// Без интернета, простые правила. Имена модулей остаются словами (q, ref) — их ищет roomops.js.

const N = '(\\d+(?:[.,]\\d+)?)';
const n = (s) => parseFloat(String(s).replace(',', '.'));
const END = '(?=[\\s,.!?»"]|$)';

const WALL_RE = [
  ['l', new RegExp(`(?:к|у|на|вдоль|to|at|on|along)\\s+(?:the\\s+)?(?:лев\\S*|left)(?:\\s+(?:стен\\S*|wall))${END}`)],
  ['r', new RegExp(`(?:к|у|на|вдоль|to|at|on|along)\\s+(?:the\\s+)?(?:прав\\S*|right)(?:\\s+(?:стен\\S*|wall))${END}`)],
  ['b', new RegExp(`(?:к|у|на|вдоль|to|at|on|along)\\s+(?:the\\s+)?(?:задн\\S*|back)(?:\\s+(?:стен\\S*|wall))${END}`)],
  ['f', new RegExp(`(?:к|у|на|вдоль|to|at|on|along)\\s+(?:the\\s+)?(?:передн\\S*|front)(?:\\s+(?:стен\\S*|wall))${END}`)],
];
const SIDE_RE = [
  ['r', /(?:справа|правее)\s+(?:от\s+)?(.+)$|(?:to\s+the\s+)?right\s+of\s+(?:the\s+)?(.+)$/],
  ['l', /(?:слева|левее)\s+(?:от\s+)?(.+)$|(?:to\s+the\s+)?left\s+of\s+(?:the\s+)?(.+)$/],
  ['r', /рядом\s+с[о]?\s+(.+)$|next\s+to\s+(?:the\s+)?(.+)$/],
];
const DIM = [['W', /ширин\S*|width/], ['H', /высот\S*|height/], ['D', /глубин\S*|depth/]];
const VIEWS = [['front', /спереди|front/], ['top', /сверху|\btop\b/], ['eye', /как фото|photo|eye/], ['iso', /3d|3\/4|общий|iso/]];
const SELF = /^(его|ее|это|эту|этот|выбранн\S*|модуль|it|this|selected|module)$/;
const name = (s) => { const q = String(s || '').replace(/^(?:the|a|an|модуль|шкафчик)\s+(?=\S)/, '').replace(/[«»"',.!?]/g, ' ').replace(/\s+/g, ' ').trim(); return !q || SELF.test(q) ? null : q; };

export function parseRoomCommand(text) {
  let s = String(text || '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
  if (!s) return null;
  if (/^(отмен|undo|назад)/.test(s)) return { t: 'undo' };
  if (/^(повтори|redo|вернуть)/.test(s)) return { t: 'redo' };

  // комната: «комната 4000 x 3000», «ширина комнаты 4200», «потолок 2600»
  const rm = /комнат|помещени|потол|room|ceiling/.test(s);
  if (rm) {
    const two = s.match(new RegExp(`${N}\\s*(?:x|х|×|\\*|на|by)\\s*${N}(?:\\s*(?:x|х|×|\\*|на|by)\\s*${N})?`));
    if (two) return { t: 'room', W: n(two[1]), D: n(two[2]), ...(two[3] ? { H: n(two[3]) } : {}) };
    const v = s.match(new RegExp(N));
    if (v) {
      if (/потол|ceiling/.test(s)) return { t: 'room', H: n(v[1]) };
      const k = DIM.find(([, re]) => re.test(s));
      if (k) return { t: 'room', [k[0]]: n(v[1]) };
    }
  }

  // двери и вид
  if (/^(откр\S*|open)\b/.test(s) || /^откр/.test(s)) {
    if (/двер|ящик|(^|\s)все(\s|$)|door|drawer|\ball\b/.test(s)) return { t: 'open', on: true };
    return { t: 'edit', q: name(s.replace(/^\S+\s*/, '')) };
  }
  if (/^(закр|close)/.test(s)) return { t: 'open', on: false };
  if (/^(измени|редактир|настрой|edit)/.test(s) && !/\d/.test(s)) return { t: 'edit', q: name(s.replace(/^\S+\s*/, '')) };
  if (/^(вид|view|покажи|show)(\s|$)|\sview$/.test(s) || /^(спереди|сверху|как фото|front|top)$/.test(s)) {
    for (const [v, re] of VIEWS) if (re.test(s)) return { t: 'view', v };
    const q = name(s.replace(/^\S+\s*/, ''));
    return q ? { t: 'select', q } : null;
  }

  // место: у какой стены, с какой стороны от чего
  let wall = null, side = null, ref = null;
  for (const [w, re] of WALL_RE) if (re.test(s)) { wall = w; s = s.replace(re, ' ').replace(/\s+/g, ' ').trim(); break; }
  for (const [d, re] of SIDE_RE) { const m = s.match(re); if (m) { side = d; ref = name(m[1] || m[2]); s = s.slice(0, m.index).trim(); break; } }

  const add = s.match(/^(?:постав\S*|добав\S*|add|put|place|insert)\s+(.+)$/);
  if (add) {
    let q = add[1], W = null;
    // ширина: «ящики 600», «шкаф шириной 450 мм»; «посудомойка 45» — это название
    const w = q.match(/(?:шириной\s+|width\s+)?(\d{3,4})(?:\s*(?:мм|mm))?/);
    if (w) { W = +w[1]; q = q.replace(w[0], ' '); }
    q = name(q);
    return q ? { t: 'add', q, W, wall, side, ref } : null;
  }
  const del = s.match(/^(?:убер\S*|убрать|удал\S*|remove|delete)(?:\s+(.+))?$/);
  if (del) return { t: 'del', q: name(del[1]) };
  const cp = s.match(/^(?:скопируй|копи\S*|продублируй|copy|duplicate)(?:\s+(.+))?$/);
  if (cp) return { t: 'copy', q: name(cp[1]) };
  const rot = s.match(/^(?:поверн\S*|разверн\S*|rotate|turn)(?:\s+(.+))?$/);
  if (rot) {
    const a = (rot[1] || '').match(/(?:на\s+|by\s+)?(-?\d+)\s*(?:°|градус\S*|degrees?)?/);
    return { t: 'rot', q: name((rot[1] || '').replace(a?.[0] || /$^/, ' ')), deg: a ? +a[1] : 90 };
  }
  const mv = s.match(/^(?:сдвин\S*|подвин\S*|передвин\S*|перестав\S*|перемест\S*|подним\S*|опуст\S*|move|shift|raise|lower)(?:\s+(.+))?$/);
  if (mv) {
    let r = mv[1] || '';
    const by = r.match(new RegExp(`(?:на\\s+|by\\s+)?${N}\\s*(?:мм|mm)?`)), d = by ? n(by[1]) : 100;
    if (by) r = r.replace(by[0], ' ');
    const dir = /влево|левее|\bleft\b/.test(s) ? [-1, 0] : /вправо|правее|\bright\b/.test(s) ? [1, 0]
      : /вверх|выше|^подним|\bup\b|^raise/.test(s) ? [0, 1] : /вниз|ниже|^опуст|\bdown\b|^lower/.test(s) ? [0, -1] : null;
    const q = name(r.replace(/влево|вправо|левее|правее|вверх|вниз|выше|ниже|\b(?:left|right|up|down)\b/g, ' '));
    if (side) return { t: 'move', q, side, ref };
    if (wall) return { t: 'move', q, wall };
    return dir ? { t: 'move', q, du: dir[0] * d, dy: dir[1] * d } : null;
  }

  // цвет всех модулей: «фасады дуб», «корпус белый», «столешница мрамор»
  const col = s.match(/^(?:покрас\S*\s+|цвет\s+|paint\s+|colou?r\s+)?(корпус\S*|фасад\S*|столешниц\S*|все|body|carcass|fronts?|worktop|countertop|all)\s+(?:в\s+|in\s+)?([a-zа-я][a-zа-я0-9\- ]{2,})$/);
  if (col) {
    const w = col[1];
    return { t: 'color', who: /^(корпус|body|carcass)/.test(w) ? 'body' : /^(фасад|front)/.test(w) ? 'front' : /^(столеш|worktop|counter)/.test(w) ? 'top' : 'all', q: col[2].trim() };
  }

  // размер модуля: «ширина мойки 800», «мойка шириной 800», «высота 720» (у выбранного)
  for (const [k, re] of DIM) {
    const m = s.match(re), v = m && s.match(new RegExp(N));
    if (m && v) return { t: 'dim', k, v: n(v[1]), rel: 0, q: name(s.replace(re, ' ').replace(v[0], ' ').replace(/(^|\s)(?:до|на|to|мм|mm|of|=|сделай|make|set)(?=\s|$)/g, ' ')) };
  }
  const rel = s.match(new RegExp(`(шире|уже|выше|ниже|глубже|мельче|wider|narrower|taller|shorter|deeper|shallower)\\s*(?:на|by)?\\s*${N}(?:\\s*(?:мм|mm))?`));
  if (rel) {
    const w = rel[1], k = /шире|уже|wider|narrower/.test(w) ? 'W' : /выше|ниже|taller|shorter/.test(w) ? 'H' : 'D';
    const q = name(s.replace(rel[0], ' ').replace(/(^|\s)(?:сделай|make|the)(?=\s|$)/g, ' '));
    return { t: 'dim', k, v: (/шире|выше|глубже|wider|taller|deeper/.test(w) ? 1 : -1) * n(rel[2]), rel: 1, q };
  }
  return null;
}

// ---------- Поиск по словам: «посудомойку» → «Посудомойка 60», «мойки» → «Под мойку» ----------
const words = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter((w) => w.length > 1 && !/^(под|для|на|от|со|из|the|for|of|with|under|and)$/.test(w));
const stem = (w) => (/^\d+$/.test(w) ? w : w.slice(0, Math.max(3, w.length - (w.length > 6 ? 3 : w.length > 4 ? 2 : 1))));
// 0 — не подошло; больше — лучше. names — имя и его перевод.
export function nameScore(q, names) {
  const qs = words(q);
  if (!qs.length) return 0;
  let best = 0;
  for (const nm of names) {
    const ws = words(nm);
    if (!ws.length) continue;
    const same = (a, b) => { const x = stem(a), y = stem(b); return x.startsWith(y) || y.startsWith(x); };
    const hit = qs.filter((a) => ws.some((b) => same(a, b))).length;
    if (!hit) continue;
    // все слова просьбы найдены — важнее всего; потом — короткое имя и совпадение с начала
    const sc = (hit / qs.length) * 100 - Math.min(20, (ws.length - hit) * 4) + (same(qs[0], ws[0]) ? 6 : 0);
    if (hit / qs.length >= 0.5) best = Math.max(best, sc);
  }
  return best;
}
export function bestBy(q, list, namesOf) {
  let r = null, top = 0;
  for (const x of list) { const s = nameScore(q, namesOf(x)); if (s > top) { top = s; r = x; } }
  return r;
}

// примеры для подсказки над строкой (по-английски их подставляет перевод — тоже понимаются)
export const ROOM_EX = [
  'поставь мойку', 'поставь посудомойку справа от мойки', 'добавь ящики 600 к левой стене', 'сдвинь мойку влево на 100',
  'переставь пенал к правой стене', 'ширина мойки 800', 'убери пенал', 'открой мойку', 'комната 4000 x 3000', 'потолок 2600',
  'фасады дуб', 'открой двери', 'вид спереди', 'отменить',
];
