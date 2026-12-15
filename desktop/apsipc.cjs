// Онлайн-преобразование (Autodesk): ключи пользователя хранятся только на этом компьютере,
// зашифрованными средствами системы (safeStorage). Окно ключей не видит — только «есть / нет» и начало Client ID.
const { app, ipcMain, safeStorage } = require('electron');
const path = require('path'), fs = require('fs');
const { createAps } = require('./aps.cjs');

const file = () => path.join(app.getPath('userData'), 'autodesk-keys.bin');
function readKeys() {
  try {
    const raw = fs.readFileSync(file());
    const txt = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    const k = JSON.parse(txt);
    return k.id && k.secret ? k : null;
  } catch { return null; }
}
function writeKeys(k) {
  const txt = JSON.stringify(k);
  fs.writeFileSync(file(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(txt) : Buffer.from(txt, 'utf8'));
}
const aps = createAps();
let busy = false;

function register() {
  ipcMain.handle('aps:status', () => { const k = readKeys(); return { has: !!k, id: k ? `${k.id.slice(0, 6)}…` : '', safe: safeStorage.isEncryptionAvailable() }; });
  ipcMain.handle('aps:set', async (e, id, secret) => {
    const k = { id: String(id || '').trim(), secret: String(secret || '').trim() };
    if (!k.id || !k.secret) return { ok: false, error: 'Впишите оба ключа: Client ID и Client Secret.' };
    try { await aps.check(k); } catch (err) { return { ok: false, error: err.message }; }
    writeKeys(k);
    return { ok: true };
  });
  ipcMain.handle('aps:clear', () => { try { fs.rmSync(file(), { force: true }); } catch { /* нет */ } return true; });
  ipcMain.handle('aps:convert', async (e, name, data) => {
    const k = readKeys();
    if (!k) return { ok: false, error: 'Сначала впишите ключи Autodesk в «Мои файлы › Онлайн-преобразование».' };
    if (busy) return { ok: false, error: 'Уже идёт преобразование другого файла. Дождитесь его.' };
    busy = true;
    try {
      const files = await aps.convert(k, String(name), Buffer.from(data), (t) => { if (!e.sender.isDestroyed()) e.sender.send('aps:progress', t); });
      return { ok: true, files: files.map((f) => ({ name: f.name, data: new Uint8Array(f.data) })) };
    } catch (err) { return { ok: false, error: err.message || String(err) }; }
    finally { busy = false; }
  });
}
module.exports = { register };
