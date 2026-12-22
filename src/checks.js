// Проверка на здравый смысл: что физически не получится (ошибка) и что странно (предупреждение).
// Каждая находка: id, уровень, текст, «почему», детали для подсветки и готовые исправления.
// Чистые функции: исправление получает модель и меняет её на месте.

import { FRAMES, frameOf, frameSpans } from './frames.js';
import { blumParts } from './blum.js';
import { PRODUCTS, ACCESSORIES, INNER_SLOT, newId, runGap } from './model.js';
import { baseH, topH, topDepth, cabW, solve, innerHeight, innerWidth, openings, setNodeSize } from './layout.js';
import { mismatches, HINGES } from './compat.js';
import { at, compAt, nodeName, rulesAt, sectionAt, setOwn } from './cfg.js';
import { spliceSections, spliceComps } from './divide.js';
import { backZ, build, slideCount, contact, overlap } from './rules.js';
import { bandEdges, verify } from './verify.js';
import { MAX_DOOR_KG } from './hinges.js';
import { slideBlocked } from './swing.js';
import { deleteParts } from './partops.js';
const mm = (v) => String(Math.round(v * 10) / 10).replace('.', ',');

// Обычные размеры изделий, мм: [мин, макс]. Вне их — предупреждение, а не запрет.
export const LIMITS = Object.fromEntries(Object.entries(PRODUCTS).filter(([, p]) => p.lim).map(([k, p]) => [k, p.lim]));
const DIM = { W: 'Ширина', H: 'Высота', D: 'Глубина' };
const R = Math.round;

export function check(m, built, layoutWarnings = []) {
  const out = [];
  const add = (o) => out.push({ level: 'warn', keys: [], fixes: [], why: '', ...o });
  const parts = built?.parts || [];
  const keysOf = (pred) => parts.filter(pred).map((p) => p.key);
  const lim = LIMITS[m.kind];
  const name = (PRODUCTS[m.kind]?.name || 'изделие').toLowerCase();

  if (m.slope && m.type === 'cabinet' && m.slope.h >= m.H - 1) add({ id: 'slope-h', text: `Скат не построен: высота с низкой стороны (${R(m.slope.h)} мм) не меньше высоты изделия.`, why: 'Высота изделия — это его высокая сторона.', fixes: [{ label: 'Убрать скат', apply: (m) => { delete m.slope; } }] });
  // 1. Габариты: совсем нереальные — ошибка, необычные для этого изделия — предупреждение.
  for (const k of m.type === 'free' ? [] : ['W', 'H', 'D']) {
    const v = m[k];
    if (v < Math.min(100, m.frame && lim ? lim[k][0] : 100)) {
      add({ id: `dim-${k}`, level: 'error', text: `${DIM[k]} ${R(v)} мм — так мало мебель не бывает.`, why: 'Меньше 100 мм не поместится даже корпус из двух стенок.', fixes: lim ? [{ label: `${DIM[k]} ${lim[k][0]} мм`, apply: (m) => { m[k] = lim[k][0]; } }] : [] });
    } else if (lim && (v < lim[k][0] || v > lim[k][1])) {
      const to = v < lim[k][0] ? lim[k][0] : lim[k][1];
      add({ id: `dim-${k}`, text: `${DIM[k]} ${R(v)} мм — необычно для «${name}» (обычно ${lim[k][0]}–${lim[k][1]} мм).`, why: 'Возможно, опечатка в размере.', fixes: [{ label: `Сделать ${to} мм`, apply: (m) => { m[k] = to; } }] });
    }
  }

  if (m.type !== 'free') checkNiche(m, add);
  if (m.type === 'cabinet') checkCabinet(m, add, keysOf, parts);
  else if (m.frame) checkFrame(m, built, add);
  else if (m.type === 'table') checkTable(m, add);
  else if (m.type === 'free') checkFree(m, add);

  if (built?.joints) checkWorkshop(m, built, add);
  if (m.type === 'cabinet' && built) { checkCompat(m, built, add); checkBlum(m, built, add); checkOpenings(m, built, add); if (!m.slope) checkRunners(m, parts, add); checkTop(m, parts, add); }

  // 2. Сообщения правил построения, которые здесь не разобраны подробно (лист, стол).
  for (const w of built?.warnings || []) {
    if (/^Секция \d+:/.test(w) || /^Высота стола/.test(w)) continue;
    add({ id: `rule-${w}`, text: w, ...(/не помещается на лист/.test(w) ? { why: 'Деталь длиннее листа с учётом обрезки краёв.', fixes: [{ label: 'Сделать составной (стык на шкантах)', apply: (m) => { m.rules.splitBig = true; } }] } : {}) });
  }
  for (const a of layoutWarnings.filter((w) => w?.asked)) {
    const d = R(a.want - a.got);
    if (a.asked === 'sec') add({ id: `asked-sec-${a.si}`, level: 'error', text: `Секция ${a.si + 1}: вы ввели ${R(a.want)} мм, а поместилось только ${R(a.got)} мм.`, why: `Ширина изделия ${R(m.W)} мм — шире секцию не сделать, соседние уже сжаты до предела.`, keys: keysOf((p) => p.key.startsWith(`s${a.si}-`)),
      fixes: [{ label: `Увеличить ширину изделия до ${R(m.W + d)} мм`, apply: (m) => { m.W += d; m.sections[a.si].w = a.want; m.sections[a.si].fixed = true; } }] });
    if (a.asked === 'comp') add({ id: `asked-comp-${a.si}-${a.ci}`, level: 'error', text: `Секция ${a.si + 1}, отсек ${a.ci + 1}: вы ввели ${R(a.want)} мм, а поместилось только ${R(a.got)} мм.`, why: `Высота изделия ${R(m.H)} мм — выше отсек не сделать.`, keys: keysOf((p) => p.key.startsWith(`s${a.si}-c${a.ci}-`)),
      fixes: [{ label: `Увеличить высоту изделия до ${R(m.H + d)} мм`, apply: (m) => { m.H += d; const c = m.sections[a.si].comps[a.ci]; c.h = a.want; c.fixed = true; } }] });
  }
  if (layoutWarnings.some((w) => typeof w === 'string' && w.startsWith('Все размеры зафиксированы'))) {
    const bad = layoutWarnings.bad || [], one = bad[0], d = one ? R(one.diff * 10) / 10 : 0, top = one && !one.node, sec = one?.axis === 'h' && /^s\d+$/.test(one.node);
    const grow = d && (top || sec) ? [{ label: `${one.axis === 'w' ? 'Ширина' : 'Высота'} изделия ${mm(m[one.axis === 'w' ? 'W' : 'H'] - d)} мм`, apply: (m) => { m[one.axis === 'w' ? 'W' : 'H'] -= one.diff; const s = one.axis === 'w' ? m.sections : m.sections[+one.node.slice(1)].comps, last = [...s].reverse().find((x) => x.fixed) || s[s.length - 1]; last[one.axis] -= one.diff; } }] : [];
    add({ id: 'all-fixed', level: 'error', text: `Все размеры зафиксированы — подогнать под габарит нечего.${d ? ` ${d > 0 ? 'Лишних' : 'Не хватает'} ${mm(Math.abs(d))} мм.` : ''}`, why: 'Разница отдана последней секции или отсеку.', fixes: [...grow, { label: 'Разрешить всем тянуться', apply: (m) => { const free = (l) => l.forEach((s) => { if (!m.lock?.[`w.${s.id}`]) s.fixed = false; s.comps.forEach((c) => { if (!m.lock?.[`h.${c.id}`]) c.fixed = false; if (c.sub) free(c.sub); }); }); free(m.sections); } }] });
  }

  const seen = new Set();
  return out.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)))
    .sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
}

