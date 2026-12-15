// BIM-форматы, которые отдают сайты производителей (BIMobject и др.), без интернета и без чужих программ:
//  • GSM (ArchiCAD) — настоящая 3D-форма: читаем 3D-скрипт GDL (VERT/EDGE/PGON/BODY, BLOCK, CYLIND, PRISM_…,
//    перемещения и повороты) и картинку-превью;
//  • IFC — настоящая форма: свой небольшой разбор STEP (грани, наборы треугольников, выдавливание профилей,
//    повторяющиеся элементы, цвета);
//  • RFA (Revit), DWG (AutoCAD), SKP (SketchUp) — сама форма хранится в закрытом виде, поэтому берём то,
//    что можно прочитать честно: название, производителя, размеры (Revit) и картинку-превью. В помещении
//    такая модель стоит коробкой нужного размера.
// Все функции чистые (байты → данные), тестируются в Node. Координаты на выходе — мм, оси как у нас:
// x — ширина, y — вверх, z — к зрителю (в GDL и IFC «вверх» — это Z, поэтому (x, y, z) → (x, z, −y)).
import { ShapeUtils, Vector2 } from 'three';
import { unzlibSync, inflateSync } from 'fflate';

const td8 = (u8) => new TextDecoder('utf-8').decode(u8);
const u32 = (u8, o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
const u16 = (u8, o) => u8[o] | (u8[o + 1] << 8);
const ascii = (u8, o, n) => String.fromCharCode(...u8.subarray(o, o + n));
const hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

// PNG внутри произвольных байтов: от сигнатуры до IEND
export function findPng(u8, from = 0) {
  for (let i = from; i < u8.length - 8; i++) {
    if (u8[i] === 0x89 && u8[i + 1] === 0x50 && u8[i + 2] === 0x4e && u8[i + 3] === 0x47 && u8[i + 4] === 0x0d && u8[i + 5] === 0x0a) {
      for (let j = i + 8; j <= u8.length - 8; j++) {
        if (u8[j] === 0x49 && u8[j + 1] === 0x45 && u8[j + 2] === 0x4e && u8[j + 3] === 0x44) return u8.slice(i, j + 8);
      }
      return null;
    }
  }
  return null;
}

// ---------- геометрия: треугольники по материалам ----------
function makeSink() {
  const groups = new Map();
  return {
    tri(mat, color, a, b, c) {
      let g = groups.get(mat);
      if (!g) { g = { name: mat, color, pos: [] }; groups.set(mat, g); }
      // в наши оси: (x, y, z) → (x, z, −y), миллиметры
      for (const p of [a, b, c]) g.pos.push(p[0], p[2], -p[1]);
    },
    out() { return [...groups.values()].filter((g) => g.pos.length).map((g) => ({ name: g.name, color: g.color, pos: Float32Array.from(g.pos) })); },
  };
}
// многоугольник (контур + отверстия) → треугольники; точки 3D в одной плоскости
function polyTris(outer, holes = []) {
  if (outer.length < 3) return [];
  if (outer.length === 3 && !holes.length) return [[outer[0], outer[1], outer[2]]];
  const n = [0, 0, 0];
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], b = outer[(i + 1) % outer.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
  const [i0, i1] = ax === 0 ? [1, 2] : ax === 1 ? [2, 0] : [0, 1];
  const v2 = (p) => new Vector2(p[i0], p[i1]);
  const all = [...outer, ...holes.flat()];
  try {
    const tris = ShapeUtils.triangulateShape(outer.map(v2), holes.map((h) => h.map(v2)));
    const flip = n[ax] < 0; // порядок обхода сохраняем, чтобы нормали смотрели наружу
    return tris.map(([a, b, c]) => (flip ? [all[a], all[c], all[b]] : [all[a], all[b], all[c]]));
  } catch (e) {
    const out = [];
    for (let i = 1; i < outer.length - 1; i++) out.push([outer[0], outer[i], outer[i + 1]]);
    return out;
  }
}

// цвет по имени материала (настоящих цветов в GSM нет — они в библиотеке ArchiCAD)
export function matColor(name) {
  const s = String(name || '').toLowerCase();
  if (/glass|стекл|glas/.test(s)) return '#b9d3dc';
  if (/frame|leg|metal|steel|chrome|alu|base|рам|ножк|метал/.test(s)) return '#3b3e44';
  if (/seat|fabric|textile|uphol|cushion|cloth|sofa|ткан|обив|сиден/.test(s)) return '#8f8a96';
  if (/wood|oak|ash|walnut|beech|дерев|дуб/.test(s)) return '#a77c52';
  if (/leather|кож/.test(s)) return '#5b4032';
  if (/white|бел/.test(s)) return '#eceae6';
  if (/black|черн/.test(s)) return '#26282c';
  return '#c9ccd1';
}

// ---------- GSM (ArchiCAD library part) ----------
// Файл: «WW» + каталог разделов (подпись 4 байта, смещение, длина); раздел: подпись, «WW», версия, длина, номер — 16 байт.
export function gsmSections(u8) {
  const out = {};
  for (let o = 0; o + 16 <= u8.length && o < 4096; o += 16) {
    const sig = ascii(u8, o, 4);
    if (!/^[A-Z0-9]{4}$/.test(sig)) continue;
    const off = u32(u8, o + 4), len = u32(u8, o + 8);
    if (off < 16 || off + len > u8.length || len < 16 || ascii(u8, off, 4) !== sig) continue;
    if (!out[sig]) out[sig] = u8.subarray(off + 16, off + len);
  }
  return out;
}
function textOf(u8) {
  let d = u8;
  const looksText = (x) => { let bad = 0; for (let i = 0; i < Math.min(x.length, 400); i++) if (x[i] < 9 && x[i] !== 0) bad++; return bad < 4; };
  if (!looksText(d)) { for (const f of [unzlibSync, inflateSync]) { try { const z = f(d); if (looksText(z)) { d = z; break; } } catch (e) { /* не сжато так */ } } }
  if (d[0] === 0xff && d[1] === 0xfe) return new TextDecoder('utf-16le').decode(d.subarray(2));
  return td8(d).replace(/^﻿/, '');
}
export function readGsm(u8) {
  if (u8[0] !== 0x57 || u8[1] !== 0x57) throw new Error('это не объект ArchiCAD (.gsm)');
  const s = gsmSections(u8);
  // CSD3 = 3D-скрипт, FFIG = картинка-превью
  if (!s.CSD3) throw new Error('в объекте ArchiCAD нет 3D-скрипта');
  const script = textOf(s.CSD3);
  let preview = null;
  if (s.FFIG) { const p = findPng(s.FFIG); if (p) preview = { mime: 'image/png', bytes: p }; }
  const r = runGdl(script, { params: gsmParams(s) });
  return { ...r, preview, script };
}
// значения параметров по умолчанию (A, B, ZZYZX и числа) — для скриптов, где размеры заданы параметрами
function gsmParams(s) {
  const p = {};
  const pard = s.DRAP;
  if (!pard) return p;
  try {
    // запись параметра: 4 байта тип, 32 байта имя ASCII, ... 8 байт double — точного описания нет, ищем имена и числа рядом
    const txt = ascii(pard, 0, pard.length);
    for (const m of txt.matchAll(/([A-Za-z_][A-Za-z0-9_~]{0,31})\0/g)) {
      const at = m.index + m[0].length;
      const name = m[1].toLowerCase();
      if (!['a', 'b', 'zzyzx'].includes(name)) continue;
      for (let k = at; k < Math.min(at + 64, pard.length - 8); k++) {
        const v = new DataView(pard.buffer, pard.byteOffset + k, 8).getFloat64(0, true);
        if (v > 0.01 && v < 20) { p[name] = v; break; }
      }
    }
  } catch (e) { /* без параметров */ }
  return p;
}

// --- маленький интерпретатор GDL: только то, что нужно для формы ---
function tokenize(src) {
  const t = [];
  const re = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|("[^"]*"|'[^']*'|`[^`]*`|“[^”]*”)|([A-Za-z_~][A-Za-z0-9_~]*)|(<=|>=|<>|[-+*/^=<>#(),\[\]&|@]))/y;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < src.length && (m = re.exec(src))) {
    if (m[1] !== undefined) t.push({ n: parseFloat(m[1]) });
    else if (m[2] !== undefined) t.push({ s: m[2].slice(1, -1) });
    else if (m[3] !== undefined) t.push({ id: m[3] });
    else if (m[4] !== undefined) t.push({ op: m[4] });
    else break;
  }
  return t;
}
// строки программы → инструкции с метками
function gdlLines(text) {
  const raw = text.replace(/\r\n?/g, '\n').split('\n').map((l) => {
    let q = null, out = '';
    for (const ch of l) { if (q) { out += ch; if (ch === q) q = null; continue; } if (ch === '!') break; if (ch === '"' || ch === "'") q = ch; out += ch; }
    return out.trim();
  });
  const st = [];
  let acc = '';
  for (const l of raw) {
    acc = acc ? `${acc} ${l}` : l;
    if (/,$/.test(acc)) continue; // продолжение на следующей строке
    if (acc) st.push(acc);
    acc = '';
  }
  if (acc) st.push(acc.replace(/,$/, ''));
  const prog = [], labels = new Map();
  for (let l of st) {
    const lab = /^(\d+|"[^"]+")\s*:(?!=)\s*(.*)$/.exec(l);
    if (lab) { labels.set(lab[1].replace(/"/g, ''), prog.length); l = lab[2]; if (!l) continue; }
    prog.push(l);
  }
  return { prog, labels };
}
const FN = {
  SIN: (x) => Math.sin((x * Math.PI) / 180), COS: (x) => Math.cos((x * Math.PI) / 180), TAN: (x) => Math.tan((x * Math.PI) / 180),
  ATN: (x) => (Math.atan(x) * 180) / Math.PI, ACS: (x) => (Math.acos(x) * 180) / Math.PI, ASN: (x) => (Math.asin(x) * 180) / Math.PI,
  SQR: Math.sqrt, ABS: Math.abs, INT: Math.floor, ROUND_INT: Math.round, CEIL: Math.ceil, SGN: Math.sign, EXP: Math.exp, LOG: Math.log10, LGT: Math.log10,
  MIN: Math.min, MAX: Math.max, PI: () => Math.PI, NOT: (x) => (x ? 0 : 1), STR: (x) => String(x), STRLEN: (s) => String(s).length,
};
function makeExpr(tokens, vars) {
  let i = 0;
  const peek = () => tokens[i], isOp = (o) => tokens[i]?.op === o, isKw = (k) => tokens[i]?.id?.toUpperCase() === k;
  const val = (v) => (typeof v === 'string' ? v : +v || 0);
  function prim() {
    const t = tokens[i++];
    if (!t) return 0;
    if (t.n !== undefined) return t.n;
    if (t.s !== undefined) return t.s;
    if (t.op === '(') { const v = or(); if (isOp(')')) i++; return v; }
    if (t.op === '-') return -val(prim());
    if (t.op === '+') return val(prim());
    if (t.id) {
      const u = t.id.toUpperCase();
      if (u === 'NOT') return val(cmp()) ? 0 : 1;
      if (isOp('(') && FN[u]) { i++; const a = []; if (!isOp(')')) { a.push(or()); while (isOp(',')) { i++; a.push(or()); } } if (isOp(')')) i++; return FN[u](...a.map(val)); }
      if (u === 'PI') return Math.PI;
      let v = vars[t.id.toLowerCase()];
      if (isOp('[')) { i++; const k = val(or()); if (isOp(',')) { i++; or(); } if (isOp(']')) i++; v = Array.isArray(v) ? v[k] : 0; }
      return v === undefined ? 0 : v;
    }
    return 0;
  }
  function pow() { let v = prim(); while (isOp('^')) { i++; v = val(v) ** val(prim()); } return v; }
  function mul() { let v = pow(); for (;;) { if (isOp('*')) { i++; v = val(v) * val(pow()); } else if (isOp('/')) { i++; const d = val(pow()); v = d ? val(v) / d : 0; } else if (isKw('MOD') || isOp('%')) { i++; const d = val(pow()); v = d ? val(v) % d : 0; } else return v; } }
  function add() { let v = mul(); for (;;) { if (isOp('+')) { i++; const w = mul(); v = typeof v === 'string' || typeof w === 'string' ? `${v}${w}` : v + w; } else if (isOp('-')) { i++; v = val(v) - val(mul()); } else return v; } }
  function cmp() {
    let v = add();
    for (;;) {
      const o = peek()?.op;
      if (!['=', '<', '>', '<=', '>=', '<>', '#'].includes(o)) return v;
      i++;
      const w = add();
      const eq = typeof v === 'string' || typeof w === 'string' ? String(v) === String(w) : Math.abs(v - w) < 1e-9;
      v = o === '=' ? +eq : o === '<>' || o === '#' ? +!eq : o === '<' ? +(v < w) : o === '>' ? +(v > w) : o === '<=' ? +(v <= w) : +(v >= w);
    }
  }
  function and() { let v = cmp(); while (isKw('AND') || isOp('&')) { i++; const w = cmp(); v = +(val(v) && val(w)); } return v; }
  function or() { let v = and(); while (isKw('OR') || isKw('EXOR') || isOp('|') || isOp('@')) { const x = isKw('EXOR') || isOp('@'); i++; const w = and(); v = x ? +(!!val(v) !== !!val(w)) : +(val(v) || val(w)); } return v; }
  return { or, at: () => i, set: (k) => { i = k; }, peek, isOp, isKw, val, done: () => i >= tokens.length };
}

// матрица 3×4 (строки), применяется к точке справа
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mmul = (a, b) => [
  a[0] * b[0] + a[1] * b[4] + a[2] * b[8], a[0] * b[1] + a[1] * b[5] + a[2] * b[9], a[0] * b[2] + a[1] * b[6] + a[2] * b[10], a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3],
  a[4] * b[0] + a[5] * b[4] + a[6] * b[8], a[4] * b[1] + a[5] * b[5] + a[6] * b[9], a[4] * b[2] + a[5] * b[6] + a[6] * b[10], a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7],
  a[8] * b[0] + a[9] * b[4] + a[10] * b[8], a[8] * b[1] + a[9] * b[5] + a[10] * b[9], a[8] * b[2] + a[9] * b[6] + a[10] * b[10], a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11],
];
const tp = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const rot = (ax, deg) => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  if (ax === 'x') return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
  if (ax === 'y') return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};

