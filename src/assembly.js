// Схема сборки: изометрия «в разлёте» с номерами позиций (как в карте раскроя) и порядок сборки.
// Чистые функции: на входе модель и результат build(), на выходе SVG-строка и список шагов.
import { cutList } from './rules.js';

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
// x — вправо-вниз, z (к зрителю) — влево-вниз, y — вверх: видны верх, перед и правый бок.
const iso = (x, y, z) => [(x - z) * C30, (x + z) * S30 - y];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Сдвиг детали при разлёте: от центра изделия, фасады и ящики — вперёд.
function explodeBox(p, c, k) {
  const [x, y, z, w, h, d] = p.wbox || p.box;
  const cx = x + w / 2, cy = y + h / 2, cz = z + d / 2;
  let dx = (cx - c[0]) * k, dy = (cy - c[1]) * k * 0.6, dz = (cz - c[2]) * k;
  if (p.group === 'Фасады' || /Дверь|Фасад/.test(p.name)) dz += 450 * k * 2;
  else if (p.group === 'Ящики') dz += 250 * k * 2;
  if (p.mat === 'back') dz -= 300 * k * 2;
  return [x + dx, y + dy, z + dz, w, h, d];
}

export function assemblySvg(m, built, { explode = 0.35, numbers = true } = {}) {
  const parts = built.parts.filter((p) => p.box && p.box[3] > 0 && p.box[4] > 0 && p.box[5] > 0);
  if (!parts.length) return '<p class="hint">Нет деталей.</p>';
  const rows = cutList(built.parts);
  const pos = new Map();
  rows.forEach((r, i) => r.keys.forEach((k) => pos.set(k, i + 1)));
  const c = [m.W / 2, m.H / 2, m.D / 2];
  const items = parts.map((p) => ({ p, b: explodeBox(p, c, explode) }));
  // дальние и нижние — раньше (художник)
  items.sort((a, b) => (a.b[0] + a.b[2] + a.b[1]) - (b.b[0] + b.b[2] + b.b[1]) || (a.b[2] + a.b[5]) - (b.b[2] + b.b[5]));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const polys = [], labels = [], seen = new Set();
  for (const { p, b } of items) {
    const [x, y, z, w, h, d] = b;
    const P = (a, bb, cc) => iso(a, bb, cc);
    // под скатом: верх детали слева (yl) и справа (yr) на разной высоте; у наклонной крыши — и низ
    const wp = p.wpoly, fp = p.under && p.form?.p, side = (k) => (fp ? Math.max(...fp.filter((q) => (k ? q.x > w - 1 : q.x < 1)).map((q) => q.y), 0) : h);
    const dy = y - (p.wbox || p.box)[1], yl = wp ? wp[0][1] + dy : y + side(0), yr = wp ? wp[1][1] + dy : y + side(1), bl = wp ? wp[3][1] + dy : y, br = wp ? wp[2][1] + dy : y;
    const top = [P(x, yl, z), P(x + w, yr, z), P(x + w, yr, z + d), P(x, yl, z + d)];
    const front = [P(x, bl, z + d), P(x + w, br, z + d), P(x + w, yr, z + d), P(x, yl, z + d)];
    const right = [P(x + w, br, z), P(x + w, br, z + d), P(x + w, yr, z + d), P(x + w, yr, z)];
    for (const q of [...top, ...front, ...right]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const pts = (a) => a.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ');
    const col = esc(p.color || '#ddd');
    polys.push(`<g class="as-p" data-k="${esc(p.key)}"><polygon points="${pts(right)}" fill="${col}" class="as-r"/><polygon points="${pts(front)}" fill="${col}" class="as-f"/><polygon points="${pts(top)}" fill="${col}" class="as-t"/></g>`);
    const n = pos.get(p.key);
    if (numbers && n && !seen.has(n)) {
      seen.add(n);
      const [ax, ay] = iso(x + w / 2, y + h / 2, z + d);
      labels.push({ n, ax, ay });
    }
  }
  // выноски: номер в кружке, чуть в сторону от детали
  const R = Math.max(40, (x1 - x0) / 34);
  const spots = labels.map(({ ax, ay }, i) => ({ x: ax + (i % 2 ? 1 : -1) * R * 2.2, y: ay - R * 1.6 }));
  // раздвигаем кружки, которые налезают друг на друга
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i], b = spots[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.01, need = R * 2.3;
      if (dist >= need) continue;
      const push = (need - dist) / 2, ux = dist > 0.01 ? dx / dist : 1, uy = dist > 0.01 ? dy / dist : 0;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true;
    }
    if (!moved) break;
  }
  const lab = labels.map(({ n, ax, ay }, i) => {
    const { x: bx, y: by } = spots[i];
    return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" class="as-ld"/><circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${R.toFixed(1)}" class="as-c"/><text x="${bx.toFixed(1)}" y="${by.toFixed(1)}" font-size="${(R * 1.1).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="as-n">${n}</text>`;
  });
  const pad = R * 4;
  return `<svg class="as-svg" viewBox="${(x0 - pad).toFixed(0)} ${(y0 - pad).toFixed(0)} ${(x1 - x0 + 2 * pad).toFixed(0)} ${(y1 - y0 + 2 * pad).toFixed(0)}" role="img" aria-label="Схема сборки">${polys.join('')}${lab.join('')}</svg>`;
}

