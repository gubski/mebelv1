// Библиотека: 3D-модели и текстуры, которые пользователь сам скачал из интернета (BIMobject и т. п.)
// и положил в программу. Хранится на этом компьютере (IndexedDB браузера / настольной программы),
// в файл приложения и в проект не попадает: проект хранит только ссылку «lib:<id>».
// «Свои» (Home) — то, что знает сама программа: изделия, декоры, фурнитура. «Из сети» (Rest) — импорт.

export const LIB_CATS = ['Шкафы и стеллажи', 'Столы', 'Стулья и кресла', 'Диваны', 'Кровати', 'Кухня и техника', 'Сантехника', 'Освещение', 'Декор', 'Кромка', 'Фурнитура', 'Прочее'];
export const MODEL_EXT = ['glb', 'gltf', 'obj', 'fbx', 'dae', '3ds', 'stl', 'zip', 'ifc', 'gsm', 'rfa', 'rvt', 'skp', 'max', 'dwg'];
// форматы, где сама форма закрыта: программа берёт название, размеры и картинку, а в 3D ставит коробку
export const PROXY_EXT = ['rfa', 'rvt', 'skp', 'max', 'dwg'];
export const AUX_EXT = ['mtl', 'bin', 'jpg', 'jpeg', 'png', 'webp', 'tga', 'bmp', 'mat'];
export const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp'];
// Откуда брать (только ссылки: файлы скачиваются в обычном браузере, вход и условия — на стороне сайта)
export const SOURCES = [
  { name: 'BIMobject', url: 'https://www.bimobject.com/en-us/categories/furniture', what: 'Модели мебели и техники от производителей', formats: 'FBX, OBJ, 3DS, IFC, GSM, RFA, SKP, DWG', note: 'Нужен бесплатный вход. Обычно разрешено использовать в своих проектах, но не распространять дальше.' },
  { name: 'EGGER', url: 'https://www.egger.com', what: 'Фото декоров ЛДСП EGGER: найдите код (H3157, F186…) и скачайте изображение декора', formats: 'JPG', note: 'Оставьте код в имени файла — фото само привяжется к декору. Может понадобиться бесплатная регистрация.' },
  { name: 'Сайт производителя декоров', url: '', what: 'Сканы декоров ЛДСП (Kronospan, Lamarty…)', formats: 'JPG, PNG', note: 'Используйте как текстуру: укажите настоящий размер куска в мм.' },
  { name: 'Свои файлы', url: '', what: 'Модели из SketchUp/3ds Max/Blender, сохранённые в FBX, OBJ, glTF', formats: 'GLB, FBX, OBJ, DAE, 3DS, STL', note: '' },
];
// Что программа не умеет читать — подсказка, во что пересохранить
export const NOT_SUPPORTED = { mat: 'Библиотека материалов 3ds Max: в ней только ссылки на картинки — добавьте сами картинки текстур (JPG, PNG)', adsklib: 'Библиотека материалов Autodesk: добавьте картинки текстур (JPG, PNG) из той же папки', pln: 'ArchiCAD-проект: экспорт в IFC или OBJ/3DS', blend: 'Blender: экспорт в glTF (.glb)' };

export const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
export const baseName = (p) => String(p).split(/[\\/]/).pop();

// Брошено сразу много файлов: одна вещь в нескольких форматах (Aperi: GSM + RFA + DWG) — один набор;
// несколько вещей в одном формате (четыре дивана .rfa) — каждая отдельно; картинки — каждая отдельно.
// files — [{ name }] → [[files…], …]
const SELF = ['glb', 'fbx', '3ds', 'stl', 'ifc', 'gsm', 'rfa', 'rvt', 'skp', 'max', 'dwg', 'dae'];
export function splitImport(files) {
  const imgs = files.filter((f) => IMG_EXT.includes(extOf(f.name)));
  const rest = files.filter((f) => !IMG_EXT.includes(extOf(f.name)));
  const models = rest.filter((f) => SELF.includes(extOf(f.name)));
  if (!rest.length) return imgs.map((f) => [f]);
  const exts = new Set(models.map((f) => extOf(f.name)));
  if (models.length > 1 && exts.size === 1 && models.length === rest.length) {
    // одинаковые самостоятельные файлы: каждый — своя вещь; картинки — отдельными текстурами
    return [...models.map((f) => [f]), ...imgs.map((f) => [f])];
  }
  return [files];
}

