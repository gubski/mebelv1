// Проверка на здравый смысл: что физически не получится (ошибка) и что странно (предупреждение).
// Каждая находка: id, уровень, текст, «почему», детали для подсветки и готовые исправления.
// Чистые функции: исправление получает модель и меняет её на месте.

import { PRODUCTS, ACCESSORIES, INNER_SLOT, newId } from './model.js';
import { baseH, topH } from './layout.js';
import { slideCount } from './rules.js';

// Обычные размеры изделий, мм: [мин, макс]. Вне их — предупреждение, а не запрет.
export const LIMITS = {
  wardrobe: { W: [400, 3600], H: [1200, 2800], D: [350, 750] },
  chest: { W: [400, 2000], H: [500, 1300], D: [300, 600] },
  kitchenBase: { W: [150, 1200], H: [700, 950], D: [300, 700] },
  wall: { W: [150, 1200], H: [250, 1000], D: [200, 450] },
  shelving: { W: [300, 3000], H: [300, 2800], D: [200, 600] },
  pencil: { W: [250, 600], H: [1200, 2600], D: [300, 650] },
  tv: { W: [600, 3000], H: [250, 800], D: [300, 600] },
  desk: { W: [600, 2400], H: [600, 800], D: [400, 900] },
};
const DIM = { W: 'Ширина', H: 'Высота', D: 'Глубина' };
const R = Math.round;

export function check(m, built, layoutWarnings = []) {
  const out = [];
  const add = (o) => out.push({ level: 'warn', keys: [], fixes: [], why: '', ...o });
  const parts = built?.parts || [];
  const keysOf = (pred) => parts.filter(pred).map((p) => p.key);
  const lim = LIMITS[m.kind];
  const name = (PRODUCTS[m.kind]?.name || 'изделие').toLowerCase();

  // 1. Габариты: совсем нереальные — ошибка, необычные для этого изделия — предупреждение.
  for (const k of ['W', 'H', 'D']) {
    const v = m[k];
    if (v < 100) {
      add({ id: `dim-${k}`, level: 'error', text: `${DIM[k]} ${R(v)} мм — так мало мебель не бывает.`, why: 'Меньше 100 мм не поместится даже корпус из двух стенок.', fixes: lim ? [{ label: `${DIM[k]} ${lim[k][0]} мм`, apply: (m) => { m[k] = lim[k][0]; } }] : [] });
    } else if (lim && (v < lim[k][0] || v > lim[k][1])) {
      const to = v < lim[k][0] ? lim[k][0] : lim[k][1];
      add({ id: `dim-${k}`, text: `${DIM[k]} ${R(v)} мм — необычно для «${name}» (обычно ${lim[k][0]}–${lim[k][1]} мм).`, why: 'Возможно, опечатка в размере.', fixes: [{ label: `Сделать ${to} мм`, apply: (m) => { m[k] = to; } }] });
    }
  }

  if (m.type === 'cabinet') checkCabinet(m, add, keysOf, parts);
  else if (m.type === 'table') checkTable(m, add);

  // 2. Сообщения правил построения, которые здесь не разобраны подробно (лист, стол).
  for (const w of built?.warnings || []) {
    if (/^Секция \d+:/.test(w) || /^Высота стола/.test(w)) continue;
    add({ id: `rule-${w}`, text: w });
  }
  for (const a of layoutWarnings.filter((w) => w?.asked)) {
    const d = R(a.want - a.got);
    if (a.asked === 'sec') add({ id: `asked-sec-${a.si}`, level: 'error', text: `Секция ${a.si + 1}: вы ввели ${R(a.want)} мм, а поместилось только ${R(a.got)} мм.`, why: `Ширина изделия ${R(m.W)} мм — шире секцию не сделать, соседние уже сжаты до предела.`, keys: keysOf((p) => p.key.startsWith(`s${a.si}-`)),
      fixes: [{ label: `Увеличить ширину изделия до ${R(m.W + d)} мм`, apply: (m) => { m.W += d; m.sections[a.si].w = a.want; m.sections[a.si].fixed = true; } }] });
    if (a.asked === 'comp') add({ id: `asked-comp-${a.si}-${a.ci}`, level: 'error', text: `Секция ${a.si + 1}, отсек ${a.ci + 1}: вы ввели ${R(a.want)} мм, а поместилось только ${R(a.got)} мм.`, why: `Высота изделия ${R(m.H)} мм — выше отсек не сделать.`, keys: keysOf((p) => p.key.startsWith(`s${a.si}-c${a.ci}-`)),
      fixes: [{ label: `Увеличить высоту изделия до ${R(m.H + d)} мм`, apply: (m) => { m.H += d; const c = m.sections[a.si].comps[a.ci]; c.h = a.want; c.fixed = true; } }] });
  }
  if (layoutWarnings.some((w) => typeof w === 'string' && w.startsWith('Все размеры зафиксированы'))) {
    add({ id: 'all-fixed', text: 'Все размеры зафиксированы — подогнать под габарит нечего.', why: 'Разница отдана последней секции или отсеку.', fixes: [{ label: 'Разрешить всем тянуться', apply: (m) => { m.sections.forEach((s) => { s.fixed = false; s.comps.forEach((c) => { c.fixed = false; }); }); } }] });
  }

  const seen = new Set();
  return out.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)))
    .sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
}

