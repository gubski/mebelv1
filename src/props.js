// Декор помещения — только для картинки (в спецификацию, раскрой и стоимость не попадает):
// на столешнице чайник, фрукты, банки, растение; книги и посуда на открытых полках и за стеклом;
// подушки на кровати и диване; большое растение в свободном углу.
// Всё в мм. Примитивы: box {p:[x,y,z] нижний-левый-задний угол, s:[w,h,d]}, cyl {p:[cx,y0,cz], r, h, r2?},
// sph {p:[cx,cy,cz], r}; c — цвет, m — материал matte|steel|glass|leaf|ceramic|fabric|wood.
// roomProps(R, b) → { items: [{ id, prims }] — в координатах модуля (как его детали), room: prims в координатах комнаты }.

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rnd = (seed) => { let x = seed || 1; return () => ((x = Math.imul(x ^ (x >>> 15), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909)) >>> 0) / 4294967296; };

const BOOK = ['#7a2e2e', '#2f4a6b', '#c9b78f', '#3d5a40', '#e8e2d4', '#8a6a3c', '#4b4b55', '#b5543a', '#d8cdb5'];
const DISH = ['#f4f2ee', '#e9e4da', '#cfd8dc'];

// --- предметы (x, z — центр; y — опора) ---
function kettle(x, y, z) {
  return [
    { t: 'cyl', p: [x, y, z], r: 80, r2: 70, h: 190, c: '#d9dcdf', m: 'steel' },
    { t: 'cyl', p: [x, y + 190, z], r: 40, h: 22, c: '#2a2b2e', m: 'matte' },
    { t: 'box', p: [x + 70, y + 60, z - 10], s: [30, 110, 20], c: '#2a2b2e', m: 'matte' },
  ];
}
function bowl(x, y, z) {
  return [
    { t: 'cyl', p: [x, y, z], r: 75, r2: 130, h: 60, c: '#f4f2ee', m: 'ceramic' },
    { t: 'sph', p: [x - 45, y + 70, z], r: 42, c: '#e2892b', m: 'matte' },
    { t: 'sph', p: [x + 40, y + 68, z + 25], r: 40, c: '#9bbb3c', m: 'matte' },
    { t: 'sph', p: [x + 10, y + 72, z - 45], r: 40, c: '#c8352c', m: 'matte' },
  ];
}
function jars(x, y, z) {
  return [[-90, 150], [0, 190], [90, 130]].map(([dx, h]) => ({ t: 'cyl', p: [x + dx, y, z], r: 42, h, c: '#e8efe9', m: 'glass' }))
    .concat([[-90, 150], [0, 190], [90, 130]].map(([dx, h]) => ({ t: 'cyl', p: [x + dx, y + h, z], r: 38, h: 18, c: '#b8946a', m: 'wood' })));
}
function board(x, y, z) {
  return [
    { t: 'box', p: [x - 190, y, z - 130], s: [380, 16, 260], c: '#c49a6c', m: 'wood' },
    { t: 'cyl', p: [x + 230, y, z - 40], r: 55, h: 110, c: '#f1ede6', m: 'ceramic' },
  ];
}
function smallPlant(x, y, z) {
  return [
    { t: 'cyl', p: [x, y, z], r: 60, r2: 75, h: 130, c: '#b8643f', m: 'ceramic' },
    { t: 'sph', p: [x, y + 190, z], r: 90, c: '#4f7a3a', m: 'leaf' },
    { t: 'sph', p: [x + 50, y + 240, z + 20], r: 60, c: '#5e8c45', m: 'leaf' },
    { t: 'sph', p: [x - 45, y + 250, z - 15], r: 55, c: '#456d33', m: 'leaf' },
  ];
}
function bigPlant(x, z) {
  // стройное растение в кашпо: ствол и листва небольшими пучками по спирали (не один большой шар)
  const out = [
    { t: 'cyl', p: [x, 0, z], r: 130, r2: 150, h: 340, c: '#e8e4dc', m: 'ceramic' },
    { t: 'cyl', p: [x, 340, z], r: 12, h: 820, c: '#6b4f33', m: 'wood' },
  ];
  const G = ['#4a7536', '#5a8a42', '#3f6a2f', '#527f3d'];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, k = i / 10, rr = 30 + 70 * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.85)), y = 760 + i * 62;
    out.push({ t: 'sph', p: [x + Math.cos(a) * rr, y, z + Math.sin(a) * rr], r: 95 - i * 3, c: G[i % 4], m: 'leaf' });
  }
  return out;
}
const TOP_PROPS = [smallPlant, kettle, bowl, jars, board];

