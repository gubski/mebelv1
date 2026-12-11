// Базис-Мебельщик: файлы модели .b3d — чтение (импорт в «С нуля») и запись (экспорт).
//
// Устройство файла (разобрано по образцам файлов Базис 11.14 и 2024.8):
//   «BZ85», затем два блока. Каждый блок: 4 байта 01 00 00 FF, байт «сжат ли» (0/1), таблица имён, дерево.
//   1-й блок (заголовок, не сжат): версия, картинка PNG, артикул, список материалов.
//   2-й блок (сжат zlib): Document → Model → объекты.
// Таблица имён: u32 количество, затем строки (u32 длина + латиница). Узел дерева:
//   u32 номер имени (FFFFFFFF — без имени), u32 число детей, байт типа значения, значение, дети.
//   Типы: 0 нет значения, 1 да, 2 нет, 3 байт, 4 int32, 5 double, 6 строка UTF-16 (u32 символов),
//   7 двоичные данные (u32 байт), 8 пусто, 9 дата (double).
// Объекты (Obj): Type 1001 габаритная рамка / линия, 1002 слой, 1005 группа (блок), 2004 профиль,
//   3001 фурнитура, 4001 стена, 4002 панель. Панель: Trans (X,Y,Z + кватернион Rx,Ry,Rz,Rw), Thick,
//   Contour — контур в своей плоскости (u32 элементов; 0x10 отрезок: x1,y1,x2,y2; 0x12 дуга: центр, начало,
//   конец, байт направления), толщина идёт по своей оси Z от 0 до Thick; Butts — кромки (Elem — номер элемента контура).
// Оси Базиса совпадают с нашими: X вправо, Y вверх, Z вперёд (фасады спереди).

import { zlibSync, unzlibSync } from 'fflate';

const NONAME = 0xffffffff;
const BLOCK = [1, 0, 0, 0xff];

// ---------- Дерево: чтение ----------
// UTF-16 вручную: внутри строк Базиса бывают и двоичные данные — их нельзя «чинить», иначе файл изменится
function utf16(dv, p, l) {
  let s = '';
  for (let i = 0; i < l; i += 4096) {
    const n = Math.min(4096, l - i), a = new Array(n);
    for (let k = 0; k < n; k++) a[k] = dv.getUint16(p + 2 * (i + k), true);
    s += String.fromCharCode.apply(null, a);
  }
  return s;
}
function readNames(dv, u8, st) {
  const n = dv.getUint32(st.p, true); st.p += 4;
  const names = [];
  for (let i = 0; i < n; i++) {
    const l = dv.getUint32(st.p, true); st.p += 4;
    let s = '';
    for (let k = 0; k < l; k++) s += String.fromCharCode(u8[st.p + k]);
    names.push(s); st.p += l;
  }
  return names;
}
function readNode(dv, u8, st, names) {
  const ni = dv.getUint32(st.p, true), nc = dv.getUint32(st.p + 4, true), t = u8[st.p + 8];
  st.p += 9;
  let v = null;
  switch (t) {
    case 0: break;
    case 1: v = true; break;
    case 2: v = false; break;
    case 3: v = u8[st.p]; st.p += 1; break;
    case 4: v = dv.getInt32(st.p, true); st.p += 4; break;
    case 5: case 9: v = dv.getFloat64(st.p, true); st.p += 8; break;
    case 6: { const l = dv.getUint32(st.p, true); st.p += 4; v = utf16(dv, st.p, l); st.p += 2 * l; break; }
    case 7: { const l = dv.getUint32(st.p, true); st.p += 4; v = u8.slice(st.p, st.p + l); st.p += l; break; }
    case 8: v = new Uint8Array(0); break;
    default: throw new Error(`неизвестный тип значения ${t} (байт ${st.p - 1})`);
  }
  const node = { n: ni === NONAME ? null : names[ni], t, v, c: [] };
  if (node.n === undefined) throw new Error(`нет имени №${ni}`);
  for (let i = 0; i < nc; i++) node.c.push(readNode(dv, u8, st, names));
  return node;
}
export function decodeTree(u8, p = 0) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), st = { p };
  const names = readNames(dv, u8, st);
  const root = readNode(dv, u8, st, names);
  return { root, end: st.p };
}

