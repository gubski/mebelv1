// Чтение 3D-моделей и картинок из библиотеки. Модель приводится к миллиметрам, ставится на пол (y = 0)
// в угол (0,0,0) — как наши изделия: x — ширина, y — высота, z — глубина.
import * as THREE from 'three';
import { unzipSync } from 'fflate';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { TDSLoader } from 'three/examples/jsm/loaders/TDSLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { extOf, baseName, guessUnit, fileBlob } from './library.js';
import { readGsm, readIfc, readRfa, readDwg, readSkp, readMax, previewArea, guessDims } from './bimfmt.js';

// files: [{ name, blob }] → плоский список (zip распакован)
export async function expandFiles(files) {
  const out = [];
  for (const f of files) {
    if (extOf(f.name) === 'zip') {
      const z = unzipSync(new Uint8Array(await f.blob.arrayBuffer()));
      for (const [p, data] of Object.entries(z)) if (data.length && !/__MACOSX|\/$/.test(p)) out.push({ name: p, blob: new Blob([data]) });
    } else out.push(f);
  }
  return out;
}
// какой файл набора читать: сначала обычные 3D-форматы, потом BIM с настоящей формой (IFC, ArchiCAD),
// в конце — форматы, где формы не прочитать (Revit, SketchUp, AutoCAD): тогда коробка по размерам
const ORDER = ['glb', 'gltf', 'fbx', 'obj', 'dae', '3ds', 'ifc', 'gsm', 'stl', 'rfa', 'skp', 'max', 'dwg', 'rvt'];
export const PROXY = ['rfa', 'skp', 'dwg', 'max', 'rvt'];
const READ_INFO = { rfa: readRfa, rvt: readRfa, dwg: readDwg, skp: readSkp, max: readMax, mat: readMax };

