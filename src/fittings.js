// Фурнитура, поставленная вручную на деталь: m.fit = [{ id, k, key, x, y, ax, ay, rot, side, p:{…}, col, name? }].
// k — вид из FITS, key — деталь (двигается вместе с ней: ручка едет с дверью), x/y/ax/ay — как у обработки (machine.js),
// side '+' | '-' — с какой пласти стоит. Модели свои, параметрические: размеры меняются — меняются 3D, присадка и спецификация.
// Местные координаты примитивов: a — по горизонтали чертежа детали, b — по вертикали, n — наружу от пласти, мм.
import { nearSide, opCenter, setCenter, sizeHV } from './machine.js';

export const FIT_COLORS = { steel: 'сталь', nickel: 'никель', black: 'чёрный', brass: 'латунь', white: 'белый' };
export const FIT_CATS = { handle: 'Ручки', join: 'Крепёж и петли', base: 'Опоры', cable: 'Провода и вентиляция', light: 'Свет', store: 'Крючки и штанги', trim: 'Карнизы и профили', own: 'Своё' };

const cyl = (a, b, r, m, r2) => ({ t: 'cyl', a, b, r, ...(r2 != null ? { r2 } : {}), ...(m ? { m } : {}) });
const box = (a, b, n, w, h, d, r = 0, m) => ({ t: r ? 'rbox' : 'box', box: [a, b, n, w, h, d], ...(r ? { r } : {}), ...(m ? { m } : {}) });
const ctr = (n, w, h, d, r, m, a = 0, b = 0) => box(a - w / 2, b - h / 2, n, w, h, d, r, m);
const hole = (x, y, d, depth = 0) => ({ t: 'hole', x, y, d, depth });
const N = (label, def, min, max, step = 1) => ({ label, def, min, max, step });
const S = (label, def, opts) => ({ label, def, opts });
// потай со шлицем: видимая головка самореза
const screw = (a, b, n) => cyl([a, b, n], [a, b, n + 0.8], 3.6, 'screw');

