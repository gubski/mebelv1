// Синхронизация через облачную папку (Google Диск и др.): поиск облачных папок на компьютере, перенос данных,
// отметки «проект открыт на другом компьютере», двойники проектов. Только fs/path — проверяется тестами без Electron.
const path = require('path'), fs = require('fs');

// какая облачная программа держит эту папку (по пути)
function cloudKind(p) {
  const s = String(p || '').replace(/\\/g, '/');
  if (/\/CloudStorage\/GoogleDrive-|\/Google Drive\/|^[A-Z]:\/(My Drive|Мой диск|Shared drives|Общие диски)(\/|$)|\/(My Drive|Мой диск)(\/|$)/i.test(s)) return 'gdrive';
  if (/com~apple~CloudDocs|\/iCloudDrive(\/|$)|\/iCloud Drive(\/|$)/i.test(s)) return 'icloud';
  if (/\/CloudStorage\/Dropbox|\/Dropbox(\/|$)/i.test(s)) return 'dropbox';
  if (/\/CloudStorage\/OneDrive|\/OneDrive(\s|-|\/|$)/i.test(s)) return 'onedrive';
  return null;
}
const CLOUD_NAMES = { gdrive: 'Google Диск', icloud: 'iCloud Drive', dropbox: 'Dropbox', onedrive: 'OneDrive' };

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const subdirs = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; } };

