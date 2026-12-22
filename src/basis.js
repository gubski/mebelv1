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
import { b3dGeom, placement } from './b3dgeom.js';
import { readPanel, sidesOf } from './b3dread.js';
import { hasGrain, grainAcross } from './materials.js';
import { frameOf } from './marks.js';
export { placement };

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
// двоичные куски храним в проекте как base64 (проект сохраняется в JSON)
export const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
export const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const packNode = (n) => toB64(encodeTree(n));
const unpackNode = (b) => decodeTree(fromB64(b)).root;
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
    else if (t === 0x11) out.push({ k: 'C', cx: d(), cy: d(), r: d() });
    else { out.push({ k: '?', t }); break; }
  }
  return out;
}
export function encodeContour(els) {
  const o = new Out(); o.u32(els.length);
  for (const e of els) {
    if (e.k === 'L') { o.byte(0x10); [e.x1, e.y1, e.x2, e.y2].forEach((v) => o.f64(v)); }
    else if (e.k === 'C') { o.byte(0x11); [e.cx, e.cy, e.r].forEach((v) => o.f64(v)); }
    else { o.byte(0x12); [e.cx, e.cy, e.x1, e.y1, e.x2, e.y2].forEach((v) => o.f64(v)); o.byte(e.dir ? 1 : 0); }
  }
  return o.result();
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

// ---------- Остальное из файла Базиса (фурнитура, штанги, стены, смета) ----------
// Его бывает много (у кухни — десятки МБ), поэтому оно хранится не в проекте, а отдельно, сжатым.
export function packSide({ extras = [], estimate = '' }) {
  return zlibSync(encodeTree(obj('Side', [str('Estimate', estimate), ...extras.map((x) => obj('X', [str('L', x.layer ?? ''), str('P', (x.path || []).join('\n')), x.node]))])), { level: 6 });
}
export function unpackSide(u8) {
  const root = decodeTree(unzlibSync(u8)).root;
  return {
    estimate: val(root, 'Estimate', ''),
    extras: root.c.filter((c) => c.n === 'X').map((x) => ({ layer: val(x, 'L', ''), path: val(x, 'P', '') ? val(x, 'P').split('\n') : [], node: kid(x, 'Obj') })),
  };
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
  const extras = [];
  const hasPanel = (o) => o.c.some((c) => (c.n === 'Obj' && val(c, 'Type') === 4002) || ((c.n === 'Obj' || c.n === 'Objs') && hasPanel(c)));
  const countHw = (o) => {
    if (o.n === 'Obj') {
      const type = val(o, 'Type'), first = String(val(o, 'Name', '') || '').split('\r')[0].trim();
      if (type === 3001) { addHw(first || 'Фурнитура'); rep.hardware++; }
      else if (type === 2004) { const mt = String(val(o, 'Mat', '') || '').split('\r')[0]; addHw(`${first || 'Профиль'}: ${mt || 'профиль'}, ${Math.round(Math.abs(val(o, 'Thickness', 0)))} мм`); rep.profiles++; }
    }
    for (const c of o.c) if (c.n === 'Obj' || c.n === 'Objs') countHw(c);
  };
  (function walk(o, T, path, layer) {
    if (o.n === 'Obj') {
      const type = val(o, 'Type'), name = String(val(o, 'Name', '') || '');
      const first = name.split('\r')[0].trim();
      // фурнитура, штанги, профили, стены — всё без панелей внутри: храним как есть, в мировых координатах
      if (type !== 4002 && type !== 1002 && !(type === 1001 && !path.length) && !hasPanel(o)) {
        countHw(o);
        const W = compose(T, transOf(o)), copy = { ...o, c: o.c.filter((c) => c.n !== 'Trans') };
        const tr = obj('Trans', [dbl('X', W.p[0]), dbl('Y', W.p[1]), dbl('Z', W.p[2]), dbl('Rx', W.q[0]), dbl('Ry', W.q[1]), dbl('Rz', W.q[2]), dbl('Rw', W.q[3])]);
        const at = Math.max(0, copy.c.findIndex((c) => c.n === 'ID') + 1);
        copy.c.splice(at, 0, tr);
        extras.push({ layer, path: path.filter((g) => g.type === 1005).map((g) => `${g.name}#${g.id}`), node: copy });
        return;
      }
      T = compose(T, transOf(o));
      if (type === 4002) { parts.push(panelOf(o, T, path, rep)); rep.panels++; }
      if (type === 1002) layer = first;
      path = [...path, { type, name: first, id: val(o, 'ID') }];
    }
    for (const c of o.c) if (c.n === 'Obj' || c.n === 'Objs' || c.n === 'Model') walk(c, T, path, layer);
  })(model, { p: [0, 0, 0], q: [0, 0, 0, 1] }, [], '');
  const estimate = val(doc, 'Estimate');
  return { name: val(art, 'Name') || val(art, 'Code') || 'Изделие из Базиса', parts, hardware: hw, report: rep, extras,
    estimate: estimate instanceof Uint8Array ? new TextDecoder().decode(estimate) : '', article: { name: val(art, 'Name', ''), code: val(art, 'Code', '') }, version: `${val(doc, 'VersionMajor', '?')}.${val(doc, 'VersionMinor', '?')}`, app: val(doc, 'AppVersion', '') };
}
function panelOf(o, T, path, rep) {
  const th = +val(o, 'Thick', 0) || 16;
  const el = decodeContour(val(o, 'Contour'));
  // кромка: толщина на каждом элементе контура; у прямоугольника — по сторонам [перед, зад, начало, конец]
  const bl = (kid(o, 'Butts')?.c || []).map((b) => ({ i: val(b, 'Elem', -1), e: edgeMm(val(b, 'Sign'), val(b, 'Mat')), txt: `${val(b, 'Mat', '')}\n${val(b, 'Sign', '')}` })).filter((b) => el[b.i] && el[b.i].k !== '?');
  const cutsRaw = (kid(o, 'Cuts')?.c || []).map((c) => ({ name: String(val(c, 'Name', '') || ''), prof: decodeContour(val(c, 'Contour')), path: decodeContour(val(c, 'Trajectory')) }));
  const G = readPanel({ el, cuts: cutsRaw, T, th, butts: bl }), { box } = G, ax = 'xyz'[G.ax], shaped = G.shaped;
  if (shaped) rep.shaped++;
  if (G.tilt) rep.rotated++;
  if (G.miss.length) rep.kept = (rep.kept || 0) + G.miss.length;
  const edges = [0, 0, 0, 0], edgeMat = ['', '', '', ''];
  for (const b of bl) { const k = G.sides[b.i]; if (k >= 0 && !edges[k]) { edges[k] = b.e; edgeMat[k] = b.txt; } }
  const name = String(val(o, 'Name', '') || 'Панель').split('\r')[0];
  const matName = String(val(o, 'Mat', '') || '').split('\r')[0];
  const groups = path.filter((g) => g.type === 1005).map((g) => g.name).join(' / ');
  const layer = path.find((g) => g.type === 1002)?.name || '';
  const doorGroup = /фасад/i.test(groups);
  const hinge = /лев/i.test(groups) ? 'l' : /(^|[\s.(])пр[.\s]/i.test(groups) ? 'r' : null;
  const role = doorGroup && hinge && ax === 'z' ? 'door' : 'panel';
  if (role === 'door') rep.doors++;
  const mat = role === 'door' || /^фасад/i.test(name) || /фасад/i.test(layer) ? 'front' : (th <= 6 || /двп|хдф|hdf/i.test(matName)) && /зад|з\.ст/i.test(name) ? 'back' : th <= 6 ? 'back' : 'body';
  // всё, что знает Базис о детали (контур с вырезами, пазы, текстура, облицовка, кромки как есть),
  // — чтобы при экспорте вернуть деталь без потерь, если её размер не меняли
  const keepNames = ['Color', 'Params', 'TexDir', 'TexAngle', 'Butts', 'Cuts', 'Plastics'];
  const keep = keepNames.map((k) => kid(o, k)).filter(Boolean);
  const b3d = {
    T: { p: T.p.map((v) => +v.toFixed(6)), q: T.q }, box0: [...box], ax0: ax, edges0: [...edges], th,
    contour: toB64(val(o, 'Contour')), keep: packNode(obj('Keep', keep)),
    group: path.filter((g) => g.type === 1005).map((g) => `${g.name}#${g.id}`), layer, mat: String(val(o, 'Mat', '') || ''),
  };
  const shape = G.shape || G.tilt ? { ...(G.shape || {}), ...(G.tilt ? { tilt: G.tilt } : {}) } : null, ops = G.ops.length ? G.ops : null;
  b3d.sig = JSON.stringify([shape, ops]); // не трогали форму и обработку — деталь уйдёт обратно байт в байт
  return { src: 'b3d', name, mat, ax, box, edges, edgeMat, role, hinge: role === 'door' ? hinge : undefined, art: String(val(o, 'ArtPos', '') || ''), matName, ...(shape ? { shape } : {}), ...(ops ? { ops } : {}), cuts: G.miss.length || undefined, texDir: val(o, 'TexDir'), T: th, b3d };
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
const thinAxis = (p) => { const ds = p.box.slice(3).map((v) => Math.abs(v - p.T)); return 'xyz'[ds.indexOf(Math.min(...ds))]; };
const near = (a, b, e = 0.05) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= e);
// Название материала так, как его ищут в базе: вид плиты, декор, толщина
const B3D_KIND = { back: 'ХДФ', top: 'Столешница', glass: 'Стекло', clad: 'МДФ', trim: 'Металл' };
export const b3dMat = (p) => p.matName || (p.mkName ? `${p.mkName}${p.decorName && !p.mkName.includes(p.decorName) ? ` ${p.decorName}` : ''} ${fmtMm(p.T)}` : `${p.sheet || B3D_KIND[p.mat] || 'ЛДСП'} ${p.decorName === B3D_KIND[p.mat] ? '' : p.decorName || ''} ${fmtMm(p.T)}`.replace(/ +/g, ' '));
// Рисунок: 0 — нет направления, 1 — вдоль x контура, 2 — вдоль y
function grainDir(p, g) {
  if (!hasGrain(p) || p.prism) return 0;
  const f = frameOf({ ...p, ...(p.at ? { box: p.at.box } : {}), tilt: undefined });
  return g.dirOf(grainAcross(p) ? f.ey : f.ex);
}
const DOOR_GROUP = { l: 'Фасад Лев.Нак.без пр.', r: 'Фасад Пр.Нак.без пр.' };

// Изделие → файл Базиса. Детали из Базиса, которые не меняли по размеру, уходят как были
// (фигурный контур, пазы, текстура, облицовка, кромки); переставленные — со сдвигом.
// Двери — в группах «Фасад Лев./Пр.», ящики и секции — своими группами, штанги — профилями,
// фурнитура и прочее из исходного файла — обратно на свои места.
export function modelToB3D(m, built, { thumbnail, cutRows, side, order: rows, report } = {}) {
  let id = 100000;
  const rep = { panels: 0, profiles: 0, cuts: 0, shaped: 0, lost: [], hardware: Object.keys(built.hardware || {}).length };
  const artOf = new Map();
  (cutRows || []).forEach((r, i) => r.keys.forEach((k) => artOf.set(k, String(i + 1))));
  const mats = new Set();
  // модель из Базиса при открытии сдвинули к нулю — возвращаем на исходное место
  const G = (m.b3dShift || [0, 0, 0]).map((v) => -v);
  const trans = (p, q) => obj('Trans', [dbl('X', p[0]), dbl('Y', p[1]), dbl('Z', p[2]), dbl('Rx', q[0]), dbl('Ry', q[1]), dbl('Rz', q[2]), dbl('Rw', q[3])]);
  const ident = () => trans([0, 0, 0], [0, 0, 0, 1]);
  const butt = (mat, sign, elem, th = 0) => obj('Butt', [str('Mat', mat), dbl('Thick', th), int('Elem', elem), str('Sign', sign), dbl('Overhung', 50), dbl('Allowance', 0), bool('Clip', th > 0)]);
  const genButts = (p, order) => p.edges.map((e, i) => {
    if (!e || order?.[i] == null) return null;
    const [em, sg] = (p.edgeMat?.[i] || '').split('\n');
    return butt(em || `Кромка ПВХ ${p.decorName} ${fmtMm(e)} мм`, sg || `${fmtMm(e)}/${Math.round(p.T + 5)}`, order[i]);
  }).filter(Boolean);
  // своя кромка: контур — чистовой размер, поэтому толщина указана и панель подрезается под неё (Clip)
  const ownButts = (p, g) => g.butts.map(({ i, e, k }) => { const [em, sg] = (p.edgeMat?.[k ?? p.edges.indexOf(e)] || '').split('\n'); return butt(em || `Кромка ПВХ ${p.decorName} ${fmtMm(e)} мм`, sg || `${fmtMm(e)}/${Math.round(p.T + 5)}`, i, em ? 0 : e); });
  const panel = (p) => {
    const ax = thinAxis(p), b = p.b3d;
    const matName = b3dMat(p);
    mats.add(matName);
    const mat = b && b.mat && b.mat.split('\r')[0] === matName ? b.mat : matName;
    const head = [int('Type', 4002), str('Name', p.label || p.name), str('ArtPos', p.art || artOf.get(p.key) || ''), int('ID', id++)];
    const keep = b ? unpackNode(b.keep).c : [];
    const pick = (...ks) => keep.filter((n) => ks.includes(n.n));
    const touched = p.at || JSON.stringify([m.shape?.[p.key] || null, m.ops?.[p.key] || null]) !== (b?.sig || '[null,null]'); // форму или обработку поменяли у нас
    // деталь из Базиса того же размера — как была, только сдвинута
    if (b && !touched && ax === b.ax0 && near(p.box.slice(3), b.box0.slice(3))) {
      const d = [0, 1, 2].map((i) => p.box[i] - b.box0[i]);
      const el = decodeContour(fromB64(b.contour));
      const sd = sidesOf({ box: b.box0, ax: 'xyz'.indexOf(b.ax0), tilt: m.shape?.[p.key]?.tilt, th: b.th, T: b.T, el, L: p.L, Wd: p.Wd }), order = el.length === 4 && [0, 1, 2, 3].every((k) => sd.includes(k)) ? [0, 1, 2, 3].map((k) => sd.indexOf(k)) : null;
      const same = near(p.edges, b.edges0, 1e-6);
      const butts = same || !order ? pick('Butts') : [obj('Butts', genButts(p, order))];
      rep.panels++;
      return obj('Obj', [...head, ...pick('Color'), trans(b.T.p.map((v, i) => v + d[i] + G[i]), b.T.q), ...pick('Params'), str('Mat', mat), dbl('Thick', b.th), ...pick('TexDir', 'TexAngle'), bin('Contour', fromB64(b.contour)), ...butts, ...pick('Cuts', 'Plastics')]);
    }
    // своя или изменённая деталь: контур с дугами и вырезами, пазы, кромка, наклон — b3dgeom.js
    const g = b3dGeom(p, G), name = p.label || p.name;
    g.lost.forEach((t) => rep.lost.push(`${name}: ${t}`));
    if (b && p.cuts) rep.lost.push(`${name}: сложный паз из исходного файла (деталь изменена)`);
    if (g.kind === 'profile') { // гнутая облицовка, дверь или рёбра — профиль: контур в плане, вытянутый по высоте
      rep.profiles++;
      return obj('Obj', [int('Type', 2004), str('Name', name), int('ID', id++), trans(g.p, g.q), str('Mat', mat), dbl('MtWidth', p.T), dbl('Thickness', g.T), bin('Contour', encodeContour(g.els)), obj('ClipPlanes', [])]);
    }
    rep.panels++; rep.cuts += g.cuts.length; rep.shaped += g.els.length !== 4 || !!p.tilt;
    const tex = b ? pick('TexDir', 'TexAngle') : [int('TexDir', grainDir(p, g))];
    const cut = (c) => obj('Cut', [str('Name', c.name), N('Elem', 4, -1), dbl('Thick', 0), bin('Contour', encodeContour(c.prof)), bin('Trajectory', encodeContour(c.path))]);
    return obj('Obj', [...head, ...pick('Color'), trans(g.p, g.q), str('Mat', mat), dbl('Thick', g.T), ...tex, bin('Contour', encodeContour(g.els)), obj('Butts', ownButts(p, g)), ...(g.cuts.length ? [obj('Cuts', g.cuts.map(cut))] : []), ...pick('Plastics')]);
  };
  // штанга как профиль Базиса: круг Ø25, вытянут вдоль X
  const nameOfItem = (it, b) => b.parts.find((p) => p.item === it.it.id)?.module || 'Модуль';
  const railObj = (e, at) => {
    const o = new Out(); o.u32(1); o.byte(0x11); o.f64(0); o.f64(0); o.f64(12.5);
    let P = [e.x0, e.y, e.z], Q = [0, S, 0, S];
    if (at) { const a = ((at.r || 0) * Math.PI) / 360, q = [0, Math.sin(a), 0, Math.cos(a)]; P = qrot(q, P).map((v, i) => v + at.O[i]); Q = qmul(q, Q); }
    return obj('Obj', [int('Type', 2004), str('Name', 'Штанга'), int('ID', id++), trans(P.map((v, i) => v + G[i]), Q), str('Mat', 'Труба круглая D25 мм хром'), dbl('MtWidth', 25), dbl('Thickness', e.x1 - e.x0), bin('Contour', o.result()), obj('ClipPlanes', [])]);
  };

  // слои и группы
  const layers = new Map();
  const tree = () => ({ groups: new Map(), objs: [] });
  const place = (layer, path, node) => {
    if (!layers.has(layer)) layers.set(layer, tree());
    let g = layers.get(layer);
    for (const k of path) { if (!g.groups.has(k)) g.groups.set(k, tree()); g = g.groups.get(k); }
    g.objs.push(node);
  };
  const ownPath = (p) => {
    if (p.name === 'Дверь' || p.name === 'Дверь-купе' || p.mech) return [`${p.name === 'Дверь-купе' ? 'Дверь-купе' : DOOR_GROUP[p.hinge === 'r' ? 'r' : 'l']}#${p.key}`];
    const key = p.key0 || p.key || '', sec = /^s(\d+)-/.exec(key), dr = /-[di](\d+)(?:-|$)/.exec(key);
    const path = sec ? [`Секция ${+sec[1] + 1}#s${sec[1]}`] : [];
    if (dr) path.push(`Ящик ${+dr[1] + 1}#${key.slice(0, dr.index + dr[0].length)}`);
    return path;
  };
  const parts = built.parts.filter((p) => p.box && p.box.slice(3).every((v) => v > 0.05));
  for (const p of parts) {
    const inRoom = p.item != null || p.module, own = p.b3d && !inRoom, layer = own ? p.b3d.layer : p.mat === 'front' ? 'Фасад' : 'Корпус'; // '' — прямо в модели, без слоя
    place(layer, own ? p.b3d.group : [...(inRoom ? [`${p.module || p.name}#${p.item ?? 'room'}`] : []), ...ownPath(p)], panel(p));
  }
  const secPath = (e) => (e.sec != null ? [`Секция ${e.sec + 1}#s${e.sec}`] : []);
  for (const e of built.extras || []) if (e.type === 'rail') place('Корпус', secPath(e), railObj(e));
  for (const it of built.items || []) for (const e of it.built?.extras || []) if (e.type === 'rail') place('Корпус', [`${nameOfItem(it, built)}#${it.it.id}`, ...secPath(e)], railObj(e, it)); // штанги модулей помещения
  for (const x of side?.extras || []) {
    const n = x.node; // фурнитура и прочее — на своих исходных местах
    place(x.layer ?? 'Корпус', x.path || [], n);
  }
  const emit = (g) => [...g.objs, ...[...g.groups].map(([k, sub]) => obj('Obj', [int('Type', 1005), str('Name', k.split('#')[0]), int('ID', id++), ident(), dbl('JointLength', 0), obj('Objs', emit(sub))]))];
  const order = ['Корпус', 'Фасад', ...[...layers.keys()].filter((k) => k && k !== 'Корпус' && k !== 'Фасад')].filter((k) => layers.has(k));
  const layerObj = (name) => obj('Obj', [int('Type', 1002), str('Name', name), int('ID', id++), int('Color', name === 'Фасад' ? 16711680 : 0), ident(), obj('Objs', emit(layers.get(name)))]);
  const frame = obj('Obj', [int('Type', 1001), str('Name', 'Габаритная рамка'), int('ID', id++), int('Color', 15780518), ident(), dbl('Width', m.W), dbl('Height', m.H), dbl('Depth', m.D), dbl('GridSize', 0), dbl('LDistance', 200)]);
  const model = obj('Model', [frame, ...order.map(layerObj), ...(layers.has('') ? emit(layers.get('')) : [])]);
  const name = m.name || 'Изделие', code = m.b3dArticle?.code || name;
  const hwRows = rows?.length ? rows : Object.entries(built.hardware || {}).map(([name, n]) => ({ name, n }));
  const hwXml = hwRows.map(({ name: k, n, art, unit }) => `<Material><ParentID_GR>0</ParentID_GR><ParentGroupName/>${art ? `<Article>${xml(art)}</Article>` : '<Article/>'}<Name>${xml(k)}</Name><CountByCalcul>0</CountByCalcul><CountByAttend>0</CountByAttend><CountHand>${n}</CountHand><CountAdditional>0</CountAdditional><OutputNorm>0</OutputNorm><ClassLabel/><PriceEstimate>0</PriceEstimate><OrderCount>1</OrderCount><CountByRounding>${n}</CountByRounding><PriceRounding>0</PriceRounding><Note/><Sync_External/><Measure>${xml(unit || 'шт')}</Measure><Price>0</Price><Coef>1</Coef><ModeRound>-1</ModeRound><WeightByCalcul>0</WeightByCalcul></Material>`).join('');
  // смета: из исходного файла Базиса (с артикулами и ценами), иначе — наша фурнитура
  const estimate = side?.estimate || `<Estimate><Order><OrderCount>1</OrderCount><OrderName/><ProductName>${xml(name)}</ProductName><ProductArticle>${xml(code)}</ProductArticle><CustomerName/><CreatorName/></Order><Materials>${hwXml}</Materials><Operations></Operations><Costs></Costs><OutForms></OutForms></Estimate>`;
  const camera = obj('Camera', [dbl('AngleX', 20), dbl('AngleY', -20), dbl('MoveX', 0), dbl('MoveY', 0), dbl('Scale', 0.0004), obj('FixedPos', [dbl('x', 0), dbl('y', 0), dbl('z', 0)]), dbl('PerspAspect', 5), obj('NavPos', [dbl('x', 0), dbl('y', 0), dbl('z', 0)]), dbl('NavAngleOfView', 60), obj('NavRot', [dbl('x', 0.17101007166283436), dbl('y', -0.1710100716628344), dbl('z', -0.030153689607045835), dbl('q', 0.9698463103929543)])]);
  const doc = obj('Document', [
    int('VersionMajor', 11), int('VersionMinor', 14), bin('Estimate', utf8(estimate)), obj('FurnList', []), model,
    obj('ModelParams', [str('Name', 'Model'), obj('Params', [N('CuttingInfo', 8, new Uint8Array(0))])]), camera,
    obj('Undo', [int('ActiveIndex', 0), int('FirstOperationNumber', 1), str('StartName', 'Новая модель'), obj('Operations', [])]),
  ]);
  const header = obj('Header', [
    int('Version', 14), bin('Thumbnail', thumbnail || TINY_PNG),
    obj('Article', [str('Name', name), int('ID', 5), str('Code', code), dbl('LDistance', 0), dbl('LDistance.Min', 0), dbl('LDistance.Max', 0), bool('Furniture', true), int('FileType', 1),
      obj('ExtraInfo', [obj('Drawings', [obj('Materials', [...mats].map((s) => obj(null, [str('Name', s)])))])]), obj('RotationList', [])]),
  ]);
  if (report) Object.assign(report, rep, { lost: [...new Set(rep.lost)] });
  return writeB3D({ header, doc });
}
// прозрачная картинка 1×1, если снимка нет
const TINY_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
