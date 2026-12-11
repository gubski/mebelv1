// Описание изделия (проект). Все размеры в миллиметрах.
// Корпусное изделие = корпус + секции слева направо; секция = отсеки снизу вверх, разделённые полками.
// Стол = столешница + опоры + царга (отдельный набор правил).

export const DECORS = {
  white: { name: 'Белый', color: '#f2f1ed' },
  sonoma: { name: 'Дуб сонома', color: '#d8bf96' },
  craft: { name: 'Дуб крафт', color: '#c49a62' },
  walnut: { name: 'Орех', color: '#7a5537' },
  wenge: { name: 'Венге', color: '#4a3528' },
  beige: { name: 'Кашемир', color: '#d9cfc1' },
  grey: { name: 'Серый графит', color: '#6b6e73' },
  black: { name: 'Чёрный', color: '#2a2b2e' },
  sage: { name: 'Шалфей', color: '#a9b8a0' },
  navy: { name: 'Тёмно-синий', color: '#2f3d55' },
};

// Текстуры поверх любого цвета. Хранятся в покраске как «цвет|текстура», например «#a0522d|wood» или «sonoma|wood».
export const TEXTURES = {
  none: 'Гладкая (без текстуры)', wood: 'Дерево', oak: 'Дуб (крупная пора)', concrete: 'Бетон', marble: 'Мрамор',
  stone: 'Камень', linen: 'Текстиль (лён)', metal: 'Металл шлифованный', gloss: 'Глянец', matte: 'Супермат',
};
export const splitFinish = (v) => { const [c, t] = String(v || '').split('|'); return { c, t: TEXTURES[t] && t !== 'none' ? t : null }; };
export const joinFinish = (c, t) => (t && t !== 'none' ? `${c}|${t}` : c);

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
  shelfDoorTop: { name: 'Открытая полка + дверь', make: (f) => [C(300, 'none', true, { front: 'open' }), C(600, 'none', false, { front: f })] },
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
  back: 1,
  gap: 3, shelfSetback: 20, runnerGap: 13,
  doors: 'hinged', slideN: 0, slideOverlap: 30,
  edgeVisible: 2, edgeHidden: 0.4,
  sheetL: 2800, sheetW: 2070,
};

// Виды изделий. Корпусные виды отличаются только начальными параметрами.
export const PRODUCTS = {
  wardrobe: { name: 'Шкаф распашной', type: 'cabinet', W: 1800, H: 2400, D: 600, rules: {}, sections: [['drawersRail', 2], ['drawersRail', 2]] },
  chest: { name: 'Комод', type: 'cabinet', W: 1000, H: 900, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['drawers', 1], ['drawers', 1]] },
  kitchenBase: { name: 'Тумба кухонная', type: 'cabinet', W: 600, H: 850, D: 560, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['shelfDoorTop', 1]] },
  wall: { name: 'Шкаф навесной', type: 'cabinet', W: 800, H: 720, D: 320, rules: { base: 'none' }, sections: [['shelves', 2]] },
  shelving: { name: 'Стеллаж', type: 'cabinet', W: 1200, H: 2000, D: 350, rules: { base: 'plinth', plinth: 60 }, sections: [['open', 1], ['open', 1], ['open', 1]] },
  pencil: { name: 'Пенал', type: 'cabinet', W: 450, H: 2100, D: 400, rules: {}, sections: [['shelves', 1]] },
  tv: { name: 'ТВ-тумба', type: 'cabinet', W: 1600, H: 500, D: 400, rules: { base: 'legs', legH: 60 }, sections: [['drawers', 1], ['open', 1], ['drawers', 1]] },
  desk: { name: 'Стол письменный', type: 'table', W: 1200, H: 750, D: 600 },
};

export const DEFAULT_TABLE = { topT: 26, legInset: 50, modesty: 300, modestyInset: 100, t: 18, edgeVisible: 2, edgeHidden: 0.4, sheetL: 2800, sheetW: 2070 };

export function newProduct(kind, over = {}) {
  const P = PRODUCTS[kind] || PRODUCTS.wardrobe;
  const base = {
    version: 2, kind, type: P.type, name: over.name || P.name,
    W: +over.W || P.W, H: +over.H || P.H, D: +over.D || P.D,
    linked: true, paint: {}, doorCfg: {}, style: { ...STYLE_DEFAULT },
    decor: { body: over.body || 'white', front: over.front || 'white' },
  };
  if (P.type === 'table') return { ...base, rules: { ...DEFAULT_TABLE }, sections: [] };
  const rules = { ...DEFAULT_RULES, ...P.rules };
  if (over.t) rules.t = +over.t;
  const n = +over.sections || P.sections.length;
  const tpl = over.preset ? Array.from({ length: n }, () => [over.preset, P.sections[0][1]]) : Array.from({ length: n }, (_, i) => P.sections[i % P.sections.length]);
  return { ...base, rules, sections: tpl.map(([key, leaves]) => presetSection(key, over.doors === false ? 'open' : 'door', +over.leaves || leaves)) };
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
  m.rules = { ...(m.type === 'table' ? DEFAULT_TABLE : DEFAULT_RULES), ...(m.rules || {}) };
  m.sections ||= [];
  m.style = { ...STYLE_DEFAULT, ...(m.style || {}) };
  m.doorCfg ||= {};
  m.version = 2;
  return m;
}
