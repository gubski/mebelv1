// Текстуры рисуются программой (без картинок и интернета): светлая карта, которую умножает цвет детали,
// плюс карта рельефа (поры, волокна) и карта блеска — для реалистичного режима.
// Все карты бесшовные: правый край продолжает левый, верх — низ, поэтому на большой детали нет «шва».
// Карта — это кусок материала известного размера в мм (TILE), так что рисунок везде одного масштаба.
// Текстуры рисуются программой (без картинок и интернета): светлая карта, которую умножает цвет детали,
// плюс карта рельефа (поры, волокна) и карта блеска — для реалистичного режима. Формулы — в texgen.js.
// Сначала сразу рисуется маленькая карта (чтобы вид не ждал), потом фоновый поток рисует большую
// (2048 точек — видна каждая пора) и подменяет её. Большие карты запоминаются на компьютере
// (IndexedDB), при следующем запуске берутся оттуда за доли секунды.
import * as THREE from 'three';
import { PAINTERS, TILE, BUMP, TEXVER, genMaps, painterOf, clamp } from './texgen.js';
import WORKER_SRC from './texworker.js?worker';
import { PK, matOfKey } from './packs.js';

export { TILE };
// Как блестит поверхность.
export const SURFACE = {
  none: { roughness: 0.75, metalness: 0 }, wood: { roughness: 0.7, metalness: 0 }, oak: { roughness: 0.75, metalness: 0 },
  walnut: { roughness: 0.68, metalness: 0 }, wenge: { roughness: 0.7, metalness: 0 }, board: { roughness: 0.75, metalness: 0 },
  concrete: { roughness: 0.95, metalness: 0 }, marble: { roughness: 0.25, metalness: 0 }, stone: { roughness: 0.85, metalness: 0 },
  linen: { roughness: 0.95, metalness: 0 }, metal: { roughness: 0.35, metalness: 0.75 }, gloss: { roughness: 0.12, metalness: 0 }, matte: { roughness: 1, metalness: 0 },
  parquet: { roughness: 0.7, metalness: 0 }, plaster: { roughness: 0.95, metalness: 0 }, tiles: { roughness: 0.6, metalness: 0 },
};
const LO = 256;
const small = typeof matchMedia === 'function' && matchMedia('(max-width: 720px)').matches;
const HI = small ? 1024 : 2048;
const HIR = HI / 2;

const canvasOf = (data, N) => {
  const c = document.createElement('canvas'); c.width = c.height = N;
  c.getContext('2d').putImageData(new ImageData(data, N, N), 0, 0);
  return c;
};
const canvasesOf = (r) => ({ col: canvasOf(r.col, r.N), nor: canvasOf(r.nor, r.N), rou: canvasOf(r.rou, r.Nr) });

// ---------- фоновые потоки ----------
let pool = null, broken = false, seq = 0;
const waiting = new Map();
function workers() {
  if (pool || broken) return pool;
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1));
    pool = Array.from({ length: n }, () => {
      const w = new Worker(url);
      w.busy = 0;
      w.onmessage = (e) => { const cb = waiting.get(e.data.id); waiting.delete(e.data.id); w.busy--; cb?.(e.data); };
      w.onerror = () => { broken = true; for (const [id, cb] of waiting) { waiting.delete(id); cb({ error: 'worker' }); } };
      return w;
    });
  } catch { broken = true; pool = null; }
  return pool;
}
function genInWorker(kind, N, Nr) {
  return new Promise((res, rej) => {
    const ws = workers();
    if (!ws) return rej(new Error('no worker'));
    const w = ws.reduce((a, b) => (b.busy < a.busy ? b : a));
    const id = ++seq;
    waiting.set(id, (d) => (d.error ? rej(new Error(d.error)) : res(d)));
    w.busy++;
    w.postMessage({ id, kind, N, Nr });
  });
}
// без фоновых потоков — рисуем здесь же, но в паузах и поменьше
const idle = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 2000 }) : setTimeout(r, 50)));