// ---------- Дерево: запись ----------
class Out {
  constructor() { this.b = new Uint8Array(1 << 16); this.p = 0; this.dv = new DataView(this.b.buffer); }
  room(n) { if (this.p + n <= this.b.length) return; let s = this.b.length * 2; while (s < this.p + n) s *= 2; const nb = new Uint8Array(s); nb.set(this.b); this.b = nb; this.dv = new DataView(nb.buffer); }
  byte(v) { this.room(1); this.b[this.p++] = v; }
  u32(v) { this.room(4); this.dv.setUint32(this.p, v >>> 0, true); this.p += 4; }
  i32(v) { this.room(4); this.dv.setInt32(this.p, v, true); this.p += 4; }
  f64(v) { this.room(8); this.dv.setFloat64(this.p, v, true); this.p += 8; }
  bytes(a) { this.room(a.length); this.b.set(a, this.p); this.p += a.length; }
  result() { return this.b.slice(0, this.p); }
}
// имена — как в файлах Базиса: по длине, затем по алфавиту (коды символов)
const nameOrder = (a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
export function encodeTree(root) {
  const set = new Set(['']);
  (function walk(n) { if (n.n !== null) set.add(n.n); n.c.forEach(walk); })(root);
  const names = [...set].sort(nameOrder), idx = new Map(names.map((s, i) => [s, i]));
  const o = new Out();
  o.u32(names.length);
  for (const s of names) { o.u32(s.length); for (let i = 0; i < s.length; i++) o.byte(s.charCodeAt(i) & 0xff); }
  (function put(n) {
    o.u32(n.n === null ? NONAME : idx.get(n.n)); o.u32(n.c.length); o.byte(n.t);
    switch (n.t) {
      case 3: o.byte(n.v); break;
      case 4: o.i32(n.v); break;
      case 5: case 9: o.f64(n.v); break;
      case 6: o.u32(n.v.length); for (let i = 0; i < n.v.length; i++) { const c = n.v.charCodeAt(i); o.byte(c & 0xff); o.byte(c >> 8); } break;
      case 7: o.u32(n.v.length); o.bytes(n.v); break;
      default: break;
    }
    n.c.forEach(put);
  })(root);
  return o.result();
}

// ---------- Файл целиком ----------
export function isB3D(u8) { return u8.length > 8 && u8[0] === 0x42 && u8[1] === 0x5a && u8[2] === 0x38 && u8[3] === 0x35; }
export function readB3D(u8) {
  if (!isB3D(u8)) throw new Error('это не файл Базиса (.b3d): нет подписи BZ85');
  const blocks = [];
  let p = 4;
  while (p < u8.length && blocks.length < 2) {
    const packed = u8[p + 4];
    p += 5;
    if (packed) { blocks.push(decodeTree(unzlibSync(u8.subarray(p))).root); p = u8.length; }
    else { const r = decodeTree(u8, p); blocks.push(r.root); p = r.end; }
  }
  if (blocks.length < 2) throw new Error('в файле нет модели');
  return { header: blocks[0], doc: blocks[1] };
}
export function writeB3D({ header, doc }) {
  const h = encodeTree(header), d = zlibSync(encodeTree(doc), { level: 6 });
  const out = new Uint8Array(4 + 5 + h.length + 5 + d.length);
  out.set([0x42, 0x5a, 0x38, 0x35], 0);
  out.set([...BLOCK, 0], 4); out.set(h, 9);
  out.set([...BLOCK, 1], 9 + h.length); out.set(d, 14 + h.length);
  return out;
}

// ---------- Узлы: помощники ----------
const kid = (n, k) => n?.c.find((c) => c.n === k);
const val = (n, k, d) => { const c = kid(n, k); return c ? c.v : d; };
const N = (n, t, v = null, c = []) => ({ n, t, v, c });
const obj = (n, c) => N(n, 0, null, c);
const int = (n, v) => N(n, v >= 0 && v < 256 ? 3 : 4, v | 0);
const dbl = (n, v) => N(n, 5, +v);
const str = (n, v) => N(n, 6, String(v ?? ''));
const bool = (n, v) => N(n, v ? 1 : 2, !!v);
const bin = (n, v) => N(n, 7, v);
const utf8 = (s) => new TextEncoder().encode(s);

// ---------- Геометрия ----------
const S = Math.SQRT1_2;
function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}
function qrot(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x];
}
const transOf = (o) => { const t = kid(o, 'Trans'); return t ? { p: [val(t, 'X', 0), val(t, 'Y', 0), val(t, 'Z', 0)], q: [val(t, 'Rx', 0), val(t, 'Ry', 0), val(t, 'Rz', 0), val(t, 'Rw', 1)] } : { p: [0, 0, 0], q: [0, 0, 0, 1] }; };
const compose = (P, C) => { const r = qrot(P.q, C.p); return { p: [P.p[0] + r[0], P.p[1] + r[1], P.p[2] + r[2]], q: qmul(P.q, C.q) }; };
const apply = (T, v) => { const r = qrot(T.q, v); return [T.p[0] + r[0], T.p[1] + r[1], T.p[2] + r[2]]; };

