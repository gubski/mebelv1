// Помещение: комната со стенами, окнами и дверями, в ней — модули (наши изделия) и техника / чужая мебель.
// Чистые функции без DOM: описание помещения → детали всех модулей в координатах комнаты, столешница, проверки.
//
// Комната — прямоугольник W × D × H (мм). Начало координат — задний левый угол на полу.
// x — слева направо вдоль задней стены, y — вверх, z — от задней стены к передней.
// Стены: b — задняя, l — левая, r — правая, f — передняя. Позиция на стене u — от ЛЕВОГО края стены,
// если стоять к ней лицом. Модуль стоит спиной к стене; его ось x идёт вдоль стены слева направо.
// Свободно стоящие (остров, кровать, диван): wall 'free', центр cx, cz и поворот rot (0/90/180/270).

import { PRODUCTS, newProduct, newId, DECORS, BRAND_DECORS, migrate } from './model.js';
import { solve } from './layout.js';
import { build, decorInfo, summarize, overlap } from './rules.js';
import { assetY } from './packs.js';
import { check } from './checks.js';

const R = Math.round;

// ---------- Техника и чужая мебель: просто габаритные коробки (в раскрой не идут) ----------
// front: true — встраиваемая, нужен свой фасад (идёт в раскрой как «Фасад …»).
export const APPLIANCES = {
  fridge: { name: 'Холодильник', W: 600, H: 1850, D: 650, color: '#e9ecef', level: 'floor', cat: 'Техника' },
  fridgeBig: { name: 'Холодильник side-by-side', W: 910, H: 1780, D: 720, color: '#c9ccd1', level: 'floor', cat: 'Техника' },
  dishwasher45: { name: 'Посудомойка 45 (встраиваемая)', W: 450, H: 815, D: 560, color: '#d7dade', level: 'floor', front: true, cat: 'Техника' },
  dishwasher60: { name: 'Посудомойка 60 (встраиваемая)', W: 600, H: 815, D: 560, color: '#d7dade', level: 'floor', front: true, cat: 'Техника' },
  stove: { name: 'Плита отдельностоящая', W: 600, H: 850, D: 600, color: '#d2d5d9', level: 'floor', cat: 'Техника' },
  hood: { name: 'Вытяжка', W: 600, H: 400, D: 320, color: '#b8bcc2', level: 'wall', y: 1500, cat: 'Техника' },
  washer: { name: 'Стиральная машина', W: 600, H: 850, D: 550, color: '#f1f2f4', level: 'floor', cat: 'Техника' },
  dryer: { name: 'Сушильная машина', W: 600, H: 850, D: 600, color: '#f1f2f4', level: 'floor', cat: 'Техника' },
  tvSet: { name: 'Телевизор 55″', W: 1230, H: 710, D: 60, color: '#1d1f22', level: 'wall', y: 900, cat: 'Техника' },
  bed160: { name: 'Кровать 160 × 200', W: 1700, H: 1000, D: 2100, color: '#cfc3b0', level: 'free', cat: 'Мебель (для плана)' },
  bed90: { name: 'Кровать 90 × 200', W: 950, H: 800, D: 2050, color: '#cfc3b0', level: 'free', cat: 'Мебель (для плана)' },
  sofa: { name: 'Диван', W: 2200, H: 850, D: 950, color: '#9aa4ad', level: 'free', cat: 'Мебель (для плана)' },
  armchair: { name: 'Кресло', W: 850, H: 850, D: 850, color: '#9aa4ad', level: 'free', cat: 'Мебель (для плана)' },
  chair: { name: 'Стул', W: 450, H: 900, D: 500, color: '#a88a6a', level: 'free', cat: 'Мебель (для плана)' },
  bath: { name: 'Ванна 170', W: 1700, H: 600, D: 750, color: '#f6f7f8', level: 'floor', cat: 'Сантехника' },
  shower: { name: 'Душевая 90 × 90', W: 900, H: 2000, D: 900, color: '#dfe9ee', level: 'floor', cat: 'Сантехника' },
  mirror: { name: 'Зеркало', W: 600, H: 900, D: 20, color: '#c9d6de', level: 'wall', y: 1000, cat: 'Прочее' },
  radiator: { name: 'Радиатор', W: 800, H: 500, D: 100, color: '#f4f4f4', level: 'wall', y: 150, cat: 'Прочее' },
};

