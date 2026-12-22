// Описание изделия (проект). Все размеры в миллиметрах.
// Корпусное изделие = корпус + секции слева направо; секция = отсеки снизу вверх, разделённые полками.
// Стол = столешница + опоры + царга (отдельный набор правил).
import { parseSpec, catalogRows } from './catalog.js';
import { matOfKey } from './packs.js';
import { EGGER, EGGER_NAMES } from './egger.js';
import { JOINTS } from './joints.js';
import { fitName } from './fittings.js';
import { blumGap, runFam } from './blum.js';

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
export const texName = (t) => TEXTURES[t] || LIB_TEX_NAMES[t] || matOfKey(t)?.name || 'Текстура из библиотеки';
export const splitFinish = (v) => { const [c, t] = String(v || '').split('|'); return { c, t: (TEXTURES[t] && t !== 'none') || /^(lib|pk):/.test(t || '') ? t : null }; };
// У древесных декоров (DECORS.tex) своя текстура по умолчанию; «c|none» — явно гладкий.
export const joinFinish = (c, t) => (t && (t !== 'none' || DECORS[c]?.tex) ? `${c}|${t}` : c);
// Текстура, которая на самом деле видна: выбранная, иначе текстура декора по умолчанию.
export const effTex = (v) => { const [c, t] = String(v || '').split('|'); return t === 'none' ? null : splitFinish(v).t || DECORS[c]?.lib || DECORS[c]?.tex || null; };

// Вид фасадов и ручек (вкладка «Мастерская»). По умолчанию — как раньше: гладкие, ручка не выбрана.
// frame — ширина рамки, мм; mdf — фрезеровка (фасад из МДФ, без кромки, под покраску или плёнку);
// glass — стекло в рамке (только у дверей; у ящиков — глухая филёнка); alu — покупной фасад в алюминиевом профиле;
// rib — шаг вертикальных пазов (рифлёный). Влияет на раскрой (МДФ — свои листы), кромку, стекло и заметки к деталям.
export const FRONT_STYLES = {
  flat: { name: 'Гладкий', note: 'ЛДСП с кромкой' },
  shaker: { name: 'Шейкер', note: 'МДФ, рамка 70 мм с фаской', frame: 70, mdf: 'Шейкер' },
  slim: { name: 'Тонкая рамка', note: 'МДФ, рамка 22 мм', frame: 22, mdf: 'Тонкая рамка' },
  frame: { name: 'Рамочный', note: 'МДФ, рамка 60 мм и филёнка с фаской', frame: 60, mdf: 'Классика', raised: true },
  fluted: { name: 'Рифлёный', note: 'МДФ, вертикальные пазы шаг 30 мм', mdf: 'Рифлёный, пазы шаг 30 мм', rib: 30 },
  groove: { name: 'Фрезеровка', note: 'МДФ, декоративные пазы', mdf: 'Пазы по контуру' },
  glass: { name: 'Со стеклом', note: 'рамка 60 мм и прозрачное стекло, только двери', frame: 60, mdf: 'Рамка под стекло', glass: 'прозрачное' },
  reeded: { name: 'Рифлёное стекло', note: 'рамка 45 мм и рифлёное стекло, только двери', frame: 45, mdf: 'Рамка под стекло', glass: 'рифлёное' },
  alu: { name: 'Алюминиевая рамка', note: 'покупной: профиль 20 мм и тонированное стекло', frame: 20, glass: 'тонированное (графит)', alu: true },
};
// shape — как рисуется в 3D: round (круглая скоба), square (прямоугольная), tbar (T-образная), knurl (рифлёная),
// cup (ракушка), tab (накладка на верхний торец), leather (кожаная петля), knob (кнопка); gola — система без ручек.
export const HANDLES = {
  any: { name: 'Не выбрана', hw: 'Ручка', holes: [] },
  bar96: { name: 'Скоба 96 мм', hw: 'Ручка-скоба 96 мм', holes: [-48, 48], len: 116, shape: 'round' },
  bar128: { name: 'Скоба 128 мм', hw: 'Ручка-скоба 128 мм', holes: [-64, 64], len: 148, shape: 'round' },
  bar192: { name: 'Скоба 192 мм', hw: 'Ручка-скоба 192 мм', holes: [-96, 96], len: 212, shape: 'round' },
  sq192: { name: 'Скоба прямоугольная 192 мм', hw: 'Ручка-скоба прямоугольная 192 мм', holes: [-96, 96], len: 212, shape: 'square' },
  long448: { name: 'Длинная скоба 448 мм', hw: 'Ручка-скоба 448 мм', holes: [-224, 224], len: 480, shape: 'square' },
  tbar: { name: 'T-ручка 160 мм', hw: 'Ручка T-образная 160 мм', holes: [-64, 64], len: 160, shape: 'tbar' },
  knurl: { name: 'Рифлёная скоба 160 мм', hw: 'Ручка-скоба рифлёная 160 мм', holes: [-64, 64], len: 160, shape: 'knurl' },
  rail: { name: 'Рейлинг 320 мм', hw: 'Ручка-рейлинг 320 мм', holes: [-160, 160], len: 380, shape: 'round' },
  cup: { name: 'Ракушка 96 мм', hw: 'Ручка-ракушка 96 мм', holes: [-48, 48], len: 110, shape: 'cup' },
  tab: { name: 'Накладка на торец 100 мм', hw: 'Ручка накладная на торец 100 мм', holes: [], len: 100, shape: 'tab' },
  leather: { name: 'Кожаная петля', hw: 'Ручка кожаная петля', holes: [-16, 16], len: 60, shape: 'leather' },
  knob: { name: 'Кнопка', hw: 'Ручка-кнопка', holes: [0], len: 30, shape: 'knob' },
  edge: { name: 'Профиль по торцу', hw: 'Ручка-профиль торцевая', holes: [], len: 0 },
  gola: { name: 'Gola (без ручек)', hw: null, holes: [], gola: true },
  push: { name: 'Без ручек (push-to-open)', hw: 'Толкатель push-to-open', holes: [], shape: 'push' },
};
// ручка фасада: своя (doorCfg.hm — заменили одну) или общая из стиля изделия
export const handleOf = (m, key) => { const k = m.doorCfg?.[key]?.hm; return HANDLES[k] && !HANDLES[k].gola && !HANDLES[m.style?.handle]?.gola ? k : HANDLES[m.style?.handle] ? m.style.handle : 'any'; };
// Как закрывается дверь или ящик: 'std' — обычная петля с пружиной и простые направляющие, 'soft' — с доводчиком,
// 'push' — от нажатия, без ручки (это выбор ручки «Без ручек»). Своё у двери / ящика — doorCfg[key].act, у изделия — rules.act.
// У Blum и Hettich в наших рядах доводчик встроен всегда.
export const ACTS = { std: 'Обычное', soft: 'С доводчиком', push: 'От нажатия' };
const frontKeyOf = (key) => { const d = /^(.*-[di]\d+)(?:-|$)/.exec(key || ''); return d ? `${d[1]}-front` : String(key || '').replace(/b$/, ''); };
export function actOf(m, key, M = m) {
  const k = frontKeyOf(key), inner = /-i\d+-front$/.test(k);
  if (!inner && handleOf(m, k) === 'push' && m.doorCfg?.[k]?.handle !== 'none') return 'push';
  if (hwSysOf(M).hinge) return 'soft';
  if (/-[di]\d+-front$/.test(k) && hwSysOf(M).slide === 'roller') return 'std'; // у роликовых доводчика не бывает
  const a = m.doorCfg?.[k]?.act; return a === 'soft' || a === 'std' ? a : M.rules?.act === 'soft' ? 'soft' : 'std';
}
export function setAct(m, key, v, M = m) {
  const c = ((m.doorCfg ||= {})[key] ||= {}); delete c.act;
  if (v === 'push') { if (m.style?.handle === 'push') delete c.hm; else c.hm = 'push'; } else {
    if (c.hm === 'push') delete c.hm;
    if (handleOf(m, key) === 'push') c.hm = 'bar128'; // у изделия нет ручек, а этой двери нужна
    if (v && v !== (M.rules?.act === 'soft' ? 'soft' : 'std') && !hwSysOf(M).hinge) c.act = v;
  }
  if (!Object.keys(c).length) delete m.doorCfg[key];
}
export const GOLA_CUT = { L: 57, C: 74, d: 27 }; // вырез в боковине под профиль: типовой, сверить с паспортом профиля
export const GOLA = 30; // на сколько ниже верх фасада под профилем Gola, мм

