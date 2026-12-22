// Рисование текстур по формулам — без картинок, интернета и окна браузера (работает и в фоновом потоке).
// Все карты бесшовные: правый край продолжает левый, верх — низ. Кусок материала на карте имеет
// настоящий размер в мм (TILE), поэтому рисунок везде одного масштаба.
export const TEXVER = 4; // меняется, когда меняются формулы (старые сохранённые карты тогда не берутся)

// Бесшовный шум: решётка повторяется через (px, py) клеток.
export function tnoise(seed) {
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
export const mk = (n) => (x, y, fx, fy) => n(x * fx, y * fy, fx, fy);
const fbm = (q, x, y, fx, fy, oct = 4) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { v += a * q(x, y, fx << i, fy << i); t += a; a /= 2; } return v / t; };
export const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { let h = Math.imul(n + 0x9e3779b9, 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const fr = (v) => v - Math.floor(v);

// Каждый рисовальщик: (x, y) → { c: светлота 0..1 (умножается на цвет детали), h: высота 0..1 (поры ниже),
// r: шероховатость 0..1 }. Волокна дерева идут вдоль y (по длине детали).
export const PAINTERS = {
  wood: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 4) * 1.4 + fbm(q, x, y, 8, 1, 2) * 0.35;
    const ring = Math.pow(Math.abs(Math.sin((x * 7 + warp) * Math.PI)), 6); // поздняя (тёмная) древесина
    const fib = q(x, y, 240, 6), fine = fbm(q, x, y, 64, 3, 3);
    const c = 0.9 - 0.16 * ring - 0.06 * fib + 0.05 * (fine - 0.5) + 0.04 * (fbm(q, x, y, 2, 1, 3) - 0.5);
    return { c, h: 0.6 - 0.25 * ring - 0.2 * fib, r: 0.62 + 0.15 * ring };
  },
  oak: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 4) * 1.8;
    const ring = Math.pow(Math.abs(Math.sin((x * 9 + warp) * Math.PI)), 3);
    const pore = smooth(0.74, 0.9, q(x, y, 420, 18)) * (0.5 + ring); // крупные поры вдоль волокон
    const ray = smooth(0.86, 0.95, q(x, y, 30, 90)) * 0.5;            // «серебринки»
    const c = 0.88 - 0.14 * ring - 0.16 * pore + 0.05 * ray + 0.05 * (fbm(q, x, y, 48, 3, 3) - 0.5);
    return { c, h: 0.65 - 0.5 * pore - 0.12 * ring, r: 0.68 + 0.25 * pore };
  },
  // орех: прямые волокна с «соборным» рисунком, длинные тёмные прожилки, мелкие поры
  walnut: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 4) * 2.4 + fbm(q, x, y, 6, 2, 3) * 0.6;
    const ring = Math.pow(Math.abs(Math.sin((x * 7 + warp) * Math.PI)), 14); // узкие тёмные линии, не полосы
    const band = fbm(q, x + warp * 0.05, y, 5, 1, 4);                         // неровные светлые и тёмные зоны
    const streak = fbm(q, x, y, 40, 2, 3), pore = smooth(0.78, 0.92, q(x, y, 380, 14));
    const c = 0.9 - 0.14 * ring - 0.34 * (band - 0.5) - 0.1 * (streak - 0.5) - 0.1 * pore;
    return { c, h: 0.62 - 0.32 * pore - 0.03 * ring, r: 0.6 + 0.2 * pore }; // рельеф — поры, а не волны
  },
  // венге: частые ровные тёмные и светлые полосы
  wenge: (q) => (x, y) => {
    const warp = fbm(q, x, y, 2, 1, 3) * 2;
    const band = Math.pow(Math.abs(Math.sin((x * 40 + warp) * Math.PI)), 2);
    const v = fbm(q, x, y, 30, 2, 3), pore = smooth(0.8, 0.93, q(x, y, 500, 20));
    const c = 0.98 - 0.4 * band * (0.6 + 0.8 * v) - 0.1 * pore;
    return { c, h: 0.6 - 0.08 * band - 0.35 * pore, r: 0.6 + 0.2 * pore };
  },
  // ЛДСП «гладкая»: едва заметная структура плиты — чтобы цвет не выглядел пластиковой заливкой
  board: (q) => (x, y) => {
    const v = fbm(q, x, y, 40, 40, 4), g = q(x, y, 512, 512);
    return { c: 0.975 + 0.035 * (v - 0.5) + 0.01 * (g - 0.5), h: 0.5 + 0.35 * (g - 0.5) + 0.25 * (v - 0.5), r: 0.7 + 0.1 * (v - 0.5) };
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
  // паркетная доска: 5 досок поперёк, у каждой свой кусок дуба, свой оттенок и свой стык по длине
  parquet: (q) => {
    const oak = PAINTERS.oak(q), n = 5;
    return (x, y) => {
      const col = Math.min(n - 1, Math.floor(x * n)), fx = x * n - col;
      const off = hash(col * 13 + 5), yy = fr(y + off), id = col * 2 + (y + off >= 1 ? 1 : 0);
      const o = oak(fr(hash(id) + fx / n), fr(yy * 0.5 + hash(id + 99)));
      const k = 0.9 + 0.16 * hash(id + 7);
      const joint = fx < 0.005 || fx > 0.995 || yy < 0.0006 || yy > 0.9994;
      return joint ? { c: o.c * k * 0.55, h: 0, r: 0.95 } : { c: o.c * k, h: o.h, r: o.r };
    };
  },
  // плитка 600×600 (кусок — 2×2 плитки): у каждой свой камень и оттенок, между ними шов
  tiles: (q) => {
    const st = PAINTERS.stone(q);
    return (x, y) => {
      const cx = Math.min(1, Math.floor(x * 2)), cy = Math.min(1, Math.floor(y * 2)), fx = x * 2 - cx, fy = y * 2 - cy, id = cx + cy * 2;
      const o = st(fr(fx * 0.5 + hash(id) * 0.5), fr(fy * 0.5 + hash(id + 3) * 0.5)), k = 0.95 + 0.08 * hash(id + 11);
      const joint = fx < 0.002 || fx > 0.998 || fy < 0.002 || fy > 0.998;
      return joint ? { c: 0.6, h: 0, r: 0.95 } : { c: o.c * k, h: 0.6 + 0.2 * (o.h - 0.5), r: Math.min(0.9, o.r) };
    };
  },
  // штукатурка, окрашенная матовой краской
  plaster: (q) => (x, y) => {
    const v = fbm(q, x, y, 8, 8, 5), f = fbm(q, x, y, 64, 64, 3);
    return { c: 0.965 + 0.05 * (v - 0.5) + 0.02 * (f - 0.5), h: 0.5 + 0.3 * (v - 0.5) + 0.3 * (f - 0.5), r: 0.95 };
  },
};
// Размер куска материала на карте, мм: [поперёк волокон, вдоль волокон].
export const TILE = {
  wood: [600, 2400], oak: [700, 2400], walnut: [700, 2400], wenge: [600, 2400], board: [500, 500],
  concrete: [1200, 1200], marble: [1600, 1600], stone: [900, 900], linen: [300, 300], metal: [600, 2400],
  parquet: [950, 1900], plaster: [1500, 1500], tiles: [1200, 1200],
};
// сила рельефа по материалу
export const BUMP = { wood: 0.35, oak: 0.9, walnut: 0.35, wenge: 0.45, board: 0.12, concrete: 0.8, marble: 0.05, stone: 0.5, linen: 0.6, metal: 0.25, parquet: 0.7, plaster: 0.25, tiles: 0.5 };