// ---------- Виды помещений: размеры по умолчанию и что предлагать в каталоге ----------
// Каталог: { k: PRODUCTS-ключ | a: APPLIANCES-ключ, name?, W?, H?, D?, sec?, level?, y?, sink?, hob?, oven? }
const base = (k, o = {}) => ({ k, level: 'floor', ...o });
const upper = (k, o = {}) => ({ k, level: 'wall', ...o });
const appl = (a, o = {}) => ({ a, ...o });
export const ROOM_TYPES = {
  kitchen: { name: 'Кухня', W: 3600, D: 3000, H: 2700, worktop: true, catalog: {
    'Нижние модули': [base('kitchenBase', { name: 'Шкаф с дверцей', W: 600, preset: 'doorShelf', leaves: 1 }), base('kitchenBase', { name: 'Шкаф 2 дверцы', W: 800, leaves: 2, preset: 'doorShelf' }), base('bottle', { name: 'Бутылочница', W: 300 }),
      base('kitchenDrawers', { name: 'Ящики', W: 600 }), base('sinkBase', { name: 'Под мойку', W: 800, sink: true }), base('hobBase', { name: 'Под варочную', W: 600, hob: true }),
      base('ovenBase', { name: 'Под духовку', W: 600, oven: true, hob: true }), base('kitchenBase', { name: 'Угловой', W: 900, corner: true, preset: 'doorShelf', leaves: 2 }),
      base('kitchenDrawerDoor', { name: 'Ящик и дверь', W: 600 }), base('kitchen4', { name: '4 ящика', W: 500 }), base('kitchenWide', { name: 'Широкая с ящиками', W: 1000 }), base('kitchenEnd', { name: 'Торцевая открытая', W: 300 })],
    'Пеналы и техника': [base('kitchenPencil', { name: 'Пенал', W: 600 }), base('fridgeTall', { name: 'Пенал под холодильник', W: 600 }), base('ovenTall', { name: 'Пенал под духовку и СВЧ', W: 600 }), base('pantryInner', { name: 'Пенал с внутр. ящиками', W: 600 }), appl('fridge'), appl('dishwasher45'), appl('dishwasher60'), appl('stove'), appl('washer')],
    'Верхние модули': [upper('wall', { name: 'Навесной', W: 600, sec: 1 }), upper('wall', { name: 'Навесной 2 дверцы', W: 800 }), upper('wallLift', { name: 'Навесной, подъёмная дверь', W: 800 }), upper('wallOpen', { name: 'Открытая полка', W: 600 }), upper('wallGlass', { name: 'Со стеклом', W: 800 }), upper('wallDryer', { name: 'С сушкой для посуды', W: 800 }), upper('wallLift2', { name: 'Два подъёмных фасада', W: 800 }), upper('wallOpenBottom', { name: 'С нишей снизу', W: 600 }), appl('hood')],
    Остров: [{ k: 'island', level: 'free', name: 'Остров' }, { k: 'islandRound', level: 'free', name: 'Остров с круглым торцом' }, { k: 'barCounter', level: 'free', name: 'Барная стойка' }, appl('chair')],
  } },
  living: { name: 'Гостиная', W: 4500, D: 3800, H: 2700, catalog: {
    Хранение: [base('tv', { name: 'ТВ-тумба' }), base('shelving', { name: 'Стеллаж' }), base('bookcase', { name: 'Шкаф книжный' }), base('showcase', { name: 'Витрина' }), base('chest', { name: 'Комод' }), base('wardrobe', { name: 'Шкаф распашной' }),
      base('tvLow', { name: 'ТВ-тумба с дверцами' }), base('sideboard', { name: 'Буфет' }), base('highboard', { name: 'Хайборд' }), base('barCab', { name: 'Барный шкаф' }), base('cubes', { name: 'Стеллаж-ячейки' }), base('bookcaseGlass', { name: 'Книжный со стеклом' })],
    'На стену': [upper('wallShelf', { name: 'Полка навесная', y: 1300 }), upper('antresol', { name: 'Антресоль', y: 2000, D: 450 }), upper('tvWall', { name: 'ТВ-тумба подвесная', y: 350 }), upper('wallCabLiving', { name: 'Навесной откидной', y: 1500 }), appl('tvSet')],
    'Для плана': [appl('sofa'), appl('armchair'), { k: 'coffee', level: 'free', name: 'Журнальный столик' }, appl('radiator')],
  } },
  bedroom: { name: 'Спальня', W: 4000, D: 3600, H: 2700, catalog: {
    Шкафы: [base('wardrobe', { name: 'Шкаф распашной' }), base('wardrobe3', { name: 'Шкаф трёхдверный' }), base('wardrobeMirror', { name: 'Шкаф с зеркалом' }), base('coupe', { name: 'Шкаф-купе' }), base('coupe3', { name: 'Купе трёхдверный' }), base('linenCab', { name: 'Шкаф для белья' }), base('pencil', { name: 'Пенал' }), upper('antresol', { name: 'Антресоль', y: 2100 })],
    'У кровати': [base('bedside', { name: 'Тумба прикроватная' }), base('bedsideNiche', { name: 'Тумба с нишей' }), upper('bedsideWall', { name: 'Тумба подвесная', y: 450 }), base('chest', { name: 'Комод' }), base('chestTall', { name: 'Комод высокий' }), base('bedPodium', { name: 'Кровать-подиум' }), base('desk', { name: 'Туалетный столик', W: 1000, D: 450 }), appl('mirror')],
    'Для плана': [appl('bed160'), appl('armchair'), appl('tvSet'), appl('radiator')],
  } },
  hall: { name: 'Прихожая', W: 2400, D: 1800, H: 2700, catalog: {
    Хранение: [base('hallway', { name: 'Прихожая' }), base('hallMirror', { name: 'Прихожая с зеркалом' }), base('hallCoat', { name: 'Шкаф для верхней одежды' }), base('coupe', { name: 'Шкаф-купе', D: 450 }), base('shoeCab', { name: 'Обувница' }), base('shoePull', { name: 'Обувница выдвижная' }), base('bench', { name: 'Банкетка' }), base('benchShoes', { name: 'Банкетка с ящиком' }), base('hallOpen', { name: 'Вешалка открытая' }), base('pencil', { name: 'Пенал' })],
    'На стену': [upper('wallShelf', { name: 'Полка для шапок', y: 1700 }), upper('keyCab', { name: 'Ключница', y: 1400 }), upper('antresol', { name: 'Антресоль', y: 2100, D: 450 }), appl('mirror')],
  } },
  kids: { name: 'Детская', W: 3500, D: 3200, H: 2700, catalog: {
    Хранение: [base('kidsWardrobe', { name: 'Шкаф детский' }), base('shelving', { name: 'Стеллаж' }), base('kidsChest', { name: 'Комод детский' }), base('toys', { name: 'Для игрушек' }), base('kidsBook', { name: 'Книжный' }), upper('wallShelf', { name: 'Полка навесная', y: 1300 })],
    Учёба: [base('desk', { name: 'Стол письменный' }), base('kidsDesk', { name: 'Стол детский' }), base('pedestal', { name: 'Тумба' }), base('officeCab', { name: 'Шкаф для книг' })],
    'Для плана': [appl('bed90'), appl('chair'), appl('radiator')],
  } },
  office: { name: 'Кабинет', W: 3500, D: 3000, H: 2700, catalog: {
    Работа: [base('desk', { name: 'Стол письменный', W: 1200 }), base('computerDesk', { name: 'Стол компьютерный' }), base('pedestal', { name: 'Тумба' }), base('console', { name: 'Стол-консоль' })],
    Хранение: [base('officeCab', { name: 'Шкаф для документов' }), base('officeOpen', { name: 'Стеллаж для документов' }), base('officeLow', { name: 'Шкаф низкий' }), base('filing', { name: 'Картотека' }), base('officeWardrobe', { name: 'Шкаф для одежды' }), base('shelving', { name: 'Стеллаж' }), base('bookcase', { name: 'Шкаф книжный' }), upper('wallShelf', { name: 'Полка навесная', y: 1300 })],
    'Для плана': [appl('armchair'), appl('chair'), appl('radiator')],
  } },
  dressing: { name: 'Гардеробная', W: 2500, D: 2200, H: 2700, catalog: {
    'Открытые системы': [base('walkRail', { name: 'Штанга и полка' }), base('walkLong', { name: 'Длинная одежда' }), base('walkDrawers', { name: 'Ящики и полки' }), base('walkShoes', { name: 'Для обуви' }), base('walkShelves', { name: 'Полки' }), { k: 'walkIsland', level: 'free', name: 'Островок' }],
    'С дверями': [base('wardrobe', { name: 'Шкаф распашной' }), base('wardrobeTrousers', { name: 'С брючницей' }), base('wardrobeLift', { name: 'С пантографом' }), base('pencil', { name: 'Пенал' }), upper('antresol', { name: 'Антресоль', y: 2100 })],
    'Для плана': [appl('mirror'), appl('armchair')],
  } },
  dining: { name: 'Столовая', W: 4000, D: 3500, H: 2700, catalog: {
    Мебель: [{ k: 'dining', level: 'free', name: 'Стол обеденный' }, { k: 'barTable', level: 'free', name: 'Стол барный' }, base('sideboard', { name: 'Буфет' }), base('highboard', { name: 'Хайборд' }), base('showcase', { name: 'Витрина' }), base('showcaseLed', { name: 'Витрина с подсветкой' }), base('chest', { name: 'Буфет-комод', W: 1400 }), base('shelving', { name: 'Стеллаж' })],
    'Для плана': [appl('chair'), appl('radiator')],
  } },
  bath: { name: 'Ванная', W: 2200, D: 1800, H: 2600, catalog: {
    Мебель: [base('bathSink', { name: 'Тумба под раковину', sink: true }), base('bathSinkDrawers', { name: 'Под раковину с ящиками', sink: true }), upper('bathWallSink', { name: 'Подвесная под раковину', y: 350, sink: true }), base('bathLaundry', { name: 'Пенал с корзиной' }), base('bathWasher', { name: 'Над стиральной машиной' }), upper('bathWall', { name: 'Навесной', y: 1500 }), upper('bathOpen', { name: 'Полка открытая', y: 1300 }), upper('bathMirror', { name: 'Шкаф зеркальный', y: 1100 }), base('bathPencil', { name: 'Пенал' }), upper('wall', { name: 'Шкаф навесной', W: 600, D: 250, sec: 1, y: 1500 })],
    'Сантехника и техника': [appl('bath'), appl('shower'), appl('washer'), appl('mirror')],
  } },
  laundry: { name: 'Постирочная / кладовая', W: 2000, D: 1800, H: 2600, catalog: {
    Мебель: [base('kitchenPencil', { name: 'Пенал', W: 600 }), base('bathWasher', { name: 'Над стиральной машиной' }), base('bathLaundry', { name: 'Пенал с корзиной' }), base('shelving', { name: 'Стеллаж' }), upper('wall', { name: 'Навесной', W: 800 }), base('kitchenBase', { name: 'Тумба' })],
    Техника: [appl('washer'), appl('dryer')],
  } },
  balcony: { name: 'Балкон / лоджия', W: 3000, D: 1200, H: 2500, catalog: {
    Мебель: [base('shelving', { name: 'Стеллаж', D: 300 }), base('pencil', { name: 'Пенал', D: 350 }), base('bench', { name: 'Банкетка-ящик' }), upper('wallShelf', { name: 'Полка', y: 1300 })],
    'Для плана': [appl('armchair'), { k: 'coffee', level: 'free', name: 'Столик' }],
  } },
};

