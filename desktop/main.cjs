// Настольная версия «Мебель 3D»: окно Electron с тем же приложением (app/index.html = dist/mebel.html).
// Интернет не нужен. Всё, что приложение «скачивает» (раскрой, DXF, проект…), сохраняется через обычное окно «Сохранить как».
const { app, BrowserWindow, Menu, dialog, shell, session, ipcMain } = require('electron');
const path = require('path'), fs = require('fs');
const libfs = require('./libfs.cjs');
const store = require('./store.cjs');
const syncipc = require('./syncipc.cjs');
const aikey = require('./aikey.cjs');
const blender = require('./blender.cjs');
const assets = require('./assets.cjs');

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
    item.setSaveDialogOptions({ title: T('Сохранить файл'), defaultPath: path.join(saveDir(), item.getFilename()), buttonLabel: T('Сохранить') });
    // сохранённое попадает в «Мои файлы → Выгрузки»
    item.once('done', (ev, state) => { if (state === 'completed' && item.getSavePath()) store.logExport(item.getSavePath()); });
  });
}

const run = (js) => win?.webContents.executeJavaScript(js, true).catch(() => {});
// Язык меню следует за языком интерфейса (окно сообщает его через app:lang).
let lang = 'ru';
const EN = {
  'О программе': 'About', 'Скрыть': 'Hide', 'Выйти': 'Quit', 'Файл': 'File', 'Открыть проект…': 'Open project…',
  'Папка с сохранёнными файлами': 'Saved files folder', 'Папка проектов': 'Projects folder', 'Папка библиотеки (Загрузки)': 'Library folder (Downloads)',
  'Закрыть окно': 'Close window', 'Выход': 'Exit', 'Правка': 'Edit', 'Вырезать': 'Cut', 'Копировать': 'Copy', 'Вставить': 'Paste',
  'Выделить всё': 'Select all', 'Вид': 'View', 'Перезапустить страницу': 'Reload page', 'Обычный размер': 'Actual size', 'Крупнее': 'Zoom in',
  'Мельче': 'Zoom out', 'Во весь экран': 'Full screen', 'Инструменты разработчика': 'Developer tools', 'Справка': 'Help', 'Версия': 'Version',
  'Где хранятся данные программы': 'Where the program data is stored', 'Правовая информация': 'Legal information', 'Политика конфиденциальности': 'Privacy policy', 'Сохранить файл': 'Save file', 'Сохранить': 'Save',
};
const T = (s) => (lang === 'en' && EN[s]) || s;
function buildMenu() {
  const mac = process.platform === 'darwin';
  const tpl = [
    ...(mac ? [{ label: NAME, submenu: [{ role: 'about', label: `${T('О программе')} ${NAME}` }, { type: 'separator' }, { role: 'hide', label: T('Скрыть') }, { role: 'quit', label: T('Выйти') }] }] : []),
    { label: T('Файл'), submenu: [
      { label: T('Открыть проект…'), accelerator: 'CmdOrCtrl+O', click: () => run("document.getElementById('file')?.click()") },
      { label: T('Папка с сохранёнными файлами'), click: () => shell.openPath(saveDir()) },
      { label: T('Папка проектов'), click: () => shell.openPath(store.projRoot()) },
      { label: T('Папка библиотеки (Загрузки)'), click: () => shell.openPath(libfs.root()) },
      { type: 'separator' },
      mac ? { role: 'close', label: T('Закрыть окно') } : { role: 'quit', label: T('Выход') },
    ] },
    { label: T('Правка'), submenu: [
      { role: 'cut', label: T('Вырезать') }, { role: 'copy', label: T('Копировать') }, { role: 'paste', label: T('Вставить') }, { role: 'selectAll', label: T('Выделить всё') },
    ] },
    { label: T('Вид'), submenu: [
      { role: 'reload', label: T('Перезапустить страницу') },
      { type: 'separator' },
      { role: 'resetZoom', label: T('Обычный размер') }, { role: 'zoomIn', label: T('Крупнее') }, { role: 'zoomOut', label: T('Мельче') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: T('Во весь экран') },
      { role: 'toggleDevTools', label: T('Инструменты разработчика') },
    ] },
    { label: T('Справка'), submenu: [
      { label: `${T('Версия')} ${app.getVersion()}`, enabled: false },
      { label: T('Где хранятся данные программы'), click: () => shell.openPath(app.getPath('userData')) },
      { type: 'separator' },
      { label: T('Правовая информация'), click: () => run("window.mebelLegal?.('terms')") },
      { label: T('Политика конфиденциальности'), click: () => run("window.mebelLegal?.('privacy')") },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}
ipcMain.handle('app:lang', (e, l) => { l = l === 'en' ? 'en' : 'ru'; if (l !== lang) { lang = l; buildMenu(); } });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { libfs.register(); store.register(); syncipc.register(() => win); aikey.register(); blender.register(() => win); assets.register(); hookDownloads(); buildMenu(); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
