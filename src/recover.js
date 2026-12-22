// История отмены на диске: последние шаги переживают перезагрузку, закрытие и сбой программы.
// IndexedDB «mebel3d-hist»: по записи на рабочее место { id: 'furn'|'room', pid, at, last, undo[], redo[] }.
export const KEEP = 60;
const mem = new Map();
let dbp = null;
function db() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbp ||= new Promise((ok) => {
    try {
      const r = indexedDB.open('mebel3d-hist', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('h', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
    } catch (e) { ok(null); }
  });
  return dbp;
}
export const packHist = (id, pid, last, h, at = Date.now()) => ({ id, pid, at, last, undo: h.undo.slice(-KEEP), redo: h.redo.slice(-KEEP) });
export async function saveHist(rec) {
  const d = await db();
  if (!d) { mem.set(rec.id, rec); return; }
  await new Promise((ok) => { try { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(rec); t.oncomplete = t.onerror = t.onabort = () => ok(); } catch (e) { ok(); } });
}
export async function loadHist(id) {
  const d = await db();
  if (!d) return mem.get(id) || null;
  return new Promise((ok) => { try { const r = d.transaction('h').objectStore('h').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); } catch (e) { ok(null); } });
}
// Что делать с записью при запуске: 'hist' — вернуть историю к открытому проекту; 'state' — на диске более новая работа,
// чем в обычном хранилище (оно могло переполниться); 'late' — запись отстала на последнюю правку (сбой сразу после неё);
// null — запись от другого проекта
export function histUse(rec, pid, cur, at = 0) {
  if (!rec || !Array.isArray(rec.undo) || !Array.isArray(rec.redo)) return null;
  if (rec.last === cur) return 'hist';
  return rec.pid !== pid ? null : rec.at > at + 1500 ? 'state' : 'late';
}
// Был ли прошлый запуск оборван. Метка ставится при запуске и снимается при нормальном закрытии.
const LIVE = 'mebel3d.live';
export async function crashCheck() {
  let was = null;
  try { was = JSON.parse(localStorage.getItem(LIVE)); } catch (e) { /* нет метки */ }
  // другое открытое окно программы держит замок — это не сбой
  const alone = await new Promise((ok) => {
    if (!navigator.locks) { ok(true); return; }
    navigator.locks.request('mebel3d-live', { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : null; }).catch(() => ok(true));
  });
  if (!alone) return null;
  const mark = () => { try { localStorage.setItem(LIVE, JSON.stringify({ at: Date.now() })); } catch (e) { /* нет места */ } };
  mark();
  window.addEventListener('pagehide', () => localStorage.removeItem(LIVE));
  window.addEventListener('pageshow', (e) => { if (e.persisted) mark(); });
  return was;
}