export const FITS = {
  bar: {
    cat: 'handle', name: 'Ручка-скоба', col: 'black', ps: { len: N('Межцентровое', 128, 32, 1200), h: N('Вылет', 32, 15, 80), d: N('Толщина', 10, 5, 30), form: S('Сечение', 'round', { round: 'Круглое', square: 'Квадратное' }) },
    title: (p) => `${p.len} мм`, ops: (p) => [hole(-p.len / 2, 0, 5), hole(p.len / 2, 0, 5)],
    prims: (p) => {
      const e = p.len / 2, r = p.d / 2;
      if (p.form === 'square') return [box(-e - r, -r, p.h - p.d, p.len + p.d, p.d, p.d, 1), ctr(0, p.d, p.d, p.h - p.d + 1, 1, null, -e), ctr(0, p.d, p.d, p.h - p.d + 1, 1, null, e)];
      return [cyl([-e - p.d * 1.6, 0, p.h - r], [e + p.d * 1.6, 0, p.h - r], r), cyl([-e, 0, 0], [-e, 0, p.h - r], r * 0.75), cyl([e, 0, 0], [e, 0, p.h - r], r * 0.75)];
    },
  },
  knob: {
    cat: 'handle', name: 'Ручка-кнопка', col: 'brass', ps: { d: N('Диаметр', 30, 10, 80), h: N('Вылет', 26, 12, 60) },
    title: (p) => `Ø${p.d}`, ops: () => [hole(0, 0, 5)],
    prims: (p) => [cyl([0, 0, 0], [0, 0, p.h * 0.55], p.d * 0.2, null, p.d * 0.27), cyl([0, 0, p.h * 0.5], [0, 0, p.h * 0.62], p.d * 0.3, null, p.d / 2), cyl([0, 0, p.h * 0.62], [0, 0, p.h], p.d / 2, null, p.d * 0.42)],
  },
  shell: {
    cat: 'handle', name: 'Ручка врезная', col: 'black', ps: { len: N('Длина', 160, 40, 600), w: N('Ширина', 40, 15, 120), depth: N('Глубина врезки', 11, 5, 30) },
    title: (p) => `${p.len}×${p.w} мм`, ops: (p) => [{ t: 'rect', x: 0, y: 0, w: p.len, h: p.w, r: 5, depth: p.depth }],
    // чаша: дно и борта внутри кармана, тонкий фланец снаружи
    prims: (p) => { const l = p.len, w = p.w, d = p.depth, k = 2; return [ctr(-d + 0.2, l - 1, w - 1, 1.2), ...[[0, w / 2 - k / 2, l, k], [0, -w / 2 + k / 2, l, k], [l / 2 - k / 2, 0, k, w], [-l / 2 + k / 2, 0, k, w]].map(([a, b, ww, hh]) => ctr(-d + 0.3, ww - 0.6, hh, d + 0.7, 0, null, a, b)),
      ...[[0, w / 2 + 1, l + 8, 5], [0, -w / 2 - 1, l + 8, 5], [l / 2 + 1, 0, 5, w], [-l / 2 - 1, 0, 5, w]].map(([a, b, ww, hh]) => ctr(0, ww, hh, 1.4, 0.5, null, a, b))]; },
  },
  hinge: {
    cat: 'join', name: 'Петля накладная', col: 'nickel', ps: { d: N('Чашка', 35, 26, 40), depth: N('Глубина чашки', 12, 8, 15) },
    title: () => '', noCol: true, ops: (p) => [hole(0, 0, p.d, p.depth)],
    prims: (p) => [cyl([0, 0, -1], [0, 0, 1.2], p.d / 2), box(4, -24, 0, 11, 48, 1.3, 0.6), screw(9.5, 18, 1.3), screw(9.5, -18, 1.3), box(-p.d * 0.9 - 40, -8.5, 6, 62, 17, 11, 3)],
  },
  angle: {
    cat: 'join', name: 'Уголок', col: 'steel', ps: { a: N('Полка на детали', 40, 10, 300), b: N('Полка наружу', 40, 10, 300), w: N('Ширина', 40, 10, 300), t: N('Толщина', 2, 1, 8, 0.5) },
    title: (p) => `${p.a}×${p.b}×${p.w} мм`, ops: (p) => [hole(-p.w / 4, p.a * 0.6, 3, 12), hole(p.w / 4, p.a * 0.6, 3, 12)],
    prims: (p) => [box(-p.w / 2, 0, 0, p.w, p.a, p.t, 0.4), box(-p.w / 2, 0, 0, p.w, p.t, p.b, 0.4), screw(-p.w / 4, p.a * 0.6, p.t), screw(p.w / 4, p.a * 0.6, p.t)],
  },
  pin: {
    cat: 'join', name: 'Полкодержатель', col: 'nickel', ps: { d: N('Диаметр', 5, 3, 10), l: N('Вылет', 10, 5, 40) },
    title: (p) => `Ø${p.d}`, ops: (p) => [hole(0, 0, p.d, 10)], prims: (p) => [cyl([0, 0, 0], [0, 0, p.l], p.d / 2), cyl([0, 0, 0], [0, 0, 1.5], p.d * 0.9)],
  },
  glassclip: {
    cat: 'join', name: 'Полкодержатель для стекла', col: 'nickel', ps: { t: N('Толщина стекла', 6, 4, 12), l: N('Вылет', 16, 8, 40) },
    title: (p) => `${p.t} мм`, ops: () => [hole(0, 0, 5, 10)],
    prims: (p) => [box(-7, -4, 0, 14, 4, p.l, 1), box(-7, p.t, 0, 14, 3, p.l, 1), box(-7, -4, 0, 14, p.t + 7, 3, 1), box(-6, 0, 3, 12, 0.6, p.l - 3, 0, 'cap')],
  },
  hidden: {
    cat: 'join', name: 'Менсолодержатель скрытый', col: 'steel', ps: { l: N('Штырь', 100, 60, 250), d: N('Диаметр', 12, 8, 20) },
    title: (p) => `${p.d}×${p.l} мм`, ops: (p) => [hole(0, 0, p.d + 2), hole(-22, 0, 4), hole(22, 0, 4)],
    prims: (p) => [box(-32, -9, 0, 64, 18, 3, 1), cyl([0, 0, 3], [0, 0, p.l], p.d / 2), screw(-22, 0, 3), screw(22, 0, 3)],
  },
  lock: {
    cat: 'join', name: 'Замок мебельный', col: 'nickel', ps: { d: N('Диаметр', 19, 10, 30), l: N('Длина корпуса', 22, 12, 40) },
    title: (p) => `Ø${p.d}`, ops: (p) => [hole(0, 0, p.d)],
    prims: (p, T) => [cyl([0, 0, 0], [0, 0, 2], p.d / 2 + 2), cyl([0, 0, 2], [0, 0, 2.6], p.d / 3, 'dark'), box(-0.8, -4, 2.6, 1.6, 8, 0.3, 0, 'dark'), cyl([0, 0, -T - Math.max(0, p.l - T)], [0, 0, 0], p.d / 2 - 0.3), box(-7, 0, -T - 4, 14, 34, 2, 0.6)],
  },
  push: {
    cat: 'join', name: 'Толкатель push-to-open', col: 'white', ps: { l: N('Длина', 76, 30, 120) },
    title: () => '', ops: (p) => [hole(-p.l * 0.3, 0, 2.5, 10), hole(p.l * 0.3, 0, 2.5, 10)], prims: (p) => [ctr(0, p.l, 14, 13, 3), cyl([p.l / 2, 0, 6.5], [p.l / 2 + 10, 0, 6.5], 4, 'nickel')],
  },
  gas: {
    cat: 'join', name: 'Газлифт', col: 'black', ps: { l: N('Длина', 250, 120, 600), f: N('Усилие, Н', 80, 30, 300, 10) },
    title: (p) => `${p.l} мм, ${p.f} Н`, ops: (p) => [hole(-p.l / 2, 0, 3, 12), hole(p.l / 2, 0, 3, 12)],
    prims: (p) => [cyl([-p.l / 2, 0, 12], [p.l * 0.05, 0, 12], 9), cyl([p.l * 0.05, 0, 12], [p.l / 2, 0, 12], 4, 'nickel'), cyl([-p.l / 2, 0, 0], [-p.l / 2, 0, 12], 7, 'steel'), cyl([p.l / 2, 0, 0], [p.l / 2, 0, 12], 7, 'steel')],
  },
  leg: {
    cat: 'base', name: 'Ножка', col: 'black', ps: { h: N('Высота', 100, 10, 900), d: N('Толщина', 40, 10, 120), form: S('Форма', 'round', { round: 'Круглая', cone: 'Конус', square: 'Квадратная' }) },
    title: (p) => `${p.h} мм`, ops: () => [[-18, -18], [18, -18], [18, 18], [-18, 18]].map(([a, b]) => hole(a, b, 3, 12)),
    prims: (p) => [ctr(0, 56, 56, 2.5, 1), p.form === 'square' ? ctr(2, p.d, p.d, p.h - 2, 1.5) : cyl([0, 0, 2], [0, 0, p.h], p.d / 2, null, p.form === 'cone' ? p.d * 0.3 : p.d / 2)],
  },
  wheel: {
    cat: 'base', name: 'Колесо', col: 'black', ps: { d: N('Диаметр', 50, 25, 125), w: N('Ширина', 22, 12, 45) },
    title: (p) => `Ø${p.d}`, ops: () => [[-20, -14], [20, -14], [20, 14], [-20, 14]].map(([a, b]) => hole(a, b, 3, 12)),
    prims: (p) => [ctr(0, 56, 42, 2.5, 1, 'nickel'), cyl([0, 0, 2], [0, 0, 14], 11, 'nickel'), box(-9, -p.w / 2 - 3, 12, 18, 2.5, p.d * 0.62, 0.8, 'nickel'), box(-9, p.w / 2 + 0.5, 12, 18, 2.5, p.d * 0.62, 0.8, 'nickel'), box(-9, -p.w / 2 - 3, 12, 18, p.w + 6, 2.5, 0.8, 'nickel'), cyl([0, -p.w / 2, 18 + p.d / 2], [0, p.w / 2, 18 + p.d / 2], p.d / 2)],
  },
  grommet: {
    cat: 'cable', name: 'Заглушка кабель-канала', col: 'black', ps: { d: N('Диаметр', 60, 30, 120) },
    title: (p) => `Ø${p.d}`, ops: (p) => [hole(0, 0, p.d)],
    prims: (p) => [cyl([0, 0, 0], [0, 0, 2.5], p.d / 2 + 4), cyl([0, 0, -14], [0, 0, 0], p.d / 2 - 0.3), box(-p.d * 0.12, p.d * 0.12, 2.5, p.d * 0.24, p.d * 0.3, 0.4, 0, 'dark')],
  },
  vent: {
    cat: 'cable', name: 'Решётка вентиляционная', col: 'white', ps: { w: N('Ширина', 480, 60, 1200), h: N('Высота', 60, 30, 300) },
    title: (p) => `${p.w}×${p.h} мм`, ops: (p) => [{ t: 'rect', x: 0, y: 0, w: p.w - 16, h: p.h - 16, r: 3, depth: 0 }],
    prims: (p) => {
      const o = [ctr(0, p.w, 8, 3, 1, null, 0, p.h / 2 - 4), ctr(0, p.w, 8, 3, 1, null, 0, -p.h / 2 + 4), ctr(0, 8, p.h - 12, 3, 1, null, p.w / 2 - 4), ctr(0, 8, p.h - 12, 3, 1, null, -p.w / 2 + 4)];
      const n = Math.max(1, Math.floor((p.h - 20) / 9));
      for (let i = 0; i < n; i++) o.push(ctr(0.3, p.w - 14, 3.2, 1.6, 0, null, 0, (i - (n - 1) / 2) * 9));
      return o;
    },
  },
  socket: {
    cat: 'cable', name: 'Розетка врезная', col: 'white', ps: { n: N('Постов', 1, 1, 5), d: N('Отверстие', 68, 60, 80) },
    title: (p) => (p.n > 1 ? `на ${p.n} поста` : ''), ops: (p) => Array.from({ length: p.n }, (_, i) => hole((i - (p.n - 1) / 2) * 71, 0, p.d)),
    prims: (p) => [ctr(0, 71 * p.n + 10, 81, 9, 3), ...Array.from({ length: p.n }, (_, i) => (i - (p.n - 1) / 2) * 71).flatMap((a) => [cyl([a, 0, 9], [a, 0, 9.4], 20, 'cap'), cyl([a - 9.5, 0, 9.4], [a - 9.5, 0, 9.8], 2.6, 'dark'), cyl([a + 9.5, 0, 9.4], [a + 9.5, 0, 9.8], 2.6, 'dark')])],
  },
  // Профиль вдоль стороны: стоит на пласти у края детали, длина — вся сторона или своя. В списке — метрами.
  trim: {
    cat: 'trim', name: 'Профиль вдоль края', col: 'white', edge: true,
    ps: { form: S('Вид', 'cornice', { cornice: 'Карниз', plinth: 'Плинтус', bead: 'Раскладка', grip: 'Профиль-ручка' }), at: S('Вдоль стороны', 'v1', { v1: 'сверху / спереди', v0: 'снизу / сзади', h0: 'слева / сзади', h1: 'справа / спереди' }), h: N('Высота', 60, 8, 200), d: N('Толщина', 40, 5, 120), out: N('Вылет за край', 20, 0, 100), len: N('Длина (0 — вся сторона)', 0, 0, 3000) },
    title: (p) => `${p.h}×${p.d}`, ops: () => [],
    // a — вдоль стороны, b — наружу за край, n — от пласти
    prims: (p, T) => {
      const L = p.len || 600, a = -L / 2, { h, d, out } = p;
      if (p.form === 'plinth') return [box(a, out - h, 0, L, h, d, Math.min(3, d / 3))];
      if (p.form === 'bead') return [box(a, out - d, 0, L, d, h * 0.6, 1), box(a, out - d * 0.8, h * 0.6, L, d * 0.6, h * 0.4, 1)];
      if (p.form === 'grip') return [box(a, -h, 0, L, h, 1.6), box(a, 0, -T, L, 1.6, T + 1.6), box(a, 0, 1.6, L, 1.6, d, 0.6), box(a, -8, d, L, 9.6, 1.6, 0.6)];
      // карниз: ступени и валик, каждая выше и дальше
      return [box(a, out - d, 0, L, d * 0.45, h * 0.24, 1), box(a, out - d, h * 0.24, L, d * 0.58, h * 0.14, 1), box(a, out - d, h * 0.38, L, d * 0.72, h * 0.26, Math.min(5, h * 0.1)), box(a, out - d, h * 0.64, L, d * 0.9, h * 0.16, 2), box(a, out - d, h * 0.8, L, d, h * 0.2, 1)];
    },
  },
  led: {
    cat: 'light', name: 'Профиль LED врезной', col: 'nickel', ps: { len: N('Длина', 600, 50, 2700), w: N('Ширина паза', 16, 6, 30), depth: N('Глубина паза', 8, 4, 14) },
    title: (p) => `${p.len} мм`, ops: (p) => [{ t: 'rect', x: 0, y: 0, w: p.len, h: p.w, r: 0, depth: p.depth }],
    prims: (p) => [ctr(-p.depth + 0.2, p.len - 0.6, p.w - 0.6, 1), ctr(0, p.len, 3, 1.2, 0, null, 0, p.w / 2 + 0.7), ctr(0, p.len, 3, 1.2, 0, null, 0, -p.w / 2 - 0.7), ctr(-p.depth + 1.2, p.len - 1, p.w - 1.4, p.depth - 1, 0, 'glow')],
  },
  spot: {
    cat: 'light', name: 'Светильник врезной', col: 'nickel', ps: { d: N('Отверстие', 55, 25, 90) },
    title: (p) => `Ø${p.d}`, ops: (p) => [hole(0, 0, p.d, 12)], prims: (p) => [cyl([0, 0, 0], [0, 0, 2], p.d / 2 + 5), cyl([0, 0, 2], [0, 0, 2.6], p.d / 2 - 3, 'glow')],
  },
  hook: {
    cat: 'store', name: 'Крючок', col: 'black', ps: { h: N('Высота', 60, 25, 160), l: N('Вылет', 40, 15, 90) },
    title: (p) => `${p.l} мм`, ops: (p) => [hole(0, p.h * 0.3, 3, 12), hole(0, -p.h * 0.1, 3, 12)],
    prims: (p) => [ctr(0, 18, p.h, 4, 1.8), cyl([0, -p.h * 0.32, 3], [0, -p.h * 0.32, p.l], 4), cyl([0, -p.h * 0.32, p.l - 1], [0, -p.h * 0.02, p.l + 5], 4), screw(0, p.h * 0.3, 4), screw(0, -p.h * 0.1, 4)],
  },
  rail: {
    cat: 'store', name: 'Рейлинг', col: 'nickel', ps: { len: N('Длина', 600, 100, 2000), h: N('Вылет', 45, 20, 120), d: N('Толщина', 16, 8, 30) },
    title: (p) => `${p.len} мм`, ops: (p) => [hole(-p.len / 2 + 30, 0, 3, 12), hole(p.len / 2 - 30, 0, 3, 12)],
    prims: (p) => { const e = p.len / 2 - 30; return [cyl([-p.len / 2, 0, p.h], [p.len / 2, 0, p.h], p.d / 2), ...[-e, e].flatMap((a) => [cyl([a, 0, 0], [a, 0, 4], p.d * 0.9), cyl([a, 0, 0], [a, 0, p.h], p.d * 0.3)])]; },
  },
  own: {
    cat: 'own', name: 'Своя фурнитура', col: 'steel',
    ps: { form: S('Форма', 'plate', { plate: 'Пластина', angle: 'Уголок', tube: 'Труба вдоль', post: 'Стойка', disc: 'Диск', block: 'Брусок' }), l: N('Длина', 120, 5, 2700), w: N('Ширина', 30, 2, 600), h: N('Высота от детали', 3, 0.5, 900, 0.5), n: N('Отверстий', 2, 0, 24), hd: N('Диаметр отверстий', 4, 1, 40, 0.5), hz: N('Глубина отверстий (0 — насквозь)', 12, 0, 60), cut: N('Врезка в деталь', 0, 0, 40, 0.5) },
    title: (p) => `${p.l}×${p.w}×${p.h} мм`,
    ops: (p) => {
      const o = ownHoles(p).map(([a, b, d, z]) => hole(a, b, d ?? p.hd, z ?? p.hz));
      if (p.cut > 0) o.unshift(p.form === 'disc' || p.form === 'post' ? hole(0, 0, p.w, p.cut) : { t: 'rect', x: 0, y: 0, w: p.l, h: p.w, r: 0, depth: p.cut });
      return o;
    },
    prims: (p) => {
      const n0 = -(p.cut || 0), top = p.h + n0, sc = ['plate', 'block', 'angle'].includes(p.form) ? ownHoles(p).filter(([a, b, d]) => (d ?? p.hd) >= 2 && (d ?? p.hd) <= 8 && Math.abs(a) <= p.l / 2 && Math.abs(b) <= p.w / 2).map(([a, b]) => cyl([a, b, (p.form === 'angle' ? n0 + 2 : top)], [a, b, (p.form === 'angle' ? n0 + 2 : top) + 0.6], p.hd * 0.9, 'screw')) : [];
      if (p.form === 'angle') return [ctr(n0, p.l, p.w, 2, 0.4), box(-p.l / 2, -p.w / 2, n0, p.l, 2, p.h, 0.4), ...sc];
      if (p.form === 'tube') return [cyl([-p.l / 2, 0, top], [p.l / 2, 0, top], p.w / 2), ...[-1, 1].map((s) => cyl([s * (p.l / 2 - p.w), 0, 0], [s * (p.l / 2 - p.w), 0, top], p.w * 0.3))];
      if (p.form === 'post') return [cyl([0, 0, n0], [0, 0, top], p.w / 2)];
      if (p.form === 'disc') return [cyl([0, 0, n0], [0, 0, top], p.w / 2), ...sc];
      return [ctr(n0, p.l, p.w, p.h, Math.min(1.5, p.h / 3)), ...sc];
    },
  },
};
// отверстия «своей фурнитуры»: своя схема (p.hl = [[x, y, Ø, глубина (0 — насквозь)]], мм от середины изделия) или по умолчанию в ряд по длине, у диска — по кругу
function ownHoles(p) {
  if (p.hl?.length) return p.hl;
  const n = Math.min(24, Math.round(p.n || 0));
  if (p.form === 'disc' || p.form === 'post') return Array.from({ length: n }, (_, i) => { const a = (Math.PI * 2 * i) / n; return n === 1 ? [0, 0] : [p.w * 0.32 * Math.cos(a), p.w * 0.32 * Math.sin(a)]; });
  if (n < 2) return n ? [[0, 0]] : [];
  const e = Math.min(p.l * 0.12, 20);
  return Array.from({ length: n }, (_, i) => [-p.l / 2 + e + ((p.l - 2 * e) * i) / (n - 1), 0]);
}