// Готовность к производству: столкновения, отверстия, крепёж, кромка, обработка (verify.js)
const some = (list, n = 4) => { const u = [...new Set(list)]; return u.slice(0, n).map((x) => `«${x}»`).join(', ') + (u.length > n ? ` и ещё ${u.length - n}` : ''); };
const nameOf = (p) => p.label || p.name;
export function checkWorkshop(m, built, add) {
  const v = verify(m, built);
  // столкновения: у изделия «С нуля» прямые детали уже разобраны в checkFree
  for (const { a, b, by } of v.hits.filter((h) => m.type !== 'free' || h.a.tilt || h.b.tilt).filter((h) => !(h.a.src === 'b3d' && h.b.src === 'b3d')).slice(0, 8)) {
    const fixes = [];
    for (const p of [a, b]) if (m.edit?.[p.key]?.d) fixes.push({ label: `Вернуть «${nameOf(p)}» на место`, apply: (m) => { delete m.edit[p.key].d; } });
    for (const p of [b, a]) if (!fixes.length && (m.free || []).some((f) => f.id === p.key)) fixes.push({ label: `Удалить «${nameOf(p)}»`, apply: (m) => deleteParts(m, [p.key]) });
    add({ id: `hit-${a.key}-${b.key}`, level: 'error', keys: [a.key, b.key], text: `«${nameOf(a)}» и «${nameOf(b)}» заходят друг в друга на ${mm(by)} мм.`, why: 'Две детали не могут занимать одно место: сдвиньте или укоротите одну из них.', fixes });
  }
  // отверстия: по одному сообщению на деталь
  const byPart = new Map();
  for (const h of v.holes) (byPart.get(h.p.key) || byPart.set(h.p.key, []).get(h.p.key)).push(h);
  for (const [key, hs] of [...byPart].slice(0, 8)) {
    const p = hs[0].p, meet = hs.filter((h) => h.kind === 'meet'), thin = hs.filter((h) => h.kind !== 'meet' && h.kind !== 'off'), off = hs.filter((h) => h.kind === 'off');
    const where = (h) => `${h.note || 'отверстие'} ${h.len ? '' : `Ø${mm(h.d)}`}`.trim();
    if (meet.length) {
      const f = meet[0], own = [f.a, f.b].find((h) => h.op), jt = [f.a, f.b].map((h) => h.by && built.joints.find((j) => h.by.startsWith(`${j.id}#`))).find(Boolean);
      const fixes = [];
      if (own) fixes.push({ label: `Удалить отверстие Ø${mm(own.d)}`, apply: (m) => { const L = m.ops?.[key]; if (L) { m.ops[key] = L.filter((o) => o.id !== own.op); if (!m.ops[key].length) delete m.ops[key]; } } });
      if (jt?.fixed) fixes.push({ label: 'Расставить крепёж по правилу', apply: (m) => { if (m.joints?.[jt.id]) delete m.joints[jt.id].pts; } });
      add({ id: `hole-${key}`, level: 'error', keys: [key], text: `«${nameOf(p)}»: отверстия встречаются — ${where(f.a)} и ${where(f.b)}${meet.length > 1 ? ` (таких мест: ${meet.length})` : ''}.`, why: 'Сверло попадёт в другое отверстие: крепёж не будет держать, плиту может вырвать. Сдвиньте одно из них.', fixes });
    }
    if (off.length) {
      const h = off[0].a, own = off.map((q) => q.a.op).filter(Boolean), jt = off.map((q) => q.a.by && built.joints.find((j) => q.a.by.startsWith(`${j.id}#`))).filter((j) => j?.fixed), fixes = [];
      if (own.length) fixes.push({ label: own.length > 1 ? `Удалить отверстия: ${own.length}` : `Удалить отверстие Ø${mm(h.d)}`, apply: (m) => { const L = m.ops?.[key]; if (L) { m.ops[key] = L.filter((o) => !own.includes(o.id)); if (!m.ops[key].length) delete m.ops[key]; } } });
      if (jt.length) fixes.push({ label: 'Расставить крепёж по правилу', apply: (m) => { for (const j of jt) if (m.joints?.[j.id]) delete m.joints[j.id].pts; } });
      add({ id: `offhole-${key}`, level: 'error', keys: [key], text: `«${nameOf(p)}»: отверстий за контуром детали — ${off.length} (${where(h)}).`, why: 'Отверстие попадает в вырез, в скругление или выходит за край детали. Подвиньте его или измените контур.', fixes });
    }
    if (thin.length) {
      const f = thin[0], op = f.a.op;
      add({ id: `thin-${key}`, level: f.kind === 'out' || f.left <= 0 ? 'error' : 'warn', keys: [key], text: f.kind === 'out' ? `«${nameOf(p)}»: ${where(f.a)} не помещается в плиту ${mm(p.T)} мм.` : f.left > 0 ? `«${nameOf(p)}»: ${where(f.a)} — до другой стороны остаётся ${mm(f.left)} мм.` : `«${nameOf(p)}»: ${where(f.a)} пробьёт деталь насквозь.`,
        why: 'Сверло выйдет или выдавит покрытие с другой стороны плиты.', fixes: op ? [{ label: `Глубина ${mm(Math.max(1, p.T - 3))} мм`, apply: (m) => { const o = m.ops?.[key]?.find((x) => x.id === op); if (o) o.depth = Math.max(1, p.T - 3); } }] : [] });
    }
  }
  // стыки без крепежа и детали, которые ни на чём не держатся
  if (v.bare.length) {
    const all = m.rules.joint === 'none' && v.bare.some((j) => !j.own);
    add({ id: 'bare-joints', keys: [...new Set(v.bare.map((j) => j.end.key))], text: `Стыков без крепежа: ${v.bare.length} — ${some(v.bare.map((j) => nameOf(j.end)))}.`, why: 'Детали касаются, но ничем не скреплены. Если их держит что-то другое — ничего не меняйте.',
      fixes: [{ label: 'Поставить крепёж', apply: (m) => { if (all) m.rules.joint = 'confirmat'; for (const j of v.bare) { const o = m.joints?.[j.id]; if (o) { delete o.k; delete o.pts; delete o.n; } } } }] });
  }
  if (v.loose.length && m.type !== 'free') add({ id: 'loose', keys: v.loose.map((p) => p.key), text: `Ни к чему не прикреплено: ${some(v.loose.map(nameOf))}.`, why: 'Деталь не касается соседних, поэтому крепёж поставить некуда. Подвиньте её вплотную.',
    fixes: v.loose.some((p) => m.edit?.[p.key]?.d) ? [{ label: 'Вернуть на место', apply: (m) => { for (const p of v.loose) if (m.edit?.[p.key]) delete m.edit[p.key].d; } }] : [] });
  // кромка
  const be = v.bare2.filter((e) => e.p.src !== 'b3d');
  if (be.length) {
    const e = +m.rules.edgeVisible || 1;
    add({ id: 'bare-edge', keys: [...new Set(be.map((x) => x.p.key))], text: `Видимые края без кромки: ${be.length} — ${some(be.map((x) => nameOf(x.p)))}.`, why: 'На открытом торце плиты видна стружка, и он набирает влагу.',
      fixes: [{ label: `Поставить кромку ${mm(e)} мм`, apply: (m) => { bandEdges(m, be, e); } }] });
  }
  // обработка мимо детали или разрезавшая её
  for (const p of built.parts) {
    if (p.opsOff) add({ id: `off-${p.key}`, keys: [p.key], text: `«${nameOf(p)}»: обработок мимо детали — ${p.opsOff}.`, why: 'После изменения размеров отверстие или вырез оказались за краем. Они не попадут в чертёж. Откройте «Обработать деталь» и подвиньте их.' });
    if (p.shapeCross) add({ id: `cross-${p.key}`, level: 'error', keys: [p.key], text: `«${nameOf(p)}»: контур пересекает сам себя.`, why: 'Такую деталь нельзя вырезать. Подвиньте точки контура так, чтобы линии не пересекались.', fixes: [{ label: 'Вернуть прямоугольник', apply: (m) => { if (m.shape?.[p.key]) { delete m.shape[p.key].p; if (!Object.keys(m.shape[p.key]).length) delete m.shape[p.key]; } } }] });
    if (p.opsSplit) add({ id: `cut-${p.key}`, level: 'error', keys: [p.key], text: `«${nameOf(p)}»: вырез разрезал деталь на ${p.opsSplit} части.`, why: 'В изделии останется только самый большой кусок. Уменьшите вырез или оставьте перемычку.' });
  }
  // стеклянная дверь: обычная чашка Ø35 в закалённом стекле не сверлится
  const gd = built.parts.filter((p) => p.name === 'Дверь' && (p.mkKind === 'glass' || p.mkKind === 'mirror' || p.mkKind === 'stone'));
  if (gd.length) add({ id: 'glass-door', keys: gd.map((p) => p.key), text: `Двери целиком из стекла: ${gd.length}. Обычные петли к ним не подходят.`, why: 'Нужны петли для стекла (накладка или сверление на заводе до закалки). Сообщите об этом поставщику стекла. Проще — фасад «Со стеклом»: стекло в рамке.' });
}