// треугольники BIM-разбора → группа THREE (мм)
function meshFromGroups(groups) {
  const g = new THREE.Group();
  for (const x of groups) {
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(x.pos, 3));
    try { geo = toCreasedNormals(geo, Math.PI / 5); } catch (e) { geo.computeVertexNormals(); }
    const metal = x.color === '#3b3e44', fabric = x.color === '#8f8a96';
    const m = new THREE.MeshStandardMaterial({ color: x.color, roughness: fabric ? 0.95 : metal ? 0.45 : 0.65, metalness: metal ? 0.6 : 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = x.name;
    g.add(mesh);
  }
  return g;
}
// коробка-заместитель для форматов без читаемой формы (мм); спереди — картинка-превью из файла
const BOX_MAT = () => new THREE.MeshStandardMaterial({ color: '#d5d9df', roughness: 0.8, transparent: true, opacity: 0.85 });
export function proxyBox([w, h, d], tex = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(w / 2, h / 2, d / 2);
  const mats = [0, 1, 2, 3, 4, 5].map(BOX_MAT);
  if (tex) { tex.colorSpace = THREE.SRGBColorSpace; mats[4] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }); }
  const mesh = new THREE.Mesh(geo, mats);
  mesh.userData.proxy = true;
  return mesh;
}
// картинка (dataURL или Blob) → текстура; без браузера — null
async function picTexture(src) {
  try {
    if (!src || typeof Image === 'undefined') return null;
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    const img = new Image(); img.src = url; await img.decode();
    const t = new THREE.Texture(img); t.needsUpdate = true;
    return t;
  } catch (e) { return null; }
}
export const previewBlob = (p) => (p ? new Blob([p.bytes], { type: p.mime }) : null);
// сведения из файлов набора: название, производитель, размеры, картинка-превью (то, что можно прочитать честно)
async function bimInfo(flat) {
  const all = [];
  for (const ext of ['rfa', 'gsm', 'skp', 'max', 'dwg', 'rvt', 'mat']) {
    const files = flat.filter((f) => extOf(f.name) === ext).sort((a, b) => /3d/i.test(b.name) - /3d/i.test(a.name));
    for (const f of files) {
      try {
        const u8 = new Uint8Array(await f.blob.arrayBuffer());
        all.push(ext === 'gsm' ? { format: 'gsm', preview: readGsm(u8).preview } : READ_INFO[ext](u8));
      } catch (e) { /* этот файл не прочитался — берём сведения из других */ }
    }
  }
  const info = {};
  // название, производитель, размеры — из первого, где они есть (Revit-семейство самое подробное)
  for (const r of all) for (const k of ['name', 'maker', 'category', 'dims', 'materials', 'version', 'objects', 'textures']) if (!info[k] && r[k] && (!Array.isArray(r[k]) || r[k].length)) info[k] = r[k];
  // картинка — самая крупная
  const best = all.map((r) => r.preview).filter(Boolean).sort((a, b) => previewArea(b) - previewArea(a))[0];
  if (best) info.preview = best;
  info.formats = [...new Set(all.map((r) => r.format))];
  return info;
}
async function parseRaw(files, opt = {}) {
  const flat = await expandFiles(files);
  // из двух чертежей DWG (2D и 3D) берём 3D
  const pick = (e) => flat.filter((f) => extOf(f.name) === e).sort((a, b) => /3d/i.test(b.name) - /3d/i.test(a.name))[0];
  const main = ORDER.map(pick).find(Boolean);
  if (!main) throw new Error('В файлах нет модели (GLB, glTF, FBX, OBJ, DAE, 3DS, STL, IFC, GSM, RFA, RVT, SKP, MAX, DWG).');
  const mext = extOf(main.name);
  if (['ifc', 'gsm', ...PROXY].includes(mext)) {
    const info = await bimInfo(flat);
    let raw;
    if (mext === 'gsm') {
      const r = readGsm(new Uint8Array(await main.blob.arrayBuffer()));
      if (!r.groups.length) throw new Error(`в объекте ArchiCAD нет 3D-формы${Object.keys(r.skipped).length ? ` (не поддерживается: ${Object.keys(r.skipped).slice(0, 4).join(', ')})` : ''}`);
      raw = meshFromGroups(r.groups); info.format = 'gsm'; info.skipped = r.skipped;
    } else if (mext === 'ifc') {
      const r = readIfc(await main.blob.text());
      raw = meshFromGroups(r.groups); info.format = 'ifc'; info.skipped = r.skipped; if (r.name && !info.name) info.name = r.name;
    } else {
      const dims = opt.box || info.dims || guessDims(`${info.name || ''} ${main.name} ${info.category || ''}`) || [600, 600, 600];
      info.guessed = !opt.box && !info.dims;
      info.dims = dims; info.format = mext; info.proxy = true;
      raw = proxyBox(dims, await picTexture(previewBlob(info.preview)));
    }
    raw.userData.bim = info;
    return raw;
  }
  // текстуры и .bin рядом с моделью: ищем по имени файла без папок
  const urls = new Map();
  for (const f of flat) urls.set(baseName(f.name).toLowerCase(), URL.createObjectURL(f.blob));
  const mgr = new THREE.LoadingManager();
  mgr.setURLModifier((u) => (/^(blob|data):/.test(u) ? u : urls.get(baseName(decodeURIComponent(u)).toLowerCase()) || u));
  const ext = extOf(main.name), buf = () => main.blob.arrayBuffer(), txt = () => main.blob.text();
  const done = (p) => p.finally(() => setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 30000));
  return done((async () => {
    if (ext === 'glb' || ext === 'gltf') {
      const data = ext === 'glb' ? await buf() : await txt();
      const g = await new Promise((ok, no) => new GLTFLoader(mgr).parse(data, '', ok, no));
      return g.scene;
    }
    if (ext === 'fbx') return new FBXLoader(mgr).parse(await buf(), '');
    if (ext === 'obj') {
      const ol = new OBJLoader(mgr), mtl = flat.find((f) => extOf(f.name) === 'mtl');
      if (mtl) { const mats = new MTLLoader(mgr).parse(await mtl.blob.text(), ''); mats.preload(); ol.setMaterials(mats); }
      return ol.parse(await txt());
    }
    if (ext === 'dae') return new ColladaLoader(mgr).parse(await txt(), '').scene;
    if (ext === '3ds') return new TDSLoader(mgr).parse(await buf(), '');
    const geo = new STLLoader().parse(await buf());
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.5 }));
  })());
}

