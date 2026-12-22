// Помещение: комната со стенами, окнами и дверями, в ней — модули (наши изделия) и техника / чужая мебель.
// Чистые функции без DOM: описание помещения → детали всех модулей в координатах комнаты, столешница, проверки.
//
// Комната — прямоугольник W × D × H (мм) или контур с любыми углами (walls.js). Начало координат — задний левый угол на полу.
// x — слева направо вдоль задней стены, y — вверх, z — от задней стены к передней.
// Стены: b — задняя, l — левая, r — правая, f — передняя. Позиция на стене u — от ЛЕВОГО края стены,
// если стоять к ней лицом. Модуль стоит спиной к стене; его ось x идёт вдоль стены слева направо.
// Свободно стоящие (остров, кровать, диван): wall 'free', центр cx, cz и поворот rot (0/90/180/270).

import { PRODUCTS, newProduct, newId, DECORS, BRAND_DECORS, migrate } from './model.js';
import { openings, solve } from './layout.js';
import { build, decorInfo, summarize, overlap as boxHit, applyShape } from './rules.js';
import { armDepth, cornerOf, cornerTop, frontLine, mirrorPts, twoWalls } from './corner.js';
import { connectors } from './kitchen.js';
import { inheritSet, kitOf } from './roomset.js';
import { assetById, assetY } from './packs.js';
import { thingOf, thingOpen } from './things.js';
import { check } from './checks.js';
import { blockOf, movers } from './swing.js';
import { clampIn, isPoly, isRight, linkOf, outline, outside, quadGap, quadsHit, slideOut, spanIn, toWall, wallIds, wallLen, wallOf, wallOrder, wallTitle, wallsIn } from './walls.js';
import { checkMarks, colName, colQuad, nicheOf } from './wallmarks.js';
export { wallIds, wallLen, wallOf };

const R = Math.round;

// ---------- Техника и чужая мебель: просто габаритные коробки (в раскрой не идут) ----------
// front: true — встраиваемая, нужен свой фасад (идёт в раскрой как «Фасад …»).
export const APPLIANCES = {
  // open: что открывается — flap (вниз, мм вперёд), swing (дверь в сторону)
  fridge: { open: 'swing', name: 'Холодильник', W: 600, H: 1850, D: 650, color: '#e9ecef', level: 'floor', cat: 'Техника' },
  fridgeBig: { name: 'Холодильник side-by-side', W: 910, H: 1780, D: 720, color: '#c9ccd1', level: 'floor', cat: 'Техника' },
  dishwasher45: { open: 680, name: 'Посудомойка 45 (встраиваемая)', W: 450, H: 815, D: 560, color: '#d7dade', level: 'floor', front: true, cat: 'Техника' },
  dishwasher60: { open: 680, name: 'Посудомойка 60 (встраиваемая)', W: 600, H: 815, D: 560, color: '#d7dade', level: 'floor', front: true, cat: 'Техника' },
  stove: { open: 450, name: 'Плита отдельностоящая', W: 600, H: 850, D: 600, color: '#d2d5d9', level: 'floor', cat: 'Техника' },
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
      base('ovenBase', { name: 'Под духовку', W: 600, oven: true, hob: true }), base('kitchenCorner', { name: 'Угловой' }), base('kitchenCornerDiag', { name: 'Угловой диагональный' }), base('kitchenCornerBlind', { name: 'Угловой глухой' }), base('kitchenEndSkew', { name: 'Торцевой скошенный' }),
      base('kitchenDrawerDoor', { name: 'Ящик и дверь', W: 600 }), base('kitchen4', { name: '4 ящика', W: 500 }), base('kitchenWide', { name: 'Широкая с ящиками', W: 1000 }), base('kitchenEnd', { name: 'Торцевая открытая', W: 300 })],
    'Пеналы и техника': [base('kitchenPencil', { name: 'Пенал', W: 600 }), base('fridgeTall', { name: 'Пенал под холодильник', W: 600 }), base('ovenTall', { name: 'Пенал под духовку и СВЧ', W: 600 }), base('pantryInner', { name: 'Пенал с внутр. ящиками', W: 600 }), appl('fridge'), appl('dishwasher45'), appl('dishwasher60'), appl('stove'), appl('washer')],
    'Верхние модули': [upper('wall', { name: 'Навесной', W: 600, sec: 1 }), upper('wall', { name: 'Навесной 2 дверцы', W: 800 }), upper('wallLift', { name: 'Навесной, подъёмная дверь', W: 800 }), upper('wallCorner', { name: 'Навесной угловой' }), upper('wallCornerDiag', { name: 'Навесной угловой диагональный' }), upper('wallOpen', { name: 'Открытая полка', W: 600 }), upper('wallGlass', { name: 'Со стеклом', W: 800 }), upper('wallDryer', { name: 'С сушкой для посуды', W: 800 }), upper('wallLift2', { name: 'Два подъёмных фасада', W: 800 }), upper('wallOpenBottom', { name: 'С нишей снизу', W: 600 }), appl('hood')],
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
// Изделия второй части каталога (catalog.js) — отдельными группами в подходящих помещениях
const MORE = {
  kitchen: { 'Ещё нижние': 'kbDrawer2doors kb2drawer2door kbInner kbBasket kbCutlery kbWide3 kbSinkDrawer kbSinkWaste kbHob900 kbWasher kbWasherDoor kbWine kbOpen kbTrays kbShallow', 'Ещё верхние и пеналы': 'kwHigh kwTop kwTwoTier kwMicro kwLedBottom kwOpenLong kwWine kwPlate kwAluLift kt400 kt300 ktDrawers ktOvenDoor ktCoffee ktBar ktUtility', 'Столы и острова': 'tbRound tbPill tbSoft tbBook tbBarWall islandDrawers islandBar cartKitchen' },
  living: { 'Тумбы и стенки': 'tv3drawer tvFluted tvStep tvWall3 livingWall livingShelf fireplace barTall vinyl sideReeded windowSeat radScreen', 'Стеллажи и полки': 'rackAsym rackLed rackDoorsMix cubes2x4 cubes5x5 stairRack zigzagRack wineRack shelfPicture shelfLong pnDivider pnScreen', 'Столики': 'tbCoffeeRound tbCoffeeShelf tbCoffeePill tbC tbNest tbSideRound tbConsoleHalf' },
  bedroom: { 'Кровати': 'bed90 bed120 bed140 bed160p bed180 bed160box bedHigh bedLow dayBed bedDrawers', 'Комоды и столики': 'chest6 chest7 chestFluted chestNiche vanity1 vanityTall bedside3 bedsideShelf bedBench', 'Ещё шкафы': 'w2drawers w4door wOpenEnd wFluted wAlu wVanity wBedBridge coupeMirror wCornerL' },
  hall: { 'Вешалки и скамьи': 'hallPanel hallPanelSeat hallPlanks hallHooks hallRack benchShelf benchBack', 'Ещё для прихожей': 'hallBench hallNarrow hallOpenShoes shoeSlim shoeTall shoeBench hallConsole umbrella' },
  kids: { 'Кровати': 'kidBed kidBunk kidLoft kidLoftLow', 'Игрушки и книги': 'kidToyBox kidToyDrawers kidFrontBooks kidStairs kidTable kidTableRound kidWard2 kidDesk kidDeskShelves cubes2x2' },
  office: { 'Столы': 'deskR desk2 deskHutch deskSteel deskCornerL deskCornerR ofConf ofRound', 'Ещё для кабинета': 'ofTall2 ofGlass ofLocker ofPrinter ofMobile ofFiles ofCoffee ofMail pnDivider' },
  dressing: { 'Ещё секции': 'walkDouble walkTrousers walkBasket walkSmall walkBags walkMirror walkLed walkVanity', 'Острова': 'walkIslandGlass walkIslandShoes' },
  dining: { 'Столы': 'tbRound tbOval tbPill tbSoft tbSteel tbCross tbLong', 'Буфеты': 'sideShaker sideReeded sideTall barTall wineRack high2' },
  bath: { 'Ещё для ванной': 'baOpenLow baSideDrawers baReeded baSmall baMirrorLed baMirrorOne baPencilWall baPencilOpen baTowels baBench baWasher2' },
  laundry: { 'Хозяйство': 'utBroom utLaundry utPantry utTools utRecycle utLaundryBox kbWasher baWasher2' },
  balcony: { 'Ещё для балкона': 'utBalcony utBalconyLow utPlanter utPots utPlantStair benchShelf' },
};
// строка каталога помещения для любого изделия
export const rowOf = (k) => { const P = PRODUCTS[k]; return { k, level: P.free ? 'free' : P.rules?.base === 'none' ? 'wall' : 'floor', ...(P.sink ? { sink: true } : {}), ...(P.hob ? { hob: true } : {}) }; };
for (const [t, gs] of Object.entries(MORE)) for (const [g, ks] of Object.entries(gs)) ROOM_TYPES[t].catalog[g] = ks.split(' ').map(rowOf);

export const WALLS = { b: 'Задняя стена', l: 'Левая стена', r: 'Правая стена', f: 'Передняя стена' };
export const OPENINGS = { window: 'Окно', door: 'Дверь', arch: 'Проём', niche: 'Ниша' };
export const wallName = (R0, w) => wallTitle(R0, w, WALLS);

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
    openings: [], items: [], cols: [], marks: [], cur: null,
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
  for (const k of ['cols', 'marks']) out[k] = Array.isArray(out[k]) ? out[k] : [];
  if (out.room.pts && !(Array.isArray(out.room.pts) && out.room.pts.length >= 3)) delete out.room.pts;
  out.items.forEach((it) => { if (it.m) it.m = migrate(it.m); });
  return out;
}

// Габариты элемента (модуль — по его модели, техника — свои).
export const dimsOf = (it) => (it.m ? { W: it.m.W, H: it.m.H, D: it.m.D } : { W: it.W, H: it.H, D: it.D });
export const itemName = (it) => it.name || (it.m ? it.m.name : it.thing ? thingOf(it.thing)?.n : APPLIANCES[it.a]?.name) || 'Элемент';
// ---------- Вещи из 3D-библиотеки: как ведут себя в комнате ----------
// лежит или висит плоско (ковёр, штора): ни с чем не сталкивается
export const isFlat = (it) => !!thingOf(it.thing)?.flat;
const catOf = (it) => (it.thing ? thingOf(it.thing)?.c : it.asset ? assetById(it.asset)?.cat : it.a === 'chair' ? 'Стулья' : '') || '';
const isSeat = (it) => /^Стул/.test(catOf(it)), isTable = (it) => /^Стол/.test(catOf(it));
// стул задвигают под стол, ковёр лежит под всем
export const passes = (a, b) => isFlat(a) || isFlat(b) || (isSeat(a) && isTable(b)) || (isTable(a) && isSeat(b));
const isHood = (it) => it.a === 'hood' || (/^hood/.test(it.thing || '') && it.wall !== 'free');
// лёгкая вещь: отодвинули и открыли дверь
const light = (it) => (it.thing ? !thingOf(it.thing)?.solid : !!it.asset || MOVABLE.has(it.a));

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
  } else if (c.thing && thingOf(c.thing)) {
    // вещь из 3D-библиотеки: размеры и цвета частей — свои, форма строится программой
    const t = thingOf(c.thing), place = t.p, onWall = place === 'wall' || t.wall;
    Object.assign(it, { thing: c.thing, W: Math.round(c.W) || t.s[0], H: Math.round(c.H) || t.s[1], D: Math.round(c.D) || t.s[2], place, level: place === 'wall' ? 'wall' : 'floor', wall: onWall ? 'b' : 'free', name: c.name && c.name !== t.n ? c.name : null });
    if (c.c && Object.keys(c.c).length) it.c = { ...c.c };
    it.y = place === 'wall' ? Math.max(0, Math.min(R0.room.H - it.H, t.y ?? assetY('wall', it.H, R0.room.H))) : assetY(place, it.H, R0.room.H);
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
    if (kit && it.level === 'floor' && it.wall !== 'free' && P.rules?.top === 'countertop' && (!P.ext || /^Кухня/.test(P.cat))) {
      m.rules.top = 'panel';
      m.H = kitOf(R0).baseH - R0.worktop.T;
      it.underTop = true;
    }
    if (kit && it.level === 'floor' && c.k === 'kitchenPencil') m.H = Math.min(R0.room.H - 300, 2100);
    if (it.level === 'wall') it.y = c.y ?? (P.y != null ? Math.max(0, Math.min(P.y, R0.room.H - m.H)) : null) ?? (R0.roomType === 'kitchen' ? kitOf(R0).upperY : 1400);
    it.m = m;
    inheritSet(R0, it);
  }
  for (const f of ['sink', 'hob', 'oven', 'corner']) if (c[f]) it[f] = true;
  if (it.wall === 'free') { it.cx = R0.room.W / 2; it.cz = R0.room.D / 2; it.rot = R0.roomType === 'kitchen' && it.m ? 180 : 0; }
  return it;
}