// Ниша / место установки: замеры ширины (верх, середина, низ) и высоты (слева, середина, справа).
// Стены и потолок редко ровные — изделие делают по самому узкому месту минус монтажный зазор.
export const NICHE_GAP = 20;
export function nicheMin(v) {
  const a = (v || []).map(Number).filter((x) => x > 0);
  return a.length ? { min: Math.min(...a), max: Math.max(...a) } : null;
}
function checkNiche(m, add) {
  const nw = nicheMin(m.niche?.w), nh = nicheMin(m.niche?.h);
  const fil = (+m.rules.fillL || 0) + (+m.rules.fillR || 0); // доборы подрезают по месту: щель на неровность стены уже в них
  if (nw && (fil ? m.W + fil > nw.max + 5 || m.W > nw.min - NICHE_GAP : m.W > nw.min - NICHE_GAP)) {
    const to = fil ? Math.min(nw.min - fil, nw.min - NICHE_GAP) : nw.min - NICHE_GAP;
    add({ id: 'niche-w', level: 'error', text: `Не войдёт в нишу по ширине: изделие ${R(m.W + fil)} мм, ниша в самом узком месте ${R(nw.min)} мм.`, why: `Нужен зазор от ${NICHE_GAP} мм на неровные стены и монтаж.`, fixes: [{ label: `Ширина ${R(to)} мм`, apply: (m) => { m.W = to; } }] });
  }
  if (nh && m.H > nh.min - NICHE_GAP) {
    const to = nh.min - NICHE_GAP;
    add({ id: 'niche-h', level: 'error', text: `Не войдёт в нишу по высоте: изделие ${R(m.H)} мм, ниша в самом низком месте ${R(nh.min)} мм.`, why: `Нужен зазор от ${NICHE_GAP} мм на неровный пол и потолок.`, fixes: [{ label: `Высота ${R(to)} мм`, apply: (m) => { m.H = to; } }] });
  } else if (nh && m.type === 'cabinet' && Math.hypot(m.H, m.D) > nh.min) {
    const to = Math.floor((Math.sqrt(nh.min ** 2 - m.D ** 2) - 10) / 10) * 10;
    add({ id: 'niche-tilt', text: `Собранный корпус не поднять: по диагонали ${R(Math.hypot(m.H, m.D))} мм, а до потолка ${R(nh.min)} мм.`, why: 'Шкаф собирают лёжа и поднимают — его угол описывает диагональ. Либо собирать стоя на месте, либо сделать ниже.', fixes: to > 0 ? [{ label: `Высота ${R(to)} мм`, apply: (m) => { m.H = to; } }] : [] });
  }
  for (const [k, v, what] of [['w', nw, 'по ширине'], ['h', nh, 'по высоте']]) {
    if (v && v.max - v.min >= 15) add({ id: `niche-skew-${k}`, text: `Ниша неровная ${what}: разница замеров ${R(v.max - v.min)} мм.`, why: `Изделие делают по меньшему замеру — щель до ${R(v.max - v.min + NICHE_GAP)} мм закройте планкой (нащельником).`, fixes: k === 'w' && m.type === 'cabinet' && !m.island && !m.slope && !fil && v.min - 80 > 300 ? [{ label: 'Доборы по 40 мм', apply: (m) => { m.W = v.min - 80; m.rules.fillL = 40; m.rules.fillR = 40; } }] : [] });
  }
}

// Фурнитура, которая не подходит к своей детали: почему и на что заменить
// Отсеки любого уровня: помещается ли короб ящика; у вложенных — ещё размеры отсека и дверей
const BOX_MIN = 150; // уже такого короба ящик бесполезен, а стяжки спереди и сзади мешают друг другу (типовое значение)
function checkOpenings(m, built, add) {
  for (const o of openings(m)) {
    const { c, node: k } = o, C = nodeName(k), w = o.x1 - o.x0, h = o.y1 - o.y0;
    const plain = (m) => { const x = compAt(m, k); x.fill = 'none'; x.drawers = 0; if (x.front === 'drawer') x.front = 'open'; sectionAt(m, k.replace(/-c\d+$/, '')).preset = 'custom'; };
    if (c.fill === 'drawers' && c.drawers > 0) {
      const box = R(w - 2 * runGap({ ...m, rules: rulesAt(m, k) })), keys = built.parts.filter((p) => p.key.startsWith(`${k}-d`)).map((p) => p.key);
      if (box < BOX_MIN) add({ id: `drw-narrow-${k}`, level: 'error', text: `${C}: ящики не помещаются по ширине — короб вышел бы ${box} мм.`, why: `Нужно хотя бы ${BOX_MIN} мм. Ящики не удалены: сделайте место шире или замените их.`, keys, fixes: [{ label: `Ширина ${R(w + BOX_MIN + 50 - box)} мм`, apply: (m) => setNodeSize(m, k.replace(/-c\d+$/, ''), R(w + BOX_MIN + 50 - box)) }, { label: 'Полки вместо ящиков', apply: plain }] });
      if (o.depth && h / c.drawers < 100) add({ id: `drw-low-${k}`, level: h / c.drawers < 70 ? 'error' : 'warn', text: `${C}: ${c.drawers} ящиков в ${R(h)} мм — фасады по ${R(h / c.drawers)} мм.`, why: 'Ящик ниже 100 мм почти ничего не вмещает, а ниже 70 мм не встанут направляющие.', keys });
    }
    if (o.depth && h < 60) add({ id: `comp-low-${k}`, level: 'error', text: `${C}: высота ${R(h)} мм — слишком низко.`, keys: [] });
    if (o.depth && !o.ci && w < 100) add({ id: `sec-narrow-${k}`, level: 'error', text: `${C}: ширина ${R(w)} мм — слишком узко.`, keys: [] });
  }
}
// Blum: чего нет в каталоге производителя для этой двери или ящика (подбор — blum.js)
function checkBlum(m, built, add) {
  const by = new Map(), W = { lift: 'Подъёмник Blum', hinge: 'Петли Blum', plate: 'Планка петли Blum', slide: 'Направляющие Blum' };
  for (const x of blumParts(m, built).miss) { const k = `${x.what}|${x.why}`; (by.get(k) || by.set(k, { ...x, keys: [] }).get(k)).keys.push(x.key); }
  for (const [k, x] of by) add({ id: `blum-${k}`, level: 'warn', keys: x.keys, text: `${W[x.what]}: по каталогу не подобрать${x.keys.length > 1 ? ` (мест: ${x.keys.length})` : ''}.`, why: `${x.why}.`,
    fixes: x.what === 'slide' && /MOVENTO$/.test(x.why) ? [{ label: 'Поставить MOVENTO', apply: (m) => { delete m.rules.blumRun; } }] : [] });
}
function checkCompat(m, built, add) {
  const by = new Map();
  for (const x of mismatches(m, built)) { const k = `${x.kind}-${x.id}-${x.why}`; (by.get(k) || by.set(k, { ...x, keys: [] }).get(k)).keys.push(x.key); }
  for (const [k, x] of by) {
    const parts = x.kind === 'slide' ? built.parts.filter((p) => x.keys.some((q) => p.key.startsWith(`${q}-`))).map((p) => p.key) : x.keys, f = x.kind === 'hinge' ? 'hinge' : 'slide';
    add({ id: `fit-${k}`, level: 'error', keys: parts, text: `${x.kind === 'hinge' ? 'Петля' : 'Направляющие'} «${x.name}» не подходит: ${x.keys.length > 1 ? `${x.keys.length} шт` : nodeName(x.key)}.`, why: x.why,
      fixes: x.alt ? [{ label: `Поставить «${x.alt.name}»`, apply: (m) => { for (const q of x.keys) setOwn(m, q, f, x.alt.id); } }] : [] });
  }
}

