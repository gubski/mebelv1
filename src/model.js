// Описание изделия (проект). Все размеры в миллиметрах.
// Корпусное изделие = корпус + секции слева направо; секция = отсеки снизу вверх, разделённые полками.
// Стол = столешница + опоры + царга (отдельный набор правил).
import { EGGER, EGGER_NAMES } from './egger.js';

export const DECORS = {
  white: { name: 'Белый', color: '#f2f1ed' },
  sonoma: { name: 'Дуб сонома', color: '#d8bf96', tex: 'oak' },
  craft: { name: 'Дуб крафт', color: '#c49a62', tex: 'oak' },
  walnut: { name: 'Орех', color: '#7a5537', tex: 'walnut' },
  wenge: { name: 'Венге', color: '#4a3528', tex: 'wenge' },
  beige: { name: 'Кашемир', color: '#d9cfc1' },
  grey: { name: 'Серый графит', color: '#6b6e73' },
  black: { name: 'Чёрный', color: '#2a2b2e' },
  sage: { name: 'Шалфей', color: '#a9b8a0' },
  navy: { name: 'Тёмно-синий', color: '#2f3d55' },
  marbleW: { name: 'Мрамор белый', color: '#ecebe7', tex: 'marble' },
  brass: { name: 'Латунь', color: '#d8b779', tex: 'metal' },
  powder: { name: 'Пудровый', color: '#d9c4b8' },
};

