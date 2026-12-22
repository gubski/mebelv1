// Сколько петель нужно двери: по высоте и по весу, берётся большее. Чистая логика.
// Пороги — обычная практика мастерских, не таблица производителя (у Blum — своя диаграмма, blum.js).
export const DOOR_DENS = 750, MIRROR_KG = 10; // кг/м³ плиты; кг/м² зеркала 4 мм
export const KG_STEPS = [6, 12, 17, 22, 27], MAX_DOOR_KG = 27;
const H_STEPS = [900, 1600, 2000];
const by = (v, st) => 2 + st.filter((x) => v > x).length;
export const doorKg = (L, W, T, { dens = DOOR_DENS, mirror = false } = {}) => (L * W * T * dens) / 1e9 + (mirror ? (L * W * MIRROR_KG) / 1e6 : 0);
// Почему столько петель — одной строкой
const R1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
export const hingeWhy = (p) => `Нужно ${p.need}: дверь ${Math.round(p.L)} мм, ${R1(p.kg)} кг. ${p.need > p.byH ? `По высоте хватило бы ${p.byH}, больше — из-за веса.` : 'Хватает по высоте и по весу.'}`;
export function hingeNeed(h, kg = 0) {
  const byH = by(h, H_STEPS), byKg = by(kg, KG_STEPS);
  return { n: Math.max(byH, byKg), byH, byKg };
}
