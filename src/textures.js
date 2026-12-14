// Текстуры рисуются программой (без картинок и интернета): светлая карта, которую умножает цвет детали,
// плюс карта рельефа (поры, волокна) и карта блеска — для реалистичного режима.
// Все карты бесшовные: правый край продолжает левый, верх — низ, поэтому на большой детали нет «шва».
// Карта — это кусок материала известного размера в мм (TILE), так что рисунок везде одного масштаба.
import * as THREE from 'three';

const SIZE = 1024;
const cache = new Map();

// Бесшовный шум: решётка повторяется через (px, py) клеток.
function tnoise(seed) {
  const g = new Float32Array(1024 * 1024);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = s / 4294967296; }
  const at = (x, y, px, py) => g[((((y % py) + py) % py) & 1023) * 1024 + ((((x % px) + px) % px) & 1023)];
  return (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi, px, py), b = at(xi + 1, yi, px, py), c = at(xi, yi + 1, px, py), d = at(xi + 1, yi + 1, px, py);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// Шум в точке (x, y) ∈ [0,1)² с целыми частотами fx, fy — повторяется на краях.
const mk = (n) => (x, y, fx, fy) => n(x * fx, y * fy, fx, fy);
const fbm = (q, x, y, fx, fy, oct = 4) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { v += a * q(x, y, fx << i, fy << i); t += a; a /= 2; } return v / t; };
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Каждый рисовальщик: (x, y) → { c: светлота 0..1, h: высота 0..1 (поры ниже), r: шероховатость 0..1 }.
// Волокна дерева идут вдоль y (по длине детали).
const PAINTERS = {
  wood: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 4) * 1.4 + fbm(q, x, y, 8, 1, 2) * 0.35;
    const w = x * 7 + warp;
    const ring = Math.pow(Math.abs(Math.sin(w * Math.PI)), 6); // поздняя (тёмная) древесина
    const fib = q(x, y, 240, 6);
    const fine = fbm(q, x, y, 64, 3, 3);
    const c = 0.9 - 0.16 * ring - 0.06 * fib + 0.05 * (fine - 0.5) + 0.04 * (fbm(q, x, y, 2, 1, 3) - 0.5);
    return { c, h: 0.6 - 0.25 * ring - 0.2 * fib, r: 0.62 + 0.15 * ring };
  },
  oak: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 4) * 1.8;
    const w = x * 9 + warp;
    const ring = Math.pow(Math.abs(Math.sin(w * Math.PI)), 3);
    const pr = q(x, y, 420, 18), pore = smooth(0.74, 0.9, pr) * (0.5 + ring); // крупные поры вдоль волокон
    const ray = smooth(0.86, 0.95, q(x, y, 30, 90)) * 0.5;                    // «серебринки»
    const c = 0.88 - 0.14 * ring - 0.16 * pore + 0.05 * ray + 0.05 * (fbm(q, x, y, 48, 3, 3) - 0.5);
    return { c, h: 0.65 - 0.5 * pore - 0.12 * ring, r: 0.68 + 0.25 * pore };
  },
  concrete: (q) => (x, y) => {
    const v = fbm(q, x, y, 6, 6, 6), hole = smooth(0.9, 0.97, q(x, y, 90, 90));
    return { c: 0.68 + 0.32 * v - 0.22 * hole, h: 0.55 + 0.25 * v - 0.5 * hole, r: 0.93 };
  },
  marble: (q) => (x, y) => {
    const t = Math.sin((x * 3 + y * 2 + fbm(q, x, y, 4, 4, 6) * 4) * Math.PI * 2);
    const vein = Math.pow(1 - Math.abs(t), 10), vein2 = Math.pow(1 - Math.abs(Math.sin((x * 6 - y * 4 + fbm(q, x, y, 8, 8, 4) * 3) * Math.PI * 2)), 24);
    return { c: 0.97 - 0.28 * vein - 0.12 * vein2 - 0.04 * fbm(q, x, y, 16, 16, 3), h: 0.5, r: 0.2 + 0.1 * vein };
  },
  stone: (q) => (x, y) => {
    const v = fbm(q, x, y, 10, 10, 5), a = smooth(0.82, 0.9, q(x, y, 120, 120)), b = smooth(0.86, 0.94, q(x + 0.37, y, 110, 110));
    return { c: 0.66 + 0.2 * v + 0.16 * a - 0.18 * b, h: 0.5 + 0.2 * v, r: 0.8 - 0.3 * a };
  },
  linen: (q) => (x, y) => {
    const wx = Math.sin(x * Math.PI * 2 * 220), wy = Math.sin(y * Math.PI * 2 * 220);
    const slub = fbm(q, x, y, 40, 4, 3);
    return { c: 0.82 + 0.06 * wx + 0.06 * wy + 0.08 * (slub - 0.5), h: 0.5 + 0.2 * wx * wy, r: 0.95 };
  },
  metal: (q) => (x, y) => {
    const s = q(x, y, 4, 700), s2 = q(x, y, 13, 1000);
    return { c: 0.82 + 0.12 * s + 0.05 * s2, h: 0.5 + 0.15 * s, r: 0.28 + 0.15 * s };
  },
};
// Размер куска материала на карте, мм: [поперёк волокон, вдоль волокон].
export const TILE = {
  wood: [600, 2400], oak: [700, 2400], concrete: [1200, 1200], marble: [1600, 1600],
  stone: [900, 900], linen: [300, 300], metal: [600, 2400],
};
// Как блестит поверхность.
export const SURFACE = {
  none: { roughness: 0.75, metalness: 0 }, wood: { roughness: 0.7, metalness: 0 }, oak: { roughness: 0.75, metalness: 0 },
  concrete: { roughness: 0.95, metalness: 0 }, marble: { roughness: 0.25, metalness: 0 }, stone: { roughness: 0.85, metalness: 0 },
  linen: { roughness: 0.95, metalness: 0 }, metal: { roughness: 0.35, metalness: 0.75 }, gloss: { roughness: 0.12, metalness: 0 }, matte: { roughness: 1, metalness: 0 },
};
// сила рельефа по материалу
const BUMP = { wood: 0.35, oak: 0.9, concrete: 0.8, marble: 0.05, stone: 0.5, linen: 0.6, metal: 0.25 };