export const painterOf = (kind) => (PAINTERS[kind] ? PAINTERS[kind](mk(tnoise(kind.length * 977 + kind.charCodeAt(0) * 31))) : null);

// Три карты одного рисунка (RGBA): цвет (серый, умножается на цвет детали) и рельеф — N×N точек,
// шероховатость — Nr×Nr (её мелкие детали не видны, хватает меньшей карты).
export function genMaps(kind, N = 1024, Nr = N) {
  const f = painterOf(kind);
  if (!f) return null;
  const C = new Float32Array(N * N), H = new Float32Array(N * N), Rg = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = f(x / N, y / N), i = y * N + x;
    C[i] = clamp(o.c); H[i] = clamp(o.h); Rg[i] = clamp(o.r);
  }
  const col = new Uint8ClampedArray(N * N * 4), nor = new Uint8ClampedArray(N * N * 4), rou = new Uint8ClampedArray(Nr * Nr * 4);
  // рельеф пересчитывается в наклон на мм: при большей карте соседние точки ближе, наклон тот же
  const k = (BUMP[kind] || 0.3) * 6 * (N / 1024);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4;
    const hx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)];
    const hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    let nx = -hx * k, ny = hy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    col[j] = col[j + 1] = col[j + 2] = C[i] * 255; col[j + 3] = 255;
    nor[j] = (nx * 0.5 + 0.5) * 255; nor[j + 1] = (ny * 0.5 + 0.5) * 255; nor[j + 2] = (nz * 0.5 + 0.5) * 255; nor[j + 3] = 255;
  }
  const s = N / Nr;
  for (let y = 0; y < Nr; y++) for (let x = 0; x < Nr; x++) {
    let v = 0;
    for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) v += Rg[(y * s + b) * N + x * s + a];
    const j = (y * Nr + x) * 4;
    rou[j] = rou[j + 1] = rou[j + 2] = (v / (s * s)) * 255; rou[j + 3] = 255;
  }
  return { N, Nr, col, nor, rou };
}