// Что за набор файлов: модель, текстура или непонятно. files — [{ name }].
export function classify(files) {
  const exts = files.map((f) => extOf(f.name));
  const main = ['glb', 'gltf', 'fbx', 'obj', 'dae', '3ds', 'zip', 'ifc', 'gsm', 'stl', 'rfa', 'skp', 'max', 'dwg', 'rvt'].find((e) => exts.includes(e));
  if (main) return { kind: 'model', main: files[exts.indexOf(main)].name };
  const bad = exts.find((e) => NOT_SUPPORTED[e]);
  if (bad) return { kind: null, why: NOT_SUPPORTED[bad] };
  if (exts.length && exts.every((e) => IMG_EXT.includes(e))) return { kind: 'texture', main: files[0].name };
  return { kind: null, why: 'Этот формат не читается. Подходят: GLB, glTF, FBX, OBJ (+MTL), DAE, 3DS, STL, IFC, ArchiCAD GSM, Revit RFA/RVT, SketchUp SKP, 3ds Max MAX, AutoCAD DWG, ZIP с ними; картинки JPG/PNG/WebP — как текстуры.' };
}

// В каких единицах модель: по самой большой стороне (мебель — от 0,2 до 4 м). Возвращает множитель до мм.
export function guessUnit(maxSide) {
  if (!(maxSide > 0)) return 1;
  if (maxSide < 8) return 1000;   // метры
  if (maxSide < 450) return 10;   // сантиметры
  if (maxSide > 40000) return 0.1; // десятые доли мм — редко
  return 1;                        // миллиметры
}
export const UNITS = { 1000: 'метры', 10: 'сантиметры', 25.4: 'дюймы', 1: 'миллиметры' };

// Красивое имя из имени файла: «IKEA_PAX_wardrobe-200.fbx» → «IKEA PAX wardrobe 200»
// Фото декора: код (H3157, F186, U999, W1100), настоящий размер куска в мм и что это.
// Размер берётся из имени («_1300x2800_», «_400x430_Rapport»), иначе по пропорциям картинки:
// 1300 × 2800 — снимок всей плиты EGGER, 1 : 1,414 — образец A3, очень узкая полоса — кромка.
export const photoCode = (s) => { const m = /(?:^|[^A-Z0-9])([FHUW]\d{3,4})(?![0-9])/i.exec(String(s || '')); return m ? m[1].toUpperCase() : null; };
export function texMeta(file, w, h) {
  const base = baseName(file).replace(/\.[^.]+$/, ''), code = photoCode(base), long = Math.max(w, h) / Math.max(1, Math.min(w, h));
  const sz = /(\d{3,4})\s*x\s*(\d{3,4})/i.exec(base);
  let tile, src;
  if (long > 5) return { code: null, cat: 'Кромка', tile: [600, Math.round((600 * h) / w)], src: 'edge', name: niceName(base) };
  if (sz) { const a = +sz[1], b = +sz[2]; tile = w <= h ? [Math.min(a, b), Math.max(a, b)] : [Math.max(a, b), Math.min(a, b)]; src = 'name'; }
  else if (Math.abs(long - 2800 / 1300) < 0.03) { tile = w <= h ? [1300, 2800] : [2800, 1300]; src = 'board'; }
  else if (Math.abs(long - Math.SQRT2) < 0.02) { tile = w <= h ? [297, 420] : [420, 297]; src = 'a3'; }
  else { tile = [600, Math.round((600 * h) / w)]; src = 'guess'; }
  // «H1210_1300x2800_10DE_fur» → «H1210»; «U702 TM - Cashmere Grey» → «U702 TM Cashmere Grey»
  const name = base.replace(/[_ ]\d{3,4}x\d{3,4}.*$/i, '').replace(/_(A3|ST\d+_endlos|endlos|\d+dpi).*$/i, '').replace(/[_]+/g, ' ').replace(/\s+-\s+/g, ' ').replace(/\s+/g, ' ').trim();
  return { code, cat: 'Декор', tile, src, name: name || niceName(base) };
}
export const niceName = (file) => baseName(file).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Модель';

// Категория по словам в имени (рус./англ.)
const CAT_WORDS = [
  ['Шкафы и стеллажи', /wardrobe|cabinet|closet|shelf|shelv|bookcase|шкаф|стеллаж|полк|комод|dresser|chest/i],
  ['Столы', /table|desk|mesa|стол/i], ['Диваны', /sofa|sofá|couch|диван|canap|chaise longue|rinconera/i], ['Стулья и кресла', /chair|stool|armchair|seating|silla|sillón|butaca|стул|кресл|табурет/i],
 ['Кровати', /bed|кроват/i],
  ['Кухня и техника', /kitchen|fridge|oven|hob|dishwash|washer|кухн|холодил|духов|плит|посудом|стирал/i],
  ['Сантехника', /sink|basin|bath|shower|wc|toilet|раковин|ванн|душ|смесител/i],
  ['Освещение', /lamp|light|pendant|светил|ламп|люстр/i], ['Фурнитура', /hinge|handle|runner|slide|петл|ручк|направляющ/i],
];
export const guessCat = (name) => (CAT_WORDS.find(([, r]) => r.test(name)) || ['Прочее'])[0];