// Декоры EGGER (коды как у поставщика): ключ — код, например «H3157». brand — показываются отдельной группой.
// lib — фото декора из «Загрузок», если пользователь его положил (имя файла с кодом), см. linkDecorPhotos.
for (const e of EGGER) DECORS[e.code] = { name: `${e.code} ${e.st} ${e.name}`, color: e.color, sw: e.sw, tex: e.tex, brand: 'EGGER', code: e.code, floors: e.floors };
export const BASE_DECORS = Object.keys(DECORS).filter((k) => !DECORS[k].brand);
export const BRAND_DECORS = Object.keys(DECORS).filter((k) => DECORS[k].brand).sort((a, b) => a[0].localeCompare(b[0]) || parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
// Фото декоров из «Загрузок»: код (H3157, F186, U999, W1100) в названии или имени файла.
export const decorCodeIn = (s) => { const m = /(?:^|[^A-Z0-9])([FHUW]\d{3,4})(?![0-9])/i.exec(String(s || '')); return m ? m[1].toUpperCase() : null; };
const plainCode = (c) => /^[UW]/.test(c); // U… и W… — однотонные: фото нужно только ради цвета
// Связывает фото с декорами: у известного декора фото становится его текстурой (lib); по фото с новым кодом
// появляется новый декор EGGER (dyn). Однотонные берут из фото только цвет. Кромки (cat «Кромка») не берутся.
export function linkDecorPhotos(entries) {
  for (const k of [...BRAND_DECORS]) { if (DECORS[k].dyn) { delete DECORS[k]; BRAND_DECORS.splice(BRAND_DECORS.indexOf(k), 1); } else delete DECORS[k].lib; }
  const rank = { name: 0, board: 0, a3: 1, guess: 2 };
  const photos = (entries || []).filter((e) => e.kind === 'texture' && e.cat !== 'Кромка')
    .map((e) => ({ e, code: decorCodeIn(e.name) || (e.files || []).map((f) => decorCodeIn(f.name)).find(Boolean) }))
    .filter((x) => x.code).sort((a, b) => (rank[a.e.src] ?? 2) - (rank[b.e.src] ?? 2));
  const linked = [];
  for (const { e, code } of photos) {
    const d = DECORS[code];
    if (d && !d.brand) continue;
    if (d) { if (!d.lib && !d.dyn && !plainCode(code)) { d.lib = `lib:${e.id}`; linked.push(code); } continue; }
    const name = EGGER_NAMES[code] ? `${code} ${EGGER_NAMES[code]}` : e.name || code, avg = /^#[0-9a-f]{6}$/i.test(e.avg || '') ? e.avg : '#cccccc';
    DECORS[code] = plainCode(code)
      ? { name, color: avg, sw: avg, brand: 'EGGER', code, floors: [], dyn: true }
      : { name, color: avg, sw: avg, brand: 'EGGER', code, floors: [], dyn: true, lib: `lib:${e.id}` };
    BRAND_DECORS.push(code); linked.push(code);
  }
  BRAND_DECORS.sort((a, b) => a[0].localeCompare(b[0]) || parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
  return linked;
}

// Текстуры поверх любого цвета. Хранятся в покраске как «цвет|текстура», например «#a0522d|wood» или «sonoma|wood».
export const TEXTURES = {
  none: 'Гладкая (без текстуры)', wood: 'Дерево', oak: 'Дуб (крупная пора)', walnut: 'Орех (волокно)', wenge: 'Венге (полосы)', concrete: 'Бетон', marble: 'Мрамор',
  stone: 'Камень', linen: 'Текстиль (лён)', metal: 'Металл шлифованный', gloss: 'Глянец', matte: 'Супермат',
};
// Текстуры из библиотеки (картинки, которые пользователь положил во вкладку «Загрузки»): ключ «lib:<id>».
// Имена заполняет программа при запуске; в проекте хранится только ключ.
export const LIB_TEX_NAMES = {};
export const texName = (t) => TEXTURES[t] || LIB_TEX_NAMES[t] || 'Текстура из библиотеки';
export const splitFinish = (v) => { const [c, t] = String(v || '').split('|'); return { c, t: (TEXTURES[t] && t !== 'none') || /^lib:/.test(t || '') ? t : null }; };
// У древесных декоров (DECORS.tex) своя текстура по умолчанию; «c|none» — явно гладкий.
export const joinFinish = (c, t) => (t && (t !== 'none' || DECORS[c]?.tex) ? `${c}|${t}` : c);
// Текстура, которая на самом деле видна: выбранная, иначе текстура декора по умолчанию.
export const effTex = (v) => { const [c, t] = String(v || '').split('|'); return t === 'none' ? null : splitFinish(v).t || DECORS[c]?.lib || DECORS[c]?.tex || null; };

// Вид фасадов и ручек (вкладка «Мастерская»). По умолчанию — как раньше: гладкие, ручка не выбрана.
export const FRONT_STYLES = {
  flat: { name: 'Гладкий', note: 'ЛДСП с кромкой' },
  frame: { name: 'Рамочный', note: 'рамка 60 мм и филёнка, МДФ' },
  shaker: { name: 'Шейкер', note: 'узкая рамка 45 мм, МДФ' },
  glass: { name: 'Со стеклом', note: 'рамка и стекло, только двери' },
  groove: { name: 'Фрезеровка', note: 'декоративные пазы' },
};
export const HANDLES = {
  any: { name: 'Не выбрана', hw: 'Ручка', holes: [] },
  bar96: { name: 'Скоба 96 мм', hw: 'Ручка-скоба 96 мм', holes: [-48, 48], len: 116 },
  bar128: { name: 'Скоба 128 мм', hw: 'Ручка-скоба 128 мм', holes: [-64, 64], len: 148 },
  bar192: { name: 'Скоба 192 мм', hw: 'Ручка-скоба 192 мм', holes: [-96, 96], len: 212 },
  rail: { name: 'Рейлинг 320 мм', hw: 'Ручка-рейлинг 320 мм', holes: [-160, 160], len: 380 },
  knob: { name: 'Кнопка', hw: 'Ручка-кнопка', holes: [0], len: 30 },
  edge: { name: 'Профиль по торцу', hw: 'Ручка-профиль торцевая', holes: [], len: 0 },
  push: { name: 'Без ручек (push-to-open)', hw: 'Толкатель push-to-open', holes: [] },
};
// Остров с круглым торцом: ends — какие торцы круглые (r | l | both | none), seat — свес столешницы для сидения
// со стороны облицовки, clad — облицовка 'flute' (рифлёная) | 'flat', rib/ribDepth/ribGap — рейки в мм,
// endDoors — 2 гнутые двери в торце или 0 (глухая облицовка), endShelves — полок в торце, hob — варочная панель,
// stools — барные стулья (пока только для вида, эксперимент).
export const ISLAND_DEFAULT = { ends: 'r', seat: 300, clad: 'flute', rib: 30, ribDepth: 8, ribGap: 0, endDoors: 2, endShelves: 1, hob: true, stools: 2 };
export const ISLAND_ENDS = { r: 'Правый круглый', l: 'Левый круглый', both: 'Оба круглые', none: 'Прямые' };
export const islandEnds = (m) => (m.island ? { r: 1, l: 1, both: 2, none: 0 }[m.island.ends] ?? 1 : 0);
export const STYLE_DEFAULT = { front: 'flat', handle: 'any', handleColor: '#2a2b2e' };

// Наполнение от дизайнера (вкладка «Дизайнер»): аксессуары внутри отсека.
// minH — минимальная высота отсека, мм; hw — строка фурнитуры.
export const ACCESSORIES = {
  basket: { name: 'Корзина выдвижная', hint: 'сетчатая, на направляющих', minH: 180, hw: 'Корзина сетчатая выдвижная' },
  shoes: { name: 'Полка для обуви', hint: 'выдвижная, с бортиками', minH: 160, hw: 'Полка для обуви выдвижная' },
  trousers: { name: 'Брючница', hint: 'выдвижная, под полкой', minH: 600, hw: 'Брючница выдвижная' },
  lift: { name: 'Пантограф', hint: 'опускаемая штанга для высоких шкафов', minH: 900, hw: 'Пантограф (лифт для одежды)' },
  led: { name: 'Подсветка LED', hint: 'лента в профиле под полкой', minH: 0, hw: 'Светодиодная лента в профиле, мм' },
  mirror: { name: 'Зеркало на двери', hint: 'наклеивается на лицевую сторону', minH: 0, hw: 'Зеркало на дверь, шт' },
};
export const INNER_SLOT = 160; // шаг внутренних ящиков: фасад 150 + зазор 10

// Двери: система (распашные или купе) на всё изделие и механизм для каждой двери.
export const DOOR_SYSTEMS = { hinged: 'Распашные', slide: 'Купе' };
export const DOOR_MECH = { hinge: 'Распашная', fold: 'Складная (гармошка)', lift: 'Подъёмная вверх', flap: 'Откидная вниз' };
export const HANDLE_DIRS = { auto: 'Как обычно', v: 'Вертикально', h: 'Горизонтально' };

export const FILLS = { none: 'Пусто', rail: 'Штанга', drawers: 'Ящики' };
export const FRONTS = { door: 'Дверь', drawer: 'Фасады ящиков', open: 'Открыто' };
export const BASES = { plinth: 'Цоколь', legs: 'Опоры', none: 'Без основания (навесной)' };
export const TOPS = { panel: 'Крыша ЛДСП', countertop: 'Столешница' };

let uid = 0;
export const newId = (p = 'x') => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;

export function compartment(h, fill = 'none', fixed = false, extra = {}) {
  return { id: newId('c'), h, fixed, fill, drawers: fill === 'drawers' ? 2 : 0, front: 'door', ...extra };
}

export function section(w, comps, leaves = 2, fixed = false, preset = 'custom') {
  return { id: newId('s'), w, fixed, leaves, preset, comps };
}

// Шаблоны секций: отсеки снизу вверх с примерными высотами (точные подгонит раскладка).
const C = compartment;
export const SECTION_PRESETS = {
  shelves: { name: 'Полки', make: (f) => [C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f })] },
  rail: { name: 'Штанга + полки', make: (f) => [C(1100, 'rail', false, { front: f }), C(300, 'none', true, { front: f }), C(300, 'none', true, { front: f })] },
  rail2: { name: 'Две штанги', make: (f) => [C(950, 'rail', false, { front: f }), C(950, 'rail', false, { front: f }), C(300, 'none', true, { front: f })] },
  drawersShelves: { name: 'Ящики + полки', make: (f) => [C(760, 'drawers', false, { front: 'drawer', drawers: 3 }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f })] },
  drawersRail: { name: 'Ящики + штанга', make: (f) => [C(760, 'drawers', false, { front: 'drawer', drawers: 3 }), C(130, 'none', true, { front: f }), C(995, 'rail', false, { front: f }), C(290, 'none', true, { front: f }), C(290, 'none', true, { front: f })] },
  drawers: { name: 'Только ящики', make: () => [C(800, 'drawers', false, { front: 'drawer', drawers: 4 })] },
  open: { name: 'Открытый стеллаж', make: () => [C(350, 'none', false, { front: 'open' }), C(350, 'none', false, { front: 'open' }), C(350, 'none', false, { front: 'open' }), C(350, 'none', false, { front: 'open' })] },
  shoes: { name: 'Обувная', make: (f) => [C(180, 'none', false, { front: f }), C(180, 'none', false, { front: f }), C(180, 'none', false, { front: f }), C(180, 'none', false, { front: f }), C(180, 'none', false, { front: f }), C(400, 'none', false, { front: f })] },
  oneDoor: { name: 'Пустая за дверью', make: (f) => [C(1000, 'none', false, { front: f })] },
  bookDoors: { name: 'Полки + дверь внизу', make: (f) => [C(750, 'none', false, { front: f }), C(330, 'none', false, { front: 'open' }), C(330, 'none', false, { front: 'open' }), C(330, 'none', false, { front: 'open' })] },
  hallRail: { name: 'Вешалка открытая', make: () => [C(1300, 'rail', false, { front: 'open' }), C(300, 'none', true, { front: 'open' })] },
  openOne: { name: 'Одна открытая ниша', make: () => [C(300, 'none', false, { front: 'open' })] },
  twoDrawers: { name: 'Два ящика', make: () => [C(400, 'drawers', false, { front: 'drawer', drawers: 2 })] },
  threeDrawers: { name: 'Три ящика', make: () => [C(600, 'drawers', false, { front: 'drawer', drawers: 3 })] },
  pantry: { name: 'Пенал: полки и две двери', make: (f) => [C(700, 'none', false, { front: f }), C(350, 'none', false, { front: f, split: true }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f })] },
  shelfDoorTop: { name: 'Открытая полка + дверь', make: (f) => [C(300, 'none', true, { front: 'open' }), C(600, 'none', false, { front: f })] },
  ovenNiche: { name: 'Ниша под духовку + ящик', make: () => [C(150, 'drawers', true, { front: 'drawer', drawers: 1 }), C(600, 'none', false, { front: 'open' })] },
  doorShelf: { name: 'Дверь, внутри полка', make: (f) => [C(330, 'none', false, { front: f }), C(330, 'none', false, { front: f })] },
};