// Выполнить 3D-скрипт. Возвращает { groups, skipped, bodies }. Единицы GDL — метры, на выходе мм.
export function runGdl(text, { params = {}, maxSteps = 3e6 } = {}) {
  const { prog, labels } = gdlLines(text);
  const vars = { a: params.a ?? 1, b: params.b ?? 1, zzyzx: params.zzyzx ?? 1, ...params, gs_resol: '', gs_detlevel_3d: 'Detailed', gs_shadow: 1 };
  const sink = makeSink(), skipped = new Map();
  const K = 1000; // м → мм
  let stack = [], M = ID, mat = 'material', bodies = 0;
  let V = [], E = [], P = [];
  const pushT = (t) => { stack.push(t); M = mmul(M, t); };
  const recompute = () => { M = stack.reduce((a, t) => mmul(a, t), ID); };
  const emit = (tris) => { const c = matColor(mat); for (const t of tris) sink.tri(mat, c, t[0].map((v) => v * K), t[1].map((v) => v * K), t[2].map((v) => v * K)); };
  const flush = () => {
    for (const pg of P) {
      const loops = [[]];
      for (const e of pg) {
        if (e === 0) { loops.push([]); continue; }
        const ed = E[Math.abs(e) - 1];
        if (!ed) continue;
        const v = V[(e > 0 ? ed[0] : ed[1]) - 1];
        if (v) loops[loops.length - 1].push(v);
      }
      const [outer, ...holes] = loops.filter((l) => l.length >= 3);
      if (outer) emit(polyTris(outer, holes));
    }
    if (P.length) bodies++;
    V = []; E = []; P = [];
  };
  const W = (p) => tp(M, p);
  const box = (x0, y0, z0, x1, y1, z1) => {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(W);
    for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) emit([[c[f[0]], c[f[1]], c[f[2]]], [c[f[0]], c[f[2]], c[f[3]]]]);
  };
  const prism = (pts, z0, z1) => {
    if (pts.length < 3) return;
    const bot = pts.map(([x, y]) => W([x, y, z0])), top = pts.map(([x, y]) => W([x, y, z1]));
    emit(polyTris(bot.slice().reverse())); emit(polyTris(top));
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; emit([[bot[i], bot[j], top[j]], [bot[i], top[j], top[i]]]); }
  };
  const revolveCone = (h, r1, r2, n = 24) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI;
      const p = (r, a, z) => W([r * Math.cos(a), r * Math.sin(a), z]);
      emit([[p(r1, a0, 0), p(r1, a1, 0), p(r2, a1, h)], [p(r1, a0, 0), p(r2, a1, h), p(r2, a0, h)]]);
      if (r1 > 0) emit([[W([0, 0, 0]), p(r1, a1, 0), p(r1, a0, 0)]]);
      if (r2 > 0) emit([[W([0, 0, h]), p(r2, a0, h), p(r2, a1, h)]]);
    }
  };
  const sphere = (r, n = 16) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const q = (a, b) => W([r * Math.sin(a) * Math.cos(b), r * Math.sin(a) * Math.sin(b), r * Math.cos(a)]);
      const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, b0 = (j / (2 * n)) * 2 * Math.PI, b1 = ((j + 1) / (2 * n)) * 2 * Math.PI;
      emit([[q(a0, b0), q(a1, b0), q(a1, b1)], [q(a0, b0), q(a1, b1), q(a0, b1)]]);
    }
  };
  // разбор строки: имя команды + выражения через запятую
  const calls = [], loops = [];
  let pc = 0, steps = 0;
  const argsOf = (tok, from) => { const x = makeExpr(tok, vars); x.set(from); const a = []; if (x.done()) return a; a.push(x.val(x.or())); while (x.isOp(',')) { x.set(x.at() + 1); a.push(x.val(x.or())); } return a; };
  const skipBlock = (fromPc, stopAtElse) => {
    // от IF без инструкции после THEN — до ELSE/ENDIF этого уровня
    let depth = 0;
    for (let k = fromPc; k < prog.length; k++) {
      const w = prog[k].trim().toUpperCase();
      if (/^IF\b.*\bTHEN\s*$/.test(w)) depth++;
      else if (/^ENDIF\b/.test(w)) { if (!depth) return k + 1; depth--; } else if (stopAtElse && /^ELSE\s*$/.test(w) && !depth) return k + 1;
    }
    return prog.length;
  };
  const jump = (lab) => { const k = labels.get(String(lab).replace(/\.0+$/, '')); return k === undefined ? null : k; };
  function exec(line) {
    const tok = tokenize(line);
    if (!tok.length) return;
    const head = tok[0].id ? tok[0].id.toUpperCase() : '';
    // присваивание
    if (tok[0].id && (tok[1]?.op === '=' || tok[1]?.op === '[') && !['IF', 'FOR', 'NEXT', 'GOSUB', 'GOTO'].includes(head)) {
      let k = 1, idx = null;
      if (tok[1].op === '[') { const x = makeExpr(tok, vars); x.set(2); idx = x.val(x.or()); k = x.at(); while (tok[k] && tok[k].op !== ']') k++; k++; }
      if (tok[k]?.op === '=') { const x = makeExpr(tok, vars); x.set(k + 1); const v = x.or(); const n = tok[0].id.toLowerCase(); if (idx === null) vars[n] = v; else { if (!Array.isArray(vars[n])) vars[n] = []; vars[n][idx] = v; } return; }
    }
    const a = () => argsOf(tok, 1);
    switch (head) {
      case 'IF': {
        const x = makeExpr(tok, vars); x.set(1);
        const c = x.val(x.or());
        let k = x.at();
        if (tok[k]?.id?.toUpperCase() === 'THEN') k++; else if (tok[k]?.id?.toUpperCase() === 'GOTO') k++;
        const rest = tok.slice(k);
        if (!rest.length) { if (!c) pc = skipBlock(pc, true); return; } // блочный IF
        const ei = rest.findIndex((t) => t.id?.toUpperCase() === 'ELSE');
        const part = c ? (ei < 0 ? rest : rest.slice(0, ei)) : (ei < 0 ? [] : rest.slice(ei + 1));
        if (!part.length) return;
        if (part.length === 1 && (part[0].n !== undefined || part[0].s !== undefined)) { const j = jump(part[0].n ?? part[0].s); if (j !== null) pc = j; return; }
        exec(line.slice(0, 0) + untok(part));
        return;
      }
      case 'ELSE': pc = skipBlock(pc, false); return;
      case 'ENDIF': return;
      case 'FOR': {
        const n = tok[1].id.toLowerCase(), x = makeExpr(tok, vars); x.set(3);
        const from = x.val(x.or()); let to = 0, step = 1;
        if (x.isKw('TO')) { x.set(x.at() + 1); to = x.val(x.or()); }
        if (x.isKw('STEP')) { x.set(x.at() + 1); step = x.val(x.or()) || 1; }
        vars[n] = from;
        if ((step > 0 && from > to) || (step < 0 && from < to)) { let d = 0; for (let k = pc; k < prog.length; k++) { const w = prog[k].trim().toUpperCase(); if (/^FOR\b/.test(w)) d++; else if (/^NEXT\b/.test(w)) { if (!d) { pc = k + 1; return; } d--; } } pc = prog.length; return; }
        loops.push({ n, to, step, at: pc });
        return;
      }
      case 'NEXT': {
        const L = loops[loops.length - 1];
        if (!L) return;
        vars[L.n] += L.step;
        if ((L.step > 0 && vars[L.n] <= L.to + 1e-9) || (L.step < 0 && vars[L.n] >= L.to - 1e-9)) pc = L.at; else loops.pop();
        return;
      }
      case 'WHILE': case 'ENDWHILE': case 'DO': case 'REPEAT': case 'UNTIL': skipped.set(head, (skipped.get(head) || 0) + 1); return;
      case 'GOSUB': { const j = jump(a()[0]); if (j !== null) { calls.push(pc); pc = j; } return; }
      case 'GOTO': { const j = jump(a()[0]); if (j !== null) pc = j; return; }
      case 'RETURN': if (calls.length) pc = calls.pop(); else pc = prog.length; return;
      case 'END': case 'EXIT': pc = prog.length; return;
      // перемещения
      case 'ADD': { const [x = 0, y = 0, z = 0] = a(); pushT([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); return; }
      case 'ADDX': pushT([1, 0, 0, a()[0] || 0, 0, 1, 0, 0, 0, 0, 1, 0]); return;
      case 'ADDY': pushT([1, 0, 0, 0, 0, 1, 0, a()[0] || 0, 0, 0, 1, 0]); return;
      case 'ADDZ': pushT([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, a()[0] || 0]); return;
      case 'MUL': { const [x = 1, y = 1, z = 1] = a(); pushT([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); return; }
      case 'MULX': pushT([a()[0] ?? 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]); return;
      case 'MULY': pushT([1, 0, 0, 0, 0, a()[0] ?? 1, 0, 0, 0, 0, 1, 0]); return;
      case 'MULZ': pushT([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, a()[0] ?? 1, 0]); return;
      case 'ROTX': pushT(rot('x', a()[0] || 0)); return;
      case 'ROTY': pushT(rot('y', a()[0] || 0)); return;
      case 'ROTZ': pushT(rot('z', a()[0] || 0)); return;
      case 'ROT': { const [x = 0, y = 0, z = 1, d = 0] = a(); const l = Math.hypot(x, y, z) || 1, u = [x / l, y / l, z / l], r = (d * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), t = 1 - c; pushT([t * u[0] * u[0] + c, t * u[0] * u[1] - s * u[2], t * u[0] * u[2] + s * u[1], 0, t * u[0] * u[1] + s * u[2], t * u[1] * u[1] + c, t * u[1] * u[2] - s * u[0], 0, t * u[0] * u[2] - s * u[1], t * u[1] * u[2] + s * u[0], t * u[2] * u[2] + c, 0]); return; }
      case 'XFORM': { const v = a(); if (v.length >= 12) pushT(v.slice(0, 12)); return; }
      case 'DEL': {
        if (tok[1]?.id?.toUpperCase() === 'TOP') { stack = []; recompute(); return; }
        const n = Math.max(0, Math.round(a()[0] ?? 1)); stack.splice(Math.max(0, stack.length - n), n); recompute(); return;
      }
      case 'MATERIAL': { const t = tok[1]; mat = t?.id || (t?.s !== undefined ? t.s : String(a()[0] ?? 'material')); return; }
      // примитивы
      case 'VERT': case 'TEVE': { const [x = 0, y = 0, z = 0] = a(); V.push(W([x, y, z])); return; }
      case 'VECT': case 'COOR': case 'PIPG': case 'NOD': case 'NODE': return;
      case 'EDGE': { const [v1, v2] = a(); E.push([v1, v2]); return; }
      case 'PGON': { const v = a(); const n = v[0] | 0; P.push(v.slice(3, 3 + n)); return; }
      case 'BODY': case 'BASE': flush(); return;
      // тела
      case 'BLOCK': case 'BRICK': { const [x = 0, y = 0, z = 0] = a(); box(0, 0, 0, x, y, z); return; }
      case 'CYLIND': { const [h = 0, r = 0] = a(); revolveCone(h, r, r); return; }
      case 'CONE': { const [h = 0, r1 = 0, r2 = 0] = a(); revolveCone(h, r1, r2); return; }
      case 'SPHERE': sphere(a()[0] || 0); return;
      case 'ELLIPS': { const [h = 0, r = 0] = a(); pushT([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, r ? h / r : 1, 0]); sphere(r); stack.pop(); recompute(); return; }
      case 'PRISM': case 'PRISM_': case 'CPRISM_': case 'BPRISM_': case 'FPRISM_': case 'HPRISM_': case 'CPRISM_{2}': {
        const v = a(); let k = 0;
        if (head === 'CPRISM_' || head === 'BPRISM_') k = 3; else if (head === 'FPRISM_' || head === 'HPRISM_') k = 4;
        const n = v[k] | 0, h = v[k + 1] || 0, per = head === 'PRISM' ? 2 : 3;
        if (head === 'FPRISM_' || head === 'HPRISM_') k += 2; // толщина и угол фаски
        const pts = [];
        for (let i = 0; i < n; i++) {
          const x = v[k + 2 + i * per], y = v[k + 3 + i * per], s = per === 3 ? v[k + 4 + i * per] : 0;
          if (x === undefined) break;
          if (per === 3 && (s === -1 || s >= 900)) { if (s === -1) break; continue; } // конец контура / дуги — без отверстий
          pts.push([x, y]);
        }
        if (pts.length > 1 && Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-9 && Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-9) pts.pop();
        prism(pts, 0, h);
        return;
      }
      case 'SLAB': case 'SLAB_': {
        const v = a(), n = v[0] | 0, per = head === 'SLAB' ? 3 : 4, pts = [];
        for (let i = 0; i < n; i++) pts.push([v[2 + i * per], v[3 + i * per], v[4 + i * per]]);
        const h = v[1] || 0;
        if (pts.length >= 3) { const b0 = pts.map(W), t0 = pts.map(([x, y, z]) => W([x, y, z + h])); emit(polyTris(b0.slice().reverse())); emit(polyTris(t0)); for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; emit([[b0[i], b0[j], t0[j]], [b0[i], t0[j], t0[i]]]); } }
        return;
      }
      default:
        if (/^(HOTSPOT|HOTSPOT2|PEN|LINE_TYPE|RESOL|TOLER|RADIUS|SHADOW|MODEL|DEFINE|SET|PRINT|LIBRARYGLOBAL|PARAMETERS|VALUES|LOCK|HIDEPARAMETER|CALL|PUT|GET|USE|DIM|FILL|SECT_FILL|PROJECT2|ADD2|ROT2|MUL2|LINE2|RECT2|POLY2|POLY2_|ARC2|CIRCLE2|TEXT2|HOTLINE2|HOTARC2|PICTURE|FRAGMENT2|UI_.*|REQUEST|IND|BINARY|GROUP|ENDGROUP|PLACEGROUP|KILLGROUP|ADDGROUP|SUBGROUP|ISECTGROUP|SWEEPGROUP)$/.test(head)) {
          if (head === 'CALL' || /GROUP$/.test(head) || head === 'BINARY') skipped.set(head, (skipped.get(head) || 0) + 1);
          return;
        }
        if (head) skipped.set(head, (skipped.get(head) || 0) + 1);
    }
  }
  function untok(t) { return t.map((x) => (x.n !== undefined ? x.n : x.s !== undefined ? `"${x.s}"` : x.id || x.op)).join(' '); }
  while (pc < prog.length && steps++ < maxSteps) { const line = prog[pc++]; exec(line); }
  flush();
  return { groups: sink.out(), skipped: Object.fromEntries(skipped), bodies };
}