export function decodeContour(u8) {
  if (!u8 || u8.length < 4) return [];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint32(0, true), out = [];
  let p = 4;
  const d = () => { const v = dv.getFloat64(p, true); p += 8; return v; };
  for (let i = 0; i < n && p < u8.length; i++) {
    const t = u8[p++];
    if (t === 0x10) out.push({ k: 'L', x1: d(), y1: d(), x2: d(), y2: d() });
    else if (t === 0x12) { const cx = d(), cy = d(), x1 = d(), y1 = d(), x2 = d(), y2 = d(); out.push({ k: 'A', cx, cy, x1, y1, x2, y2, dir: u8[p++] }); }
    else { out.push({ k: '?', t }); break; }
  }
  return out;
}
export function encodeRect(a, b) {
  const o = new Out();
  o.u32(4);
  for (const [x1, y1, x2, y2] of [[0, 0, a, 0], [a, 0, a, b], [a, b, 0, b], [0, b, 0, 0]]) { o.byte(0x10); o.f64(x1); o.f64(y1); o.f64(x2); o.f64(y2); }
  return o.result();
}
// толщина кромки из обозначения «U705 ST9 0,4/23» или «Кромка … 2 мм»
export function edgeMm(sign, mat) {
  const num = '(\\d+(?:[.,]\\d+)?)';
  const m = new RegExp(`${num}\\s*[\\/*×xх]\\s*\\d+`).exec(sign || '') || new RegExp(`^\\s*${num}(?:\\s|$)`).exec(sign || '')
    || new RegExp(`${num}\\s*[\\/*×xх]\\s*\\d+`).exec(mat || '') || new RegExp(`${num}\\s*мм`).exec(mat || '');
  return m ? +m[1].replace(',', '.') : 0.4;
}