export function presetSection(key, front = 'door', leaves = 2) {
  const p = SECTION_PRESETS[key] || SECTION_PRESETS.shelves;
  return section(0, p.make(front), leaves, false, key);
}

// Значения по умолчанию для правил (меняются в окне «Правила»).
export const DEFAULT_RULES = {
  t: 18, tFront: 18, tBox: 16, tBack: 4,
  base: 'plinth', plinth: 90, plinthSetback: 0, legH: 100,
  top: 'panel', topT: 38, topOverFront: 20, topOverSide: 0,
  back: 1, backMode: 'nail', joint: 'confirmat', splitBig: false,
  gap: 3, shelfSetback: 20, runnerGap: 13,
  doors: 'hinged', slideN: 0, slideOverlap: 30,
  edgeVisible: 2, edgeHidden: 0.4,
  sheetL: 2800, sheetW: 2070, kerf: 4, trim: 10, offMin: 200,
};

// Виды изделий. Корпусные виды отличаются только начальными параметрами.
// cat — группа в выпадающем списке; lim — обычные габариты {W,H,D: [от, до]} для проверки;
// tweak(m) — донастройка после создания (механизм дверей, зеркало и т. п.).
export const CATEGORIES = ['Шкафы', 'Прихожая', 'Спальня', 'Гостиная', 'Кухня', 'Ванная', 'Офис и детская', 'Столы', 'Своё'];
const door0 = (mech) => (m) => { m.sections.forEach((s, si) => { m.doorCfg[`s${si}-door0-0`] = { mech }; }); };
export const PRODUCTS = {
  wardrobe: { cat: 'Шкафы', name: 'Шкаф распашной', type: 'cabinet', W: 1800, H: 2400, D: 600, rules: {}, sections: [['drawersRail', 2], ['drawersRail', 2]], lim: { W: [400, 3600], H: [1200, 2800], D: [350, 750] } },
  coupe: { cat: 'Шкафы', name: 'Шкаф-купе', type: 'cabinet', W: 2000, H: 2400, D: 600, rules: { doors: 'slide' }, sections: [['rail', 2], ['shelves', 2], ['rail', 2]], lim: { W: [1000, 4000], H: [1800, 2800], D: [450, 750] } },
  pencil: { cat: 'Шкафы', name: 'Пенал', type: 'cabinet', W: 450, H: 2100, D: 400, rules: {}, sections: [['shelves', 1]], lim: { W: [250, 600], H: [1200, 2600], D: [300, 650] } },
  bookcase: { cat: 'Шкафы', name: 'Шкаф книжный', type: 'cabinet', W: 900, H: 2000, D: 320, rules: { plinth: 60 }, sections: [['bookDoors', 1], ['bookDoors', 1]], lim: { W: [400, 2400], H: [1000, 2600], D: [250, 450] } },
  showcase: { cat: 'Шкафы', name: 'Витрина', type: 'cabinet', W: 800, H: 1900, D: 400, rules: { plinth: 60 }, sections: [['shelves', 2]], style: { front: 'glass' }, lim: { W: [400, 1600], H: [1000, 2400], D: [300, 550] } },
  antresol: { cat: 'Шкафы', name: 'Антресоль', type: 'cabinet', W: 1800, H: 500, D: 600, rules: { base: 'none' }, sections: [['oneDoor', 2], ['oneDoor', 2]], lim: { W: [400, 3600], H: [250, 800], D: [300, 750] } },
  hallway: { cat: 'Прихожая', name: 'Прихожая', type: 'cabinet', W: 1200, H: 2100, D: 450, rules: { plinth: 60 }, sections: [['hallRail', 1], ['shoes', 1]], lim: { W: [600, 2400], H: [1500, 2600], D: [300, 600] } },
  shoeCab: { cat: 'Прихожая', name: 'Обувница', type: 'cabinet', W: 800, H: 1000, D: 320, rules: { base: 'legs', legH: 80 }, sections: [['shoes', 2]], lim: { W: [400, 1600], H: [400, 1400], D: [200, 450] } },
  bench: { cat: 'Прихожая', name: 'Банкетка с полкой', type: 'cabinet', W: 900, H: 450, D: 350, rules: { base: 'legs', legH: 80, top: 'countertop', topT: 26, topOverFront: 10 }, sections: [['open', 1], ['open', 1]], lim: { W: [400, 1600], H: [350, 550], D: [280, 500] } },
  chest: { cat: 'Спальня', name: 'Комод', type: 'cabinet', W: 1000, H: 900, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['drawers', 1], ['drawers', 1]], lim: { W: [400, 2000], H: [500, 1300], D: [300, 600] } },
  bedside: { cat: 'Спальня', name: 'Тумба прикроватная', type: 'cabinet', W: 450, H: 500, D: 400, rules: { base: 'legs', legH: 100 }, sections: [['twoDrawers', 1]], lim: { W: [300, 700], H: [350, 750], D: [300, 500] } },
  kidsWardrobe: { cat: 'Спальня', name: 'Шкаф детский', type: 'cabinet', W: 1000, H: 1800, D: 500, rules: {}, sections: [['rail', 1], ['shelves', 1]], lim: { W: [500, 2000], H: [1200, 2200], D: [350, 600] } },
  tv: { cat: 'Гостиная', name: 'ТВ-тумба', type: 'cabinet', W: 1600, H: 500, D: 400, rules: { base: 'legs', legH: 60 }, sections: [['drawers', 1], ['open', 1], ['drawers', 1]], lim: { W: [600, 3000], H: [250, 800], D: [300, 600] } },
  shelving: { cat: 'Гостиная', name: 'Стеллаж', type: 'cabinet', W: 1200, H: 2000, D: 350, rules: { base: 'plinth', plinth: 60 }, sections: [['open', 1], ['open', 1], ['open', 1]], lim: { W: [300, 3000], H: [300, 2800], D: [200, 600] } },
  wallShelf: { cat: 'Гостиная', name: 'Полка навесная', type: 'cabinet', W: 900, H: 300, D: 250, rules: { base: 'none', back: 0 }, sections: [['openOne', 1], ['openOne', 1]], lim: { W: [300, 2000], H: [150, 600], D: [150, 350] } },
  kitchenBase: { cat: 'Кухня', name: 'Тумба кухонная', type: 'cabinet', W: 600, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['shelfDoorTop', 1]], lim: { W: [150, 1200], H: [700, 950], D: [300, 700] } },
  kitchenDrawers: { cat: 'Кухня', name: 'Тумба кухонная с ящиками', type: 'cabinet', W: 600, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['threeDrawers', 1]], lim: { W: [300, 1200], H: [700, 950], D: [450, 700] } },
  islandRound: { cat: 'Кухня', name: 'Остров с круглым торцом', type: 'cabinet', W: 2500, H: 920, D: 600, rules: { base: 'plinth', plinth: 100, plinthSetback: 60, top: 'countertop', topT: 30, topOverFront: 30, topOverSide: 0, back: 1 }, sections: [['doorShelf', 1], ['threeDrawers', 1], ['threeDrawers', 1], ['doorShelf', 1]],
    tweak: (m) => { m.island = { ...ISLAND_DEFAULT }; m.decor = { body: 'white', front: 'walnut', top: 'marbleW', trim: 'brass', clad: 'powder' }; m.style.handle = 'push'; }, lim: { W: [1500, 4000], H: [800, 1000], D: [450, 900] } },
  island: { cat: 'Кухня', name: 'Остров кухонный', type: 'cabinet', W: 1800, H: 900, D: 600, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['threeDrawers', 1], ['doorShelf', 2], ['threeDrawers', 1]], lim: { W: [900, 3000], H: [750, 1000], D: [500, 1200] } },
  sinkBase: { cat: 'Кухня', name: 'Тумба под мойку', type: 'cabinet', W: 800, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40, back: 0 }, sections: [['oneDoor', 2]], lim: { W: [450, 1200], H: [700, 950], D: [450, 700] } },
  wall: { cat: 'Кухня', name: 'Шкаф навесной', type: 'cabinet', W: 800, H: 720, D: 320, rules: { base: 'none' }, sections: [['shelves', 2]], lim: { W: [150, 1200], H: [250, 1000], D: [200, 450] } },
  wallLift: { cat: 'Кухня', name: 'Навесной с подъёмной дверью', type: 'cabinet', W: 800, H: 360, D: 320, rules: { base: 'none' }, sections: [['oneDoor', 1]], tweak: door0('lift'), lim: { W: [300, 1200], H: [250, 600], D: [250, 450] } },
  hobBase: { cat: 'Кухня', name: 'Тумба под варочную панель', type: 'cabinet', W: 600, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['twoDrawers', 1]], lim: { W: [450, 900], H: [700, 950], D: [450, 700] } },
  ovenBase: { cat: 'Кухня', name: 'Тумба под духовку', type: 'cabinet', W: 600, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40, back: 0 }, sections: [['ovenNiche', 1]], lim: { W: [560, 650], H: [700, 950], D: [500, 700] } },
  bottle: { cat: 'Кухня', name: 'Бутылочница', type: 'cabinet', W: 300, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['doorShelf', 1]], lim: { W: [150, 400], H: [700, 950], D: [450, 700] } },
  wallOpen: { cat: 'Кухня', name: 'Навесная открытая полка', type: 'cabinet', W: 600, H: 720, D: 320, rules: { base: 'none' }, sections: [['open', 1]], lim: { W: [200, 1200], H: [250, 1000], D: [150, 450] } },
  kitchenPencil: { cat: 'Кухня', name: 'Пенал кухонный', type: 'cabinet', W: 600, H: 2100, D: 560, rules: { base: 'legs', legH: 100 }, sections: [['pantry', 1]], lim: { W: [300, 800], H: [1600, 2500], D: [450, 700] } },
  bathSink: { cat: 'Ванная', name: 'Тумба под раковину', type: 'cabinet', W: 600, H: 800, D: 450, rules: { base: 'legs', legH: 100, back: 0 }, sections: [['oneDoor', 2]], lim: { W: [400, 1200], H: [600, 950], D: [350, 600] } },
  bathMirror: { cat: 'Ванная', name: 'Шкаф зеркальный навесной', type: 'cabinet', W: 600, H: 700, D: 160, rules: { base: 'none' }, sections: [['shelves', 2]], tweak: (m) => { m.sections.forEach((s) => s.comps.forEach((c) => { c.acc = ['mirror']; })); }, lim: { W: [300, 1200], H: [400, 900], D: [100, 250] } },
  bathPencil: { cat: 'Ванная', name: 'Пенал для ванной', type: 'cabinet', W: 350, H: 1700, D: 300, rules: { base: 'legs', legH: 100 }, sections: [['shelves', 1]], lim: { W: [250, 600], H: [1000, 2200], D: [200, 450] } },
  officeCab: { cat: 'Офис и детская', name: 'Шкаф для документов', type: 'cabinet', W: 800, H: 2000, D: 400, rules: { plinth: 60 }, sections: [['bookDoors', 2]], lim: { W: [400, 1600], H: [1000, 2400], D: [300, 600] } },
  pedestal: { cat: 'Офис и детская', name: 'Тумба офисная', type: 'cabinet', W: 400, H: 600, D: 500, rules: { base: 'legs', legH: 60 }, sections: [['threeDrawers', 1]], lim: { W: [300, 600], H: [450, 750], D: [400, 650] } },
  desk: { cat: 'Столы', name: 'Стол письменный', type: 'table', W: 1200, H: 750, D: 600, lim: { W: [600, 2400], H: [600, 800], D: [400, 900] } },
  dining: { cat: 'Столы', name: 'Стол обеденный', type: 'table', W: 1200, H: 750, D: 800, rules: { modesty: 100, modestyInset: 300, legInset: 80 }, lim: { W: [700, 2600], H: [700, 800], D: [600, 1200] } },
  coffee: { cat: 'Столы', name: 'Столик журнальный', type: 'table', W: 1000, H: 450, D: 600, rules: { modesty: 0, legInset: 40 }, hRange: [350, 600], lim: { W: [400, 1600], H: [350, 600], D: [350, 900] } },
  console: { cat: 'Столы', name: 'Стол-консоль', type: 'table', W: 1000, H: 800, D: 350, rules: { modesty: 150, modestyInset: 0, legInset: 20 }, hRange: [700, 900], lim: { W: [600, 2000], H: [700, 950], D: [250, 450] } },
  free: { cat: 'Своё', name: 'Своё изделие (с нуля)', type: 'free', W: 800, H: 800, D: 400 },
};
// Список для выпадающего меню: <optgroup> по группам.
export const productOptions = (cur, type) => CATEGORIES.map((c) => [c, Object.entries(PRODUCTS).filter(([, p]) => p.cat === c && (!type || p.type === type))]).filter(([, l]) => l.length).map(([c, l]) => `<optgroup label="${c}">${l.map(([k, p]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${p.name}</option>`).join('')}</optgroup>`).join('');

// «С нуля»: изделие из отдельных панелей. Деталь: { id, name, mat, ax — ось толщины x|y|z, box [x,y,z,w,h,d], edges [Д1,Д2,Ш1,Ш2], role 'panel'|'door', hinge 'l'|'r' }.
export const DEFAULT_FREE = { t: 18, edgeVisible: 2, edgeHidden: 0.4, sheetL: 2800, sheetW: 2070 };
export const FREE_MATS = { body: 'Корпус (ЛДСП)', front: 'Фасад', back: 'Задняя стенка (ХДФ)', box: 'ЛДСП ящиков' };
export function freePart(o) {
  return { id: newId('f'), name: 'Панель', mat: 'body', ax: 'x', box: [0, 0, 0, 18, 600, 400], edges: [2, 0, 0, 0], role: 'panel', ...o };
}
// Простая коробка: два бока, дно, крыша, задняя стенка — с неё удобно начинать.
export function freeBox(W, H, D, t = 18) {
  const P = (name, ax, box, edges) => freePart({ name, ax, box, edges });
  const b = 4; // ХДФ прибита сзади, корпус стоит перед ней
  return [
    freePart({ name: 'Задняя стенка', mat: 'back', ax: 'z', box: [0, 0, 0, W, H, b], edges: [0, 0, 0, 0] }),
    P('Бок левый', 'x', [0, 0, b, t, H, D - b], [2, 0, 2, 0]),
    P('Бок правый', 'x', [W - t, 0, b, t, H, D - b], [2, 0, 2, 0]),
    P('Дно', 'y', [t, 0, b, W - 2 * t, t, D - b], [2, 0, 0, 0]),
    P('Крыша', 'y', [t, H - t, b, W - 2 * t, t, D - b], [2, 0, 0, 0]),
  ];
}
export const DEFAULT_TABLE = { topT: 26, legInset: 50, modesty: 300, modestyInset: 100, t: 18, edgeVisible: 2, edgeHidden: 0.4, sheetL: 2800, sheetW: 2070 };

export function newProduct(kind, over = {}) {
  const P = PRODUCTS[kind] || PRODUCTS.wardrobe;
  const base = {
    version: 2, kind, type: P.type, name: over.name || P.name,
    W: +over.W || P.W, H: +over.H || P.H, D: +over.D || P.D,
    linked: true, paint: {}, doorCfg: {}, style: { ...STYLE_DEFAULT },
    decor: { body: over.body || 'white', front: over.front || 'white' },
  };
  if (P.style) base.style = { ...base.style, ...P.style };
  if (P.type === 'table') return { ...base, rules: { ...DEFAULT_TABLE, ...(P.rules || {}) }, sections: [] };
  if (P.type === 'free') return { ...base, rules: { ...DEFAULT_FREE, ...(over.t ? { t: +over.t } : {}) }, sections: [], free: over.empty ? [] : freeBox(base.W, base.H, base.D, +over.t || DEFAULT_FREE.t), hwFree: [] };
  const rules = { ...DEFAULT_RULES, ...P.rules };
  if (over.t) rules.t = +over.t;
  const n = +over.sections || P.sections.length;
  const tpl = over.preset ? Array.from({ length: n }, () => [over.preset, P.sections[0][1]]) : Array.from({ length: n }, (_, i) => P.sections[i % P.sections.length]);
  const m = { ...base, rules, sections: tpl.map(([key, leaves]) => presetSection(key, over.doors === false ? 'open' : 'door', +over.leaves || leaves)) };
  if (P.tweak && over.doors !== false) P.tweak(m);
  return m;
}

// Пример из чертежа 30605977.000_СБ: шкаф 1800 × 2694 × 570, две секции,
// вверху по две двери на секцию, внизу по три ящика.
export function exampleWardrobe() {
  const sec = () => section(0, [
    compartment(760, 'drawers', false, { front: 'drawer', drawers: 3 }),
    compartment(130, 'none', true, { front: 'door' }),
    compartment(995, 'rail', false, { front: 'door' }),
    compartment(290, 'none', true, { front: 'door' }),
    compartment(290, 'none', true, { front: 'door' }),
  ], 2, false, 'drawersRail');
  return {
    version: 2, kind: 'wardrobe', type: 'cabinet',
    name: 'Шкаф 30605977',
    W: 1800, H: 2694, D: 570,
    linked: true, paint: {}, doorCfg: {}, style: { ...STYLE_DEFAULT },
    rules: { ...DEFAULT_RULES },
    decor: { body: 'white', front: 'white' },
    sections: [sec(), sec()],
  };
}

// Старые проекты (версия 1) дополняются новыми полями.
export function migrate(m) {
  if (!m || typeof m !== 'object') return exampleWardrobe();
  m.type ||= 'cabinet';
  m.kind ||= m.type === 'table' ? 'desk' : 'wardrobe';
  m.paint ||= {};
  m.decor ||= { body: 'white', front: 'white' };
  m.rules = { ...(m.type === 'table' ? DEFAULT_TABLE : m.type === 'free' ? DEFAULT_FREE : DEFAULT_RULES), ...(m.rules || {}) };
  if (m.type === 'free') { m.free ||= []; m.hwFree ||= []; }
  m.sections ||= [];
  m.style = { ...STYLE_DEFAULT, ...(m.style || {}) };
  m.doorCfg ||= {};
  m.version = 2;
  return m;
}

// Файл Базиса → изделие «С нуля» (детали как есть, фурнитура из файла, цвет — по названию материала)
export function fromBasis(r) {
  const m = newProduct('free', { empty: true });
  const colors = r.colors || {};
  m.name = r.name;
  m.free = r.parts.map((p) => { const fp = freePart(JSON.parse(JSON.stringify(p))); delete fp.T; if (colors[p.matName]) m.paint[fp.id] = colors[p.matName]; return fp; });
  m.hwFree = Object.entries(r.hardware).map(([name, n]) => ({ name, n }));
  m.basisHw = true;
  // всё остальное из файла Базиса — для экспорта обратно без потерь
  if (r.ref) m.b3dRef = r.ref; // фурнитура, штанги и смета из файла — в отдельном хранилище (b3dstore.js)
  if (r.article) m.b3dArticle = r.article;
  const ts = {};
  r.parts.forEach((p) => { ts[p.T] = (ts[p.T] || 0) + 1; });
  m.rules.t = +Object.entries(ts).sort((a, b) => b[1] - a[1])[0]?.[0] || 18;
  return m;
}

// «С нуля»: сдвигаем детали так, чтобы изделие начиналось в нуле, и берём габариты по деталям.
export function normalizeFree(m) {
  const fs = m.free || [];
  if (!fs.length) return;
  const lo = [0, 1, 2].map((i) => Math.min(...fs.map((p) => p.box[i])));
  const dx = -lo[0], dy = lo[1] < 0 ? -lo[1] : 0, dz = -lo[2];
  if (dx || dy || dz) fs.forEach((p) => { p.box[0] += dx; p.box[1] += dy; p.box[2] += dz; });
  // штанги, фурнитура и прочее из Базиса сдвигаются вместе с деталями
  if ((dx || dy || dz) && (m.b3dRef || fs.some((p) => p.b3d))) { const sh = m.b3dShift || [0, 0, 0]; m.b3dShift = [sh[0] + dx, sh[1] + dy, sh[2] + dz]; }
  m.W = Math.max(...fs.map((p) => p.box[0] + p.box[3]));
  m.H = Math.max(...fs.map((p) => p.box[1] + p.box[4]));
  m.D = Math.max(...fs.map((p) => p.box[2] + p.box[5]));
}

// Разобрать готовое изделие в отдельные детали (правила больше не действуют, зато можно двигать что угодно).
export function toFree(m, built) {
  const parts = built.parts;
  const auto = new Set(['Петля накладная', 'Конфирмат', ...Object.values(HANDLES).map((h) => h.hw)]);
  const hwFree = Object.entries(built.hardware).filter(([k]) => !auto.has(k)).map(([name, n]) => ({ name, n }));
  const thin = (p) => { const [, , , w, h, d] = p.box; const ds = [w, h, d].map((v) => Math.abs(v - p.T)); return 'xyz'[ds.indexOf(Math.min(...ds))]; };
  const paint = {}, shape = {};
  const free = parts.map((p) => {
    const fp = freePart({ name: p.name, mat: p.mat, ax: thin(p), box: [...p.box], edges: [...p.edges], role: p.name === 'Дверь' && p.hinge ? 'door' : 'panel', hinge: p.hinge });
    if (m.paint?.[p.key]) paint[fp.id] = m.paint[p.key];
    if (m.shape?.[p.key]) shape[fp.id] = JSON.parse(JSON.stringify(m.shape[p.key]));
    return fp;
  });
  return { ...m, version: 2, kind: 'free', type: 'free', rules: { ...DEFAULT_FREE, t: m.rules.t || 18 }, sections: [], doorCfg: {}, paint, shape, free, hwFree };
}