// ---------- память на компьютере ----------
const DB = 'mebel3d-tex', ST = 'maps';
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(ST);
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}
const keyOf = (kind) => `${kind}@${TEXVER}@${HI}`;
async function cacheGet(kind) {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try { const rq = d.transaction(ST).objectStore(ST).get(keyOf(kind)); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch { res(null); }
  });
}
async function cachePut(kind, v) {
  const d = await db();
  if (!d) return;
  try {
    const tx = d.transaction(ST, 'readwrite'), os = tx.objectStore(ST);
    os.put(v, keyOf(kind));
    // карты от прежних формул или другого размера больше не нужны
    const rk = os.getAllKeys();
    rk.onsuccess = () => { for (const k of rk.result) if (String(k).startsWith(`${kind}@`) && k !== keyOf(kind)) os.delete(k); };
  } catch { /* нет места — не страшно, нарисуем в следующий раз */ }
}
// Для «Мои файлы»: что лежит в памяти текстур (готовые большие карты) и очистка — карты нарисуются заново
export async function texCacheInfo() {
  const d = await db();
  if (!d) return [];
  return new Promise((res) => {
    try {
      const out = [], rq = d.transaction(ST).objectStore(ST).openCursor();
      rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); const v = c.value || {}; out.push({ key: String(c.key), kind: String(c.key).split('@')[0], size: ['col', 'nor', 'rou'].reduce((a, k) => a + (v[k]?.size || 0), 0) }); c.continue(); };
      rq.onerror = () => res(out);
    } catch { res([]); }
  });
}
export async function texCacheClear() {
  const d = await db();
  if (!d) return;
  await new Promise((res) => { try { const t = d.transaction(ST, 'readwrite'); t.objectStore(ST).clear(); t.oncomplete = res; t.onerror = res; } catch { res(); } });
}
const toBlob = (c, q) => new Promise((r) => c.toBlob((b) => r(b), 'image/webp', q));
async function fromBlob(b, N) {
  const bm = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (bm.width !== N) { bm.close?.(); throw new Error('size'); }
  const c = document.createElement('canvas'); c.width = c.height = N;
  c.getContext('2d').drawImage(bm, 0, 0); bm.close?.();
  return c;
}

// ---------- большие карты ----------
const hi = new Map(); // вид → Promise<{col, nor, rou}> (холсты)
const listeners = new Set();
export const onTexturesSharper = (fn) => (listeners.add(fn), () => listeners.delete(fn));
async function makeHi(kind) {
  const got = await cacheGet(kind);
  if (got?.col && got.nor && got.rou) {
    try { return { col: await fromBlob(got.col, HI), nor: await fromBlob(got.nor, HI), rou: await fromBlob(got.rou, HIR) }; } catch { /* испорчено — рисуем заново */ }
  }
  let r;
  try { r = await genInWorker(kind, HI, HIR); } catch { await idle(); r = genMaps(kind, 1024, 512); }
  const cv = canvasesOf(r);
  if (r.N === HI) {
    Promise.all([toBlob(cv.col, 0.92), toBlob(cv.nor, 0.95), toBlob(cv.rou, 0.9)])
      .then(([col, nor, rou]) => col && nor && rou && col.type === 'image/webp' && cachePut(kind, { col, nor, rou })).catch(() => {});
  }
  return cv;
}
function sharpen(kind, set) {
  if (!hi.has(kind)) hi.set(kind, makeHi(kind).catch(() => null));
  hi.get(kind).then((cv) => {
    if (!cv || set.level >= cv.col.width) return;
    set.level = cv.col.width;
    // у карты другой размер: старую память видеокарты освобождаем, иначе новая не поместится (ошибка WebGL)
    for (const [t, c] of [[set.map, cv.col], [set.normalMap, cv.nor], [set.roughnessMap, cv.rou]]) { t.dispose(); t.image = c; t.needsUpdate = true; }
    for (const fn of listeners) fn(kind);
  });
}

