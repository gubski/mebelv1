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
import { extOf, baseName, guessUnit, fileBlob } from './library.js';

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
const ORDER = ['glb', 'gltf', 'fbx', 'obj', 'dae', '3ds', 'stl'];

// Разобрать модель «как есть» (в единицах файла). Возвращает THREE.Object3D.
async function parseRaw(files) {
  const flat = await expandFiles(files);
  const main = ORDER.map((e) => flat.find((f) => extOf(f.name) === e)).find(Boolean);
  if (!main) throw new Error('В файлах нет модели (GLB, glTF, FBX, OBJ, DAE, 3DS, STL).');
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
  const k = `${entry.id}|${entry.unit}|${entry.rx}|${entry.ry}`;
  if (!cache.has(k)) cache.set(k, withBlobs(entry).then(parseRaw).then((raw) => normalize(raw, entry)));
  return cache.get(k);
}
// файлы записи с содержимым (из папки библиотеки читаются при первом обращении)
const withBlobs = async (e) => Promise.all(e.files.map(async (f) => ({ name: f.name, blob: await fileBlob(e, f) })));
// разбор файла: угадываем единицы и размеры. entry — запись или { files } с blob.
export async function inspectModel(entry, fix = {}) { return normalize(await parseRaw(await withBlobs(entry)), fix); }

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
