// Сборка базового пакета моделей и материалов (CC0) для настольной программы.
//   node scripts/assets/build-pack.mjs [папка-результата]   (по умолчанию desktop/assets-pack)
// Скачанное кладётся в .cache/assets, повторный запуск берёт оттуда. Результат: pack.json + models/ materials/ hdri/ thumbs/.
// Нужна сеть: api.polyhaven.com, dl.polyhaven.org, cdn.polyhaven.com, ambientcg.com (+ acg-download.struffelproductions.com).
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, statSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MODELS, PH_MATERIALS, ACG, HDRIS } from './manifest.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(process.argv[2] || join(ROOT, 'desktop/assets-pack'));
const CACHE = join(ROOT, '.cache/assets');
const PACK_VERSION = 1;
const only = (process.env.PACK_ONLY || '').split(',').filter(Boolean); // для проверки: PACK_ONLY=models,materials,hdri
const want = (k) => !only.length || only.includes(k);
const LIMIT = +process.env.PACK_LIMIT || 0; // для проверки: сколько штук каждого вида

for (const d of ['models', 'materials', 'hdri', 'thumbs']) mkdirSync(join(OUT, d), { recursive: true });
mkdirSync(CACHE, { recursive: true });

// скачать через curl (сам учитывает прокси); кэш по имени файла
function get(url, name) {
  const f = join(CACHE, name);
  if (existsSync(f) && statSync(f).size > 0) return f;
  mkdirSync(dirname(f), { recursive: true });
  for (let i = 0; i < 4; i++) {
    try { execFileSync('curl', ['-sSfL', '--retry', '3', '-o', f, url], { stdio: ['ignore', 'ignore', 'pipe'] }); return f; }
    catch (e) { if (i === 3) throw new Error(`не скачалось ${url}: ${e.stderr || e.message}`); }
  }
  return f;
}
const json = (url, name) => JSON.parse(readFileSync(get(url, name), 'utf8'));
const lim = (a) => (LIMIT ? a.slice(0, LIMIT) : a);
const items = [];
const log = (...a) => console.log(...a);

