// Совместимость фурнитуры — данными: чтобы добавить новую петлю или направляющую, достаточно строки в таблице.
// need: { поле: [от, до] } — чему должна соответствовать деталь; поля: T — толщина двери, H/W — размеры двери, kg — вес,
// len — длина направляющих на глубину корпуса, side — толщина бока ящика, w — внутренняя ширина под ящик.
// Числа — типовые значения отрасли (src: 'typ'), ими можно пользоваться для проекта, но перед производством сверяют
// с каталогом производителя: ok: false — ещё не подтверждено мастерской (см. checkedHw).
import { SLIDES, hwSysOf, slideOf } from './model.js';
import { at } from './cfg.js';
import { isBlum, runFam } from './blum.js';

export const HINGES = {
  std: { name: '110°', title: 'Обычная, 110°', open: 110, need: { T: [15, 24] }, src: 'typ' },
  wide: { name: '165°', title: 'Широкое открывание, 165°', open: 165, need: { T: [15, 24] }, src: 'typ', note: 'дверь уходит за край — не мешает внутренним ящикам' },
  thick: { name: '95° для толстых дверей', title: 'Для толстых дверей, 95°', open: 95, need: { T: [18, 32] }, src: 'typ' },
  thin: { name: 'без чашки, на саморезах', title: 'Для тонких дверей, без чашки', open: 110, need: { T: [8, 16] }, src: 'typ', flat: true, note: 'крепится саморезами к пласти, чашку не сверлят' },
};
export const SLIDE_NEED = {
  ball: { need: { side: [12, 19], len: [250, 600], w: [150, 1200], kg: [0, 35] }, src: 'typ' },
  roller: { need: { side: [12, 19], len: [250, 600], w: [150, 900], kg: [0, 25] }, src: 'typ' },
  under: { need: { side: [11, 16], len: [250, 600], w: [200, 1200], kg: [0, 40] }, src: 'typ' },
};
const WHY = {
  hinge: { T: 'Нужна дверь толщиной от {a} до {b} мм, сейчас {v} мм.' },
  slide: {
    side: 'Нужен бок ящика толщиной от {a} до {b} мм, сейчас {v} мм.', w: 'Нужен проём шириной от {a} до {b} мм, сейчас {v} мм.',
    kg: 'Рассчитаны на нагрузку до {b} кг, ожидается около {v} кг.', len: 'Бывают длиной от {a} до {b} мм, сейчас {v} мм.',
  },
};
const R = (v) => Math.round(v * 10) / 10;
// Подходит ли? ctx: { T, W, H, kg, side, w, len } — что известно. { ok, why }
export function fits(kind, id, ctx) {
  const it = (kind === 'hinge' ? HINGES : SLIDE_NEED)[id]; if (!it) return { ok: true, why: '' };
  for (const [f, [a, b]] of Object.entries(it.need)) {
    const v = ctx[f]; if (v == null || (v >= a - 0.01 && v <= b + 0.01)) continue;
    const why = WHY[kind][f].replace('{a}', a).replace('{b}', b).replace('{v}', R(v));
    return { ok: false, why, field: f, miss: v < a ? a - v : v - b };
  }
  return { ok: true, why: '' };
}
// Все варианты с причиной, почему недоступен: [{ id, name, ok, why }]
export const choices = (kind, ctx) => Object.entries(kind === 'hinge' ? HINGES : SLIDE_NEED).map(([id, x]) => ({ id, name: kind === 'hinge' ? x.title : SLIDES[id], note: x.note || '', ...fits(kind, id, ctx) }));
// Ближайшая замена: подходящий вариант, самый похожий на прежний (порядок таблицы)
export const nearest = (kind, id, ctx) => choices(kind, ctx).filter((c) => c.ok && c.id !== id)[0] || null;

export const hingeOf = (m, key) => { const r = at(m, key).rules; return HINGES[r.hinge] ? r.hinge : 'std'; };
export const doorCtx = (p) => ({ T: p.T, W: p.box[3], H: p.box[4] });
export const drawerCtx = (m, built, side) => { const kd = side.key.replace(/-side-[lr]$/, ''), f = built.parts.find((q) => q.key === `${kd}-front`), M = at(m, kd); return { side: side.T, len: side.run || side.L, w: f ? f.box[3] : undefined, kind: slideOf(M), sys: hwSysOf(M), ...(isBlum(M) && runFam(M) === 'tandem' ? { side: Math.min(side.T, side.T <= 19 ? 16 : side.T) } : {}) }; }; // у TANDEM есть модель и для боков 17–19 мм
// Что в изделии несовместимо: [{ kind, id, key, name, why, alt }]
export function mismatches(m, built) {
  const r = [];
  for (const p of built.parts) {
    if (p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge') {
      const id = hingeOf(m, p.key), f = fits('hinge', id, doorCtx(p));
      if (!f.ok) r.push({ kind: 'hinge', id, key: p.key, name: HINGES[id].title, why: f.why, alt: nearest('hinge', id, doorCtx(p)) });
    } else if (p.name === 'Бок ящика' && p.key.endsWith('side-l')) {
      const c = drawerCtx(m, built, p), f = fits('slide', c.kind, c);
      if (!f.ok) r.push({ kind: 'slide', id: c.kind, key: p.key.replace(/-side-l$/, ''), name: SLIDES[c.kind], why: f.why, alt: nearest('slide', c.kind, c) });
    }
  }
  return r;
}
