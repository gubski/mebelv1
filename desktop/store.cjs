// «Мои файлы» в настольной версии: проекты (изделия и помещения) — обычные файлы в папке Документы/Мебель 3D/Проекты
// (один проект = один файл «Название.mebel.json», его можно скопировать на другой компьютер или положить руками),
// и журнал выгрузок — что программа сохранила через «Сохранить как» (раскрой, DXF, снимки…).
const { app, ipcMain, shell } = require('electron');
const path = require('path'), fs = require('fs');

const settings = require('./settings.cjs');
const sync = require('./syncfs.cjs');
const projRoot = () => { const r = path.join(settings.home(), 'Проекты'); fs.mkdirSync(r, { recursive: true }); return r; };
const safeName = (s) => String(s || 'Проект').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Проект';
const EXT = '.mebel.json';
// только имя файла прямо в папке проектов, без подпапок и «..»
function projFile(name) {
  const n = String(name || '');
  if (!n || n !== path.basename(n) || !n.toLowerCase().endsWith('.json') || n.startsWith('.')) throw new Error('Неверное имя файла проекта');
  return path.join(projRoot(), n);
}
function uniqueFile(name) {
  const base = safeName(name);
  let n = base + EXT, i = 2;
  while (fs.existsSync(path.join(projRoot(), n))) n = `${base} (${i++})${EXT}`;
  return n;
}
// краткое описание проекта для списка (без самой модели)
function summary(file, text, st) {
  const d = JSON.parse(text);
  if (d && d.project === 'room' && d.room) { // проект-помещение
    return { file, pid: d.pid || `file:${file}`, project: 'room', name: d.name || d.room.name || 'Помещение', thumb: d.thumb || '', saved: d.saved || st.mtimeMs, size: st.size, by: d.by || null,
      room: { name: d.room.name || 'Помещение', items: (d.room.items || []).length, roomType: d.room.roomType, W: d.room.room?.W, D: d.room.room?.D } };
  }
  if (!d || typeof d !== 'object' || !d.rules) return null; // не проект программы
  return {
    file, pid: d.pid || `file:${file}`, name: d.name || file.replace(/\.mebel\.json$|\.json$/i, ''), kind: d.kind, type: d.type,
    W: d.W, H: d.H, D: d.D, thumb: d.thumb || '', saved: d.saved || st.mtimeMs, size: st.size, by: d.by || null,
    room: d.room ? { name: d.room.name || 'Помещение', items: (d.room.items || []).length } : null, side: !!d.b3dSide,
  };
}
function projList() {
  const r = projRoot(), out = [];
  for (const f of fs.readdirSync(r)) {
    if (f.startsWith('.') || !f.toLowerCase().endsWith('.json')) continue;
    try { const p = path.join(r, f), st = fs.statSync(p); if (!st.isFile()) continue; const s = summary(f, fs.readFileSync(p, 'utf8'), st); if (s) out.push(s); } catch { /* испорченный файл — пропускаем */ }
  }
  // общая папка: двойники от Google Диска и отметки «открыт на другом компьютере»
  sync.markDuplicates(out);
  const others = sync.presenceOthers(r, settings.device().id);
  for (const p of out) if (others[p.pid]) p.openBy = others[p.pid];
  return out;
}
// запись: новый файл получает имя по названию проекта; если название поменялось — файл переименовывается.
// base — время сохранения версии, с которой работает окно. Если файл тем временем сохранил другой компьютер
// (общая папка), ничего не пишем и сообщаем об этом: {conflict: {saved, by}}.
function projWrite(file, name, text, base) {
  let f = file;
  if (f && !fs.existsSync(projFile(f))) f = null;
  if (f && base != null) {
    try {
      const d = JSON.parse(fs.readFileSync(projFile(f), 'utf8'));
      if (sync.isConflict(d, base, settings.device().id)) return { conflict: { saved: d.saved, by: d.by } };
    } catch { /* файл испорчен или пишется — перезапишем */ }
  }
  if (!f) f = uniqueFile(name);
  else if (!f.startsWith(safeName(name) + EXT) && !f.startsWith(safeName(name) + ' (')) {
    const nf = uniqueFile(name);
    fs.renameSync(projFile(f), projFile(nf)); f = nf;
  }
  const p = projFile(f), tmp = p + '.tmp';
  fs.writeFileSync(tmp, text); fs.renameSync(tmp, p); // сначала во временный файл — при сбое старый проект цел
  return { file: f };
}