// ---------- Импорт: файл Базиса → изделие «С нуля» ----------
const COLOR_WORDS = [[/бел/i, 'white'], [/сер|графит|камень|бетон/i, 'grey'], [/черн/i, 'black'], [/венге/i, 'wenge'], [/орех/i, 'walnut'], [/крафт/i, 'craft'], [/дуб|сонома/i, 'sonoma'], [/беж|кашемир|ангора/i, 'beige'], [/шалфей|олив|зел/i, 'sage'], [/син/i, 'navy']];
const PALETTE = ['white', 'sonoma', 'grey', 'beige', 'walnut', 'sage', 'navy', 'craft', 'wenge', 'black'];
export function b3dToParts(file) {
  const { header, doc } = file;
  const art = kid(header, 'Article');
  const model = kid(doc, 'Model');
  if (!model) throw new Error('в файле нет модели');
  const parts = [], hw = {}, rep = { panels: 0, shaped: 0, rotated: 0, doors: 0, hardware: 0, profiles: 0 };
  const addHw = (name, n = 1) => { hw[name] = (hw[name] || 0) + n; };
  (function walk(o, T, path) {
    if (o.n === 'Obj') {
      T = compose(T, transOf(o));
      const type = val(o, 'Type'), name = String(val(o, 'Name', '') || '');
      const first = name.split('\r')[0].trim();
      if (type === 4002) { parts.push(panelOf(o, T, path, rep)); rep.panels++; }
      else if (type === 3001) { addHw(first || 'Фурнитура'); rep.hardware++; }
      else if (type === 2004) { const mt = String(val(o, 'Mat', '') || '').split('\r')[0]; addHw(`${first || 'Профиль'}: ${mt || 'профиль'}, ${Math.round(val(o, 'Thickness', 0))} мм`); rep.profiles++; }
      path = [...path, { type, name: first }];
    }
    for (const c of o.c) if (c.n === 'Obj' || c.n === 'Objs' || c.n === 'Model') walk(c, T, path);
  })(model, { p: [0, 0, 0], q: [0, 0, 0, 1] }, []);
  return { name: val(art, 'Name') || val(art, 'Code') || 'Изделие из Базиса', parts, hardware: hw, report: rep, version: `${val(doc, 'VersionMajor', '?')}.${val(doc, 'VersionMinor', '?')}`, app: val(doc, 'AppVersion', '') };
}
function panelOf(o, T, path, rep) {
  const th = +val(o, 'Thick', 0) || 16;
  const el = decodeContour(val(o, 'Contour'));
  const xs = [], ys = [];
  for (const e of el) if (e.k !== '?') { xs.push(e.x1, e.x2); ys.push(e.y1, e.y2); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const shaped = !(el.length === 4 && el.every((e) => e.k === 'L'));
  if (shaped) rep.shaped++;
  // поворот не кратен 90° — берём габаритный прямоугольник
  const m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => qrot(T.q, v));
  if (m.some((v) => v.some((c) => Math.abs(c) > 1e-6 && Math.abs(Math.abs(c) - 1) > 1e-6))) rep.rotated++;
  const pts = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, th]) pts.push(apply(T, [x, y, z]));
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
  const box = [...lo, ...[0, 1, 2].map((i) => hi[i] - lo[i])].map((v) => Math.round(v * 10) / 10);
  const dims = box.slice(3), ax = 'xyz'[dims.map((v) => Math.abs(v - th)).reduce((b, v, i, a) => (v < a[b] ? i : b), 0)];
  // кромки: длинные стороны → Д1, Д2; короткие → Ш1, Ш2
  const long = (x1 - x0) >= (y1 - y0) ? 'x' : 'y';
  const edges = [0, 0, 0, 0], edgeMat = ['', '', '', ''];
  let li = 0, si = 2;
  for (const b of kid(o, 'Butts')?.c || []) {
    const e = el[val(b, 'Elem', -1)];
    if (!e || e.k === '?') continue;
    const along = Math.abs(e.x2 - e.x1) >= Math.abs(e.y2 - e.y1) ? 'x' : 'y';
    const slot = along === long ? (li < 2 ? li++ : null) : (si < 4 ? si++ : null);
    if (slot === null) continue;
    edges[slot] = edgeMm(val(b, 'Sign'), val(b, 'Mat'));
    edgeMat[slot] = `${val(b, 'Mat', '')}\n${val(b, 'Sign', '')}`;
  }
  const name = String(val(o, 'Name', '') || 'Панель').split('\r')[0];
  const matName = String(val(o, 'Mat', '') || '').split('\r')[0];
  const groups = path.filter((g) => g.type === 1005).map((g) => g.name).join(' / ');
  const layer = path.find((g) => g.type === 1002)?.name || '';
  const doorGroup = /фасад/i.test(groups);
  const hinge = /лев/i.test(groups) ? 'l' : /(^|[\s.(])пр[.\s]/i.test(groups) ? 'r' : null;
  const role = doorGroup && hinge && ax === 'z' ? 'door' : 'panel';
  if (role === 'door') rep.doors++;
  const mat = role === 'door' || /^фасад/i.test(name) || /фасад/i.test(layer) ? 'front' : (th <= 6 || /двп|хдф|hdf/i.test(matName)) && /зад|з\.ст/i.test(name) ? 'back' : th <= 6 ? 'back' : 'body';
  return { src: 'b3d', name, mat, ax, box, edges, edgeMat, role, hinge: role === 'door' ? hinge : undefined, art: String(val(o, 'ArtPos', '') || ''), matName, shaped: shaped || undefined, T: th };
}
export function materialColors(parts) {
  const area = {};
  parts.forEach((p) => { area[p.matName] = (area[p.matName] || 0) + p.box[3] * p.box[4] * p.box[5] / Math.max(p.T, 1); });
  const out = {}, used = new Set();
  Object.keys(area).sort((a, b) => area[b] - area[a]).forEach((mn) => {
    const hit = COLOR_WORDS.find(([re]) => re.test(mn));
    let c = hit ? hit[1] : PALETTE.find((k) => !used.has(k)) || 'white';
    if (!hit && used.has(c)) c = 'white';
    used.add(c); out[mn] = c;
  });
  return out;
}

