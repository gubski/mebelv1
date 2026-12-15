// Настольная версия «Мебель 3D»: окно Electron с тем же приложением (app/index.html = dist/mebel.html).
// Интернет не нужен. Всё, что приложение «скачивает» (раскрой, DXF, проект…), сохраняется через обычное окно «Сохранить как».
const { app, BrowserWindow, Menu, dialog, shell, session } = require('electron');
const path = require('path'), fs = require('fs');
const libfs = require('./libfs.cjs');
const store = require('./store.cjs');

const NAME = 'Мебель 3D';
app.setName(NAME);
// никаких фоновых обновлений Chromium из интернета — программа работает без сети
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
if (!app.requestSingleInstanceLock()) app.quit(); // второе окно не открываем — показываем первое

let win = null;
const stateFile = () => path.join(app.getPath('userData'), 'window.json');
const loadState = () => { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return { width: 1440, height: 900 }; } };
const saveState = () => {
  if (!win || win.isDestroyed()) return;
  try { fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch { /* не страшно */ }
};
// папка по умолчанию для сохранения: Документы/Мебель 3D
const saveDir = () => { const d = path.join(app.getPath('documents'), NAME); try { fs.mkdirSync(d, { recursive: true }); } catch { /* нет доступа */ } return d; };

function createWindow() {
  const st = loadState();
  win = new BrowserWindow({
    x: st.x, y: st.y, width: st.width || 1440, height: st.height || 900, minWidth: 900, minHeight: 600,
    title: NAME, backgroundColor: '#f4f5f7', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (st.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', saveState);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // ссылки наружу — в обычном браузере; уходить со страницы приложения окно не должно
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
}

// любое «скачивание» из приложения → окно «Сохранить как»
function hookDownloads() {
  session.defaultSession.on('will-download', (e, item) => {
    item.setSaveDialogOptions({ title: 'Сохранить файл', defaultPath: path.join(saveDir(), item.getFilename()), buttonLabel: 'Сохранить' });
    // сохранённое попадает в «Мои файлы → Выгрузки»
    item.once('done', (ev, state) => { if (state === 'completed' && item.getSavePath()) store.logExport(item.getSavePath()); });
  });
}

const run = (js) => win?.webContents.executeJavaScript(js, true).catch(() => {});
function buildMenu() {
  const mac = process.platform === 'darwin';
  const tpl = [
    ...(mac ? [{ label: NAME, submenu: [{ role: 'about', label: `О программе ${NAME}` }, { type: 'separator' }, { role: 'hide', label: 'Скрыть' }, { role: 'quit', label: 'Выйти' }] }] : []),
    { label: 'Файл', submenu: [
      { label: 'Открыть проект…', accelerator: 'CmdOrCtrl+O', click: () => run("document.getElementById('file')?.click()") },
      { label: 'Папка с сохранёнными файлами', click: () => shell.openPath(saveDir()) },
      { label: 'Папка проектов', click: () => shell.openPath(store.projRoot()) },
      { label: 'Папка библиотеки (Загрузки)', click: () => shell.openPath(libfs.root()) },
      { type: 'separator' },
      mac ? { role: 'close', label: 'Закрыть окно' } : { role: 'quit', label: 'Выход' },
    ] },
    { label: 'Правка', submenu: [
      { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' }, { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выделить всё' },
    ] },
    { label: 'Вид', submenu: [
      { role: 'reload', label: 'Перезапустить страницу' },
      { type: 'separator' },
      { role: 'resetZoom', label: 'Обычный размер' }, { role: 'zoomIn', label: 'Крупнее' }, { role: 'zoomOut', label: 'Мельче' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Во весь экран' },
      { role: 'toggleDevTools', label: 'Инструменты разработчика' },
    ] },
    { label: 'Справка', submenu: [
      { label: `Версия ${app.getVersion()}`, enabled: false },
      { label: 'Где хранятся данные программы', click: () => shell.openPath(app.getPath('userData')) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { libfs.register(); store.register(); hookDownloads(); buildMenu(); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
