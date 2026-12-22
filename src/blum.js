// Подбор фурнитуры Blum с артикулами: петли, планки, направляющие, подъёмники, толкатели.
// Источник фактов (артикулы, диапазоны, посадочные размеры) — каталог Blum «Catalogue and technical manual 2024/2025»,
// страницы указаны по печатной нумерации. Тексты, рисунки и чертежи каталога сюда не перенесены.
import { at } from './cfg.js';
import { hwSysOf, HINGE_KINDS } from './model.js';
import { HINGES } from './compat.js';

export const BLUM_SRC = 'Catalogue 2024/2025';
export const BLUM_PAGE = {
  hinge: { p: 76, code: 'DQDELA', url: 'https://www.blum.com/a210' }, wide: { p: 84, code: 'DQDHEM', url: 'https://www.blum.com/a210' },
  thick: { p: 90, code: 'DQDITA', url: 'https://www.blum.com/a210' }, thin: { p: 104, code: 'DQGT1A', url: 'https://www.blum.com/a210' },
  plate: { p: 152, url: 'https://www.blum.com/a210' }, tip: { p: 192, url: 'https://www.blum.com/a210' }, count: { p: 75 },
  movento: { p: 412, code: 'DQCZ3Y', url: 'https://www.blum.com/a410' }, moventoT: { p: 510, code: 'DQCZTA', url: 'https://www.blum.com/a410' },
  tandem: { p: 434, code: 'DQD1XA', url: 'https://www.blum.com/a420' }, tandemT: { p: 512, code: 'DQEEHC', url: 'https://www.blum.com/a420' }, tandem19: { p: 442, code: 'DQHL6M', url: 'https://www.blum.com/a420' },
  hkt: { p: 46, code: 'DQHFJY', url: 'https://www.blum.com/a170' }, hks: { p: 56, code: 'DQDD6M', url: 'https://www.blum.com/a150' }, hkxs: { p: 62, code: 'DQDDVY', url: 'https://www.blum.com/a160' },
};
// ---------- петли ----------
// на саморезах; [с доводчиком BLUMOTION, без пружины — для толкателя TIP-ON]
const HINGE = {
  std: { full: ['71B3550', '70T3550.TL'], half: ['71B3650', '70T3650.TL'], inset: ['71B3750', '70T3750.TL'] },
  wide: { full: ['71B7550', '70T7550.TL'], half: ['71B7650', '70T7650.TL'] }, // вкладная — полунакладная петля и планка 9 мм
  thick: { full: ['71B9550', '70T9550.TL'], half: ['71B9650', '70T9650.TL'], inset: ['71B9750', '70T9750.TL'] },
  thin: { full: ['71B453T', '70T453T.TL'] }, // накладка задаётся местом крепления, а не моделью
};
export const HINGE_ANGLE = { std: 110, wide: 155, thick: 95, thin: 110 };
// крестовая планка под саморез, по высоте подкладки MD
const PLATE = { 0: '173L6100', 3: '173L6130', 6: '175H9160', 9: '175H7190', 18: '175H7190.22' };
// TB (отступ чашки от края двери) = накладка − k + MD; по таблице 3…7 мм
const FA0 = { full: 11, half: 1.5, inset: -7 };
export function plateFor(kind, fa) {
  const k = FA0[kind] ?? FA0.full, r = [0, 3, 6, 9].map((md) => ({ md, tb: Math.round((fa - k + md) * 10) / 10 })).sort((a, b) => Math.abs(a.tb - 5) - Math.abs(b.tb - 5) || a.md - b.md)[0];
  return { ...r, art: PLATE[r.md], ok: r.tb >= 3 - 0.01 && r.tb <= 7 + 0.01 };
}
// Сколько петель: по диаграмме каталога — большее из числа по высоте и по весу двери (для ширины 600 мм)
export const HINGE_MAX_KG = 22, HINGE_MAX_H = 2500;
export function blumHinges(h, kg = 0) {
  const by = (v, a) => { const i = a.findIndex((x) => v <= x); return (i < 0 ? a.length - 1 : i) + 2; };
  return Math.max(by(h, [750, 1500, 2100, 2500]), by(kg, [6, 12, 17, 22]));
}
// ---------- подъёмники дверей, которые откидываются вверх ----------
export const HANDLE_KG = 0.15; // вес ручки, если он не известен (для расчёта берётся дважды)
// kh — высота корпуса, lt — глубина внутри (с видимым навесом), sets — усилие LF = высота корпуса × вес фасада; у HK-XS — на две стороны
const LIFTS = [
  { fam: 'AVENTOS HK top', pg: 'hkt', kh: [205, 600], kb: 1800, kg: 18, lt: 261, hinges: false, sets: [[420, 1610, '22K2300'], [930, 2800, '22K2500'], [1730, 5200, '22K2700'], [3200, 9000, '22K2900']], push: (a) => `${a}T`, more: [['22K8000', 'Крышки подъёмника, комплект', 1], ['20S4200', 'Крепления фасада, комплект', 1]] },
  { fam: 'AVENTOS HK-S', pg: 'hks', kh: [180, 600], lt: 240, hinges: false, sets: [[220, 500, '20K2B00.06'], [400, 1000, '20K2C00.06'], [960, 2215, '20K2E00.06']], push: (a) => a.replace('.06', 'T06'), more: [['20K4A00A02', 'Крепления фасада, комплект', 1]] },
  { fam: 'AVENTOS HK-XS', pg: 'hkxs', kh: [240, 600], lt: 125, hinges: true, single: true, sets: [[400, 2000, '20K1101'], [1000, 3000, '20K1301'], [1600, 3600, '20K1501']], psets: [[360, 1600, '20K1101'], [1000, 2400, '20K1301'], [1600, 3200, '20K1501']], push: (a) => `${a}T`, more: [['20K5101', 'Крепление подъёмника к корпусу', 2], ['20K4101', 'Крепление фасада', 2]] },
];
// h — высота корпуса, w — ширина, d — глубина внутри, kg — вес фасада с двумя весами ручки
export function pickLift({ h, w = 0, d = 999, kg, push = false }) {
  const lf = h * kg;
  if (h > 600 + 0.5) return { ok: false, lf, why: `Подъёмники AVENTOS HK рассчитаны на корпус до 600 мм, здесь ${Math.round(h)} мм` };
  for (const L of LIFTS) {
    if (h < L.kh[0] - 0.5 || h > L.kh[1] + 0.5 || w > (L.kb || 1e9) || kg > (L.kg || 1e9) || d < L.lt) continue;
    const fit = (push && L.psets || L.sets).filter(([a, b]) => lf >= a && lf <= b); // в общей зоне двух механизмов каталог советует более сильный
    if (fit.length) {
      const s = fit.at(-1), nh = L.hinges ? Math.max(w >= 1200 ? 4 : w >= 900 ? 3 : 2, lf >= 2700 ? 4 : lf >= 1800 ? 3 : 2) : 0;
      return { ok: true, lf: Math.round(lf), nh, fam: L.fam, art: push ? L.push(s[2]) : s[2], n: L.single ? 2 : 1, lo: s[0], hi: s[1], hinges: L.hinges, more: L.more, pg: L.pg };
    }
  }
  return { ok: false, lf, why: `Вес фасада ${Math.round(kg * 10) / 10} кг при высоте ${Math.round(h)} мм не попадает ни в один диапазон усилия (LF ${Math.round(lf)})` };
}
// ---------- направляющие ----------
const N760 = [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], N766 = [450, 500, 520, 550, 580, 600, 650, 700, 750], N560 = [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], N560F = [250, 270, 300, 350, 400, 450, 500, 550, 600];
export const BLUM_RUNS = { movento: 'MOVENTO', tandem: 'TANDEM' };
// Внутренняя ширина ящика SKW = LW − 42 (для боков 17–19 мм у TANDEM 560F: LW − 49); длина ящика SKL = NL − 10
export const boxCut = (fam, side) => (fam === 'tandem' && side > 16 ? 49 : 42);
export const blumGap = (fam, side) => boxCut(fam, side) / 2 - side;
export const NL_CUT = 10;
export function pickRun({ fam = 'movento', len, side = 16, kg = 0, push = false }) {
  const t = push ? 'T' : fam === 'movento' ? 'S' : 'B', bad = (why) => ({ ok: false, why });
  if (fam === 'tandem') {
    const F = side > 16;
    if (side < 11 || side > 19) return bad(`Бок ящика ${side} мм, нужен от 11 до 19 мм`);
    if (F && push) return bad('Для боков 17–19 мм в каталоге нет TANDEM с толкателем');
    if (!(F ? N560F : N560).includes(len)) return bad(`Нет длины ${len} мм`);
    if (kg > 30) return bad(`Нагрузка ${Math.round(kg)} кг, TANDEM держит до 30 кг: возьмите MOVENTO`);
    return { ok: true, name: `TANDEM ${F ? '560F' : '560H'}`, art: `${F ? '560F' : '560H'}${len}0${t}`, cap: 30, lock: 'T51.1700.04', pg: F ? 'tandem19' : push ? 'tandemT' : 'tandem' };
  }
  if (side < 11 || side > 16) return bad(`Бок ящика ${side} мм, для MOVENTO нужен до 16 мм`);
  const heavy = kg > 40;
  if (heavy && !N766.includes(len)) return bad(`Нагрузка ${Math.round(kg)} кг, при длине ${len} мм MOVENTO держит до 40 кг`);
  if (!heavy && !N760.includes(len)) return bad(`Нет длины ${len} мм`);
  const cap = heavy ? (len >= 700 ? 60 : 70) : 40;
  if (kg > cap) return bad(`Нагрузка ${Math.round(kg)} кг, MOVENTO держит до ${cap} кг`);
  return { ok: true, name: `MOVENTO ${heavy ? '766H' : '760H'}`, art: `${heavy ? '766H' : '760H'}${len}0${t}`, cap, lock: 'T51.7601', pg: push ? 'moventoT' : 'movento' };
}
export const runFam = (m) => (m?.rules?.blumRun === 'tandem' ? 'tandem' : 'movento');
export const isBlum = (m) => m?.type !== 'free' && m?.rules?.hwSys === 'blum';
const pushy = (m, key) => /push/.test(m.doorCfg?.[key]?.hm || m.style?.handle || '');
export const frontKg = (L, W, T, mdf) => (L * W * T * (mdf ? 760 : 680)) / 1e9;

