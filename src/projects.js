// Сохранённые проекты («Мои файлы»). Два вида проектов, каждый сам по себе:
//  • изделие — один предмет мебели (поля изделия + pid, saved, thumb, b3dSide);
//  • помещение — комната с модулями: { project: 'room', pid, name, saved, thumb, room }.
// Настольная версия: файлы «Название.mebel.json» в папке Документы/Мебель 3D/Проекты (window.desktop.proj,
// см. desktop/store.cjs). Браузер: IndexedDB «mebel3d-proj». Node (тесты): память.
// Старые файлы, где изделие и помещение лежали вместе (поле room у изделия), тоже открываются.
import { migrate } from './model.js';
import { migrateRoom } from './room.js';
import { verDropAll } from './versions.js';

export const newPid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const clone = (o) => JSON.parse(JSON.stringify(o));

// Проект-изделие. side — сжатые данные файла Базиса (base64) или null.
export function projectData(m, RM = null, { thumb = '', side = null, saved = Date.now() } = {}) {
  const d = { ...clone(m), saved };
  if (thumb) d.thumb = thumb;
  if (RM) d.room = clone(RM); // только для совместимости (тесты, старый формат)
  if (side) d.b3dSide = side;
  return d;
}
// Проект-помещение
export function roomData(RM, { thumb = '', saved = Date.now() } = {}) {
  const d = { project: 'room', pid: RM.pid, name: RM.name || 'Помещение', saved, room: clone(RM) };
  if (thumb) d.thumb = thumb;
  return d;
}
export const isRoomProject = (d) => !!(d && d.project === 'room' && d.room);
// Обратно: { m | null, RM | null, side, thumb, saved }
export function fromProject(data) {
  if (isRoomProject(data)) {
    const RM = migrateRoom(data.room);
    if (!RM) throw new Error('помещение в файле испорчено');
    if (data.pid) RM.pid = data.pid;
    return { m: null, RM, side: null, thumb: data.thumb || '', saved: data.saved || 0 };
  }
  if (!data || typeof data !== 'object' || !data.rules) throw new Error('это не проект программы');
  const { room, b3dSide, thumb, saved, ...m } = data;
  return { m: migrate(m), RM: room ? migrateRoom(room) : null, side: b3dSide || null, thumb: thumb || '', saved: saved || 0 };
}
// Краткое описание для списка
export function summaryOf(d, extra = {}) {
  if (isRoomProject(d)) {
    return { pid: d.pid, project: 'room', name: d.name || d.room.name || 'Помещение', thumb: d.thumb || '', saved: d.saved || 0,
      room: { name: d.room.name || 'Помещение', items: (d.room.items || []).length, roomType: d.room.roomType, W: d.room.room?.W, D: d.room.room?.D }, ...extra };
  }
  return {
    pid: d.pid, name: d.name || 'Без названия', kind: d.kind, type: d.type, W: d.W, H: d.H, D: d.D, thumb: d.thumb || '',
    saved: d.saved || 0, room: d.room ? { name: d.room.name || 'Помещение', items: (d.room.items || []).length } : null, side: !!d.b3dSide, ...extra,
  };
}
// Порядок в списке: сначала последние; поиск по названию
export function sortProjects(list, q = '') {
  const s = q.trim().toLowerCase();
  return list.filter((p) => !s || String(p.name).toLowerCase().includes(s) || String(p.room?.name || '').toLowerCase().includes(s))
    .sort((a, b) => (b.saved || 0) - (a.saved || 0));
}

// «сегодня, 14:05», «вчера, 09:30», «3 декабря»
export function whenText(t, now = Date.now()) {
  if (!t) return '';
  const d = new Date(t), n = new Date(now), hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dd = Math.round((day(n) - day(d)) / 864e5);
  if (dd === 0) return `сегодня, ${hm}`;
  if (dd === 1) return `вчера, ${hm}`;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
}
// ---------- Хранилище ----------
const DP = () => (typeof window !== 'undefined' && window.desktop?.proj) || null;
export const projIsFolder = () => !!DP();
const mem = new Map();
let dbp = null;
function db() {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbp) dbp = new Promise((ok, no) => {
    const r = indexedDB.open('mebel3d-proj', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'pid' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction('items', mode), r = fn(t.objectStore('items')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); });
};
const fileOf = new Map(); // pid → имя файла в папке проектов

export async function projList() {
  const D = DP();
  if (D) {
    const a = await D.list();
    fileOf.clear();
    for (const p of a) fileOf.set(p.pid, p.file);
    return a;
  }
  // браузер: запись = { pid, text } — текст файла проекта
  const recs = db() ? await tx('readonly', (s) => s.getAll()) : [...mem.values()];
  return recs.map((r) => { try { return summaryOf(JSON.parse(r.text), { size: r.text.length }); } catch { return null; } }).filter(Boolean);
}
export async function projRead(pid) {
  const D = DP();
  if (D) {
    const f = fileOf.get(pid);
    if (!f) throw new Error('файл проекта не найден');
    const d = JSON.parse(await D.read(f));
    if (!d.pid) d.pid = pid; // файл положили руками — номер по имени файла, правки пойдут в тот же файл
    // двойник от Google Диска (тот же номер у двух файлов) открывается как отдельный проект, основной файл не трогаем
    if (pid.includes('#')) { d.pid = newPid(); d.name = `${d.name || 'Проект'} (копия)`; if (d.room && d.project === 'room') d.room = { ...d.room, pid: d.pid, name: d.name }; }
    return d;
  }
  const r = db() ? await tx('readonly', (s) => s.get(pid)) : mem.get(pid);
  if (!r) throw new Error('проект не найден');
  return JSON.parse(r.text);
}
// data — объект projectData с pid
// base — время сохранения той версии файла, с которой работаем (null — не проверять). В общей папке:
// если файл тем временем сохранил другой компьютер, запись не делается — вернётся {conflict: {saved, by}}.
export async function projWrite(data, { base = null } = {}) {
  if (!data.pid) throw new Error('нет pid');
  const D = DP();
  if (D) {
    const dev = await projDevice();
    if (dev) data.by = dev; // кто сохранил — видно на других компьютерах
    const r = await D.write(fileOf.get(data.pid) || null, data.name || 'Проект', JSON.stringify(data), base);
    const f = typeof r === 'string' ? r : r?.file;
    if (r?.conflict) return { conflict: r.conflict };
    fileOf.set(data.pid, f);
    return { file: f };
  }
  const text = JSON.stringify(data);
  const rec = { pid: data.pid, text };
  if (db()) await tx('readwrite', (s) => s.put(rec)); else mem.set(data.pid, rec);
  return data.pid;
}
export async function projDelete(pid) {
  const D = DP();
  await verDropAll(pid).catch(() => {});
  if (D) { const f = fileOf.get(pid); if (f) await D.remove(f); fileOf.delete(pid); return; }
  if (db()) await tx('readwrite', (s) => s.delete(pid)); else mem.delete(pid);
}
// этот компьютер {id, name} (настольная версия) и отметки «проект открыт здесь»
let devP = null;
export const projDevice = () => (DP()?.device ? (devP ||= DP().device().catch(() => null)) : Promise.resolve(null));
export const projHere = (pid) => DP()?.here?.(pid).catch(() => {});
export const projLeave = (pid) => DP()?.leave?.(pid).catch(() => {});
export const projFolder = () => DP()?.root();
export const projOpenFolder = () => DP()?.open();