// Модель → группа в мм, угол коробки в (0,0,0). fix = { unit (мм за единицу файла, 0 — угадать), rx, ry (градусы) }
export function normalize(raw, fix = {}) {
  const turn = new THREE.Group();
  turn.add(raw);
  turn.rotation.set(((fix.rx || 0) * Math.PI) / 180, ((fix.ry || 0) * Math.PI) / 180, 0, 'YXZ');
  turn.updateMatrixWorld(true);
  const b0 = new THREE.Box3().setFromObject(turn), s0 = b0.getSize(new THREE.Vector3());
  const unit = fix.unit || guessUnit(Math.max(s0.x, s0.y, s0.z));
  const g = new THREE.Group();
  turn.position.set(-b0.min.x, -b0.min.y, -b0.min.z);
  g.add(turn); g.scale.setScalar(unit);
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    // старые форматы дают «блестящий пластик» — делаем материалы физическими, чтобы освещение было как у мебели
    const conv = (m) => (m && !m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial ? new THREE.MeshStandardMaterial({ color: m.color || '#cccccc', map: m.map || null, transparent: m.transparent, opacity: m.opacity ?? 1, roughness: 0.6, side: m.side }) : m);
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return { obj: g, unit, dims: [s0.x * unit, s0.y * unit, s0.z * unit] };
}

const cache = new Map(); // id записи + поправки → готовая группа (для 3D копируем clone())
export async function loadModel(entry) {
  const k = `${entry.id}|${entry.unit}|${entry.rx}|${entry.ry}|${entry.box || ''}`;
  // формы в файле нет — коробка по размерам с картинкой спереди, сам файл читать не нужно
  if (entry.proxy && !cache.has(k)) cache.set(k, picTexture(entry.thumb).then((t) => normalize(proxyBox(entry.box || entry.dims || [600, 600, 600], t), { ...entry, unit: 1 })));
  if (!cache.has(k)) cache.set(k, withBlobs(entry).then((f) => parseRaw(f, { box: entry.box })).then((raw) => normalize(raw, entry)));
  return cache.get(k);
}
// файлы записи с содержимым (из папки библиотеки читаются при первом обращении)
const withBlobs = async (e) => Promise.all(e.files.map(async (f) => ({ name: f.name, blob: await fileBlob(e, f) })));
// разбор файла: угадываем единицы и размеры. entry — запись или { files } с blob.
// info — сведения из BIM-файлов (название, производитель, превью, proxy: формы нет, только размеры)
export async function inspectModel(entry, fix = {}) {
  const raw = await parseRaw(await withBlobs(entry), { box: entry.box });
  const info = raw.userData.bim || null;
  return { ...normalize(raw, info?.proxy ? { ...fix, unit: 1 } : fix), info };
}

// Картинка-превью 3D-модели (вид 3/4), dataURL 256×256
let thumbR = null;
export function modelThumb(obj) {
  try {
    if (!thumbR) { thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbR.setSize(256, 256); thumbR.outputColorSpace = THREE.SRGBColorSpace; }
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#ffffff', '#8a8f99', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(-1, 2, 3); sc.add(sun);
    const o = obj.clone(); sc.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2 || 1;
    const cam = new THREE.PerspectiveCamera(30, 1, r / 100, r * 100);
    cam.position.copy(c).add(new THREE.Vector3(0.9, 0.6, 1.4).normalize().multiplyScalar(r / Math.sin((15 * Math.PI) / 180)));
    cam.lookAt(c);
    thumbR.render(sc, cam);
    return thumbR.domElement.toDataURL('image/png');
  } catch (e) { return ''; }
}

// Картинка (текстура) → превью и размер в пикселях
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