// ---------- составной файл Microsoft (CFB): Revit .rfa/.rvt ----------
export function readCfb(u8) {
  if (u32(u8, 0) !== 0xe011cfd0 || u32(u8, 4) !== 0xe11ab1a1) throw new Error('это не файл Revit');
  const ss = 1 << u16(u8, 30), mss = 1 << u16(u8, 32);
  const sec = (n) => 512 + n * ss; // заголовок всегда 512 байт для версии 3; для версии 4 (4096) — первый сектор
  const off = (n) => (ss === 4096 ? (n + 1) * 4096 : sec(n));
  const nFat = u32(u8, 44), dirStart = u32(u8, 48), cutoff = u32(u8, 56), miniFatStart = u32(u8, 60), difStart = u32(u8, 68), nDif = u32(u8, 72);
  const fatSecs = [];
  for (let i = 0; i < 109 && fatSecs.length < nFat; i++) fatSecs.push(u32(u8, 76 + i * 4));
  for (let d = difStart, k = 0; k < nDif && d < 0xfffffffa; k++) { const o = off(d); for (let i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) fatSecs.push(u32(u8, o + i * 4)); d = u32(u8, o + ss - 4); }
  const fat = new Uint32Array(fatSecs.length * (ss / 4));
  fatSecs.forEach((s, i) => { const o = off(s); for (let j = 0; j < ss / 4; j++) fat[i * (ss / 4) + j] = u32(u8, o + j * 4); });
  const chain = (start, tbl) => { const out = []; for (let s = start, k = 0; s < 0xfffffffa && k < 1e6; k++) { out.push(s); s = tbl[s]; } return out; };
  const readBig = (start, size) => { const out = new Uint8Array(size); let p = 0; for (const s of chain(start, fat)) { const n = Math.min(ss, size - p); if (n <= 0) break; out.set(u8.subarray(off(s), off(s) + n), p); p += n; } return out; };
  const dirBytes = readBig(dirStart, chain(dirStart, fat).length * ss);
  const dir = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const nl = u16(dirBytes, o + 64), type = dirBytes[o + 66];
    if (!type) { dir.push(null); continue; }
    const name = new TextDecoder('utf-16le').decode(dirBytes.subarray(o, o + Math.max(0, nl - 2)));
    dir.push({ name, type, left: u32(dirBytes, o + 68), right: u32(dirBytes, o + 72), child: u32(dirBytes, o + 76), start: u32(dirBytes, o + 116), size: u32(dirBytes, o + 120) });
  }
  const root = dir[0];
  const miniFatBytes = miniFatStart < 0xfffffffa ? readBig(miniFatStart, chain(miniFatStart, fat).length * ss) : new Uint8Array(0);
  const miniFat = new Uint32Array(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.length >> 2);
  const miniStream = root && root.start < 0xfffffffa ? readBig(root.start, root.size) : new Uint8Array(0);
  // полные имена потоков: обход дерева каталога
  const names = new Map();
  const walk = (i, prefix) => {
    if (i === 0xffffffff || !dir[i]) return;
    const d = dir[i];
    walk(d.left, prefix); walk(d.right, prefix);
    const full = prefix ? `${prefix}/${d.name}` : d.name;
    if (d.type === 2) names.set(full, d);
    if (d.type === 1) walk(d.child, full);
  };
  if (root) walk(root.child, '');
  function stream(name) {
    const d = names.get(name);
    if (!d) return null;
    if (d.size < cutoff) { const out = new Uint8Array(d.size); let p = 0; for (const s of chain(d.start, miniFat)) { const n = Math.min(mss, d.size - p); if (n <= 0) break; out.set(miniStream.subarray(s * mss, s * mss + n), p); p += n; } return out; }
    return readBig(d.start, d.size);
  }
  return { names: [...names.keys()], stream };
}
const LEN_UNITS = { mm: 1, millimeters: 1, cm: 10, centimeters: 10, m: 1000, meters: 1000, ft: 304.8, feet: 304.8, in: 25.4, inches: 25.4 };
const xmlTag = (xml, tag) => { const m = new RegExp(`<${tag}\\b([^>]*)>([^<]*)</${tag}>`, 'i').exec(xml); return m ? { attrs: m[1], text: m[2].trim() } : null; };
const xmlLen = (xml, tags) => {
  for (const t of tags) {
    const r = xmlTag(xml, t);
    if (!r) continue;
    const v = parseFloat(String(r.text).replace(',', '.'));
    if (!(v > 0)) continue;
    const u = (/units="([^"]+)"/i.exec(r.attrs) || [])[1] || 'mm';
    return v * (LEN_UNITS[u.toLowerCase()] || 1);
  }
  return 0;
};
// Revit: семейство .rfa (одна вещь — есть PartAtom с названием, производителем, размерами) или проект .rvt
export function readRfa(u8) {
  const f = readCfb(u8);
  const info = { format: f.names.includes('PartAtom') ? 'rfa' : 'rvt', proxy: true };
  const bfi = f.stream('BasicFileInfo');
  if (bfi) { const t = new TextDecoder('utf-16le').decode(bfi.subarray(bfi.length & 1)); const v = /Format:\s*(\d{4})/.exec(t) || /Format:\s*(\d{4})/.exec(new TextDecoder('utf-16le').decode(bfi.subarray(1 - (bfi.length & 1)))); if (v) info.version = `Revit ${v[1]}`; }
  const pa = f.stream('PartAtom');
  if (pa) {
    const xml = td8(pa);
    info.name = xmlTag(xml, 'title')?.text || '';
    info.maker = ['Manufacturer', 'Fabricante', 'Hersteller', 'Fabricant', 'Produttore', 'Fabrikant', 'Producent'].map((t) => xmlTag(xml, t)?.text).find(Boolean) || '';
    const cats = [...xml.matchAll(/<category><term>([^<]+)<\/term><scheme>([^<]+)<\/scheme><\/category>/g)];
    info.category = (cats.find((c) => /grouping|category/i.test(c[2])) || cats[0] || [])[1] || '';
    const W = xmlLen(xml, ['Width', 'Overall_Width', 'Breite']), D = xmlLen(xml, ['Depth', 'Overall_Depth', 'Length', 'Tiefe']), H = xmlLen(xml, ['Height', 'Overall_Height', 'Seat_Height', 'Höhe']);
    if (W || D || H) info.dims = [W || D || 600, H || 750, D || W || 600];
    info.materials = [...xml.matchAll(/typeOfParameter="Material">([^<]+)</g)].map((m) => m[1]);
    const ver = /<A:product-version>(\d+)</.exec(xml); if (ver) info.version = `Revit ${ver[1]}`;
  }
  const pv = f.stream('RevitPreview4.0');
  if (pv) { const p = findPng(pv); if (p) info.preview = { mime: 'image/png', bytes: p }; }
  return info;
}

