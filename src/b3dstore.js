// Хранилище «остального» из файлов Базиса (фурнитура, штанги, стены, смета) — сжатые куски,
// по ссылке m.b3dRef. В памяти и в IndexedDB браузера, чтобы пережить перезагрузку страницы.
// Если IndexedDB недоступна (например, в окне просмотра) — только в памяти.
const mem = new Map();
const DB = 'mebel-b3d', ST = 'side';
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  return dbp;
}
export const newRef = () => `b3d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export async function putSide(ref, u8) {
  mem.set(ref, u8);
  const d = await db();
  if (!d) return;
  try { d.transaction(ST, 'readwrite').objectStore(ST).put(u8, ref); } catch (e) { /* нет места — останется в памяти */ }
}
export async function getSide(ref) {
  if (!ref) return null;
  if (mem.has(ref)) return mem.get(ref);
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const r = d.transaction(ST).objectStore(ST).get(ref);
      r.onsuccess = () => { if (r.result) mem.set(ref, r.result); res(r.result || null); };
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}

// Для «Мои файлы»: сколько места занимают данные файлов Базиса
export async function sideInfo() {
  const d = await db();
  if (!d) return [...mem].map(([key, u8]) => ({ key, size: u8?.length || 0 }));
  return new Promise((res) => {
    try {
      const out = [], rq = d.transaction(ST).objectStore(ST).openCursor();
      rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); out.push({ key: String(c.key), size: c.value?.length || c.value?.byteLength || 0 }); c.continue(); };
      rq.onerror = () => res(out);
    } catch (e) { res([]); }
  });
}