// ---------- всё изделие ----------
// { rows: [{ art, name, n, base (к чему относится), tag, by: {деталь: шт}, pg }], miss: [{ key, what, why }] }
export function blumParts(m, built) {
  const by = new Map(), miss = [], parts = built?.parts || [];
  const put = (art, name, n, base, key, pg, tag = '') => { // tag — чем строки спецификации отличаются: вид петли, длина, модель подъёмника
    const id = `${art}|${base}|${tag}`, r = by.get(id) || by.set(id, { id, art, name, n: 0, base, tag, by: {}, pg }).get(id);
    r.n += n; r.by[key] = (r.by[key] || 0) + n;
  };
  if (m?.type === 'free') return { rows: [], miss };
  for (const p of parts) {
    if (p.ang && p.ang !== 'std') { if (isBlum(at(m, p.key))) miss.push({ key: p.key, what: 'hinge', why: 'Угловая дверь: петлю под этот угол выберите по каталогу' }); continue; }
    if (p.name === 'Дверь' && isBlum(at(m, p.key)) && p.fold !== 2 && !p.fold) {
      const push = pushy(m, p.key), t = push ? 1 : 0;
      if (p.lift) {
        put(p.lift.art, `Подъёмник Blum ${p.lift.fam}`, p.lift.n, 'lift', p.key, p.lift.pg, p.lift.fam.slice(8));
        for (const [a, n, q] of p.lift.more) put(a, n, q, 'lift', p.key, p.lift.pg, p.lift.fam.slice(8));
        if (push) put('956.1004', 'Толкатель Blum TIP-ON, короткий', 1, 'push', p.key, p.lift.pg);
      }
      if (p.liftWhy) miss.push({ key: p.key, what: 'lift', why: p.liftWhy });
      if (!(p.hinges > 0)) continue;
      const hm = HINGE[p.hm] ? p.hm : 'std', hk = p.hk || 'full', tag = `${HINGE_KINDS[hk].toLowerCase()}${hm === 'std' ? ',' : ` ${HINGES[hm].name}`}`, H = HINGE[hm], a = (H[hk] || (hm === 'thin' ? H.full : H.half))[t];
      put(a, `Петля Blum CLIP top${t ? '' : ' BLUMOTION'} ${HINGE_ANGLE[hm]}°`, p.hinges, 'hinge', p.key, hm === 'std' ? 'hinge' : hm, tag);
      if (p.mech !== 'lift' && p.mech !== 'flap') {
        const fa = overlay(p, parts), pl = hm === 'thin' || fa == null ? { md: 0, art: PLATE[0], ok: true } : hm === 'wide' && hk === 'inset' ? { md: 9, art: PLATE[9], ok: true } : plateFor(hk, fa);
        put(pl.art, `Планка Blum, ${pl.md} мм`, p.hinges, 'plate', p.key, 'plate', tag);
        if (!pl.ok) miss.push({ key: p.key, what: 'plate', why: `Дверь накрывает стойку на ${Math.round(fa * 10) / 10} мм — для такого вида петли в каталоге нет планки` });
        if (push) put(p.box[4] > 1300 || hk === 'inset' ? '956A1004' : '956.1004', `Толкатель Blum TIP-ON, ${p.box[4] > 1300 || hk === 'inset' ? 'длинный' : 'короткий'}`, 1, 'push', p.key, 'tip');
      } else put(PLATE[0], 'Планка Blum, 0 мм', p.hinges, 'plate', p.key, 'plate', tag);
      if (p.kg > HINGE_MAX_KG && p.mech === 'hinge') miss.push({ key: p.key, what: 'hinge', why: `Дверь весит ${Math.round(p.kg)} кг, диаграмма каталога доходит до ${HINGE_MAX_KG} кг` });
    } else if (p.name === 'Бок ящика' && p.key.endsWith('side-l') && p.run) {
      const kd = p.key.replace(/-side-l$/, ''), M = at(m, kd); if (!isBlum(M) || !hwSysOf(M).under) continue;
      const push = pushy(m, `${kd}-front`), r = pickRun({ fam: runFam(M), len: p.run, side: p.T, kg: p.load || 0, push });
      if (!r.ok) { miss.push({ key: p.key, what: 'slide', why: r.why }); continue; }
      put(r.art, `Направляющие Blum ${r.name}, ${p.run} мм`, 1, 'slide', p.key, r.pg, `${p.run} мм`);
      put(r.lock, 'Замок ящика Blum, левый и правый', 1, 'lock', p.key, r.pg);
    }
  }
  return { rows: [...by.values()], miss };
}
// на сколько дверь накрывает стойку со стороны петель (вкладная — минус зазор)
function overlay(p, parts) {
  const [x, y, , w, h] = p.box, r = p.hinge === 'r', e = r ? x + w : x;
  const v = parts.filter((q) => q !== p && q.box && Math.abs(q.box[3]) < 60 && q.box[4] > 200 && q.box[1] <= y + h / 2 && q.box[1] + q.box[4] >= y + h / 2 && q.group === 'Корпус' && Math.abs(q.box[0] + q.box[3] / 2 - e) < 60).sort((a, b) => Math.abs(a.box[0] + a.box[3] / 2 - e) - Math.abs(b.box[0] + b.box[3] / 2 - e))[0];
  return v ? (r ? e - v.box[0] : v.box[0] + v.box[3] - e) : null;
}
export const blumRef = (pg) => { const b = BLUM_PAGE[pg]; return b ? { page: b.p, code: b.code || '', url: b.url || '' } : null; };