// Направляющие по самим ящикам: хватает ли глубины и ширины, не разошёлся ли короб после ручных правок
function checkRunners(m, parts, add) {
  const vert = parts.filter((p) => p.name.startsWith('Бок ') && p.name !== 'Бок ящика' || p.name === 'Перегородка').filter((p) => p.box && p.box[3] < 60);
  const by = new Map(), hit = (id, o, key) => { const q = by.get(id) || by.set(id, { ...o, keys: [] }).get(id); q.keys.push(key); };
  for (const a of parts) {
    if (a.name !== 'Бок ящика' || !a.key.endsWith('-side-l') || !a.run) continue;
    const kd = a.key.replace(/-side-l$/, ''), b = parts.find((p) => p.key === `${kd}-side-r`), M = at(m, kd); if (!b) continue;
    const y = a.box[1] + a.box[4] / 2, zF = a.box[2] + a.box[5], near = (x, left) => vert.filter((v) => v.box[1] <= y && v.box[1] + v.box[4] >= y && (left ? v.box[0] + v.box[3] <= x + 1 : v.box[0] >= x - 1)).sort((p, q) => (left ? q.box[0] - p.box[0] : p.box[0] - q.box[0]))[0];
    const L = near(a.box[0], true), Q = near(b.box[0] + b.box[3], false); if (!L || !Q) continue;
    const back = Math.max(L.box[2], Q.box[2], backZ(m.rules, m)), free = zF - back, W = b.box[0] + b.box[3] - a.box[0], keys = [a.key, b.key];
    const si = a.sec ?? 0, s = m.sections[si], C = nodeName(kd);
    if (a.run > free + 0.5) hit(`run-deep-${si}`, { level: 'error', text: `${C}: направляющие ${a.run} мм не помещаются, свободной глубины ${R(free)} мм.`, why: 'Короче 250 мм обычных направляющих не бывает. Нужна секция глубже или полки вместо ящиков.', fixes: [
      ...(s?.stepF || s?.step ? [{ label: 'Секция на всю глубину', apply: (m) => { delete m.sections[si].stepF; delete m.sections[si].step; } }] : [])] }, a.key);
    else if (+M.rules.slideLen > a.run) hit(`run-short-${si}-${M.rules.slideLen}`, { level: 'warn', text: `${C}: выбраны направляющие ${M.rules.slideLen} мм, а встали ${a.run} мм — по глубине помещается ${R(free - 10)} мм.`, why: 'Ящик выдвинется меньше, чем вы рассчитывали. Нужно глубже изделие — или оставьте подбор по глубине.', fixes: [
      { label: `Глубина ${R(m.D + +M.rules.slideLen + 10 - free)} мм`, apply: (m) => { m.D = Math.ceil(m.D + +M.rules.slideLen + 10 - free); } },
      { label: 'Подобрать по глубине', apply: (m) => { m.rules.slideLen = 0; for (const o of Object.values(m.own || {})) delete o.slideLen; } }] }, a.key);
    if (Math.abs(a.box[5] - (a.L ?? a.box[5])) < 1 && Math.abs(a.box[5] - b.box[5]) > 1) hit(`run-skew-${kd}`, { level: 'error', text: `${C}: бока ящика разной длины — ${R(a.box[5])} и ${R(b.box[5])} мм.`, why: 'Направляющие стоят парой: ящик перекосит.', fixes: [{ label: 'Вернуть бока как было', apply: (m) => { for (const k of keys) if (m.edit) delete m.edit[k]; } }] }, a.key);
    const need = runGap(M) + (a.spacer || 0), gl = a.box[0] - L.box[0] - L.box[3], gr = Q.box[0] - b.box[0] - b.box[3];
    if (Math.abs(gl - need) > 1 || Math.abs(gr - need) > 1) hit(`run-gap-${kd}`, { level: 'error', text: `${C}: зазор под направляющие ${R(gl)} и ${R(gr)} мм, а нужно по ${need} мм.`, why: 'С другим зазором направляющие не встанут или ящик будет болтаться. Обычно так бывает после ручной правки короба или боковин.', fixes: m.edit && [...keys, L.key, Q.key].some((k) => m.edit[k]) ? [{ label: 'Вернуть размеры по правилам', apply: (m) => { for (const k of Object.keys(m.edit)) if (k.startsWith(`${kd}-`) || k === L.key || k === Q.key) delete m.edit[k]; } }] : [] }, a.key);
  }
  for (const [id, x] of by) add({ id, level: x.level, text: x.keys.length > 1 ? `${x.text.replace(/\.$/, '')} (ящиков: ${x.keys.length}).` : x.text, why: x.why, keys: x.keys, fixes: x.fixes });
}
// Столешница изделия: вырезы под мойку и варочную, стыки
function checkTop(m, parts, add) {
  if (m.rules.top !== 'countertop' || m.island) return;
  const tops = parts.filter((p) => p.key.startsWith('countertop')), x0 = Math.min(...tops.map((p) => p.box[0])), x1 = Math.max(...tops.map((p) => p.box[0] + p.box[3])), D = Math.max(...tops.map((p) => p.box[2] + p.box[5]));
  if (!tops.length) return;
  for (const q of m.topCut || []) {
    const nm = q.k === 'sink' ? 'мойку' : 'варочную', [z0, z1] = topDepth(m, q, D), e = [q.x - q.w / 2 - x0, x1 - q.x - q.w / 2, q.z - q.h / 2 - z0, z1 - q.z - q.h / 2], lo = Math.min(...e), keys = tops.map((p) => p.key);
    if (lo < 40) add({ id: `top-cut-${q.id}`, level: lo < 20 ? 'error' : 'warn', keys, text: `Вырез под ${nm}: до края столешницы ${R(lo)} мм.`, why: 'Узкая полоска столешницы у выреза ломается: оставляют от 40–50 мм.', fixes: [{ label: 'Поставить по месту', apply: (m) => { const c = m.topCut.find((v) => v.id === q.id); c.h = Math.min(c.h, z1 - z0 - 100); c.w = Math.min(c.w, x1 - x0 - 100); c.x = Math.max(x0 + 50 + c.w / 2, Math.min(x1 - 50 - c.w / 2, c.x)); c.z = Math.max(z0 + 50 + c.h / 2, Math.min(z1 - 50 - c.h / 2, c.z)); } }] });
    for (const p of tops) for (const s of [p.box[0], p.box[0] + p.box[3]]) if (s > x0 + 1 && s < x1 - 1 && p.box[0] === s && Math.abs(s - q.x) < q.w / 2 + 95) add({ id: `top-join-${q.id}`, level: Math.abs(s - q.x) < q.w / 2 + 20 ? 'error' : 'warn', keys, text: `Стык столешницы в ${R(Math.max(0, Math.abs(s - q.x) - q.w / 2))} мм от выреза под ${nm}.`, why: 'Стык и вырез рядом ослабляют столешницу и пропускают воду. Держите их не ближе 100 мм друг от друга.', fixes: m.topJoin?.length ? [{ label: 'Стыки — сами', apply: (m) => { delete m.topJoin; } }] : [] });
    const post = parts.filter((p) => p.name === 'Перегородка' && p.box[0] + p.box[3] > q.x - q.w / 2 && p.box[0] < q.x + q.w / 2 && p.box[1] + p.box[4] > tops[0].box[1] - 60);
    if (post.length) add({ id: `top-post-${q.id}`, level: 'error', keys: post.map((p) => p.key), text: `Под вырезом под ${nm} стоит перегородка.`, why: 'Чаша мойки или корпус варочной упрётся в перегородку.', fixes: [{ label: 'Сдвинуть к середине секции', apply: (m) => { const o = openings(m).filter((v) => !v.depth && v.x1 - v.x0 >= q.w).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - q.x) - Math.abs((b.x0 + b.x1) / 2 - q.x))[0], c = m.topCut.find((v) => v.id === q.id); if (o) c.x = Math.round((o.x0 + o.x1) / 2); else c.w = Math.max(300, Math.round(Math.max(...m.sections.map((s) => s.w)) - 40)); } }] });
    const dr = parts.filter((p) => /^(Бок|Задняя стенка|Лоб) ящика$/.test(p.name) && p.box[0] < q.x + q.w / 2 && p.box[0] + p.box[3] > q.x - q.w / 2 && p.box[1] + p.box[4] > tops[0].box[1] - (q.k === 'sink' ? 180 : 60));
    if (dr.length) add({ id: `top-drw-${q.id}`, level: 'warn', keys: dr.map((p) => p.key), text: `Ящик под вырезом под ${nm}: места сверху не хватит.`, why: q.k === 'sink' ? 'Чаша мойки уходит вниз примерно на 180 мм, ниже ещё сифон.' : 'Корпус варочной уходит вниз примерно на 60 мм.' });
  }
}