// ---------- Геометрия ----------
// Положение элемента: начало его системы координат в комнате (O) и поворот r (0, 90, 180, 270).
export function placeOf(R0, it) {
  const { W, D } = dimsOf(it), { W: RW, D: RD } = R0.room, u = it.u || 0, y = it.y || 0;
  if (it.wall === 'free') {
    const r = ((it.rot || 0) % 360 + 360) % 360, cx = it.cx ?? RW / 2, cz = it.cz ?? RD / 2;
    // центр коробки в комнате = (cx, cz): начало ставим так, чтобы центр совпал
    const c = xf([W / 2, 0, D / 2], [0, 0, 0], r);
    return { O: [cx - c[0], y, cz - c[2]], r };
  }
  const w = wallOf(R0, it.wall), back = nicheOf(R0, it)?.d || 0; // модуль в нише стоит глубже стены
  return { O: [w.a[0] + w.t[0] * u - w.n[0] * back, y, w.a[1] + w.t[1] * u - w.n[1] * back], r: w.r };
}
// точка элемента → комната
export function xf([x, y, z], O, r) {
  if (r === 90) return [O[0] + z, O[1] + y, O[2] - x];
  if (r === 180) return [O[0] - x, O[1] + y, O[2] - z];
  if (r === 270) return [O[0] - z, O[1] + y, O[2] + x];
  if (!r) return [O[0] + x, O[1] + y, O[2] + z];
  const a = (r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [O[0] + c * x + s * z, O[1] + y, O[2] - s * x + c * z];
}
// коробка [x,y,z,w,h,d] элемента → коробка в комнате; у стоящих под углом .q — настоящий четырёхугольник на плане
export function xfBox(b, O, r) {
  const at = (x, y, z) => xf([x, y, z], O, r), P = [at(b[0], b[1], b[2]), at(b[0] + b[3], b[1] + b[4], b[2]), at(b[0] + b[3], b[1], b[2] + b[5]), at(b[0], b[1], b[2] + b[5])];
  const lo = [0, 1, 2].map((i) => Math.min(...P.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...P.map((p) => p[i])));
  const out = [lo[0], lo[1], lo[2], hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  if (r % 90) out.q = P.map((p) => [p[0], p[2]]);
  return out;
}
// деталь в комнате: коробка по осям комнаты, а если стоит под углом — ещё и своё место (at), по нему её рисуют
const seat = (b, pl) => ({ box: xfBox(b, pl.O, pl.r), ...(pl.r % 90 ? { at: { O: pl.O, r: pl.r, box: b } } : {}) });
export const quadOf = (b) => b.q || [[b[0], b[2]], [b[0] + b[3], b[2]], [b[0] + b[3], b[2] + b[5]], [b[0], b[2] + b[5]]];
// пересечение коробок: стоящие под углом — по настоящему контуру
export const overlap = (a, b, eps = 0.6) => boxHit(a, b, eps) && (!(a.q || b.q) || quadsHit(quadOf(a), quadOf(b), eps));
// колонны и короба комнаты как коробки: { id, fix:true, c, box }
export const fixedOf = (R0) => (R0.cols || []).map((c) => { const y = c.y || 0, h = c.h || Math.max(1, R0.room.H - y), q = colQuad(c), r = ((c.rot || 0) % 180 + 180) % 180, X = q.map((p) => p[0]), Z = q.map((p) => p[1]), box = [Math.min(...X), y, Math.min(...Z), Math.max(...X) - Math.min(...X), h, Math.max(...Z) - Math.min(...Z)]; if (r % 90) box.q = q; return { id: c.id, fix: true, c, box }; });
export const itemBox = (R0, it) => { const { W, H, D } = dimsOf(it), p = placeOf(R0, it); return xfBox([0, 0, 0, W, H, D], p.O, p.r); };

// Отрезок стены, который занимает элемент [u0, u1] (для свободных — null).
export const spanOf = (it) => (it.wall === 'free' ? null : [it.u || 0, (it.u || 0) + dimsOf(it).W]);

// ---------- Угловые модули ----------
// Угол комнаты на конце стены: end 0 = левый край (u = 0), 1 = правый (u = длина стены) → [соседняя стена, её конец]
// угол годится для угловых модулей и общей столешницы, только если он прямой
export const cornerLink = (R0, wall, end) => { const [w, e, deg] = linkOf(R0, wall, end); return { w, e, deg, right: isRight(deg) }; };
export const isCorner = (it) => it?.m?.type === 'corner' && cornerOf(it.m).k !== 'end';
export const isTwoWalls = (it) => !!it?.m && twoWalls(it.m);
// В каком углу стоит элемент: { end, wall — соседняя стена, u0, u1 — сколько он на ней занимает } или null
export function cornerAt(R0, it) {
  if (!isCorner(it) || it.wall === 'free') return null;
  const L = wallLen(R0, it.wall), [u0, u1] = spanOf(it), end = u0 < 5 ? 0 : u1 > L - 5 ? 1 : -1;
  if (end < 0) return null;
  const { w, e, right } = cornerLink(R0, it.wall, end), NL = wallLen(R0, w), D = dimsOf(it).D; if (!right) return null;
  return { end, wall: w, at: e, u0: e ? NL - D : 0, u1: e ? NL : D };
}
// Сторона углового модуля — по углу, в котором он стоит; у торцевого глубокая сторона — к соседу
export function fitCorners(R0) {
  for (const it of R0.items) {
    if (it.m?.type !== 'corner' || it.wall === 'free') continue;
    const c = cornerAt(R0, it); let side = c && (c.end ? 'r' : 'l');
    if (!isCorner(it)) {
      const [u0, u1] = spanOf(it), nb = (f) => R0.items.some((o) => o !== it && o.wall === it.wall && o.level === it.level && f(spanOf(o)));
      side = nb(([, b]) => Math.abs(b - u0) <= 5) ? 'l' : nb(([a]) => Math.abs(a - u1) <= 5) ? 'r' : null;
    }
    if (side && it.m.corner.side !== side) it.m.corner = { ...it.m.corner, side };
  }
}
// Настоящие прямоугольники на плане: Г-образный модуль не занимает вырез
export function solidBoxes(R0, it) {
  // отступ секции от стены (короб, труба): место за ней свободно
  if (it.m?.type === 'cabinet' && it.wall !== 'free' && it.m.sections?.some((s) => s.step > 0)) {
    const { W, H, D } = dimsOf(it), p = placeOf(R0, it);
    return stepBands(it.m).map(({ x0, x1, st }) => xfBox([x0, 0, st, x1 - x0, H, D - st], p.O, p.r));
  }
  if (!isTwoWalls(it) || cornerOf(it.m).k !== 'L') return [itemBox(R0, it)];
  const { W, H, D } = dimsOf(it), C = cornerOf(it.m), p = placeOf(R0, it), r = C.side === 'r';
  return [[0, 0, 0, W, H, C.d], [r ? W - C.d : 0, 0, C.d, C.d, H, D - C.d]].map((b) => xfBox(b, p.O, p.r));
}
// секции с отступом сзади: где по ширине какой отступ (граница — у перегородки, как в rules.js)
function stepBands(m) {
  const O = openings(m).filter((o) => !o.depth), S = m.sections, st = (i) => S[i].step || 0, x = [];
  S.forEach((s, i) => { const o = O.find((q) => q.si === i), p = O.find((q) => q.si === i - 1); x.push(!i ? 0 : !o || !p ? (m.W * i) / S.length : st(i) > st(i - 1) ? o.x0 : p.x1); });
  return S.map((s, i) => ({ x0: x[i], x1: i < S.length - 1 ? x[i + 1] : m.W, st: st(i) }));
}
// Какой отступ секций спасает модуль от короба у стены → { secs, step } или null
function stepFor(R0, it, box) {
  const m = it.m; if (m?.type !== 'cabinet' || it.wall === 'free' || nicheOf(R0, it) || m.rules.backMode === 'groove') return null;
  const w = wallOf(R0, it.wall), vs = quadOf(box).map((p) => toWall(w, ...p)[1]); if (Math.min(...vs) > 60) return null;
  const step = Math.ceil((Math.max(...vs) + 5) / 5) * 5; if (step > m.D - 150) return null;
  const iv = spanIn(w, quadOf(box), 0, m.D); if (!iv) return null;
  const u = it.u || 0, secs = stepBands({ ...m, sections: m.sections.map((s) => ({ ...s, step: 0 })) }).map((b, i) => [b, i]).filter(([b]) => b.x1 > iv[0] - u + 0.5 && b.x0 < iv[1] - u - 0.5).map(([, i]) => i);
  const t = { ...it, m: { ...m, sections: m.sections.map((s, i) => (secs.includes(i) ? { ...s, step: Math.max(step, s.step || 0) } : s)) } };
  return secs.length && !boxesHit(solidBoxes(R0, t), [box], 2) ? { secs, step } : null;
}
// Поставить изделие в нишу; fit — подогнать размеры (зазор по 10 мм с боков и сверху)
export function intoNiche(R0, it, id, { fit = false } = {}) {
  const o = R0.openings.find((x) => x.id === id && x.kind === 'niche'); if (!o || !it) return false;
  if (fit && it.m) { it.m.W = R(o.w - 20); if (it.m.H > o.h - 10) it.m.H = R(o.h - 20); }
  const d = dimsOf(it); if (d.W > o.w || d.H > o.h) return false;
  Object.assign(it, { wall: o.wall, niche: o.id, u: R(o.u + (o.w - d.W) / 2), y: it.level === 'wall' ? R((o.y || 0) + (o.h - d.H) / 2) : o.y || 0 });
  return true;
}
export const boxesHit = (A, B, tol) => A.some((a) => B.some((b) => overlap(a, b, tol)));
const FILLER = 50; // планка между глухим угловым и боковым рядом: чтобы двери и ящики не цепляли ручки
// Угловой модуль у стены: только в углу и только если обе стены у угла свободны
function cornerSpot(R0, it, wall) {
  const L = wallLen(R0, wall), W = dimsOf(it).W, others = [...R0.items.filter((o) => o !== it && o.id !== it.id).map((o) => solidBoxes(R0, o)), ...fixedOf(R0).map((o) => [o.box])];
  for (const u of [0, L - W]) {
    if (u < 0) continue;
    const t = { ...it, wall, u }, c = cornerAt(R0, t); if (!c) continue;
    const box = solidBoxes(R0, { ...t, m: { ...it.m, corner: { ...it.m.corner, side: c.end ? 'r' : 'l' } } }), y0 = it.y || 0, y1 = y0 + dimsOf(it).H;
    if (others.some((o) => boxesHit(box, o, 1))) continue;
    const hit = (o, w, a, b) => o.wall === w && o.kind !== 'niche' && !(o.kind === 'window' && !(o.y < y1 && o.y + o.h > y0)) && o.u < b - 1 && o.u + o.w > a + 1;
    if (R0.openings.some((o) => hit(o, wall, u, u + W) || hit(o, c.wall, c.u0, c.u1))) continue;
    return { wall, u };
  }
  return null;
}

// Что занято вдоль стены для этого элемента: все другие элементы, которые попадают
// в полосу глубиной с элемент у этой стены и пересекаются с ним по высоте (углы тоже),
// и проёмы (окно мешает, только если элемент до него достаёт).
export function blockedOn(R0, it, wall) {
  const dm = dimsOf(it), y0 = it.y || 0, y1 = y0 + dm.H, w0 = wallOf(R0, wall), back = nicheOf(R0, { ...it, wall })?.d || 0, v0 = -back, v1 = dm.D - back;
  const out = [], need0 = R0.roomType === 'kitchen' ? 900 : 700;
  const perp = [0, 1].map((e) => cornerLink(R0, wall, e)).filter((c) => c.deg < 100).map((c) => c.w);
  const put = (b, item = true) => { if (b[1] >= y1 - 1 || b[1] + b[4] <= y0 + 1) return; const iv = spanIn(w0, quadOf(b), v0, v1); if (iv) out.push({ a: iv[0], b: iv[1], item }); };
  for (const x of R0.items) {
    if (x === it || x.id === it.id || isFlat(it) || isFlat(x)) continue;
    // нижний модуль соседней стены: перед ним нужен проход — не ставим туда
    if (perp.includes(x.wall) && x.level !== 'wall' && !(it.level === 'wall' && x.level !== 'wall') && !isTwoWalls(x)) {
      const d = dimsOf(x), p = placeOf(R0, x), need = cornerAt(R0, x) ? 18 + FILLER : need0; // за глухим угловым — только планка
      put(xfBox([0, 0, 0, d.W, d.H, d.D + need], p.O, p.r));
    } else put(itemBox(R0, x));
  }
  for (const c of fixedOf(R0)) put(c.box, false);
  if (!back) for (const [a, b] of wallsIn(R0, wall, dm.D)) out.push({ a, b, item: false }); // острый угол, выступ другой стены
  for (const o of R0.openings) {
    if (o.wall !== wall || o.kind === 'niche') continue;
    if (o.kind === 'window' && !(o.y < y1 && o.y + o.h > y0)) continue;
    out.push({ a: o.u, b: o.u + o.w, item: false });
  }
  return out.sort((p, q) => p.a - q.a);
}

// Лучшее место на стене: в свободном промежутке, вплотную к уже стоящему элементу
// (продолжаем ряд); если ряда нет — с левого края. null, если не помещается.
export function spotOn(R0, it, wall) {
  if (isCorner(it)) return cornerSpot(R0, it, wall);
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
  // шторы и жалюзи — на окно, размером по окну
  if (isFlat(it) && it.wall !== 'free' && /^(curtain|tulle|blind)/.test(it.thing)) {
    const on = (o) => R0.items.some((x) => x.wall === o.wall && x.thing === it.thing && Math.abs((x.u || 0) + x.W / 2 - o.u - o.w / 2) < 60), ws = R0.openings.filter((o) => o.kind === 'window' && !on(o)), o = ws.find((q) => q.wall === wall) || ws[0];
    if (o) {
      const L = wallLen(R0, o.wall), bl = /^blind/.test(it.thing);
      it.W = Math.min(L, Math.round(bl ? o.w : o.w + (it.thing === 'curtainOne' ? 0 : 600)));
      if (bl) { it.H = o.h; it.y = o.y; } else { it.H = R0.room.H - 40; it.y = 0; }
      it.wall = o.wall; it.u = Math.max(0, Math.min(L - it.W, Math.round(o.u + o.w / 2 - it.W / 2)));
      R0.items.push(it); R0.cur = it.id; return { it, fits: true };
    }
  }
  // вещь «на столе»: на стол, тумбу или столешницу, где есть место; негде — на пол
  if (it.place === 'top') { fits = topSpot(R0, it); R0.items.push(it); R0.cur = it.id; return { it, fits }; }
  // вытяжка — над варочной, если над ней свободно
  if (isHood(it)) {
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
// верх, на который можно поставить вещь: [коробка верха…] — столы, комоды, нижние модули со столешницей
function topSpot(R0, it) {
  const b0 = itemBox(R0, it), w = b0[3], d = b0[5], boxes = [...R0.items.filter((x) => !isFlat(x)).map((x) => itemBox(R0, x)), ...fixedOf(R0).map((x) => x.box)], tops = [];
  for (const x of R0.items) {
    if (x.place === 'top' || x.place === 'ceiling' || isFlat(x) || isSeat(x) || x.sink || x.hob) continue;
    const t = x.thing ? thingOf(x.thing) : null, b = itemBox(R0, x), top = b[1] + b[4];
    if (!(x.m || isTable(x) || (t && /^(Столы|Кабинет|Климат и камины|Прихожая|Детская|Бытовая техника)$/.test(t.c) && !/^(rackDry|fanStand|umbrella|bin|easel|bear|rockHorse|purifier|vacuum|iron)$/.test(x.thing))) || top < 250 || top > 1300) continue;
    tops.push({ b, y: top + (x.underTop && R0.worktop.on ? R0.worktop.T : 0), id: x.id });
  }
  tops.sort((a, b) => (b.id === R0.cur) - (a.id === R0.cur)); // сначала — вещь, которую только что поставили или выбрали
  for (const { b, y } of tops) for (const e of [20, -40]) { // −40: вещь чуть шире узкого верха не свисает заметно
    if (b[3] < w + 2 * e || b[5] < d + 2 * e) continue;
    const xs = [], cx = b[0] + b[3] / 2, cz = b[2] + b[5] / 2, hx = Math.max(0, b[3] / 2 - w / 2 - 20); for (let k = 0; k <= hx; k += 40) xs.push(cx + k, ...(k ? [cx - k] : []));
    for (const x of xs) if (!boxes.some((o) => o[1] + o[4] > y + 1 && o[1] < y + it.H - 1 && o[0] < x + w / 2 && o[0] + o[3] > x - w / 2 && o[2] < cz + d / 2 && o[2] + o[5] > cz - d / 2)) { Object.assign(it, { wall: 'free', cx: Math.round(x), cz: Math.round(cz), y: Math.round(y) }); return true; }
  }
  it.y = 0; return freeFloorSpot(R0, it);
}
// свободно стоящий предмет: ближайшее к центру место, где он ни с чем не пересекается (шаг 50 мм, 50 мм от стен)
function freeFloorSpot(R0, it) {
  const { W: RW, D: RD } = R0.room, others = isFlat(it) ? [] : [...R0.items.filter((x) => !passes(x, it)).map((x) => itemBox(R0, x)), ...fixedOf(R0).map((x) => x.box)], poly = isPoly(R0);
  const hit = (b) => (poly && outside(R0, quadOf(b))) || others.some((o) => b[0] < o[0] + o[3] - 1 && o[0] < b[0] + b[3] - 1 && b[1] < o[1] + o[4] - 1 && o[1] < b[1] + b[4] - 1 && b[2] < o[2] + o[5] - 1 && o[2] < b[2] + b[5] - 1);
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

// Антресоль на выбранный шкаф: та же ширина, глубина, деление на секции и вид; высота — до потолка. Стяжки ставит connectors().
// null — ставить можно; иначе почему нельзя
export function stackWhy(R0, it) {
  if (it?.m?.type !== 'cabinet' || it.m.island || it.m.slope || it.niche) return 'Антресоль ставится на прямой шкаф с ровным верхом.';
  if (it.underTop || it.m.rules.top !== 'panel') return 'Сверху столешница или карниз — антресоль на них не ставят.';
  const top = (it.y || 0) + it.m.H, b = itemBox(R0, it); if (R0.room.H - top - 20 < 250) return 'До потолка меньше 270 мм — антресоль не поместится.';
  const up = [b[0] + 5, top + 5, b[2] + 5, b[3] - 10, 240, b[5] - 10]; if ([...R0.items.filter((x) => x !== it && !isFlat(x)).map((x) => itemBox(R0, x)), ...fixedOf(R0).map((x) => x.box)].some((o) => overlap(o, up, 0.6))) return 'Над шкафом уже что-то стоит.';
  return null;
}
export function stackOn(R0, id) {
  const it = R0.items.find((x) => x.id === id); if (!it || stackWhy(R0, it)) return null;
  const y = (it.y || 0) + it.m.H, m = newProduct('antresol', { W: it.m.W, H: Math.min(700, Math.floor((R0.room.H - y - 20) / 10) * 10), D: it.m.D, body: it.m.decor.body, front: it.m.decor.front });
  m.sections = it.m.sections.map((s) => { const q = JSON.parse(JSON.stringify(m.sections[0])); delete q.fixed; return { ...q, w: s.w, leaves: s.w > 620 ? 2 : 1, ...(s.stepF ? { stepF: s.stepF } : {}) }; });
  m.style = { ...it.m.style }; m.rules.t = it.m.rules.t; m.rules.tFront = it.m.rules.tFront; solve(m);
  const n = { id: newId('i'), name: null, wall: it.wall, u: it.u, y, level: 'wall', m, ...(it.wall === 'free' ? { cx: it.cx, cz: it.cz, rot: it.rot } : {}) };
  R0.items.push(n); R0.cur = n.id; return n;
}
// Стиль всех модулей помещения (R.style {front, handle, handleColor}): ручки — всем; вид фасада — кроме модулей,
// у которых он задан в каталоге (витрина, навесной со стеклом).
export function applyRoomStyle(m, st) {
  if (!m?.style || (m.type !== 'cabinet' && m.type !== 'corner')) return m;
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
  const rr = R0.rules, own = new Map();
  fitCorners(R0);
  for (const it of R0.items) {
    const pl = placeOf(R0, it);
    if (it.m) {
      const m = it.m;
      m.rules.sheetL = rr.sheetL; m.rules.sheetW = rr.sheetW;
      const lw = solve(m);
      const b = build(m);
      const entry = { it, m, built: b, ...pl, box: itemBox(R0, it), layoutWarnings: lw };
      items.push(entry);
      own.set(it.id, () => { for (const p of b.parts) parts.push({ ...p, id: `${it.id}:${p.key}`, key: `${it.id}:${p.key}`, key0: p.key, item: it.id, box: xfBox(p.box, pl.O, pl.r), ...(pl.r ? { at: { O: pl.O, r: pl.r, box: p.box } } : {}), module: itemName(it) }); });
      for (const [k, v] of Object.entries(b.hardware)) hw(k, v);
    } else {
      items.push({ it, ...pl, box: itemBox(R0, it) });
      const A = APPLIANCES[it.a];
      if (A?.front) {
        // фасад встраиваемой посудомойки: от верха цоколя до столешницы
        const ph = R0.plinth.on ? R0.plinth.h : 0;
        // верх фасада — на одной линии с соседними модулями
        const y0 = ph + 1.5, h = (R0.worktop.on ? kitOf(R0).baseH - R0.worktop.T : it.H) - 1.5 - y0, w = it.W - 3;
        const dec = decorInfo(R0.decor.front) || decorInfo('white');
        const key = `${it.id}:front`;
        parts.push({ id: key, key, key0: 'front', item: it.id, module: itemName(it), name: 'Фасад встраиваемой техники', group: 'Фасады', mat: 'front', L: h, Wd: w, T: 18, edges: [rr.edgeVisible, rr.edgeVisible, rr.edgeVisible, rr.edgeVisible], ...seat([1.5, y0, it.D, w, h, 18], pl), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || null });
        hw('Крепёж фасада посудомойки (комплект)', 1);
      }
    }
  }
  connectors(items, hw); // стяжки между соседними модулями: отверстия — до того, как детали скопированы в помещение
  for (const e of items) own.get(e.it.id)?.();
  if (R0.worktop.on) worktops(R0, items, parts, hw);
  if (R0.plinth.on) plinths(R0, items, parts, hw);
  fillers(R0, items, parts);
  const W = R0.room.W, H = R0.room.H, D = R0.room.D;
  const summary = summarize({ W, H, D, sections: [] }, parts);
  summary.modules = items.filter((e) => e.m).length;
  summary.appliances = items.filter((e) => !e.m).length;
  return { items, parts, hardware, warnings, extras: [], summary };
}

// Ряды нижних модулей под общей столешницей: по стене, вплотную (зазор до 5 мм).
// list: { e, u0, u1, D } — угловой модуль входит в ряды обеих стен; диагональный — отдельный кусок столешницы.
const isDiag = (it) => isTwoWalls(it) && cornerOf(it.m).k === 'diag';
function runs(R0, items) {
  const out = [];
  for (const w of wallOrder(R0)) {
    const row = [];
    for (const e of items) {
      if (e.it.wall === 'free' || nicheOf(R0, e.it) || !(e.it.underTop || (e.it.a && APPLIANCES[e.it.a]?.front)) || isDiag(e.it)) continue;
      const D = e.m ? armDepth({ ...e.m, D: e.m.D }) : e.it.D, c = isTwoWalls(e.it) && cornerAt(R0, e.it);
      if (e.it.wall === w) { let [u0, u1] = spanOf(e.it); const s = stripOf(R0, e.it); if (s) { if (s.side === 'l') u0 -= s.w; else u1 += s.w; } row.push({ e, u0, u1, D: isTwoWalls(e.it) ? D : dimsOf(e.it).D }); }
      if (c && c.wall === w) row.push({ e, u0: c.u0, u1: c.u1, D, ghost: true });
    }
    row.sort((a, b) => a.u0 - b.u0);
    let cur = null;
    for (const q of row) if (cur && q.u0 - cur.u1 <= 5) { cur.u1 = Math.max(cur.u1, q.u1); cur.list.push(q); } else { cur = { wall: w, u0: q.u0, u1: q.u1, list: [q] }; out.push(cur); }
  }
  return out;
}
const runDepth = (run) => Math.max(...run.list.map((q) => q.D));
const topDepth = (R0, run) => runDepth(run) + R0.worktop.over;
// ряд соседней стены, который доходит до угла на конце end этой стены (сквозной кусок — у задней и передней)
const meets = (R0, rs, wall, end) => { const { w, e, right } = cornerLink(R0, wall, end), L = wallLen(R0, w); return right && rs.find((r) => r.wall === w && (e ? r.u1 > L - 5 : r.u0 < 5)) || null; };
// у прямого угла один ряд идёт насквозь, другой к нему примыкает: насквозь — задняя и передняя, дальше по порядку стен
const yields = (R0, wall, end) => { const o = wallOrder(R0); return o.indexOf(wall) > o.indexOf(cornerLink(R0, wall, end).w); };
// угол не прямой: столешницы сходятся на «ус» по биссектрисе; ряды не достают до угла на столько, сколько отняли соседи
function miter(R0, rs, run, end) {
  const { w, e, deg, right } = cornerLink(R0, run.wall, end); if (right || deg > 179 || deg < 25) return null;
  const k = 1 / Math.tan((deg * Math.PI) / 360), D = topDepth(R0, run), L = wallLen(R0, run.wall), far = (r, E, len) => (E ? len - r.u1 : r.u0), n = rs.find((r) => r.wall === w && far(r, e, wallLen(R0, w)) < Math.max(D, topDepth(R0, r)) * k + 200);
  return n && far(run, end, L) < Math.max(D, topDepth(R0, n)) * k + 200 ? { k, deg, n } : null;
}
// Вырез под мойку или варочную: у модуля можно задать свой размер (it.cut), иначе типовой
export const CUT = { sink: { w: 560, h: 490 }, hob: { w: 560, h: 490 } };
export const cutOf = (it) => (it.sink || it.hob ? { ...CUT[it.sink ? 'sink' : 'hob'], ...(it.cut?.w > 0 ? { w: +it.cut.w } : {}), ...(it.cut?.h > 0 ? { h: +it.cut.h } : {}), typical: !(it.cut?.w > 0 && it.cut?.h > 0) } : null);
// Деталь по контуру в осях ряда → комната: контур, отверстия и кромка считаются тем же кодом, что у деталей модулей
function roomSlab(R0, o, pl) {
  const [w, h, d] = o.size, p = { id: o.key, key: o.key, key0: o.key, item: null, group: o.group, module: o.module, name: o.name, mat: o.mat, L: w, Wd: d, T: h, edges: o.edges || [0, 0, 0, 0], box: [0, 0, 0, w, h, d], form: o.form, auto: o.ops?.length ? o.ops : undefined };
  applyShape({ type: 'room', rules: R0.rules }, p, { warnings: [], hw: () => {} });
  delete p.form; delete p.auto;
  if (p.L < p.Wd && !p.outline) [p.L, p.Wd] = [p.Wd, p.L];
  const org = o.at || [0, 0, 0], B = xfBox([...org, w, h, d], pl.O, pl.r);
  if (p.face && pl.r) { const m = ([u, v]) => { const q = xf([org[0] + u, org[1], org[2] + v], pl.O, pl.r); return [q[0] - B[0], q[2] - B[2]]; }; p.face = { ...p.face, pts: p.face.pts.map(m), holes: p.face.holes.map((H) => H.map(m)), layers: [] }; }
  if (!p.face && pl.r % 90) p.at = { O: pl.O, r: pl.r, box: [...org, w, h, d] };
  p.box = B; p.note = [o.note, p.note].filter(Boolean).join('; ');
  return p;
}
function worktops(R0, items, parts, hw) {
  const wt = R0.worktop, top = kitOf(R0).baseH - wt.T, rs = runs(R0, items), ev = R0.rules.edgeVisible;
  const dec = decorInfo(R0.decor.top) || decorInfo('craft'), paint = { decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture };
  const joint = 'стык: прямой, на стяжках снизу';
  const add = (o, pl) => { const p = roomSlab(R0, { group: 'Столешница', module: 'Столешница', name: 'Столешница', mat: 'top', ...o }, pl); parts.push({ ...p, ...paint, cutouts: o.ops?.length || 0 }); return p; };
  rs.forEach((run, i) => {
    let { u0, u1 } = run;
    const L = wallLen(R0, run.wall), ends = [0, 1].map((e) => meets(R0, rs, run.wall, e)), side = [0, 1].map((e) => !!ends[e] && yields(R0, run.wall, e)), mit = [0, 1].map((e) => (ends[e] ? null : miter(R0, rs, run, e)));
    // боковые стены: место у задней и передней стены уже занято её столешницей; щель до неё закрываем
    for (const e of [0, 1]) if (side[e]) {
      const bd = topDepth(R0, ends[e]);
      if (e ? u1 > L - bd - 150 : u0 < bd + 150) { if (e) u1 = L - bd; else u0 = bd; }
    }
    if (mit[0]) u0 = 0; if (mit[1]) u1 = L;
    if (u1 - u0 < 50) return;
    const Dp = topDepth(R0, run), len = u1 - u0, notes = [];
    // торцевой скошенный модуль на краю ряда: столешница идёт по его скосу
    const skew = (e) => { const q = e ? run.list[run.list.length - 1] : run.list[0]; return q.e.m?.type === 'corner' && cornerOf(q.e.m).k === 'end' ? q.e.m : null; };
    let form = null; const a = skew(0), b = skew(1);
    if (a || b) {
      const pts = [[0, 0], [len, 0]], right = (m) => cornerTop(m, wt.over).filter(([x, z]) => z > 0.5 && !(x < 0.5));
      if (b) pts.push(...right(b).map(([x, z]) => [len - b.W + x, z])); else pts.push([len, Dp]);
      if (a) pts.push(...right(a).map(([x, z]) => [a.W - x, z]).reverse()); else pts.push([0, Dp]);
      form = { p: pts.map(([x, z], k) => { const q = pts[(k + 1) % pts.length]; return { x, y: Math.min(z, Dp), ...(z > 0.5 && q[1] > 0.5 ? { e: ev } : {}) }; }) };
    }
    if (mit[0] || mit[1]) {
      const m0 = mit[0] ? Dp * mit[0].k : 0, m1 = mit[1] ? Dp * mit[1].k : 0;
      form = { p: [{ x: 0, y: 0 }, { x: len, y: 0 }, { x: len - m1, y: Dp, e: ev }, { x: m0, y: Dp }] };
      for (const q of mit) if (q) notes.push(`стык на ус, угол ${R(q.deg)}°, на стяжках снизу`);
    }
    // колонна или короб в ряду: вырез по месту с зазором 5 мм
    const pl0 = placeOf(R0, { wall: run.wall, u: u0, y: 0, W: len, H: 0, D: Dp }), wl = wallOf(R0, run.wall), notch = [];
    for (const c of fixedOf(R0)) {
      if (c.box[1] > top + wt.T || c.box[1] + c.box[4] < top) continue;
      const iv = spanIn(wl, quadOf(c.box), 0, Dp); if (!iv || iv[1] < u0 || iv[0] > u1) continue;
      const vs = quadOf(c.box).map((p) => toWall(wl, ...p)[1]), x0 = Math.max(0, iv[0] - u0 - 5), x1 = Math.min(len, iv[1] - u0 + 5), z0 = Math.max(0, Math.min(...vs) - 5), z1 = Math.min(Dp, Math.max(...vs) + 5);
      if (z1 - z0 < 6 || x1 - x0 < 12) continue;
      notch.push({ id: `col-${c.id}`, t: 'rect', x: (x0 + x1) / 2, y: (z0 + z1) / 2, w: x1 - x0, h: z1 - z0, r: 0, note: 'вырез под колонну', edge: z0 < 6 && !form ? [x0, x1, z1] : null });
    }
    // вырез от стены — это контур, а не отверстие
    const bite = notch.filter((q) => q.edge && q.edge[0] > 1 && q.edge[1] < len - 1).sort((p, q) => p.x - q.x);
    if (bite.length && !form) form = { p: [{ x: 0, y: 0 }, ...bite.flatMap(({ edge: [a, b, z] }) => [{ x: a, y: 0 }, { x: a, y: z }, { x: b, y: z }, { x: b, y: 0 }]), { x: len, y: 0 }, { x: len, y: Dp, e: ev }, { x: 0, y: Dp }] };
    for (const q of notch) notes.push(`вырез под колонну ${R(q.w)}×${R(q.h)}, центр ${R(q.x)} от левого края`);
    const ops = notch.filter((q) => !bite.includes(q)).map(({ edge, ...q }) => q);
    ops.push(...run.list.filter((q) => !q.ghost && cutOf(q.e.it)).map((q) => {
      const c = cutOf(q.e.it), x = (q.u0 + q.u1) / 2 - u0;
      notes.push(`${q.e.it.sink ? 'мойка' : 'варочная'} ${R(c.w)}×${R(c.h)}, центр ${R(x)} от левого края${c.typical ? ' (типовой вырез — сверьте с паспортом)' : ''}`);
      return { id: `cut-${q.e.it.id}`, t: 'rect', x, y: Dp / 2, w: c.w, h: c.h, r: 10, note: q.e.it.sink ? 'вырез под мойку' : 'вырез под варочную' };
    }));
    const joins = ends.filter((r, e) => side[e] && (e ? u1 > L - topDepth(R0, r) - 1 : u0 < topDepth(R0, r) + 1)).length + mit.filter((q, e) => q && !yields(R0, run.wall, e)).length;
    if (side.some(Boolean) && joins) notes.push(joint);
    add({ key: `room:top-${run.wall}-${i}`, size: [len, wt.T, Dp], at: [0, top, 0], edges: form ? undefined : [ev, 0, 0, 0], form, ops, note: notes.join('; ') }, pl0);
    if (joins) hw('Стяжка для столешницы', 3 * joins);
    const open = [u0 > 5 && !side[0], u1 < L - 5 && !side[1]].filter(Boolean).length;
    hw('Планка торцевая для столешницы', open);
    hw('Плинтус столешницы, мм', R(len));
    if (wt.splash) {
      const sT = wt.splashT || 10, h = (wt.splashH || kitOf(R0).upperY - kitOf(R0).baseH), x0 = side[0] && u0 < topDepth(R0, ends[0]) + 1 ? sT : u0, x1 = side[1] && u1 > L - topDepth(R0, ends[1]) - 1 ? L - sT : u1;
      const pl = placeOf(R0, { wall: run.wall, u: x0, y: 0, W: x1 - x0, H: 0, D: sT }), key = `room:splash-${run.wall}-${i}`;
      parts.push({ id: key, key, key0: key, item: null, module: 'Столешница', name: 'Фартук', group: 'Столешница', mat: 'top', L: Math.max(x1 - x0, h), Wd: Math.min(x1 - x0, h), T: sT, edges: [0, 0, 0, 0], ...seat([0, kitOf(R0).baseH, 0, x1 - x0, h, sT], pl), ...paint });
    }
  });
  for (const e of items) {
    if (!e.it.underTop) continue;
    // диагональный угловой: свой кусок столешницы со срезом, соседние ряды примыкают к нему
    if (isDiag(e.it)) {
      const m = e.m, r = cornerOf(m).side === 'r', pts0 = cornerTop(m, wt.over), pts = r ? mirrorPts(pts0, m.W) : pts0, w = Math.max(...pts.map((q) => q[0])), d = Math.max(...pts.map((q) => q[1]));
      const [u0, u1] = spanOf(e.it), c = cornerAt(R0, e.it), next = (wall, u) => rs.some((q) => q.wall === wall && (Math.abs(q.u0 - u) <= 5 || Math.abs(q.u1 - u) <= 5));
      const nj = [next(e.it.wall, r ? u0 : u1), c && next(c.wall, c.at ? c.u0 : c.u1)].filter(Boolean).length;
      const cut = cutOf(e.it), F = frontLine(m), cx = (F.P1[0] + F.P2[0]) / 2 - F.n[0] * 300, cz = (F.P1[1] + F.P2[1]) / 2 - F.n[1] * 300;
      add({ key: `room:top-c-${e.it.id}`, size: [w, wt.T, d], at: [0, top, 0], form: { p: pts.map(([x, z], k) => { const q = pts[(k + 1) % pts.length], wallSide = (x < 0.5 && q[0] < 0.5) || (x > w - 0.5 && q[0] > w - 0.5) || (z < 0.5 && q[1] < 0.5) || (z > d - 0.5 && q[1] > d - 0.5); return { x, y: z, ...(wallSide ? {} : { e: ev }) }; }) },
        ops: cut ? [{ id: `cut-${e.it.id}`, t: 'rect', x: r ? m.W - cx : cx, y: cz, w: cut.w, h: cut.h, r: 10, rot: r ? -45 : 45, note: e.it.sink ? 'вырез под мойку' : 'вырез под варочную' }] : [], note: nj ? joint : '' }, placeOf(R0, e.it));
      if (nj) hw('Стяжка для столешницы', 3 * nj);
      hw('Плинтус столешницы, мм', R(m.W + m.D));
    }
    if (PRODUCTS[e.m.kind]?.vent && R0.plinth.on) hw('Решётка вентиляционная в цоколь', 1);
    if (e.it.sink) hw('Мойка врезная (вырез в столешнице)', 1);
    if (e.it.hob) hw('Варочная панель встраиваемая (вырез в столешнице)', 1);
  }
}
// Общий цоколь кухни: планка спереди по всему ряду (у модулей на ножках); в углу планки сходятся, а не идут до стены.
function plinths(R0, items, parts, hw) {
  const pl0 = R0.plinth, dec = decorInfo(R0.decor.body) || decorInfo('white'), rs = runs(R0, items), T = 16;
  const paint = { decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture };
  const add = (key, L, box, pl, o = {}) => {
    parts.push({ id: key, key, key0: key, item: null, module: 'Цоколь', name: 'Цоколь кухни', group: 'Корпус', mat: 'body', L, Wd: pl0.h - 3, T, edges: [R0.rules.edgeVisible, 0, 0, 0], ...seat(box, pl), ...paint, ...o });
    hw('Клипса крепления цоколя', Math.max(2, Math.ceil(L / 500)) * 2);
  };
  const line = (run) => Math.min(...run.list.filter((q) => !(q.e.m?.type === 'corner' && cornerOf(q.e.m).k === 'end')).map((q) => q.D), Infinity) - pl0.set;
  const diags = items.filter((e) => isDiag(e.it) && cornerAt(R0, e.it));
  // косая линия цоколя у диагонального модуля: где она встречает линию ряда (от угла, вдоль стены)
  const skewAt = (m) => { const F = frontLine(m), c = F.n[0] * F.P1[0] + F.n[1] * F.P1[1] - pl0.set, d = cornerOf(m).d - pl0.set; return { x: (c - F.n[1] * d) / F.n[0], z: (c - F.n[0] * d) / F.n[1], d }; };
  rs.forEach((run, i) => {
    let { u0, u1 } = run; const L = wallLen(R0, run.wall), d = line(run), skewed = [];
    if (!Number.isFinite(d)) return;
    for (const q of run.list) if (q.e.m?.type === 'corner' && cornerOf(q.e.m).k === 'end') { if (q === run.list[0]) u0 = q.u1; else if (q === run.list[run.list.length - 1]) u1 = q.u0; }
    for (const e of [0, 1]) {
      const side = yields(R0, run.wall, e), { w: nw, e: ne, right } = cornerLink(R0, run.wall, e), NL = wallLen(R0, nw), mt = miter(R0, rs, run, e);
      if (mt) { const at = d * mt.k; if (e) u1 = L - at; else u0 = at; skewed.push(R(mt.deg / 2)); continue; }
      if (!right) continue;
      const n = meets(R0, rs, run.wall, e) || (!side && rs.find((r) => r.wall === nw && (ne ? r.u1 > NL - runDepth(run) - 168 : r.u0 < runDepth(run) + 168))) || null, nd = n && line(n);
      if (n && Number.isFinite(nd) && (e ? u1 > L - nd : u0 < nd)) { const at = side ? nd : nd - T; if (e) u1 = L - at; else u0 = at; }
      else if (n && side && (e ? u1 > L - nd - 200 : u0 < nd + 200)) { if (e) u1 = L - nd; else u0 = nd; }
    }
    for (const e of diags) {
      const c = cornerAt(R0, e.it), s = skewAt(e.m), hit = e.it.wall === run.wall ? [c.end, s.x, spanOf(e.it)] : c.wall === run.wall ? [c.at, s.z, [c.u0, c.u1]] : null;
      if (!hit) continue;
      if (hit[0] ? Math.abs(u1 - hit[2][0]) <= 5 : Math.abs(u0 - hit[2][1]) <= 5) { if (hit[0]) u1 = L - hit[1]; else u0 = hit[1]; }
    }
    if (u1 - u0 < 30) return;
    add(`room:plinth-${run.wall}-${i}`, R(u1 - u0), [0, 0, d - T, u1 - u0, pl0.h - 3, T], placeOf(R0, { wall: run.wall, u: u0, y: 0, W: u1 - u0, H: 0, D: d }), skewed.length ? { note: `торец под угол ${skewed.join('° и ')}°` } : {});
  });
  // косые планки: диагональный угловой и торцевой скошенный
  for (const e of items) {
    if (!e.it.underTop || e.m?.type !== 'corner' || !['diag', 'end'].includes(cornerOf(e.m).k)) continue;
    const m = e.m, C = cornerOf(m), F = frontLine(m), s = C.k === 'diag' ? skewAt(m) : null;
    const A = s ? [s.x, s.d] : [F.P1[0] - F.n[0] * pl0.set, F.P1[1] - F.n[1] * pl0.set], B = s ? [s.d, s.z] : [F.P2[0] - F.n[0] * pl0.set, F.P2[1] - F.n[1] * pl0.set], mx = (p) => (C.side === 'r' ? [m.W - p[0], p[1]] : p);
    const [a, b] = [mx(A), mx(B)], len = Math.hypot(a[0] - b[0], a[1] - b[1]), n = C.side === 'r' ? [-F.n[0], F.n[1]] : F.n, c = [(a[0] + b[0]) / 2 - (n[0] * T) / 2, (a[1] + b[1]) / 2 - (n[1] * T) / 2], pl = placeOf(R0, e.it), q = xf([c[0], 0, c[1]], pl.O, pl.r);
    add(`room:plinth-s-${e.it.id}`, R(len), [0, 0, 0, 0, 0, 0], pl, { box: [q[0] - len / 2, 0, q[2] - T / 2, len, pl0.h - 3, T], tilt: { ax: 'y', deg: (Math.atan2(n[0], n[1]) * 180) / Math.PI + pl.r }, note: 'стоит под углом, торцы — по месту' });
  }
}
// Планка в углу: между глухим угловым модулем и боковым рядом
export function cornerGaps(R0, items) {
  const out = [];
  for (const e of items) {
    const c = isCorner(e.it) && !isTwoWalls(e.it) && cornerAt(R0, e.it); if (!c) continue;
    const L = wallLen(R0, c.wall), face = dimsOf(e.it).D + 18, y0 = e.it.y || 0;
    const near = items.filter((q) => q.it.wall === c.wall && q.it.level === e.it.level && q.it.level !== 'free' && Math.abs((q.it.y || 0) - y0) < 5).map((q) => ({ e: q, gap: c.at ? L - face - spanOf(q.it)[1] : spanOf(q.it)[0] - face })).filter((q) => q.gap > -200 && q.gap < 400).sort((a, b) => a.gap - b.gap)[0];
    if (near) out.push({ corner: e, next: near.e, gap: near.gap, wall: c.wall, at: c.at, face });
  }
  return out;
}
// Доборная планка сбоку модуля (it.fil = { side:'l'|'r', w }): место, чтобы открылась дверь. Настоящая ширина — сколько там свободно.
export function stripOf(R0, it) {
  const f = it.fil; if (!f || it.wall === 'free' || !(f.w >= 10)) return null;
  const [u0, u1] = spanOf(it), L = wallLen(R0, it.wall), D = dimsOf(it).D, y0 = it.y || 0;
  let w = Math.min(f.w, f.side === 'l' ? u0 : L - u1);
  for (const o of [...R0.items, ...fixedOf(R0)]) {
    if (o === it || w < 10) continue;
    const boxes = o.box ? [o.box] : solidBoxes(R0, o), hit = (v) => { const p = placeOf(R0, { ...it, m: null, W: v, H: 0, D, u: f.side === 'l' ? u0 - v : u1 }), b = xfBox([0, y0 + 50, D - 30, v, 60, 30], [p.O[0], 0, p.O[2]], p.r); return boxes.some((q) => overlap(q, b, 0.6)); };
    if (!hit(w)) continue;
    let lo = 0, hi = w; while (hi - lo > 0.5) { const c = (lo + hi) / 2; if (hit(c)) hi = c; else lo = c; } w = Math.floor(lo);
  }
  return w >= 10 ? { side: f.side, w } : null;
}
function fillers(R0, items, parts) {
  const dec = decorInfo(R0.decor.front) || decorInfo('white'), ev = R0.rules.edgeVisible;
  for (const e of items) {
    const it = e.it, s = stripOf(R0, it); if (!s) continue;
    const P0 = it.m ? (it.m.rules.base === 'none' ? 0 : it.m.rules.base === 'legs' ? it.m.rules.legH : it.m.rules.plinth || 0) : R0.plinth.h, D = dimsOf(it).D, H = dimsOf(it).H - P0 - 3, w = s.w - 3, u = (s.side === 'l' ? spanOf(it)[0] - s.w : spanOf(it)[1]) + 1.5, pl = placeOf(R0, { wall: it.wall, u, y: it.y || 0, W: w, H: 0, D }), key = `room:strip-${it.id}`;
    parts.push({ id: key, key, key0: key, item: null, module: itemName(it), name: 'Планка доборная', group: 'Фасады', mat: 'front', L: R(H), Wd: R(w * 10) / 10, T: 18, edges: [ev, ev, ev, ev], ...seat([0, P0 + 1.5, D, w, H, 18], pl), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || null, note: 'сбоку модуля, чтобы открывались двери и ящики' });
  }
  for (const g of cornerGaps(R0, items)) {
    if (g.gap < 10 || g.gap > 150) continue;
    const it = g.next.it, L = wallLen(R0, g.wall), P0 = it.m ? (it.m.rules.base === 'none' ? 0 : it.m.rules.legH) : R0.plinth.h, D = dimsOf(it).D;
    const H = (it.level === 'wall' ? dimsOf(it).H : R0.worktop.on ? kitOf(R0).baseH - R0.worktop.T : dimsOf(it).H) - P0 - 3, w = g.gap - 3, u = g.at ? L - g.face - g.gap + 1.5 : g.face + 1.5, pl = placeOf(R0, { wall: g.wall, u, y: it.y || 0, W: w, H: 0, D }), key = `room:filler-${g.corner.it.id}`;
    parts.push({ id: key, key, key0: key, item: null, module: itemName(g.corner.it), name: 'Планка доборная', group: 'Фасады', mat: 'front', L: R(H), Wd: R(w * 10) / 10, T: 18, edges: [ev, ev, ev, ev], ...seat([0, P0 + 1.5, D, w, H, 18], pl), decor: dec.key, decorName: dec.name, color: dec.color, texture: dec.texture || null, note: 'закрывает угол между рядами, прикручена изнутри' });
  }
}

// ---------- Проверки помещения ----------
// { id, level, text, why, items: [id], fixes: [{label, apply(R)}] }
const isBase = (it) => it.wall !== 'free' && it.level !== 'wall' && dimsOf(it).H <= 1000;
// Варочная у края столешницы: с каждой стороны нужно от 300 мм рабочей поверхности.
function hobEdge(R0, es, hb, add) {
  const h = hb.it, w = h.wall;
  if (w === 'free') return;
  const run = es.map((e) => e.it).filter((it) => it.wall === w && isBase(it));
  const [a0, a1] = spanOf(h), spans = [...run.map(spanOf), ...es.map((e) => isTwoWalls(e.it) && isBase(e.it) && cornerAt(R0, e.it)).filter((c) => c && c.wall === w).map((c) => [c.u0, c.u1])];
  let lo = a0, hi = a1;
  for (let go = true; go;) { go = false; for (const [u0, u1] of spans) { if (u1 >= lo - 5 && u0 < lo - 5) { lo = u0; go = true; } if (u0 <= hi + 5 && u1 > hi + 5) { hi = u1; go = true; } } }
  const L = wallLen(R0, w);
  // ряд продолжается за угол, если на соседней стене у этого угла стоит нижний модуль
  const turns = (end) => {
    const { w: nw, e: ne, deg } = cornerLink(R0, w, end), NL = wallLen(R0, nw); if (deg > 170) return false;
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

// ---------- Что мешает открыть ----------
const MOVABLE = new Set(['chair', 'armchair', 'hood', 'mirror', 'tvSet']);
const openersOf = (e) => {
  const it = e.it, { W, H, D } = dimsOf(it), o = it.thing ? thingOpen(it.thing) : APPLIANCES[it.a]?.open;
  if (e.built) return e.m.type === 'corner' && cornerOf(e.m).k === 'L' ? [] : movers(e.m, e.built.parts);
  if (o === 'swing') return [{ kind: 'swing', either: true, key: 'front', name: 'Дверь', c: [W / 2, D - 20], w: W, T: 40, a: 0, hinge: 'l', y0: 0, y1: H, out: 0 }];
  return o ? [{ kind: 'pull', key: 'front', name: 'Дверца', x0: 10, x1: W - 10, z: D, need: o, y0: 100, y1: H, out: 0 }] : [];
};
// препятствия для элемента: соседи (с их фасадами) и стены
function obstacles(R0, es, id) {
  const { W, H, D } = R0.room, T = 500, out = [];
  if (!isPoly(R0) && !R0.openings.some((o) => o.kind === 'niche')) for (const [w, box] of [['b', [-T, 0, -T, W + 2 * T, H, T]], ['f', [-T, 0, D, W + 2 * T, H, T]], ['l', [-T, 0, -T, T, H, D + 2 * T]], ['r', [W, 0, -T, T, H, D + 2 * T]]]) out.push({ wall: w, box });
  else for (const k of wallIds(R0)) {
    const w = wallOf(R0, k), N = R0.openings.filter((o) => o.kind === 'niche' && o.wall === k).sort((p, q) => p.u - q.u), put = (u0, u1, v, y, h) => { if (u1 - u0 > 1 && h > 1) out.push({ wall: k, box: xfBox([u0, y, v - T, u1 - u0, h, T], [w.a[0], 0, w.a[1]], w.r) }); };
    let u = 0; for (const o of N) { put(u, o.u, 0, 0, H); put(o.u, o.u + o.w, -o.d, 0, H); put(o.u, o.u + o.w, 0, 0, o.y || 0); put(o.u, o.u + o.w, 0, (o.y || 0) + o.h, H - (o.y || 0) - o.h); u = o.u + o.w; } put(u, w.len, 0, 0, H);
  }
  for (const c of fixedOf(R0)) out.push({ col: c.c, box: c.box });
  for (const o of es) {
    if (o.it.id === id || light(o.it)) continue;
    for (const box of solidBoxes(R0, o.it)) out.push({ it: o.it, box });
    const pl = placeOf(R0, o.it);
    for (const p of o.built?.parts || []) if (p.group === 'Фасады' && !p.tilt) out.push({ it: o.it, box: xfBox(p.box, pl.O, pl.r) });
  }
  return out;
}
const blockedBy = (R0, it, ms, obs) => {
  const pl = placeOf(R0, it), y = it.y || 0, to = (x, z) => { const q = xf([x, 0, z], pl.O, pl.r); return [q[0], q[2]]; };
  return ms.map((q) => { const g = { ...q, y0: q.y0 + y, y1: q.y1 + y }, r = blockOf(g, to, obs); return r && q.either && !blockOf({ ...g, hinge: 'r' }, to, obs) ? null : r && { q, ...r }; }).filter(Boolean);
};
// Сдвинуть модуль на s мм вдоль стены вместе со стоящими вплотную соседями. → false, если некуда
function pushRow(R0, id, s) {
  const it = R0.items.find((x) => x.id === id), move = [it], L = wallLen(R0, it.wall);
  const row = R0.items.filter((x) => x.wall === it.wall && x !== it && x.level === it.level && Math.abs((x.y || 0) - (it.y || 0)) < 5);
  for (let i = 0; i < move.length; i++) for (const x of row) {
    if (move.includes(x)) continue;
    const [a0, a1] = spanOf(move[i]), [b0, b1] = spanOf(x);
    if (s > 0 ? b0 >= a1 - 1 && b0 < a1 + s : b1 <= a0 + 1 && b1 > a0 + s) { if (isCorner(x)) return false; move.push(x); }
  }
  for (const x of move) x.u = (x.u || 0) + s;
  if (move.some((x) => x.u < -0.5 || spanOf(x)[1] > L + 0.5)) return false;
  return !move.some((x) => R0.items.some((o) => !move.includes(o) && boxesHit(solidBoxes(R0, x), solidBoxes(R0, o), 2))
    || fixedOf(R0).some((c) => boxesHit(solidBoxes(R0, x), [c.box], 2)) || R0.openings.some((o) => o.wall === x.wall && o.kind !== 'window' && o.kind !== 'niche' && o.u < spanOf(x)[1] - 1 && o.u + o.w > spanOf(x)[0] + 1));
}
const lite = (R0) => ({ ...R0, items: R0.items.map((x) => ({ ...x })) });
function checkSwing(R0, es, add) {
  const done = new Set();
  for (const e of es) {
    const it = e.it, ms = openersOf(e); if (!ms.length || it.asset) continue;
    const bad = blockedBy(R0, it, ms, obstacles(R0, es, it.id)); if (!bad.length) continue;
    const by = new Map();
    for (const x of bad) { const k = x.by.it ? x.by.it.id : x.by.col ? `col-${x.by.col.id}` : `wall-${x.by.wall}`; by.set(k, [...(by.get(k) || []), x]); }
    for (const [k, list] of by) {
      const w = list.reduce((a, x) => (x.free / x.need < a.free / a.need ? x : a)), door = w.q.kind === 'swing', o = w.by.it, fixes = [];
      const what = w.q.key === 'front' ? (door ? 'дверь' : 'дверца') : door || w.q.name === 'Дверь' ? 'дверь' : 'ящик';
      // петли с другой стороны
      const cfgKey = w.q.key, single = door && e.m?.type === 'cabinet' && list.length === 1 && !/-door\d+-[1-9]/.test(cfgKey) && !ms.some((q) => q.key === cfgKey.replace(/-0$/, '-1'));
      const flip = w.q.hinge === 'l' ? 'r' : 'l';
      if (single && !blockedBy(R0, it, [{ ...w.q, hinge: flip }], obstacles(R0, es, it.id)).length) fixes.push({ label: 'Петли с другой стороны', apply: (R1) => { const t = R1.items.find((x) => x.id === it.id); (t.m.doorCfg ||= {})[cfgKey] = { ...(t.m.doorCfg[cfgKey] || {}), hinge: flip }; } });
      // отодвинуть и закрыть планкой
      if (it.wall !== 'free' && !isCorner(it)) {
        let hit = null;
        for (let s = 10; s <= 200 && !hit; s += 10) for (const d of [1, -1]) {
          const R1 = lite(R0); if (!pushRow(R1, it.id, s * d)) continue;
          const t = R1.items.find((x) => x.id === it.id), e1 = es.map((x) => ({ ...x, it: R1.items.find((q) => q.id === x.it.id) }));
          if (!blockedBy(R1, t, ms, obstacles(R1, e1, it.id)).length) {
            // планка нужна, только если она закрывает щель целиком (до соседа или стены)
            t.fil = { side: d > 0 ? 'l' : 'r', w: 201 }; const g = stripOf(R1, t); hit = [s, d, g && g.w <= 200 ? g.w : 0]; break;
          }
        }
        if (hit) { const [s, d, w] = hit; fixes.push({ label: `Отодвинуть на ${s} мм${w ? ' и поставить планку' : ''}`, apply: (R1) => { if (pushRow(R1, it.id, s * d) && w) R1.items.find((x) => x.id === it.id).fil = { side: d > 0 ? 'l' : 'r', w }; } }); }
      }
      done.add(`${it.id}|${k}`);
      add({ id: `swing-${it.id}-${k}`, level: w.free < w.need / 2 ? 'error' : 'warn', items: [it.id, ...(o ? [o.id] : [])], fixes,
        text: `«${itemName(it)}»: ${what} ${door ? `открывается только на ${R(w.free)}°` : `выходит только на ${R(w.free)} мм из ${R(w.need)}`} — мешает ${o ? `«${itemName(o)}»` : w.by.col ? colName(w.by.col).toLowerCase() : wallName(R0, w.by.wall).toLowerCase()}.`,
        why: door ? 'Дверь должна открываться хотя бы на 85–90°, иначе ящики и полки за ней не достать.' : 'Ящик или дверца должны выходить полностью.' });
    }
  }
  return done;
}

export function checkRoom(R0, b) {
  const out = [];
  const add = (o) => out.push({ level: 'warn', why: '', items: [], fixes: [], ...o });
  const { W: RW, D: RD, H: RH } = R0.room;
  const es = b.items;
  for (const e of es) {
    const it = e.it, [x, y, z, w, h, d] = e.box, nm = `«${itemName(it)}»`;
    const nich = nicheOf(R0, it);
    if (nich) {
      const [a, c] = spanOf(it), y0 = it.y || 0, bad = a < nich.u - 1 || c > nich.u + nich.w + 1 || y0 < (nich.y || 0) - 1 || y0 + h > (nich.y || 0) + nich.h + 1;
      if (bad) add({ id: `niche-${it.id}`, level: 'error', text: `${nm} не помещается в нишу ${R(nich.w)} × ${R(nich.h)} мм.`, why: 'Размер ниши меряют в трёх местах и берут меньший; изделие делают на 10–20 мм уже.', items: [it.id], fixes: it.m ? [{ label: 'Подогнать под нишу', apply: (R1) => intoNiche(R1, R1.items.find((q) => q.id === it.id), nich.id, { fit: true }) }] : [{ label: 'Вынуть из ниши', apply: (R1) => { delete R1.items.find((q) => q.id === it.id).niche; } }] });
    } else if (isPoly(R0) ? solidBoxes(R0, it).some((q) => outside(R0, quadOf(q))) : x < -1 || z < -1 || x + w > RW + 1 || z + d > RD + 1) {
      const fixes = it.wall !== 'free' ? [{ label: 'Подвинуть внутрь', apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.u = Math.max(0, Math.min(wallLen(R1, j.wall) - dimsOf(j).W, j.u)); if (isPoly(R1)) { const sp = spotOn(R1, j, j.wall) || freeSpot(R1, j); Object.assign(j, { wall: sp.wall, u: sp.u }); } } }] : [{ label: 'Поставить в центр', apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.cx = R1.room.W / 2; j.cz = R1.room.D / 2; } }];
      add({ id: `out-${it.id}`, level: 'error', text: `${nm} выходит за стены комнаты.`, why: 'Стену не подвинуть — подвиньте модуль или уменьшите его.', items: [it.id], fixes });
    }
    if (y + h > RH + 1) add({ id: `ceil-${it.id}`, level: 'error', text: `${nm} упирается в потолок: верх на ${R(y + h)} мм, потолок ${R(RH)} мм.`, items: [it.id], fixes: [{ label: `Опустить до ${R(Math.max(0, RH - h))} мм`, apply: (R1) => { const j = R1.items.find((q) => q.id === it.id); j.y = Math.max(0, RH - h); } }] });
    if (it.m && it.level !== 'wall' && h > RH - 60 && h <= RH && it.m.type === 'cabinet' && Math.hypot(it.m.H, it.m.D) > RH) add({ id: `tilt-${it.id}`, text: `${nm}: собирать лёжа и поднимать нельзя — нужно ${R(Math.hypot(it.m.H, it.m.D))} мм до потолка.`, why: 'Корпус собирают стоя или делают ниже.', items: [it.id] });
  }
  // пересечения
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], c = es[j];
    if (passes(a.it, c.it) || !boxesHit(solidBoxes(R0, a.it), solidBoxes(R0, c.it), 2)) continue;
    const ia = a.it, ic = c.it;
    const fixes = [];
    if (ic.wall !== 'free' && ic.wall === ia.wall) fixes.push({ label: `Поставить «${itemName(ic)}» вплотную справа`, apply: (R1) => { const q = R1.items.find((x) => x.id === ic.id); q.u = ia.u + dimsOf(ia).W; } });
    if (ic.wall !== 'free') fixes.push({ label: `Найти место для «${itemName(ic)}»`, apply: (R1) => { const q = R1.items.find((x) => x.id === ic.id); Object.assign(q, nextSpot(R1, q, q.wall)); } });
    add({ id: `ov-${ia.id}-${ic.id}`, level: 'error', text: `«${itemName(ia)}» и «${itemName(ic)}» заходят друг в друга.`, why: ia.wall !== ic.wall && ia.wall !== 'free' && ic.wall !== 'free' ? 'В углу модули соседних стен пересекаются — нужен угловой модуль или отступ.' : 'Два предмета не могут стоять в одном месте.', items: [ia.id, ic.id], fixes });
  }
  // колонны и короба
  for (const e of es) for (const c of fixedOf(R0)) {
    const it = e.it; if (isFlat(it) || it.place === 'ceiling' || !boxesHit(solidBoxes(R0, it), [c.box], 2)) continue;
    const fixes = [], sp = stepFor(R0, it, c.box);
    if (sp) fixes.push({ label: `Отступ ${sp.step} мм за коробом`, apply: (R1) => { const q = R1.items.find((x) => x.id === it.id); for (const i of sp.secs) q.m.sections[i].step = sp.step; } });
    if (it.wall !== 'free') fixes.push({ label: `Найти место для «${itemName(it)}»`, apply: (R1) => { const q = R1.items.find((x) => x.id === it.id); Object.assign(q, nextSpot(R1, q, q.wall)); } });
    add({ id: `col-${c.id}-${it.id}`, level: 'error', text: `«${itemName(it)}» заходит на ${colName(c.c).toLowerCase()}.`, why: sp ? 'Можно сделать секцию мельче: она отступит от стены и обойдёт короб.' : 'Подвиньте модуль или уменьшите его.', items: [it.id], fixes });
  }
  checkMarks(R0, b, add);
  // окна и двери
  for (const o of R0.openings) {
    const L = wallLen(R0, o.wall);
    if (o.u < 0 || o.u + o.w > L + 1) add({ id: `op-out-${o.id}`, level: 'error', text: `${OPENINGS[o.kind]} выходит за край стены (${wallName(R0, o.wall).toLowerCase()} ${R(L)} мм).` });
    for (const e of es) {
      if (e.it.wall !== o.wall || isFlat(e.it) || o.kind === 'niche') continue;
      const [u0, u1] = spanOf(e.it);
      if (u1 <= o.u + 1 || u0 >= o.u + o.w - 1) continue;
      const y0 = e.it.y || 0, y1 = y0 + dimsOf(e.it).H, oy0 = o.kind === 'window' ? o.y : 0, oy1 = oy0 + o.h;
      if (y1 <= oy0 + 1 || y0 >= oy1 - 1) continue;
      add({ id: `op-${o.id}-${e.it.id}`, level: o.kind === 'window' ? 'warn' : 'error', text: `«${itemName(e.it)}» закрывает ${o.kind === 'window' ? 'окно' : o.kind === 'door' ? 'дверь' : 'проём'}.`, why: o.kind === 'window' ? `Подоконник на ${R(o.y)} мм, верх модуля на ${R(y1)} мм.` : 'Через проём нужно проходить.', items: [e.it.id], fixes: [{ label: 'Найти другое место', apply: (R1) => { const q = R1.items.find((x) => x.id === e.it.id); const save = R1.openings; const s = freeSpot(R1, q); q.wall = s.wall; q.u = s.u; R1.openings = save; } }] });
    }
  }
  kitchenRows(R0, b, add);
  // проходы: перед модулем у стены должно быть ≥ 700 мм (кухня ≥ 900) до другого предмета
  const swing = checkSwing(R0, es, add);
  const need = R0.roomType === 'kitchen' ? 900 : 700;
  for (const e of es) {
    if (e.it.wall === 'free' || (e.it.level === 'wall') || isTwoWalls(e.it) || (e.it.thing && !openersOf(e).length)) continue;
    const zone = frontZone(e, need);
    for (const o of es) {
      if (o === e || o.it.level === 'wall' || isFlat(o.it) || o.it.place === 'top' || o.it.place === 'ceiling' || !overlap(zone, o.box, 1) || swing.has(`${e.it.id}|${o.it.id}`)) continue;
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
        const gap = (o.it.y || 0) - kitOf(R0).baseH;
        if (!isHood(o.it) && !isFlat(o.it) && gap < 650) add({ id: `hob-up-${o.it.id}`, text: `Над варочной висит «${itemName(o.it)}» на высоте ${R(gap)} мм от столешницы.`, why: 'Над плитой — от 650 мм (газ — от 750 мм) или вытяжка.', items: [o.it.id] });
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
// Ряды: щели между модулями, углы, вырезы в столешнице
export function kitchenRows(R0, b, add) {
  const es = b.items, get = (R1, id) => R1.items.find((x) => x.id === id);
  // щель между соседями на одной стене: 5–400 мм — забыли закрыть (обычно после смены ширины)
  for (const w of wallIds(R0)) for (const lv of ['floor', 'wall']) {
    const row = [];
    for (const e of es) {
      const it = e.it; if (it.wall === 'free' || nicheOf(R0, it) || it.level !== lv || !(e.m || APPLIANCES[it.a]?.front) || (lv === 'floor' && !isBase(it) && dimsOf(it).H < 1500)) continue;
      const c = isTwoWalls(it) && cornerAt(R0, it);
      if (it.wall === w) row.push({ e, s: spanOf(it), fix: isCorner(it) });
      if (c && c.wall === w) row.push({ e, s: [c.u0, c.u1], fix: true });
    }
    row.sort((p, q) => p.s[0] - q.s[0]);
    for (let i = 1; i < row.length; i++) {
      const A = row[i - 1], B = row[i], gap = B.s[0] - A.s[1]; if (gap <= 5 || gap > 400 || (lv === 'wall' && Math.abs((A.e.it.y || 0) - (B.e.it.y || 0)) > 300)) continue;
      if (blockedOn(R0, { ...A.e.it, id: null, m: null, W: gap - 2, H: 10, D: 100, wall: w, niche: null }, w).some((g) => !g.item && g.a < B.s[0] - 1 && g.b > A.s[1] + 1)) continue; // щель занимает короб или выступ стены
      if (R0.openings.some((o) => o.wall === w && o.kind !== 'window' && o.kind !== 'niche' && o.u < B.s[0] && o.u + o.w > A.s[1])) continue;
      const fixes = [], g = R(gap);
      // подвинуть: всё, что стоит вплотную за щелью (или перед ней), до углового модуля
      const chain = (k, d) => { const ids = []; for (let j = k; j >= 0 && j < row.length; j += d) { if (j !== k && Math.abs(d > 0 ? row[j].s[0] - row[j - 1].s[1] : row[j + 1].s[0] - row[j].s[1]) > 5) break; if (row[j].fix) return null; ids.push(row[j].e.it.id); } return ids; };
      const right = chain(i, 1), left = chain(i - 1, -1);
      if (right) fixes.push({ label: `Сдвинуть ряд на ${g} мм влево`, apply: (R1) => { for (const id of right) get(R1, id).u -= gap; } });
      else if (left) fixes.push({ label: `Сдвинуть ряд на ${g} мм вправо`, apply: (R1) => { for (const id of left) get(R1, id).u += gap; } });
      for (const [X, dir] of [[A, 0], [B, 1]]) if (X.e.m?.type === 'cabinet' && fixes.length < 3) fixes.push({ label: `Расширить «${itemName(X.e.it)}» на ${g} мм`, apply: (R1) => { const q = get(R1, X.e.it.id); q.m.W += gap; if (dir) q.u -= gap; } });
      add({ id: `gap-${A.e.it.id}-${B.e.it.id}`, text: `Щель ${g} мм между «${itemName(A.e.it)}» и «${itemName(B.e.it)}».`, why: 'В щель падает мусор, а столешница и цоколь рвутся на куски. Сдвиньте ряд или расширьте соседа.', items: [A.e.it.id, B.e.it.id], fixes });
    }
  }
  for (const e of es) if (isCorner(e.it) && e.it.wall !== 'free' && !cornerAt(R0, e.it)) {
    add({ id: `corner-${e.it.id}`, text: `«${itemName(e.it)}» стоит не в углу комнаты.`, why: 'Угловой модуль рассчитан на две стены: его задние стенки глухие с двух сторон.', items: [e.it.id],
      fixes: [{ label: 'Поставить в угол', apply: (R1) => { const q = get(R1, e.it.id), sp = spotOn(R1, q, q.wall) || freeSpot(R1, q); Object.assign(q, { wall: sp.wall, u: sp.u }); } }] });
  }
  for (const g of cornerGaps(R0, es)) if (g.gap < 30) {
    const id = g.next.it.id, need = FILLER - g.gap;
    add({ id: `filler-${g.corner.it.id}`, text: `В углу между рядами ${g.gap >= 0 ? `всего ${R(g.gap)} мм` : `модули заходят на ${R(-g.gap)} мм`}.`, why: 'Дверь или ящик бокового ряда заденет ручки углового модуля. Нужна планка около 50 мм.', items: [g.corner.it.id, id],
      fixes: [{ label: `Отодвинуть боковой ряд на ${R(need)} мм`, apply: (R1) => { for (const q of R1.items) if (q.wall === g.wall && q.level === g.next.it.level && (g.at ? spanOf(q)[1] <= spanOf(g.next.it)[1] + 1 : q.u >= g.next.it.u - 1)) q.u += g.at ? -need : need; } }] });
  }
  if (!R0.worktop.on) return;
  const hb = kitOf(R0).baseH - R0.worktop.T;
  for (const e of es) if (e.it.underTop && e.it.wall !== 'free' && Math.abs(e.m.H - hb) > 0.6) {
    add({ id: `top-h-${e.it.id}`, text: `«${itemName(e.it)}» высотой ${R(e.m.H)} мм, а столешница лежит на ${R(hb)} мм.`, why: e.m.H < hb ? 'Столешница повиснет над модулем без опоры.' : 'Модуль упрётся в столешницу.', items: [e.it.id], fixes: [{ label: `Высота ${R(hb)} мм`, apply: (R1) => { const q = get(R1, e.it.id).m; q.H = hb; if (q.who) delete q.who.H; } }] });
  }
  for (const e of es) {
    const c = e.it.underTop && cutOf(e.it); if (!c) continue;
    const D = (isTwoWalls(e.it) ? armDepth(e.m) : dimsOf(e.it).D) + R0.worktop.over, in0 = dimsOf(e.it).W - 2 * (e.m?.rules.t || 18), nm = itemName(e.it);
    if (c.h > D - 80) add({ id: `cut-d-${e.it.id}`, level: 'error', text: `Вырез ${R(c.w)}×${R(c.h)} не помещается в столешницу глубиной ${R(D)} мм.`, why: 'Спереди и сзади выреза нужно оставить хотя бы по 40 мм, иначе столешница треснет.', items: [e.it.id], fixes: [{ label: `Вырез ${R(D - 110)} мм в глубину`, apply: (R1) => { const q = get(R1, e.it.id); q.cut = { w: c.w, h: R(D - 110) }; } }] });
    if (!isTwoWalls(e.it) && c.w > in0) add({ id: `cut-w-${e.it.id}`, text: `«${nm}»: вырез ${R(c.w)} мм шире проёма модуля ${R(in0)} мм.`, why: 'Чаша или варочная упрётся в боковины модуля.', items: [e.it.id], fixes: e.m?.type === 'cabinet' ? [{ label: `Модуль ${R(c.w + 40 + 2 * e.m.rules.t)} мм`, apply: (R1) => { get(R1, e.it.id).m.W = R(c.w + 40 + 2 * e.m.rules.t); } }] : [] });
  }
  for (const p of b.parts) if (!p.item && p.name === 'Столешница' && Math.max(p.L, p.Wd) > (R0.worktop.len || 4100)) add({ id: `toplen-${p.key}`, text: `Столешница ${R(Math.max(p.L, p.Wd))} мм длиннее плиты ${R(R0.worktop.len || 4100)} мм.`, why: 'Её придётся стыковать из двух кусков: спланируйте стык не над посудомойкой и не у мойки.' });
}
// зона перед модулем глубиной need
function frontZone(e, need) {
  const { D } = dimsOf(e.it), { W } = dimsOf(e.it);
  if (isCorner(e.it)) { const C = cornerOf(e.m), w = W - C.blind; return xfBox([C.side === 'r' ? 0 : C.blind, 0, D + 1, w, 2000, need], e.O, e.r); } // глухая часть закрыта соседним рядом
  return xfBox([0, 0, D + 1, W, 2000, need], e.O, e.r);
}
function gapBetween(e, o) {
  const a = e.box, b = o.box; if (a.q || b.q) return quadGap(quadOf(a), quadOf(b));
  const dx = Math.max(b[0] - (a[0] + a[3]), a[0] - (b[0] + b[3]), 0), dz = Math.max(b[2] - (a[2] + a[5]), a[2] - (b[2] + b[5]), 0);
  return Math.max(dx, dz);
}
// свободное место на любой стене (без проёмов и других модулей того же уровня)
export function freeSpot(R0, it) {
  // сначала стены, где ряд можно продолжить, потом любые
  const all = wallIds(R0).map((w) => ({ w, s: spotOn(R0, { ...it, wall: w }, w) })).filter((x) => x.s);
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
  for (const x of R0.items) if (x !== it && x.id !== it.id && x.wall === wall && !isFlat(x)) { const [a, c] = spanOf(x); edges.push(c, a - W); }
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
  const fixed = fixedOf(R0).map((o) => o.box), skew = isPoly(R0) || (it.rot || 0) % 90 || fixed.some((q) => q.q) || R0.items.some((o) => o.wall === 'free' && (o.rot || 0) % 90);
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
  // в нише: пока тянут вдоль неё, вещь остаётся внутри; вытянули в комнату — вышла
  const N = nicheOf(R0, it);
  if (N) { const [u, v] = toWall(wallOf(R0, it.wall), x, z); if (v < dm.D / 2 - N.d + 250 && u > N.u - 50 && u < N.u + N.w + 50) return { wall: it.wall, niche: N.id, u: Math.max(N.u, Math.min(N.u + N.w - dm.W, st(u - dm.W / 2))), y: Math.max(N.y || 0, Math.min((N.y || 0) + N.h - dm.H, y)) }; }
  if (skew) return moveSkew(R0, it, x, z, y, { snap, collide, fixed, cur, dm });
  // к стене или свободно
  const gap = { b: z - dm.D / 2, f: RD - z - dm.D / 2, l: x - dm.D / 2, r: RW - x - dm.D / 2 };
  if (it.wall in gap) gap[it.wall] -= 150;
  const wall = Object.keys(gap).sort((a, c) => gap[a] - gap[c])[0];
  let res;
  const g0 = gap[wall] + (wall === it.wall ? 150 : 0); // настоящий зазор до стены
  if (snap ? g0 < 200 : Math.abs(g0) < 2) {
    const along = { b: x, f: RW - x, l: RD - z, r: z }[wall] - dm.W / 2;
    res = { wall, niche: undefined, u: snap ? snapU(R0, it, along, false, wall) : collide ? Math.max(0, Math.min(wallLen(R0, wall) - dm.W, Math.round(along))) : Math.round(along), y };
  } else {
    const rot = it.wall === 'free' ? ((it.rot || 0) % 360 + 360) % 360 : WALL_ROT[it.wall];
    const sw = rot % 180 ? dm.D : dm.W, sd = rot % 180 ? dm.W : dm.D;
    const fit = (v, s, L) => { let c = st(v); if (snap) { if (Math.abs(c - s / 2) < 40) c = s / 2; if (Math.abs(c - (L - s / 2)) < 40) c = L - s / 2; } return collide ? Math.max(s / 2, Math.min(L - s / 2, c)) : c; };
    res = { wall: 'free', niche: undefined, cx: fit(x, sw, RW), cz: fit(z, sd, RD), rot, y };
  }
  if (!collide || isFlat(it)) return res;
  // столкновения: выталкиваем по самой короткой оси (у стенных — только вдоль стены и по высоте)
  const others = R0.items.filter((o) => o !== it && o.id !== it.id && !passes(it, o)).map((o) => itemBox(R0, o)).concat(fixed);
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
// То же для комнаты с углами не 90° и для вещей, повёрнутых на любой угол: границы и столкновения — по настоящим контурам
function moveSkew(R0, it, x, z, y, { snap, collide, fixed, cur, dm }) {
  const st = (v) => (snap ? Math.round(v / 10) * 10 : Math.round(v)), RH = R0.room.H, [px, pz] = collide || snap ? clampIn(R0, x, z) : [x, z];
  let best = null;
  for (const k of wallIds(R0)) {
    const w = wallOf(R0, k), [u, v] = toWall(w, px, pz); if (u < -50 || u > w.len + 50 || v < -1 || w.len < Math.min(dm.W, 300)) continue;
    const gap = v - dm.D / 2, s = gap - (k === it.wall ? 150 : 0); if (!best || s < best.s) best = { w, u, gap, s };
  }
  let res;
  if (best && (snap ? best.gap < 200 : Math.abs(best.gap) < 2)) res = { wall: best.w.id, niche: undefined, u: snap ? snapU(R0, it, best.u - dm.W / 2, false, best.w.id) : Math.round(collide ? Math.max(0, Math.min(best.w.len - dm.W, best.u - dm.W / 2)) : best.u - dm.W / 2), y };
  else res = { wall: 'free', niche: undefined, cx: st(px), cz: st(pz), rot: it.wall === 'free' ? ((it.rot || 0) % 360 + 360) % 360 : Math.round(wallOf(R0, it.wall).r * 10) / 10, y };
  if (!collide || isFlat(it)) return res;
  const others = R0.items.filter((o) => o !== it && o.id !== it.id && !passes(it, o)).map((o) => itemBox(R0, o)).concat(fixed);
  for (let i = 0; i < 24; i++) {
    const b = itemBox(R0, { ...it, ...res }), Q = quadOf(b), hit = others.find((o) => overlap(b, o, 1)), opts = [];
    const dirs = res.wall === 'free' ? axes(Q) : [wallOf(R0, res.wall).t];
    if (hit) {
      const H = quadOf(hit);
      for (const d of res.wall === 'free' ? [...dirs, ...axes(H)] : dirs) for (const s of slideOut(Q, H, d)) if (Number.isFinite(s)) opts.push({ d, s: s + Math.sign(s) * 0.5 });
      for (const s of [hit[1] + hit[4] - b[1], hit[1] - b[1] - b[4]]) if (b[1] + s >= -0.5 && b[1] + s + b[4] <= RH + 0.5) opts.push({ y: s, s });
    } else if (res.wall === 'free' ? outside(R0, Q) : wallsIn(R0, res.wall, dm.D).some(([a, c]) => a < res.u + dm.W - 1 && c > res.u + 1)) {
      if (res.wall === 'free') for (const k of wallIds(R0)) { const w = wallOf(R0, k), vs = Q.map((p) => toWall(w, ...p)), v = Math.min(...vs.map((p) => p[1])); if (v < -0.5 && spanIn(w, Q, -1e5, 0.01)) opts.push({ d: w.n, s: -v + 0.2 }); }
      else for (const [a, c] of wallsIn(R0, res.wall, dm.D)) opts.push({ d: dirs[0], s: c - res.u + 0.5 }, { d: dirs[0], s: a - dm.W - res.u - 0.5 });
    } else return { ...res, ...(res.wall === 'free' ? {} : { u: Math.max(0, res.u) }) };
    const next = opts.map((o) => { const r = { ...res }; if (o.y !== undefined) r.y += o.y; else if (r.wall === 'free') { r.cx += o.d[0] * o.s; r.cz += o.d[1] * o.s; } else r.u += o.s; return { r, c: Math.abs(o.s) }; })
      .filter(({ r }) => (r.wall === 'free' ? true : r.u >= -0.6 && r.u + dm.W <= wallLen(R0, r.wall) + 0.6)).sort((p, q) => p.c - q.c);
    // сначала сдвиг, после которого уже ничего не задето
    const clear = next.find(({ r }) => { const q = itemBox(R0, { ...it, ...r }); return !others.some((o) => overlap(q, o, 1)) && !(r.wall === 'free' ? outside(R0, quadOf(q)) : wallsIn(R0, r.wall, dm.D).some(([a, c]) => a < r.u + dm.W - 1 && c > r.u + 1)); }) || next[0];
    if (!clear || clear.c > 4000) return null;
    res = clear.r;
  }
  return null;
}
const axes = (Q) => [0, 1].map((i) => { const a = Q[i], b = Q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