// ---------- версии проектов ----------
// Проекты/.versions/<pid>/<id>.json — запись {meta, text}; имя файла и папки собирает только программа
const verName = (s) => { const n = String(s || ''); if (!/^[\w-]{1,60}$/.test(n)) throw new Error('Неверный номер версии'); return n; };
const verDir = (pid) => path.join(projRoot(), '.versions', verName(pid));
const verFile = (pid, id) => path.join(verDir(pid), `${verName(id)}.json`);
function verList(pid) {
  let d; try { d = fs.readdirSync(verDir(pid)); } catch { return []; }
  return d.filter((f) => /^[\w-]+\.json$/.test(f)).map((f) => { try { const m = JSON.parse(fs.readFileSync(path.join(verDir(pid), f), 'utf8')).meta; return m && { ...m, pid, id: f.slice(0, -5) }; } catch { return null; } }).filter(Boolean);
}
function verWrite(pid, id, rec) {
  const r = JSON.parse(String(rec)); if (!r?.meta || typeof r.text !== 'string') throw new Error('Неверная версия');
  fs.mkdirSync(verDir(pid), { recursive: true });
  const p = verFile(pid, id); fs.writeFileSync(`${p}.tmp`, JSON.stringify({ meta: r.meta, text: r.text })); fs.renameSync(`${p}.tmp`, p); return true;
}

// ---------- журнал выгрузок ----------
const logFile = () => path.join(app.getPath('userData'), 'exports.json');
const readLog = () => { try { const a = JSON.parse(fs.readFileSync(logFile(), 'utf8')); return Array.isArray(a) ? a : []; } catch { return []; } };
function logExport(p) {
  try {
    const st = fs.statSync(p), a = readLog().filter((x) => x.path !== p);
    a.unshift({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: path.basename(p), path: p, size: st.size, date: Date.now() });
    fs.writeFileSync(logFile(), JSON.stringify(a.slice(0, 300), null, 1));
  } catch { /* журнал не обязателен */ }
}
const expList = () => readLog().map((x) => ({ ...x, exists: fs.existsSync(x.path) }));
// открываем только то, что есть в журнале (окно не может попросить открыть произвольный путь)
const expPath = (id) => { const x = readLog().find((e) => e.id === id); if (!x) throw new Error('Нет такой записи'); return x.path; };

function register() {
  ipcMain.handle('proj:root', () => projRoot());
  ipcMain.handle('proj:list', () => projList());
  ipcMain.handle('proj:read', (e, file) => fs.readFileSync(projFile(file), 'utf8'));
  ipcMain.handle('proj:write', (e, file, name, text, base) => projWrite(file, name, String(text), base == null ? null : +base));
  ipcMain.handle('proj:device', () => settings.device());
  // отметка «этот проект открыт здесь» (обновляется раз в минуту, пока проект открыт)
  ipcMain.handle('proj:here', (e, pid) => { try { sync.presenceSet(projRoot(), String(pid), settings.device()); } catch { /* папка недоступна */ } return true; });
  ipcMain.handle('proj:leave', (e, pid) => { try { sync.presenceClear(projRoot(), String(pid), settings.device().id); } catch { /* нет */ } return true; });
  ipcMain.handle('proj:remove', async (e, file) => { await shell.trashItem(projFile(file)); return true; });
  ipcMain.handle('ver:list', (e, pid) => verList(pid));
  ipcMain.handle('ver:read', (e, pid, id) => JSON.parse(fs.readFileSync(verFile(pid, id), 'utf8')).text);
  ipcMain.handle('ver:write', (e, pid, id, rec) => verWrite(pid, id, rec));
  ipcMain.handle('ver:remove', (e, pid, id) => { fs.rmSync(verFile(pid, id), { force: true }); return true; });
  // удаляют проект — его версии уходят в Корзину вместе с ним
  ipcMain.handle('ver:drop', async (e, pid) => { if (fs.existsSync(verDir(pid))) await shell.trashItem(verDir(pid)); return true; });
  ipcMain.handle('proj:open', () => shell.openPath(projRoot()));
  ipcMain.handle('exp:list', () => expList());
  ipcMain.handle('exp:show', (e, id) => { shell.showItemInFolder(expPath(id)); return true; });
  ipcMain.handle('exp:open', (e, id) => shell.openPath(expPath(id)));
  ipcMain.handle('exp:forget', (e, id) => { try { fs.writeFileSync(logFile(), JSON.stringify(readLog().filter((x) => x.id !== id), null, 1)); } catch { /* ничего */ } return true; });
  ipcMain.handle('app:data', () => app.getPath('userData'));
  ipcMain.handle('app:openData', () => shell.openPath(app.getPath('userData')));
}
module.exports = { register, logExport, projRoot, verList, verWrite };
