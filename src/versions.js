// История версий проекта: снимки изделия или помещения во времени — сами по ходу работы и с именем по кнопке.
// Настольная версия: Проекты/.versions/<pid>/ (едет с общей папкой), браузер: IndexedDB «mebel3d-ver», Node: память.
// Запись { id, pid, at, name ('' — автоматическая), why, by, info, text }.
const DV = () => (typeof window !== 'undefined' && window.desktop?.ver) || null;
export const AUTO_GAP = 10 * 60e3, AUTO_KEEP = 20, DAY_KEEP = 30, NAMED_KEEP = 100;
const mem = new Map();
let dbp = null, seq = 0;
function db() {
  if (typeof indexedDB === 'undefined') return null;
  return (dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('mebel3d-ver', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('v', { keyPath: 'id' }).createIndex('pid', 'pid'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); };
  }));
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('v', mode), r = fn(t.objectStore('v')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const newId = (at) => `v${at.toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const meta = ({ text, ...m }) => m;

export async function verList(pid) {
  const D = DV(), a = D ? await D.list(pid) : db() ? (await tx('readonly', (s) => s.index('pid').getAll(pid))).map(meta) : [...mem.values()].filter((v) => v.pid === pid).map(meta);
  return a.sort((x, y) => y.at - x.at);
}
export async function verRead(v) {
  const D = DV(), t = D ? await D.read(v.pid, v.id) : (db() ? await tx('readonly', (s) => s.get(v.id)) : mem.get(v.id))?.text;
  if (!t) throw new Error('версия не найдена');
  return JSON.parse(t);
}
const put = async (r) => { const D = DV(); if (D) await D.write(r.pid, r.id, JSON.stringify({ meta: meta(r), text: r.text })); else if (db()) await tx('readwrite', (s) => s.put(r)); else mem.set(r.id, r); };
export async function verDrop(v) { const D = DV(); if (D) await D.remove(v.pid, v.id); else if (db()) await tx('readwrite', (s) => s.delete(v.id)); else mem.delete(v.id); }
export async function verDropAll(pid) { const D = DV(); if (D) { await D.drop(pid); return; } for (const v of await verList(pid)) await verDrop(v); }
export async function verName(v, name) { const text = JSON.stringify(await verRead(v)); await put({ ...v, name: String(name || '').trim().slice(0, 80), text }); }

// Что оставить: все с именем (до 100), последние 20 автоматических и по одной за день — за 30 дней работы
export function prune(list) {
  const s = [...list].sort((a, b) => b.at - a.at), days = new Set(), day = (t) => new Date(t).toDateString(), drop = []; let n = 0, a = 0;
  for (const v of s) {
    if (v.name) { if (++n > NAMED_KEEP) drop.push(v); continue; }
    const d = day(v.at), first = !days.has(d); if (first) days.add(d);
    if (++a > AUTO_KEEP && !(first && days.size <= DAY_KEEP)) drop.push(v);
  }
  return drop;
}
// содержимое без времени и снимка: по нему видно, изменилось ли что-то
export const bodyOf = (data) => { const { saved, thumb, by, ...d } = data; return JSON.stringify(d); };
const short = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}-${h.toString(36)}`; };
// Записать версию. auto — сама по ходу работы: не чаще раза в 10 минут и только если что-то изменилось.
// Возвращает запись или null, если записывать нечего.
export async function verSave(data, { name = '', why = '', auto = false, at = Date.now(), info = null } = {}) {
  const pid = data.pid, sig = short(bodyOf(data)), list = await verList(pid), last = list[0];
  if (auto && last && (at - last.at < AUTO_GAP || last.sig === sig)) return null;
  if (!auto && !name && last?.sig === sig) return null; // такая версия уже есть
  if (name && last?.sig === sig && !last.name) { await verName(last, name); return { ...last, name }; }
  const rec = { id: newId(at), pid, at, name: String(name).trim().slice(0, 80), why, by: data.by || null, thumb: data.thumb || '', sig, info, text: JSON.stringify(data) };
  await put(rec);
  for (const v of prune([meta(rec), ...list])) await verDrop(v).catch(() => {});
  return meta(rec);
}