// Параметры с умолчаниями и в допустимых пределах
export function fitParams(f) {
  const F = FITS[f.k], out = {};
  for (const [k, d] of Object.entries(F?.ps || {})) {
    const v = f.p?.[k];
    out[k] = d.opts ? (d.opts[v] ? v : d.def) : Number.isFinite(+v) && v !== '' && v != null ? Math.min(d.max, Math.max(d.min, +v)) : d.def;
  }
  if (f.k === 'own' && Array.isArray(f.p?.hl)) { const hl = normHoles(f.p.hl); if (hl.length) out.hl = hl; }
  return out;
}
export const normHoles = (l) => (Array.isArray(l) ? l : []).slice(0, 60).map((h) => [[-2700, 2700, 0], [-2700, 2700, 0], [1, 120, 4], [0, 60, 0]].map(([a, b, d], i) => (Number.isFinite(+h?.[i]) ? Math.min(b, Math.max(a, Math.round(+h[i] * 10) / 10)) : d)));
export const newFit = (k, key, o = {}) => ({ k, key, x: 0, y: 0, ax: 1, ay: 1, rot: 0, side: '+', p: {}, col: FITS[k].col, ...o });
// Название в спецификации: одинаковые по размеру и цвету складываются в одну строку
// Профиль вдоль края: место, поворот и длина считаются от стороны детали. ax — ось толщины детали
export function resolveFit(f, ax, bx) {
  if (!FITS[f.k]?.edge) return f;
  const p = fitParams(f), [H, V] = sizeHV(ax, bx), k = p.at[0], far = p.at[1] === '1', L = k === 'v' ? H : V, len = p.len > 0 ? Math.min(p.len, L) : L;
  return { ...f, ax: 0, ay: 0, x: k === 'v' ? H / 2 : far ? H : 0, y: k === 'v' ? (far ? V : 0) : V / 2, rot: { v1: 0, v0: 180, h0: 90, h1: -90 }[p.at], p: { ...p, len: Math.round(len) }, run: Math.round(len) };
}
// поставить в точку: профиль — к ближайшей стороне
export function fitTo(f, h, v, H, V) { setCenter(f, h, v, H, V); if (FITS[f.k]?.edge) f.p = { ...f.p, at: nearSide(h, v, H, V) }; return f; }
// сколько в списке: штуки или мм длины (название кончается на «, мм» — в смете это метры)
export const fitQty = (f) => (FITS[f.k].edge ? f.run || fitParams(f).len || 0 : 1);
export function fitName(f) {
  const F = FITS[f.k], p = fitParams(f), t = F.title(p);
  if (F.edge) return `${F.ps.form.opts[p.form]} ${t}, ${FIT_COLORS[f.col] || FIT_COLORS[F.col]}, мм`;
  return `${f.k === 'own' && f.name ? f.name : F.name}${t ? ` ${t}` : ''}${F.noCol ? '' : `, ${FIT_COLORS[f.col] || FIT_COLORS[F.col]}`}`;
}
const turn = (rot, [a, b]) => { const r = ((+rot || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [a * c - b * s, a * s + b * c]; };
// Присадка под фурнитуру: операции детали (координаты — от начала, как у machine.js)
export function fitOps(f, ax, box, T) {
  const F = FITS[f.k];
  if (!F) return [];
  const [H, V] = sizeHV(ax, box), [cx, cy] = opCenter(f, H, V), p = fitParams(f);
  return F.ops(p, T).map((o) => { const [x, y] = turn(f.rot, [o.x, o.y]); return { ...o, x: cx + x, y: cy + y, ax: 0, ay: 0, rot: (o.rot || 0) + (+f.rot || 0), side: f.side === '-' ? '-' : '+', src: 'fit', fit: f.id, note: F.name.toLowerCase() }; });
}
// Место в изделии: начало координат на пласти и три направления (a, b, n) в осях мира
export function fitFrame(f, ax, box) {
  const [H, V] = sizeHV(ax, box), [cx, cy] = opCenter(f, H, V), plus = f.side !== '-';
  const ha = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1, r = ((+f.rot || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const o = [box[0], box[1], box[2]], A = [0, 0, 0], B = [0, 0, 0], Nn = [0, 0, 0];
  o[ha] += cx; o[va] += cy; if (plus) o[ax] += box[3 + ax];
  A[ha] = c; A[va] = s; B[ha] = -s; B[va] = c; Nn[ax] = plus ? 1 : -1;
  return { o, A, B, N: Nn };
}
export const fitPrims = (f, T) => FITS[f.k].prims(fitParams(f), T);
// Картинка для списка: вид спереди из тех же примитивов
export function fitThumb(k, size = 44, f = { k, p: {}, col: FITS[k].col }) {
  const pr = fitPrims(f, 18).filter((x) => x.t === 'cyl' || x.box[2] + x.box[5] > 0), bb = [1e9, 1e9, -1e9, -1e9];
  const it = pr.map((x) => {
    let r;
    if (x.t !== 'cyl') r = { b: [x.box[0], x.box[1], x.box[3], x.box[4]], z: x.box[2] + x.box[5], rx: x.r || 0 };
    else if (Math.abs(x.a[0] - x.b[0]) + Math.abs(x.a[1] - x.b[1]) < 0.1) { const q = Math.max(x.r, x.r2 ?? 0); r = { c: [x.a[0], x.a[1], q], b: [x.a[0] - q, x.a[1] - q, 2 * q, 2 * q], z: Math.max(x.a[2], x.b[2]) }; }
    else { const x0 = Math.min(x.a[0], x.b[0]), y0 = Math.min(x.a[1], x.b[1]), hz = Math.abs(x.a[0] - x.b[0]) > Math.abs(x.a[1] - x.b[1]); r = { b: hz ? [x0, y0 - x.r, Math.abs(x.a[0] - x.b[0]), 2 * x.r] : [x0 - x.r, y0, 2 * x.r, Math.abs(x.a[1] - x.b[1])], z: Math.max(x.a[2], x.b[2]), rx: x.r }; }
    r.m = x.m || f.col;
    bb[0] = Math.min(bb[0], r.b[0]); bb[1] = Math.min(bb[1], r.b[1]); bb[2] = Math.max(bb[2], r.b[0] + r.b[2]); bb[3] = Math.max(bb[3], r.b[1] + r.b[3]);
    return r;
  }).sort((a, b) => a.z - b.z);
  // длинные вещи (рейлинг, профиль) на картинке короче — иначе видна нитка
  const w = bb[2] - bb[0], h = bb[3] - bb[1], kx = Math.min(1, (h * 3.4) / w), pad = Math.max(w * kx, h) * 0.08, C = { steel: '#a9aeb6', nickel: '#c3c7cd', black: '#3a3d42', brass: '#c9a45c', white: '#f4f3ef', screw: '#7d828a', dark: '#2f3237', cap: '#8f949b', glow: '#ffe9b0' };
  const n1 = (v) => Math.round(v * 10) / 10, sw = Math.max(w * kx, h) / 60;
  const g = it.map((r) => { const st = `fill="${C[r.m] || C.steel}" stroke="#0003" stroke-width="${n1(sw)}"`; return r.c ? `<circle cx="${n1(r.c[0] * kx)}" cy="${n1(-r.c[1])}" r="${n1(r.c[2])}" ${st}/>` : `<rect x="${n1(r.b[0] * kx)}" y="${n1(-r.b[1] - r.b[3])}" width="${n1(r.b[2] * kx)}" height="${n1(r.b[3])}" rx="${n1(Math.min(r.rx, r.b[3] / 2))}" ${st}/>`; }).join('');
  return `<svg width="${size}" height="${size}" viewBox="${n1(bb[0] * kx - pad)} ${n1(-bb[3] - pad)} ${n1(w * kx + 2 * pad)} ${n1(h + 2 * pad)}" aria-hidden="true">${g}</svg>`;
}
