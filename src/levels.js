// Уровни изделия: путь «изделие › секция › отсек › ящик › деталь», выбор щелчком и двойным щелчком. Чистые функции.
// Выбор описывается ключом: '' — изделие, 's1' — секция, 's1-c0' — отсек, 's1-c0-d2' — ящик, ключ детали — деталь.
import { chain, compAt, levelOf, sectionAt } from './cfg.js';
import { openings } from './layout.js';

// Узел дерева «Состава» ↔ ключ уровня: секции верхнего уровня исторически 'sec:N', остальные — 'n:<ключ>'
export const nid = (k) => (k === '' ? 'prod' : /^s\d+$/.test(k) ? `sec:${k.slice(1)}` : `n:${k}`);
export const nkey = (id) => (!id ? null : id === 'prod' ? '' : id.startsWith('sec:') ? `s${id.slice(4)}` : id.startsWith('n:') ? id.slice(2) : null);
export const isNode = (k) => k === '' || /(^|-)[scdi]\d+$/.test(k);

export function exists(m, built, k) {
  if (k === '') return true;
  const l = levelOf(k);
  if (l === 'sec') return !!sectionAt(m, k);
  if (l === 'comp') return !!compAt(m, k);
  return built.parts.some((p) => p.key === k || p.key.startsWith(`${k}-`));
}
// Путь к выбранному, начиная с изделия
export const pathOf = (m, k) => (m.type !== 'cabinet' || !k ? (k ? ['', k] : ['']) : ['', ...chain(k)]);
export const parentOf = (m, k) => { const p = pathOf(m, k); return p.length > 1 ? p[p.length - 2] : null; };
// Путь к тому, по чему щёлкнули: дверь и задняя стенка общие для нескольких отсеков — отсек берётся под курсором (pt, мм)
export function pathAt(m, p, pt) {
  if (m.type !== 'cabinet') return ['', p.key];
  let up = chain(p.key).slice(0, -1);
  if (pt && (p.mat === 'back' && !/-d\d+-|-i\d+-/.test(p.key) || /^(Дверь|Дверь-купе|Цоколь)$/.test(p.name))) {
    const o = openings(m).filter((q) => !q.c.sub?.length && pt[0] >= q.x0 && pt[0] <= q.x1 && pt[1] >= q.y0 && pt[1] <= q.y1)[0];
    if (o) up = chain(o.node);
  }
  return ['', ...up, p.key];
}
// Что выбрать: щелчок — предмет того же уровня, что и выбранный сейчас; двойной — на уровень глубже
export function pick(cur, path, deeper) {
  const now = cur[cur.length - 1];
  if (deeper) { const i = path.indexOf(now); return path[Math.min(Math.max(i, 0) + 1, path.length - 1)]; }
  if (cur.length < 2) return '';
  let i = 0;
  while (i + 1 < cur.length - 1 && i + 1 < path.length - 1 && cur[i + 1] === path[i + 1]) i++;
  return path[i + 1];
}
// Щелчок сразу по предмету: что под курсором, то и выбрано. Ящик — целиком, второй щелчок по нему — его деталь.
export function direct(cur, path) {
  const k = path[path.length - 1], up = path[path.length - 2] || '';
  return /-[di]\d+$/.test(up) && cur !== up && !(cur || '').startsWith(`${up}-`) ? up : k;
}
// Фасады, за которыми стоит выбранное (вид спереди): их приглушаем, чтобы было видно, что выбрано
export function coverOf(m, built, k) {
  if (!k || m.type !== 'cabinet') return new Set();
  const own = new Set(partsOf(m, built, k).map((p) => p.key)), b = boxOf(m, built, k), me = built.parts.find((p) => p.key === k);
  if (!b || me?.mat === 'front') return new Set();
  const node = isNode(k) && !/-[di]\d+$/.test(k), over = (p) => Math.min(b[0] + b[3], p.box[0] + p.box[3]) - Math.max(b[0], p.box[0]) > 12 && Math.min(b[1] + b[4], p.box[1] + p.box[4]) - Math.max(b[1], p.box[1]) > (node ? 12 : 0.5);
  return new Set(built.parts.filter((p) => p.group === 'Фасады' && p.box && p.key !== k && (node || !own.has(p.key)) && over(p) && p.box[2] >= b[2] + b[5] - 60).map((p) => p.key));
}
// Детали узла. Дверь на несколько отсеков принадлежит секции, а не отсеку.
export function partsOf(m, built, k) {
  if (k === '') return built.parts;
  const comp = levelOf(k) === 'comp';
  return built.parts.filter((p) => chain(p.key).includes(k) && !(comp && p.comps && p.comps[1] > p.comps[0]));
}
// Что не приглушать: содержимое выбранного узла и то, что его ограничивает; у детали — её соседи по узлу
export function keepOf(m, built, k) {
  if (!k || m.type !== 'cabinet') return null;
  const box = isNode(k) ? k : parentOf(m, k);
  if (!box) return null;
  const r = new Set(partsOf(m, built, box).filter((p) => levelOf(box) === 'sec' && !/-c\d+/.test(box) || !/^Дверь/.test(p.name)).map((p) => p.key)); r.add(k);
  const q = /^(.*)-(c|s)(\d+)$/.exec(`-${box}`), n = q && +q[3];
  if (q && q[2] === 'c' && n) r.add(`${box.slice(0, box.lastIndexOf('-c'))}-shelf${n - 1}`);
  if (q && q[2] === 's') r.add(`${box.slice(0, box.length - String(n).length - 1)}s${n + 1}-partition`);
  return r;
}
// Пустые отсеки узла — куда поставить «+»: [{ node, at: [x, y, z], r }]
export function emptyIn(m, k) {
  if (m.type !== 'cabinet' || !k || !['sec', 'comp'].includes(levelOf(k))) return [];
  return openings(m).filter((q) => (q.node === k || q.sec === k || q.node.startsWith(`${k}-`)) && isEmpty(q.c) && q.x1 - q.x0 > 90 && q.y1 - q.y0 > 90)
    .map((q) => ({ node: q.node, at: [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, m.D * 0.8], r: Math.min(110, (q.x1 - q.x0) * 0.5, (q.y1 - q.y0) * 0.5) }));
}
export const isEmpty = (c) => c.fill === 'none' && !c.adj && !c.sub?.length && !c.inner && !(c.acc || []).length;
// Рамка узла в мм: [x, y, z, w, h, d]
export function boxOf(m, built, k) {
  if (k === '') return [0, 0, 0, m.W, m.H, m.D];
  const l = levelOf(k);
  if (l === 'sec' || l === 'comp') {
    const o = openings(m).filter((q) => (l === 'sec' ? q.sec === k : q.node === k)); if (!o.length) return null;
    const x0 = o[0].x0, x1 = o[0].x1, y0 = Math.min(...o.map((q) => q.y0)), y1 = Math.max(...o.map((q) => q.y1));
    return [x0, y0, 0, x1 - x0, y1 - y0, m.D];
  }
  const ps = partsOf(m, built, k).map((p) => p.box); if (!ps.length) return null;
  const lo = [0, 1, 2].map((i) => Math.min(...ps.map((b) => b[i]))), hi = [0, 1, 2].map((i) => Math.max(...ps.map((b) => b[i] + b[i + 3])));
  return [...lo, ...hi.map((v, i) => v - lo[i])];
}
// Ширина и высота фасадов узла: [ширина, высота] | null
export function frontSize(m, built, k) {
  const f = built.parts.filter((p) => p.group === 'Фасады' && p.name !== 'Дверь-купе' && chain(p.key).includes(k)).map((p) => p.box); if (!f.length) return null;
  return [Math.max(...f.map((b) => b[0] + b[3])) - Math.min(...f.map((b) => b[0])), Math.max(...f.map((b) => b[1] + b[4])) - Math.min(...f.map((b) => b[1]))];
}
