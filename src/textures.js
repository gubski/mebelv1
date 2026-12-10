// Текстуры рисуются программой (без картинок и интернета): светлая карта, которую умножает цвет детали.
import * as THREE from 'three';

const SIZE = 512;
const cache = new Map();

// Простой шум со своим зерном, чтобы текстура была одинаковой при каждом запуске.
function noise2(seed) {
  const g = new Float32Array(256 * 256);
  let s = seed;
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = s / 4294967296; }
  const at = (x, y) => g[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
const fbm = (n, x, y, oct = 4) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { v += a * n(x * f, y * f); a /= 2; f *= 2; } return v; };

// Яркость 0..1 для точки (x, y) в долях; волокна дерева идут вдоль v (вертикально).
const PAINTERS = {
  wood: (n) => (x, y) => { const w = fbm(n, x * 3, y * 0.4) * 6 + x * 22; const ring = Math.abs(Math.sin(w * Math.PI)); return 0.86 + 0.1 * ring ** 3 + 0.05 * fbm(n, x * 60, y * 4, 2); },
  oak: (n) => (x, y) => { const w = fbm(n, x * 4, y * 0.5) * 8 + x * 14; const ring = Math.abs(Math.sin(w * Math.PI)); const pore = n(x * 300, y * 12) > 0.82 ? -0.12 : 0; return 0.84 + 0.12 * ring ** 2 + pore * 0.7 + 0.05 * fbm(n, x * 40, y * 3, 2); },
  concrete: (n) => (x, y) => { const v = fbm(n, x * 8, y * 8, 5); const hole = n(x * 90, y * 90) > 0.93 ? -0.18 : 0; return 0.72 + 0.3 * v + hole; },
  marble: (n) => (x, y) => { const t = Math.sin((x * 6 + y * 3 + fbm(n, x * 5, y * 5, 5) * 5) * Math.PI); return 0.98 - 0.22 * (1 - Math.abs(t)) ** 8 - 0.03 * fbm(n, x * 20, y * 20, 3); },
  stone: (n) => (x, y) => 0.68 + 0.18 * fbm(n, x * 14, y * 14, 5) + (n(x * 160, y * 160) > 0.85 ? 0.14 : 0) - (n(x * 140 + 7, y * 140) > 0.9 ? 0.16 : 0),
  linen: (n) => (x, y) => 0.82 + 0.07 * Math.sin(x * SIZE * 1.2) + 0.07 * Math.sin(y * SIZE * 1.2) + 0.06 * fbm(n, x * 30, y * 3, 2),
  metal: (n) => (x, y) => 0.8 + 0.14 * n(x * 2, y * 400) + 0.04 * n(x * 9, y * 900),
};
// Как блестит поверхность.
export const SURFACE = {
  none: { roughness: 0.75, metalness: 0 }, wood: { roughness: 0.7, metalness: 0 }, oak: { roughness: 0.75, metalness: 0 },
  concrete: { roughness: 0.95, metalness: 0 }, marble: { roughness: 0.25, metalness: 0 }, stone: { roughness: 0.85, metalness: 0 },
  linen: { roughness: 0.95, metalness: 0 }, metal: { roughness: 0.35, metalness: 0.75 }, gloss: { roughness: 0.12, metalness: 0 }, matte: { roughness: 1, metalness: 0 },
};

function canvasFor(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d'), img = g.createImageData(SIZE, SIZE);
  const f = PAINTERS[kind](noise2(kind.length * 977 + kind.charCodeAt(0)));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = Math.max(0, Math.min(1, f(x / SIZE, y / SIZE))) * 255, i = (y * SIZE + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Карта для детали: размер детали в мм (u, v), волокна вдоль длинной стороны.
export function textureFor(kind, uMm = 600, vMm = 600) {
  if (!PAINTERS[kind]) return null;
  if (!cache.has(kind)) cache.set(kind, canvasFor(kind));
  const tex = new THREE.CanvasTexture(cache.get(kind));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.center.set(0.5, 0.5);
  const along = Math.max(uMm, vMm), across = Math.min(uMm, vMm);
  tex.repeat.set(Math.max(0.3, across / 700), Math.max(0.3, along / 1400));
  if (uMm > vMm) tex.rotation = Math.PI / 2;
  return tex;
}

// Небольшой образец текстуры для кнопок выбора (dataURL).
export function swatchUrl(kind, color = '#c8a27a') {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 48, 48);
  if (PAINTERS[kind]) {
    if (!cache.has(kind)) cache.set(kind, canvasFor(kind));
    g.globalCompositeOperation = 'multiply';
    g.drawImage(cache.get(kind), 0, 0, 160, 160, 0, 0, 48, 48);
  }
  if (kind === 'gloss') { const gr = g.createLinearGradient(0, 0, 48, 48); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); }
  return c.toDataURL();
}
