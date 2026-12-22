// Мебель, которая строится не как шкаф: кровати, скамьи, вешалки, столы любой формы, стойки, экраны, полки-лесенки.
// Каждый вид — функция, которая ставит панели по габариту W × H × D и своим размерам (m.frame = { k, ...размеры }).
// Кромка ставится сама: на все открытые торцы. Крепёж, присадка, раскрой и проверки — общие с остальной мебелью.
// Оси: x — слева направо, y — вверх, z — от стены вперёд; ax — ось толщины панели.
import { edgeFaces, openShare } from './verify.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v)), K8 = 1 - Math.cos(Math.PI / 4);
const seq = (n, f) => Array.from({ length: Math.max(0, n) }, (_, i) => f(i));
// контуры плит (x, z от угла): h — выгиб дуги до следующей точки
const O = {
  round: (w, d) => (Math.abs(w - d) < 1 ? seq(8, (i) => { const a = (i * Math.PI) / 4; return { x: (w / 2) * (1 + Math.cos(a)), y: (d / 2) * (1 + Math.sin(a)), h: (w / 2) * (1 - Math.cos(Math.PI / 8)) }; })
    : seq(32, (i) => { const a = (i * Math.PI) / 16; return { x: (w / 2) * (1 + Math.cos(a)), y: (d / 2) * (1 + Math.sin(a)) }; })),
  pill: (w, d) => { const r = d / 2, h = r * K8, c = (x, a) => ({ x: x + r * Math.cos(a), y: r + r * Math.sin(a) }), q = Math.PI / 2; return [{ ...c(w - r, -q), h }, { ...c(w - r, 0), h }, c(w - r, q), { ...c(r, q), h }, { ...c(r, 2 * q), h }, c(r, 3 * q)]; },
  soft: (w, d) => { const r = Math.min(w, d) * 0.18, h = r * K8; return [{ x: r, y: 0 }, { x: w - r, y: 0, h }, { x: w, y: r }, { x: w, y: d - r, h }, { x: w - r, y: d }, { x: r, y: d, h }, { x: 0, y: d - r }, { x: 0, y: r, h }]; },
  half: (w, d) => { const r = Math.min(d, w / 2), h = r * K8, c = (x, a) => ({ x: x + r * Math.cos(a), y: d - r + r * Math.sin(a) }), q = Math.PI / 2; return [{ x: 0, y: 0 }, { x: w, y: 0 }, ...(d - r > 1 ? [{ x: w, y: d - r, h }] : [{ x: w, y: 0, h }].slice(1)), { ...c(w - r, 0), h }, ...(w - 2 * r > 1 ? [c(w - r, q)] : []), { ...c(r, q), h }]; },
  quarter: (r) => seq(4, (i) => { const a = (i * Math.PI) / 6; return { x: r * Math.cos(a), y: r * Math.sin(a), ...(i < 3 ? { h: r * (1 - Math.cos(Math.PI / 12)) } : {}) }; }),
};
O.half = (w, d) => { const r = Math.min(d, w / 2), h = r * K8, z = d - r, e = [{ x: 0, y: 0 }, { x: w, y: 0 }]; if (z > 1) e.push({ x: w, y: z, h }); else e[1].h = h; e.push(w - 2 * r > 1 ? { x: w - r, y: d } : { x: w / 2, y: d, h }); if (w - 2 * r > 1) e.push({ x: r, y: d, h }); if (z > 1) e.push({ x: 0, y: z }); return e; };

const n = (label, def, a, b, step = 1) => ({ label, def, a, b, step }), flag = (label, def = 0) => ({ label, def, flag: 1 }), one = (label, def, list) => ({ label, def, list });
const SHAPES = { rect: 'Прямой', soft: 'Скруглённый', round: 'Круглый или овальный', pill: 'С полукруглыми торцами', half: 'Полукруглый у стены' };

// рама кровати: царги, рейки под ламели и средняя опора; x0…x1, z0…z1 — внутри
function bedBase(c, { x0, x1, z0, z1, y, mid = true, along = 'z', low = 0, pre = '' }) {
  const { B, hw, x: ex, t } = c, h = 40, yl = y - 40 - h;
  if (along === 'z') { B(`${pre}ledge-l`, 'Рейка под основание', 0, [x0, yl, z0, t, h, z1 - z0], { stick: 'side' }); B(`${pre}ledge-r`, 'Рейка под основание', 0, [x1 - t, yl, z0, t, h, z1 - z0], { stick: 'side' }); }
  else { B(`${pre}ledge-l`, 'Рейка под основание', 2, [x0, yl, z0, x1 - x0, h, t], { stick: 'side' }); B(`${pre}ledge-r`, 'Рейка под основание', 2, [x0, yl, z1 - t, x1 - x0, h, t], { stick: 'side' }); }
  const w = along === 'z' ? x1 - x0 : z1 - z0;
  if (mid && w > 1100) { if (along === 'z') B(`${pre}beam`, 'Средняя опора', 0, [(x0 + x1 - t) / 2, low, z0, t, yl + h - low, z1 - z0]); else B(`${pre}beam`, 'Средняя опора', 2, [x0, low, (z0 + z1 - t) / 2, x1 - x0, yl + h - low, t]); }
  hw('Саморез 4×30 (рейки основания)', 2 * Math.max(4, Math.ceil((along === 'z' ? z1 - z0 : x1 - x0) / 250)));
  const W = Math.round(x1 - x0 - 6), L = Math.round(z1 - z0 - 6);
  hw(`Основание с ламелями ${Math.min(W, L)} × ${Math.max(W, L)} мм`, 1);
  ex.push({ type: 'slab', box: [x0 + 3, y - 40, z0 + 3, W, 30, L], color: '#d9bd92' }, { type: 'slab', box: [x0 + 8, y - 8, z0 + 8, W - 10, 180, L - 10], color: '#f3efe8', soft: 40 });
}