function checkCabinet(m, add, keysOf, partList) {
  const r = m.rules, t = r.t, n = m.sections.length;
  const P = baseH(m), T = topH(m);
  const unfixAll = (m) => { m.sections.forEach((s) => { s.fixed = false; s.comps.forEach((c) => { c.fixed = false; }); }); };

  // Основание и столешница не должны съедать всю высоту.
  if (P + T + 2 * t + 60 > m.H) {
    add({ id: 'base-h', level: 'error', text: `Высота ${R(m.H)} мм меньше, чем основание ${R(P)} мм + столешница + крыша и дно.`, why: 'Внутри не остаётся места.', fixes: [{ label: `Высота ${R(P + T + 2 * t + 300)} мм`, apply: (m) => { m.H = R(P + T + 2 * t + 300); } }] });
  } else if (P > m.H * 0.3) {
    add({ id: 'base-tall', text: `${r.base === 'plinth' ? 'Цоколь' : 'Опоры'} ${R(P)} мм — почти треть высоты изделия.`, fixes: [{ label: `${r.base === 'plinth' ? 'Цоколь' : 'Опоры'} 100 мм`, apply: (m) => { m.rules[m.rules.base !== 'plinth' ? 'legH' : 'plinth'] = 100; } }] });
  }

  // Секции должны помещаться в ширину.
  const need = m.sections.reduce((a, s) => a + s.w, 0) + m.W - innerWidth(m);
  if (need > m.W + 1) {
    add({ id: 'sec-sum', level: 'error', text: `Секции вместе ${R(need)} мм, а ширина изделия ${R(m.W)} мм.`, why: 'Секции (и двери на них) шире самого шкафа — так собрать нельзя.', keys: keysOf((p) => p.sec !== undefined && p.group === 'Фасады'),
      fixes: [{ label: `Ширина изделия ${R(need)} мм`, apply: (m) => { m.W = R(need); } }, { label: 'Поделить ширину поровну', apply: (m) => { unfixAll(m); m.sections.forEach((s) => { s.w = 1; }); } }] });
  }
  const minW = (n + 1) * t + n * 100;
  if (m.W < minW) {
    add({ id: 'too-many-sec', level: 'error', text: `${n} секций не поместятся в ширину ${R(m.W)} мм.`, why: 'Каждой секции нужно хотя бы 100 мм внутри.', fixes: [
      { label: `Оставить ${Math.max(1, Math.floor((m.W - t) / (100 + t)))} секц.`, apply: (m) => { m.sections.length = Math.max(1, Math.floor((m.W - t) / (100 + t))); } },
      { label: `Ширина ${R(minW)} мм`, apply: (m) => { m.W = R(minW); } }] });
  }

  checkDoors(m, add, keysOf, partList);

  m.sections.forEach((s, si) => {
    const S = `Секция ${si + 1}`, sk = `s${si}-`;
    const inSec = (p) => p.key.startsWith(sk);
    const hNeed = s.comps.reduce((a, c) => a + c.h, 0) + m.H - innerHeight(m, s);
    if (hNeed > m.H + 1) {
      add({ id: `comp-sum-${si}`, level: 'error', text: `${S}: отсеки вместе ${R(hNeed)} мм, а высота изделия ${R(m.H)} мм.`, why: 'Отсеки выше шкафа.', keys: keysOf(inSec),
        fixes: [{ label: `Высота изделия ${R(hNeed)} мм`, apply: (m) => { m.H = R(hNeed); } }, { label: 'Ужать отсеки под высоту', apply: (m) => { m.sections[si].comps.forEach((c) => { c.fixed = false; }); } }] });
    }
    if (s.w < 100) {
      add({ id: `sec-narrow-${si}`, level: 'error', text: `${S}: ширина ${R(s.w)} мм — внутрь ничего не поместится.`, keys: keysOf(inSec),
        fixes: [...(n > 1 ? [{ label: `Убрать секцию ${si + 1}`, apply: (m) => { spliceSections(m, si, 1); } }] : []), { label: 'Разрешить тянуться', apply: unfixAll }] });
    } else if (s.w < 250 && s.comps.some((c) => c.front !== 'open')) { // открытая ниша под бутылки и полотенца узкой быть может
      add({ id: `sec-narrow-${si}`, text: `${S}: ширина ${R(s.w)} мм — очень узкая.`, keys: keysOf(inSec) });
    }
    if (s.w > 900 && t <= 18 && s.comps.length > 1) {
      add({ id: `sag-${si}`, text: `${S}: полки ${R(s.w)} мм длиннее 900 мм, будут прогибаться.`, why: 'ЛДСП 16–18 мм провисает на большом пролёте.', keys: keysOf((p) => inSec(p) && p.name === 'Полка'),
        fixes: [{ label: 'Разделить секцию на две', apply: (m) => splitSection(m, si) }] });
    }

    // Двери: створки по ширине и высоте.
    // у двери на несколько секций ширина створки своя — её проверяет checkDoors
    const joined = s.joinNext || m.sections[si - 1]?.joinNext;
    const hasDoor = r.doors !== 'slide' && !joined && s.comps.some((c) => c.front === 'door');
    if (hasDoor) {
      const doors = keysOf((p) => inSec(p) && p.name === 'Дверь');
      const leaf = (s.w + t - r.gap * s.leaves) / s.leaves / (partList.some((p) => p.mech === 'fold' && doors.includes(p.key)) ? 2 : 1); // складная — из двух половин
      // подъёмные и откидные двери бывают широкими — у них петли по длинной стороне
      const sideways = !doors.length || partList.filter((p) => doors.includes(p.key)).some((p) => !['lift', 'flap'].includes(p.mech));
      if (leaf > 600 && sideways) {
        add({ id: `leaf-wide-${si}`, level: leaf > 900 ? 'error' : 'warn', text: `${S}: створка двери ${R(leaf)} мм шириной.`, why: leaf > 900 ? 'Такая дверь тяжёлая, её не удержат петли, и она заденет всё вокруг при открывании.' : 'Обычно створку делают не шире 600 мм.', keys: doors,
          fixes: s.leaves < 3 ? [{ label: `${s.leaves + 1} створки`, apply: (m) => { m.sections[si].leaves += 1; } }] : [{ label: 'Разделить секцию на две', apply: (m) => splitSection(m, si) }] });
      }
      if (leaf < 250) {
        add({ id: `leaf-narrow-${si}`, level: leaf < 120 ? 'error' : 'warn', text: `${S}: створка двери всего ${R(leaf)} мм шириной.`, why: 'На узкую дверь не встанут петли и ручка.', keys: doors,
          fixes: s.leaves > 1 ? [{ label: `${s.leaves - 1} створк${s.leaves - 1 === 1 ? 'а' : 'и'}`, apply: (m) => { m.sections[si].leaves -= 1; } }] : [{ label: 'Сделать открытой', apply: (m) => { m.sections[si].comps.forEach((c) => { if (c.front === 'door') c.front = 'open'; }); } }] });
      }
      const doorH = Math.max(0, ...partList.filter((p) => doors.includes(p.key)).map((p) => p.L));
      if (doorH > 2400) add({ id: `door-tall-${si}`, text: `${S}: дверь ${R(doorH)} мм высотой — выше 2400 мм.`, why: 'Длинную дверь ведёт, лучше разделить полкой на две.', keys: doors });
    }

    s.comps.forEach((c, ci) => {
      const C = `${S}, отсек ${ci + 1}`;
      const ck = keysOf((p) => p.key.startsWith(`${sk}c${ci}-`));
      if (c.h < 60) add({ id: `comp-low-${si}-${ci}`, level: 'error', text: `${C}: высота ${R(c.h)} мм — слишком низко.`, keys: ck, fixes: s.comps.length > 1 ? [{ label: 'Убрать отсек', apply: (m) => { spliceComps(m, si, ci, 1); m.sections[si].preset = 'custom'; } }] : [] });
      const Ds = m.D - (m.rules.doors === 'slide' ? 0 : +s.stepF || 0); // секция мельче спереди
      if (c.fill === 'drawers' && c.drawers > 0) {
        const hF = c.h / c.drawers;
        const fit = Math.max(1, Math.floor(c.h / 140));
        if (hF < 100) add({ id: `drw-low-${si}-${ci}`, level: hF < 70 ? 'error' : 'warn', text: `${C}: ${c.drawers} ящиков в ${R(c.h)} мм — фасады по ${R(hF)} мм.`, why: 'Ящик ниже 100 мм почти ничего не вмещает, а ниже 70 мм не встанут направляющие.', keys: ck,
          fixes: [{ label: `${fit} ящик${fit === 1 ? '' : fit < 5 ? 'а' : 'ов'}`, apply: (m) => { m.sections[si].comps[ci].drawers = fit; m.sections[si].preset = 'custom'; } }] });
        if (m.D < 280) add({ id: `drw-deep-${si}-${ci}`, level: 'error', text: `${C}: ящики при глубине ${R(m.D)} мм.`, why: 'Самые короткие направляющие — 250 мм, плюс задняя стенка и фасад.', keys: ck,
          fixes: [{ label: 'Глубина 350 мм', apply: (m) => { m.D = 350; } }, { label: 'Полки вместо ящиков', apply: (m) => { const x = m.sections[si].comps[ci]; x.fill = 'none'; x.front = 'door'; m.sections[si].preset = 'custom'; } }] });
        if (s.w > 1000) add({ id: `drw-wide-${si}-${ci}`, text: `${C}: ящик шириной ${R(s.w)} мм.`, why: 'Широкий ящик перекашивает, обычно до 1000 мм.', keys: ck, fixes: [{ label: 'Разделить секцию на две', apply: (m) => splitSection(m, si) }] });
      }
      if (c.fill === 'rail') {
        if (Ds < 450) add({ id: `rail-deep-${si}-${ci}`, level: Ds < 350 ? 'error' : 'warn', text: `${C}: штанга для одежды при глубине ${R(Ds)} мм.`, why: 'Плечики шириной 450 мм не поместятся поперёк.', keys: ck,
          fixes: [{ label: 'Глубина 550 мм', apply: (m) => { m.D = 550 + (+m.sections[si].stepF || 0); } }, { label: 'Полки вместо штанги', apply: (m) => { m.sections[si].comps[ci].fill = 'none'; m.sections[si].preset = 'custom'; } }] });
        if (c.h < 800) add({ id: `rail-low-${si}-${ci}`, text: `${C}: штанга в отсеке ${R(c.h)} мм — одежда не повиснет.`, why: 'Для рубашек нужно от 900 мм, для платьев — от 1400 мм.', keys: ck,
          fixes: [{ label: 'Сделать полкой', apply: (m) => { m.sections[si].comps[ci].fill = 'none'; m.sections[si].preset = 'custom'; } }] });
      }
      if (c.fill !== 'drawers') checkInterior(m, s, si, c, ci, C, ck, add);
    });
  });
}

