// Настройки настольной версии (userData/settings.json): где лежит папка «Мебель 3D», номер этого компьютера.
const { app } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');

const file = () => path.join(app.getPath('userData'), 'settings.json');
const read = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return {}; } };
const write = (s) => fs.writeFileSync(file(), JSON.stringify(s, null, 2));
const update = (patch) => { const s = { ...read(), ...patch }; for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k]; write(s); return s; };
// папка «Мебель 3D» — проекты и библиотека внутри неё; можно перенести в Google Диск
const defaultHome = () => path.join(app.getPath('documents'), 'Мебель 3D');
const home = () => read().home || defaultHome();
// этот компьютер: постоянный номер + имя (видно другим в общей папке: «открыт на компьютере …»)
function device() {
  let s = read();
  if (!s.deviceId) s = update({ deviceId: crypto.randomBytes(8).toString('hex') });
  return { id: s.deviceId, name: os.hostname().replace(/\.local$/i, '') || 'Компьютер' };
}
module.exports = { read, write, update, home, defaultHome, device };
