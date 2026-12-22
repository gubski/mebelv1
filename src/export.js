import { cutList } from './rules.js';
import { segPts } from './shape.js';
import { slotRect } from './drill.js';
import { zipSync } from 'fflate';
import { tr, trText } from './i18n.js';
import { ShapeUtils, Vector2 } from 'three';
import { facesOf } from './step.js';
import { xlsx } from './xlsx.js';

export const MAT_NAMES = { body: 'ЛДСП корпус', front: 'ЛДСП фасад', box: 'ЛДСП ящики', back: 'ХДФ', top: 'Столешница', glass: 'Стекло', clad: 'Облицовка', trim: 'Металл' };
// материал детали / строки раскроя / группы листов: фасады из МДФ и покупные — отдельно
export const matName = (p) => (p.mkName ? p.mkName : p.sheet ? `${p.sheet} фасад` : p.buy ? 'Фасад покупной' : MAT_NAMES[p.mat] || p.mat);
const fmt = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const edgeText = (e) => e.map((v) => (v ? String(v).replace('.', ',') : '-')).join(' / ');

// Внутри окна Claude прямое скачивание запрещено: там файлы сохраняются через claude.use('downloads').
// Форматы, которых нет в списке разрешённых (.b3d, .obj, .dxf), кладём в zip.
const OK_EXT = /\.(gif|png|jpe?g|webp|txt|json|md|csv|html|svg|pdf|xlsx|zip|stl)$/i;
let DL = null;
try { window.claude?.use?.('downloads').then((d) => { DL = d; }, () => {}); } catch { /* обычный браузер */ }
export let onDownloadError = (msg) => alert(msg);
export function setDownloadError(fn) { onDownloadError = fn; }

