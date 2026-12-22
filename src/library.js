// Библиотека: цвета и текстуры (фото декоров), которые пользователь сам скачал и положил в программу.
// 3D-модели из интернета (BIM и т. п.) программа больше не загружает: мебель берётся из встроенного каталога.
// Хранится на этом компьютере (IndexedDB браузера / папка настольной программы), в файл приложения и в проект
// не попадает: проект хранит только ссылку «lib:<id>». «Свои» (Home) — то, что знает сама программа.

export const LIB_CATS = ['Декор', 'Кромка', 'Ткань', 'Камень', 'Металл', 'Прочее'];
export const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp'];
export const AUX_EXT = ['zip'];
// Откуда брать (только ссылки: файлы скачиваются в обычном браузере, вход и условия — на стороне сайта)
// Где брать цвета и текстуры. group — раздел списка, lic — лицензия простыми словами.
// Программа сама ничего не скачивает: ссылки открываются в браузере, файлы пользователь кладёт в «Загрузки».
export const SOURCE_GROUPS = ['Бесплатно, CC0 (можно всё)', 'Бесплатно, со своими условиями', 'Декоры ЛДСП и МДФ', 'Своё'];
export const SOURCES = [
  { group: 0, name: 'Poly Haven', url: 'https://polyhaven.com/textures', what: 'Дерево, камень, бетон, ткань, металл, пол; фото высокого качества', formats: 'JPG, PNG, EXR (1K–8K)', lic: 'CC0 — свободно, в том числе для заказов, без указания автора', note: 'Скачивайте карту Diffuse/Color 2K JPG.' },
  { group: 0, name: 'ambientCG', url: 'https://ambientcg.com/list?type=material', what: 'Тысячи материалов: дерево, плитка, мрамор, ткань, кожа, металл', formats: 'ZIP с JPG/PNG (1K–8K)', lic: 'CC0 — свободно, в том числе для заказов', note: 'ZIP можно класть целиком — программа возьмёт картинку Color.' },
  { group: 0, name: 'ShareTextures', url: 'https://www.sharetextures.com/textures', what: 'Дерево, ткань, камень, обои, пол', formats: 'JPG (до 4K)', lic: 'CC0', note: '' },
  { group: 0, name: 'cgbookcase', url: 'https://www.cgbookcase.com/textures', what: 'Дерево, камень, плитка, кирпич', formats: 'PNG, JPG', lic: 'CC0', note: '' },
  { group: 0, name: '3DTextures.me', url: 'https://3dtextures.me', what: 'Плитка, дерево, ткань, камень', formats: 'JPG', lic: 'CC0', note: '' },
  { group: 1, name: 'Textures.com', url: 'https://www.textures.com', what: 'Очень большая библиотека фото-текстур', formats: 'JPG, TIF', lic: 'бесплатный вход с ограничением скачиваний в день; пользоваться можно, продавать и раздавать сами файлы нельзя', note: 'Нужна регистрация.' },
  { group: 1, name: 'FreePBR', url: 'https://freepbr.com', what: 'Материалы: металл, дерево, камень, ткань', formats: 'PNG', lic: 'бесплатно, в том числе для заказов; раздавать сами файлы нельзя', note: '' },
  { group: 2, name: 'EGGER', url: 'https://www.egger.com', what: 'Фото декоров ЛДСП EGGER: найдите код (H3157, F186…) и скачайте изображение декора', formats: 'JPG', lic: 'для показа и проектирования с декорами EGGER', note: 'Оставьте код в имени файла — фото само привяжется к декору. Может понадобиться бесплатная регистрация.' },
  { group: 2, name: 'Kronospan', url: 'https://www.kronospan.com', what: 'Декоры ЛДСП и МДФ Kronospan', formats: 'JPG', lic: 'для показа и проектирования с их декорами', note: 'Укажите настоящий размер куска в мм.' },
  { group: 2, name: 'Lamarty', url: 'https://lamarty.ru', what: 'Декоры ЛДСП Lamarty', formats: 'JPG', lic: 'для показа и проектирования с их декорами', note: '' },
  { group: 3, name: 'Свои фото', url: '', what: 'Снимки образцов ткани, камня, металла, шпона', formats: 'JPG, PNG, WebP', lic: 'ваши', note: 'Снимайте ровно, при рассеянном свете.' },
];
// Что качать: программе нужна одна картинка цвета
export const SOURCE_TIP = 'Что качать: карту цвета (Color, Albedo или Diffuse), 2K, JPG — её хватает. Карты Normal и Roughness из библиотеки пока не используются. Настоящий размер куска в мм можно указать в имени (например «_600x600_») или в карточке после загрузки.';
// 3D-модели больше не читаются — понятная подсказка вместо ошибки
const MODEL_LIKE = ['glb', 'gltf', 'obj', 'fbx', 'dae', '3ds', 'stl', 'ifc', 'gsm', 'rfa', 'rvt', 'skp', 'max', 'dwg', 'mtl', 'mat', 'adsklib'];
export const NO_MODELS = '3D-модели из интернета программа не загружает. Выберите похожее изделие во встроенном каталоге («Загрузки › Свои») или сделайте его по фото/эскизу. Сюда можно класть цвета и текстуры: JPG, PNG, WebP.';

export const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
export const baseName = (p) => String(p).split(/[\\/]/).pop();

// Что за набор файлов: текстура или непонятно. files — [{ name }].
export function classify(files) {
  const exts = files.map((f) => extOf(f.name));
  if (exts.length && exts.every((e) => IMG_EXT.includes(e))) return { kind: 'texture', main: files[0].name };
  if (exts.some((e) => MODEL_LIKE.includes(e))) return { kind: null, why: NO_MODELS };
  const im = files.find((f) => IMG_EXT.includes(extOf(f.name)));
  if (im) return { kind: 'texture', main: im.name };
  return { kind: null, why: 'Этот формат не читается. Подходят картинки JPG, PNG, WebP (или ZIP с ними).' };
}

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
export const niceName = (file) => baseName(file).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Текстура';

// Новая запись библиотеки
let n = 0;
export function newEntry(o) {
  return {
    id: `l${Date.now().toString(36)}${(n++).toString(36)}`, kind: 'texture', name: 'Без названия', cat: 'Декор',
    maker: '', source: '', license: '', added: new Date().toISOString().slice(0, 10),
    files: [], size: 0, thumb: '', tile: [600, 600], ...o,
  };
}

// Поиск и фильтр
export function filterLib(list, { q = '', cat = '', kind = '' } = {}) {
  const s = q.trim().toLowerCase();
  return list.filter((e) => !e.fresh && e.kind !== 'model' && (!['template', 'standard', 'hwbook'].includes(e.kind) || kind === e.kind) && (!cat || e.cat === cat) && (!kind || e.kind === kind) && (!s || `${e.name || ''} ${e.maker || ''} ${e.source || ''} ${e.cat || ''}`.toLowerCase().includes(s)))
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

// Картинка → размеры, средний цвет и маленькая картинка для карточки (только в браузере/окне программы).
export async function imageInfo(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Картинка не читается')); i.src = url; });
    const c = document.createElement('canvas'), k = 160 / Math.max(img.width, img.height);
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    // средний цвет (для кнопки декора и для однотонных декоров)
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; }
    const n = px.length / 4, avg = `#${sum.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}`;
    return { w: img.width, h: img.height, avg, thumb: c.toDataURL('image/jpeg', 0.85) };
  } finally { URL.revokeObjectURL(url); }
}
