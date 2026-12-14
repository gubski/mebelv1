// Библиотека «Загрузки» как обычная папка на диске (только в настольной версии).
// Папка по умолчанию: Документы/Мебель 3D/Библиотека. Внутри — по папке на модель или текстуру:
//   «Стол обеденный/»  table.obj, table.mtl, wood.jpg, info.json (название, раздел, размеры, источник…)
// Можно класть файлы и папки руками (Finder/Проводник) — программа подхватит их по кнопке «Обновить».
const { app, ipcMain, shell, dialog } = require('electron');
const path = require('path'), fs = require('fs');

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const readSettings = () => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } };
const writeSettings = (s) => fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
const defaultRoot = () => path.join(app.getPath('documents'), 'Мебель 3D', 'Библиотека');
const root = () => { const r = readSettings().libDir || defaultRoot(); fs.mkdirSync(r, { recursive: true }); return r; };

// путь внутри библиотеки; всё, что выходит за её пределы, — ошибка
function inside(...parts) {
  const r = root(), p = path.resolve(r, ...parts.map(String));
  if (p !== r && !p.startsWith(r + path.sep)) throw new Error('Путь вне библиотеки');
  return p;
}
const INFO = 'info.json';
const hidden = (n) => n.startsWith('.') || n === 'Thumbs.db' || n === 'desktop.ini';
const safeName = (s) => String(s || 'Модель').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Модель';
function uniqueDir(name) {
  const base = safeName(name);
  let n = base, i = 2;
  while (fs.existsSync(inside(n))) n = `${base} (${i++})`;
  return n;
}
// все файлы папки (с подпапками), пути относительно неё через «/»
function filesOf(dir, rel = '') {
  const out = [];
  for (const d of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    if (hidden(d.name)) continue;
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...filesOf(dir, r));
    else if (r !== INFO) out.push({ name: r, size: fs.statSync(path.join(dir, r)).size });
  }
  return out;
}

function list() {
  const r = root(), out = [];
  for (const d of fs.readdirSync(r, { withFileTypes: true })) {
    if (hidden(d.name)) continue;
    if (d.isDirectory()) {
      const files = filesOf(path.join(r, d.name));
      if (!files.length) continue; // пустая папка (например, после разбора набора картинок)
      let info = null;
      try { info = JSON.parse(fs.readFileSync(path.join(r, d.name, INFO), 'utf8')); } catch { /* новая папка без описания */ }
      out.push(info ? { ...info, dir: d.name, files } : { fresh: true, dir: d.name, files });
    } else out.push({ fresh: true, loose: d.name, files: [{ name: d.name, size: fs.statSync(path.join(r, d.name)).size }] });
  }
  return out;
}

function register() {
  ipcMain.handle('lib:root', () => root());
  ipcMain.handle('lib:list', () => list());
  ipcMain.handle('lib:read', (e, dir, name) => new Uint8Array(fs.readFileSync(dir ? inside(dir, name) : inside(name))));
  // новая запись: создаём папку, кладём файлы и info.json
  ipcMain.handle('lib:create', (e, info, files) => {
    const dir = uniqueDir(info.name);
    fs.mkdirSync(inside(dir), { recursive: true });
    for (const f of files) { const p = inside(dir, f.name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(f.data)); }
    fs.writeFileSync(inside(dir, INFO), JSON.stringify(info, null, 2));
    return dir;
  });
  ipcMain.handle('lib:save', (e, dir, info) => { fs.writeFileSync(inside(dir, INFO), JSON.stringify(info, null, 2)); return dir; });
  // файл, положенный прямо в библиотеку, — переносим в свою папку и описываем
  // loose может быть и файлом внутри папки (набор картинок «папка/файл.jpg») — каждая картинка получает свою папку
  ipcMain.handle('lib:adopt', (e, loose, info) => {
    const dir = uniqueDir(info.name);
    fs.mkdirSync(inside(dir));
    fs.renameSync(inside(loose), inside(dir, path.basename(loose)));
    const parent = path.dirname(inside(loose));
    if (parent !== root()) { try { if (!fs.readdirSync(parent).length) fs.rmdirSync(parent); } catch { /* не пусто — оставляем */ } }
    fs.writeFileSync(inside(dir, INFO), JSON.stringify(info, null, 2));
    return dir;
  });
  // удаление — в Корзину, а не насовсем
  ipcMain.handle('lib:remove', async (e, dir) => { await shell.trashItem(inside(dir)); return true; });
  ipcMain.handle('lib:open', (e, dir) => shell.openPath(dir ? inside(dir) : root()));
  ipcMain.handle('lib:choose', async (e) => {
    const r = await dialog.showOpenDialog({ title: 'Папка для библиотеки', defaultPath: root(), properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Выбрать' });
    if (r.canceled || !r.filePaths[0]) return null;
    writeSettings({ ...readSettings(), libDir: r.filePaths[0] });
    return root();
  });
}
module.exports = { register, root };