// ---------- Экспорт: наши детали → файл Базиса ----------
const fmtMm = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// как поставить прямоугольник a×b, чтобы получить коробку box с толщиной по оси ax
export function placement(box, ax) {
  const [x, y, z, w, h, d] = box;
  if (ax === 'x') return { a: d, b: h, T: w, p: [x + w, y, z], q: [0, -S, 0, S] };
  if (ax === 'y') return { a: w, b: d, T: h, p: [x, y, z + d], q: [-S, 0, 0, S] };
  return { a: w, b: h, T: d, p: [x, y, z], q: [0, 0, 0, 1] };
}
const thinAxis = (p) => { const ds = p.box.slice(3).map((v) => Math.abs(v - p.T)); return 'xyz'[ds.indexOf(Math.min(...ds))]; };
// номера кромок по сторонам прямоугольника: Д1/Д2 — длинные, ближняя к фасаду первая; Ш1/Ш2 — короткие
function edgeElems(pl) {
  const mids = [[pl.a / 2, 0], [pl.a, pl.b / 2], [pl.a / 2, pl.b], [0, pl.b / 2]].map(([x, y]) => apply(pl, [x, y, 0]));
  const front = (i) => mids[i][2] * 1e4 + mids[i][1];
  const lng = pl.a >= pl.b ? [0, 2] : [1, 3], sht = pl.a >= pl.b ? [1, 3] : [0, 2];
  return [...lng.sort((i, j) => front(j) - front(i)), ...sht.sort((i, j) => front(j) - front(i))];
}
export function modelToB3D(m, built, { thumbnail, cutRows } = {}) {
  let id = 200;
  const artOf = new Map();
  (cutRows || []).forEach((r, i) => r.keys.forEach((k) => artOf.set(k, String(i + 1))));
  const mats = new Set();
  const panel = (p) => {
    const ax = thinAxis(p), pl = placement(p.box, ax);
    const matName = p.matName || (p.mat === 'back' ? `ХДФ ${p.decorName} ${fmtMm(p.T)}` : `ЛДСП ${p.decorName} ${fmtMm(p.T)}`);
    mats.add(matName);
    const order = edgeElems(pl);
    const butts = p.edges.map((e, i) => {
      if (!e) return null;
      const [em, sg] = (p.edgeMat?.[i] || '').split('\n');
      return obj('Butt', [str('Mat', em || `Кромка ПВХ ${p.decorName} ${fmtMm(e)} мм`), dbl('Thick', 0), int('Elem', order[i]), str('Sign', sg || `${fmtMm(e)}/${Math.round(p.T + 5)}`), dbl('Overhung', 50), dbl('Allowance', 0), bool('Clip', false)]);
    }).filter(Boolean);
    return obj('Obj', [
      int('Type', 4002), str('Name', p.label || p.name), str('ArtPos', p.art || artOf.get(p.key) || ''), int('ID', id++),
      obj('Trans', [dbl('X', pl.p[0]), dbl('Y', pl.p[1]), dbl('Z', pl.p[2]), dbl('Rx', pl.q[0]), dbl('Ry', pl.q[1]), dbl('Rz', pl.q[2]), dbl('Rw', pl.q[3])]),
      str('Mat', matName), dbl('Thick', pl.T), bin('Contour', encodeRect(pl.a, pl.b)), obj('Butts', butts),
    ]);
  };
  const ident = () => obj('Trans', [dbl('X', 0), dbl('Y', 0), dbl('Z', 0), dbl('Rx', 0), dbl('Ry', 0), dbl('Rz', 0), dbl('Rw', 1)]);
  const parts = built.parts.filter((p) => p.box && p.box.slice(3).every((v) => v > 0.05));
  const layer = (name, color, list) => obj('Obj', [int('Type', 1002), str('Name', name), int('ID', id++), int('Color', color), ident(), obj('Objs', list.map(panel))]);
  const frame = obj('Obj', [int('Type', 1001), str('Name', 'Габаритная рамка'), int('ID', id++), int('Color', 15780518), ident(), dbl('Width', m.W), dbl('Height', m.H), dbl('Depth', m.D), dbl('GridSize', 0), dbl('LDistance', 200)]);
  const model = obj('Model', [frame, layer('Корпус', 0, parts.filter((p) => p.mat !== 'front')), layer('Фасад', 16711680, parts.filter((p) => p.mat === 'front'))]);
  const name = m.name || 'Изделие';
  const hwXml = Object.entries(built.hardware || {}).map(([k, n]) => `<Material><ParentID_GR>0</ParentID_GR><ParentGroupName/><Article/><Name>${xml(k)}</Name><CountByCalcul>0</CountByCalcul><CountByAttend>0</CountByAttend><CountHand>${n}</CountHand><CountAdditional>0</CountAdditional><OutputNorm>0</OutputNorm><ClassLabel/><PriceEstimate>0</PriceEstimate><OrderCount>1</OrderCount><CountByRounding>${n}</CountByRounding><PriceRounding>0</PriceRounding><Note/><Sync_External/><Measure>шт</Measure><Price>0</Price><Coef>1</Coef><ModeRound>-1</ModeRound><WeightByCalcul>0</WeightByCalcul></Material>`).join('');
  const estimate = `<Estimate><Order><OrderCount>1</OrderCount><OrderName/><ProductName>${xml(name)}</ProductName><ProductArticle>${xml(name)}</ProductArticle><CustomerName/><CreatorName/></Order><Materials>${hwXml}</Materials><Operations></Operations><Costs></Costs><OutForms></OutForms></Estimate>`;
  const camera = obj('Camera', [dbl('AngleX', 20), dbl('AngleY', -20), dbl('MoveX', 0), dbl('MoveY', 0), dbl('Scale', 0.0004), obj('FixedPos', [dbl('x', 0), dbl('y', 0), dbl('z', 0)]), dbl('PerspAspect', 5), obj('NavPos', [dbl('x', 0), dbl('y', 0), dbl('z', 0)]), dbl('NavAngleOfView', 60), obj('NavRot', [dbl('x', 0.17101007166283436), dbl('y', -0.1710100716628344), dbl('z', -0.030153689607045835), dbl('q', 0.9698463103929543)])]);
  const doc = obj('Document', [
    int('VersionMajor', 11), int('VersionMinor', 14), bin('Estimate', utf8(estimate)), obj('FurnList', []), model,
    obj('ModelParams', [str('Name', 'Model'), obj('Params', [N('CuttingInfo', 8, new Uint8Array(0))])]), camera,
    obj('Undo', [int('ActiveIndex', 0), int('FirstOperationNumber', 1), str('StartName', 'Новая модель'), obj('Operations', [])]),
  ]);
  const header = obj('Header', [
    int('Version', 14), bin('Thumbnail', thumbnail || TINY_PNG),
    obj('Article', [str('Name', name), int('ID', 5), str('Code', name), dbl('LDistance', 0), dbl('LDistance.Min', 0), dbl('LDistance.Max', 0), bool('Furniture', true), int('FileType', 1),
      obj('ExtraInfo', [obj('Drawings', [obj('Materials', [...mats].map((s) => obj(null, [str('Name', s)])))])]), obj('RotationList', [])]),
  ]);
  return writeB3D({ header, doc });
}
// прозрачная картинка 1×1, если снимка нет
const TINY_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
