// Связь с Blender: найти установленный Blender, отдать ему сцену и сценарий, следить за кадрами.
// Рабочие файлы (scene.glb, job.json, render.py) — во временной папке, готовое видео — в «Мебель 3D/Видео».
// Blender запускается в фоне без окна (-b) и с заводскими настройками (--factory-startup), интернет не нужен.
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');

// ---------- чистые помощники (проверяются тестами) ----------
// где обычно стоит Blender
function candidates(platform, env = {}, list = (d) => { try { return fs.readdirSync(d); } catch { return []; } }) {
  const out = [];
  if (platform === 'darwin') {
    for (const base of ['/Applications', path.posix.join(env.HOME || '', 'Applications')]) {
      for (const n of list(base).filter((x) => /^Blender.*\.app$/i.test(x)).sort().reverse()) out.push(path.posix.join(base, n, 'Contents/MacOS/Blender'));
    }
  } else if (platform === 'win32') {
    const pf = [env.ProgramFiles || 'C:\\Program Files', env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean);
    for (const base of pf) {
      const bf = path.win32.join(base, 'Blender Foundation');
      // «Blender 4.2», «Blender 5.0» … — новее первой
      const vs = list(bf).filter((x) => /^Blender/i.test(x)).sort((a, b) => verNum(b) - verNum(a));
      for (const n of vs) out.push(path.win32.join(bf, n, 'blender.exe'));
    }
    out.push(path.win32.join(env.ProgramFiles || 'C:\\Program Files', 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe'));
  } else {
    out.push('/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender', '/opt/blender/blender');
  }
  return out;
}
const verNum = (s) => { const m = /(\d+)\.(\d+)/.exec(s || ''); return m ? +m[1] * 1000 + +m[2] : 0; };
// «Blender 4.2.1 LTS» → '4.2.1'
const parseVersion = (text) => (/Blender\s+(\d+\.\d+(?:\.\d+)?)/.exec(text || '') || [])[1] || null;
// выбрали Blender.app на Mac — исполняемый файл внутри
const exeOf = (p, platform) => (platform === 'darwin' && /\.app\/?$/i.test(p) ? path.posix.join(p, 'Contents/MacOS/Blender') : p);
// строки сценария render.py: «MEBEL FRAME 3 120», «MEBEL DONE /путь», «MEBEL ERR …», «MEBEL DEVICE OPTIX …»
function parseLine(line) {
  const m = /^MEBEL (\w+)\s*(.*)$/.exec(String(line).trim());
  if (!m) return null;
  if (m[1] === 'FRAME') { const [a, b] = m[2].split(/\s+/).map(Number); return { frame: a, total: b }; }
  if (m[1] === 'DONE') return { done: m[2] };
  if (m[1] === 'ERR') return { err: m[2] };
  if (m[1] === 'DEVICE') return { device: m[2] };
  return null;
}
// сценарий проверен на Blender 5.3; нужен импорт glTF с анимацией и вывод MP4 — есть с 3.6
const okVersion = (v) => verNum(v) >= 3006;

module.exports = { candidates, parseVersion, exeOf, parseLine, okVersion, verNum };

// ---------- Electron ----------
function register(getWin) {
  const { ipcMain, dialog, shell, app } = require('electron');
  const settings = require('./settings.cjs');
  const { pathToFileURL } = require('url');
  let job = null;

  const version = (exe) => new Promise((res) => {
    if (!exe || !fs.existsSync(exe)) return res(null);
    cp.execFile(exe, ['-b', '--factory-startup', '--version'], { timeout: 30000, windowsHide: true }, (e, out) => res(parseVersion(String(out || ''))));
  });
  async function find() {
    const own = settings.read().blender;
    for (const exe of [own, ...candidates(process.platform, process.env)].filter(Boolean)) {
      const v = await version(exe);
      if (v) return { exe, version: v, ok: okVersion(v), own: exe === own };
    }
    return null;
  }
  ipcMain.handle('blender:find', () => find());
  ipcMain.handle('blender:choose', async () => {
    const r = await dialog.showOpenDialog(getWin(), { title: 'Где установлен Blender', properties: process.platform === 'darwin' ? ['openFile', 'treatPackageAsDirectory'] : ['openFile'],
      defaultPath: process.platform === 'darwin' ? '/Applications' : undefined, filters: process.platform === 'win32' ? [{ name: 'Blender', extensions: ['exe'] }] : [] });
    if (r.canceled || !r.filePaths[0]) return null;
    const exe = exeOf(r.filePaths[0], process.platform), v = await version(exe);
    if (!v) return { error: 'Это не Blender — выберите программу Blender.' };
    settings.update({ blender: exe });
    return { exe, version: v, ok: okVersion(v), own: true };
  });
  // files: { 'scene.glb': ArrayBuffer, 'render.py': text }, data: job.json без outdir
  ipcMain.handle('blender:render', async (e, data, files) => {
    if (job) return { error: 'Blender уже работает — дождитесь или остановите.' };
    const b = await find();
    if (!b) return { error: 'Blender не найден.' };
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mebel-blender-'));
    const outdir = path.join(settings.home(), 'Видео');
    fs.mkdirSync(outdir, { recursive: true });
    for (const [n, v] of Object.entries(files)) fs.writeFileSync(path.join(work, path.basename(n)), typeof v === 'string' ? v : Buffer.from(v));
    fs.writeFileSync(path.join(work, 'job.json'), JSON.stringify({ ...data, outdir }));
    const sender = e.sender;
    return new Promise((res) => {
      const ch = cp.spawn(b.exe, ['-b', '--factory-startup', '-P', path.join(work, 'render.py')], { cwd: work, windowsHide: true });
      job = { ch, cancel: false };
      let done = null, err = null, tail = [];
      const onData = (buf) => {
        for (const line of String(buf).split(/\r?\n/)) {
          if (!line.trim()) continue;
          tail.push(line); if (tail.length > 30) tail.shift();
          const p = parseLine(line);
          if (!p) continue;
          if (p.done) done = p.done;
          if (p.err) err = p.err;
          if (!sender.isDestroyed()) sender.send('blender:progress', p);
        }
      };
      ch.stdout.on('data', onData); ch.stderr.on('data', onData);
      ch.on('error', (x) => { err = x.message; });
      ch.on('close', (code) => {
        const cancelled = job?.cancel; job = null;
        try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* временная папка */ }
        if (done && fs.existsSync(done)) res({ file: done, url: pathToFileURL(done).href, version: b.version });
        else res({ error: cancelled ? 'Остановлено.' : (err || `Blender завершился с ошибкой (код ${code}).`), log: tail.join('\n') });
      });
    });
  });
  ipcMain.handle('blender:cancel', () => { if (job) { job.cancel = true; job.ch.kill(); } });
  ipcMain.handle('blender:show', (e, file) => { if (file && fs.existsSync(file) && file.startsWith(path.join(settings.home(), 'Видео'))) shell.showItemInFolder(file); });
  app.on('before-quit', () => { if (job) job.ch.kill(); });
}
module.exports.register = register;