// картинка Windows DIB (BITMAPINFOHEADER + точки) → файл BMP: добавляем 14 байт заголовка «BM…»
export function dibToBmp(data) {
  const bits = u16(data, 14), clr = u32(data, 32) || (bits <= 8 ? 1 << bits : 0);
  const out = new Uint8Array(14 + data.length), dv = new DataView(out.buffer);
  out[0] = 0x42; out[1] = 0x4d; dv.setUint32(2, 14 + data.length, true); dv.setUint32(10, 14 + u32(data, 0) + clr * 4, true);
  out.set(data, 14);
  return out;
}
// размер картинки-превью (для выбора лучшей из набора)
export function previewArea(p) {
  if (!p?.bytes || p.bytes.length < 30) return 0;
  const b = p.bytes;
  if (p.mime === 'image/png') return ((b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0) * ((b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0);
  return Math.abs(u32(b, 18) | 0) * Math.abs(u32(b, 22) | 0);
}

// ---------- MAX (3ds Max): версия, сколько объектов, какие картинки-текстуры нужны, превью ----------
export function readMax(u8) {
  const f = readCfb(u8);
  if (!f.names.includes('Scene') && !f.names.includes('MatLib')) throw new Error('это не файл 3ds Max');
  const info = { format: f.names.includes('Scene') ? 'max' : 'mat', proxy: true };
  const ds = f.stream('\x05DocumentSummaryInformation');
  if (ds) {
    const t = new TextDecoder('latin1').decode(ds);
    const v = /3ds Max Version:\s*(\d+)/.exec(t); if (v) info.version = `3ds Max ${+v[1] >= 10 ? 1998 + +v[1] : v[1]}`; // 24 → 2022
    const o = /Objects:\s*(\d+)/.exec(t); if (o) info.objects = +o[1];
    const fc = /Faces:\s*(\d+)/.exec(t); if (fc) info.faces = +fc[1];
    info.textures = [...new Set(t.match(/[\w\- .()]+\.(?:jpe?g|png|tiff?|tga|bmp|exr|hdr)\b/gi) || [])].map((x) => x.trim()).slice(0, 40);
  }
  // пути к картинкам материалов (есть и в сцене, и в библиотеке материалов .mat)
  const fa = f.stream('FileAssetMetaData3');
  if (fa) {
    const t = new TextDecoder('utf-16le').decode(fa.subarray(0, fa.length & ~1));
    const more = (t.match(/[^\\/:*?"<>|\x00-\x1f]+\.(?:jpe?g|png|tiff?|tga|bmp|exr|hdr)\b/gi) || []).map((x) => x.trim());
    info.textures = [...new Set([...(info.textures || []), ...more])].slice(0, 60);
  }
  // превью: свойство 17 (THUMBNAIL) — метафайл Windows с картинкой DIB внутри
  const si = f.stream('\x05SummaryInformation');
  if (si && si.length > 52) {
    const off = u32(si, 44), n = u32(si, off + 4);
    for (let i = 0; i < n && i < 64; i++) {
      if (u32(si, off + 8 + i * 8) !== 17) continue;
      const po = off + u32(si, off + 12 + i * 8);
      if (u32(si, po) !== 71) break; // VT_CF
      const len = u32(si, po + 4), end = Math.min(si.length, po + 8 + len);
      // ищем заголовок BITMAPINFOHEADER (40 байт, 1 плоскость, 24/32 бита)
      for (let q = po + 8; q + 40 < end; q++) {
        if (u32(si, q) === 40 && u16(si, q + 12) === 1 && [24, 32].includes(u16(si, q + 14))) {
          const w = u32(si, q + 4), h = Math.abs(u32(si, q + 8) | 0);
          if (w > 8 && w < 4096 && h > 8 && h < 4096) { info.preview = { mime: 'image/bmp', bytes: dibToBmp(si.slice(q, end)) }; break; }
        }
      }
      break;
    }
  }
  return info;
}

// Примерный размер вещи по названию — когда в файле его нет (Revit без параметров, SketchUp, AutoCAD, 3ds Max).
// Ширина × высота × глубина, мм. Пользователь потом поправит.
const GUESS = [
  [/rinconer|corner sofa|угл\w* диван|ecksofa/i, [2600, 850, 2600]],
  [/chaise|шезлонг|оттоманк/i, [2600, 850, 1600]],
  [/sof[aá]|couch|диван|canap/i, [/3|three|tres|трёх|трех/i, [2200, 850, 950]], [/2|two|dos|двух/i, [1700, 850, 950]], [2000, 850, 950]],
  [/armchair|easy ?chair|lounge|кресл|sillón|butaca|fauteuil|sessel/i, [800, 800, 800]],
  [/stool|табурет|taburete|hocker/i, [450, 750, 450]],
  [/chair|стул|silla|stuhl|chaise|seating/i, [550, 850, 550]],
  [/pod|booth|cabin|кабин|phone ?box|framery/i, [1000, 2250, 1000]],
  [/desk|table|стол|mesa|tisch/i, [1600, 750, 800]],
  [/bed|кроват|cama|bett/i, [1600, 900, 2100]],
  [/wardrobe|шкаф|armario|closet/i, [1200, 2200, 600]],
  [/shelf|shelving|стеллаж|estanter|regal/i, [900, 1800, 400]],
  [/lamp|light|ламп|светил|lámpara/i, [400, 1600, 400]],
];
export function guessDims(text) {
  const s = String(text || '');
  for (const [re, ...rest] of GUESS) {
    if (!re.test(s)) continue;
    for (const r of rest) { if (Array.isArray(r) && typeof r[0] === 'number') return r.slice(); if (r[0] instanceof RegExp && r[0].test(s)) return r[1].slice(); }
  }
  return null;
}

// ---------- DWG (AutoCAD): версия и картинка-превью ----------
const DWG_VER = { AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
export function readDwg(u8) {
  const v = ascii(u8, 0, 6);
  if (!/^AC10\d\d$/.test(v)) throw new Error('это не чертёж AutoCAD (.dwg)');
  const info = { format: 'dwg', proxy: true, version: `AutoCAD ${DWG_VER[v] || v}` };
  try {
    const at = u32(u8, 0x0d);
    if (at > 0 && at + 21 < u8.length) {
      const cnt = u8[at + 20];
      for (let k = 0, q = at + 21; k < cnt && k < 8; k++, q += 9) {
        const code = u8[q], st = u32(u8, q + 1), sz = u32(u8, q + 5);
        if (!sz || st + sz > u8.length) continue;
        const data = u8.subarray(st, st + sz);
        if (code === 6) { info.preview = { mime: 'image/png', bytes: data.slice() }; break; }
        if (code === 2) {
          info.preview = { mime: 'image/bmp', bytes: dibToBmp(data) };
        }
      }
    }
  } catch (e) { /* без превью */ }
  return info;
}

// ---------- SKP (SketchUp): версия и картинка-превью ----------
export function readSkp(u8) {
  const head = new TextDecoder('utf-16le').decode(u8.subarray(0, 120));
  if (!/SketchUp/i.test(head)) throw new Error('это не модель SketchUp (.skp)');
  const info = { format: 'skp', proxy: true };
  const ver = /\{(\d+)\./.exec(head); if (ver) info.version = `SketchUp ${+ver[1] < 100 ? 2000 + +ver[1] : ver[1]}`;
  const p = findPng(u8); if (p) info.preview = { mime: 'image/png', bytes: p };
  return info;
}

// ---------- IFC (STEP): свой небольшой разбор ----------
function decodeIfcString(s) {
  return s.replace(/''/g, "'")
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (m, h) => String.fromCharCode(...h.match(/.{4}/g).map((x) => parseInt(x, 16))))
    .replace(/\\X\\([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (m, c) => String.fromCharCode(c.charCodeAt(0) + 128));
}
// аргументы: числа, строки, ссылки { r: id }, перечисления { e: 'T' }, списки [], типизированные { t: 'IFCLABEL', v: [...] }, $ → null, * → null
function parseArgs(src) {
  let i = 0;
  function item() {
    while (src[i] === ' ' || src[i] === '\n' || src[i] === '\r' || src[i] === '\t') i++;
    const c = src[i];
    if (c === '(') { i++; const a = []; for (;;) { while (/\s/.test(src[i])) i++; if (src[i] === ')') { i++; return a; } a.push(item()); while (/\s/.test(src[i])) i++; if (src[i] === ',') i++; } }
    if (c === "'") { let j = i + 1, s = ''; for (;;) { const k = src.indexOf("'", j); if (k < 0) { s += src.slice(j); i = src.length; break; } if (src[k + 1] === "'") { s += src.slice(j, k + 2); j = k + 2; continue; } s += src.slice(j, k); i = k + 1; break; } return decodeIfcString(s); }
    if (c === '#') { const m = /^#(\d+)/.exec(src.slice(i, i + 20)); i += m[0].length; return { r: +m[1] }; }
    if (c === '.') { const k = src.indexOf('.', i + 1); const e = src.slice(i + 1, k); i = k + 1; return { e }; }
    if (c === '$' || c === '*') { i++; return null; }
    const m = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i, i + 40));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    const t = /^[A-Z0-9_]+/i.exec(src.slice(i, i + 80));
    if (t) { i += t[0].length; while (/\s/.test(src[i])) i++; let v = null; if (src[i] === '(') v = item(); return { t: t[0].toUpperCase(), v }; }
    i++;
    return null;
  }
  const out = item();
  return Array.isArray(out) ? out : [];
}
export function parseIfc(text) {
  const data = text.indexOf('DATA;');
  if (!/ISO-10303-21/.test(text.slice(0, 200)) || data < 0) throw new Error('это не файл IFC');
  const ents = new Map();
  const re = /#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(/gi;
  re.lastIndex = data;
  let m;
  while ((m = re.exec(text))) {
    // конец записи — «);» вне строки
    let j = re.lastIndex, inStr = false;
    for (; j < text.length; j++) { const c = text[j]; if (c === "'") inStr = !inStr; else if (!inStr && c === ';') break; }
    ents.set(+m[1], { type: m[2].toUpperCase(), raw: text.slice(re.lastIndex - 1, j) });
    re.lastIndex = j + 1;
  }
  const cache = new Map();
  const get = (id) => { if (id == null) return null; const k = typeof id === 'object' ? id.r : id; if (k == null) return null; let e = cache.get(k); if (!e) { const x = ents.get(k); if (!x) return null; e = { id: k, type: x.type, a: parseArgs(x.raw) }; cache.set(k, e); } return e; };
  return { ents, get };
}
export function readIfc(text) {
  const { ents, get } = parseIfc(text);
  const byType = (t) => [...ents.entries()].filter(([, e]) => e.type === t).map(([id]) => get(id));
  // единицы длины → мм
  let unit = 1000;
  const ua = byType('IFCUNITASSIGNMENT')[0];
  for (const u of (ua?.a[0] || []).map(get)) {
    if (!u) continue;
    if (u.type === 'IFCSIUNIT' && u.a[1]?.e === 'LENGTHUNIT') unit = ({ MILLI: 1, CENTI: 10, DECI: 100, KILO: 1e6 })[u.a[2]?.e] || 1000;
    if (u.type === 'IFCCONVERSIONBASEDUNIT' && u.a[1]?.e === 'LENGTHUNIT') { const n = String(u.a[2] || '').toUpperCase(); unit = /INCH/.test(n) ? 25.4 : /FOOT|FEET/.test(n) ? 304.8 : unit; }
  }
  const pt = (r) => { const p = get(r); return p ? [p.a[0][0] || 0, p.a[0][1] || 0, p.a[0][2] || 0] : [0, 0, 0]; };
  const dirv = (r, d) => { const p = get(r); if (!p) return d; const v = [p.a[0][0] || 0, p.a[0][1] || 0, p.a[0][2] || 0], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm3 = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  // IfcAxis2Placement3D/2D → матрица 3×4
  function axis(r) {
    const p = get(r);
    if (!p) return ID;
    const o = pt(p.a[0]);
    if (p.type === 'IFCAXIS2PLACEMENT2D') { const x = dirv(p.a[1], [1, 0, 0]); return [x[0], -x[1], 0, o[0], x[1], x[0], 0, o[1], 0, 0, 1, 0]; }
    const z = dirv(p.a[1], [0, 0, 1]);
    let x = dirv(p.a[2], [1, 0, 0]);
    x = norm3(x.map((v, i) => v - z[i] * (x[0] * z[0] + x[1] * z[1] + x[2] * z[2])));
    if (!(Math.hypot(...x) > 0.5)) x = Math.abs(z[0]) < 0.9 ? norm3(cross([0, 1, 0], z)) : norm3(cross(z, [0, 0, 1]));
    const y = cross(z, x);
    return [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]];
  }
  const placeCache = new Map();
  function placement(r) {
    const p = get(r);
    if (!p || p.type !== 'IFCLOCALPLACEMENT') return ID;
    if (placeCache.has(p.id)) return placeCache.get(p.id);
    placeCache.set(p.id, ID);
    const m = mmul(p.a[0] ? placement(p.a[0]) : ID, axis(p.a[1]));
    placeCache.set(p.id, m);
    return m;
  }
  // цвета: IfcStyledItem → поверхность → цвет
  const colorOf = new Map();
  const styleColor = (s) => {
    const x = get(s);
    if (!x) return null;
    if (x.type === 'IFCPRESENTATIONSTYLEASSIGNMENT') { for (const y of x.a[0] || []) { const c = styleColor(y); if (c) return c; } return null; }
    if (x.type === 'IFCSURFACESTYLE') { for (const y of x.a[2] || []) { const c = styleColor(y); if (c) return c; } return null; }
    if (x.type === 'IFCSURFACESTYLERENDERING' || x.type === 'IFCSURFACESTYLESHADING') { const c = get(x.a[0]); if (c?.type === 'IFCCOLOURRGB') return { color: hex([c.a[1], c.a[2], c.a[3]]), alpha: 1 - (+x.a[1] || 0) }; }
    return null;
  };
  for (const s of byType('IFCSTYLEDITEM')) { if (s.a[0]?.r) for (const st of s.a[1] || []) { const c = styleColor(st); if (c) { colorOf.set(s.a[0].r, c); break; } } }
  const sink = makeSink(), skipped = new Map();
  const K = unit;
  const emit = (tris, M, col) => { const name = col ? col.color : 'material', c = col ? col.color : '#c9ccd1'; for (const t of tris) sink.tri(name, c, ...t.map((p) => tp(M, p).map((v) => v * K))); };
  const loopPts = (r) => { const l = get(r); if (!l) return []; if (l.type === 'IFCPOLYLOOP') return (l.a[0] || []).map(pt); return []; };
  const curvePts = (r) => {
    const c = get(r);
    if (!c) return [];
    if (c.type === 'IFCPOLYLINE') return (c.a[0] || []).map((p) => { const q = pt(p); return [q[0], q[1]]; });
    if (c.type === 'IFCINDEXEDPOLYCURVE') { const pl = get(c.a[0]); return (pl?.a[0] || []).map((p) => [p[0], p[1]]); }
    if (c.type === 'IFCCIRCLE') { const M = axis(c.a[0]), r0 = c.a[1] || 0; return Array.from({ length: 24 }, (_, i) => { const q = tp(M, [r0 * Math.cos((i / 24) * 2 * Math.PI), r0 * Math.sin((i / 24) * 2 * Math.PI), 0]); return [q[0], q[1]]; }); }
    if (c.type === 'IFCTRIMMEDCURVE') return curvePts(c.a[0]);
    if (c.type === 'IFCCOMPOSITECURVE') return (c.a[0] || []).flatMap((s) => curvePts(get(s)?.a[2]));
    return [];
  };
  function profile(r) {
    const p = get(r);
    if (!p) return null;
    const P2 = p.type.includes('PARAMETERIZED') ? ID : null;
    const pos = (k) => axis(p.a[k]);
    const xf = (M, pts) => pts.map(([x, y]) => { const q = tp(M, [x, y, 0]); return [q[0], q[1]]; });
    if (p.type === 'IFCRECTANGLEPROFILEDEF' || p.type === 'IFCROUNDEDRECTANGLEPROFILEDEF' || p.type === 'IFCRECTANGLEHOLLOWPROFILEDEF') { const x = (p.a[3] || 0) / 2, y = (p.a[4] || 0) / 2; return { outer: xf(pos(2), [[-x, -y], [x, -y], [x, y], [-x, y]]), holes: [] }; }
    if (p.type === 'IFCCIRCLEPROFILEDEF' || p.type === 'IFCCIRCLEHOLLOWPROFILEDEF') { const r0 = p.a[3] || 0; return { outer: xf(pos(2), Array.from({ length: 24 }, (_, i) => [r0 * Math.cos((i / 24) * 2 * Math.PI), r0 * Math.sin((i / 24) * 2 * Math.PI)])), holes: [] }; }
    if (p.type === 'IFCELLIPSEPROFILEDEF') { const a0 = p.a[3] || 0, b0 = p.a[4] || 0; return { outer: xf(pos(2), Array.from({ length: 24 }, (_, i) => [a0 * Math.cos((i / 24) * 2 * Math.PI), b0 * Math.sin((i / 24) * 2 * Math.PI)])), holes: [] }; }
    if (p.type === 'IFCARBITRARYCLOSEDPROFILEDEF') return { outer: curvePts(p.a[2]), holes: [] };
    if (p.type === 'IFCARBITRARYPROFILEDEFWITHVOIDS') return { outer: curvePts(p.a[2]), holes: (p.a[3] || []).map(curvePts) };
    void P2;
    skipped.set(p.type, (skipped.get(p.type) || 0) + 1);
    return null;
  }
  const clean = (pts) => { const o = pts.slice(); if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-9) o.pop(); return o; };
  function item(r, M, col) {
    const it = get(r);
    if (!it) return;
    col = colorOf.get(it.id) || col;
    switch (it.type) {
      case 'IFCFACETEDBREP': case 'IFCFACETEDBREPWITHVOIDS': item(it.a[0], M, col); return;
      case 'IFCCLOSEDSHELL': case 'IFCOPENSHELL': case 'IFCCONNECTEDFACESET':
        for (const f of it.a[0] || []) {
          const face = get(f);
          if (!face) continue;
          let outer = null; const holes = [];
          for (const b of face.a[0] || []) {
            const bd = get(b); if (!bd) continue;
            let pts = loopPts(bd.a[0]); if (bd.a[1]?.e === 'F') pts = pts.reverse();
            if (bd.type === 'IFCFACEOUTERBOUND' && !outer) outer = pts; else holes.push(pts);
          }
          if (!outer) outer = holes.shift();
          if (outer) emit(polyTris(outer, holes), M, col);
        }
        return;
      case 'IFCSHELLBASEDSURFACEMODEL': for (const s of it.a[0] || []) item(s, M, col); return;
      case 'IFCFACEBASEDSURFACEMODEL': for (const s of it.a[0] || []) item(s, M, col); return;
      case 'IFCTRIANGULATEDFACESET': case 'IFCTRIANGULATEDIRREGULARNETWORK': {
        const pl = get(it.a[0]), P = pl?.a[0] || [];
        const idx = it.a[3] || [], pn = it.a[4] || it.a[5];
        const at = (k) => P[(Array.isArray(pn) && pn.length ? pn[k - 1] : k) - 1];
        const tris = [];
        for (const t of idx) { const a = at(t[0]), b = at(t[1]), c = at(t[2]); if (a && b && c) tris.push([a, b, c]); }
        emit(tris, M, col);
        return;
      }
      case 'IFCPOLYGONALFACESET': {
        const pl = get(it.a[0]), P = pl?.a[0] || [], pn = it.a[3];
        const at = (k) => P[(Array.isArray(pn) && pn.length ? pn[k - 1] : k) - 1];
        for (const fr of it.a[2] || []) {
          const f = get(fr); if (!f) continue;
          const outer = (f.a[0] || []).map(at).filter(Boolean), holes = f.type === 'IFCINDEXEDPOLYGONALFACEWITHVOIDS' ? (f.a[1] || []).map((h) => h.map(at).filter(Boolean)) : [];
          emit(polyTris(outer, holes), M, col);
        }
        return;
      }
      case 'IFCEXTRUDEDAREASOLID': case 'IFCEXTRUDEDAREASOLIDTAPERED': {
        const pr = profile(it.a[0]);
        if (!pr) return;
        const M2 = mmul(M, axis(it.a[1])), d = dirv(it.a[2], [0, 0, 1]), h = it.a[3] || 0;
        const o = clean(pr.outer), hs = pr.holes.map(clean);
        if (o.length < 3) return;
        const lift = ([x, y], k) => [x + d[0] * h * k, y + d[1] * h * k, d[2] * h * k];
        emit(polyTris(o.map((p) => lift(p, 0)).reverse(), hs.map((x) => x.map((p) => lift(p, 0)).reverse())), M2, col);
        emit(polyTris(o.map((p) => lift(p, 1)), hs.map((x) => x.map((p) => lift(p, 1)))), M2, col);
        for (const ring of [o, ...hs]) for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length; emit([[lift(ring[i], 0), lift(ring[j], 0), lift(ring[j], 1)], [lift(ring[i], 0), lift(ring[j], 1), lift(ring[i], 1)]], M2, col); }
        return;
      }
      case 'IFCBOOLEANCLIPPINGRESULT': case 'IFCBOOLEANRESULT': item(it.a[1], M, col); return; // вырезы не делаем — берём основное тело
      case 'IFCMAPPEDITEM': {
        const src = get(it.a[0]), tg = get(it.a[1]);
        if (!src) return;
        let T = ID;
        if (tg) {
          const x = dirv(tg.a[0], [1, 0, 0]), y0 = dirv(tg.a[1], null), o = pt(tg.a[2]), s = tg.a[3] ?? 1;
          const z = tg.type.includes('3D') ? dirv(tg.a[4], norm3(cross(x, y0 || [0, 1, 0]))) : [0, 0, 1];
          const y = y0 || norm3(cross(z, x));
          const s2 = tg.type.includes('NONUNIFORM') ? (tg.a[5] ?? s) : s, s3 = tg.type.includes('NONUNIFORM') ? (tg.a[6] ?? s) : s;
          T = [x[0] * s, y[0] * s2, z[0] * s3, o[0], x[1] * s, y[1] * s2, z[1] * s3, o[1], x[2] * s, y[2] * s2, z[2] * s3, o[2]];
        }
        const M2 = mmul(mmul(M, T), axis(src.a[0]));
        const rep = get(src.a[1]);
        for (const x of rep?.a[3] || []) item(x, M2, col);
        return;
      }
      case 'IFCBOUNDINGBOX': { const c = pt(it.a[0]), x = it.a[1], y = it.a[2], z = it.a[3]; const q = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0], [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]].map((p) => [p[0] + c[0], p[1] + c[1], p[2] + c[2]]); for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) emit([[q[f[0]], q[f[1]], q[f[2]]], [q[f[0]], q[f[2]], q[f[3]]]], M, col); return; }
      default: skipped.set(it.type, (skipped.get(it.type) || 0) + 1);
    }
  }
  const SKIP_PRODUCTS = /^IFC(SITE|BUILDING|BUILDINGSTOREY|SPACE|OPENINGELEMENT|PROJECT|ZONE|GRID|ANNOTATION|VIRTUALELEMENT)$/;
  let name = '', products = 0;
  for (const [id, e] of ents) {
    if (SKIP_PRODUCTS.test(e.type) || !/^IFC/.test(e.type)) continue;
    if (!/^\(\s*'[^']*'\s*,/.test(e.raw)) continue; // у изделий первый аргумент — GlobalId строкой
    const p = get(id);
    const shape = get(p.a[6]);
    if (!shape || shape.type !== 'IFCPRODUCTDEFINITIONSHAPE') continue;
    const reps = (shape.a[2] || []).map(get).filter(Boolean);
    const body = reps.find((r) => /^(Body|Facetation|Mesh)$/i.test(r.a[1] || '')) || reps.find((r) => !/^(Axis|FootPrint|Box|Annotation|Profile|Plan)/i.test(r.a[1] || '')) || reps.find((r) => /^Box$/i.test(r.a[1] || ''));
    if (!body) continue;
    const M = placement(p.a[5]);
    for (const x of body.a[3] || []) item(x, M, null);
    products++;
    if (!name && typeof p.a[2] === 'string' && /FURNI|FURNITURE|PROXY|ELEMENT|TERMINAL/.test(p.type)) name = p.a[2];
  }
  const groups = sink.out();
  if (!groups.length) throw new Error(`в IFC не нашлось формы, которую можно прочитать${skipped.size ? ` (${[...skipped.keys()].slice(0, 4).join(', ')})` : ''}`);
  return { groups, name, products, unit, skipped: Object.fromEntries(skipped) };
}

// размеры по треугольникам: [ширина, высота, глубина] мм
export function groupsDims(groups) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const g of groups) for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = g.pos[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return lo[0] === Infinity ? [0, 0, 0] : hi.map((v, k) => v - lo[k]);
}
