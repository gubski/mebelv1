import { cutList } from './rules.js';
import { zipSync } from 'fflate';

export const MAT_NAMES = { body: 'ЛДСП корпус', front: 'ЛДСП фасад', box: 'ЛДСП ящики', back: 'ХДФ', top: 'Столешница' };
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
  const rows = [['№', 'Деталь', 'Группа', 'Материал', 'Декор', 'Толщина', 'Длина', 'Ширина', 'Кол-во', 'Кромка Д1/Д2/Ш1/Ш2', 'Примечание']];
  cutList(built.parts).forEach((r, i) => rows.push([i + 1, r.name, r.group, MAT_NAMES[r.mat], r.decorName, r.T, fmt(r.L), fmt(r.Wd), r.qty, edgeText(r.edges), r.note || '']));
  rows.push([]);
  rows.push(['Фурнитура']);
  for (const [k, v] of Object.entries(built.hardware)) rows.push(['', k, '', '', '', '', '', '', v]);
  return '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

// 3D-модель OBJ: каждая деталь — отдельный объект-параллелепипед (мм).
export function toOBJ(m, built) {
  let out = `# ${m.name}\n# единицы: мм\n`, v = 1;
  built.parts.forEach((p, i) => {
    const [x, y, z, w, h, d] = p.box;
    out += `o ${i + 1}_${p.name.replace(/\s+/g, '_')}\n`;
    for (const [a, b, c] of [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0], [0, 0, d], [w, 0, d], [w, h, d], [0, h, d]]) out += `v ${x + a} ${y + b} ${z + c}\n`;
    for (const f of [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]]) out += `f ${f.map((k) => k + v - 1).join(' ')}\n`;
    v += 8;
  });
  return out;
}

// DXF: все детали карты раскроя разложены в ряд, с подписями.
export function toDXF(m, built) {
  const L = [];
  const add = (...a) => L.push(...a.map(String));
  add(0, 'SECTION', 2, 'ENTITIES');
  let x = 0, y = 0, rowH = 0;
  const maxW = 6000;
  cutList(built.parts).forEach((r, i) => {
    const w = r.L, h = r.Wd;
    if (x + w > maxW) { x = 0; y -= rowH + 150; rowH = 0; }
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    add(0, 'LWPOLYLINE', 8, MAT_NAMES[r.mat].replace(/\s/g, '_'), 90, 4, 70, 1);
    pts.forEach(([a, b]) => add(10, a.toFixed(1), 20, b.toFixed(1)));
    add(0, 'TEXT', 8, 'Подписи', 10, (x + 20).toFixed(1), 20, (y + h / 2).toFixed(1), 40, Math.min(40, h / 4).toFixed(1), 1, `${i + 1}. ${r.name} ${fmt(r.L)}x${fmt(r.Wd)}x${r.T} - ${r.qty} шт`);
    x += w + 150;
    rowH = Math.max(rowH, h);
  });
  add(0, 'ENDSEC', 0, 'EOF');
  return L.join('\n');
}