// книги (или стопка тарелок) на полке: x0..x1 вдоль, y — верх полки, z0..z1 — глубина, hMax — до следующей полки
function shelfStuff(seed, x0, x1, y, z0, z1, hMax, kitchen) {
  const r = rnd(seed), out = [], d = Math.min(z1 - z0 - 20, kitchen ? 260 : 230);
  if (hMax < 120 || d < 120 || x1 - x0 < 200) return out;
  if (kitchen) {
    // стопки тарелок и чашки
    let x = x0 + 30;
    while (x + 240 < x1) {
      const n = 3 + Math.floor(r() * 4), cx = x + 110, cz = z0 + (z1 - z0) / 2, c = DISH[Math.floor(r() * DISH.length)];
      for (let i = 0; i < n && 14 * (i + 1) < hMax - 20; i++) out.push({ t: 'cyl', p: [cx, y + i * 14 + 0.5, cz], r: 105 - (i === 0 ? 8 : 0), r2: 110, h: 13, c, m: 'ceramic' });
      x += 260 + r() * 60;
      if (x + 120 < x1 && r() < 0.6 && hMax > 120) { out.push({ t: 'cyl', p: [x + 50, y + 0.5, cz], r: 42, r2: 48, h: 95, c: DISH[Math.floor(r() * 3)], m: 'ceramic' }); x += 130; }
    }
    return out;
  }
  let x = x0 + 15 + r() * 40;
  const zb = z1 - 15 - d; // корешки ровно у края полки, чуть отступив
  while (x < x1 - 40) {
    const group = 4 + Math.floor(r() * 9);
    for (let i = 0; i < group && x < x1 - 40; i++) {
      const w = 18 + r() * 28, h = Math.min(hMax - 25, 170 + r() * 110), dd = d - r() * 40;
      if (h < 90) return out;
      out.push({ t: 'box', p: [x, y + 0.5, zb + (d - dd)], s: [w, h, dd], c: BOOK[Math.floor(r() * BOOK.length)], m: 'matte' });
      x += w + 1;
    }
    x += 60 + r() * 160; // промежуток, иногда — лежачая стопка или вазочка
    if (r() < 0.35 && x < x1 - 260) {
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) out.push({ t: 'box', p: [x, y + 0.5 + i * 34, zb + 10], s: [210, 33, d - 30], c: BOOK[Math.floor(r() * BOOK.length)], m: 'matte' });
      x += 240;
    } else if (r() < 0.3 && x < x1 - 140 && hMax > 220) {
      out.push({ t: 'cyl', p: [x + 55, y + 0.5, zb + d / 2], r: 45, r2: 55, h: 170, c: DISH[Math.floor(r() * 3)], m: 'ceramic' });
      x += 140;
    }
  }
  return out;
}

const SHELF = /^Полка/;
const OPAQUE_FRONT = /^(Дверь|Фасад ящика|Дверь-купе|Дверь гнутая|Облицовка)/;