// ---------- модели (Poly Haven, glTF 1k → один .glb) ----------
async function models() {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  for (const [id, name, cat, place] of lim(MODELS)) {
    const info = json(`https://api.polyhaven.com/info/${id}`, `ph/${id}.info.json`);
    const files = json(`https://api.polyhaven.com/files/${id}`, `ph/${id}.files.json`);
    const g = files.gltf?.['1k']?.gltf;
    if (!g) { log('нет glTF 1k:', id); continue; }
    const main = get(g.url, `ph/${id}/${id}.gltf`);
    for (const [rel, f] of Object.entries(g.include || {})) get(f.url, `ph/${id}/${rel}`);
    const out = join(OUT, 'models', `${id}.glb`);
    if (!existsSync(out)) {
      const doc = await io.read(main);
      writeFileSync(out, await io.writeBinary(doc));
    }
    const th = join(OUT, 'thumbs', `${id}.webp`);
    if (!existsSync(th)) await sharp(get(`https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256`, `ph/${id}.thumb.png`)).resize(160, 160, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82 }).toFile(th);
    const [W, D, H] = (info.dimensions || [600, 600, 600]).map((v) => Math.round(v));
    items.push({ id: `ph:${id}`, kind: 'model', name, en: info.name, cat, place, dims: [W, H, D], file: `models/${id}.glb`, thumb: `thumbs/${id}.webp`, author: Object.keys(info.authors || {}).join(', '), source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
    log('модель', id, `${(statSync(out).size / 1048576).toFixed(1)} МБ`);
  }
}

// карты материала: цвет 2K, нормали и шероховатость 1K (JPEG); миниатюра из цвета
async function saveMaps(key, src) {
  const dir = join(OUT, 'materials', key);
  mkdirSync(dir, { recursive: true });
  const maps = {};
  const put = async (k, file, size, q) => {
    if (!file) return;
    const out = join(dir, `${k}.jpg`);
    if (!existsSync(out)) await sharp(file).resize(size, size, { fit: 'cover' }).jpeg({ quality: q, mozjpeg: true }).toFile(out);
    maps[k] = `materials/${key}/${k}.jpg`;
  };
  await put('color', src.color, 2048, 84);
  await put('normal', src.normal, 1024, 88);
  await put('rough', src.rough, 1024, 85);
  await put('metal', src.metal, 1024, 85);
  const th = join(OUT, 'thumbs', `${key}.webp`);
  if (!existsSync(th)) await sharp(src.color).resize(160, 160, { fit: 'cover' }).webp({ quality: 80 }).toFile(th);
  return maps;
}

// ---------- материалы Poly Haven ----------
async function phMaterials() {
  for (const [id, name, cat] of lim(PH_MATERIALS)) {
    const info = json(`https://api.polyhaven.com/info/${id}`, `ph/${id}.info.json`);
    const f = json(`https://api.polyhaven.com/files/${id}`, `ph/${id}.files.json`);
    const pick = (k, r) => f[k]?.[r]?.jpg?.url || f[k]?.['1k']?.jpg?.url;
    if (!pick('Diffuse', '2k')) { log('нет цвета:', id); continue; }
    const src = {
      color: get(pick('Diffuse', '2k'), `ph/${id}/color.jpg`),
      normal: pick('nor_gl', '1k') && get(pick('nor_gl', '1k'), `ph/${id}/normal.jpg`),
      rough: pick('Rough', '1k') && get(pick('Rough', '1k'), `ph/${id}/rough.jpg`),
    };
    const key = `ph_${id}`;
    const maps = await saveMaps(key, src);
    const [tw, th] = (info.dimensions || [1000, 1000]).map((v) => Math.round(v));
    items.push({ id: `ph:${id}`, kind: 'material', name, en: info.name, cat, maps, tile: [tw, th], thumb: `thumbs/${key}.webp`, author: Object.keys(info.authors || {}).join(', '), source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
    log('материал', id);
  }
}

// ---------- материалы ambientCG ----------
async function acgMaterials() {
  const seen = new Set();
  for (const g of ACG) {
    const d = json(`https://ambientcg.com/api/v2/full_json?type=Material&limit=60&q=${g.q}&sort=popular`, `acg/q_${g.q}.json`);
    const list = d.foundAssets.filter((a) => !seen.has(a.assetId) && (!g.id || g.id.test(a.assetId)) && !/Substance|Decal/i.test(a.assetId));
    for (const a of lim(list.slice(0, g.n))) {
      const id = a.assetId;
      seen.add(id);
      const zf = get(`https://ambientcg.com/get?file=${id}_2K-JPG.zip`, `acg/${id}_2K-JPG.zip`);
      const z = unzipSync(new Uint8Array(readFileSync(zf)));
      const dir = join(CACHE, 'acg', id);
      mkdirSync(dir, { recursive: true });
      const take = (re) => {
        const n = Object.keys(z).find((k) => re.test(k));
        if (!n) return null;
        const f = join(dir, n.replace(/[\\/]/g, '_'));
        if (!existsSync(f)) writeFileSync(f, z[n]);
        return f;
      };
      const src = { color: take(/_Color\.jpg$/i), normal: take(/_NormalGL\.jpg$/i), rough: take(/_Roughness\.jpg$/i), metal: take(/_Metalness\.jpg$/i) };
      if (!src.color) { log('нет цвета:', id); continue; }
      const key = `acg_${id}`;
      const maps = await saveMaps(key, src);
      const num = (id.match(/\d+\w*$/) || [''])[0];
      items.push({ id: `acg:${id}`, kind: 'material', name: `${g.ru} ${num}`.trim(), en: a.displayName || id, cat: g.cat, maps, tile: [g.tile, g.tile], thumb: `thumbs/${key}.webp`, author: 'ambientCG', source: `https://ambientcg.com/a/${id}`, license: 'CC0' });
      log('материал', id);
    }
  }
}

// ---------- HDRI (свет окружения) ----------
async function hdris() {
  for (const [id, name] of lim(HDRIS)) {
    const f = json(`https://api.polyhaven.com/files/${id}`, `ph/${id}.files.json`);
    const url = f.hdri?.['1k']?.hdr?.url;
    if (!url) continue;
    const out = join(OUT, 'hdri', `${id}.hdr`);
    if (!existsSync(out)) writeFileSync(out, readFileSync(get(url, `ph/${id}_1k.hdr`)));
    const th = join(OUT, 'thumbs', `${id}.webp`);
    if (!existsSync(th)) await sharp(get(`https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=128`, `ph/${id}.thumb.png`)).resize(160, 80, { fit: 'cover' }).webp({ quality: 80 }).toFile(th);
    items.push({ id: `ph:${id}`, kind: 'hdri', name, en: id, cat: 'Освещение', file: `hdri/${id}.hdr`, thumb: `thumbs/${id}.webp`, source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
    log('HDRI', id);
  }
}

if (want('models')) await models();
if (want('materials')) { await phMaterials(); await acgMaterials(); }
if (want('hdri')) await hdris();

const pack = { format: 'mebel3d-pack', id: 'cc0-base', version: PACK_VERSION, name: 'Базовый пакет (CC0)', en: 'Base pack (CC0)', made: new Date().toISOString().slice(0, 10), license: 'CC0 1.0 — Poly Haven, ambientCG', items };
writeFileSync(join(OUT, 'pack.json'), JSON.stringify(pack, null, 1));
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
const mb = Math.round(size(OUT) / 1048576);
log(`Готово: ${items.length} шт., ${mb} МБ → ${OUT}`);
if (process.env.PACK_CLEAN) rmSync(CACHE, { recursive: true, force: true });