// Двери: купе, подъёмные и откидные механизмы, сторона петель.
// Купе: внутренний ящик за местом, где двери перекрываются, не выдвинуть до конца
function slideDrawers(m, parts, add) {
  const copy = (f) => { const c = JSON.parse(JSON.stringify(m)); f(c); solve(c); return slideBlocked(c, build(c).parts); };
  for (const g of slideBlocked(m, parts)) {
    const C = nodeName(g.node), fixes = [], src = compAt(m, g.node), ok = (f) => { try { return !copy(f).some((q) => q.keys.length); } catch (e) { return false; } };
    // 1) проставка шире — если не хватает немного
    const sp = Math.ceil((16 + g.over) / 2) * 2 + 2, wide = (c) => { compAt(c, g.node).sp = sp; };
    if (g.over <= 60 && ok(wide)) fixes.push({ label: `Проставки ${sp} мм`, apply: wide });
    // 2) в другую секцию, где ящики выходят
    for (const [k, s] of m.sections.entries()) {
      if (g.node.startsWith(`s${k}-`)) continue;
      const ci = s.comps.findIndex((x) => x.front === 'door' && !x.inner && !x.sub?.length && x.h >= src.inner * INNER_SLOT + 20); if (ci < 0) continue;
      const go = (c) => { const a = compAt(c, g.node), b = c.sections[k].comps[ci]; b.inner = a.inner; if (a.sp) b.sp = a.sp; a.inner = 0; };
      if (ok(go)) { fixes.push({ label: `Перенести в секцию ${k + 1}`, apply: go }); break; }
    }
    // 3) другое число дверей
    const n = slideCount(m), nn = [n + 1, n - 1, n + 2].find((v) => { const w = (m.W + m.rules.slideOverlap * (v - 1)) / v; return v >= 2 && w >= 450 && w <= 1100 && ok((c) => { c.rules.slideN = v; }); });
    if (nn) fixes.push({ label: `Дверей: ${nn}`, apply: (c) => { c.rules.slideN = nn; } });
    add({ id: `slide-inner-${g.node}`, level: 'error', text: `${C}: ${g.n > 1 ? `внутренние ящики (${g.n})` : 'внутренний ящик'} не выйдут полностью — мешает дверь-купе.`, why: `Двери перекрываются прямо перед ящиком: не хватает ${mm(g.over)} мм.`, keys: g.keys, fixes });
  }
}
function checkDoors(m, add, keysOf, parts) {
  const r = m.rules;
  if (r.doors === 'slide') {
    const drw = [];
    m.sections.forEach((s, si) => s.comps.forEach((c, ci) => { if (c.front === 'drawer') drw.push([si, ci]); }));
    if (drw.length) add({ id: 'slide-drawers', level: 'error', text: `Купе: фасады ящиков (${drw.length}) упрутся в раздвижные двери.`, why: 'Двери купе едут прямо перед корпусом — ящики с наружным фасадом не выдвинуть.', keys: keysOf((p) => p.name === 'Фасад ящика'),
      fixes: [{ label: 'Сделать ящики внутренними', apply: (m) => drw.forEach(([si, ci]) => { const c = m.sections[si].comps[ci]; c.inner = Math.max(1, Math.min(c.drawers || 1, Math.floor((c.h - 20) / 160))); c.fill = 'none'; c.front = 'door'; c.drawers = 0; m.sections[si].preset = 'custom'; }) },
        { label: 'Вернуть распашные двери', apply: (m) => { m.rules.doors = 'hinged'; } }] });
    const n = slideCount(m), w = (m.W + r.slideOverlap * (n - 1)) / n;
    if (w > 1100) add({ id: 'slide-wide', text: `Купе: дверь ${R(w)} мм — шире 1100 мм.`, why: 'Широкая дверь купе тяжёлая и плохо катится.', keys: keysOf((p) => p.name === 'Дверь-купе'), fixes: [{ label: `${n + 1} двери`, apply: (m) => { m.rules.slideN = n + 1; } }] });
    slideDrawers(m, parts, add);
    if (w < 450) add({ id: 'slide-narrow', text: `Купе: дверь всего ${R(w)} мм шириной.`, why: 'Узкие двери купе почти не открывают проход.', keys: keysOf((p) => p.name === 'Дверь-купе'), fixes: [{ label: `${Math.max(2, n - 1)} двери`, apply: (m) => { m.rules.slideN = Math.max(2, n - 1); } }] });
    return;
  }
  // дверь на две секции: у соседней секции дверь должна совпадать по высоте
  m.sections.forEach((s, si) => {
    if (!s.joinNext) return;
    const ok = parts.some((p) => p.name === 'Дверь' && p.secs?.includes(si) && p.secs?.includes(si + 1));
    if (!ok) add({ id: `join-${si}`, text: `Секции ${si + 1} и ${si + 2}: общую дверь сделать нельзя.`, why: si + 1 >= m.sections.length ? 'Справа нет секции.' : 'Двери этих секций не совпадают по высоте — выровняйте полки или фасады.', keys: parts.filter((p) => p.name === 'Дверь' && (p.sec === si || p.sec === si + 1)).map((p) => p.key),
      fixes: [{ label: 'Отдельные двери', apply: (m) => { m.sections[si].joinNext = false; } }] });
  });
  for (const p of parts.filter((x) => x.name === 'Дверь' && x.secs?.length > 1 && (x.mech || 'hinge') === 'hinge')) {
    if (p.Wd > 600) add({ id: `leaf-wide-${p.key}`, level: p.Wd > 900 ? 'error' : 'warn', text: `Общая дверь секций ${p.secs.map((x) => x + 1).join('–')}: створка ${R(p.Wd)} мм шириной.`, why: 'Обычно створку делают не шире 600 мм, шире 900 мм её не удержат петли.', keys: [p.key],
      fixes: m.sections[p.sec].leaves < 3 ? [{ label: `${m.sections[p.sec].leaves + 1} створки`, apply: (m) => { m.sections[p.sec].leaves += 1; } }] : [{ label: 'Отдельные двери', apply: (m) => { m.sections[p.sec].joinNext = false; } }] });
  }
  for (const p of parts.filter((x) => x.name === 'Дверь')) {
    const S = `Секция ${p.sec + 1}`;
    if (p.fold === 2) continue;
    if (p.fold === 1 && p.Wd < 180) add({ id: `fold-narrow-${p.key}`, text: `${S}: половинки складной двери по ${R(p.Wd)} мм.`, why: 'Складную дверь делают из половинок от 180 мм — иначе некуда поставить петли.', keys: [p.key, `${p.key}b`], fixes: [{ label: 'Сделать распашной', apply: (m) => { const c = { ...(m.doorCfg[p.key] || {}) }; delete c.mech; m.doorCfg[p.key] = c; } }] });
    const reset = (f) => (m) => { m.doorCfg ||= {}; const c = { ...(m.doorCfg[p.key] || {}) }; delete c[f]; m.doorCfg[p.key] = c; };
    if (p.mech === 'lift' && p.L > 900) add({ id: `lift-tall-${p.key}`, level: 'error', text: `${S}: подъёмная дверь ${R(p.L)} мм высотой.`, why: 'Подъёмные механизмы держат фасады до 900 мм высотой.', keys: [p.key], fixes: [{ label: 'Сделать распашной', apply: reset('mech') }] });
    if (p.mech === 'flap' && p.L > 800) add({ id: `flap-tall-${p.key}`, text: `${S}: откидная дверь ${R(p.L)} мм высотой.`, why: 'Откидной фасад выше 800 мм выступает далеко вперёд и тяжёл для механизма.', keys: [p.key], fixes: [{ label: 'Сделать распашной', apply: reset('mech') }] });
    // петель меньше, чем нужно по высоте и весу
    if (p.need > p.hinges) { const w = p.need > p.byH; add({ id: `hinge-few-${p.key}`, level: p.need - p.hinges > 1 ? 'error' : 'warn', text: `${S}: у двери ${p.hinges} петли, а нужно ${p.need}.`, why: w ? `По высоте хватило бы ${p.byH}, но дверь весит ${mm(p.kg)} кг. Нормы по весу — обычная практика, не таблица производителя.` : `Высота двери ${R(p.L)} мм.`, keys: [p.key], fixes: [{ label: `Поставить ${p.need}`, apply: (m) => { const c = { ...(m.doorCfg?.[p.key] || {}) }; delete c.hn; delete c.hy; (m.doorCfg ||= {})[p.key] = c; } }] }); }
    if (p.kg > MAX_DOOR_KG && p.hinges && !p.lift && m.rules.hwSys !== 'blum' && ['hinge', 'fold'].includes(p.mech || 'hinge')) add({ id: `door-heavy-${p.key}`, text: `${S}: дверь весит ${mm(p.kg)} кг.`, why: `Обычные петли рассчитаны на двери примерно до ${MAX_DOOR_KG} кг.`, keys: [p.key], fixes: (m.sections[p.sec]?.leaves || 1) < 3 && !p.key.includes('-c') ? [{ label: `${(m.sections[p.sec].leaves || 1) + 1} створки`, apply: (m) => { m.sections[p.sec].leaves = (m.sections[p.sec].leaves || 1) + 1; } }] : [] });
    // петли посреди секции не к чему крепить: у створки рядом с другой створкой
    const sec = m.sections[p.sec], leaves = sec?.leaves || 1;
    if (['hinge', 'fold'].includes(p.mech || 'hinge') && leaves > 1 && m.doorCfg?.[p.key]?.hinge) {
      const q = parseInt(p.key.split('-').pop(), 10);
      const bad = (p.hinge === 'l' && q > 0) || (p.hinge === 'r' && q < leaves - 1);
      if (bad) add({ id: `hinge-mid-${p.key}`, level: 'error', text: `${S}: петли створки ${q + 1} посреди секции.`, why: 'Там нет стенки, к которой крепятся петли, — только соседняя створка.', keys: [p.key], fixes: [{ label: 'Петли на другую сторону', apply: reset('hinge') }, { label: 'Одна створка', apply: (m) => { m.sections[p.sec].leaves = 1; } }] });
    }
  }
}

