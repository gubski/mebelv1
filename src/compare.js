// Сравнение вариантов: одно и то же изделие с разными настройками — детали, материалы, вес, листы, цена (без экрана).
import { solve } from './layout.js';
import { build } from './rules.js';
import { drillMap, holeCount } from './drill.js';
import { billOfMaterials } from './costs.js';
import { estimate } from './prices.js';
import { pricesFor } from './standards.js';

// Плотность, кг/м³ — типовые значения, вес выходит примерный
const DENS = { back: 850, glass: 2500, mirror: 2500, metal: 7800, stone: 2600 };
export const partKg = (p) => { const [, , , w, h, d] = p.box, v = (p.flat ? p.flat.area * p.T : p.outline || p.prism ? p.L * p.Wd * p.T : w * h * d) / 1e9; return v * (p.sheet ? 750 : DENS[p.mk] || DENS[p.mat] || 700); };
const r = (x, k = 1) => Math.round(x * k) / k;

export function facts(m0, prices) {
  const m = JSON.parse(JSON.stringify(m0)); solve(m);
  const b = build(m), bill = billOfMaterials(b.parts, b.hardware, m.rules), g = (n) => bill.find((x) => x.group === n)?.rows || [];
  const holes = [...drillMap(m, b).values()].reduce((a, h) => a + holeCount(h), 0), P = pricesFor(prices, m), est = estimate(bill, { holes }, P);
  const sheets = g('Плитные материалы').reduce((a, x) => a + x.qty, 0), area = b.parts.filter((p) => !['glass', 'top'].includes(p.mat) && !p.buy).reduce((a, p) => a + p.L * p.Wd, 0) / 1e6;
  return { m, b, size: [m.W, m.H, m.D].map(Math.round), parts: b.parts.length, area: r(area, 100), sheets, edge: r(g('Кромка').reduce((a, x) => a + (x.raw || 0), 0), 10), holes,
    hw: Object.entries(b.hardware).filter(([k, n]) => n > 0 && !/, (мм|м²)$/.test(k)).reduce((a, [, n]) => a + n, 0), kg: r(b.parts.reduce((a, p) => a + partKg(p), 0)), price: est.client, missing: est.missing, cur: P.cur, warnings: b.warnings.length };
}
export const FACT_ROWS = [['size', 'Размер, мм'], ['parts', 'Деталей'], ['area', 'Плиты, м²'], ['sheets', 'Листов'], ['edge', 'Кромка, м'], ['hw', 'Фурнитуры, шт'], ['holes', 'Отверстий'], ['kg', 'Вес, кг (примерно)'], ['price', 'Цена для клиента']];

// ---------- варианты изделия ----------
// m.vars = [{ id, name, data }] — остальные варианты; открытый живёт в самом m, его имя m.varName
const bare = (m) => { const { vars, varName, ...x } = m; return JSON.parse(JSON.stringify(x)); };
let seq = 0;
const vid = () => `v${Date.now().toString(36)}${(seq++).toString(36)}`;
export const curName = (m) => m.varName || 'Вариант 1';
const free = (m) => { const used = new Set([curName(m), ...(m.vars || []).map((v) => v.name)]); let i = 2; while (used.has(`Вариант ${i}`)) i++; return `Вариант ${i}`; };
// запомнить, как сейчас, и продолжить в новом варианте
export function addVariant(m, name = '') {
  const next = name.trim() || free(m);
  (m.vars ||= []).push({ id: vid(), name: curName(m), data: bare(m) });
  m.varName = next;
  return next;
}
// открыть другой вариант: нынешний встаёт на его место. Возвращает новую модель
export function openVariant(m, id) {
  const i = (m.vars || []).findIndex((v) => v.id === id); if (i < 0) return m;
  const v = m.vars[i], vars = m.vars.slice(); vars[i] = { id: vid(), name: curName(m), data: bare(m) };
  return { ...JSON.parse(JSON.stringify(v.data)), name: m.name, pid: m.pid, vars, varName: v.name };
}
export function dropVariant(m, id) { m.vars = (m.vars || []).filter((v) => v.id !== id); if (!m.vars.length) { delete m.vars; } }
export function renameVariant(m, id, name) { if (!name.trim()) return; if (!id) m.varName = name.trim(); else { const v = (m.vars || []).find((x) => x.id === id); if (v) v.name = name.trim(); } }
export const variantList = (m) => [{ id: '', name: curName(m), data: bare(m), cur: true }, ...(m.vars || [])];