export const WALLS = { b: 'Задняя стена', l: 'Левая стена', r: 'Правая стена', f: 'Передняя стена' };
export const OPENINGS = { window: 'Окно', door: 'Дверь', arch: 'Проём' };
export const wallLen = (R0, w) => (w === 'b' || w === 'f' ? R0.room.W : R0.room.D);

// Пол помещения: R.floor = 'auto' (по умолчанию: пол EGGER того же рисунка, что фасады или корпус, иначе обычный),
// 'plain' (обычный паркет, в ванной — плитка) или код пола EGGER (EL2064, EDF200…).
export function eggerFloors() {
  const out = {};
  for (const k of BRAND_DECORS) for (const [code, name, color, tex] of DECORS[k].floors || []) if (!out[code]) out[code] = { code, name: `${code} ${name}`, color, tex, decor: k };
  return out;
}
export function roomFloor(R0) {
  const f = R0.floor || 'auto', all = eggerFloors();
  if (all[f]) return all[f];
  if (f === 'auto') for (const v of [R0.decor?.front, R0.decor?.body]) { const fl = DECORS[String(v || '').split('|')[0]]?.floors?.[0]; if (fl) return all[fl[0]]; }
  return R0.roomType === 'bath' ? { code: null, name: 'Плитка', color: '#e4e1dc', tex: 'tiles' } : { code: null, name: 'Паркет', color: '#e6d3b3', tex: 'parquet' };
}

export const KITCHEN = { baseH: 850, topT: 38, topOver: 40, legH: 100, upperY: 1450, plinthSet: 50 };

export function newRoom(type = 'kitchen', over = {}) {
  const T = ROOM_TYPES[type] || ROOM_TYPES.kitchen;
  return {
    version: 1, type: 'room', roomType: type, name: over.name || T.name,
    room: { W: +over.W || T.W, D: +over.D || T.D, H: +over.H || T.H },
    openings: [], items: [], cur: null,
    decor: { body: over.body || 'white', front: over.front || 'white', top: over.top || 'craft' },
    worktop: { on: !!T.worktop, T: KITCHEN.topT, over: KITCHEN.topOver },
    plinth: { on: !!T.worktop, h: KITCHEN.legH, set: KITCHEN.plinthSet },
    rules: { sheetL: 2800, sheetW: 2070, kerf: 4, trim: 10, offMin: 200, cutMode: 'saw', edgeVisible: 2, edgeHidden: 0.4, t: 18 },
    walls: { show: true },
  };
}

export function migrateRoom(R0) {
  if (!R0 || typeof R0 !== 'object' || (R0.type && R0.type !== 'room')) return null;
  const d = newRoom(ROOM_TYPES[R0.roomType] ? R0.roomType : 'kitchen');
  const out = { ...d, ...R0, room: { ...d.room, ...R0.room }, decor: { ...d.decor, ...R0.decor }, worktop: { ...d.worktop, ...R0.worktop }, plinth: { ...d.plinth, ...R0.plinth }, rules: { ...d.rules, ...R0.rules }, walls: { ...d.walls, ...R0.walls } };
  out.type = 'room'; out.roomType = d.roomType;
  out.openings = Array.isArray(out.openings) ? out.openings : []; out.items = Array.isArray(out.items) ? out.items : [];
  out.items.forEach((it) => { if (it.m) it.m = migrate(it.m); });
  return out;
}

// Габариты элемента (модуль — по его модели, техника — свои).
export const dimsOf = (it) => (it.m ? { W: it.m.W, H: it.m.H, D: it.m.D } : { W: it.W, H: it.H, D: it.D });
export const itemName = (it) => it.name || (it.m ? it.m.name : APPLIANCES[it.a]?.name) || 'Элемент';

// Новый элемент из строки каталога.
export function itemFrom(R0, c) {
  const kit = R0.roomType === 'kitchen' && R0.worktop.on;
  const it = { id: newId('i'), name: c.name || null, wall: c.level === 'free' || (c.a && APPLIANCES[c.a].level === 'free') ? 'free' : 'b', u: 0, y: 0 };
  if (c.asset) {
    // модель из пакета (стул, люстра, ваза…): в помещении — ссылка на модель и габариты, её можно растянуть
    const place = c.place || 'floor';
    Object.assign(it, { asset: c.asset, W: Math.round(c.W) || 600, H: Math.round(c.H) || 600, D: Math.round(c.D) || 600, level: place === 'wall' ? 'wall' : 'floor', place,
      wall: place === 'wall' ? 'b' : 'free', name: c.name || 'Модель' });
    it.y = assetY(place, it.H, R0.room.H);
  } else if (c.lib) {
    // 3D-модель из библиотеки («Загрузки»): в помещении хранится только ссылка и габариты
    Object.assign(it, { lib: c.lib, W: Math.round(c.W) || 600, H: Math.round(c.H) || 600, D: Math.round(c.D) || 600, level: c.level === 'wall' ? 'wall' : 'floor', name: c.name || 'Модель', y: c.level === 'wall' ? 1400 : 0 });
  } else if (c.a) {
    const A = APPLIANCES[c.a];
    Object.assign(it, { a: c.a, W: c.W || A.W, H: c.H || A.H, D: c.D || A.D, y: A.level === 'wall' ? A.y || 1400 : 0, level: A.level === 'free' ? 'floor' : A.level, name: c.name || A.name });
  } else if (c.m) {
    // свой шаблон изделия — со всеми его правками, как сохранён
    it.m = migrate(JSON.parse(JSON.stringify(c.m))); delete it.m.pid;
    it.level = it.m.rules?.base === 'none' ? 'wall' : 'floor'; it.name = c.name || it.m.name;
    if (it.level === 'wall') it.y = R0.roomType === 'kitchen' ? KITCHEN.upperY : 1400;
  } else {
    const P = PRODUCTS[c.k];
    const over = { body: R0.decor.body, front: R0.decor.front, ...(c.W ? { W: c.W } : {}), ...(c.H ? { H: c.H } : {}), ...(c.D ? { D: c.D } : {}), ...(c.preset ? { preset: c.preset } : {}), ...(c.leaves ? { leaves: c.leaves } : {}), ...(c.doors === false ? { doors: false } : {}) };
    const m = newProduct(c.k, over);
    if (c.name) m.name = c.name;
    if (R0.style) applyRoomStyle(m, R0.style);
    it.level = c.level === 'wall' ? 'wall' : 'floor';
    // кухонные нижние модули в комнате: одна общая столешница на все, у модуля — крыша ЛДСП
    if (kit && it.level === 'floor' && it.wall !== 'free' && P.rules?.top === 'countertop') {
      m.rules.top = 'panel';
      m.H = KITCHEN.baseH - R0.worktop.T;
      it.underTop = true;
    }
    if (kit && it.level === 'floor' && c.k === 'kitchenPencil') m.H = Math.min(R0.room.H - 300, 2100);
    if (it.level === 'wall') it.y = c.y ?? (R0.roomType === 'kitchen' ? KITCHEN.upperY : 1400);
    it.m = m;
  }
  for (const f of ['sink', 'hob', 'oven', 'corner']) if (c[f]) it[f] = true;
  if (it.wall === 'free') { it.cx = R0.room.W / 2; it.cz = R0.room.D / 2; it.rot = R0.roomType === 'kitchen' && it.m ? 180 : 0; }
  return it;
}