export async function download(name, data, type = 'text/plain') {
  // Английский интерфейс: таблицы, SVG и HTML выгружаются тоже по-английски (проект .json — нет, это данные).
  name = tr(name);
  if (typeof data === 'string' && /csv|svg|html|text\/plain/.test(type) && !/\.(json|obj|dxf)$/i.test(name)) data = trText(data);
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (DL) {
    let filename = name, out = blob;
    if (!OK_EXT.test(name)) {
      out = new Blob([zipSync({ [name]: new Uint8Array(await blob.arrayBuffer()) })]);
      filename = name.replace(/\.[^.]+$/, '') + '.zip';
    }
    try { await DL.save({ filename, data: out }); } catch (e) {
      if (e?.code !== 'declined') onDownloadError(`Не удалось сохранить файл: ${e?.message || e?.code || e}`);
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// Карта раскроя для Excel: разделитель «;», BOM для кириллицы.
export function toCSV(m, built) {
  const rows = [['№', 'Деталь', 'Группа', 'Материал', 'Декор', 'Толщина', 'Длина чистовая', 'Ширина чистовая', 'Длина пильная', 'Ширина пильная', 'Кол-во', 'Кромка Д1/Д2/Ш1/Ш2', 'Волокна', 'Примечание']];
  cutList(built.parts).forEach((r, i) => rows.push([i + 1, r.name, r.group, matName(r), r.decorName, r.T, fmt(r.L), fmt(r.Wd), fmt(r.cutL), fmt(r.cutWd), r.qty, edgeText(r.edges), r.grained ? (r.across ? 'поперёк длины' : 'вдоль длины') : '', r.note || '']));
  rows.push([]);
  rows.push(['Фурнитура']);
  for (const [k, v] of Object.entries(built.hardware)) rows.push(['', k, '', '', '', '', '', '', '', '', v]);
  return '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

// 3D-модель OBJ: каждая деталь — отдельный объект с настоящим контуром, вырезами и карманами (мм)
export function toOBJ(m, built) {
  let v = 1; const out = [`# ${m.name}`, '# единицы: мм'], n = (x) => Math.round(x * 1000) / 1000 || 0;
  built.parts.forEach((p, i) => {
    if (p.fake || !p.box) return;
    out.push(`o ${i + 1}_${p.name.replace(/\s+/g, '_')}`);
    for (const f of facesOf(p).flatMap((b) => b.faces)) {
      const all = f.loops.flat(); for (const q of all) out.push(`v ${n(q[0])} ${n(q[1])} ${n(q[2])}`);
      if (f.loops.length === 1 && f.loops[0].length === 4) out.push(`f ${[0, 1, 2, 3].map((k) => k + v).join(' ')}`);
      else { // многоугольник с вырезами — треугольниками, в плоскости грани
        const k = f.n.map(Math.abs).indexOf(Math.max(...f.n.map(Math.abs))), sg = f.n[k] > 0 ? 1 : -1, ax = [[1, 2], [2, 0], [0, 1]][k], flat = f.loops.map((l) => l.map((q) => new Vector2(q[ax[0]] * sg, q[ax[1]])));
        for (const t of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) out.push(`f ${t.map((q) => q + v).join(' ')}`);
      }
      v += all.length;
    }
  });
  return `${out.join('\n')}\n`;
}
// Книга Excel: раскрой, материалы, фурнитура с артикулами. bill — из costs.js, order — строки hworder.js
export function toXLSX({ parts, bill, order = [] }) {
  const mm = (e) => (e ? e : ''), cl = cutList(parts), r1 = (v) => Math.round(v * 10) / 10;
  return xlsx([
    { name: 'Раскрой', head: ['№', 'Деталь', 'Группа', 'Материал', 'Декор', 'Толщина', 'Длина чистовая', 'Ширина чистовая', 'Длина пильная', 'Ширина пильная', 'Кол-во', 'Кромка по длине 1', 'Кромка по длине 2', 'Кромка по ширине 1', 'Кромка по ширине 2', 'Текстура', 'Примечание'],
      rows: cl.map((r, i) => [i + 1, r.name, r.group, matName(r), r.decorName, r.T, r1(r.L), r1(r.Wd), r1(r.cutL), r1(r.cutWd), r.qty, ...[0, 1, 2, 3].map((k) => mm(r.edges?.[k])), r.grained ? (r.across ? 'поперёк длины' : 'вдоль длины') : '', r.note || '']) },
    { name: 'Материалы', head: ['Раздел', 'Наименование', 'Кол-во', 'Ед.', 'Примечание'], rows: bill.filter((g) => g.group !== 'Фурнитура').flatMap((g) => g.rows.map((r) => [g.group, r.name, r.qty, r.unit, r.note || ''])) },
    { name: 'Фурнитура', head: ['№', 'Артикул', 'Наименование', 'Кол-во', 'Ед.', 'Марка', 'Где'], rows: order.map((r, i) => [i + 1, r.art, r.name, r.n, r.unit, r.brand, r.where.join(', ')]) },
  ].filter((s) => s.rows.length));
}

// DXF (R12 — читает любая CAD-программа): все детали раскроя в ряд, с подписями.
// Слои: CONTOUR_<материал> — контуры, TEXT — подписи, DRILL_A — отверстия в пласти (лицо),
// DRILL_B — с обратной стороны (чашки петель), DRILL_EDGE — в торце (кружок на кромке + линия глубины).
// holes — карта присадки drillMap(m, built) (необязательно).
export const DXF_LAYERS = { TEXT: 7, DRILL_A: 1, DRILL_B: 5, DRILL_EDGE: 3, CSINK: 6 };
export function toDXF(m, built, holes = null) {
  const L = [];
  const add = (...a) => L.push(...a.map(String));
  const f = (v) => (+v).toFixed(2);
  const rows = cutList(built.parts);
  const mats = [...new Set(rows.map((r) => `CONTOUR_${String(r.mat).toUpperCase()}`))];
  // глухая фрезеровка (пазы, карманы): слой с глубиной в имени — POCKET_A_8 (лицо), POCKET_B_8 (обратная сторона), глубина 8 мм
  const pocket = (q) => `POCKET_${q.face === 'B' || /слева|снизу|сзади/.test(q.side) ? 'B' : 'A'}_${String(Math.round(q.depth * 10) / 10).replace('.', '-')}`;
  const slots = (r) => ((holes && holes.get(r.keys[0])) || []).filter((h) => h.len && h.face[0] !== 'E');
  const pockets = [...new Set(rows.flatMap((r) => [...(r.mill || []), ...slots(r)].map(pocket)))];
  const layers = { ...Object.fromEntries(mats.map((k) => [k, 7])), ...DXF_LAYERS, ...Object.fromEntries(pockets.map((k) => [k, 6])) };
  add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
  add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, Object.keys(layers).length);
  for (const [k, c] of Object.entries(layers)) add(0, 'LAYER', 2, k, 70, 0, 62, c, 6, 'CONTINUOUS');
  add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  const line = (layer, x1, y1, x2, y2) => add(0, 'LINE', 8, layer, 10, f(x1), 20, f(y1), 30, 0, 11, f(x2), 21, f(y2), 31, 0);
  const circle = (layer, x, y, r) => add(0, 'CIRCLE', 8, layer, 10, f(x), 20, f(y), 30, 0, 40, f(r));
  // кириллица — как \U+0410: файл остаётся чистым ASCII, CAD-программы показывают буквы
  const uni = (t) => tr(String(t)).replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
  const text = (x, y, hgt, t) => add(0, 'TEXT', 8, 'TEXT', 10, f(x), 20, f(y), 30, 0, 40, f(hgt), 1, uni(t));
  let x = 0, y = 0, rowH = 0;
  const maxW = 6000;
  rows.forEach((r, i) => {
    const w = r.L, h = r.Wd, lay = `CONTOUR_${String(r.mat).toUpperCase()}`;
    if (x + w > maxW) { x = 0; y -= rowH + 200; rowH = 0; }
    // фигурная деталь (ЧПУ): настоящий контур и вырезы; иначе прямоугольник
    const poly = (pts, la = lay) => pts.forEach(([u, v], k) => { const [u2, v2] = pts[(k + 1) % pts.length]; line(la, x + u, y + v, x + u2, y + v2); });
    // дуги контура — настоящими дугами (ARC), кривые — короткими отрезками
    const seg = (g, la) => {
      if (g.t === 'line') return line(la, x + g.a[0], y + g.a[1], x + g.b[0], y + g.b[1]);
      if (g.t === 'curve') { const P = [...segPts(g), g.b]; for (let k = 1; k < P.length; k++) line(la, x + P[k - 1][0], y + P[k - 1][1], x + P[k][0], y + P[k][1]); return; }
      const dg = (q) => ((Math.atan2(q[1] - g.c[1], q[0] - g.c[0]) * 180) / Math.PI + 360) % 360, [p0, p1] = g.ccw ? [g.a, g.b] : [g.b, g.a];
      add(0, 'ARC', 8, la, 10, f(x + g.c[0]), 20, f(y + g.c[1]), 30, 0, 40, f(g.r), 50, (+dg(p0)).toFixed(4), 51, (+dg(p1)).toFixed(4));
    };
    if (r.outline) {
      if (r.outlineSegs) for (const g of r.outlineSegs) seg(g, lay); else poly(r.outline);
      // круглые вырезы — кругом; сверление (до Ø40) нарисует слой присадки
      (r.outlineHoles || []).forEach((pts, k) => { const q = r.outlineCirc?.[k]; if (q?.drill && holes) return; if (q) circle(lay, x + q.x, y + q.y, q.d / 2); else poly(pts); });
      for (const q of r.mill || []) if (q.c) circle(pocket(q), x + q.c[0], y + q.c[1], q.c[2] / 2); else poly(q.pts, pocket(q));
    }
    else { line(lay, x, y, x + w, y); line(lay, x + w, y, x + w, y + h); line(lay, x + w, y + h, x, y + h); line(lay, x, y + h, x, y); }
    text(x + 20, y + h / 2, Math.min(40, h / 4), `${i + 1}. ${r.name} ${fmt(r.L)}x${fmt(r.Wd)}x${r.T} - ${r.qty} шт`);
    for (const hl of (holes && holes.get(r.keys[0])) || []) {
      if (hl.len) { // паз под ламель, рейку, скрытую стяжку
        const [a, b, c, g] = slotRect(hl, r), la = hl.face[0] === 'E' ? 'DRILL_EDGE' : pocket(hl), q = [[a, b], [a + c, b], [a + c, b + g], [a, b + g]];
        q.forEach(([u, v], k) => { const [u2, v2] = q[(k + 1) % 4]; line(la, x + u, y + v, x + u2, y + v2); });
      } else if (hl.face[0] === 'E') {
        const [dx, dy] = { E1: [1, 0], E2: [-1, 0], E3: [0, 1], E4: [0, -1] }[hl.face], dep = typeof hl.depth === 'number' ? hl.depth : 0;
        circle('DRILL_EDGE', x + hl.x, y + hl.y, hl.d / 2);
        if (dep) line('DRILL_EDGE', x + hl.x, y + hl.y, x + hl.x + dx * dep, y + hl.y + dy * dep);
      } else for (const [hx, hy] of hl.all || [[hl.x, hl.y]]) { circle(hl.face === 'B' ? 'DRILL_B' : 'DRILL_A', x + hx, y + hy, hl.d / 2); if (hl.cs) circle('CSINK', x + hx, y + hy, hl.cs / 2); }
    }
    x += w + 200;
    rowH = Math.max(rowH, h);
  });
  add(0, 'ENDSEC', 0, 'EOF');
  return L.join('\n');
}
