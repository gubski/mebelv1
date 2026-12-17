// Модели из пакетов (glTF/.glb): загрузка по адресу из пакета, один образец на модель, в сцену — копии.
// Пакеты приходят от настольной программы (window.desktop.assets); в браузере пакетов нет.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetById, acceptPacks, PACK } from './packs.js';
import { lang } from './i18n.js';

const loader = new GLTFLoader();
const ready = new Map(); // id → { scene, min, size } (в метрах, как в файле)
const pending = new Map(); // id → Promise

export const modelNow = (id) => ready.get(id) || null;
export function loadModel(id) {
  if (ready.has(id)) return Promise.resolve(ready.get(id));
  if (pending.has(id)) return pending.get(id);
  const e = assetById(id);
  if (!e?.fileUrl) return Promise.resolve(null);
  const p = loader.loadAsync(e.fileUrl).then((g) => {
    const scene = g.scene;
    scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    scene.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(scene), size = b.getSize(new THREE.Vector3());
    const t = { scene, min: b.min.clone(), size: new THREE.Vector3(Math.max(size.x, 1e-4), Math.max(size.y, 1e-4), Math.max(size.z, 1e-4)) };
    ready.set(id, t);
    return t;
  }).catch((err) => { console.warn('модель не загрузилась', id, err); return null; }).finally(() => pending.delete(id));
  pending.set(id, p);
  return p;
}

// копия модели, вписанная в коробку W×H×D (мм) с центром по x/z в 0 и низом на y = 0; S — мм → единицы сцены
export function placeModel(t, W, H, D, S) {
  const o = t.scene.clone(true);
  const sx = (W * S) / t.size.x, sy = (H * S) / t.size.y, sz = (D * S) / t.size.z;
  o.scale.set(sx, sy, sz);
  o.position.set(-(t.min.x + t.size.x / 2) * sx, -t.min.y * sy, -(t.min.z + t.size.z / 2) * sz);
  return o;
}

// загрузить пакеты (настольная программа); fresh — перечитать папку «Пакеты»
export async function loadPacks(fresh = false) {
  const api = typeof window !== 'undefined' ? window.desktop?.assets : null;
  if (!api) return acceptPacks([]);
  try { return acceptPacks(await api.packs(fresh), { en: lang === 'en' }); } catch { return acceptPacks([]); }
}
export const packsAvailable = () => PACK.list.length > 0;