// Наполнение от дизайнера: внутренние ящики, съёмные полки, аксессуары.
function checkInterior(m, s, si, c, ci, C, ck, add) {
  const acc = c.acc || [];
  const drop = (a) => (m) => { const x = m.sections[si].comps[ci]; x.acc = (x.acc || []).filter((y) => y !== a); };
  const fitIn = Math.max(0, Math.floor((c.h - 20) / INNER_SLOT));
  if ((c.inner | 0) > fitIn) add({ id: `inner-fit-${si}-${ci}`, level: 'error', text: `${C}: ${c.inner} внутр. ящ. не помещаются в ${R(c.h)} мм.`, why: `Каждому внутреннему ящику нужно ${INNER_SLOT} мм высоты.`, keys: ck,
    fixes: [{ label: fitIn ? `Оставить ${fitIn}` : 'Убрать внутренние ящики', apply: (m) => { m.sections[si].comps[ci].inner = fitIn; } }, { label: `Отсек ${(c.inner | 0) * INNER_SLOT + 20} мм`, apply: (m) => { const x = m.sections[si].comps[ci]; x.h = (x.inner | 0) * INNER_SLOT + 20; x.fixed = true; } }] });
  if ((c.inner | 0) > 0 && m.D < 350) add({ id: `inner-deep-${si}-${ci}`, level: 'error', text: `${C}: внутренние ящики при глубине ${R(m.D)} мм.`, why: 'За дверью остаётся меньше 300 мм — короче направляющих не бывает.', keys: ck, fixes: [{ label: 'Убрать внутренние ящики', apply: (m) => { m.sections[si].comps[ci].inner = 0; } }] });
  if ((c.inner | 0) > 0 && c.front !== 'door') add({ id: `inner-open-${si}-${ci}`, text: `${C}: внутренние ящики без двери.`, why: 'Внутренние ящики обычно прячут за дверью; в открытом отсеке лучше обычные ящики.', keys: ck });
  const nAdj = c.adj | 0;
  if (nAdj > 0) {
    const gap = (c.h - (c.inner | 0) * INNER_SLOT) / (nAdj + 1) - m.rules.t;
    if (gap < 120) { const ok = Math.max(0, Math.floor((c.h - (c.inner | 0) * INNER_SLOT) / (120 + m.rules.t)) - 1); add({ id: `adj-dense-${si}-${ci}`, text: `${C}: съёмные полки через ${R(gap)} мм.`, why: 'Между полками меньше 120 мм почти ничего не ставится.', keys: ck, fixes: [{ label: ok ? `Оставить ${ok}` : 'Убрать съёмные полки', apply: (m) => { m.sections[si].comps[ci].adj = ok; } }] }); }
  }
  for (const a of acc) {
    const A = ACCESSORIES[a];
    if (!A) continue;
    if (A.minH && c.h < A.minH) add({ id: `acc-low-${a}-${si}-${ci}`, level: 'error', text: `${C}: «${A.name}» нужен отсек от ${A.minH} мм, а здесь ${R(c.h)} мм.`, keys: ck, fixes: [{ label: `Убрать «${A.name}»`, apply: drop(a) }, { label: `Отсек ${A.minH} мм`, apply: (m) => { const x = m.sections[si].comps[ci]; x.h = A.minH; x.fixed = true; } }] });
    if (a === 'mirror' && c.front !== 'door') add({ id: `acc-mirror-${si}-${ci}`, level: 'error', text: `${C}: зеркало, а двери нет.`, why: 'Зеркало клеится на дверь.', keys: ck, fixes: [{ label: 'Поставить дверь', apply: (m) => { m.sections[si].comps[ci].front = 'door'; } }, { label: 'Убрать зеркало', apply: drop(a) }] });
    if (a === 'lift' && (s.w < 450 || s.w > 1200)) add({ id: `acc-lift-w-${si}-${ci}`, text: `${C}: пантограф в секции ${R(s.w)} мм.`, why: 'Пантографы выпускают для ширины 450–1200 мм.', keys: ck, fixes: [{ label: 'Убрать пантограф', apply: drop(a) }] });
    if (a === 'lift' && c.fill === 'rail') add({ id: `acc-lift-rail-${si}-${ci}`, text: `${C}: и штанга, и пантограф в одном отсеке.`, why: 'Пантограф уже держит штангу — обычная мешает ему опускаться.', keys: ck, fixes: [{ label: 'Убрать обычную штангу', apply: (m) => { m.sections[si].comps[ci].fill = 'none'; m.sections[si].preset = 'custom'; } }] });
    if ((a === 'trousers' || a === 'basket' || a === 'shoes') && m.D < 400) add({ id: `acc-deep-${a}-${si}-${ci}`, level: 'error', text: `${C}: «${A.name}» при глубине ${R(m.D)} мм.`, why: 'Выдвижным аксессуарам нужна глубина от 400 мм.', keys: ck, fixes: [{ label: `Убрать «${A.name}»`, apply: drop(a) }] });
    if (a === 'trousers' && s.w < 400) add({ id: `acc-tr-w-${si}-${ci}`, text: `${C}: брючница в секции ${R(s.w)} мм.`, why: 'Брючницы делают от 400 мм шириной.', keys: ck, fixes: [{ label: 'Убрать брючницу', apply: drop(a) }] });
  }
}