// Облачные папки на этом компьютере: [{kind, label, path}] — path = корень «Мой диск» и т. п.
function findClouds({ home, platform = process.platform, env = process.env, drives } = {}) {
  const out = [], add = (kind, p, extra = '') => { if (p && isDir(p) && !out.some((x) => x.path === p)) out.push({ kind, label: CLOUD_NAMES[kind] + extra, path: p }); };
  // Google Диск: на Mac — ~/Library/CloudStorage/GoogleDrive-почта/Мой диск; на Windows — отдельный диск G: (\My Drive)
  const cs = path.join(home, 'Library', 'CloudStorage');
  for (const d of subdirs(cs)) {
    const full = path.join(cs, d);
    if (/^GoogleDrive-/i.test(d)) {
      const acc = d.replace(/^GoogleDrive-/i, '');
      for (const my of subdirs(full)) if (/^(My Drive|Мой диск)$/i.test(my)) add('gdrive', path.join(full, my), ` (${acc})`);
    }
    if (/^Dropbox/i.test(d)) add('dropbox', full);
    if (/^OneDrive/i.test(d)) add('onedrive', full);
  }
  if (platform === 'win32') {
    for (const L of drives || 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('')) for (const my of ['My Drive', 'Мой диск']) add('gdrive', `${L}:\\${my}`);
    if (env.OneDrive) add('onedrive', env.OneDrive);
    add('icloud', path.join(home, 'iCloudDrive'));
  }
  add('gdrive', path.join(home, 'Google Drive')); // старая программа «Автозагрузка и синхронизация»
  add('icloud', path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'));
  add('dropbox', path.join(home, 'Dropbox'));
  return out;
}

// ---------- перенос данных в новую папку ----------
const PROJ = 'Проекты', LIB = 'Библиотека';
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const unique = (dir, base, ext = '') => { let n = base + ext, i = 2; while (fs.existsSync(path.join(dir, n))) n = `${base} (${i++})${ext}`; return n; };
// Копирует проекты и библиотеку из старых папок в новые. Ничего не удаляет и не перезаписывает чужое:
// тот же проект (тот же pid) — остаётся более свежий; разные с одним именем — оба (второй с номером).
function copyInto({ fromProj, fromLib, toHome }) {
  const toProj = path.join(toHome, PROJ), toLib = path.join(toHome, LIB);
  fs.mkdirSync(toProj, { recursive: true }); fs.mkdirSync(toLib, { recursive: true });
  const r = { proj: 0, lib: 0, same: 0 };
  if (fromProj && isDir(fromProj) && path.resolve(fromProj) !== path.resolve(toProj)) {
    const there = new Map();
    for (const f of fs.readdirSync(toProj)) if (/\.json$/i.test(f)) { const d = readJson(path.join(toProj, f)); if (d?.pid) there.set(d.pid, { f, saved: d.saved || 0 }); }
    for (const f of fs.readdirSync(fromProj)) {
      if (f.startsWith('.') || !/\.json$/i.test(f)) continue;
      const src = path.join(fromProj, f), d = readJson(src);
      if (!d) continue;
      const t = d.pid && there.get(d.pid);
      if (t) { if ((d.saved || 0) > t.saved) { fs.copyFileSync(src, path.join(toProj, t.f)); r.proj++; } else r.same++; continue; }
      const base = f.replace(/\.mebel\.json$|\.json$/i, ''), ext = /\.mebel\.json$/i.test(f) ? '.mebel.json' : '.json';
      fs.copyFileSync(src, path.join(toProj, unique(toProj, base, ext))); r.proj++;
    }
  }
  if (fromLib && isDir(fromLib) && path.resolve(fromLib) !== path.resolve(toLib)) {
    const ids = new Map();
    for (const d of subdirs(toLib)) { const i = readJson(path.join(toLib, d, 'info.json')); if (i?.id) ids.set(i.id, d); }
    for (const d of fs.readdirSync(fromLib, { withFileTypes: true })) {
      if (d.name.startsWith('.')) continue;
      const src = path.join(fromLib, d.name);
      if (d.isDirectory()) {
        const info = readJson(path.join(src, 'info.json'));
        if (info?.id && ids.has(info.id)) { r.same++; continue; } // эта запись уже есть
        fs.cpSync(src, path.join(toLib, unique(toLib, d.name)), { recursive: true });
      } else fs.copyFileSync(src, path.join(toLib, unique(toLib, path.parse(d.name).name, path.parse(d.name).ext)));
      r.lib++;
    }
  }
  return r;
}

// ---------- «открыт на другом компьютере» ----------
// В папке проектов скрытая папка .open: по файлу на открытый проект {by:{id,name}, at}. Свежая отметка — моложе FRESH.
const FRESH = 3 * 60 * 1000;
const openDir = (projRoot) => path.join(projRoot, '.open');
const pidFile = (pid) => `${String(pid).replace(/[^\w-]+/g, '_')}.json`;
function presenceSet(projRoot, pid, by, now = Date.now()) {
  if (!pid) return;
  fs.mkdirSync(openDir(projRoot), { recursive: true });
  fs.writeFileSync(path.join(openDir(projRoot), pidFile(pid)), JSON.stringify({ pid, by, at: now }));
}
function presenceClear(projRoot, pid, myId) {
  const p = path.join(openDir(projRoot), pidFile(pid)), d = readJson(p);
  if (d && d.by?.id === myId) { try { fs.unlinkSync(p); } catch { /* уже нет */ } }
}
// pid → {id, name} других компьютеров, у которых проект открыт сейчас
function presenceOthers(projRoot, myId, now = Date.now()) {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(openDir(projRoot)); } catch { return out; }
  for (const n of names) {
    const d = readJson(path.join(openDir(projRoot), n));
    if (!d?.pid || !d.by || d.by.id === myId) continue;
    if (now - (d.at || 0) < FRESH) out[d.pid] = d.by;
  }
  return out;
}

// Двойники: Google Диск при одновременной правке может оставить две копии файла с одним pid.
// Самый свежий остаётся «основным», остальные получают свой pid вида pid#файл и пометку dup.
function markDuplicates(list) {
  const by = new Map();
  for (const p of list) { const a = by.get(p.pid) || []; a.push(p); by.set(p.pid, a); }
  for (const a of by.values()) {
    if (a.length < 2) continue;
    a.sort((x, y) => (y.saved || 0) - (x.saved || 0));
    for (const p of a.slice(1)) { p.dupOf = p.pid; p.pid = `${p.pid}#${p.file}`; p.dup = true; }
  }
  return list;
}

// Записывать ли поверх файла: нет, если файл позже сохранил другой компьютер (base — время версии, с которой работали)
const isConflict = (onDisk, base, myId) => base != null && !!onDisk && (onDisk.saved || 0) > base && !!onDisk.by && onDisk.by.id !== myId;

module.exports = { isConflict, cloudKind, CLOUD_NAMES, findClouds, copyInto, presenceSet, presenceClear, presenceOthers, markDuplicates, FRESH, PROJ, LIB };
