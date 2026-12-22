// Синхронизация в настольной версии: где лежит папка «Мебель 3D», перенос в Google Диск (или другую папку),
// слежение за папкой — когда файлы приходят с другого компьютера, окно обновляет списки.
const { app, ipcMain, dialog } = require('electron');
const path = require('path'), fs = require('fs');
const settings = require('./settings.cjs');
const sync = require('./syncfs.cjs');
const libfs = require('./libfs.cjs');
const store = require('./store.cjs');

let getWin = () => null, watchers = [], timer = null, pending = {};
function notify(what) {
  pending[what] = true;
  clearTimeout(timer);
  timer = setTimeout(() => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('fs:changed', pending); pending = {}; }, 1200);
}
function watchAll() {
  for (const w of watchers) { try { w.close(); } catch { /* уже закрыт */ } }
  watchers = [];
  for (const [what, dir] of [['proj', store.projRoot()], ['lib', libfs.root()]]) {
    try { watchers.push(fs.watch(dir, { recursive: process.platform !== 'linux' }, () => notify(what))); } catch { /* папка недоступна — обновится по кнопке */ }
  }
}
function info() {
  const home = settings.home(), clouds = sync.findClouds({ home: app.getPath('home') });
  const kind = sync.cloudKind(home);
  return { home, defaultHome: settings.defaultHome(), projRoot: store.projRoot(), libRoot: libfs.root(), libOwn: !!settings.read().libDir,
    kind, kindName: kind ? sync.CLOUD_NAMES[kind] : '', clouds, device: settings.device() };
}
// выбранная папка: если это уже «Мебель 3D» (в ней «Проекты») — берём её, иначе создаём «Мебель 3D» внутри
const homeIn = (dir) => (path.basename(dir) === 'Мебель 3D' || fs.existsSync(path.join(dir, sync.PROJ)) ? dir : path.join(dir, 'Мебель 3D'));
function move(dir) {
  const to = homeIn(dir);
  const r = sync.copyInto({ fromProj: store.projRoot(), fromLib: libfs.root(), toHome: to });
  const old = settings.home();
  settings.update({ home: path.resolve(to) === path.resolve(settings.defaultHome()) ? undefined : to, libDir: undefined });
  watchAll();
  return { ...r, old, ...info() };
}
function register(win) {
  getWin = win;
  ipcMain.handle('sync:info', () => info());
  ipcMain.handle('sync:move', (e, dir) => move(String(dir)));
  ipcMain.handle('sync:choose', async () => {
    const g = sync.findClouds({ home: app.getPath('home') })[0];
    const r = await dialog.showOpenDialog({ title: 'Папка для проектов и библиотеки', defaultPath: g?.path || settings.home(), properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Выбрать' });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });
  app.whenReady().then(watchAll);
}
module.exports = { register };
