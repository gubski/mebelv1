// Пакеты моделей и материалов (без three.js — проверяется тестами).
// Пакет: { format:'mebel3d-pack', id, name, base (адрес файлов), items:[{ id, kind 'model'|'material'|'hdri', name, en, cat,
//   place?, dims? [W,H,D] мм, file?, maps? {color, normal, rough, metal}, tile? [мм, мм], thumb, source, license }] }
// Модели ставятся в помещение элементом { asset: id }, материалы — отделкой «#ffffff|pk:<id>».

export const PK = /^pk:/;
export const PACK = { items: new Map(), list: [], packs: [] };

// принять пакеты (от настольной программы): ключи, адреса файлов, только понятные записи
// opt.en — английские названия (программа на английском)
export function acceptPacks(packs, opt = {}) {
  PACK.items.clear(); PACK.list = []; PACK.packs = [];
  for (const p of packs || []) {
    if (p?.format !== 'mebel3d-pack' || !Array.isArray(p.items)) continue;
    const base = String(p.base || '');
    PACK.packs.push({ id: p.id, name: p.name, en: p.en, license: p.license, count: p.items.length });
    for (const it of p.items) {
      if (!it || !it.id || !['model', 'material', 'hdri'].includes(it.kind)) continue;
      const url = (rel) => (rel ? base + String(rel).split('/').map(encodeURIComponent).join('/') : null);
      const e = { ...it, name: (opt.en && it.en) || it.name || it.id, pack: p.id, thumbUrl: url(it.thumb), fileUrl: url(it.file), mapUrls: it.maps ? Object.fromEntries(Object.entries(it.maps).map(([k, v]) => [k, url(v)])) : null };
      if (it.kind === 'model') {
        const d = (it.dims || []).map((v) => Math.max(10, Math.round(+v || 0)));
        e.dims = d.length === 3 ? d : [600, 600, 600];
        e.place = ['floor', 'wall', 'ceiling', 'top'].includes(it.place) ? it.place : 'floor';
      }
      if (it.kind === 'material') e.tile = (it.tile || [1000, 1000]).map((v) => Math.max(50, +v || 1000));
      if (PACK.items.has(e.id)) continue;
      PACK.items.set(e.id, e);
      PACK.list.push(e);
    }
  }
  return PACK;
}
export const assetById = (id) => PACK.items.get(id) || null;
export const packModels = () => PACK.list.filter((e) => e.kind === 'model');
export const packMaterials = () => PACK.list.filter((e) => e.kind === 'material');
export const packHdris = () => PACK.list.filter((e) => e.kind === 'hdri');
// группы по категориям, в порядке первого появления
export function byCat(list) {
  const g = new Map();
  for (const e of list) { if (!g.has(e.cat)) g.set(e.cat, []); g.get(e.cat).push(e); }
  return [...g];
}
// ключ текстуры материала пакета
export const texKey = (e) => `pk:${e.id}`;
export const matOfKey = (k) => (PK.test(k || '') ? assetById(String(k).slice(3)) : null);

// строка каталога помещения для модели: где стоит и на какой высоте
export function assetRow(e) {
  const [W, H, D] = e.dims;
  return { asset: e.id, name: e.name, W, H, D, place: e.place, level: e.place === 'wall' ? 'wall' : 'free' };
}
// высота установки (мм от пола): люстра — под потолком, на столешницу — 910, на стену — 1500 по центру
export function assetY(place, H, roomH) {
  if (place === 'ceiling') return Math.max(0, roomH - H);
  if (place === 'top') return 910;
  if (place === 'wall') return Math.max(0, Math.round(1500 - H / 2));
  return 0;
}