const texOf = (canvas, srgb) => {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; // чётко и под острым углом (видеокарта сама ограничит своим максимумом)
  return t;
};
const sets = new Map();
// Картинки из библиотеки («Загрузки» → «Из сети»): ключ 'lib:<id>' → { img, tile [мм поперёк, мм вдоль], name }
const libTex = new Map();
const dropSet = (key) => { sets.get(key)?.map?.dispose(); sets.delete(key); }; // освободить память видеокарты
export function registerLibTexture(key, o) { libTex.set(key, o); dropSet(key); }
export function forgetLibTexture(key) { libTex.delete(key); dropSet(key); }
function libSet(key) {
  const o = libTex.get(key);
  if (!o) return null;
  const t = new THREE.Texture(o.img);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.needsUpdate = true;
  return { map: t, normalMap: null, roughnessMap: null, bump: 0, tile: o.tile || [600, 600] };
}
// Материал из пакета ('pk:<id>'): фото-карты (цвет, рельеф, шероховатость, металл) грузятся при первом
// обращении; пока грузятся — однотонная заглушка, потом карты подменяются и вид перерисовывается (listeners).
const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, 4, 4); return c; };
function packSet(kind) {
  const e = matOfKey(kind);
  if (!e?.mapUrls?.color) return null;
  const mk = (srgb) => { const t = new THREE.Texture(blank()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.needsUpdate = true; return t; };
  const set = { map: mk(true), normalMap: e.mapUrls.normal ? mk(false) : null, roughnessMap: e.mapUrls.rough ? mk(false) : null, metalnessMap: e.mapUrls.metal ? mk(false) : null, bump: 1, tile: e.tile, pbr: true };
  for (const [k, t] of [['color', set.map], ['normal', set.normalMap], ['rough', set.roughnessMap], ['metal', set.metalnessMap]]) {
    if (!t) continue;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { t.dispose(); t.image = img; t.needsUpdate = true; for (const fn of listeners) fn(kind); };
    img.src = e.mapUrls[k];
  }
  return set;
}

// Общий набор карт материала (один на всё изделие). UV деталей задаются в долях TILE — см. boxUV.
export function texSet(kind) {
  if (PK.test(kind || '')) { if (!sets.has(kind)) { const r = packSet(kind); if (!r) return null; sets.set(kind, r); } return sets.get(kind); }
  if (/^lib:/.test(kind || '')) { if (!sets.has(kind)) { const r = libSet(kind); if (!r) return null; sets.set(kind, r); } return sets.get(kind); }
  if (!PAINTERS[kind]) return null;
  if (!sets.has(kind)) {
    const c = canvasesOf(genMaps(kind, LO, LO));
    const set = { map: texOf(c.col, true), normalMap: texOf(c.nor, false), roughnessMap: texOf(c.rou, false), bump: BUMP[kind] || 0.3, tile: TILE[kind] || [600, 600], level: LO };
    sets.set(kind, set);
    sharpen(kind, set);
  }
  return sets.get(kind);
}

// Развёртка коробки детали в мм: каждая грань получает координаты по своим осям, волокна идут вдоль оси grain
// (0 x, 1 y, 2 z). org — угол детали в мм (для «сквозной» текстуры фасадов — общий для всех), shift — сдвиг в мм,
// чтобы соседние детали не были копиями друг друга (их режут из разных мест листа).
export function boxUV(geo, { size, org, grain, tile, shift = [0, 0], S = 0.001 }) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const uv = new Float32Array(n * 2), half = size.map((v) => v / 2);
  for (let i = 0; i < n; i++) {
    const p = [pos.getX(i) / S + half[0] + org[0], pos.getY(i) / S + half[1] + org[1], pos.getZ(i) / S + half[2] + org[2]];
    const an = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const a = an[0] >= an[1] && an[0] >= an[2] ? 0 : an[1] >= an[2] ? 1 : 2; // ось нормали
    let vAx = grain, uAx = [0, 1, 2].find((k) => k !== a && k !== grain);
    if (a === grain) { vAx = grain === 1 ? 2 : 1; uAx = [0, 1, 2].find((k) => k !== a && k !== vAx); } // торец
    uv[i * 2] = (p[uAx] + shift[0]) / tile[0];
    uv[i * 2 + 1] = (p[vAx] + shift[1]) / tile[1];
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// Простая карта для одной детали (окно «Детали»): размер детали в мм (u, v), волокна вдоль длинной стороны.
export function textureFor(kind, uMm = 600, vMm = 600) {
  const lib = /^(lib|pk):/.test(kind || '') ? texSet(kind) : null;
  if (!PAINTERS[kind] && !lib) return null;
  const tex = (lib || texSet(kind)).map.clone();
  const [tu, tv] = lib ? lib.tile : TILE[kind] || [600, 600];
  tex.center.set(0.5, 0.5);
  const along = Math.max(uMm, vMm), across = Math.min(uMm, vMm);
  tex.repeat.set(across / tu, along / tv);
  if (uMm > vMm) tex.rotation = Math.PI / 2;
  return tex;
}

// Небольшой образец текстуры для кнопок выбора (dataURL): кусок ~250 мм, как его видно вблизи.
// Рисуется прямо по формуле в 48×48 точек — не ждёт большой карты.
const swCache = new Map();
export function swatchUrl(kind, color = '#c8a27a') {
  if (PK.test(kind || '')) return matOfKey(kind)?.thumbUrl || ''; // материал пакета — готовая миниатюра
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 48, 48);
  if (libTex.has(kind)) { // картинка из библиотеки: кусок ~250 мм
    const { img, tile = [600, 600] } = libTex.get(kind), sw = Math.min(img.width, (img.width * 250) / tile[0]), sh = Math.min(img.height, (img.height * 250) / tile[1]);
    g.globalCompositeOperation = 'multiply'; g.drawImage(img, 0, 0, sw, sh, 0, 0, 48, 48);
    return c.toDataURL();
  }
  if (PAINTERS[kind]) {
    if (!swCache.has(kind)) {
      const f = painterOf(kind), [tu, tv] = TILE[kind] || [600, 600];
      const s = document.createElement('canvas'); s.width = s.height = 48;
      const im = s.getContext('2d').createImageData(48, 48);
      for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
        const v = clamp(f((x / 48) * 250 / tu, (y / 48) * 250 / tv).c) * 255, j = (y * 48 + x) * 4;
        im.data[j] = im.data[j + 1] = im.data[j + 2] = v; im.data[j + 3] = 255;
      }
      s.getContext('2d').putImageData(im, 0, 0);
      swCache.set(kind, s);
    }
    g.globalCompositeOperation = 'multiply';
    g.drawImage(swCache.get(kind), 0, 0);
  }
  if (kind === 'gloss') { const gr = g.createLinearGradient(0, 0, 48, 48); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); }
  return c.toDataURL();
}