// Три холста одного рисунка: цвет, рельеф (карта нормалей), шероховатость.
function canvasesFor(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const N = SIZE, f = PAINTERS[kind](mk(tnoise(kind.length * 977 + kind.charCodeAt(0) * 31)));
  const C = new Float32Array(N * N), H = new Float32Array(N * N), Rg = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = f(x / N, y / N), i = y * N + x;
    C[i] = clamp(o.c); H[i] = clamp(o.h); Rg[i] = clamp(o.r);
  }
  const mkc = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const col = mkc(), nor = mkc(), rou = mkc();
  const ic = col.getContext('2d').createImageData(N, N), inr = nor.getContext('2d').createImageData(N, N), ir = rou.getContext('2d').createImageData(N, N);
  const k = (BUMP[kind] || 0.3) * 6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4;
    const hx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)];
    const hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    let nx = -hx * k, ny = hy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    ic.data[j] = ic.data[j + 1] = ic.data[j + 2] = C[i] * 255; ic.data[j + 3] = 255;
    inr.data[j] = (nx * 0.5 + 0.5) * 255; inr.data[j + 1] = (ny * 0.5 + 0.5) * 255; inr.data[j + 2] = (nz * 0.5 + 0.5) * 255; inr.data[j + 3] = 255;
    ir.data[j] = ir.data[j + 1] = ir.data[j + 2] = Rg[i] * 255; ir.data[j + 3] = 255;
  }
  col.getContext('2d').putImageData(ic, 0, 0); nor.getContext('2d').putImageData(inr, 0, 0); rou.getContext('2d').putImageData(ir, 0, 0);
  const r = { col, nor, rou };
  cache.set(kind, r);
  return r;
}

const texOf = (canvas, srgb) => {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const sets = new Map();
// Картинки из библиотеки («Загрузки» → «Из сети»): ключ 'lib:<id>' → { img, tile [мм поперёк, мм вдоль], name }
const libTex = new Map();
export function registerLibTexture(key, o) { libTex.set(key, o); sets.delete(key); }
export function forgetLibTexture(key) { libTex.delete(key); sets.delete(key); }
function libSet(key) {
  const o = libTex.get(key);
  if (!o) return null;
  const t = new THREE.Texture(o.img);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true;
  return { map: t, normalMap: null, roughnessMap: null, bump: 0, tile: o.tile || [600, 600] };
}
// Общий набор карт материала (один на всё изделие). UV деталей задаются в долях TILE — см. boxUV.
export function texSet(kind) {
  if (/^lib:/.test(kind || '')) { if (!sets.has(kind)) { const r = libSet(kind); if (!r) return null; sets.set(kind, r); } return sets.get(kind); }
  if (!PAINTERS[kind]) return null;
  if (!sets.has(kind)) {
    const c = canvasesFor(kind);
    sets.set(kind, { map: texOf(c.col, true), normalMap: texOf(c.nor, false), roughnessMap: texOf(c.rou, false), bump: BUMP[kind] || 0.3, tile: TILE[kind] || [600, 600] });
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
  const lib = /^lib:/.test(kind || '') ? texSet(kind) : null;
  if (!PAINTERS[kind] && !lib) return null;
  const tex = lib ? lib.map.clone() : texOf(canvasesFor(kind).col, true);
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
      const f = PAINTERS[kind](mk(tnoise(kind.length * 977 + kind.charCodeAt(0) * 31))), [tu, tv] = TILE[kind] || [600, 600];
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