// Система фурнитуры (типовые изделия производителей; модели в 3D нарисованы нами, не CAD производителя).
// under — скрытые направляющие под дном: зазор ящик/корпус 5 мм на сторону, дно ящика из ЛДСП утоплено на 13 мм.
export const HW_SYSTEMS = {
  std: { name: 'Стандарт', note: 'шариковые направляющие на боках ящика, обычные петли' },
  blum: { name: 'Blum', note: 'петли CLIP top BLUMOTION, скрытые направляющие MOVENTO, подъёмник AVENTOS HK top',
    hinge: 'Blum CLIP top BLUMOTION 110°', runner: 'Blum MOVENTO', lift: 'Blum AVENTOS HK top', under: true, gap: 5 },
  hettich: { name: 'Hettich', note: 'петли Sensys 8645i, скрытые направляющие Actro 5D, подъёмник Lift Advanced HK',
    hinge: 'Hettich Sensys 8645i 110°', runner: 'Hettich Actro 5D', lift: 'Hettich Lift Advanced HK', under: true, gap: 5 },
};
const HW_TANDEM = { ...HW_SYSTEMS.blum, runner: 'Blum TANDEM' }; // направляющие Blum до 30 кг (rules.blumRun)
export const BOT_RECESS = 13; // дно ящика под скрытые направляющие — выше низа боков, мм
// вид направляющих можно выбрать отдельно от системы (rules.slide): скрытые — дно ящика утоплено, роликовые и шариковые — на боках
export const hwSysOf = (m) => {
  let s = (m?.type !== 'free' && HW_SYSTEMS[m?.rules?.hwSys]) || HW_SYSTEMS.std; const k = m?.type !== 'free' && m?.rules?.slide;
  if (s === HW_SYSTEMS.blum && m.rules.blumRun === 'tandem') s = HW_TANDEM;
  return !SLIDES[k] || (k === 'under') === !!s.under && k !== 'roller' ? s : { ...s, under: k === 'under', gap: 5, runner: k === 'under' ? s.runner || '' : null, slide: k };
};
export const slideOf = (m) => { const s = hwSysOf(m); return s.slide || (s.under ? 'under' : 'ball'); };
// зазор между боком ящика и корпусом: у скрытых направляющих — свой
export const runGap = (m) => { const s = hwSysOf(m); return !s.under ? m.rules.runnerGap : s.name === 'Blum' ? blumGap(runFam(m), m.rules.tBox) : s.gap; };
// Название позиции фурнитуры с учётом системы: «Петля накладная, Blum CLIP top BLUMOTION 110°»
export function hwName(m, base, act = null) {
  const s = hwSysOf(m);
  if (/^Направляющие \d+ мм \(пара\)$/.test(base)) {
    if (s.slide === 'roller') return base.replace('Направляющие', 'Направляющие роликовые');
    if (!s.runner && act && act !== 'std') return `${s.under ? base.replace('Направляющие', 'Направляющие скрытые') : base}, ${act === 'soft' ? 'с доводчиком' : 'push-to-open'}`;
    return s.under ? base.replace('Направляющие', 'Направляющие скрытые') + (s.runner ? `, ${s.runner}` : '') : base;
  }
  if (/^Петля (накладная|полунакладная|вкладная)$/.test(base)) {
    if (act === 'push') return `${base}${s.name === 'Blum' ? ', Blum CLIP top 110°' : ''}, без пружины`; // пружина и толкатель мешают друг другу
    if (!s.hinge && act === 'soft') return `${base}, с доводчиком`;
  }
  if (!s.hinge) return base;
  if (/^Петля (накладная|полунакладная|вкладная)$/.test(base) || base === 'Ответная планка петли') return `${base}, ${s.hinge}`;
  if (/^Петля (накладная|полунакладная|вкладная) /.test(base)) return `${base}, ${s.name}`; // другая модель петли: точный артикул — по каталогу марки
  if (base === 'Подъёмный механизм (пара)') return `${base}, ${s.lift}`;
  if (base === 'Захваты скрытых направляющих (пара)') return s.runner ? `${base}, ${s.runner}` : base;
  return base;
}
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
  dryer: { name: 'Сушка для посуды', hint: 'двухуровневая, в навесной шкаф', minH: 300, hw: 'Сушка для посуды двухуровневая' },
};
export const INNER_SLOT = 160; // шаг внутренних ящиков: фасад 150 + зазор 10

// Двери: система (распашные или купе) на всё изделие и механизм для каждой двери.
export const DOOR_SYSTEMS = { hinged: 'Распашные', slide: 'Купе' };
export const DOOR_MECH = { hinge: 'Распашная', fold: 'Складная (гармошка)', lift: 'Подъёмная вверх', flap: 'Откидная вниз' };
export const HANDLE_DIRS = { auto: 'Как обычно', v: 'Вертикально', h: 'Горизонтально' };