// ---------- Геометрия ----------
// Положение элемента: начало его системы координат в комнате (O) и поворот r (0, 90, 180, 270).
export function placeOf(R0, it) {
  const { W, D } = dimsOf(it), { W: RW, D: RD } = R0.room, u = it.u || 0, y = it.y || 0;
  if (it.wall === 'l') return { O: [0, y, RD - u], r: 90 };
  if (it.wall === 'r') return { O: [RW, y, u], r: 270 };
  if (it.wall === 'f') return { O: [RW - u, y, RD], r: 180 };
  if (it.wall === 'free') {
    const r = ((it.rot || 0) % 360 + 360) % 360, cx = it.cx ?? RW / 2, cz = it.cz ?? RD / 2;
    // центр коробки в комнате = (cx, cz): начало ставим так, чтобы центр совпал
    const c = xf([W / 2, 0, D / 2], [0, 0, 0], r);
    return { O: [cx - c[0], y, cz - c[2]], r };
  }
  return { O: [u, y, 0], r: 0 };
}
// точка элемента → комната
export function xf([x, y, z], O, r) {
  if (r === 90) return [O[0] + z, O[1] + y, O[2] - x];
  if (r === 180) return [O[0] - x, O[1] + y, O[2] - z];
  if (r === 270) return [O[0] - z, O[1] + y, O[2] + x];
  return [O[0] + x, O[1] + y, O[2] + z];
}
// коробка [x,y,z,w,h,d] элемента → коробка в комнате
export function xfBox(b, O, r) {
  const a = xf([b[0], b[1], b[2]], O, r), c = xf([b[0] + b[3], b[1] + b[4], b[2] + b[5]], O, r);
  const lo = [0, 1, 2].map((i) => Math.min(a[i], c[i])), hi = [0, 1, 2].map((i) => Math.max(a[i], c[i]));
  return [lo[0], lo[1], lo[2], hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
}
export const itemBox = (R0, it) => { const { W, H, D } = dimsOf(it), p = placeOf(R0, it); return xfBox([0, 0, 0, W, H, D], p.O, p.r); };

// Отрезок стены, который занимает элемент [u0, u1] (для свободных — null).
export const spanOf = (it) => (it.wall === 'free' ? null : [it.u || 0, (it.u || 0) + dimsOf(it).W]);

// Что занято вдоль стены для этого элемента: все другие элементы, которые попадают
// в полосу глубиной с элемент у этой стены и пересекаются с ним по высоте (углы тоже),
// и проёмы (окно мешает, только если элемент до него достаёт).
export function blockedOn(R0, it, wall) {
  const { W: RW, D: RD } = R0.room, dm = dimsOf(it), y0 = it.y || 0, y1 = y0 + dm.H, dd = dm.D;
  const out = [], need = R0.roomType === 'kitchen' ? 900 : 700;
  const perp = { b: 'lr', f: 'lr', l: 'bf', r: 'bf' }[wall];
  for (const x of R0.items) {
    if (x === it || x.id === it.id) continue;
    let [bx, by, bz, bw, bh, bd] = itemBox(R0, x);
    // нижний модуль соседней стены: перед ним нужен проход — не ставим туда
    if (perp.includes(x.wall) && x.level !== 'wall' && !(it.level === 'wall' && x.level !== 'wall')) {
      const xd = dimsOf(x).D;
      if (x.wall === 'b') bd = xd + need; else if (x.wall === 'f') { bz -= need; bd += need; } else if (x.wall === 'l') bw = xd + need; else { bx -= need; bw += need; }
    }
    if (by >= y1 - 1 || by + bh <= y0 + 1) continue;
    let iv = null;
    if (wall === 'b' && bz < dd) iv = [bx, bx + bw];
    else if (wall === 'f' && bz + bd > RD - dd) iv = [RW - bx - bw, RW - bx];
    else if (wall === 'l' && bx < dd) iv = [RD - bz - bd, RD - bz];
    else if (wall === 'r' && bx + bw > RW - dd) iv = [bz, bz + bd];
    if (iv) out.push({ a: iv[0], b: iv[1], item: true });
  }
  for (const o of R0.openings) {
    if (o.wall !== wall) continue;
    if (o.kind === 'window' && !(o.y < y1 && o.y + o.h > y0)) continue;
    out.push({ a: o.u, b: o.u + o.w, item: false });
  }
  return out.sort((p, q) => p.a - q.a);
}

// Лучшее место на стене: в свободном промежутке, вплотную к уже стоящему элементу
// (продолжаем ряд); если ряда нет — с левого края. null, если не помещается.
export function spotOn(R0, it, wall) {
  const L = wallLen(R0, wall), W = dimsOf(it).W, bl = blockedOn(R0, it, wall);
  const cand = [];
  let u = 0, leftItem = false;
  for (const g of [...bl, { a: L, b: L, item: false }]) {
    if (g.a - u >= W - 0.5) {
      cand.push({ u, touch: leftItem });
      cand.push({ u: g.a - W, touch: g.item });
    }
    if (g.b > u) { u = g.b; leftItem = g.item; }
  }
  if (!cand.length) return null;
  const best = cand.find((c) => c.touch) || cand[0];
  return { wall, u: Math.max(0, Math.round(best.u)) };
}

// Куда поставить элемент на эту стену (если места нет — к концу стены, проверка покажет наложение).
export function nextSpot(R0, it, wall = 'b') {
  return spotOn(R0, it, wall) || { wall, u: Math.max(0, wallLen(R0, wall) - dimsOf(it).W) };
}

// Добавить элемент из каталога к стене (или на свободное место, если там тесно).
// Возвращает { it, fits }: fits=false — места у стен нет, элемент встал с наложением.
export function addItem(R0, c, wall = 'b') {
  const it = itemFrom(R0, c);
  let fits = true;
  // вытяжка — над варочной, если над ней свободно
  if (it.a === 'hood') {
    for (const h of R0.items.filter((x) => x.hob && x.wall !== 'free')) {
      const W = dimsOf(it).W, u = Math.max(0, Math.round(h.u + (dimsOf(h).W - W) / 2));
      it.wall = h.wall; it.u = u;
      if (!blockedOn(R0, it, h.wall).some((g) => g.a < u + W - 1 && g.b > u + 1)) { R0.items.push(it); R0.cur = it.id; return { it, fits: true }; }
    }
  }
  if (it.wall !== 'free') {
    it.wall = wall;
    const s = spotOn(R0, it, wall) || freeSpot(R0, it);
    fits = s.ok !== false;
    Object.assign(it, { wall: s.wall, u: s.u });
  }
  else fits = freeFloorSpot(R0, it);
  R0.items.push(it);
  R0.cur = it.id;
  return { it, fits };
}
// свободно стоящий предмет: ближайшее к центру место, где он ни с чем не пересекается (шаг 50 мм, 50 мм от стен)
function freeFloorSpot(R0, it) {
  const { W: RW, D: RD } = R0.room, others = R0.items.map((x) => itemBox(R0, x));
  const hit = (b) => others.some((o) => b[0] < o[0] + o[3] - 1 && o[0] < b[0] + b[3] - 1 && b[1] < o[1] + o[4] - 1 && o[1] < b[1] + b[4] - 1 && b[2] < o[2] + o[5] - 1 && o[2] < b[2] + b[5] - 1);
  const b0 = itemBox(R0, it), hw = b0[3] / 2, hd = b0[5] / 2, gap = 50, step = 50;
  const cands = [];
  for (let x = gap + hw; x <= RW - gap - hw; x += step) for (let z = gap + hd; z <= RD - gap - hd; z += step) cands.push([x, z]);
  cands.sort((a, b) => Math.hypot(a[0] - RW / 2, a[1] - RD / 2) - Math.hypot(b[0] - RW / 2, b[1] - RD / 2));
  for (const [x, z] of cands) {
    const b = [x - hw, b0[1], z - hd, b0[3], b0[4], b0[5]];
    if (!hit(b)) { it.cx = Math.round(x); it.cz = Math.round(z); return true; }
  }
  return false;
}

// Стиль всех модулей помещения (R.style {front, handle, handleColor}): ручки — всем; вид фасада — кроме модулей,
// у которых он задан в каталоге (витрина, навесной со стеклом).
export function applyRoomStyle(m, st) {
  if (!m?.style || m.type !== 'cabinet') return m;
  if (st.hwSys && m.rules) m.rules.hwSys = st.hwSys;
  const own = PRODUCTS[m.kind]?.style?.front;
  m.style = { ...m.style, ...(st.handle ? { handle: st.handle } : {}), ...(st.handleColor ? { handleColor: st.handleColor } : {}), ...(st.front && !own ? { front: st.front } : {}) };
  return m;
}
export const ROOM_STYLE0 = { front: 'flat', handle: 'any', handleColor: '#2a2b2e' };

// ---------- Сборка помещения ----------
export function buildRoom(R0) {
  const items = [], parts = [], hardware = {}, warnings = [];
  const hw = (k, n) => { hardware[k] = (hardware[k] || 0) + n; };
  const rr = R0.rules;
  for (const it of R0.items) {
    const pl = placeOf(R0, it);
    if (it.m) {
      const m = it.m;
      m.rules.sheetL = rr.sheetL; m.rules.sheetW = rr.sheetW;
      const lw = solve(m);
      const b = build(m);
      const entry = { it, m, built: b, ...pl, box: itemBox(R0, it), layoutWarnings: lw };
      items.push(entry);
      for (const p of b.parts) parts.push({ ...p, id: `${it.id}:${p.key}`, key: `${it.id}:${p.key}`, key0: p.key, item: it.id, box: xfBox(p.box, pl.O, pl.r), module: itemName(it) });
      for (const [k, v] of Object.entries(b.hardware)) hw(k, v);
    } else {
      items.push({ it, ...pl, box: itemBox(R0, it) });
      const A = APPLIANCES[it.a];
      if (A?.front) {
        // фасад встраиваемой посудомойки: от верха цоколя до столешницы
        const ph = R0.plinth.on ? R0.plinth.h : 0;
        const h = it.H - ph - 3, w = it.W - 3;
        const dec = decorInfo(R0.decor.front) || decorInfo('white');
        const key = `${it.id}:front`;
        parts.push({ id: key, key, key0: 'front', item: it.id, module: itemName(it), name: 'Фасад встраиваемой техники', group: 'Фасады', mat: 'front', L: h, Wd: w, T: 18, edges: [rr.edgeVisible, rr.edgeVisible, rr.edgeVisible, rr.edgeVisible], box: xfBox([1.5, ph, it.D, w, h, 18], pl.O, pl.r), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || null });
        hw('Крепёж фасада посудомойки (комплект)', 1);
      }
    }
  }
  if (R0.worktop.on) worktops(R0, items, parts, hw);
  if (R0.plinth.on) plinths(R0, items, parts, hw);
  const W = R0.room.W, H = R0.room.H, D = R0.room.D;
  const summary = summarize({ W, H, D, sections: [] }, parts);
  summary.modules = items.filter((e) => e.m).length;
  summary.appliances = items.filter((e) => !e.m).length;
  return { items, parts, hardware, warnings, extras: [], summary };
}

// Ряды нижних модулей под общей столешницей: по стене, вплотную (зазор до 5 мм).
function runs(R0, items) {
  const out = [];
  for (const w of ['b', 'l', 'r', 'f']) {
    const row = items.filter((e) => e.it.wall === w && (e.it.underTop || (e.it.a && APPLIANCES[e.it.a]?.front))).sort((a, b) => a.it.u - b.it.u);
    let cur = null;
    for (const e of row) {
      const [u0, u1] = spanOf(e.it);
      if (cur && u0 - cur.u1 <= 5) { cur.u1 = Math.max(cur.u1, u1); cur.list.push(e); } else { cur = { wall: w, u0, u1, list: [e] }; out.push(cur); }
    }
  }
  return out;
}
const topDepth = (R0, run) => Math.max(...run.list.map((e) => dimsOf(e.it).D)) + R0.worktop.over;
function worktops(R0, items, parts, hw) {
  const wt = R0.worktop, top = KITCHEN.baseH - wt.T, rs = runs(R0, items);
  const dec = decorInfo(R0.decor.top) || decorInfo('craft');
  // угол: столешница задней стены идёт до угла, боковая начинается от её края
  const backDepth = (side) => { const rb = rs.find((r) => r.wall === 'b' && (side === 'l' ? r.u0 < 5 : r.u1 > R0.room.W - 5)); return rb ? topDepth(R0, rb) : 0; };
  rs.forEach((run, i) => {
    let u0 = run.u0, u1 = run.u1;
    const L = wallLen(R0, run.wall);
    // боковые стены: место у задней стены уже занято её столешницей
    if (run.wall === 'l') { const bd = backDepth('l'); if (u1 > L - bd) u1 = L - bd; }
    if (run.wall === 'r') { const bd = backDepth('r'); if (u0 < bd) u0 = bd; }
    if (u1 - u0 < 50) return;
    const Dp = topDepth(R0, run);
    const pl = placeOf(R0, { wall: run.wall, u: u0, y: 0, W: u1 - u0, H: 0, D: Dp });
    const cut = run.list.filter((e) => e.it.sink || e.it.hob).map((e) => `${e.it.sink ? 'мойка' : 'варочная'} ${R(e.it.u - u0 + dimsOf(e.it).W / 2)} от левого края`);
    const key = `room:top-${run.wall}-${i}`;
    parts.push({ id: key, key, key0: key, item: null, module: 'Столешница', name: 'Столешница', group: 'Столешница', mat: 'top', L: u1 - u0, Wd: Dp, T: wt.T, edges: [R0.rules.edgeVisible, 0, 0, 0], box: xfBox([0, top, 0, u1 - u0, wt.T, Dp], pl.O, pl.r), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || 'wood', note: cut.length ? `вырезы: ${cut.join('; ')}` : '' });
    hw('Планка торцевая для столешницы', [u0 > 5, u1 < L - 5].filter(Boolean).length);
    hw('Плинтус столешницы, мм', R(u1 - u0));
  });
  for (const e of items) {
    if (!e.it.underTop) continue;
    if (e.it.sink) hw('Мойка врезная (вырез в столешнице)', 1);
    if (e.it.hob) hw('Варочная панель встраиваемая (вырез в столешнице)', 1);
  }
}
// Общий цоколь кухни: планка спереди по всему ряду (у модулей на ножках).
function plinths(R0, items, parts, hw) {
  const pl0 = R0.plinth, dec = decorInfo(R0.decor.body) || decorInfo('white');
  runs(R0, items).forEach((run, i) => {
    const d = Math.min(...run.list.map((e) => dimsOf(e.it).D)) - pl0.set;
    const pl = placeOf(R0, { wall: run.wall, u: run.u0, y: 0, W: run.u1 - run.u0, H: 0, D: d });
    const key = `room:plinth-${run.wall}-${i}`, L = run.u1 - run.u0;
    parts.push({ id: key, key, key0: key, item: null, module: 'Цоколь', name: 'Цоколь кухни', group: 'Корпус', mat: 'body', L, Wd: pl0.h - 3, T: 16, edges: [R0.rules.edgeVisible, 0, 0, 0], box: xfBox([0, 0, d - 16, L, pl0.h - 3, 16], pl.O, pl.r), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || null });
    hw('Клипса крепления цоколя', Math.max(2, Math.ceil(L / 500)) * 2);
  });
}

// ---------- Проверки помещения ----------
// { id, level, text, why, items: [id], fixes: [{label, apply(R)}] }
// Угол комнаты на конце стены: end 0 = левый край (u = 0), 1 = правый (u = длина стены)
const CORNER = { b: [['l', 1], ['r', 0]], f: [['r', 1], ['l', 0]], l: [['f', 1], ['b', 0]], r: [['b', 1], ['f', 0]] };
const isBase = (it) => it.wall !== 'free' && it.level !== 'wall' && dimsOf(it).H <= 1000;
// Варочная у края столешницы: с каждой стороны нужно от 300 мм рабочей поверхности.
function hobEdge(R0, es, hb, add) {
  const h = hb.it, w = h.wall;
  if (w === 'free') return;
  const run = es.map((e) => e.it).filter((it) => it.wall === w && isBase(it));
  const [a0, a1] = spanOf(h);
  let lo = a0, hi = a1;
  for (let go = true; go;) { go = false; for (const it of run) { const [u0, u1] = spanOf(it); if (u1 >= lo - 5 && u0 < lo - 5) { lo = u0; go = true; } if (u0 <= hi + 5 && u1 > hi + 5) { hi = u1; go = true; } } }
  const L = wallLen(R0, w);
  // ряд продолжается за угол, если на соседней стене у этого угла стоит нижний модуль
  const turns = (end) => {
    const [nw, ne] = CORNER[w][end], NL = wallLen(R0, nw);
    return es.some((e) => e.it.wall === nw && isBase(e.it) && (ne ? spanOf(e.it)[1] >= NL - 700 : spanOf(e.it)[0] <= 700));
  };
  const left = lo <= 5 && turns(0) ? Infinity : a0 - lo, right = hi >= L - 5 && turns(1) ? Infinity : hi - a1;
  for (const [side, gap] of [['l', left], ['r', right]]) {
    if (gap >= 300) continue;
    const nb = run.find((it) => it !== h && (side === 'l' ? Math.abs(spanOf(it)[0] - a1) <= 5 : Math.abs(spanOf(it)[1] - a0) <= 5));
    const fixes = nb ? [{ label: `Поменять местами с «${itemName(nb)}»`, apply: (R1) => {
      const q = R1.items.find((x) => x.id === h.id), n = R1.items.find((x) => x.id === nb.id);
      if (!q || !n) return;
      const qw = dimsOf(q).W, nw = dimsOf(n).W;
      if (side === 'l') { const s0 = q.u; q.u = s0 + nw; n.u = s0; } else { const s0 = n.u; n.u = s0 + qw; q.u = s0; }
    } }] : [];
    add({ id: `hob-edge-${h.id}-${side}`, text: `Варочная у края столешницы: ${side === 'l' ? 'слева' : 'справа'} ${R(Math.max(0, gap))} мм.`, why: 'Нужно от 300 мм с каждой стороны: у открытого края ручку сковороды задевают, у стены жар и копоть портят отделку.', items: [h.id], fixes });
  }
}

export function checkRoom(R0, b) {
  const out = [];
  const add = (o) => out.push({ level: 'warn', why: '', items: [], fixes: [], ...o });
  const { W: RW, D: RD, H: RH } = R0.room;
  const es = b.items;
  for (const e of es) {
    const it = e.it, [x, y, z, w, h, d] = e.box, nm = `«${itemName(it)}»`;
    if (x < -1 || z < -1 || x + w > RW + 1 || z + d > RD + 1) {
      const fixes = it.wall !== 'free' ? [{ label: 'Подвинуть внутрь', apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.u = Math.max(0, Math.min(wallLen(R1, j.wall) - dimsOf(j).W, j.u)); } }] : [{ label: 'Поставить в центр', apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.cx = R1.room.W / 2; j.cz = R1.room.D / 2; } }];
      add({ id: `out-${it.id}`, level: 'error', text: `${nm} выходит за стены комнаты.`, why: 'Стену не подвинуть — подвиньте модуль или уменьшите его.', items: [it.id], fixes });
    }
    if (y + h > RH + 1) add({ id: `ceil-${it.id}`, level: 'error', text: `${nm} упирается в потолок: верх на ${R(y + h)} мм, потолок ${R(RH)} мм.`, items: [it.id], fixes: [{ label: `Опустить до ${R(Math.max(0, RH - h))} мм`, apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.y = Math.max(0, RH - h); } }] });
    if (it.m && it.level !== 'wall' && h > RH - 60 && h <= RH && it.m.type === 'cabinet' && Math.hypot(it.m.H, it.m.D) > RH) add({ id: `tilt-${it.id}`, text: `${nm}: собирать лёжа и поднимать нельзя — нужно ${R(Math.hypot(it.m.H, it.m.D))} мм до потолка.`, why: 'Корпус собирают стоя или делают ниже.', items: [it.id] });
  }
  // пересечения
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], c = es[j];
    if (!overlap(a.box, c.box, 2)) continue;
    const ia = a.it, ic = c.it;
    const fixes = [];
    if (ic.wall !== 'free' && ic.wall === ia.wall) fixes.push({ label: `Поставить «${itemName(ic)}» вплотную справа`, apply: (R1) => { const q = R1.items.find((x) => x.id === ic.id); q.u = ia.u + dimsOf(ia).W; } });
    if (ic.wall !== 'free') fixes.push({ label: `Найти место для «${itemName(ic)}»`, apply: (R1) => { const q = R1.items.find((x) => x.id === ic.id); Object.assign(q, nextSpot(R1, q, q.wall)); } });
    add({ id: `ov-${ia.id}-${ic.id}`, level: 'error', text: `«${itemName(ia)}» и «${itemName(ic)}» заходят друг в друга.`, why: ia.wall !== ic.wall && ia.wall !== 'free' && ic.wall !== 'free' ? 'В углу модули соседних стен пересекаются — нужен угловой модуль или отступ.' : 'Два предмета не могут стоять в одном месте.', items: [ia.id, ic.id], fixes });
  }
  // окна и двери
  for (const o of R0.openings) {
    const L = wallLen(R0, o.wall);
    if (o.u < 0 || o.u + o.w > L + 1) add({ id: `op-out-${o.id}`, level: 'error', text: `${OPENINGS[o.kind]} выходит за край стены (${WALLS[o.wall].toLowerCase()} ${R(L)} мм).` });
    for (const e of es) {
      if (e.it.wall !== o.wall) continue;
      const [u0, u1] = spanOf(e.it);
      if (u1 <= o.u + 1 || u0 >= o.u + o.w - 1) continue;
      const y0 = e.it.y || 0, y1 = y0 + dimsOf(e.it).H, oy0 = o.kind === 'window' ? o.y : 0, oy1 = oy0 + o.h;
      if (y1 <= oy0 + 1 || y0 >= oy1 - 1) continue;
      add({ id: `op-${o.id}-${e.it.id}`, level: o.kind === 'window' ? 'warn' : 'error', text: `«${itemName(e.it)}» закрывает ${o.kind === 'window' ? 'окно' : o.kind === 'door' ? 'дверь' : 'проём'}.`, why: o.kind === 'window' ? `Подоконник на ${R(o.y)} мм, верх модуля на ${R(y1)} мм.` : 'Через проём нужно проходить.', items: [e.it.id], fixes: [{ label: 'Найти другое место', apply: (R1) => { const q = R1.items.find((x) => x.id === e.it.id); const save = R1.openings; const s = freeSpot(R1, q); q.wall = s.wall; q.u = s.u; R1.openings = save; } }] });
    }
  }
  // проходы: перед модулем у стены должно быть ≥ 700 мм (кухня ≥ 900) до другого предмета
  const need = R0.roomType === 'kitchen' ? 900 : 700;
  for (const e of es) {
    if (e.it.wall === 'free' || (e.it.level === 'wall')) continue;
    const zone = frontZone(e, need);
    for (const o of es) {
      if (o === e || o.it.level === 'wall' || !overlap(zone, o.box, 1)) continue;
      const gap = gapBetween(e, o);
      add({ id: `pass-${e.it.id}-${o.it.id}`, text: `Тесно перед «${itemName(e.it)}»: до «${itemName(o.it)}» ${R(gap)} мм.`, why: `Чтобы открыть двери и ящики и пройти, нужно от ${need} мм.`, items: [e.it.id, o.it.id] });
    }
  }
  // кухня: варочная и мойка
  if (R0.roomType === 'kitchen') {
    const hobs = es.filter((e) => e.it.hob), sinks = es.filter((e) => e.it.sink);
    for (const hb of hobs) {
      for (const o of es) {
        if (o === hb || o.it.wall !== hb.it.wall || o.it.level === 'wall') continue;
        const tall = dimsOf(o.it).H > 1500;
        const [a0, a1] = spanOf(hb.it), [b0, b1] = spanOf(o.it);
        const gap = Math.max(b0 - a1, a0 - b1);
        if (tall && gap < 300 && gap > -1) add({ id: `hob-tall-${hb.it.id}-${o.it.id}`, text: `Варочная рядом с высоким «${itemName(o.it)}»: ${R(gap)} мм.`, why: 'Нужно от 300 мм до пенала или холодильника: жар портит фасады и мешает готовить.', items: [hb.it.id, o.it.id] });
      }
      for (const sk of sinks) if (sk.it.wall === hb.it.wall) {
        const [a0, a1] = spanOf(hb.it), [b0, b1] = spanOf(sk.it);
        const gap = Math.max(b0 - a1, a0 - b1);
        if (gap < 400 && gap > -1) add({ id: `hob-sink-${hb.it.id}`, text: `Мойка и варочная слишком близко: ${R(gap)} мм.`, why: 'Между ними нужна рабочая зона от 400 мм — брызги воды на плите опасны.', items: [hb.it.id, sk.it.id] });
      }
      hobEdge(R0, es, hb, add);
      const above = es.filter((o) => o.it.level === 'wall' && o.it.wall === hb.it.wall && !(spanOf(o.it)[1] <= spanOf(hb.it)[0] || spanOf(o.it)[0] >= spanOf(hb.it)[1]));
      for (const o of above) {
        const gap = (o.it.y || 0) - KITCHEN.baseH;
        if (!(o.it.a === 'hood') && gap < 650) add({ id: `hob-up-${o.it.id}`, text: `Над варочной висит «${itemName(o.it)}» на высоте ${R(gap)} мм от столешницы.`, why: 'Над плитой — от 650 мм (газ — от 750 мм) или вытяжка.', items: [o.it.id] });
      }
    }
    const dws = es.filter((e) => e.it.a?.startsWith('dishwasher'));
    for (const dw of dws) {
      const near = sinks.some((sk) => sk.it.wall === dw.it.wall && (Math.abs(spanOf(sk.it)[0] - spanOf(dw.it)[1]) < 651 || Math.abs(spanOf(dw.it)[0] - spanOf(sk.it)[1]) < 651));
      if (sinks.length && !near) add({ id: `dw-${dw.it.id}`, text: 'Посудомойка далеко от мойки.', why: 'Слив и вода — рядом с мойкой: ставьте посудомойку через один модуль от неё, не дальше.', items: [dw.it.id] });
    }
    if (!sinks.length && es.some((e) => e.it.underTop)) add({ id: 'no-sink', text: 'На кухне нет мойки.', why: 'Добавьте модуль «Под мойку».' });
  }
  // замечания самих модулей (ошибки построения)
  // проверки самого модуля — те же, что в обычном редакторе; их исправления применяются к модулю
  for (const e of es) if (e.built) for (const q of check(e.m, e.built, e.layoutWarnings || [])) {
    add({ id: `m-${e.it.id}-${q.id}`, level: q.level, text: `«${itemName(e.it)}»: ${q.text}`, why: q.why, items: [e.it.id], module: true,
      fixes: (q.fixes || []).map((f) => ({ label: f.label, apply: (R1) => { const t = R1.items.find((x) => x.id === e.it.id); if (t?.m) f.apply(t.m); } })) });
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.id) ? false : seen.add(x.id))).sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
}
// зона перед модулем глубиной need
function frontZone(e, need) {
  const { D } = dimsOf(e.it), { W } = dimsOf(e.it);
  return xfBox([0, 0, D + 1, W, 2000, need], e.O, e.r);
}
function gapBetween(e, o) {
  const a = e.box, b = o.box;
  const dx = Math.max(b[0] - (a[0] + a[3]), a[0] - (b[0] + b[3]), 0), dz = Math.max(b[2] - (a[2] + a[5]), a[2] - (b[2] + b[5]), 0);
  return Math.max(dx, dz);
}
// свободное место на любой стене (без проёмов и других модулей того же уровня)
export function freeSpot(R0, it) {
  // сначала стены, где ряд можно продолжить, потом любые
  const all = ['b', 'l', 'r', 'f'].map((w) => ({ w, s: spotOn(R0, { ...it, wall: w }, w) })).filter((x) => x.s);
  const touch = all.find((x) => blockedOn(R0, it, x.w).some((g) => g.item && (Math.abs(g.b - x.s.u) < 1 || Math.abs(g.a - x.s.u - dimsOf(it).W) < 1)));
  const r = (touch || all[0])?.s;
  return r ? { ...r, ok: true } : { wall: it.wall, u: it.u || 0, ok: false };
}