// Порядок сборки по тому, какие детали и фурнитура есть в изделии.
export function assemblySteps(m, built) {
  const has = (re) => built.parts.some((p) => re.test(p.name));
  const hw = built.hardware || {};
  const H = (k) => hw[k] || 0;
  const steps = [];
  const joint = H('Эксцентриковая стяжка (минификс)') ? `эксцентриковые стяжки (${H('Эксцентриковая стяжка (минификс)')}) и шканты` : H('Конфирмат') ? `конфирматы (${H('Конфирмат')} шт.)` : 'крепёж';
  if (has(/^Бок|Перегородка|Дно|Крыша/)) steps.push(`Корпус: соедините бока, дно и крышу${has(/Перегородка/) ? ', затем перегородки' : ''} — ${joint}. Собирайте лёжа на полу, лицом вверх.`);
  if (has(/Цоколь/) && m.rules.base !== 'clip') steps.push('Цоколь: прикрутите планки цоколя снизу корпуса.');
  if (H('Опора мебельная') || has(/Опора/)) steps.push('Опоры: вкрутите регулируемые опоры в дно.');
  if (Object.keys(hw).some((k) => k.startsWith('Колесо мебельное'))) steps.push('Колёса: прикрутите площадки к дну, колёса с тормозом — спереди.');
  if (Object.keys(hw).some((k) => k.startsWith('Клипса цоколя'))) steps.push('Цоколь: прикрутите клипсы к планке и защёлкните её на опорах.');
  if (has(/Задняя стенка/)) steps.push(m.rules.backMode === 'rebate' && m.rules.back ? 'Задняя стенка «в четверть»: вложите её сзади в ступеньку корпуса, проверьте диагонали и закрепите саморезами.' : m.rules.backMode === 'groove' && m.rules.back ? 'Задняя стенка «в паз»: заведите её в пазы до установки крыши.' : `Проверьте диагонали корпуса и прибейте заднюю стенку (${H('Гвоздь для ХДФ')} гвоздей, шаг ~150 мм) — она держит геометрию.`);
  if (has(/^Полка$/)) steps.push('Неподвижные полки — на крепёж корпуса (уже на шаге 1, если удобнее).');
  if (has(/Полка съёмная/)) steps.push(`Съёмные полки: вставьте полкодержатели (${H('Полкодержатель')} шт.) и положите полки.`);
  if (H('Штанга Ø25, мм')) steps.push('Штанги: установите штангодержатели и штанги.');
  if (has(/Бок ящика/)) steps.push('Ящики: соберите короба, прикрутите направляющие к корпусу и к ящикам, вставьте ящики, прикрутите фасады ящиков и выставьте зазоры.');
  if (has(/^Дверь$/)) steps.push(`Двери: вставьте петли (${Object.entries(hw).filter(([k]) => /^Петля (накл|полу|вкл)/.test(k)).reduce((a, [, v]) => a + v, 0) || '—'} шт.) в чашки, навесьте двери на планки и отрегулируйте зазоры ~${m.rules.gap} мм.`);
  if (has(/Дверь-купе/)) steps.push('Купе: прикрутите верхнюю и нижнюю направляющие, вставьте двери сверху, выставьте ролики.');
  const handles = Object.entries(hw).filter(([k]) => /ручк/i.test(k)).reduce((a, [, v]) => a + v, 0);
  if (handles) steps.push(`Ручки: ${handles} шт. по разметке присадки.`);
  if (built.hang) steps.push(built.hang.thru ? 'Подвесьте шкаф: приложите к стене по уровню, просверлите стену через отверстия в стенках и притяните дюбелями.' : `Подвесьте шкаф: ${built.hang.rails.length ? 'закрепите шину на стене по уровню' : 'закрепите планки или крючки на стене по уровню'}, повесьте шкаф вдвоём${built.hang.items.some((q) => !q.flat) ? ', выставьте высоту и прижим винтами навесов' : ''}${built.hang.brackets.length ? ', прикрутите уголки под крышей' : ''}. Стена должна выдержать ${Math.round(built.hang.all)} кг.`);
  else steps.push('Поставьте изделие на место, выровняйте по уровню и при необходимости прикрепите к стене.');
  return steps;
}