export const FILLS = { none: 'Пусто', rail: 'Штанга', drawers: 'Ящики' };
export const FRONTS = { door: 'Дверь', drawer: 'Фасады ящиков', open: 'Открыто' };
export const BASES = { plinth: 'Цоколь', legs: 'Опоры', clip: 'Опоры с цоколем на клипсах', wheels: 'Колёса', none: 'Без основания (навесной)' };
export const FRONT_FITS = { overlay: 'Накладные', inset: 'Вкладные' };
export const SLIDES = { ball: 'Шариковые', roller: 'Роликовые', under: 'Скрытые' };
export const HINGE_KINDS = { full: 'Накладная', half: 'Полунакладная', inset: 'Вкладная' };
export const RUN_LENS = [250, 300, 350, 400, 450, 500, 550, 600];
export const BACK_MODES = { nail: 'Накладная, на гвоздях', groove: 'В паз (скрытая)', rebate: 'В четверть (заподлицо)' };
export const TOPS = { panel: 'Крыша ЛДСП', countertop: 'Столешница', cornice: 'Карниз-полка', fascia: 'Карниз-планка до потолка' };
export const TOPS_MIN = { panel: TOPS.panel, countertop: TOPS.countertop }; // угловые модули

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
  oneDrawer: { name: 'Один ящик', make: () => [C(200, 'drawers', false, { front: 'drawer', drawers: 1 })] },
  fiveDrawers: { name: 'Пять ящиков', make: () => [C(1000, 'drawers', false, { front: 'drawer', drawers: 5 })] },
  drawerDoor: { name: 'Ящик сверху, дверь внизу', make: (f) => [C(280, 'none', false, { front: f }), C(280, 'none', false, { front: f }), C(150, 'drawers', true, { front: 'drawer', drawers: 1 })] },
  drawerNiche: { name: 'Ящик и открытая ниша', make: () => [C(200, 'none', false, { front: 'open' }), C(160, 'drawers', true, { front: 'drawer', drawers: 1 })] },
  doorNiche: { name: 'Дверь и открытая ниша сверху', make: (f) => [C(500, 'none', false, { front: f }), C(250, 'none', true, { front: 'open' })] },
  fridge: { name: 'Под встроенный холодильник', make: (f) => [C(1250, 'none', false, { front: f }), C(600, 'none', false, { front: f, split: true }), C(350, 'none', false, { front: f, split: true })] },
  ovenTall: { name: 'Пенал: духовка и СВЧ', make: (f) => [C(520, 'drawers', false, { front: 'drawer', drawers: 2 }), C(600, 'none', true, { front: 'open' }), C(380, 'none', true, { front: 'open' }), C(500, 'none', false, { front: f })] },
  ovenTallOne: { name: 'Пенал: духовка', make: (f) => [C(700, 'drawers', false, { front: 'drawer', drawers: 3 }), C(600, 'none', true, { front: 'open' }), C(350, 'none', false, { front: f }), C(350, 'none', false, { front: f })] },
  pantryInner: { name: 'Пенал: внутренние ящики и полки', make: (f) => [C(800, 'none', false, { front: f, inner: 4 }), C(400, 'none', false, { front: f }), C(400, 'none', false, { front: f, split: true }), C(400, 'none', false, { front: f })] },
  wallOpenBottom: { name: 'Навесной: ниша снизу, дверь сверху', make: (f) => [C(250, 'none', true, { front: 'open' }), C(470, 'none', false, { front: f })] },
  liftTwo: { name: 'Два подъёмных фасада', make: (f) => [C(360, 'none', false, { front: f }), C(360, 'none', false, { front: f, split: true })] },
  dryer: { name: 'Навесной с сушкой', make: (f) => [C(720, 'none', false, { front: f, acc: ['dryer'] })] },
  railLong: { name: 'Штанга для длинной одежды', make: (f) => [C(1700, 'rail', false, { front: f }), C(300, 'none', true, { front: f })] },
  railShoes: { name: 'Штанга + полка для обуви', make: (f) => [C(250, 'none', true, { front: f, acc: ['shoes'] }), C(1300, 'rail', false, { front: f }), C(300, 'none', true, { front: f })] },
  railInner: { name: 'Внутренние ящики + штанга', make: (f) => [C(500, 'none', true, { front: f, inner: 3 }), C(1100, 'rail', false, { front: f }), C(300, 'none', true, { front: f })] },
  railTrousers: { name: 'Брючница + штанга', make: (f) => [C(700, 'none', false, { front: f, acc: ['trousers'] }), C(950, 'rail', false, { front: f }), C(300, 'none', true, { front: f })] },
  railLift: { name: 'Пантограф наверху', make: (f) => [C(700, 'none', false, { front: f }), C(700, 'none', false, { front: f }), C(1000, 'none', false, { front: f, acc: ['lift'], split: true })] },
  linen: { name: 'Бельевой: съёмные полки', make: (f) => [C(1400, 'none', false, { front: f, adj: 4 }), C(400, 'none', false, { front: f })] },
  mirrorDoor: { name: 'Дверь с зеркалом', make: (f) => [C(1000, 'none', false, { front: f, acc: ['mirror'] }), C(400, 'none', false, { front: f })] },
  shoesPull: { name: 'Выдвижные полки для обуви', make: (f) => [C(200, 'none', false, { front: f, acc: ['shoes'] }), C(200, 'none', false, { front: f, acc: ['shoes'] }), C(200, 'none', false, { front: f, acc: ['shoes'] })] },
  barNiche: { name: 'Бар: ниша с подсветкой', make: (f) => [C(400, 'none', false, { front: f }), C(350, 'none', true, { front: 'open', acc: ['led'] }), C(450, 'none', false, { front: f, split: true })] },
  shelvesLed: { name: 'Полки с подсветкой', make: (f) => [C(400, 'none', false, { front: f }), C(400, 'none', false, { front: f, acc: ['led'] }), C(400, 'none', false, { front: f, acc: ['led'] }), C(400, 'none', false, { front: f, acc: ['led'] })] },
  washer: { name: 'Над стиральной машиной', make: (f) => [C(900, 'none', true, { front: 'open' }), C(450, 'none', false, { front: f, split: true })] },
  laundry: { name: 'Корзина для белья + полки', make: (f) => [C(500, 'none', false, { front: f, acc: ['basket'] }), C(350, 'none', false, { front: f, split: true }), C(350, 'none', false, { front: f })] },
  openTwo: { name: 'Две открытые ниши', make: () => [C(300, 'none', false, { front: 'open' }), C(300, 'none', false, { front: 'open' })] },
  drawersOpen: { name: 'Ящики + открытые полки', make: () => [C(440, 'drawers', false, { front: 'drawer', drawers: 2 }), C(330, 'none', false, { front: 'open' }), C(330, 'none', false, { front: 'open' })] },
  railOpen: { name: 'Открытая штанга + полка', make: () => [C(1200, 'rail', false, { front: 'open' }), C(300, 'none', true, { front: 'open' })] },
  railTop: { name: 'Штанга и антресоль', make: (f) => [C(1300, 'rail', false, { front: f }), C(350, 'none', true, { front: f }), C(450, 'none', false, { front: f, split: true })] },
  railOpenLong: { name: 'Открытая штанга для длинной одежды', make: () => [C(1700, 'rail', false, { front: 'open' }), C(300, 'none', true, { front: 'open' })] },
  shoesOpen: { name: 'Открытые полки для обуви', make: () => [C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' }), C(200, 'none', false, { front: 'open' })] },
  knee: { name: 'Без дна: место для ног или техники', knee: true, make: () => [C(700, 'none', false, { front: 'open' })] },
  kneeDrawer: { name: 'Место для ног и ящик сверху', knee: true, make: () => [C(560, 'none', false, { front: 'open' }), C(130, 'drawers', true, { front: 'drawer', drawers: 1 })] },
  benchShoes: { name: 'Банкетка: полка для обуви и ящик', make: () => [C(220, 'none', false, { front: 'open' }), C(160, 'drawers', true, { front: 'drawer', drawers: 1 })] },
};

export function presetSection(key, front = 'door', leaves = 2) {
  if (key?.[0] === '@') { // отсеки строкой из каталога (catalog.js)
    const { knee, comps } = parseSpec(key.slice(1), C); if (front === 'open') comps.forEach((c) => { if (c.front === 'door') c.front = 'open'; });
    return { ...section(0, comps, leaves), ...(knee ? { knee: true } : {}) };
  }
  const p = SECTION_PRESETS[key] || SECTION_PRESETS.shelves;
  return { ...section(0, p.make(front), leaves, false, key), ...(p.knee ? { knee: true } : {}) };
}

// Значения по умолчанию для правил (меняются в окне «Правила»).
export const DEFAULT_RULES = {
  t: 18, tFront: 18, tBox: 16, tBack: 4,
  base: 'plinth', plinth: 90, plinthSetback: 0, legH: 100,
  top: 'panel', topT: 38, topOverFront: 20, topOverSide: 0, topMax: 3000, fasciaH: 80, fillL: 0, fillR: 0,
  back: 1, backMode: 'nail', joint: 'confirmat', splitBig: false,
  gap: 3, ventGap: 50, shelfSetback: 20, shelfGap: 1, runnerGap: 13, hwSys: 'std',
  doors: 'hinged', slideN: 0, slideOverlap: 30,
  edgeVisible: 2, edgeHidden: 0.4,
  sheetL: 2800, sheetW: 2070, kerf: 4, trim: 10, offMin: 200, cutMode: 'saw',
};

// Виды изделий. Корпусные виды отличаются только начальными параметрами.
// cat — группа в выпадающем списке; lim — обычные габариты {W,H,D: [от, до]} для проверки;
// tweak(m) — донастройка после создания (механизм дверей, зеркало и т. п.).
export const CATEGORIES = ['Шкафы', 'Гардеробная', 'Прихожая', 'Спальня', 'Кровати', 'Гостиная', 'Стеллажи и полки', 'Кухня: нижние', 'Кухня: верхние', 'Кухня: пеналы и острова', 'Ванная', 'Рабочее место', 'Офис', 'Детская', 'Столы', 'Хозяйство и питомцы', 'Магазин и кафе', 'Панели и перегородки', 'Своё'];
const door0 = (mech) => (m) => { m.sections.forEach((s, si) => { m.doorCfg[`s${si}-door0-0`] = { mech }; }); };
// механизм для всех дверей изделия (по одной двери на группу: подъёмные, откидные)
const doorsAll = (mech) => (m) => { m.sections.forEach((s, si) => { for (let k = 0; k < 4; k++) m.doorCfg[`s${si}-door${k}-0`] = { mech }; }); };
// частые наборы правил и габаритов
const KB = { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }; // кухонная тумба
const KBL = { W: [150, 1200], H: [700, 950], D: [450, 700] };
const KW = { base: 'none' }; // навесной
const KWL = { W: [150, 1200], H: [250, 1000], D: [200, 450] };
const KT = { base: 'legs', legH: 100 }; // кухонный пенал
const KTL = { W: [300, 800], H: [1600, 2500], D: [450, 700] };
const WL = { W: [400, 3600], H: [1200, 2800], D: [350, 750] }; // шкафы для одежды
const WALK = { W: [300, 1600], H: [1200, 2800], D: [300, 650] }; // гардеробная
export const PRODUCTS = {
  // ---------- Шкафы ----------
  wardrobe: { cat: 'Шкафы', name: 'Шкаф распашной', type: 'cabinet', W: 1800, H: 2400, D: 600, rules: {}, sections: [['drawersRail', 2], ['drawersRail', 2]], lim: WL },
  wardrobe2: { cat: 'Шкафы', name: 'Шкаф двухдверный с внутренними ящиками', type: 'cabinet', W: 900, H: 2100, D: 600, rules: {}, sections: [['railInner', 2]], lim: WL },
  wardrobe3: { cat: 'Шкафы', name: 'Шкаф трёхдверный', type: 'cabinet', W: 1350, H: 2200, D: 600, rules: {}, sections: [['rail', 2, 900], ['shelves', 1]], lim: WL },
  wardrobeTop: { cat: 'Шкафы', name: 'Шкаф с антресолью', type: 'cabinet', W: 1800, H: 2600, D: 600, rules: {}, sections: [['railTop', 2], ['railTop', 2]], lim: WL },
  wardrobeMirror: { cat: 'Шкафы', name: 'Шкаф с зеркальной дверью', type: 'cabinet', W: 1000, H: 2200, D: 600, rules: {}, sections: [['mirrorDoor', 1, 420], ['rail', 1]], lim: WL },
  wardrobeTrousers: { cat: 'Шкафы', name: 'Шкаф с брючницей', type: 'cabinet', W: 1200, H: 2300, D: 600, rules: {}, sections: [['railTrousers', 2], ['shelves', 1]], lim: WL },
  wardrobeLift: { cat: 'Шкафы', name: 'Шкаф высокий с пантографом', type: 'cabinet', W: 900, H: 2500, D: 600, rules: {}, sections: [['railLift', 2]], lim: WL },
  coupe: { cat: 'Шкафы', name: 'Шкаф-купе', type: 'cabinet', W: 2000, H: 2400, D: 600, rules: { doors: 'slide' }, sections: [['rail', 2], ['shelves', 2], ['rail', 2]], lim: { W: [1000, 4000], H: [1800, 2800], D: [450, 750] } },
  coupe2: { cat: 'Шкафы', name: 'Шкаф-купе двухдверный', type: 'cabinet', W: 1600, H: 2400, D: 600, rules: { doors: 'slide' }, sections: [['railShoes', 1], ['shelves', 1]], lim: { W: [1000, 4000], H: [1800, 2800], D: [450, 750] } },
  coupe3: { cat: 'Шкафы', name: 'Шкаф-купе трёхдверный', type: 'cabinet', W: 2400, H: 2500, D: 650, rules: { doors: 'slide' }, sections: [['railLong', 1], ['linen', 1], ['rail2', 1]], lim: { W: [1000, 4000], H: [1800, 2800], D: [450, 750] } },
  pencil: { cat: 'Шкафы', name: 'Пенал', type: 'cabinet', W: 450, H: 2100, D: 400, rules: {}, sections: [['shelves', 1]], lim: { W: [250, 600], H: [1200, 2600], D: [300, 650] } },
  pencilDrawers: { cat: 'Шкафы', name: 'Пенал с ящиками', type: 'cabinet', W: 500, H: 2100, D: 450, rules: {}, sections: [['drawersShelves', 1]], lim: { W: [300, 700], H: [1200, 2600], D: [350, 650] } },
  linenCab: { cat: 'Шкафы', name: 'Шкаф для белья', type: 'cabinet', W: 800, H: 2000, D: 450, rules: {}, sections: [['linen', 2]], lim: WL },
  bookcase: { cat: 'Шкафы', name: 'Шкаф книжный', type: 'cabinet', W: 900, H: 2000, D: 320, rules: { plinth: 60 }, sections: [['bookDoors', 1], ['bookDoors', 1]], lim: { W: [400, 2400], H: [1000, 2600], D: [250, 450] } },
  bookcaseGlass: { cat: 'Шкафы', name: 'Книжный шкаф со стеклом', type: 'cabinet', W: 900, H: 2100, D: 350, rules: { plinth: 60 }, sections: [['shelves', 2]], style: { front: 'glass' }, lim: { W: [400, 2400], H: [1000, 2600], D: [250, 450] } },
  showcase: { cat: 'Шкафы', name: 'Витрина', type: 'cabinet', W: 800, H: 1900, D: 400, rules: { plinth: 60 }, sections: [['shelves', 2]], style: { front: 'glass' }, lim: { W: [400, 1600], H: [1000, 2400], D: [300, 550] } },
  showcaseLed: { cat: 'Шкафы', name: 'Витрина с подсветкой', type: 'cabinet', W: 900, H: 2000, D: 420, rules: { plinth: 60 }, sections: [['shelvesLed', 2]], style: { front: 'glass' }, lim: { W: [400, 1600], H: [1000, 2400], D: [300, 550] } },
  antresol: { cat: 'Шкафы', name: 'Антресоль', type: 'cabinet', W: 1800, H: 500, D: 600, rules: { base: 'none' }, sections: [['oneDoor', 2], ['oneDoor', 2]], lim: { W: [400, 3600], H: [250, 800], D: [300, 750] } },
  // ---------- Гардеробная (открытая система) ----------
  walkRail: { cat: 'Гардеробная', name: 'Секция: штанга и полка', type: 'cabinet', W: 900, H: 2400, D: 500, rules: { plinth: 60 }, sections: [['railOpen', 1]], lim: WALK },
  walkLong: { cat: 'Гардеробная', name: 'Секция: длинная одежда', type: 'cabinet', W: 800, H: 2400, D: 500, rules: { plinth: 60 }, sections: [['railOpenLong', 1]], lim: WALK },
  walkDrawers: { cat: 'Гардеробная', name: 'Секция: ящики и полки', type: 'cabinet', W: 800, H: 2400, D: 500, rules: { plinth: 60 }, sections: [['drawersOpen', 1]], lim: WALK },
  walkShoes: { cat: 'Гардеробная', name: 'Секция для обуви', type: 'cabinet', W: 800, H: 2400, D: 350, rules: { plinth: 60 }, sections: [['shoesOpen', 1]], lim: WALK },
  walkShelves: { cat: 'Гардеробная', name: 'Секция с полками', type: 'cabinet', W: 600, H: 2400, D: 500, rules: { plinth: 60 }, sections: [['open', 1]], lim: WALK },
  walkIsland: { cat: 'Гардеробная', name: 'Островок с ящиками', type: 'cabinet', W: 1200, H: 900, D: 600, rules: { plinth: 60, top: 'countertop', topOverFront: 20, topOverSide: 20 }, sections: [['drawers', 1], ['drawers', 1]], lim: { W: [600, 2400], H: [700, 1100], D: [400, 900] } },
  // ---------- Прихожая ----------
  hallway: { cat: 'Прихожая', name: 'Прихожая', type: 'cabinet', W: 1200, H: 2100, D: 450, rules: { plinth: 60 }, sections: [['hallRail', 1], ['shoes', 1]], lim: { W: [600, 2400], H: [1500, 2600], D: [300, 600] } },
  hallMirror: { cat: 'Прихожая', name: 'Прихожая с зеркалом', type: 'cabinet', W: 1200, H: 2200, D: 450, rules: { plinth: 60 }, sections: [['mirrorDoor', 1, 420], ['hallRail', 1]], lim: { W: [600, 2400], H: [1500, 2600], D: [300, 600] } },
  hallCoat: { cat: 'Прихожая', name: 'Шкаф для верхней одежды', type: 'cabinet', W: 900, H: 2200, D: 600, rules: {}, sections: [['railShoes', 2]], lim: WL },
  hallOpen: { cat: 'Прихожая', name: 'Вешалка открытая с полкой', type: 'cabinet', W: 900, H: 1900, D: 450, rules: { plinth: 60 }, sections: [['railOpen', 1]], lim: { W: [500, 1600], H: [1500, 2400], D: [400, 650] } },
  shoeCab: { cat: 'Прихожая', name: 'Обувница', type: 'cabinet', W: 800, H: 1000, D: 320, rules: { base: 'legs', legH: 80 }, sections: [['shoes', 2]], lim: { W: [400, 1600], H: [400, 1400], D: [200, 450] } },
  shoePull: { cat: 'Прихожая', name: 'Обувница с выдвижными полками', type: 'cabinet', W: 900, H: 800, D: 400, rules: { base: 'legs', legH: 80 }, sections: [['shoesPull', 2]], lim: { W: [400, 1600], H: [500, 1400], D: [300, 500] } },
  bench: { cat: 'Прихожая', name: 'Банкетка с полкой', type: 'cabinet', W: 900, H: 450, D: 350, rules: { base: 'legs', legH: 80, top: 'countertop', topT: 26, topOverFront: 10 }, sections: [['open', 1], ['open', 1]], lim: { W: [400, 1600], H: [350, 550], D: [280, 500] } },
  benchShoes: { cat: 'Прихожая', name: 'Банкетка с ящиком и полкой для обуви', type: 'cabinet', W: 1000, H: 480, D: 380, rules: { base: 'legs', legH: 60, top: 'countertop', topT: 26, topOverFront: 10 }, sections: [['benchShoes', 1], ['benchShoes', 1]], lim: { W: [400, 1600], H: [380, 550], D: [280, 500] } },
  keyCab: { cat: 'Прихожая', name: 'Шкафчик для ключей навесной', type: 'cabinet', W: 350, H: 450, D: 150, rules: { base: 'none' }, sections: [['shelves', 1]], lim: { W: [200, 600], H: [250, 700], D: [100, 250] } },
  // ---------- Спальня ----------
  chest: { cat: 'Спальня', name: 'Комод', type: 'cabinet', W: 1000, H: 900, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['drawers', 1], ['drawers', 1]], lim: { W: [400, 2000], H: [500, 1300], D: [300, 600] } },
  chest3: { cat: 'Спальня', name: 'Комод на 3 ящика', type: 'cabinet', W: 800, H: 800, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['threeDrawers', 1]], lim: { W: [400, 2000], H: [500, 1300], D: [300, 600] } },
  chestTall: { cat: 'Спальня', name: 'Комод высокий на 5 ящиков', type: 'cabinet', W: 600, H: 1250, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['fiveDrawers', 1]], lim: { W: [400, 1200], H: [900, 1500], D: [300, 600] } },
  chestDoors: { cat: 'Спальня', name: 'Комод с ящиками и дверцами', type: 'cabinet', W: 1200, H: 850, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['drawers', 1], ['doorShelf', 2]], lim: { W: [600, 2000], H: [500, 1300], D: [300, 600] } },
  bedside: { cat: 'Спальня', name: 'Тумба прикроватная', type: 'cabinet', W: 450, H: 500, D: 400, rules: { base: 'legs', legH: 100 }, sections: [['twoDrawers', 1]], lim: { W: [300, 700], H: [350, 750], D: [300, 500] } },
  bedsideNiche: { cat: 'Спальня', name: 'Тумба прикроватная с нишей', type: 'cabinet', W: 450, H: 500, D: 400, rules: { base: 'legs', legH: 100 }, sections: [['drawerNiche', 1]], lim: { W: [300, 700], H: [350, 750], D: [300, 500] } },
  bedsideWall: { cat: 'Спальня', name: 'Тумба прикроватная подвесная', type: 'cabinet', W: 450, H: 250, D: 350, rules: { base: 'none' }, sections: [['oneDrawer', 1]], lim: { W: [300, 700], H: [180, 450], D: [250, 450] } },
  bedPodium: { cat: 'Спальня', name: 'Кровать-подиум с ящиками (основание)', type: 'cabinet', W: 1640, H: 400, D: 2040, rules: { plinth: 60, back: 0 }, sections: [['oneDrawer', 1], ['oneDrawer', 1]], lim: { W: [900, 2100], H: [300, 550], D: [1900, 2200] } },
  // ---------- Гостиная ----------
  tv: { cat: 'Гостиная', name: 'ТВ-тумба', type: 'cabinet', W: 1600, H: 500, D: 400, rules: { base: 'legs', legH: 60 }, sections: [['drawers', 1], ['open', 1], ['drawers', 1]], lim: { W: [600, 3000], H: [250, 800], D: [300, 600] } },
  tvLow: { cat: 'Гостиная', name: 'ТВ-тумба длинная с дверцами', type: 'cabinet', W: 2000, H: 450, D: 400, rules: { base: 'legs', legH: 100 }, sections: [['oneDoor', 2], ['openTwo', 1], ['oneDoor', 2]], lim: { W: [600, 3000], H: [250, 800], D: [300, 600] } },
  tvWall: { cat: 'Гостиная', name: 'ТВ-тумба подвесная с откидными дверцами', type: 'cabinet', W: 1800, H: 380, D: 380, rules: { base: 'none' }, sections: [['oneDoor', 1], ['openOne', 1], ['oneDoor', 1]], tweak: doorsAll('flap'), lim: { W: [600, 3000], H: [250, 600], D: [300, 550] } },
  sideboard: { cat: 'Гостиная', name: 'Буфет (сервант)', type: 'cabinet', W: 1600, H: 850, D: 450, rules: { base: 'legs', legH: 120 }, sections: [['drawerDoor', 1], ['doorShelf', 2], ['drawerDoor', 1]], lim: { W: [800, 2600], H: [600, 1100], D: [350, 600] } },
  highboard: { cat: 'Гостиная', name: 'Хайборд', type: 'cabinet', W: 900, H: 1350, D: 420, rules: { base: 'legs', legH: 120 }, sections: [['doorNiche', 2]], lim: { W: [500, 2000], H: [1000, 1600], D: [300, 550] } },
  barCab: { cat: 'Гостиная', name: 'Барный шкаф с подсветкой', type: 'cabinet', W: 800, H: 1800, D: 450, rules: { plinth: 60 }, sections: [['barNiche', 2]], lim: { W: [500, 1600], H: [1200, 2400], D: [350, 600] } },
  consoleCab: { cat: 'Гостиная', name: 'Комод-консоль узкий', type: 'cabinet', W: 1000, H: 800, D: 300, rules: { base: 'legs', legH: 150 }, sections: [['twoDrawers', 1], ['twoDrawers', 1]], lim: { W: [500, 1800], H: [600, 1000], D: [250, 450] } },
  shelving: { cat: 'Гостиная', name: 'Стеллаж', type: 'cabinet', W: 1200, H: 2000, D: 350, rules: { base: 'plinth', plinth: 60 }, sections: [['open', 1], ['open', 1], ['open', 1]], lim: { W: [300, 3000], H: [300, 2800], D: [200, 600] } },
  shelvingLow: { cat: 'Гостиная', name: 'Стеллаж низкий', type: 'cabinet', W: 1200, H: 800, D: 350, rules: { base: 'plinth', plinth: 60 }, sections: [['openTwo', 1], ['openTwo', 1], ['openTwo', 1]], lim: { W: [300, 3000], H: [300, 2800], D: [200, 600] } },
  cubes: { cat: 'Гостиная', name: 'Стеллаж-ячейки 4 × 4', type: 'cabinet', W: 1500, H: 1500, D: 380, rules: { base: 'plinth', plinth: 40 }, sections: [['open', 1], ['open', 1], ['open', 1], ['open', 1]], lim: { W: [300, 3000], H: [300, 2800], D: [200, 600] } },
  wallShelf: { cat: 'Гостиная', name: 'Полка навесная', type: 'cabinet', W: 900, H: 300, D: 250, rules: { base: 'none', back: 0 }, sections: [['openOne', 1], ['openOne', 1]], lim: { W: [300, 2000], H: [150, 600], D: [150, 350] } },
  wallCabLiving: { cat: 'Гостиная', name: 'Навесной шкаф с откидной дверцей', type: 'cabinet', W: 1200, H: 400, D: 350, rules: { base: 'none' }, sections: [['oneDoor', 1], ['oneDoor', 1]], tweak: doorsAll('flap'), lim: { W: [400, 2400], H: [250, 700], D: [250, 450] } },
  // ---------- Кухня: нижние ----------
  kitchenBase: { cat: 'Кухня: нижние', name: 'Тумба кухонная', type: 'cabinet', W: 600, H: 850, D: 560, rules: KB, sections: [['shelfDoorTop', 1]], lim: KBL },
  kitchenDoor2: { cat: 'Кухня: нижние', name: 'Тумба с двумя дверями', type: 'cabinet', W: 800, H: 850, D: 560, rules: KB, sections: [['doorShelf', 2]], lim: KBL },
  kitchenDrawerDoor: { cat: 'Кухня: нижние', name: 'Тумба: ящик и дверь', type: 'cabinet', W: 600, H: 850, D: 560, rules: KB, sections: [['drawerDoor', 1]], lim: KBL },
  hobBase: { cat: 'Кухня: нижние', name: 'Тумба под варочную панель', type: 'cabinet', W: 600, H: 850, D: 560, rules: KB, sections: [['twoDrawers', 1]], lim: { W: [450, 900], H: [700, 950], D: [450, 700] } },
  kitchenDrawers: { cat: 'Кухня: нижние', name: 'Тумба кухонная с ящиками', type: 'cabinet', W: 600, H: 850, D: 560, rules: KB, sections: [['threeDrawers', 1]], lim: { W: [300, 1200], H: [700, 950], D: [450, 700] } },
  kitchen4: { cat: 'Кухня: нижние', name: 'Тумба с 4 ящиками', type: 'cabinet', W: 500, H: 850, D: 560, rules: KB, sections: [['drawers', 1]], lim: { W: [300, 1200], H: [700, 950], D: [450, 700] } },
  kitchenWide: { cat: 'Кухня: нижние', name: 'Тумба широкая с ящиками', type: 'cabinet', W: 1000, H: 850, D: 560, rules: KB, sections: [['twoDrawers', 1]], lim: KBL },
  sinkBase: { cat: 'Кухня: нижние', name: 'Тумба под мойку', type: 'cabinet', W: 800, H: 850, D: 560, rules: { ...KB, back: 0 }, sections: [['oneDoor', 2]], lim: { W: [450, 1200], H: [700, 950], D: [450, 700] } },
  ovenBase: { cat: 'Кухня: нижние', name: 'Тумба под духовку', type: 'cabinet', W: 600, H: 850, D: 560, rules: { ...KB, back: 0 }, vent: true, sections: [['ovenNiche', 1]], lim: { W: [560, 650], H: [700, 950], D: [500, 700] } },
  bottle: { cat: 'Кухня: нижние', name: 'Бутылочница', type: 'cabinet', W: 300, H: 850, D: 560, rules: KB, sections: [['doorShelf', 1]], lim: { W: [150, 400], H: [700, 950], D: [450, 700] } },
  kitchenEnd: { cat: 'Кухня: нижние', name: 'Тумба торцевая открытая', type: 'cabinet', W: 300, H: 850, D: 560, rules: KB, sections: [['openTwo', 1]], lim: { W: [150, 600], H: [700, 950], D: [300, 700] } },
  barCounter: { cat: 'Кухня: нижние', name: 'Барная стойка', type: 'cabinet', W: 1400, H: 1050, D: 450, rules: { ...KB, topOverFront: 250 }, sections: [['doorShelf', 2], ['doorShelf', 2]], lim: { W: [800, 3000], H: [950, 1150], D: [300, 700] } },
  kitchenCorner: { cat: 'Кухня: нижние', name: 'Угловой модуль', type: 'corner', W: 900, H: 850, D: 900, rules: KB, corner: { k: 'L', d: 560, shelves: 1 }, lim: { W: [800, 1300], H: [700, 950], D: [450, 1300] } },
  kitchenCornerDiag: { cat: 'Кухня: нижние', name: 'Угловой диагональный', type: 'corner', W: 900, H: 850, D: 900, rules: KB, corner: { k: 'diag', d: 560, shelves: 1 }, lim: { W: [800, 1300], H: [700, 950], D: [450, 1300] } },
  kitchenCornerBlind: { cat: 'Кухня: нижние', name: 'Угловой глухой', type: 'corner', W: 1050, H: 850, D: 560, rules: KB, corner: { k: 'blind', d: 560, blind: 630, shelves: 1 }, lim: { W: [800, 1400], H: [700, 950], D: [450, 1300] } },
  kitchenEndSkew: { cat: 'Кухня: нижние', name: 'Торцевой скошенный', type: 'corner', W: 300, H: 850, D: 560, rules: KB, corner: { k: 'end', d: 280, shelves: 1 }, lim: { W: [200, 600], H: [700, 950], D: [300, 700] } },
  // ---------- Кухня: верхние ----------
  wallCorner: { cat: 'Кухня: верхние', name: 'Навесной угловой', type: 'corner', W: 620, H: 720, D: 620, rules: KW, corner: { k: 'L', d: 320, shelves: 2 }, lim: { W: [550, 900], H: [250, 1000], D: [200, 900] } },
  wallCornerDiag: { cat: 'Кухня: верхние', name: 'Навесной угловой диагональный', type: 'corner', W: 620, H: 720, D: 620, rules: KW, corner: { k: 'diag', d: 320, shelves: 2 }, lim: { W: [550, 900], H: [250, 1000], D: [200, 900] } },
  wall: { cat: 'Кухня: верхние', name: 'Шкаф навесной', type: 'cabinet', W: 800, H: 720, D: 320, rules: KW, sections: [['shelves', 2]], lim: KWL },
  wallOne: { cat: 'Кухня: верхние', name: 'Навесной однодверный', type: 'cabinet', W: 400, H: 720, D: 320, rules: KW, sections: [['shelves', 1]], lim: KWL },
  wallTall: { cat: 'Кухня: верхние', name: 'Навесной высокий', type: 'cabinet', W: 600, H: 920, D: 320, rules: KW, sections: [['shelves', 1]], lim: KWL },
  wallGlass: { cat: 'Кухня: верхние', name: 'Навесной со стеклом', type: 'cabinet', W: 800, H: 720, D: 320, rules: KW, sections: [['shelves', 2]], style: { front: 'glass' }, lim: KWL },
  wallDryer: { cat: 'Кухня: верхние', name: 'Навесной с сушкой для посуды', type: 'cabinet', W: 800, H: 720, D: 320, rules: { ...KW, back: 0 }, sections: [['dryer', 2]], lim: KWL },
  wallLift: { cat: 'Кухня: верхние', name: 'Навесной с подъёмной дверью', type: 'cabinet', W: 800, H: 360, D: 320, rules: KW, sections: [['oneDoor', 1]], tweak: door0('lift'), lim: { W: [300, 1200], H: [250, 600], D: [250, 450] } },
  wallLift2: { cat: 'Кухня: верхние', name: 'Навесной с двумя подъёмными фасадами', type: 'cabinet', W: 800, H: 720, D: 320, rules: KW, sections: [['liftTwo', 1]], tweak: doorsAll('lift'), lim: KWL },
  wallHood: { cat: 'Кухня: верхние', name: 'Шкаф над вытяжкой', type: 'cabinet', W: 600, H: 400, D: 320, rules: KW, sections: [['oneDoor', 1]], tweak: door0('lift'), lim: { W: [500, 1000], H: [250, 600], D: [250, 450] } },
  wallFlap: { cat: 'Кухня: верхние', name: 'Навесной с откидной дверью', type: 'cabinet', W: 800, H: 360, D: 320, rules: KW, sections: [['oneDoor', 1]], tweak: door0('flap'), lim: { W: [300, 1200], H: [250, 600], D: [250, 450] } },
  wallOpen: { cat: 'Кухня: верхние', name: 'Навесная открытая полка', type: 'cabinet', W: 600, H: 720, D: 320, rules: KW, sections: [['open', 1]], lim: { W: [200, 1200], H: [250, 1000], D: [150, 450] } },
  wallOpenBottom: { cat: 'Кухня: верхние', name: 'Навесной с нишей снизу', type: 'cabinet', W: 600, H: 720, D: 320, rules: KW, sections: [['wallOpenBottom', 2]], lim: KWL },
  // ---------- Кухня: пеналы и острова ----------
  kitchenPencil: { cat: 'Кухня: пеналы и острова', name: 'Пенал кухонный', type: 'cabinet', W: 600, H: 2100, D: 560, rules: KT, sections: [['pantry', 1]], lim: KTL },
  fridgeTall: { cat: 'Кухня: пеналы и острова', name: 'Пенал под встроенный холодильник', type: 'cabinet', W: 600, H: 2150, D: 580, rules: { ...KT, back: 0 }, vent: true, sections: [['fridge', 1]], lim: KTL },
  ovenTall: { cat: 'Кухня: пеналы и острова', name: 'Пенал под духовку и СВЧ', type: 'cabinet', W: 600, H: 2150, D: 580, rules: { ...KT, back: 0 }, vent: true, sections: [['ovenTall', 1]], lim: KTL },
  ovenTallOne: { cat: 'Кухня: пеналы и острова', name: 'Пенал под духовку с ящиками', type: 'cabinet', W: 600, H: 2150, D: 580, rules: { ...KT, back: 0 }, vent: true, sections: [['ovenTallOne', 1]], lim: KTL },
  pantryInner: { cat: 'Кухня: пеналы и острова', name: 'Пенал с внутренними ящиками', type: 'cabinet', W: 600, H: 2150, D: 580, rules: KT, sections: [['pantryInner', 1]], lim: KTL },
  island: { cat: 'Кухня: пеналы и острова', name: 'Остров кухонный', type: 'cabinet', W: 1800, H: 900, D: 600, rules: { base: 'legs', legH: 100, top: 'countertop', topOverFront: 40 }, sections: [['threeDrawers', 1], ['doorShelf', 2], ['threeDrawers', 1]], lim: { W: [900, 3000], H: [750, 1000], D: [500, 1200] } },
  islandRound: { cat: 'Кухня: пеналы и острова', name: 'Остров с круглым торцом', type: 'cabinet', W: 2500, H: 920, D: 600, rules: { base: 'plinth', plinth: 100, plinthSetback: 60, top: 'countertop', topT: 30, topOverFront: 30, topOverSide: 0, back: 1 }, sections: [['doorShelf', 1], ['threeDrawers', 1], ['threeDrawers', 1], ['doorShelf', 1]],
    tweak: (m) => { m.island = { ...ISLAND_DEFAULT }; m.decor = { body: 'white', front: 'walnut', top: 'marbleW', trim: 'brass', clad: 'powder' }; m.style.handle = 'push'; }, lim: { W: [1500, 4000], H: [800, 1000], D: [450, 900] } },
  // ---------- Ванная ----------
  bathSink: { cat: 'Ванная', name: 'Тумба под раковину', type: 'cabinet', W: 600, H: 800, D: 450, rules: { base: 'legs', legH: 100, back: 0 }, sections: [['oneDoor', 2]], lim: { W: [400, 1200], H: [600, 950], D: [350, 600] } },
  bathSinkDrawers: { cat: 'Ванная', name: 'Тумба под раковину с ящиками', type: 'cabinet', W: 800, H: 800, D: 460, rules: { base: 'legs', legH: 100, back: 0 }, sections: [['twoDrawers', 1]], lim: { W: [400, 1400], H: [600, 950], D: [350, 600] } },
  bathWallSink: { cat: 'Ванная', name: 'Тумба подвесная под раковину', type: 'cabinet', W: 800, H: 500, D: 460, rules: { base: 'none', back: 0 }, sections: [['twoDrawers', 1]], lim: { W: [400, 1400], H: [350, 700], D: [350, 600] } },
  bathMirror: { cat: 'Ванная', name: 'Шкаф зеркальный навесной', type: 'cabinet', W: 600, H: 700, D: 160, rules: { base: 'none' }, sections: [['shelves', 2]], tweak: (m) => { m.sections.forEach((s) => s.comps.forEach((c) => { c.acc = ['mirror']; })); }, lim: { W: [300, 1200], H: [400, 900], D: [100, 250] } },
  bathWall: { cat: 'Ванная', name: 'Шкаф навесной для ванной', type: 'cabinet', W: 600, H: 700, D: 250, rules: { base: 'none' }, sections: [['shelves', 2]], lim: { W: [300, 1200], H: [400, 1000], D: [150, 350] } },
  bathPencil: { cat: 'Ванная', name: 'Пенал для ванной', type: 'cabinet', W: 350, H: 1700, D: 300, rules: { base: 'legs', legH: 100 }, sections: [['shelves', 1]], lim: { W: [250, 600], H: [1000, 2200], D: [200, 450] } },
  bathLaundry: { cat: 'Ванная', name: 'Пенал с корзиной для белья', type: 'cabinet', W: 450, H: 1800, D: 450, rules: { base: 'legs', legH: 100 }, sections: [['laundry', 1]], lim: { W: [300, 700], H: [1000, 2200], D: [300, 500] } },
  bathWasher: { cat: 'Ванная', name: 'Шкаф над стиральной машиной', type: 'cabinet', W: 650, H: 2100, D: 620, rules: { plinth: 60, back: 0 }, sections: [['washer', 2]], lim: { W: [600, 1200], H: [1600, 2500], D: [550, 700] } },
  bathOpen: { cat: 'Ванная', name: 'Полка открытая для ванной', type: 'cabinet', W: 600, H: 400, D: 200, rules: { base: 'none' }, sections: [['openTwo', 1]], lim: { W: [300, 1200], H: [250, 800], D: [120, 350] } },
  // ---------- Офис ----------
  officeCab: { cat: 'Офис', name: 'Шкаф для документов', type: 'cabinet', W: 800, H: 2000, D: 400, rules: { plinth: 60 }, sections: [['bookDoors', 2]], lim: { W: [400, 1600], H: [1000, 2400], D: [300, 600] } },
  officeOpen: { cat: 'Офис', name: 'Стеллаж для документов', type: 'cabinet', W: 900, H: 2000, D: 400, rules: { plinth: 60 }, sections: [['open', 1], ['open', 1]], lim: { W: [400, 1800], H: [1000, 2400], D: [300, 600] } },
  officeLow: { cat: 'Офис', name: 'Шкаф низкий с дверцами', type: 'cabinet', W: 800, H: 750, D: 400, rules: { base: 'legs', legH: 60 }, sections: [['doorShelf', 2]], lim: { W: [400, 1600], H: [600, 1100], D: [300, 600] } },
  officeWardrobe: { cat: 'Офис', name: 'Шкаф для одежды офисный', type: 'cabinet', W: 600, H: 2000, D: 600, rules: { plinth: 60 }, sections: [['rail', 1]], lim: WL },
  pedestal: { cat: 'Офис', name: 'Тумба офисная', type: 'cabinet', W: 400, H: 600, D: 500, rules: { base: 'legs', legH: 60 }, sections: [['threeDrawers', 1]], lim: { W: [300, 600], H: [450, 750], D: [400, 650] } },
  filing: { cat: 'Офис', name: 'Картотека на 4 ящика', type: 'cabinet', W: 500, H: 1300, D: 600, rules: { plinth: 60 }, sections: [['drawers', 1]], lim: { W: [400, 800], H: [700, 1500], D: [450, 700] } },
  // ---------- Детская ----------
  kidsWardrobe: { cat: 'Детская', name: 'Шкаф детский', type: 'cabinet', W: 1000, H: 1800, D: 500, rules: {}, sections: [['rail', 1], ['shelves', 1]], lim: { W: [500, 2000], H: [1200, 2200], D: [350, 600] } },
  kidsChest: { cat: 'Детская', name: 'Комод детский', type: 'cabinet', W: 800, H: 850, D: 450, rules: { plinth: 60 }, sections: [['drawers', 1]], lim: { W: [400, 1600], H: [500, 1100], D: [300, 550] } },
  toys: { cat: 'Детская', name: 'Стеллаж для игрушек', type: 'cabinet', W: 1000, H: 800, D: 350, rules: { plinth: 40 }, sections: [['openTwo', 1], ['drawersOpen', 1], ['openTwo', 1]], lim: { W: [400, 2000], H: [500, 1300], D: [250, 450] } },
  kidsBook: { cat: 'Детская', name: 'Стеллаж книжный детский', type: 'cabinet', W: 600, H: 1600, D: 300, rules: { plinth: 60 }, sections: [['bookDoors', 1]], lim: { W: [400, 1200], H: [1000, 2000], D: [250, 400] } },
  // ---------- Столы ----------
  desk: { cat: 'Столы', name: 'Стол письменный', type: 'table', W: 1200, H: 750, D: 600, lim: { W: [600, 2400], H: [600, 800], D: [400, 900] } },
  computerDesk: { cat: 'Столы', name: 'Стол компьютерный глубокий', type: 'table', W: 1200, H: 750, D: 750, lim: { W: [600, 2400], H: [600, 800], D: [400, 900] } },
  kidsDesk: { cat: 'Столы', name: 'Стол детский', type: 'table', W: 1000, H: 650, D: 550, lim: { W: [600, 1600], H: [500, 800], D: [400, 800] } },
  dining: { cat: 'Столы', name: 'Стол обеденный', type: 'table', W: 1200, H: 750, D: 800, rules: { modesty: 100, modestyInset: 300, legInset: 80 }, lim: { W: [700, 2600], H: [700, 800], D: [600, 1200] } },
  barTable: { cat: 'Столы', name: 'Стол барный', type: 'table', W: 1200, H: 1050, D: 600, rules: { modesty: 150, modestyInset: 200, legInset: 60 }, hRange: [950, 1150], lim: { W: [600, 2400], H: [950, 1150], D: [400, 900] } },
  coffee: { cat: 'Столы', name: 'Столик журнальный', type: 'table', W: 1000, H: 450, D: 600, rules: { modesty: 0, legInset: 40 }, hRange: [350, 600], lim: { W: [400, 1600], H: [350, 600], D: [350, 900] } },
  sideTable: { cat: 'Столы', name: 'Столик приставной', type: 'table', W: 500, H: 550, D: 400, rules: { modesty: 0, legInset: 30 }, hRange: [400, 700], lim: { W: [300, 800], H: [400, 700], D: [300, 600] } },
  console: { cat: 'Столы', name: 'Стол-консоль', type: 'table', W: 1000, H: 800, D: 350, rules: { modesty: 150, modestyInset: 0, legInset: 20 }, hRange: [700, 900], lim: { W: [600, 2000], H: [700, 950], D: [250, 450] } },
  dressingTable: { cat: 'Столы', name: 'Туалетный столик', type: 'table', W: 1000, H: 750, D: 450, rules: { modesty: 150, modestyInset: 0, legInset: 40 }, lim: { W: [600, 1600], H: [700, 800], D: [350, 600] } },
  free: { cat: 'Своё', name: 'Своё изделие (с нуля)', type: 'free', W: 800, H: 800, D: 400 },
};
// вторая часть каталога (catalog.js) — перед «Своим изделием»
{ const own = PRODUCTS.free; delete PRODUCTS.free; Object.assign(PRODUCTS, catalogRows(), { free: own }); }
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
    P('Бок левый', 'x', [0, 0, b, t, H, D - b], [2, 0, 0, 2]),
    P('Бок правый', 'x', [W - t, 0, b, t, H, D - b], [2, 0, 0, 2]),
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
    decor: { body: over.body || P.decor?.body || 'white', front: over.front || P.decor?.front || 'white' },
  };
  if (P.style) base.style = { ...base.style, ...P.style };
  if (P.type === 'corner') { const m = { ...base, rules: { ...DEFAULT_RULES, ...(P.rules || {}), ...(over.t ? { t: +over.t } : {}) }, sections: [], corner: { ...P.corner, ...(over.corner || {}) } }; return m; }
  if (P.type === 'table') return { ...base, rules: { ...DEFAULT_TABLE, ...(P.rules || {}) }, sections: [], ...(P.frame ? { frame: { ...P.frame } } : {}) };
  if (P.type === 'free') return { ...base, rules: { ...DEFAULT_FREE, ...(over.t ? { t: +over.t } : {}) }, sections: [], free: over.empty ? [] : freeBox(base.W, base.H, base.D, +over.t || DEFAULT_FREE.t), hwFree: [] };
  const rules = { ...DEFAULT_RULES, ...P.rules };
  if (over.t) rules.t = +over.t;
  const n = +over.sections || P.sections.length;
  const tpl = over.preset ? Array.from({ length: n }, () => [over.preset, P.sections[0][1]]) : Array.from({ length: n }, (_, i) => P.sections[i % P.sections.length]);
  const m = { ...base, rules, sections: tpl.map(([key, leaves, w]) => { const sc = presetSection(key, over.doors === false ? 'open' : 'door', +over.leaves || leaves); if (w && !over.preset && !over.sections) { sc.w = w; sc.fixed = true; } return sc; }) };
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
  if (m.slope) { const h = +m.slope.h; if (h > 0) m.slope = { side: m.slope.side === 'l' ? 'l' : 'r', h }; else delete m.slope; }
  if (m.hwAdd) m.hwAdd = (Array.isArray(m.hwAdd) ? m.hwAdd : []).filter((a) => a && a.name).map((a) => ({ ...a, name: String(a.name), n: Math.max(0, +a.n || 0) }));
  m.decor ||= { body: 'white', front: 'white' };
  m.rules = { ...(m.type === 'table' ? DEFAULT_TABLE : m.type === 'free' ? DEFAULT_FREE : DEFAULT_RULES), ...(m.rules || {}) };
  m.free ||= []; // в шкафу — детали, добавленные вручную
  if (m.type === 'free') m.hwFree ||= [];
  m.ops ||= {}; m.fit ||= []; m.edit ||= {}; m.joints ||= {}; m.groups ||= [];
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
  m.free = r.parts.map((p) => { const { shape, ops, ...q } = JSON.parse(JSON.stringify(p)), fp = freePart(q); delete fp.T; if (shape) (m.shape ||= {})[fp.id] = shape; if (ops) (m.ops ||= {})[fp.id] = ops; if (colors[p.matName]) m.paint[fp.id] = colors[p.matName]; return fp; });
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
  // крепёж стыков, петли, ручки и своя фурнитура пересчитаются сами — в список «вручную» не кладём
  const auto = new Set([...Object.values(HINGE_KINDS).flatMap((k) => { const n = `Петля ${k.toLowerCase()}`; return [n, hwName(m, n)]; }), ...Object.values(JOINTS).flatMap((j) => j.hw.map(([n]) => n)), ...(m.fit || []).map((f) => fitName(f)), ...Object.values(HANDLES).map((h) => h.hw)]);
  const hwFree = Object.entries(built.hardware).filter(([k]) => !auto.has(k)).map(([name, n]) => ({ name, n }));
  const thin = (p) => { const [, , , w, h, d] = p.box; const ds = [w, h, d].map((v) => Math.abs(v - p.T)); return 'xyz'[ds.indexOf(Math.min(...ds))]; };
  const paint = {}, sides = {}, shape = {}, ops = {}, ids = new Map();
  const free = parts.map((p) => {
    const fp = freePart({ name: p.name, mat: p.mat, ax: thin(p), box: [...p.box], edges: [...p.edges], role: p.name === 'Дверь' && p.hinge ? 'door' : 'panel', hinge: p.hinge });
    if (m.paint?.[p.key]) paint[fp.id] = m.paint[p.key];
    if (p.sides) sides[fp.id] = Object.fromEntries(Object.entries(p.sides).map(([k, d]) => [k, d.key]));
    const own = m.shape?.[p.key] || p.form; // контур по правилам (угол, скат, ступень) становится своим
    if (own || p.tilt) shape[fp.id] = JSON.parse(JSON.stringify({ ...own, ...(p.tilt ? { tilt: p.tilt } : {}) }));
    if (m.ops?.[p.key]?.length) ops[fp.id] = JSON.parse(JSON.stringify(m.ops[p.key]));
    ids.set(p.key, fp.id);
    return fp;
  });
  // фурнитура, поставленная вручную, переезжает вместе с деталями (и снова посчитается сама)
  const fit = (m.fit || []).filter((f) => ids.has(f.key)).map((f) => ({ ...JSON.parse(JSON.stringify(f)), key: ids.get(f.key) }));
  return { ...m, version: 2, kind: 'free', type: 'free', rules: { ...DEFAULT_FREE, t: m.rules.t || 18 }, sections: [], doorCfg: {}, paint, sides, shape, ops, fit, free, hwFree, hwAdd: [] };
}