// Рамные изделия: длинная плита без опоры снизу
function checkFrame(m, built, add) {
  const bad = built ? frameSpans(m, built) : []; if (!bad.length) return;
  const g = Math.max(...bad.map((x) => x.gap)), F = FRAMES[m.frame.k], o = frameOf(m);
  add({ id: 'frame-sag', text: `${bad.length > 1 ? 'Плиты' : `«${bad[0].p.name}»`}: ${R(g)} мм без опоры — ${bad.length > 1 ? 'будут' : 'будет'} прогибаться.`, why: 'ЛДСП провисает на пролёте больше 1200 мм. Поставьте среднюю опору, ребро снизу или возьмите плиту толще.', keys: bad.map((x) => x.p.key),
    fixes: F.opts.mid && !o.mid ? [{ label: 'Добавить среднюю опору', apply: (m) => { m.frame.mid = 1; } }] : [] });
}
function checkTable(m, add) {
  const r = m.rules;
  if (r.modesty > m.H - r.topT - 100) add({ id: 'modesty', level: 'error', text: `Царга ${R(r.modesty)} мм почти во всю высоту стола.`, why: 'Под столом не останется места для ног.', fixes: [{ label: 'Царга 300 мм', apply: (m) => { m.rules.modesty = 300; } }] });
  if (m.W > 1200 && r.modesty > 0) add({ id: 'table-long', text: `Стол ${R(m.W)} мм длиной на двух опорах.`, why: 'Длиннее 1200 мм нужна средняя опора, иначе столешница прогнётся.' });
}

const AXI = { x: 0, y: 1, z: 2 };
// p проходит насквозь через толщину q: по оси толщины q выступает с обеих сторон
const passes = (p, q) => { const i = AXI[q.ax]; return p.box[i] < q.box[i] - 1 && p.box[i] + p.box[i + 3] > q.box[i] + q.box[i + 3] + 1; };
// «С нуля»: детали не должны заходить друг в друга, висеть в воздухе или быть нулевыми.
function checkFree(m, add) {
  const fs = m.free || [];
  const nm = (p) => `«${p.name || 'Панель'}»`;
  const idx = (m, id) => m.free.findIndex((x) => x.id === id);
  const tilted = (p) => !!(+m.shape?.[p.id]?.tilt?.deg || m.shape?.[p.id]?.tilt?.q);
  if (!fs.length) add({ id: 'free-empty', text: 'В изделии пока нет ни одной детали.', why: 'Добавьте панели во вкладке «С нуля».' });
  fs.forEach((p) => {
    if (p.box.slice(3).some((v) => !(v >= 1))) add({ id: `free-zero-${p.id}`, level: 'error', text: `${nm(p)}: один из размеров меньше 1 мм.`, keys: [p.id], fixes: [{ label: 'Удалить деталь', apply: (m) => { m.free.splice(idx(m, p.id), 1); } }] });
  });
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
    const a = fs[i], b = fs[j], o = overlap(a.box, b.box);
    if (!o || tilted(a) || tilted(b)) continue; // наклонная деталь: её коробка не совпадает с местом в 3D
    // детали из Базиса: паз под тонкую стенку и угловые соединения (скос, «ус») — так задумано в Базисе;
    // ошибка — только если одна деталь насквозь проходит через толщину другой
    if (a.src === 'b3d' && b.src === 'b3d') {
      const groove = Math.min(a.box[3 + AXI[a.ax]], b.box[3 + AXI[b.ax]]) <= 6 && Math.min(...o) <= 12;
      if (groove || !passes(a, b) && !passes(b, a)) continue;
    }
    // выталкиваем вторую деталь по оси наименьшего захода
    const ax = o.indexOf(Math.min(...o));
    const dir = b.box[ax] + b.box[ax + 3] / 2 >= a.box[ax] + a.box[ax + 3] / 2 ? 1 : -1;
    const AXN = ['вправо', 'вверх', 'вперёд'], AXM = ['влево', 'вниз', 'назад'];
    // режем ту деталь, что длинная по оси захода (полка поперёк перегородки), — как в мастерской
    const AXK = { x: 0, y: 1, z: 2 };
    const [cut, by] = AXK[b.ax] !== ax ? [b, a] : [a, b];
    const fixes = [];
    if (AXK[cut.ax] !== ax) {
      const c0 = cut.box[ax], c1 = c0 + cut.box[ax + 3], b0 = by.box[ax], b1 = b0 + by.box[ax + 3];
      if (c0 < b0 - 1 && c1 > b1 + 1) fixes.push({ label: `Разрезать ${nm(cut)} на две по ${nm(by)}`, apply: (m) => { const x = m.free[idx(m, cut.id)]; const y = JSON.parse(JSON.stringify(x)); y.id = newId('f'); x.box[ax + 3] = b0 - c0; y.box[ax] = b1; y.box[ax + 3] = c1 - b1; if (m.paint[x.id]) m.paint[y.id] = m.paint[x.id]; m.free.push(y); } });
      else if (c1 - b1 >= 1 || b0 - c0 >= 1) fixes.push({ label: `Укоротить ${nm(cut)} до ${nm(by)}`, apply: (m) => { const x = m.free[idx(m, cut.id)]; if ((c0 + c1) / 2 >= (b0 + b1) / 2) { x.box[ax] = b1; x.box[ax + 3] = c1 - b1; } else x.box[ax + 3] = b0 - c0; } });
    }
    add({ id: `free-ovl-${a.id}-${b.id}`, level: 'error', text: `${nm(a)} и ${nm(b)} заходят друг в друга на ${R(Math.min(...o))} мм.`, why: 'Две детали не могут занимать одно место: одну надо разрезать, укоротить или сдвинуть.', keys: [a.id, b.id],
      fixes: [...fixes, { label: `Сдвинуть ${nm(b)} ${dir > 0 ? AXN[ax] : AXM[ax]} на ${R(o[ax])} мм`, apply: (m) => { const x = m.free[idx(m, b.id)]; x.box[ax] += dir * o[ax]; } }] });
  }
  // висит: ни на полу, ни в касании с другой деталью (кроме навесных — их видно по всем деталям выше пола)
  const minY = Math.min(...fs.map((p) => p.box[1]));
  fs.forEach((p) => {
    if (fs.length < 2 || Math.abs(p.box[1] - minY) < 0.6 || /купе/i.test(p.name) || tilted(p)) return;
    if (p.src === 'b3d' && (p.mat === 'front' || p.role === 'door')) return; // фасады из Базиса держатся на петлях с зазором
    if (fs.some((q) => q !== p && contact(p.box, q.box))) return;
    const below = fs.filter((q) => q !== p && q.box[1] + q.box[4] <= p.box[1] + 0.6 && [0, 2].every((i) => Math.min(p.box[i] + p.box[i + 3], q.box[i] + q.box[i + 3]) - Math.max(p.box[i], q.box[i]) > 0.6));
    const to = below.length ? Math.max(...below.map((q) => q.box[1] + q.box[4])) : minY;
    add({ id: `free-float-${p.id}`, text: `${nm(p)} ни к чему не прикреплена — висит в воздухе.`, why: 'Каждая деталь должна касаться хотя бы одной другой, иначе её нечем закрепить.', keys: [p.id],
      fixes: [{ label: `Опустить на ${R(p.box[1] - to)} мм`, apply: (m) => { m.free[idx(m, p.id)].box[1] = to; } }] });
  });
}

// Делит секцию пополам: вторая половина — копия первой.
export function splitSection(m, si) {
  const s = m.sections[si];
  const copy = JSON.parse(JSON.stringify(s));
  copy.id = newId('s'); copy.comps.forEach((c) => { c.id = newId('c'); });
  s.w = copy.w = (s.w - m.rules.t) / 2;
  s.leaves = copy.leaves = Math.max(1, Math.ceil(s.leaves / 2));
  spliceSections(m, si + 1, 0, copy);
}
