// Ключ ИИ-помощника (Anthropic) в настольной версии: хранится в служебной папке программы,
// зашифрованным средствами системы (safeStorage: Связка ключей на Mac, DPAPI на Windows).
// Не попадает в папку «Мебель 3D», проекты и Google Диск.
const { app, ipcMain, safeStorage } = require('electron');
const path = require('path'), fs = require('fs');

const file = () => path.join(app.getPath('userData'), 'ai.key');
function get() {
  try {
    const b = fs.readFileSync(file());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : '';
  } catch { return ''; }
}
function set(k) {
  k = String(k || '').trim();
  if (!k) { clear(); return true; }
  if (!safeStorage.isEncryptionAvailable()) return false; // без шифрования системы ключ не сохраняем
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), safeStorage.encryptString(k), { mode: 0o600 });
  return true;
}
function clear() { try { fs.rmSync(file(), { force: true }); } catch { /* нет файла */ } return true; }
function register() {
  ipcMain.handle('ai:get', () => get());
  ipcMain.handle('ai:set', (e, k) => set(k));
  ipcMain.handle('ai:clear', () => clear());
  ipcMain.handle('ai:safe', () => safeStorage.isEncryptionAvailable());
}
module.exports = { register, get, set, clear };