// Плоский список «деталь → модуль» для раскроя всего помещения и общий псевдо-проект для «Мастерской».
export function roomAsProject(R0, b) {
  return { name: R0.name, type: 'room', kind: 'room', W: R0.room.W, H: R0.room.H, D: R0.room.D, rules: { ...R0.rules, t: R0.rules.t }, sections: [], style: { front: 'flat', handle: 'any', handleColor: '#2a2b2e' }, doorCfg: {}, paint: {}, decor: { body: R0.decor.body, front: R0.decor.front } };
}

export const roomDecorName = (v) => decorInfo(v)?.name || DECORS[v]?.name || v;

// ---------- Перетаскивание мышью (план и 3D) ----------
// Прилипание вдоль стены: к краям стены и соседей (±40 мм), шаг 10 мм; free — без прилипания.
export function snapU(R0, it, u, free = false, wall = it.wall) {
  const W = dimsOf(it).W, L = wallLen(R0, wall), cl = (v) => Math.max(0, Math.min(L - W, v));
  if (free) return cl(Math.round(u));
  const edges = [0, L - W];
  for (const x of R0.items) if (x !== it && x.id !== it.id && x.wall === wall) { const [a, c] = spanOf(x); edges.push(c, a - W); }
  for (const ed of edges) if (Math.abs(u - ed) < 40) return cl(ed);
  return cl(Math.round(u / 10) * 10);
}
// Куда встанет элемент, если его центр (в плане) тянут в точку (x, z) комнаты.
// У стены — к ближайшей стене (текущей отдаём небольшое предпочтение, чтобы у угла не прыгало),
// свободно стоящий — куда угодно, но не в стену. Возвращает поля для Object.assign(it, …).
// Сдвинуть элемент в любую сторону. at = { x, z } — центр в плане, y — низ, мм (что не задано — как было).
// opt.snap (по умолчанию да): прилипание к стене (≤ 200 мм — встаёт к ней и разворачивается), к соседям,
// к полу и к верху других модулей, шаг 10 мм. opt.collide (по умолчанию R.rules.collide, да): не заходит
// в другие предметы и в стены — выталкивается по кратчайшему направлению; null — места нет.
// Без столкновений можно ставить куда угодно, хоть внахлёст (проверка покажет наложение).
const WALL_ROT = { b: 0, l: 90, f: 180, r: 270 };
export function moveItem(R0, it, at = {}, opt = {}) {
  const snap = opt.snap !== false, collide = opt.collide ?? R0.rules?.collide !== false;
  const { W: RW, D: RD, H: RH } = R0.room, dm = dimsOf(it), cur = itemBox(R0, it);
  const x = at.x ?? cur[0] + cur[3] / 2, z = at.z ?? cur[2] + cur[5] / 2;
  const st = (v) => (snap ? Math.round(v / 10) * 10 : Math.round(v));
  // высота
  let y = at.y ?? (it.y || 0);
  if (snap) {
    const tops = [0, RH - dm.H];
    for (const o of R0.items) {
      if (o === it || o.id === it.id) continue;
      const b = itemBox(R0, o);
      if (b[0] < x + 1 && b[0] + b[3] > x - 1 && b[2] < z + 1 && b[2] + b[5] > z - 1) tops.push(b[1] + b[4], b[1] - dm.H);
    }
    const near = tops.filter((t) => Math.abs(t - y) < 40).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
    y = near ?? st(y);
  } else y = Math.round(y);
  y = Math.max(0, collide ? Math.min(RH - dm.H, y) : y);
  // к стене или свободно
  const gap = { b: z - dm.D / 2, f: RD - z - dm.D / 2, l: x - dm.D / 2, r: RW - x - dm.D / 2 };
  if (it.wall in gap) gap[it.wall] -= 150;
  const wall = Object.keys(gap).sort((a, c) => gap[a] - gap[c])[0];
  let res;
  const g0 = gap[wall] + (wall === it.wall ? 150 : 0); // настоящий зазор до стены
  if (snap ? g0 < 200 : Math.abs(g0) < 2) {
    const along = { b: x, f: RW - x, l: RD - z, r: z }[wall] - dm.W / 2;
    res = { wall, u: snap ? snapU(R0, it, along, false, wall) : collide ? Math.max(0, Math.min(wallLen(R0, wall) - dm.W, Math.round(along))) : Math.round(along), y };
  } else {
    const rot = it.wall === 'free' ? ((it.rot || 0) % 360 + 360) % 360 : WALL_ROT[it.wall];
    const sw = rot % 180 ? dm.D : dm.W, sd = rot % 180 ? dm.W : dm.D;
    const fit = (v, s, L) => { let c = st(v); if (snap) { if (Math.abs(c - s / 2) < 40) c = s / 2; if (Math.abs(c - (L - s / 2)) < 40) c = L - s / 2; } return collide ? Math.max(s / 2, Math.min(L - s / 2, c)) : c; };
    res = { wall: 'free', cx: fit(x, sw, RW), cz: fit(z, sd, RD), rot, y };
  }
  if (!collide) return res;
  // столкновения: выталкиваем по самой короткой оси (у стенных — только вдоль стены и по высоте)
  const others = R0.items.filter((o) => o !== it && o.id !== it.id).map((o) => itemBox(R0, o));
  for (let k = 0; k < 12; k++) {
    const b = itemBox(R0, { ...it, ...res });
    const hit = others.find((o) => [0, 1, 2].every((a) => Math.min(b[a] + b[a + 3], o[a] + o[a + 3]) - Math.max(b[a], o[a]) > 1));
    if (!hit) return res;
    const opts = [];
    for (const a of res.wall === 'free' ? [0, 1, 2] : [{ b: 0, f: 0, l: 2, r: 2 }[res.wall], 1]) {
      opts.push({ a, d: hit[a] + hit[a + 3] - b[a] }, { a, d: hit[a] - (b[a] + b[a + 3]) });
    }
    const ok = opts.filter((o) => {
      if (o.a === 1) return res.y + o.d >= 0 && res.y + o.d + dm.H <= RH + 0.5;
      const lo = b[o.a] + o.d, L = o.a === 0 ? RW : RD;
      return lo >= -0.5 && lo + b[o.a + 3] <= L + 0.5;
    }).sort((p, q) => Math.abs(p.d) - Math.abs(q.d));
    if (!ok.length) return null;
    const { a, d } = ok[0];
    if (a === 1) res.y += d;
    else if (res.wall === 'free') { if (a === 0) res.cx += d; else res.cz += d; }
    else res.u += { b: d, f: -d, l: -d, r: d }[res.wall];
  }
  return null;
}