// открытые полки модуля (не закрытые глухой дверью): книги/посуда; в координатах модуля
function shelvesOf(e, kitchen) {
  const parts = e.built?.parts || [], glass = e.m?.style?.front === 'glass';
  const fronts = glass ? parts.filter((p) => /^(Фасад ящика|Дверь-купе)/.test(p.name)) : parts.filter((p) => OPAQUE_FRONT.test(p.name));
  const shelves = parts.filter((p) => SHELF.test(p.name) || p.name === 'Дно');
  const out = [];
  for (const s of shelves) {
    const [x, y, z, w, h, d] = s.box, top = y + h;
    const covered = fronts.some((f) => f.box[0] < x + w - 5 && f.box[0] + f.box[3] > x + 5 && f.box[1] < top + 40 && f.box[1] + f.box[4] > top + 40);
    if (covered) continue;
    // свободная высота: до ближайшей детали над полкой в её пролёте
    let hMax = 400;
    for (const q of parts) {
      if (q === s || q.box[1] < top - 0.5) continue;
      if (q.box[0] < x + w - 5 && q.box[0] + q.box[3] > x + 5 && q.box[2] < z + d && q.box[2] + q.box[5] > z) hMax = Math.min(hMax, q.box[1] - top);
    }
    out.push(...shelfStuff(hash(`${e.it.id}:${s.key}`), x + 5, x + w - 5, top, z, z + d, hMax, kitchen));
  }
  return out;
}

export function roomProps(R, b) {
  const items = [], room = [], kitchen = R.roomType === 'kitchen';
  let n = hash(R.pid || 'r') % TOP_PROPS.length;
  for (const e of b.items) {
    const it = e.it, prims = [];
    if (e.m) {
      // на столешнице (не над мойкой/варочной, не на узких модулях)
      if (kitchen && it.underTop && R.worktop?.on && !it.sink && !it.hob && e.m.W >= 380) {
        const y = e.m.H + R.worktop.T + 0.5, fn = TOP_PROPS[n++ % TOP_PROPS.length];
        prims.push(...fn(e.m.W / 2, y, e.m.D * 0.42));
      }
      prims.push(...shelvesOf(e, kitchen));
    } else if (it.a === 'bed160' || it.a === 'bed90') {
      const k = it.a === 'bed160' ? 2 : 1, pw = Math.min(620, (it.W - 160) / k - 40);
      for (let i = 0; i < k; i++) prims.push({ t: 'box', p: [80 + i * (it.W - 160) / k + ((it.W - 160) / k - pw) / 2, 551, 130], s: [pw, 130, 380], c: i % 2 ? '#e9e6e0' : '#f6f4f0', m: 'fabric' });
      prims.push({ t: 'box', p: [60, 551, it.D * 0.62], s: [it.W - 120, 40, it.D * 0.3], c: '#b9a68a', m: 'fabric' }); // плед в ногах
    } else if (it.a === 'sofa') {
      const arm = Math.min(180, it.W / 4), k = Math.max(2, Math.floor((it.W - 2 * arm) / 520)), cw = Math.min(450, (it.W - 2 * arm) / k - 40);
      for (let i = 0; i < k; i++) prims.push({ t: 'box', p: [arm + i * (it.W - 2 * arm) / k + ((it.W - 2 * arm) / k - cw) / 2, 421, 230], s: [cw, cw * 0.9, 140], c: ['#c7a98a', '#8b9a8a', '#d8d0c2'][i % 3], m: 'fabric' });
    }
    if (prims.length) items.push({ id: it.id, prims });
  }
  // большое растение в свободном углу (без мебели и дверей рядом)
  const { W: RW, D: RD } = R.room, m = 300;
  const busy = (x, z) => b.items.some((e) => e.box && x + 350 > e.box[0] && x - 350 < e.box[0] + e.box[3] && z + 350 > e.box[2] && z - 350 < e.box[2] + e.box[5])
    || (R.openings || []).some((o) => o.kind !== 'window' && near(o, x, z));
  const near = (o, x, z) => {
    const L = o.wall === 'b' || o.wall === 'f' ? RW : RD, u = o.wall === 'b' ? x : o.wall === 'f' ? RW - x : o.wall === 'l' ? RD - z : z;
    const dist = o.wall === 'b' ? z : o.wall === 'f' ? RD - z : o.wall === 'l' ? x : RW - x;
    return dist < 700 && u > o.u - 300 && u < o.u + o.w + 300 && L > 0;
  };
  if (R.roomType !== 'bath') {
    // только у задней стены: спереди растение заслоняло бы вид
    for (const [x, z] of [[RW - m, m], [m, m]]) if (!busy(x, z)) { room.push(...bigPlant(x, z)); break; }
  }
  return { items, room };
}
