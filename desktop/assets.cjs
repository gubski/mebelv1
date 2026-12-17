// Пакеты моделей и материалов: базовый (идёт с программой) и свои (папка «Мебель 3D/Пакеты/<имя>/pack.json»).
// Файлы отдаются окну по адресу masset://<пакет>/<путь> — только из папок пакетов.
const { app, protocol, ipcMain, shell } = require('electron');
const path = require('path'), fs = require('fs');
const settings = require('./settings.cjs');

const SCHEME = 'masset';
// до готовности приложения: схема как обычный защищённый адрес (fetch, картинки, WebGL-текстуры)
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

// базовый пакет: в собранной программе — resources/assets, при запуске из исходников — desktop/assets-pack
const baseDir = () => (app.isPackaged ? path.join(process.resourcesPath, 'assets') : path.join(__dirname, 'assets-pack'));
const userDir = () => path.join(settings.home(), 'Пакеты');
const safeId = (s) => String(s || '').replace(/[^\w.-]+/g, '_').slice(0, 60);

function readPack(dir) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8'));
    return p && p.format === 'mebel3d-pack' && Array.isArray(p.items) ? p : null;
  } catch { return null; }
}
// все пакеты: [{ id, dir, pack }]
function packs() {
  const out = [];
  const add = (dir) => { const p = readPack(dir); if (p && !out.some((x) => x.id === safeId(p.id))) out.push({ id: safeId(p.id), dir, pack: p }); };
  add(baseDir());
  try { for (const d of fs.readdirSync(userDir(), { withFileTypes: true })) if (d.isDirectory()) add(path.join(userDir(), d.name)); } catch { /* папки нет */ }
  return out;
}

const MIME = { '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.json': 'application/json', '.bin': 'application/octet-stream' };

function register() {
  let cache = null;
  const list = () => (cache = cache || packs());
  protocol.handle(SCHEME, (req) => {
    const u = new URL(req.url);
    const pk = list().find((x) => x.id === u.hostname);
    if (!pk) return new Response('нет пакета', { status: 404 });
    const file = path.resolve(pk.dir, decodeURIComponent(u.pathname).replace(/^\/+/, ''));
    if (!file.startsWith(path.resolve(pk.dir) + path.sep) || !fs.existsSync(file)) return new Response('нет файла', { status: 404 });
    // файл целиком из памяти: поток net.fetch(file://) в protocol.handle тянул большие .glb по минуте
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    return fs.promises.readFile(file).then((buf) => new Response(buf, { status: 200, headers: { 'content-type': type, 'content-length': String(buf.length), 'cache-control': 'max-age=31536000' } }), () => new Response('нет файла', { status: 404 }));
  });
  // пакеты для окна: описание + адрес, по которому лежат его файлы
  ipcMain.handle('assets:packs', (e, fresh) => { if (fresh) cache = null; return list().map(({ id, pack }) => ({ ...pack, id, base: `${SCHEME}://${id}/` })); });
  ipcMain.handle('assets:folder', () => { fs.mkdirSync(userDir(), { recursive: true }); return shell.openPath(userDir()); });
}

module.exports = { register, packs, readPack, SCHEME };