// Новая запись библиотеки
let n = 0;
export function newEntry(o) {
  return {
    id: `l${Date.now().toString(36)}${(n++).toString(36)}`, kind: 'model', name: 'Без названия', cat: 'Прочее',
    maker: '', source: '', license: '', added: new Date().toISOString().slice(0, 10),
    files: [], size: 0, thumb: '', dims: null, unit: 1, rx: 0, ry: 0, tile: [600, 600], ...o,
  };
}

// Поиск и фильтр
export function filterLib(list, { q = '', cat = '', kind = '' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter((e) => !e.fresh && (!cat || e.cat === cat) && (!kind || e.kind === kind) && (!s || `${e.name || ''} ${e.maker || ''} ${e.source || ''} ${e.cat || ''}`.toLowerCase().includes(s)))
    .sort((a, b) => (b.added || '').localeCompare(a.added || '') || String(a.name || '').localeCompare(String(b.name || '')));
}

// ---------- Хранилище ----------
// Настольная версия: обычная папка на диске (window.desktop.lib, см. desktop/libfs.cjs) — по папке на запись,
// описание в info.json, файлы читаются только когда нужны. Браузер: IndexedDB. Node (тесты): память.
const mem = new Map();
const DL = () => (typeof window !== 'undefined' && window.desktop?.lib) || null;
export const libIsFolder = () => !!DL();
let dbp = null;
function db() {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbp) dbp = new Promise((ok, no) => {
    const r = indexedDB.open('mebel3d-lib', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction('items', mode), r = fn(t.objectStore('items')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); });
};
const idbAll = async () => (db() ? tx('readonly', (s) => s.getAll()) : [...mem.values()]);
const idbDel = async (id) => { if (db()) await tx('readwrite', (s) => s.delete(id)); else mem.delete(id); };
// описание записи без самих файлов (то, что пишется в info.json)
export const metaOf = (e) => { const { dir, fresh, loose, ...m } = e; return { ...m, files: e.files.map((f) => ({ name: f.name, size: f.size ?? f.blob?.size ?? 0 })) }; };

// Все записи. Папки и файлы без info.json (положены руками) приходят с fresh: true — их описывает libui.
export async function libAll() {
  const D = DL();
  if (!D) return idbAll();
  // переезд: то, что раньше хранилось внутри программы, переносим в папку
  for (const e of await idbAll().catch(() => [])) {
    try { await libPut(e); await idbDel(e.id); } catch (err) { /* останется на следующий раз */ }
  }
  return (await D.list()).map((e) => (e.fresh ? { ...e, id: `f:${e.dir || e.loose}` } : e));
}
export async function libPut(e) {
  const D = DL();
  if (!D) { if (db()) await tx('readwrite', (s) => s.put(e)); else mem.set(e.id, e); return; }
  const meta = metaOf(e);
  if (e.loose) { e.dir = await D.adopt(e.loose, meta); delete e.loose; delete e.fresh; return; }
  if (e.dir && !e.files.some((f) => f.blob && !f.onDisk)) { await D.save(e.dir, meta); delete e.fresh; return; }
  const files = await Promise.all(e.files.map(async (f) => ({ name: f.name, data: new Uint8Array(await (await fileBlob(e, f)).arrayBuffer()) })));
  e.dir = await D.create(meta, files);
  e.files.forEach((f) => { f.onDisk = true; });
}
export async function libDel(x) {
  const e = typeof x === 'string' ? { id: x } : x, D = DL();
  if (D && e.dir) await D.remove(e.dir); else await idbDel(e.id);
}
// содержимое файла записи (в папке — читается с диска при первом обращении)
export async function fileBlob(e, f) {
  if (f.blob) return f.blob;
  const D = DL();
  if (!D) throw new Error(`Нет файла ${f.name}`);
  f.blob = new Blob([await D.read(e.dir || '', e.dir ? f.name : e.loose)]); f.onDisk = true;
  return f.blob;
}
export const libRoot = () => DL()?.root();
export const libOpen = (dir) => DL()?.open(dir);
export const libChoose = () => DL()?.choose();
export const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);
