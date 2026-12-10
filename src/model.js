// Описание изделия (проект). Все размеры в миллиметрах.
// Шкаф = корпус + секции слева направо; секция = отсеки снизу вверх, разделённые полками.

export const DECORS = {
  white: { name: 'Белый', color: '#f2f1ed' },
  sonoma: { name: 'Дуб сонома', color: '#d8bf96' },
  grey: { name: 'Серый графит', color: '#6b6e73' },
  wenge: { name: 'Венге', color: '#4a3528' },
  beige: { name: 'Кашемир', color: '#d9cfc1' },
};

export const FILLS = {
  none: 'Пусто',
  rail: 'Штанга',
  drawers: 'Ящики',
};

export const FRONTS = {
  door: 'Дверь',
  drawer: 'Фасады ящиков',
  open: 'Открыто',
};

let uid = 0;
export const newId = (p = 'x') => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;

export function compartment(h, fill = 'none', fixed = false, extra = {}) {
  return { id: newId('c'), h, fixed, fill, drawers: fill === 'drawers' ? 2 : 0, ...extra };
}

export function section(w, comps, leaves = 2, fixed = false) {
  return { id: newId('s'), w, fixed, leaves, comps };
}

// Значения по умолчанию для правил (меняются в окне «Параметры правил»).
export const DEFAULT_RULES = {
  t: 18,            // толщина корпуса (ЛДСП)
  tFront: 18,       // толщина фасадов
  tBox: 16,         // толщина ЛДСП ящиков
  tBack: 4,         // задняя стенка ХДФ/ДВП
  plinth: 90,       // высота цоколя
  plinthSetback: 0, // отступ цоколя от переднего края
  gap: 3,           // зазор между фасадами
  shelfSetback: 20, // отступ полки от переднего края
  runnerGap: 13,    // зазор под направляющую с каждой стороны ящика
  edgeVisible: 2,   // кромка на видимых торцах
  edgeHidden: 0.4,  // кромка на скрытых торцах
  sheetL: 2800, sheetW: 2070, // формат листа
};

// Пример из чертежа 30605977.000_СБ: шкаф 1800 × 2694 × 570, две секции,
// вверху по две двери на секцию, внизу по три ящика.
export function exampleWardrobe() {
  const sec = () => section(0, [
    compartment(760, 'drawers', false, { front: 'drawer', drawers: 3 }),
    compartment(130, 'none', true, { front: 'door' }),
    compartment(995, 'rail', false, { front: 'door' }),
    compartment(290, 'none', true, { front: 'door' }),
    compartment(290, 'none', true, { front: 'door' }),
  ], 2);
  return {
    version: 1,
    name: 'Шкаф 30605977',
    W: 1800, H: 2694, D: 570,
    linked: true,
    rules: { ...DEFAULT_RULES },
    decor: { body: 'white', front: 'white' },
    sections: [sec(), sec()],
  };
}

// Новый проект по ответам мастера.
export function fromWizard(a) {
  const n = Math.max(1, a.sections | 0);
  const mk = () => {
    const comps = [];
    if (a.drawers > 0) comps.push(compartment(240 * a.drawers + 40, 'drawers', false, { front: 'drawer', drawers: a.drawers }));
    comps.push(compartment(1000, a.rail ? 'rail' : 'none', false, { front: a.doors ? 'door' : 'open' }));
    for (let i = 0; i < (a.shelves | 0); i++) comps.push(compartment(300, 'none', false, { front: a.doors ? 'door' : 'open' }));
    return section(0, comps, a.leaves | 0 || 1);
  };
  return {
    version: 1,
    name: a.name || 'Новый шкаф',
    W: +a.W, H: +a.H, D: +a.D,
    linked: true,
    rules: { ...DEFAULT_RULES, t: +a.t || 18, plinth: Number.isFinite(+a.plinth) ? +a.plinth : 90, gap: +a.gap || 3 },
    decor: { body: a.body || 'white', front: a.front || 'white' },
    sections: Array.from({ length: n }, mk),
  };
}