function checkCabinet(m, add, keysOf, partList) {
  const r = m.rules, t = r.t, n = m.sections.length;
  const P = baseH(m), T = topH(m);
  const unfixAll = (m) => { m.sections.forEach((s) => { s.fixed = false; s.comps.forEach((c) => { c.fixed = false; }); }); };

  // Основание и столешница не должны съедать всю высоту.
  if (P + T + 2 * t + 60 > m.H) {
    add({ id: 'base-h', level: 'error', text: `Высота ${R(m.H)} мм меньше, чем основание ${R(P)} мм + столешница + крыша и дно.`, why: 'Внутри не остаётся места.', fixes: [{ label: `Высота ${R(P + T + 2 * t + 300)} мм`, apply: (m) => { m.H = R(P + T + 2 * t + 300); } }] });
  } else if (P > m.H * 0.3) {
    add({ id: 'base-tall', text: `${r.base === 'legs' ? 'Опоры' : 'Цоколь'} ${R(P)} мм — почти треть высоты изделия.`, fixes: [{ label: `${r.base === 'legs' ? 'Опоры' : 'Цоколь'} 100 мм`, apply: (m) => { m.rules[m.rules.base === 'legs' ? 'legH' : 'plinth'] = 100; } }] });
  }

  // Секции должны помещаться в ширину.
  const need = m.sections.reduce((a, s) => a + s.w, 0) + (n + 1) * t;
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
    const hNeed = s.comps.reduce((a, c) => a + c.h, 0) + (s.comps.length + 1) * t + P + T;
    if (hNeed > m.H + 1) {
      add({ id: `comp-sum-${si}`, level: 'error', text: `${S}: отсеки вместе ${R(hNeed)} мм, а высота изделия ${R(m.H)} мм.`, why: 'Отсеки выше шкафа.', keys: keysOf(inSec),
        fixes: [{ label: `Высота изделия ${R(hNeed)} мм`, apply: (m) => { m.H = R(hNeed); } }, { label: 'Ужать отсеки под высоту', apply: (m) => { m.sections[si].comps.forEach((c) => { c.fixed = false; }); } }] });
    }
    if (s.w < 100) {
      add({ id: `sec-narrow-${si}`, level: 'error', text: `${S}: ширина ${R(s.w)} мм — внутрь ничего не поместится.`, keys: keysOf(inSec),
        fixes: [...(n > 1 ? [{ label: `Убрать секцию ${si + 1}`, apply: (m) => { m.sections.splice(si, 1); } }] : []), { label: 'Разрешить тянуться', apply: unfixAll }] });
    } else if (s.w < 250) {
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
      const leaf = (s.w + t - r.gap * s.leaves) / s.leaves;
      const doors = keysOf((p) => inSec(p) && p.name === 'Дверь');
      if (leaf > 600) {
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
      if (c.h < 60) add({ id: `comp-low-${si}-${ci}`, level: 'error', text: `${C}: высота ${R(c.h)} мм — слишком низко.`, keys: ck, fixes: s.comps.length > 1 ? [{ label: 'Убрать отсек', apply: (m) => { m.sections[si].comps.splice(ci, 1); m.sections[si].preset = 'custom'; } }] : [] });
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
        if (m.D < 450) add({ id: `rail-deep-${si}-${ci}`, level: m.D < 350 ? 'error' : 'warn', text: `${C}: штанга для одежды при глубине ${R(m.D)} мм.`, why: 'Плечики шириной 450 мм не поместятся поперёк.', keys: ck,
          fixes: [{ label: 'Глубина 550 мм', apply: (m) => { m.D = 550; } }, { label: 'Полки вместо штанги', apply: (m) => { m.sections[si].comps[ci].fill = 'none'; m.sections[si].preset = 'custom'; } }] });
        if (c.h < 800) add({ id: `rail-low-${si}-${ci}`, text: `${C}: штанга в отсеке ${R(c.h)} мм — одежда не повиснет.`, why: 'Для рубашек нужно от 900 мм, для платьев — от 1400 мм.', keys: ck,
          fixes: [{ label: 'Сделать полкой', apply: (m) => { m.sections[si].comps[ci].fill = 'none'; m.sections[si].preset = 'custom'; } }] });
      }
      if (c.fill !== 'drawers') checkInterior(m, s, si, c, ci, C, ck, add);
    });
  });
}

// Двери: купе, подъёмные и откидные механизмы, сторона петель.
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

function checkTable(m, add) {
  const r = m.rules;
  if (r.modesty > m.H - r.topT - 100) add({ id: 'modesty', level: 'error', text: `Царга ${R(r.modesty)} мм почти во всю высоту стола.`, why: 'Под столом не останется места для ног.', fixes: [{ label: 'Царга 300 мм', apply: (m) => { m.rules.modesty = 300; } }] });
  if (m.W > 1200 && r.modesty > 0) add({ id: 'table-long', text: `Стол ${R(m.W)} мм длиной на двух опорах.`, why: 'Длиннее 1200 мм нужна средняя опора, иначе столешница прогнётся.' });
}

// Делит секцию пополам: вторая половина — копия первой.
export function splitSection(m, si) {
  const s = m.sections[si];
  const copy = JSON.parse(JSON.stringify(s));
  copy.id = newId('s'); copy.comps.forEach((c) => { c.id = newId('c'); });
  s.w = copy.w = (s.w - m.rules.t) / 2;
  s.leaves = copy.leaves = Math.max(1, Math.ceil(s.leaves / 2));
  m.sections.splice(si + 1, 0, copy);
}