export const FRAMES = {
  bed: { name: 'Кровать', mats: ['Царги', 'Изголовье'], opts: { rail: n('Верх царги', 340, 220, 500), foot: n('Высота изножья', 340, 100, 900), wing: n('Крылья изголовья (на сторону)', 0, 0, 600), boxes: flag('Выкатные ящики'), shelf: flag('Полочки у изголовья') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, fit } = c, wg = o.wing >= 150 ? fit('Крылья изголовья, мм', o.wing, Math.floor((W - 836) / 2)) : 0, a = wg, b = W - wg, y = Math.min(o.rail, H), yr = o.boxes ? y - 130 : 0, fh = Math.max(o.foot, y);
      B('head', 'Изголовье', 2, [0, 0, 0, W, H, t], { mat: 'front' });
      B('foot', 'Изножье', 2, [a, 0, D - t, b - a, fh, t], { mat: 'front' });
      for (const [k, x] of [['l', a], ['r', b - t]]) B(`rail-${k}`, 'Царга', 0, [x, yr, t, t, y - yr, D - 2 * t]);
      bedBase(c, { x0: a + t, x1: b - t, z0: t, z1: D - t, y, mid: !o.boxes });
      if (o.boxes) { // между ящиками — средняя опора до пола; ящики — самостоятельные короба на колёсах
        const xm = (a + b - t) / 2, lb = (D - 2 * t) / 2 - 6, hb = yr - 45, wb = Math.min(700, xm - a - t - 20);
        B('beam', 'Средняя опора', 0, [xm, 0, t, t, y - 40, D - 2 * t]);
        for (const [k, sx] of [['l', 0], ['r', 1]]) for (let i = 0; i < 2; i++) {
          const z = t + 3 + i * (lb + 6), q = `box-${k}${i}`, X = (u, w) => (sx ? b - u - w : a + u);
          B(`${q}-front`, 'Лицо выкатного ящика', 0, [X(0, t), 12, z, t, yr - 16, lb], { mat: 'front' });
          B(`${q}-a`, 'Бок выкатного ящика', 2, [X(t, wb), 40, z + 6, wb, hb - 20, t]); B(`${q}-b`, 'Бок выкатного ящика', 2, [X(t, wb), 40, z + lb - 6 - t, wb, hb - 20, t]);
          B(`${q}-k`, 'Задняя стенка выкатного ящика', 0, [X(t + wb - t, t), 40, z + 6 + t, t, hb - 20, lb - 12 - 2 * t]);
          B(`${q}-bot`, 'Дно выкатного ящика', 1, [X(t, wb - t), 40, z + 6 + t, wb - t, t, lb - 12 - 2 * t]);
          for (const u of [80, wb - 80]) for (const v of [80, lb - 80]) c.x.push({ type: 'wheel', x: X(u, 0), z: z + v, h: 38 });
        }
        hw('Колесо мебельное Ø30 мм', 16);
      }
      if (wg && o.shelf) for (const [k, x] of [['l', 0], ['r', b + 20]]) B(`tab-${k}`, 'Полка у изголовья', 1, [x + (k === 'l' ? 0 : 0), y + 120, t, wg - 20, t, 300], { mat: 'front' });
    } },
  daybed: { name: 'Кушетка', mats: ['Боковины', 'Спинка'], opts: { rail: n('Верх царги', 320, 220, 500), arm: n('Высота боковин', 600, 300, 1000), back: flag('Спинка', 1), guard: n('Бортик спереди, высота', 0, 0, 300) },
    make: (c, { W, H, D, t, o }) => {
      const { B } = c, y = o.rail, ah = Math.min(H, Math.max(o.arm, y));
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Боковина', 0, [x, 0, 0, t, o.back ? ah : H, D]);
      B('back', o.back ? 'Спинка' : 'Царга задняя', 2, [t, o.back ? 100 : y - 180, 0, W - 2 * t, o.back ? H - 100 : 180, t], { mat: 'front' });
      B('front', 'Царга передняя', 2, [t, y - 180, D - t, W - 2 * t, 180, t], { mat: 'front' });
      if (o.guard >= 100) B('guard', 'Бортик', 2, [t, y + 60, D - t, Math.round((W - 2 * t) * 0.5), Math.min(o.guard, ah - y - 60), t], { mat: 'front' });
      bedBase(c, { x0: t, x1: W - t, z0: t, z1: D - t, y, along: 'x', mid: false });
    } },
  bunk: { name: 'Двухъярусная кровать', mats: ['Боковины и лестница', 'Царги и бортики'], opts: { lower: one('Внизу', 'bed', { bed: 'Кровать', desk: 'Стол', none: 'Свободно' }), y2: n('Верх верхней царги', 1300, 1000, 1800), y1: n('Верх нижней царги', 320, 220, 500), guard: n('Высота бортика', 300, 250, 450), step: n('Ширина лестницы', 400, 300, 500) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, zf = D - 100, y2 = Math.min(o.y2, H - o.guard), wi = W - 2 * t, g1 = Math.min(H, y2 + o.guard);
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Боковина', 0, [x, 0, 0, t, H, zf]);
      B('up-back', 'Царга верхняя задняя', 2, [t, y2 - 180, 0, wi, g1 - y2 + 180, t], { mat: 'front' });
      B('up-front', 'Царга верхняя передняя', 2, [t, y2 - 180, zf - t, wi, 180, t], { mat: 'front' });
      const xl = W - t - o.step - 2 * t - 60;
      B('guard', 'Бортик защитный', 2, [t, y2 + 50, zf - t, xl - t - 60, g1 - y2 - 50, t], { mat: 'front' });
      bedBase(c, { pre: 'u-', x0: t, x1: W - t, z0: t, z1: zf - t, y: y2, along: 'x', mid: false });
      if (o.lower === 'bed') {
        B('lo-back', 'Царга нижняя задняя', 2, [t, o.y1 - 180, 0, wi, 330, t], { mat: 'front' }); B('lo-front', 'Царга нижняя передняя', 2, [t, o.y1 - 180, zf - t, wi, 180, t], { mat: 'front' });
        bedBase(c, { pre: 'l-', x0: t, x1: W - t, z0: t, z1: zf - t, y: o.y1, along: 'x', mid: false });
      }
      if (o.lower === 'desk') {
        const wd = Math.min(1100, xl - 60); B('desk-leg', 'Опора стола', 0, [t + wd, 0, t, t, 725, 500]); B('desk-back', 'Царга стола', 2, [t, 425, t, wd, 300, t]);
        B('desk-top', 'Столешница', 1, [t, 725, t, wd + t, t, 560], { mat: 'front' });
        B('lo-back', 'Царга нижняя задняя', 2, [t, 100, 0, wi, 200, t], { mat: 'front' });
      }
      if (o.lower === 'none') B('lo-back', 'Царга нижняя задняя', 2, [t, 100, 0, wi, 200, t], { mat: 'front' });
      // лестница приставлена к царге: стойки и ступени
      for (const [k, x] of [['l', xl], ['r', xl + t + o.step]]) B(`lad-${k}`, 'Стойка лестницы', 0, [x, 0, zf, t, y2 + 40, 100]);
      // шаг ступеней 230–270 мм; ступени не попадают на царги — там у стоек свой крепёж
      const ns = Math.max(2, Math.round((y2 - 340) / 240)); seq(ns + 1, (i) => B(`step${i}`, 'Ступень', 1, [xl + t, Math.round(100 + (i * (y2 - 340)) / ns) - t, zf, o.step, t, 100]));
      hw('Уголок крепления к стене (от опрокидывания)', 2);
    } },
  bench: { name: 'Скамья', mats: ['Опоры', 'Сиденье'], opts: { shelf: flag('Полка внизу'), back: n('Высота спинки над сиденьем', 0, 0, 900), mid: flag('Средняя опора') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, hs = o.back ? H - o.back : H, T = Math.max(t, 18), z0 = o.back ? t : 0;
      if (o.back) B('back', 'Спинка', 2, [0, 0, 0, W, H, t], { mat: 'front' });
      B('seat', 'Сиденье', 1, [0, hs - T, z0, W, T, D - z0], { mat: 'front' });
      const xs = [40, ...(o.mid ? [(W - t) / 2] : []), W - 40 - t];
      xs.forEach((x, i) => B(`leg${i}`, 'Опора', 0, [x, 0, z0, t, hs - T, D - z0 - 20]));
      seq(xs.length - 1, (i) => { const x = xs[i] + t, w = xs[i + 1] - x; if (!o.back) B(`rail${i}`, 'Царга', 2, [x, hs - T - 100, (D - 20 - t) / 2, w, 100, t]); if (o.shelf) B(`shelf${i}`, 'Полка', 1, [x, 90, z0 + 10, w, t, D - z0 - 50]); });
      hw('Подпятник', xs.length * 2);
    } },
  hanger: { name: 'Вешалка-панель', mats: ['Полки и бока', 'Панель'], opts: { hooks: n('Крючков', 5, 2, 14), top: flag('Полка для шапок', 1), seat: n('Высота сиденья (0 — без него)', 0, 0, 550), shoe: flag('Полка для обуви') , planks: flag('Панель из планок') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, wall } = c, y0 = wall ? 0 : 0;
      if (o.planks) { const np = Math.max(2, Math.round(W / 160)), g = 20, w = (W - g * (np - 1)) / np; seq(np, (i) => B(`plank${i}`, 'Планка', 2, [i * (w + g), y0, 0, w, H, t], { mat: 'front', held: 1 })); for (const [k, y] of [['a', H - 330], ['b', Math.min(o.seat ? o.seat + 260 : 60, H - 560)]].filter(([, y]) => y >= 0)) B(`bat-${k}`, 'Перекладина', 2, [0, y, t, W, 90, t], { held: 1 }); hw('Саморез 3,5×30', np * 4); }
      else B('panel', 'Панель', 2, [0, y0, 0, W, H, t], { mat: 'front' });
      const z0 = t, d = D - z0;
      if (o.top) { B('hat', 'Полка для шапок', 1, [t, H - 120, z0, W - 2 * t, t, Math.min(d, 300)]); for (const [k, x] of [['l', 0], ['r', W - t]]) B(`hat-${k}`, 'Бок полки', 0, [x, H - 200, z0, t, 200, Math.min(d, 300)]); }
      if (o.seat >= 300) {
        for (const [k, x] of [['l', 0], ['r', W - t]]) B(`seat-${k}`, 'Бок банкетки', 0, [x, 0, z0, t, o.seat - t, d]);
        B('seat', 'Сиденье', 1, [0, o.seat - t, z0, W, t, d]); if (o.shoe) B('shoe', 'Полка для обуви', 1, [t, 150, z0, W - 2 * t, t, d - 20]);
        if (W > 900) B('seat-m', 'Опора средняя', 0, [(W - t) / 2, o.shoe ? 150 + t : 0, z0, t, o.seat - t - (o.shoe ? 150 + t : 0), d - 20]);
      }
      const yh = H - (o.top ? 330 : 200) + (o.planks ? 45 : 45), zh = t + (o.planks ? t : 0);
      seq(o.hooks, (i) => c.x.push({ type: 'hook', x: (W * (i + 0.5)) / o.hooks, y: yh, z: zh })); hw('Крючок мебельный', o.hooks);
      hw('Дюбель с шурупом для стены', Math.max(4, 2 * Math.ceil(W / 400)));
    } },
  table: { name: 'Стол', mats: ['Опоры', 'Столешница'], opts: { shape: one('Форма столешницы', 'rect', SHAPES), legs: one('Опоры', 'steel', { steel: 'Металлические ножки', pole: 'Металлическое подстолье', cross: 'Крестовина из плит', column: 'Колонна из плит', panels: 'Две плиты и царга' }), over: n('Свес столешницы', 60, 0, 400), shelf: flag('Полка внизу'), mid: flag('Средняя опора') },
    make: (c, { W, H, D, t, o, topT: T }) => {
      const { B, hw } = c, h = H - T, s = o.shape, half = s === 'half', cur = s === 'round' || s === 'pill';
      B('top', 'Столешница', 1, [0, h, 0, W, T, D], { mat: 'front', T, form: s === 'rect' ? null : O[s](W, D) });
      const r = Math.min(W, D) / 2, i0 = o.over + (o.legs === 'steel' && s !== 'rect' ? r * (cur ? 0.3 : 0.12) : 0);
      if (o.legs === 'steel') {
        const P = half ? [[i0, 60], [W - i0, 60], [W / 2, D - o.over - 40]] : [[i0, i0], [W - i0, i0], [i0, D - i0], [W - i0, D - i0], ...(o.mid ? [[W / 2, i0], [W / 2, D - i0]] : [])];
        for (const [x, z] of P) c.x.push({ type: 'leg', x, z, h, r: 25 }); hw(`Опора металлическая Ø50 × ${Math.round(h)} мм`, P.length); hw('Саморез 4×20', P.length * 4);
      } else if (o.legs === 'pole') {
        const xs = W > 1.45 * D ? [D / 2, W - D / 2] : [W / 2]; for (const x of xs) c.x.push({ type: 'pole', x, z: D / 2, h, base: Math.min(W / xs.length, D) * 0.3 }); hw(`Подстолье металлическое, высота ${Math.round(h)} мм`, xs.length); hw('Саморез 4×20', xs.length * 8);
      } else if (o.legs === 'cross') {
        const a = Math.min(W - 2 * o.over, W * (s === 'rect' ? 1 : 0.72)), b = D * (s === 'rect' ? 1 : 0.72) - (s === 'rect' ? 2 * o.over : 0), x0 = (W - a) / 2, z0 = (D - b) / 2;
        B('leg-a', 'Опора', 2, [x0, 0, (D - t) / 2, a, h, t]); B('leg-b', 'Опора', 0, [(W - t) / 2, 0, z0, t, h, (b - t) / 2]); B('leg-c', 'Опора', 0, [(W - t) / 2, 0, (D + t) / 2, t, h, (b - t) / 2]); hw('Подпятник', 4);
      } else if (o.legs === 'column') {
        const q = lim(Math.min(W, D) * 0.3, 140, 320), xs = W > 1.7 * D ? [W * 0.27, W * 0.73] : [W / 2], f = Math.min(D * 0.7, 700);
        xs.forEach((x, i) => { const k = i || '', x0 = x - q / 2, z0 = (D - q) / 2; B(`foot${k}`, 'Основание колонны', 1, [x - f / 2, 0, (D - f) / 2, f, t, f]);
          B(`col-f${k}`, 'Стенка колонны', 2, [x0, t, z0 + q - t, q, h - t, t]); B(`col-b${k}`, 'Стенка колонны', 2, [x0, t, z0, q, h - t, t]); B(`col-l${k}`, 'Стенка колонны', 0, [x0, t, z0 + t, t, h - t, q - 2 * t]); B(`col-r${k}`, 'Стенка колонны', 0, [x0 + q - t, t, z0 + t, t, h - t, q - 2 * t]); });
        hw('Подпятник', 4 * xs.length);
      } else {
        const e = Math.max(0, i0), xs = [e, ...(o.mid ? [(W - t) / 2] : []), W - e - t], ins = cur ? D * 0.2 : half ? 0 : Math.min(40, e), dl = half ? D * 0.55 : D - 2 * ins;
        xs.forEach((x, i) => B(`leg${i}`, 'Опора', 0, [x, 0, ins, t, h, dl]));
        seq(xs.length - 1, (i) => { const x = xs[i] + t, w = xs[i + 1] - x; B(`rail${i}`, 'Царга', 2, [x, h - 120, half ? 0 : (D - t) / 2 + (xs.length > 2 ? (i % 2 ? 40 : -40) : 0), w, 120, t]); if (o.shelf) B(`shelf${i}`, 'Полка', 1, [x, 140, ins + 10, w, t, dl - 20]); }); hw('Подпятник', xs.length * 2);
      }
    } },
  portal: { name: 'Стол-портал', mats: ['Опоры и полки', 'Столешница'], opts: { shelves: n('Полок внизу', 0, 0, 4), back: n('Высота задней царги', 200, 0, 600), mid: flag('Средняя опора'), bottom: flag('Дно') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, fit } = c, h = H - t, xs = [0, ...(o.mid ? [(W - t) / 2] : []), W - t], y0 = o.bottom ? t : 0; let n0 = 0;
      B('top', 'Столешница', 1, [0, h, 0, W, t, D], { mat: 'front' }); if (o.bottom) B('bottom', 'Дно', 1, [0, 0, 0, W, t, D]);
      xs.forEach((x, i) => B(`leg${i}`, 'Опора', 0, [x, y0, 0, t, h - y0, D]));
      seq(xs.length - 1, (i) => { const x = xs[i] + t, w = xs[i + 1] - x, b = Math.min(o.back, h - y0 - 100); if (b >= 60) B(`rail${i}`, 'Царга', 2, [x, h - b, i % 2 ? t + 16 : 0, w, b, t]);
        const y1 = b >= 60 ? h - b : h; seq(i ? n0 : (n0 = fit('Полок внизу', o.shelves, Math.floor((y1 - (o.bottom ? y0 : 110)) / (t + 70)))), (j) => B(`shelf${i}-${j}`, 'Полка', 1, [x, o.bottom ? Math.round(y0 + ((y1 - y0 - t) * (j + 1)) / (n0 + 1)) : Math.round(110 + ((y1 - 110) * j) / Math.max(1, n0)), 0, w, t, D - 20])); });
      hw('Подпятник', o.bottom ? 4 : xs.length * 2);
    } },
  cside: { name: 'Столик С-образный', mats: ['Основание', 'Столешница'], opts: { back: flag('Полка на стойке') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c; B('top', 'Столешница', 1, [0, H - t, 0, W, t, D], { mat: 'front' }); B('post', 'Стойка', 0, [0, t, 0, t, H - 2 * t, D]); B('foot', 'Основание', 1, [0, 0, 0, W, t, D]);
      B('brace', 'Ребро жёсткости', 2, [t, t, (D - t) / 2, Math.min(W * 0.35, 140), H - 2 * t, t]); if (o.back) B('shelf', 'Полка', 1, [t, Math.round(H * 0.45), (D + t) / 2, Math.min(W * 0.35, 140), t, (D - t) / 2]); hw('Подпятник', 4);
    } },
  nest: { name: 'Столики в комплекте', mats: ['Опоры', 'Столешницы'], opts: { count: n('Столиков', 3, 2, 4) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c; seq(o.count, (i) => { const g = i * (t + 12), w = W - 2 * g, h = H - i * (t + 75), d = D - i * 15; if (w < 200) return; const k = i || ''; B(`top${k}`, 'Столешница', 1, [g, h - t, 0, w, t, d], { mat: 'front' }); B(`leg-l${k}`, 'Опора', 0, [g, 0, 0, t, h - t, d]); B(`leg-r${k}`, 'Опора', 0, [g + w - t, 0, 0, t, h - t, d]); B(`rail${k}`, 'Царга', 2, [g + t, h - t - (i === o.count - 1 ? 90 : 60), 0, w - 2 * t, i === o.count - 1 ? 90 : 60, t]); }); hw('Подпятник', 4 * o.count);
    } },
  desk: { name: 'Стол угловой', mats: ['Опоры', 'Столешница'], opts: { d1: n('Глубина у стены', 600, 400, 900), w2: n('Ширина крыла', 600, 400, 900), side: one('Крыло', 'l', { l: 'Слева', r: 'Справа' }) },
    make: (c, { W, H, D, t, o, topT: T }) => {
      const { B, hw } = c, h = H - T, L = o.side !== 'r', X = (x, w) => (L ? x : W - x - w), d = Math.min(o.d1, D - 200), w = Math.min(o.w2, W - 200), r = 60, hh = r * K8;
      const P = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: d }, { x: w + r, y: d, h: -hh }, { x: w, y: d + r }, { x: w, y: D }, { x: 0, y: D }];
      B('top', 'Столешница угловая', 1, [0, h, 0, W, T, D], { mat: 'front', T, form: L ? P : P.map((q, i) => { const a = P[(P.length - i) % P.length], b = P[(P.length * 2 - i - 1) % P.length]; return { x: W - a.x, y: a.y, ...(b.h ? { h: b.h } : {}) }; }) });
      B('leg-a', 'Опора', 0, [X(W - t - 20, t), 0, 20, t, h, d - 60]); B('leg-b', 'Опора', 2, [X(20, w - 60), 0, D - t - 20, w - 60, h, t]);
      B('rail-a', 'Царга', 2, [X(20, W - 40 - t), h - 300, 20, W - 40 - t, 300, t]); B('rail-b', 'Царга', 0, [X(20, t), h - 300, 20 + t, t, 300, D - 40 - 2 * t]);
      B('post', 'Опора в углу', 2, [X(20 + t, 250), 0, 140, 250, h, t]); hw('Подпятник', 6);
    } },
  gate: { name: 'Стол-книжка', mats: ['Тумба', 'Столешница'], opts: { mid: n('Ширина тумбы', 350, 250, 600), shelves: n('Полок в тумбе', 2, 0, 4) },
    make: (c, { W, H, D, t, o }) => {
      // сложен: крылья опущены, поворотные опоры прижаты к тумбе
      const { B, hw } = c, h = H - t, g = 2, x0 = 2 * t + g, w = Math.max(200, W - 2 * x0), leaf = Math.min(H - 60, 700);
      B('top', 'Крышка', 1, [t + g, h, 0, W - 2 * (t + g), t, D], { mat: 'front' });
      for (const [k, x] of [['l', x0], ['r', x0 + w - t]]) B(`side-${k}`, 'Бок тумбы', 0, [x, 0, 120, t, h, D - 240]);
      B('floor', 'Дно', 1, [x0 + t, 60, 120, w - 2 * t, t, D - 240]); seq(o.shelves, (i) => B(`shelf${i}`, 'Полка', 1, [x0 + t, Math.round(60 + ((h - 60) * (i + 1)) / (o.shelves + 1)), 120, w - 2 * t, t, D - 250]));
      B('rail', 'Царга', 2, [x0 + t, h - 100, (D - t) / 2, w - 2 * t, 100, t]);
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`leaf-${k}`, 'Крыло столешницы', 0, [x, h + t - 4 - leaf, 0, t, leaf, D], { mat: 'front', held: 1 });
      for (const [k, x] of [['l', x0 - t], ['r', x0 + w]]) B(`gate-${k}`, 'Опора поворотная', 0, [x, 0, 140, t, h - 3, D - 300], { held: 1 });
      hw('Петля ломберная', 6); hw('Петля рояльная, мм', 2 * Math.round(h - 60)); hw('Подпятник', 8);
    } },
  stair: { name: 'Стеллаж-лесенка', mats: ['Корпус', 'Лицевые'], opts: { cols: n('Столбцов', 4, 2, 6), form: one('Силуэт', 'down', { down: 'Спуск вправо', up: 'Подъём вправо', peak: 'Пирамида' }) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, N = o.cols, w = (W - t * (N + 1)) / N, cell = (H - t) / N, lev = (i) => (o.form === 'down' ? N - i : o.form === 'up' ? i + 1 : Math.min(i + 1, N - i) * Math.ceil(N / Math.ceil(N / 2)));
      const Lv = seq(N, (i) => Math.min(N, lev(i)));
      seq(N + 1, (i) => { const h = Math.max(Lv[i - 1] || 0, Lv[i] || 0) * cell; B(`post${i}`, 'Стойка', 0, [i * (w + t), 0, 0, t, h + t, D]); });
      seq(N, (i) => seq(Lv[i] + 1, (j) => B(`shelf${i}-${j}`, 'Полка', 1, [i * (w + t) + t, Math.round(j * cell), 0, w, t, D - (j && j < Lv[i] ? 5 : 0)])));
      hw('Подпятник', 2 * (N + 1)); hw('Уголок крепления к стене (от опрокидывания)', 2);
    } },
  zigzag: { name: 'Стеллаж-зигзаг', mats: ['Полки', 'Стойки'], opts: { rows: n('Ярусов', 5, 3, 8), inset: n('Стойка от края', 0, 0, 200) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, N = o.rows, s = (H - t * (N + 1)) / N; seq(N + 1, (i) => B(`shelf${i}`, 'Полка', 1, [0, Math.round(i * (s + t)), 0, W, t, D]));
      seq(N, (i) => { const y = Math.round(i * (s + t)) + t, h = Math.round((i + 1) * (s + t)) - y; B(`post${i}`, 'Стойка', 0, [i % 2 ? W - t - o.inset : o.inset, y, 0, t, h, D], { mat: 'front' }); B(`mid${i}`, 'Опора средняя', 0, [Math.round(W * (i % 2 ? 0.35 : 0.65)), y, 0, t, h, D - 20], { mat: 'front' }); });
      hw('Подпятник', 4); hw('Уголок крепления к стене (от опрокидывания)', 2);
    } },
  grid: { name: 'Стеллаж-ячейки', mats: ['Корпус', 'Лицевые'], opts: { cols: n('Столбцов', 3, 1, 12), rows: n('Рядов', 3, 1, 14), back: flag('Задняя стенка') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, wall, fit } = c, cols = fit('Столбцов', o.cols, Math.floor((W - t) / (90 + t))), rows = fit('Рядов', o.rows, Math.floor((H - t) / (90 + t))), w = (W - t * (cols + 1)) / cols, s = (H - t * (rows + 1)) / rows, z = 0;
      seq(cols + 1, (i) => { const e = i === 0 || i === cols; B(`post${i}`, 'Стойка', 0, [i * (w + t), e ? 0 : t, z, t, e ? H : H - 2 * t, D]); });
      for (const [k, y, nm] of [['bottom', 0, 'Дно'], ['top', H - t, 'Крыша']]) B(k, nm, 1, [t, y, z, W - 2 * t, t, D]);
      seq(cols, (i) => seq(rows - 1, (j) => B(`shelf${i}-${j}`, 'Полка', 1, [t + i * (w + t), Math.round((j + 1) * (s + t)), z, w, t, D - 5])));
      if (o.back) { B('back', 'Задняя стенка', 2, [1, 1, -4, W - 2, H - 2, 4], { mat: 'back', T: 4 }); hw('Гвоздь для ХДФ', Math.ceil((W + H) / 75)); }
      if (wall) hw('Навес мебельный (пара)', 1); else { hw('Подпятник', 4); if (H > 1200) hw('Уголок крепления к стене (от опрокидывания)', 2); }
    } },
  cornerShelf: { name: 'Полки угловые', mats: ['Стенки', 'Полки'], opts: { rows: n('Полок', 5, 2, 10), form: one('Край полки', 'round', { round: 'Скруглённый', diag: 'Срезанный', rect: 'Прямой' }), side: flag('Одна стенка (к боку шкафа)') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, wall } = c, z0 = o.side ? 0 : t, w = W - t, d = D - z0, r = Math.min(w, d);
      B('wall-a', 'Стенка', 0, [0, 0, 0, t, H, D]); if (!o.side) B('wall-b', 'Стенка', 2, [t, 0, 0, W - t, H, t]);
      const q = O.quarter(r), form = o.form === 'rect' ? null : o.form === 'diag' ? [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: 60 }, { x: 60, y: d }, { x: 0, y: d }] : [{ x: 0, y: 0 }, ...(w - r > 1 ? [{ x: w - r, y: 0 }] : []), ...q.map((p) => ({ ...p, x: p.x + w - r })), ...(d - r > 1 ? [] : [])];
      const pts = form && o.form === 'round' ? [{ x: 0, y: 0 }, ...q.map((p) => ({ ...p, x: (p.x * w) / r, y: (p.y * d) / r })).map((p) => (Math.abs(w - d) > 1 ? { x: p.x, y: p.y } : p))] : form;
      seq(o.rows, (i) => { const y = wall || o.rows < 2 ? ((H - t - 60) * i) / Math.max(1, o.rows - 1) + 30 : 60 + ((H - 60 - t) * i) / (o.rows - 1); B(`shelf${i}`, 'Полка', 1, [t, Math.round(y), z0, w, t, d], { mat: 'front', form: pts }); });
      if (wall) hw('Дюбель с шурупом для стены', 4); else { hw('Подпятник', 3); hw('Уголок крепления к стене (от опрокидывания)', 1); }
    } },
  ledge: { name: 'Полка настенная', mats: ['Стенка', 'Полка'], opts: { lip: flag('Бортик спереди'), sides: flag('Бока'), count: n('Ярусов', 1, 1, 4), hooks: n('Крючков', 0, 0, 10) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw, fit } = c, N = fit('Ярусов', o.count, Math.floor((H - t - 60) / 110) + 1), s = o.sides ? t : 0;
      B('back', 'Стенка', 2, [s, 0, 0, W - 2 * s, H, t]); if (o.sides) for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Бок', 0, [x, 0, 0, t, H, D]);
      seq(N, (i) => { const y = N === 1 ? (o.hooks ? H - t - 40 : 0) : Math.round((i * (H - Math.max(t, o.lip ? 60 : t) - (H > 400 ? 60 : 0))) / (N - 1 || 1)); B(`shelf${i}`, 'Полка', 1, [s, y, t, W - 2 * s, t, D - t - (o.lip ? t : 0)], { mat: 'front' }); if (o.lip) B(`lip${i}`, 'Бортик', 2, [s, y, D - t, W - 2 * s, 60, t], { mat: 'front' }); });
      if (o.hooks) { seq(o.hooks, (i) => c.x.push({ type: 'hook', x: (W * (i + 0.5)) / o.hooks, y: Math.max(20, H * 0.35), z: t })); hw('Крючок мебельный', o.hooks); }
      hw('Дюбель с шурупом для стены', Math.max(2, Math.ceil(W / 400)));
    } },
  reception: { name: 'Стойка ресепшн', mats: ['Корпус', 'Лицевая панель'], opts: { desk: n('Высота рабочего стола', 750, 680, 900), shelf: n('Глубина верхней полки', 300, 150, 450), shelves: n('Полок под столом', 0, 0, 3), rib: flag('Рейки на лицевой панели') },
    make: (c, { W, H, D, t, o }) => {
      // z = 0 — сторона сотрудника, вперёд (z = D) смотрит лицевая панель
      const { B, hw } = c, zf = D - t, hc = H - t, w = W - 2 * t, xm = Math.round(W * 0.68);
      B('front', 'Панель лицевая', 2, [0, 0, zf, W, hc, t], { mat: 'front' }); for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Бок', 0, [x, 0, 0, t, hc, zf]);
      const ds = Math.min(o.shelf, D); B('counter', 'Полка для посетителей', 1, [0, hc, D - ds, W, t, ds + 20], { mat: 'front' });
      B('desk', 'Рабочий стол', 1, [t, o.desk - t, 0, w, t, zf]);
      if (o.shelves) { B('mid', 'Перегородка', 0, [xm, 0, 0, t, o.desk - t, zf - 20]); seq(o.shelves, (i) => B(`shelf${i}`, 'Полка', 1, [xm + t, Math.round(80 + ((o.desk - 200) * i) / o.shelves), 0, W - 2 * t - xm, t, zf - 40])); }
      else if (W > 1300) B('mid', 'Опора средняя', 0, [(W - t) / 2, 0, zf - 300, t, o.desk - t, 300]);
      if (o.rib) { const nr = Math.round(W / 60); seq(nr, (i) => B(`rib${i}`, 'Рейка', 2, [Math.round((W * i) / nr) + 12, 0, D, 36, hc, 10], { mat: 'front', T: 10, held: 1 })); hw('Клей монтажный, м', Math.round((nr * hc) / 1000)); }
      hw('Подпятник', W > 1300 ? 6 : 4);
    } },
  tiers: { name: 'Горка для выкладки', mats: ['Корпус', 'Ступени'], opts: { rows: n('Ступеней', 3, 2, 5) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, N = o.rows, d = D / N, h = H / N;
      seq(N, (i) => { const z0 = D - (i + 1) * d, y = Math.round((i + 1) * h); B(`tread${i}`, 'Ступень', 1, [0, y - t, z0, W, t, d], { mat: 'front' }); B(`riser${i}`, 'Подступёнок', 2, [t, Math.round(i * h), z0 + d - t, W - 2 * t, y - t - Math.round(i * h), t], { mat: 'front' });
        for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}${i}`, 'Бок', 0, [x, i ? 0 : 0, z0, t, y - t, d]); });
      hw('Подпятник', 4); hw('Уголок мебельный 30×30', 2 * (N - 1) * 2);
    } },
  chest: { name: 'Сундук', mats: ['Корпус', 'Крышка и перед'], opts: { div: n('Перегородок', 0, 0, 4), lid: flag('Крышка', 1), legs: n('Высота опор', 0, 0, 200), hand: flag('Прорези-ручки') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, y0 = o.legs, hl = o.lid ? H - t : H, zb = 0;
      const grip = o.hand ? [{ id: 'grip', t: 'rect', x: 0, y: 0, w: 120, h: 32, r: 16, depth: 0, note: 'прорезь-ручка' }] : null;
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Бок', 0, [x, y0, zb, t, hl - y0, D], grip ? { auto: [{ ...grip[0], x: D / 2, y: hl - y0 - 70 }] } : {});
      B('front', 'Передняя стенка', 2, [t, y0, D - t, W - 2 * t, hl - y0, t], { mat: 'front' }); B('rear', 'Задняя стенка', 2, [t, y0, zb, W - 2 * t, hl - y0, t]); B('floor', 'Дно', 1, [t, y0, t, W - 2 * t, t, D - 2 * t]);
      seq(o.div, (i) => B(`div${i}`, 'Перегородка', 0, [t + ((W - 2 * t + t) * (i + 1)) / (o.div + 1) - t, y0 + t, t, t, hl - y0 - t - 30, D - 2 * t]));
      if (o.lid) { B('lid', 'Крышка', 1, [0, hl, 0, W, t, D], { mat: 'front', held: 1 }); hw('Петля рояльная, мм', Math.round(W - 40)); hw('Газовый лифт для крышки', W > 700 ? 2 : 1); }
      if (o.legs) { for (const x of [50, W - 50]) for (const z of [50, D - 50]) c.x.push({ type: 'leg', x, z, h: y0 }); hw('Опора регулируемая', 4); } else hw('Подпятник', 4);
    } },
  slats: { name: 'Реечная панель', mats: ['Основа', 'Рейки'], opts: { slat: n('Ширина рейки', 40, 16, 120), gap: n('Промежуток', 20, 8, 80), dir: one('Рейки', 'v', { v: 'Вертикально', h: 'Горизонтально' }), shelf: n('Полка на высоте (0 — без неё)', 0, 0, 1600) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, T = 16, v = o.dir !== 'h', len = v ? W : H, N = Math.max(1, Math.floor((len + o.gap) / (o.slat + o.gap))), w = o.slat, g = N > 1 ? (len - N * w) / (N - 1) : 0;
      const nb = Math.ceil(W / 1200); seq(nb, (i) => B(`base${i}`, 'Основа панели', 2, [(W * i) / nb, 0, 0, W / nb, H, T], { T, held: 1 }));
      seq(N, (i) => B(`slat${i}`, 'Рейка', 2, v ? [i * (w + g), 0, T, w, H, t] : [0, i * (w + g), T, W, w, t], { mat: 'front', held: 1 }));
      if (o.shelf > 60 && o.shelf < H - 60) { B('shelf', 'Полка', 1, [W * 0.1, o.shelf, T + t, W * 0.8, t, D - T - t], { mat: 'front', held: 1 }); hw('Кронштейн скрытый для полки', Math.max(2, Math.ceil(W / 600))); }
      hw('Саморез 3,5×30', N * Math.max(2, Math.ceil((v ? H : W) / 500))); hw('Дюбель с шурупом для стены', nb * 2 * Math.max(2, Math.ceil(H / 700)));
    } },
  radiator: { name: 'Экран для батареи', mats: ['Короб', 'Лицевая панель'], opts: { slot: n('Ширина прорези', 20, 10, 60), pitch: n('Шаг прорезей', 50, 25, 120), top: flag('Крышка', 1) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, ht = o.top ? H - t : H, h = ht - 60, N = Math.max(1, Math.floor((W - 2 * t - 120) / o.pitch)), x0 = (W - (N - 1) * o.pitch) / 2;
      if (o.top) B('top', 'Крышка', 1, [0, ht, 0, W, t, D], { mat: 'front', auto: seq(Math.max(1, Math.floor((W - 160) / 260)), (i, a = Math.max(1, Math.floor((W - 160) / 260))) => ({ id: `v${i}`, t: 'rect', x: (W * (i + 0.5)) / a, y: Math.max(40, D * 0.4), w: 180, h: 24, r: 12, depth: 0, note: 'прорезь для тёплого воздуха' })) });
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Бок', 0, [x, 0, 0, t, ht, D - t]);
      B('front', 'Панель с прорезями', 2, [0, 60, D - t, W, h, t], { mat: 'front', auto: seq(N, (i) => ({ id: `s${i}`, t: 'rect', x: x0 + i * o.pitch, y: h / 2, w: o.slot, h: h - 140, r: o.slot / 2, depth: 0, note: 'прорезь' })) });
      B('stretch', 'Связка', 2, [t, ht - 60, 0, W - 2 * t, 60, t]); hw('Подпятник', 4);
    } },
  pet: { name: 'Домик для питомца', mats: ['Корпус', 'Перед и крыша'], opts: { hole: n('Диаметр входа', 220, 120, 420), legs: n('Высота опор', 60, 0, 300), cushion: flag('Крыша-лежанка', 1) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, y0 = o.legs, h = H - y0, d = Math.min(o.hole, h - 2 * t - 60, W - 2 * t - 60);
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Бок', 0, [x, y0, 0, t, h - t, D - t]); B('floor', 'Дно', 1, [t, y0, 0, W - 2 * t, t, D - t]); B('roof', 'Крыша', 1, [0, H - t, 0, W, t, D], { mat: 'front' });
      B('rear', 'Задняя стенка', 2, [t, y0 + t, 0, W - 2 * t, h - 2 * t, t]); B('front', 'Стенка со входом', 2, [0, y0, D - t, W, h - t, t], { mat: 'front', auto: [{ id: 'in', t: 'hole', x: W / 2, y: (h - t) / 2, d, depth: 0, note: 'вход' }] });
      if (o.cushion) c.x.push({ type: 'slab', box: [20, H, 20, W - 40, 50, D - 40], color: '#c9bba6', soft: 20 });
      if (o.legs) { for (const x of [45, W - 45]) for (const z of [45, D - 45]) c.x.push({ type: 'leg', x, z, h: y0 }); hw('Опора регулируемая', 4); } else hw('Подпятник', 4);
    } },
  feeder: { name: 'Подставка с отверстиями', mats: ['Опоры', 'Верх'], opts: { count: n('Отверстий', 2, 1, 6), d: n('Диаметр отверстия', 150, 40, 300) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c; B('top', 'Верх', 1, [0, H - t, 0, W, t, D], { mat: 'front', auto: seq(o.count, (i) => ({ id: `h${i}`, t: 'hole', x: (W * (i + 0.5)) / o.count, y: D / 2, d: Math.min(o.d, D - 40, W / o.count - 20), depth: 0, note: 'отверстие под миску или кашпо' })) });
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Опора', 0, [x, 0, 0, t, H - t, D]); B('rear', 'Царга', 2, [t, H - t - Math.min(80, (H - t) / 2), 0, W - 2 * t, Math.min(80, (H - t) / 2), t]); hw('Подпятник', 4);
    } },
  screen: { name: 'Перегородка', mats: ['Каркас', 'Рейки'], opts: { slat: n('Глубина рейки', 100, 40, 200), pitch: n('Шаг реек', 120, 60, 300), box: n('Высота тумбы-основания', 0, 0, 900) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, yb = o.box >= 200 ? o.box : t, d = Math.min(D, o.slat), z = (D - d) / 2;
      if (o.box >= 200) { for (const [k, x] of [['l', 0], ['r', W - t]]) B(`box-${k}`, 'Бок тумбы', 0, [x, 0, 0, t, yb - t, D]); const nn = Math.max(1, Math.round(W / 600)), w = (W - t * (nn + 1)) / nn; seq(nn - 1, (i) => B(`box-p${i}`, 'Перегородка тумбы', 0, [(i + 1) * (w + t), 0, 0, t, yb - t, D])); seq(nn, (i) => B(`box-s${i}`, 'Дно тумбы', 1, [t + i * (w + t), 60, 0, w, t, D])); }
      B('sill', 'Нижняя плита', 1, [0, yb - t, 0, W, t, D]); B('head', 'Верхняя плита', 1, [0, H - t, 0, W, t, D]);
      const N = Math.max(2, Math.floor((W - t) / o.pitch) + 1), p = (W - t) / (N - 1); seq(N, (i) => B(`slat${i}`, 'Рейка', 0, [Math.round(i * p), yb, z, t, H - t - yb, d], { mat: 'front' }));
      hw('Анкер в пол и потолок', 4);
    } },
  tray: { name: 'Надставка с бортиком', mats: ['Основание', 'Борта'], opts: { div: n('Перегородок', 0, 0, 6), front: n('Передний борт', 0, 0, 200) },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c; B('floor', 'Основание', 1, [t, 0, t, W - 2 * t, t, D - t - (o.front >= 40 ? t : 0)]); B('rear', 'Борт задний', 2, [t, 0, 0, W - 2 * t, H, t], { mat: 'front' });
      for (const [k, x] of [['l', 0], ['r', W - t]]) B(`side-${k}`, 'Борт боковой', 0, [x, 0, 0, t, H, D], { mat: 'front' }); if (o.front >= 40) B('front', 'Борт передний', 2, [t, 0, D - t, W - 2 * t, Math.min(o.front, H), t], { mat: 'front' });
      seq(o.div, (i) => B(`div${i}`, 'Перегородка', 0, [t + ((W - t) * (i + 1)) / (o.div + 1) - t, t, t, t, H - t - 20, D - t - (o.front >= 40 ? t : 10)])); hw('Накладка войлочная', 4);
    } },
  duct: { name: 'Короб декоративный', mats: ['Основа', 'Лицевая панель'], opts: { hatch: n('Высота лючка (0 — без него)', 0, 0, 800), corner: flag('В углу (одна боковина)') },
    make: (c, { W, H, D, t, o }) => {
      const { B, hw } = c, hh = o.hatch >= 150 ? o.hatch : 0, y1 = hh ? Math.min(H - 300, 500) : 0, w = o.corner ? W - t : W - 2 * t, x0 = o.corner ? 0 : t;
      if (!o.corner) B('side-l', 'Боковина', 0, [0, 0, 0, t, H, D - t]); B('side-r', 'Боковина', 0, [W - t, 0, 0, t, H, D - t]);
      if (!hh) B('front', 'Панель лицевая', 2, [0, 0, D - t, W, H, t], { mat: 'front' });
      else { B('front', 'Панель лицевая нижняя', 2, [0, 0, D - t, W, y1, t], { mat: 'front' }); B('hatch', 'Лючок съёмный', 2, [0, y1 + 2, D - t, W, hh - 4, t], { mat: 'front', held: 1 }); B('front2', 'Панель лицевая верхняя', 2, [0, y1 + hh, D - t, W, H - y1 - hh, t], { mat: 'front' }); hw('Магнит для лючка', 4); }
      seq(Math.max(2, Math.ceil(H / 800)), (i, N = Math.max(2, Math.ceil(H / 800))) => B(`rib${i}`, 'Ребро', 1, [x0, Math.round(((H - t) * i) / (N - 1)), 0, w, t, D - t]));
      hw('Уголок мебельный 30×30', 2 * Math.ceil(H / 500)); hw('Дюбель с шурупом для стены', 2 * Math.ceil(H / 500));
    } },
};

// Свои размеры вида с допустимыми пределами
export function frameOf(m) {
  const F = FRAMES[m.frame?.k]; if (!F) return null;
  const o = {}; for (const [k, q] of Object.entries(F.opts)) { const v = m.frame[k]; o[k] = q.list ? (q.list[v] ? v : q.def) : q.flag ? (v == null ? !!q.def : !!v) : lim(Number.isFinite(+v) && v !== '' && v != null ? +v : q.def, q.a, q.b); }
  return o;
}
// Плиты, у которых участок длиннее 1200 мм ни на чём не лежит: [{ p, gap }]
export function frameSpans(m, built) {
  const out = [], P = built.parts, X = built.extras || [];
  for (const p of P) {
    const [x, y, z, w, h, d] = p.box; if ((p.thAx ?? -1) !== 1 || w <= 1200 || p.held || y < 2) continue;
    const at = [];
    for (const q of P) { if (q === p || q.thAx === 1) continue; const [a, b, c, e, f, g] = q.box; if (c >= z + d + 1 || c + g <= z - 1 || a >= x + w + 1 || a + e <= x - 1) continue; const under = Math.abs(b + f - y) < 2, by = b < y + h && b + f > y && (a + e <= x + 2 || a >= x + w - 2 || c + g <= z + 2 || c >= z + d - 2); if (under || by) at.push([a, a + e]); }
    for (const e of X) if ((e.type === 'leg' || e.type === 'pole') && Math.abs(e.h - y) < 3) { const r = e.type === 'pole' ? 150 : 25; at.push([e.x - r, e.x + r]); }
    at.sort((a, b) => a[0] - b[0]); let c = x, gap = 0, first = true; for (const [a, b] of at) { if (a > c) gap = Math.max(gap, (a - c) * (first ? 2 : 1)); c = Math.max(c, b); first = false; } gap = Math.max(gap, (x + w - c) * 2);
    if (gap > 1200 * Math.max(1, h / 18)) out.push({ p, gap: at.length ? gap : w });
  }
  return out;
}
export function buildFrame(m, c, finish) {
  const r = m.rules, t = r.t, o = frameOf(m), { part, hw, extras } = c, { W, H, D } = m, wall = r.base === 'none';
  const B = (key, name, ax, box, q = {}) => {
    if (Math.min(box[3], box[4], box[5]) < 3) return;
    const T = box[3 + ax], two = [0, 1, 2].filter((i) => i !== ax).map((i) => box[3 + i]), p = { key, name, group: q.mat === 'back' ? 'Задняя стенка' : q.mat === 'front' ? 'Лицевые' : 'Корпус', mat: q.mat || 'body', L: Math.max(...two), Wd: Math.min(...two), T, thAx: ax, edges: [0, 0, 0, 0], box };
    if (q.form) p.form = { p: q.form.map((a) => ({ ...a, e: r.edgeVisible })) };
    if (q.auto) p.auto = q.auto.map((a) => ({ ax: 0, ay: 0, ...a }));
    if (q.held || q.stick) p.held = true;
    part(p);
  };
  // сколько просили и сколько поместилось: о разнице — предупреждение
  const fit = (label, want, max) => { const k = Math.max(0, Math.min(want, max)); if (k < want) c.warnings.push(`${label}: поместилось ${k} из ${want}.`); return k; };
  FRAMES[m.frame.k].make({ B, hw, fit, x: extras, t, wall }, { W, H, D, t, o, topT: r.topT || t });
  for (const p of c.parts) { if (p.mat === 'back') continue; for (const f of edgeFaces(p)) if (!(f.ax === 1 && f.s < 0 && p.box[1] < 1) && openShare(p, f, c.parts) > 0.2) p.edges[f.i] = r.edgeVisible; }
  return finish(m, c);
}
