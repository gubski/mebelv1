// Правила построения: из описания изделия получаем детали, фурнитуру, предупреждения и сводку.
// Оси: x — слева направо, y — снизу вверх, z — от задней стенки (0) к фасаду (D).
// У каждой детали есть постоянный ключ (key): по нему хранится покраска, он не меняется при правках размеров.

import { applyHang } from './hang.js';
import { takenHoles } from './drill.js';
import { FRAMES, buildFrame } from './frames.js';
import { DECORS, TEXTURES, HANDLES, FRONT_STYLES, GOLA, GOLA_CUT, ACCESSORIES, hwName, hwSysOf, runGap, actOf, BOT_RECESS, INNER_SLOT, DOOR_MECH, PRODUCTS, splitFinish, effTex, texName, HINGE_KINDS, RUN_LENS, handleOf } from './model.js';
import { baseH, topH } from './layout.js';
import { at, partT, rulesAt, shelfT } from './cfg.js';
import { HINGES, hingeOf } from './compat.js';
import { addedName } from './hworder.js';
import { DOOR_DENS, doorKg, hingeNeed } from './hinges.js';
import { blumHinges, frontKg, HANDLE_KG, isBlum, NL_CUT, pickLift } from './blum.js';
import { bentProfile, flatProfile, slabOutline, halfDisc, rectPts, bbox, arcLen, faceAxes, shapeTrace, isShaped, bandRuns, mapSeg, edgeMm, bevUV } from './shape.js';
import { GLUE_EXTRA } from './shape.js';
import { edgePos, machineFace, opNote, opRings, toPart, sizeHV, SIDES, DRILL_MAX, byV } from './machine.js';
import { FITS, fitName, fitOps, fitQty, resolveFit } from './fittings.js';
import { jointsOf, jointHardware, thickAx, contact, pair } from './joints.js';
import { applySlope } from './slope.js';
import { applyEdits, relBox, setBox } from './edits.js';
import { buildCorner } from './corner.js';
import { matFields, cutSize, toOrder, hasGrain, grainAcross } from './materials.js';

export { thickAx, contact };

const RUNNERS = RUN_LENS;
const MAT_COLORS = { back: '#c9b89f', box: '#ecebe6', top: '#ecebe7', trim: '#b8955a', clad: '#d9c4b8' };

function handleHw(m, hw, key) {
  const h = HANDLES[handleOf(m, key)], cc = +m.doorCfg?.[key]?.hp?.cc;
  if (m.doorCfg?.[key]?.handle === 'none') return;
  // у ящика без ручки механизм «от нажатия» — в самих направляющих, отдельный толкатель нужен только у роликовых и Hettich
  if (h.shape === 'push' && /-d\d+-front$/.test(key)) { const s = hwSysOf(at(m, key)); if (!s.runner && s.slide !== 'roller') return; }
  if (h.hw) hw(cc > 0 && h.holes.length > 1 && cc !== h.holes[1] - h.holes[0] ? h.hw.replace(/ \d+ мм/, '') + ` ${cc} мм` : h.hw, 1, key);
}

// Вид фасадов в производстве (m.style.front): МДФ с фрезеровкой — без кромки и на своих листах, стекло в рамке —
// площадь стекла и уплотнитель, алюминиевая рамка — покупной фасад. Gola — верх фасада ниже на GOLA, профиль по рядам.
const isFront = (p) => p.name === 'Дверь' || p.name === 'Фасад ящика';
const heightKey = (p) => (Math.abs(p.L - p.box[4]) < 0.5 ? 'L' : 'Wd');
// Профиль Gola врезается в боковины: сверху вырез L, между фасадами — C; крыша и полки на его уровне короче спереди.
function golaCuts(m, c, fronts, top) {
  const { d } = GOLA_CUT, corner = m.type === 'corner', right = corner && m.corner?.side === 'r';
  for (const p of c.parts.slice()) {
    if (p.group !== 'Корпус' || p.mat !== 'body' || p.tilt) continue;
    const ax = thickAx(p), [bx, by, bz, bw, bh, bd] = p.box;
    if (ax === 1) {
      if (corner || p.form) continue; // угловая крыша короче сразу в corner.js
      const row = fronts.find((f) => { const y = f.box[1] + f.box[4] + GOLA; return f.box[0] < bx + bw && f.box[0] + f.box[3] > bx && (Math.abs(y - top) < 1 ? by + bh > y - GOLA_CUT.L && by < y : by < y - 15 + GOLA_CUT.C / 2 && by + bh > y - 15 - GOLA_CUT.C / 2); });
      const over = row && bz + bd - (row.box[2] - d - 1); if (row && over > 0 && !p.auto) { p.Wd -= over; p.box = [bx, by, bz, bw, bh, bd - over]; }
      continue;
    }
    if (bh < 200) continue;
    const near = fronts.filter((f) => f.box[1] < by + bh && (ax === 0 ? !f.tilt && f.box[0] < bx + bw + 6 && f.box[0] + f.box[3] > bx - 6 && Math.abs(f.box[2] - bz - bd) < 40 : corner && f.tilt)), done = new Set();
    for (const f of near) {
      const y = Math.round(f.box[1] + f.box[4] + GOLA), L = Math.abs(y - top) < 1.5; if (done.has(y)) continue; done.add(y);
      const h = L ? GOLA_CUT.L : GOLA_CUT.C, yc = L ? by + bh - h / 2 : y - 15, len = ax === 0 ? bd : bw, at0 = ax === 2 && right;
      (p.auto ||= []).push({ id: `gola${y}`, t: 'rect', x: at0 ? (d - 1) / 2 : len - (d - 1) / 2, y: L ? yc - by + 0.5 : yc - by, w: d + 1, h: L ? h + 1 : h, r: 0, src: 'gola' });
      p.note = [p.note, `вырез под Gola ${h}×${d} (типовой)`].filter(Boolean).join('; ');
    }
  }
}
function applyFronts(m, c) {
  const st = FRONT_STYLES[m.style?.front] || FRONT_STYLES.flat, h = HANDLES[m.style?.handle] || HANDLES.any;
  const fronts = c.parts.filter(isFront);
  if (h.gola && m.rules.base !== 'none' && fronts.length) {
    const rows = new Map(); // верх фасада (до укорачивания) → длина профиля
    for (const p of fronts) {
      const top = Math.round(p.box[1] + p.box[4]);
      rows.set(top, (rows.get(top) || 0) + p.box[3] + (m.rules.gap || 0));
      const k = heightKey(p);
      p[k] = Math.round((p[k] - GOLA) * 10) / 10;
      p.box = [p.box[0], p.box[1], p.box[2], p.box[3], p.box[4] - GOLA, p.box[5]];
      p.gola = true;
      p.note = [p.note, `под профиль Gola: верх на ${GOLA} мм ниже`].filter(Boolean).join('; ');
    }
    const top = Math.max(...rows.keys());
    let L = 0, mid = 0;
    for (const [y, len] of rows) { L += len; if (y < top) mid += len; }
    c.hw('Профиль Gola L (под столешницу), мм', Math.round(rows.get(top)));
    if (mid) c.hw('Профиль Gola C (между ящиками), мм', Math.round(mid));
    c.hw('Заглушка профиля Gola', 2 * rows.size);
    golaCuts(m, c, fronts, top);
  }
  if (!st.mdf && !st.alu) return;
  let glassA = 0, seal = 0;
  for (const p of fronts) {
    if (p.order) continue; // стеклянный, зеркальный или металлический фасад не фрезеруют
    const door = p.name === 'Дверь', glass = !!st.glass && door;
    p.edges = [0, 0, 0, 0];
    p.style = m.style.front;
    if (glass) {
      const f = st.frame, w = p.box[3] - 2 * f + 16, hh = p.box[4] - 2 * f + 16; // стекло заходит в паз на 8 мм
      if (w > 0 && hh > 0) { glassA += (w * hh) / 1e6; seal += 2 * (w + hh); }
    }
    if (st.alu) {
      p.buy = true;
      p.note = [p.note, `покупной фасад: алюминиевый профиль ${st.frame} мм, ${glass ? `стекло ${st.glass}` : `вставка ${p.decorName}`}`].join('; ').replace(/^; /, '');
    } else {
      const own = p.mk && p.mkKind !== 'chip';
      if (!own) p.sheet = 'МДФ';
      p.note = [p.note, `${own ? p.mkName : 'МДФ'}, фрезеровка «${st.mdf}»${glass ? `, под стекло ${st.glass}` : ''}; покраска или плёнка: ${p.decorName}`].filter(Boolean).join('; ');
    }
  }
  if (glassA) c.hw(`Стекло ${st.glass} 4 мм для фасадов, м²`, Math.round(glassA * 100) / 100);
  if (seal) c.hw('Уплотнитель для стекла, мм', Math.round(seal));
}

// Где петли по высоте двери (мм от её низа): вручную (doorCfg.hy) или поровну с отступом 100 от краёв.
// от края 100 мм; у низких дверей ближе к краю, чтобы чашки двух петель не встретились
export const hingeAt = (p, len, n = p.hinges || 2) => { if (p.hy) return p.hy.slice(); const e = Math.min(100, Math.max(45, (len - 96 * (n - 1)) / 2)); return Array.from({ length: n }, (_, i) => (n === 1 ? len / 2 : e + ((len - 2 * e) * i) / (n - 1))); };
const hingeList = (hy, len) => { const a = (Array.isArray(hy) ? hy : []).map(Number).filter((v) => v >= 30 && v <= len - 30).sort((x, y) => x - y); return a.length ? a : null; };
// Высоты фасадов ящиков в отсеке (снизу вверх): cm.dh = [мм | 0 — поровну из остатка]. Сумма всегда равна месту.
export function drawerHeights(cm, room) {
  const n = cm.drawers, h = Array.from({ length: n }, (_, i) => Math.max(0, +cm.dh?.[i] || 0)), free = h.filter((v) => !v).length, sum = h.reduce((a, v) => a + v, 0);
  if (free && room - sum >= 60 * free) return h.map((v) => v || (room - sum) / free);
  if (!sum) return h.map(() => room / n);
  const base = h.map((v) => v || 100), k = room / base.reduce((a, v) => a + v, 0);
  return base.map((v) => v * k);
}
export const hingeName = (hk, hm) => `Петля ${(HINGE_KINDS[hk] || HINGE_KINDS.full).toLowerCase()}${hm && hm !== 'std' ? ` ${HINGES[hm].name}` : ''}`;
const nodeLabel = (k) => k.split('-').map((x) => `${x[0] === 's' ? 'Секция' : 'отсек'} ${+x.slice(1) + 1}`).join(', ');
const setShelfDepth = (p, d) => { p.Wd = d; p.box[5] = d; };
export const hingesFor = (h, kg = 0) => hingeNeed(h, kg).n; // по высоте и по весу — большее

// Разный цвет сторон плиты: m.sides[ключ | '@front'] = { '+': цвет, '-': цвет } — по оси толщины; остальное и кромка — основной цвет.
// Ключ '@front' — все фасады. Стекло, зеркало и ХДФ не красим.
export function twoSides(m, p) {
  const s = m.sides?.[p.key] || (p.mat === 'front' ? m.sides?.['@front'] : null);
  if (!s || !p.decor || p.look || p.mat === 'back' || p.mat === 'glass') return;
  const o = {}; for (const k of ['+', '-']) { const d = decorInfo(s[k]); if (d && d.key !== p.decor) o[k] = d; }
  if (!Object.keys(o).length) return;
  p.sides = o; const nm = (k) => o[k]?.name || p.decorName, one = !(o['+'] && o['-']), base = p.decorName;
  p.sideSig = `${o['+']?.key || ''}/${o['-']?.key || ''}`;
  if (one) p.decorName = `${base} / ${(o['+'] || o['-']).name}`; else p.decorName = `${nm('+')} / ${nm('-')}`;
  const ax = p.tilt && p.mat === 'front' ? 2 : thickAx(p), W = SIDES[ax];
  p.note = [p.note, `стороны: ${W['+']} — ${o['+']?.name || base}, ${W['-']} — ${o['-']?.name || base}`].filter(Boolean).join('; ');
}
export function decorInfo(v) {
  if (!v) return null;
  const { c: d } = splitFinish(v), t = effTex(v), def = DECORS[d]?.lib || DECORS[d]?.tex || null;
  let base = null;
  if (DECORS[d]) base = { key: d, name: DECORS[d].name, color: DECORS[d].color };
  else if (/^#[0-9a-f]{6}$/i.test(d)) base = { key: d, name: `Цвет ${d.toUpperCase()}`, color: d };
  if (!base) return null;
  // своя текстура декора — название не меняется; фото декора уже цветное — основа белая
  if (t && t === def) return { ...base, texture: t, ...(t === DECORS[d]?.lib ? { color: '#ffffff' } : {}) };
  if (!t && def) return { ...base, key: `${base.key}|none`, name: `${base.name}, гладкий` };
  // фотоматериал из пакета на белой основе — это и есть цвет: называем по материалу
  if (/^pk:/.test(t || '') && base.color.toLowerCase() === '#ffffff') return { key: `${base.key}|${t}`, name: texName(t), color: '#ffffff', texture: t };
  return t ? { key: `${base.key}|${t}`, name: `${base.name}, ${texName(t).toLowerCase()}`, color: base.color, texture: t } : base;
}

// Общая часть: сбор деталей, покраска, проверка листа, сводка.
function collector(m) {
  const parts = [], hardware = {}, warnings = [], extras = [];
  // key — деталь, с которой эта фурнитура связана: удалили деталь — ушла и фурнитура
  const owned = new Map();
  // название — по системе фурнитуры (Blum, Hettich) того узла, к которому фурнитура относится
  const hw = (base, n = 1, key = null) => {
    const M = at(m, key), name = hwName(M, base, key ? actOf(m, key, M) : null);
    hardware[name] = (hardware[name] || 0) + n;
    if (key) (owned.get(key) || owned.set(key, []).get(key)).push([name, n]);
  };
  const part = (o) => {
    const def = o.mat === 'front' ? m.decor.front : o.mat === 'body' ? m.decor.body : o.mat === 'top' ? m.decor.top || m.decor.body : o.mat === 'trim' ? m.decor.trim || m.decor.front : o.mat === 'clad' ? m.decor.clad || m.decor.front : null;
    const d = decorInfo(m.paint?.[o.key]) || decorInfo(def);
    const painted = !!m.paint?.[o.key];
    const q = { id: o.key, ...o, decor: d?.key || null, decorName: d?.name || (o.mat === 'back' ? 'ХДФ' : 'Белый'), color: d?.color || MAT_COLORS[o.mat] || '#eeeeee', texture: d?.texture || null, painted, ...matFields(m, o) };
    twoSides(m, q); parts.push(q);
  };
  return { parts, hardware, warnings, extras, hw, part, owned };
}

// Деталь длиннее листа: режем по длине на равные части (составная, стык на шкантах).
// Ключи частей: key~1, key~2… Возвращает null, если резать нельзя (не нашли ось длины или широка и поперёк).
export function splitPart(p, maxL, maxW) {
  const ax = [3, 4, 5].find((i) => Math.abs(p.box[i] - p.L) < 1);
  if (ax == null || p.Wd > maxW) return null;
  const n = Math.ceil(p.L / maxL), len = p.L / n;
  return Array.from({ length: n }, (_, i) => {
    const box = [...p.box];
    box[ax - 3] = p.box[ax - 3] + len * i;
    box[ax] = len;
    const edges = [p.edges[0], p.edges[1], i === 0 ? p.edges[2] : 0, i === n - 1 ? p.edges[3] : 0];
    return { ...p, id: `${p.key}~${i + 1}`, key: `${p.key}~${i + 1}`, name: `${p.name} (часть ${i + 1}/${n})`, L: Math.round(len * 10) / 10, box, edges, splitOf: p.key,
      note: [p.note, `составная деталь: стык ${i === 0 ? 'справа' : i === n - 1 ? 'слева' : 'с двух сторон'} на шкантах 8×30 через 150 мм`].filter(Boolean).join('; ') };
  });
}

// Форма детали из m.shape[key] (как покраска — по ключу детали): срезанные/скруглённые углы, косой торец,
// наклон (только в «С нуля»). p.face = {ax (ось толщины), pts в плоскости детали}; контур — в раскрой и DXF.
export const TILT_AX = { x: 'вокруг оси X (вперёд-назад)', y: 'вокруг оси Y (поворот)', z: 'вокруг оси Z (вбок)' };
// Обработка (отверстия, вырезы, пазы, перфорация — machine.js) из m.ops[key] и присадка под фурнитуру,
// поставленную вручную (m.fit, fittings.js), идут тем же путём: контур → 3D, раскрой, чертежи, DXF.
//   p.face = { ax, pts, holes, layers } — для 3D; p.outline / outlineHoles / outlineCirc — сквозной контур в системе детали;
//   p.drills — сверление (до Ø40) в карту присадки; p.mill — глухая фрезеровка: { pts, depth, face, note }.
// Отверстия в торцах, поставленные вручную: в карту присадки (E1–E4), в 3D (p.edgeHoles) и в подпись детали.
function edgeDrills(p, ax, ops, notes) {
  const [ua, va] = faceAxes(ax), loc = toPart(p, p.box[3 + ua], p.box[3 + va]), R1 = (v) => Math.round(v * 10) / 10;
  p.edgeHoles = []; p.drills ||= [];
  for (const o of ops) for (let i = 0; i < Math.max(1, Math.min(200, o.n | 0 || 1)); i++) {
    const q = edgePos(o, ax, p.box, i);
    if (!q.ok || !(o.d > 0)) { if (!i) p.opsOff = (p.opsOff || 0) + 1; continue; }
    const uv = [q.at[ua] - p.box[ua], q.at[va] - p.box[va]], [x, y] = loc(uv), n = q.f < 3 ? 1 : -1, st = [0, 0]; st[q.f % 3 === ua ? 0 : 1] = n;
    const inn = loc([uv[0] + st[0], uv[1] + st[1]]), e = inn[0] > x + 0.5 ? 0 : inn[0] < x - 0.5 ? 1 : inn[1] > y + 0.5 ? 2 : 3;
    p.drills.push({ x: R1(x), y: R1(y), d: o.d, depth: +o.depth || 30, face: `E${e + 1}`, side: `торец ${SIDES[q.f % 3][q.f < 3 ? '-' : '+']}`, note: 'по заказу', op: o.id, ...(o.z ? { z: o.z } : {}) });
    p.edgeHoles.push({ at: q.at, f: q.f, d: +o.d, id: o.id });
  }
  const n = p.edgeHoles.length; if (n) notes.push(`отв. в торцах: ${n}`);
  p.edgeSig = JSON.stringify(ops.map(({ id, note, ...o }) => o)); p.shapeSig = (p.shapeSig || '') + p.edgeSig;
}
export function applyShape(m, p, c) {
  const ax = thickAx(p), sh = p.slope || (p.form?.bev && m.shape?.[p.key]) ? { ...(m.shape?.[p.key] || {}), bev: { ...m.shape?.[p.key]?.bev, ...p.form.bev } } : m.shape?.[p.key] || p.form || {}, // p.form — контур по правилам (угловые модули), свой важнее
     fits = (m.fit || []).filter((f) => f.key === p.key && FITS[f.k]).map((f) => resolveFit(f, ax, p.box));
  for (const f of fits) c.hw(fitName(f), fitQty(f));
  if (p.prism) return;
  const side = (m.ops?.[p.key] || []).filter((o) => o.t === 'edge'), ops = [...(p.auto || []), ...(m.ops?.[p.key] || []).filter((o) => o.t !== 'edge'), ...fits.flatMap((f) => fitOps(f, ax, p.box, p.box[3 + ax]))];
  const notes = [], shaped = isShaped(sh), bev = bevUV(sh.bev, ax);
  if (shaped || ops.length || bev) {
    const [ua, va] = faceAxes(ax), U = p.box[3 + ua], V = p.box[3 + va], T = p.box[3 + ax], loc = toPart(p, U, V);
    const { pts, fixed, corners, trace, own } = shaped ? shapeTrace(sh, U, V, ax) : { pts: [[0, 0], [U, 0], [U, V], [0, V]], corners: [] };
    p.face = { ax, pts, holes: [] };
    if (bev) {
      p.face.bev = bev; // торцы под углом: [u0, u1, v0, v1], знак — какая пласть короче
      const fl = byV(p, U, V), [x0, x1, y0, y1] = fl ? [bev[2], bev[3], bev[0], bev[1]] : bev;
      p.bevel = [y1, y0, x0, x1].map((d) => ({ deg: Math.round(Math.abs(d) * 100) / 100, short: SIDES[ax][d > 0 ? '-' : '+'] }));
      const by = new Map(); for (const [k, d] of Object.entries(sh.bev)) if (+d) { const t = `${String(Math.round(Math.abs(d) * 100) / 100).replace('.', ',')}°, короче ${SIDES[ax][d > 0 ? '-' : '+']}`; by.set(t, [...(by.get(t) || []), SIDES[k[0] === 'v' ? (ax === 1 ? 2 : 1) : ax === 0 ? 2 : 0][k[1] === '1' ? '+' : '-']]); }
      for (const [t, l] of by) notes.push(`торец ${l.join(', ')} под углом ${t}`);
    }
    if (shaped) {
      const cut = corners.filter((k) => k?.t === 'cut').length, rr = corners.filter((k) => k?.t === 'round').map((k) => Math.round(k.a)), nn = corners.filter((k) => k?.t === 'notch').map((k) => `${Math.round(k.a)}×${Math.round(k.b)}`);
      p.base = pts.map(loc); p.flat = { area: trace.area, len: trace.len }; p.band = bandRuns(trace, loc, p.edges);
      if (trace.cross) p.shapeCross = true;
      if (own) notes.push(`свой контур, точек: ${sh.p.length}`);
      if (nn.length) notes.push(`вырез угла ${nn.join(', ')}`);
      if (cut) notes.push(`срез углов: ${cut}`);
      if (rr.length) notes.push(`скругление R${[...new Set(rr)].join('/R')}`);
      if (fixed) c.warnings.push(own ? `«${p.name}»: скругления контура больше соседних сторон — уменьшены, чтобы поместились.` : `«${p.name}»: срезы углов больше детали — уменьшены, чтобы поместились.`);
    }
    const r = ops.length ? machineFace({ ax, U, V, T, base: pts, ops }) : { none: true, off: [] };
    if (r.gone) c.warnings.push(`«${p.name}»: вырез больше самой детали — не применён.`);
    if (r.off.length) p.opsOff = r.off.length;
    if (!r.none && !r.gone) {
      if (r.pieces > 1) p.opsSplit = r.pieces;
      Object.assign(p.face, { pts: r.pts, holes: r.holes.map((h) => h.pts), layers: r.layers.map((l) => ({ z0: l.z0, z1: l.z1, polys: l.polys.map((q) => ({ pts: q.pts, holes: q.holes.map((h) => h.pts) })) })) });
      const R1 = (v) => Math.round(v * 10) / 10, front = p.name === 'Дверь' || p.name === 'Фасад ящика';
      const place = (o) => ({ face: o.side === '-' && front ? 'B' : 'A', side: o.depth > 0 && o.depth < T ? (front && o.side === '-' ? 'внутренняя сторона' : SIDES[ax][o.side === '-' ? '-' : '+']) : 'насквозь', depth: o.depth > 0 && o.depth < T ? +o.depth : 'сквозное' });
      p.drills = []; p.mill = [];
      const [H, W] = sizeHV(ax, p.box), uv = ([h, v]) => (ax === 0 ? [v, h] : [h, v]);
      for (const o of ops) {
        if (r.off.includes(o)) continue;
        const rings = opRings(o, H, W).filter((q) => !q.c || (q.c[0] > -q.c[2] / 2 && q.c[1] > -q.c[2] / 2 && q.c[0] < H + q.c[2] / 2 && q.c[1] < W + q.c[2] / 2)), at = place(o), note = `${o.note || (o.t === 'perf' ? 'перфорация' : 'по заказу')}${o.t === 'hole' && o.cs > o.d ? `, зенковка Ø${String(o.cs).replace('.', ',')}` : ''}`;
        if (rings[0]?.c && rings[0].c[2] <= DRILL_MAX) {
          const all = rings.map((q) => loc(uv(q.c)).map(R1));
          p.drills.push({ x: all[0][0], y: all[0][1], d: rings[0].c[2], ...(o.cs > o.d ? { cs: +o.cs, csSide: SIDES[ax][o.side === '-' ? '-' : '+'] } : {}), ...at, ...(front && o.side === '-' && o.cs > o.d ? { face: 'B' } : {}), note, ...(o.id && !o.src ? { op: o.id } : {}), ...(all.length > 1 ? { all } : {}) });
        } else if (typeof at.depth === 'number') for (const q of rings) {
          const cc = q.c && loc(uv(q.c));
          p.mill.push({ pts: q.pts.map((x) => loc(uv(x))), ...(cc ? { c: [...cc, q.c[2]] } : {}), depth: at.depth, face: at.face, side: at.side, note: opNote(o) });
        }
      }
      // круги: сверлёные (drill) рисует слой присадки, большие — контурный слой кругом
      p.outlineCirc = r.holes.map((h) => (h.c ? { x: loc(h.c)[0], y: loc(h.c)[1], d: h.c[2], drill: h.c[2] <= DRILL_MAX } : null));
      const cnt = new Map();
      for (const o of [...(p.auto || []), ...(m.ops?.[p.key] || [])]) if (!r.off.includes(o)) { const k = opNote(o); cnt.set(k, (cnt.get(k) || 0) + 1); }
      for (const [k, v] of cnt) notes.push(v > 1 ? `${k} (${v} шт)` : k);
      for (const f of fits) notes.push(`под «${FITS[f.k].name}»`);
      p.opsSig = JSON.stringify(ops.map((o) => { const { id, src, fit, note, ...q } = o; return q; }));
    }
    // одни сверления — деталь остаётся прямоугольной; фрезеровка и вырезы — контур для ЧПУ
    if (shaped || (p.opsSig && (p.mill.length || p.face.pts.length > 4 || p.outlineCirc.some((q) => !q?.drill)))) {
      p.outline = p.face.pts.map(loc);
      p.outlineHoles = p.face.holes.map((h) => h.map(loc));
      if (trace && p.face.pts === pts) p.outlineSegs = trace.segs.map((s) => mapSeg(s, loc)); // вырезы контур не тронули — дуги точные
      notes.push('контур — по DXF');
    }
    if (!shaped && !p.opsSig && !bev) delete p.face;
    p.shapeSig = (own ? JSON.stringify([pts.filter((_, i) => pts.length < 200 || i % 2).map((q) => q.map(Math.round)), p.band.map((b) => [b.e, Math.round(b.len)])]) : JSON.stringify(corners.map((k) => k && [k.t, Math.round(k.a), Math.round(k.b)]))) + (p.opsSig || '');
    if (bev) p.shapeSig += `|bev${bev.join('/')}`; else if (!p.opsSig && !shaped) delete p.shapeSig;
  }
  if (side.length) edgeDrills(p, ax, side, notes);
  // наклон: своя деталь может стоять под любым углом (q — поворот вокруг произвольной оси)
  const deg = +sh.tilt?.deg || 0;
  if ((deg || sh.tilt?.q) && (m.type === 'free' || p.hand || (m.free || []).some((f) => f.id === p.key))) {
    p.tilt = sh.tilt.q ? { q: sh.tilt.q } : { ax: sh.tilt.ax || 'x', deg };
    notes.push(sh.tilt.q ? 'ставится под углом' : `ставится под углом ${Math.abs(Math.round(deg * 10) / 10)}°`);
  }
  if (notes.length) p.note = [p.note, `${shaped || p.tilt ? 'Фигурная' : 'Обработка'}: ${notes.join(', ')}`].filter(Boolean).join('; ');
}

// Дно ящика. Шариковые направляющие (Стандарт): ХДФ снизу на боках. Скрытые направляющие (Blum MOVENTO,
// Hettich Actro 5D): ЛДСП между боками, передней и задней стенкой, на BOT_RECESS мм выше низа боков —
// под дном остаётся место для направляющей; ещё пара захватов (замков) спереди под дном.
// Длина короба: у скрытых направляющих Blum ящик на 10 мм короче номинальной длины направляющей
const boxLen = (m, L) => (isBlum(m) && hwSysOf(m).under ? L - NL_CUT : L);
function drawerBottom(m, part, hw, { kd, bx, by, bz, bw, L, zF, si }) {
  const r = m.rules, tb = r.tBox;
  if (!hwSysOf(m).under) {
    part({ key: `${kd}-bot`, name: 'Дно ящика', group: 'Ящики', mat: 'back', L: bw, Wd: L, T: r.tBack, edges: [0, 0, 0, 0], box: [bx, by - r.tBack, bz, bw, r.tBack, L], sec: si });
    return;
  }
  const w = bw - 2 * tb, d = zF - (bz + tb);
  part({ key: `${kd}-bot`, name: 'Дно ящика', group: 'Ящики', mat: 'box', L: w, Wd: d, T: tb, edges: [0, 0, 0, 0], box: [bx + tb, by + BOT_RECESS, bz + tb, w, tb, d], sec: si,
    note: `под скрытые направляющие: дно утоплено на ${BOT_RECESS} мм от низа боков; в задней стенке ящика — отверстия под крючки направляющих по шаблону производителя` });
  hw('Захваты скрытых направляющих (пара)', 1, `${kd}-side-l`);
}

const groovesOf = (c) => c.parts.some((p) => p.auto);
// Угол, где другая деталь идёт на всю длину (m.flip['торец|пласть']): торцевая удлиняется, вторая укорачивается.
function applyFlips(m, c) {
  for (const id of Object.keys(m.flip)) {
    const [a, b] = id.split('|').map((k) => c.parts.find((p) => p.key === k));
    const j = a && b && pair(a, b);
    if (!j || j.id !== id) continue;
    const E = [...a.box], F = [...b.box], { ax, te } = j, lowEnd = Math.abs(E[te] - F[te]) < 1, hiEnd = Math.abs(E[te] + E[te + 3] - F[te] - F[te + 3]) < 1;
    if (!lowEnd && !hiEnd) continue; // не угол: торец стоит посреди пласти
    const cut = lowEnd ? E[te] + E[te + 3] - F[te] : F[te] + F[te + 3] - E[te];
    if (F[te + 3] - cut < 20) continue;
    if (lowEnd) F[te] += cut;
    F[te + 3] -= cut;
    if (j.s > 0) E[ax] -= j.TF;
    E[ax + 3] += j.TF;
    setBox(a, E); setBox(b, F);
  }
}
function finish(m, c) {
  const r = m.rules, trim = r.trim ?? 10;
  if (m.raw) return c; // корпус острова: крепёж, форма и проверки — один раз, вместе со всем островом
  for (const a of m.hwAdd || []) if (a.n > 0) c.hw(addedName(a), +a.n); // добавлено из своих каталогов
  if (m.type !== 'free' && m.free?.length) handParts(m, c);
  if (m.slope) { applySlope(m, c, { hinges: (p, h) => (isBlum(at(m, p.key)) ? blumHinges(h, p.kg) : hingesFor(h, p.kg)), hingeAt }); alignHinges(m, c.parts); }
  applyEdits(m, c);
  if (m.flip) applyFlips(m, c);
  // волокна на фасадах: вертикально / горизонтально на всех, если так выбрано (своя настройка детали важнее)
  const fg = { v: 1, h: 0 }[r.frontGrain];
  if (fg != null) for (const p of c.parts) if (p.mat === 'front' && p.grain == null && thickAx(p) === 2) p.grain = fg;
  if (m.style && (m.type === 'cabinet' || m.type === 'corner')) applyFronts(m, c);
  const hang = applyHang(m, c);
  if (groovesOf(c) || c.parts.some((p) => p.form) || m.shape || m.fit?.length || Object.keys(m.ops || {}).length) for (const p of c.parts.slice()) applyShape(m, p, c);
  const out = [];
  for (const p of c.parts) {
    const sL = p.sheetL || r.sheetL, sW = p.sheetW || r.sheetW, maxL = sL - 2 * trim, maxW = sW - 2 * trim;
    const fits = toOrder(p) || p.mat === 'back' || p.mat === 'top' || !!p.prism || (p.L <= maxL && p.Wd <= maxW) || (p.L <= maxW && p.Wd <= maxL);
    const only = p.auto && !m.ops?.[p.key]?.length && !m.shape?.[p.key]; // только паз под стенку — резать можно, паз останется в примечании
    const pieces = !fits && r.splitBig && (!p.face || only) ? splitPart(only ? { ...p, face: undefined, outline: undefined, outlineHoles: undefined, mill: undefined } : p, maxL, maxW) : null;
    if (pieces) {
      out.push(...pieces);
      c.hw('Шкант 8×30', (pieces.length - 1) * Math.max(2, Math.ceil(p.Wd / 150)));
    } else {
      out.push(p);
      if (!fits) c.warnings.push(`«${p.name}» ${Math.round(p.L)}×${Math.round(p.Wd)} не помещается на лист ${sL}×${sW}.`);
    }
  }
  // пильный размер — чистовой минус кромка: по нему раскрой, список деталей и бирки
  for (const p of out) { const q = cutSize(p); p.cutL = q.L; p.cutWd = q.W; }
  c.parts.splice(0, c.parts.length, ...out);
  // стыки: крепёж считается по самим деталям (joints.js) — тот же список сверлит и рисует фурнитуру
  const joints = jointsOf(m, c.parts, takenHoles(m, c.parts));
  for (const [k, n] of Object.entries(jointHardware(joints))) c.hw(k, n);
  return { parts: c.parts, hardware: c.hardware, warnings: [...new Set(c.warnings)], extras: c.extras, joints, hang, summary: summarize(m, c.parts) };
}

export function build(m) {
  return m.type === 'corner' ? buildCorner(m, collector(m), { hingesFor, doorKg, handleHw, finish }) : m.type === 'table' ? buildTable(m) : m.type === 'free' ? buildFree(m) : buildCabinet(m);
}

export const SEEN_TOP = 1700; // верх ниже этого виден сверху
export const TIP_HW = 'Уголок крепления к стене (от опрокидывания)';
// Сколько уголков против опрокидывания: от 1500 мм высоты или если ящики и изделие вдвое выше глубины.
export function tipBrackets(m) {
  if (m.type !== 'cabinet' || m.island || m.rules.base === 'none' || m.H < 1000) return 0;
  const drawers = m.sections.some((s) => s.comps.some((c) => c.fill === 'drawers' && c.drawers > 0));
  if (m.H < 1500 && !(drawers && m.H >= 2 * m.D)) return 0;
  return m.W > 1200 ? 3 : 2;
}

// Где начинается внутренняя глубина: за стенкой в пазу или в четверти
// у шкафа с секцией «без дна» стенка всегда накладная
export const backZ = (r, m) => (!r.back || (m && !m.slope && m.sections?.some((s) => s.knee)) ? 0 : r.backMode === 'groove' ? 10 + r.tBack : r.backMode === 'rebate' ? r.tBack : 0);

// ---------- Корпусная мебель: шкафы, комоды, тумбы, стеллажи, пеналы ----------
const LID_SCREW = 'Саморез 3,5×30';
// Цоколь под ступенчатым фасадом: прямые куски под каждой глубиной и короткие возвраты между ними
function plinthStep(m, part, cuts, { P, t, ev, x0, x1 }) {
  const n = cuts.length, r = m.rules, X = [x0]; let x = x0;
  for (let i = 0; i < n; i++) { const tp = i ? partT(m, `s${i}-partition`) : 0; if (i) X.push(cuts[i] > cuts[i - 1] ? x + tp : x); x += tp + m.sections[i].w; }
  X.push(x1);
  const runs = []; cuts.forEach((v, i) => { const l = runs[runs.length - 1]; if (l && l.v === v) l.b = X[i + 1]; else runs.push({ v, a: X[i], b: X[i + 1] }); });
  const z = (v) => m.D - t - r.plinthSetback - v;
  runs.forEach((q, i) => {
    const out = (o) => (o && o.v > q.v ? ev : 0); // торец у выступающего куска виден
    part({ key: i ? `plinth${i}` : 'plinth', name: 'Цоколь', group: 'Корпус', mat: 'body', L: q.b - q.a, Wd: P, T: t, edges: [ev, 0, out(runs[i - 1]), out(runs[i + 1])], box: [q.a, 0, z(q.v), q.b - q.a, P, t] });
    const nx = runs[i + 1]; if (!nx) return;
    const d = Math.abs(nx.v - q.v), lo = Math.max(nx.v, q.v); // возврат стоит под глубокой секцией
    if (d > 20) part({ key: `plinth-ret${i}`, name: 'Цоколь боковой', group: 'Корпус', mat: 'body', L: d, Wd: P, T: t, edges: [ev, 0, 0, 0], box: [nx.v > q.v ? q.b - t : q.b, 0, z(lo), t, P, d] });
  });
}
// Карниз-планка: фасадная планка от крыши до потолка, за ней — подкладка, по бокам — возвраты к стене
function fascia(m, part, hw, { Hc, h, t, ev, cuts }) {
  const r = m.rules, { W } = m, D = m.D - Math.max(...cuts), sides = r.fasciaSides !== 0 ? t : 0;
  part({ key: 'fascia', name: 'Карниз', group: 'Фасады', mat: 'front', L: W, Wd: h - 1, T: r.tFront, edges: [ev, ev, ev, ev], box: [0, Hc + 1, D, W, h - 1, r.tFront] });
  part({ key: 'fascia-b', name: 'Подкладка карниза', group: 'Корпус', mat: 'body', L: W - 2 * sides, Wd: h, T: t, edges: [0, 0, 0, 0], box: [sides, Hc, D - t, W - 2 * sides, h, t] });
  if (sides) for (const [k, x, nm] of [['l', 0, 'левый'], ['r', W - t, 'правый']]) part({ key: `fascia-${k}`, name: `Карниз боковой ${nm}`, group: 'Корпус', mat: 'body', L: D, Wd: h, T: t, edges: [ev, 0, 0, 0], box: [x, Hc, 0, t, h, D] });
  hw(LID_SCREW, Math.max(2, Math.ceil(W / 300)), 'fascia');
}
// Боковые доборы: планка в плоскости фасадов закрывает щель до стены; к боку крепится через брусок
function sideFill(m, part, hw, { P, H, t, ev, cuts }) {
  const r = m.rules, h = H - P;
  for (const [k, w, nm, cut] of [['l', +r.fillL || 0, 'левая', cuts[0]], ['r', +r.fillR || 0, 'правая', cuts[cuts.length - 1]]]) {
    if (w < 10) continue;
    const D = m.D - cut, left = k === 'l';
    part({ key: `fill-${k}`, name: `Планка доборная ${nm}`, group: 'Фасады', mat: 'front', L: h, Wd: w - 1, T: r.tFront, edges: [ev, ev, ev, ev], box: [left ? -w : m.W + 1, P, D, w - 1, h, r.tFront], note: 'подрезать по месту под неровность стены' });
    if (w < t + 2) continue;
    part({ key: `fill-${k}-b`, name: 'Брусок добора', group: 'Корпус', mat: 'body', L: h, Wd: 60, T: t, edges: [0, 0, 0, 0], box: [left ? -t : m.W, P, D - 60, t, h, 60] });
    hw(LID_SCREW, 2 * Math.max(2, Math.ceil(h / 500)), `fill-${k}`);
  }
}
// Столешница одного изделия: длиннее плиты — из кусков на стяжках; вырезы под мойку и варочную
export const CUT_SIZE = { sink: { w: 560, h: 480 }, hob: { w: 560, h: 490 } }; // типовые вырезы, если свой размер не задан
export function topJoints(m, w = m.W + 2 * m.rules.topOverSide) {
  const max = Math.max(600, +m.rules.topMax || 3000), x0 = -m.rules.topOverSide, own = (m.topJoin || []).map(Number).filter((v) => v > x0 + 100 && v < x0 + w - 100).sort((a, b) => a - b);
  const cuts = (m.topCut || []).map((q) => [q.x - q.w / 2 - 100, q.x + q.w / 2 + 100]);
  const out = [x0, ...own, x0 + w];
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i + 1] - out[i] <= max + 0.5) continue;
    // стык — как можно дальше, но не ближе 100 мм к вырезу
    let x = out[i] + Math.min(max, out[i + 1] - out[i] - 300);
    for (let k = 0; k < 4; k++) { const c = cuts.find(([a, b]) => x > a && x < b); if (c && c[0] > out[i] + 300) x = c[0]; }
    out.splice(i + 1, 0, Math.round(x));
  }
  return out;
}
function topPieces(m, c, { x0, y, w, d, ev }) {
  const r = m.rules, xs = topJoints(m, w), n = xs.length - 1, roof = c.parts.find((p) => p.key === 'top'), long = r.sheetL - 2 * (r.trim ?? 10);
  for (let i = 0; i < n; i++) {
    const a = xs[i], b = xs[i + 1], L = b - a;
    c.part({ key: i ? `countertop${i}` : 'countertop', name: n > 1 ? `Столешница (часть ${i + 1}/${n})` : 'Столешница', group: 'Корпус', mat: 'body', L, Wd: d, T: r.topT, edges: [ev, 0, i ? 0 : ev, i < n - 1 ? 0 : ev], box: [a, y, 0, L, r.topT, d], ...(L > long ? { sheetL: Math.max(L, +r.topMax || 3000) + 2 * (r.trim ?? 10) } : {}), ...(n > 1 ? { note: 'стык: прямой, на стяжках снизу' } : {}) });
  }
  if (n > 1) c.hw('Стяжка для столешницы', 3 * (n - 1));
  for (const q of m.topCut || []) {
    const op = (p) => ({ id: `cut-${q.id}`, t: 'rect', x: q.x - p.box[0], y: q.z - p.box[2], w: q.w, h: q.h, r: 10, src: 'cut', note: q.k === 'sink' ? 'вырез под мойку' : 'вырез под варочную' });
    for (const p of c.parts.filter((e) => e.key.startsWith('countertop'))) if (q.x + q.w / 2 > p.box[0] && q.x - q.w / 2 < p.box[0] + p.box[3]) { (p.auto ||= []).push(op(p)); p.note = [p.note, `${q.k === 'sink' ? 'мойка' : 'варочная'} ${Math.round(q.w)}×${Math.round(q.h)}, центр ${Math.round(q.x - p.box[0])} от левого края (сверьте с паспортом)`].filter(Boolean).join('; '); }
    // под мойкой и варочной крыша корпуса тоже вырезана
    if (roof && q.x - q.w / 2 > roof.box[0] + 15 && q.x + q.w / 2 < roof.box[0] + roof.box[3] - 15 && q.z - q.h / 2 > 15 && q.z + q.h / 2 < roof.box[5] - 15) { (roof.auto ||= []).push(op(roof)); roof.note = [roof.note, `${q.k === 'sink' ? 'вырез под мойку' : 'вырез под варочную'}`].filter(Boolean).join('; '); }
    if (q.k === 'hob') c.extras.push({ type: 'hob', box: [q.x - q.w / 2 - 15, y + r.topT, q.z - q.h / 2 - 15, q.w + 30, 5, q.h + 30] });
    else c.extras.push({ type: 'sink', box: [q.x - q.w / 2 - 10, y + r.topT, q.z - q.h / 2 - 10, q.w + 20, 3, q.h + 20], deep: 180 });
    c.hw(q.k === 'sink' ? 'Мойка врезная (вырез в столешнице)' : 'Варочная панель встраиваемая (вырез в столешнице)', 1);
  }
}

function buildCabinet(m) {
  if (m.island) return buildIsland(m);
  const r = m.rules, t = r.t;
  const c = collector(m);
  const { part, hw, warnings, extras } = c;
  const { W, D } = m;
  const P = baseH(m);
  const Hc = m.H - topH(m); // верх корпуса
  const n = m.sections.length;
  const ev = r.edgeVisible, eh = r.edgeHidden;
  const doorGroups = [];
  // вкладные фасады стоят между деталями корпуса, заподлицо с их передним краем
  const inset = r.fronts === 'inset' && r.doors !== 'slide', ZF = inset ? D - r.tFront : D;
  // задняя стенка «в паз»: ХДФ в пазу 10 мм от заднего края боков, крыши и дна;
  // перегородки и полки стоят перед ней (BZ — где начинается внутренняя глубина)
  // «в четверть»: ступенька по заднему краю тех же деталей, стенка заподлицо с задним краем корпуса
  // секция без дна (место для ног, стиральной машины): соседние стойки идут до пола, дно и цоколь — только у остальных
  const knee = m.sections.map((s) => !!s.knee && !m.slope), anyKnee = knee.some(Boolean);
  if (anyKnee && r.back && r.backMode !== 'nail') warnings.push('Секция без дна: задняя стенка поставлена накладной — в паз она здесь не встанет.');
  const rebate = !anyKnee && !!r.back && r.backMode === 'rebate', groove = !anyKnee && ((!!r.back && r.backMode === 'groove') || rebate);
  const BZ = anyKnee ? 0 : backZ(r);

  // верхний торец боков ниже уровня глаз виден — его тоже кромят
  const et = !['countertop', 'cornice'].includes(r.top) && r.base !== 'none' && Hc < SEEN_TOP ? ev : 0;
  // у каждой детали корпуса может быть своя толщина (исключение m.own)
  const tL = partT(m, 'side-l'), tR = partT(m, 'side-r'), tT = partT(m, 'top'), tB = partT(m, 'bottom'), Wi = W - tL - tR;
  part({ key: 'side-l', name: 'Бок левый', group: 'Корпус', mat: 'body', L: Hc, Wd: D, T: tL, edges: [ev, 0, 0, et], box: [0, 0, 0, tL, Hc, D] });
  part({ key: 'side-r', name: 'Бок правый', group: 'Корпус', mat: 'body', L: Hc, Wd: D, T: tR, edges: [ev, 0, 0, et], box: [W - tR, 0, 0, tR, Hc, D] });
  part({ key: 'top', name: 'Крыша', group: 'Корпус', mat: 'body', L: Wi, Wd: D, T: tT, edges: [ev, 0, 0, 0], box: [tL, Hc - tT, 0, Wi, tT, D] });
  // куски дна между стойками: [x, ширина]
  const runs = []; let rx = tL;
  m.sections.forEach((s, i) => { const tp = i ? partT(m, `s${i}-partition`) : 0; if (!knee[i]) { const l = runs[runs.length - 1]; if (i && !knee[i - 1] && l) l[1] += tp + s.w; else runs.push([rx + tp, s.w]); } rx += tp + s.w; });
  const floorRuns = anyKnee ? runs : [[tL, Wi]];
  floorRuns.forEach(([x, w], i) => part({ key: i ? `bottom${i}` : 'bottom', name: 'Дно', group: 'Корпус', mat: 'body', L: w, Wd: D, T: tB, edges: [ev, 0, 0, 0], box: [x, P, 0, w, tB, D] }));

  // секция мельче спереди: её фасады и передний край корпуса отступают вглубь
  const cutOfS = (i) => (r.doors === 'slide' ? 0 : Math.max(0, Math.min(+m.sections[i]?.stepF || 0, D - 200)));
  const cuts = m.sections.map((_, i) => cutOfS(i)), stepped = cuts.some((v) => v > 0);
  if (r.base === 'plinth' && P > 0) {
    if (anyKnee) floorRuns.forEach(([x, w], i) => part({ key: i ? `plinth${i}` : 'plinth', name: 'Цоколь', group: 'Корпус', mat: 'body', L: w, Wd: P, T: t, edges: [ev, 0, 0, 0], box: [x, 0, D - t - r.plinthSetback, w, P, t] }));
    else if (!stepped) part({ key: 'plinth', name: 'Цоколь', group: 'Корпус', mat: 'body', L: Wi, Wd: P, T: t, edges: [ev, 0, 0, 0], box: [tL, 0, D - t - r.plinthSetback, Wi, P, t] });
    else plinthStep(m, part, cuts, { P, t, ev, x0: tL, x1: W - tR });
  }
  const legs = ['legs', 'clip', 'wheels'].includes(r.base) && P > 0, wheels = r.base === 'wheels';
  if (legs) {
    const xs = [50, W - 50];
    for (let i = 1, x = tL; i < n; i++) { const tp = partT(m, `s${i}-partition`); x += m.sections[i - 1].w + tp; xs.splice(xs.length - 1, 0, x - tp / 2); }
    for (const x of xs) for (const z of [50, D - 50]) extras.push({ type: wheels ? 'wheel' : 'leg', x, z, h: P });
    hw(wheels ? `Колесо мебельное Ø${Math.round(P * 0.75)} мм` : 'Опора регулируемая', xs.length * 2);
    if (r.base === 'clip') { // цоколь приставной: держится клипсами за передние опоры
      const list = anyKnee ? floorRuns.map(([x, w]) => { const a = x <= tL + 1 ? 0 : x, b = x + w >= W - tR - 1 ? W : x + w; return [a, b - a]; }) : [[0, W]];
      list.forEach(([x, w], i) => part({ key: i ? `plinth${i}` : 'plinth', name: 'Цоколь', group: 'Корпус', mat: 'body', L: w, Wd: P - 2, T: t, edges: [ev, 0, 0, 0], box: [x, 0, D - t - (r.plinthSetback || 50), w, P - 2, t], clip: true }));
      hw('Клипса цоколя', xs.length);
    }
    // у изделия на опорах боковины стоят на дне, а не на полу
    c.parts[0].box[1] = P; c.parts[0].box[4] = Hc - P; c.parts[0].L = Hc - P;
    c.parts[1].box[1] = P; c.parts[1].box[4] = Hc - P; c.parts[1].L = Hc - P;
  }
  // высокий или узкий шкаф на полу крепят к стене — иначе выдвинутые ящики или ребёнок его опрокинут
  const nTip = tipBrackets(m);
  if (nTip) hw(TIP_HW, nTip);
  if (r.top === 'cornice') {
    part({ key: 'cornice', name: 'Карниз', group: 'Корпус', mat: 'body', L: W + 2 * r.topOverSide, Wd: D + r.topOverFront, T: t, edges: [ev, 0, ev, ev], box: [-r.topOverSide, Hc, 0, W + 2 * r.topOverSide, t, D + r.topOverFront] });
    hw(LID_SCREW, 2 * Math.max(2, Math.ceil(W / 400)), 'cornice');
  }
  if (r.top === 'fascia') fascia(m, part, hw, { Hc, h: m.H - Hc, t, ev, cuts });
  if (!m.slope) sideFill(m, part, hw, { P, H: m.H, t, ev, cuts });
  if (r.top === 'countertop') {
    const tw = W + 2 * r.topOverSide, td = D + r.topOverFront;
    topPieces(m, c, { x0: -r.topOverSide, y: Hc, w: tw, d: td, ev });
  }

  // Ряд секций в проёме x0…, y0…y1. Проём — весь корпус или отсек, который снова разделили (cm.sub): вложенность не ограничена.
  // b — что вокруг проёма: { l, r, d, u: { t — толщина детали, out — это край изделия } } — от этого зависит, насколько фасад её накрывает.
  // hid — проём закрыт дверью верхнего уровня: своих фасадов внутри нет.
  // bz — где начинается глубина в этом проёме: у секции с отступом сзади (короб, труба, колонна) — дальше от стены
  const stepOf = (i) => (groove ? 0 : Math.max(0, Math.min(+m.sections[i]?.step || 0, D - 150)));
  const bay = (list, X, y0b, y1b, pre, b, si0, hid, bz0 = BZ, cut0 = 0) => {
    let x = X;
    const nl = list.length;
    list.forEach((s, li) => {
      const k = `${pre}s${li}`, si = si0 ?? li, tp = li ? partT(m, `${k}-partition`) : 0, st = pre ? 0 : stepOf(li), BZ = bz0 + st, pz = pre ? bz0 : bz0 + Math.min(st, li ? stepOf(li - 1) : st), nm = pre ? `${nodeLabel(k)}` : `Секция ${si + 1}`;
      // D и ZF — передний край корпуса и плоскость фасадов именно этой секции
      const fc = pre ? cut0 : cuts[li], D = m.D - fc, ZF = inset ? D - r.tFront : D, deepL = !pre && li > 0 && cuts[li - 1] < fc, deepR = !pre && li < nl - 1 && cuts[li + 1] < fc;
      if (li) {
        // перегородка вложенного ряда: за вкладной дверью она короче
        const dp = m.D - (pre ? fc : Math.min(fc, cuts[li - 1])) - pz - (hid && inset ? r.tFront + 3 : 0);
        const lo = !pre && (knee[li] || knee[li - 1]) ? (legs ? P : 0) : y0b;
        part({ key: `${k}-partition`, name: 'Перегородка', group: 'Корпус', mat: 'body', L: y1b - lo, Wd: dp, T: tp, edges: [ev, 0, 0, 0], box: [x, lo, pz, tp, y1b - lo, dp], ...(pre ? { sec: si } : {}) });
        x += tp;
      }
      const x0 = x, x1 = x + s.w;
      if (s.w > 900 && t <= 18) warnings.push(`${nm}: полка ${Math.round(s.w)} мм длиннее 900 мм может прогибаться.`);
      if (s.w < 150) warnings.push(`${nm}: ширина ${Math.round(s.w)} мм слишком мала.`);
      const L0 = li ? { t: tp, out: false } : b.l, R0 = li < nl - 1 ? { t: partT(m, `${pre}s${li + 1}-partition`), out: false } : b.r;
      const over = (q) => (q === L0 && deepL || q === R0 && deepR ? -r.gap / 2 : q.out ? q.t : q.t / 2); // у выступающей соседки фасад встаёт рядом, а не на торец

      let y = y0b;
      const ranges = s.comps.map((cm, ci) => {
        const y0 = y, y1 = y + cm.h, kc = `${k}-c${ci}`, sub = !!cm.sub?.length;
        y = y1;
        if (ci < s.comps.length - 1) {
          const key = `${k}-shelf${ci}`, rs = rulesAt(m, key), ts = shelfT(m, k, ci), nx = s.comps[ci + 1], kind = sub || nx.sub?.length ? '' : cm.shelf; // полка над отсеком: обычная, съёмная или стеклянная; под перегородкой — всегда закреплённая
          const split = (sub && cm.front !== 'door') || (nx.sub?.length && nx.front !== 'door'); // на полку опираются свои фасады — она до края
          const set = split && m.own?.[key]?.shelfSetback == null ? 0 : rs.shelfSetback;
          part({ key, name: 'Полка', group: 'Корпус', mat: 'body', L: s.w, Wd: D - set - BZ, T: ts, edges: [ev, 0, 0, 0], box: [x0, y1, BZ, s.w, ts, D - set - BZ], sec: si });
          const sh = c.parts[c.parts.length - 1], dev = (q) => q.front === 'open' && q.fill === 'none' && !q.sub?.length;
          if (PRODUCTS[m.kind]?.vent && r.ventGap > BZ && (dev(cm) || dev(nx))) { const cut = r.ventGap - BZ; sh.box[2] += cut; setShelfDepth(sh, sh.box[5] - cut); sh.note = `сзади зазор ${Math.round(r.ventGap)} мм для воздуха (до выбора модели техники)`; }
          if (inset && (hid || (cm.front === 'door' && nx.front === 'door' && !nx.split))) setShelfDepth(sh, D - Math.max(set, r.tFront + 3) - BZ);
          if (kind === 'adj' || kind === 'glass') {
            const g = rs.shelfGap ?? 1;
            Object.assign(sh, { adjustable: true, L: s.w - 2 * g, name: kind === 'glass' ? 'Полка стеклянная' : 'Полка съёмная' }); sh.box[0] = x0 + g; sh.box[3] = s.w - 2 * g;
            if (kind === 'glass') Object.assign(sh, { mat: 'glass', decor: null, texture: null, decorName: 'Прозрачное', color: '#dfece8', T: r.tGlass || 6, edges: [0, 0, 0, 0], box: [...sh.box.slice(0, 4), r.tGlass || 6, sh.box[5]] });
            hw(kind === 'glass' ? 'Полкодержатель для стекла' : 'Полкодержатель', 4, sh.key);
          }
          y += ts;
        }
        if (cm.h < 100) warnings.push(`${nm}: отсек ${ci + 1} ниже 100 мм.`);
        if (sub) {
          const dn = ci ? { t: shelfT(m, k, ci - 1), out: false } : b.d, up = ci < s.comps.length - 1 ? { t: shelfT(m, k, ci), out: false } : b.u;
          bay(cm.sub, x0, y0, y1, `${kc}-`, { l: L0, r: R0, d: dn, u: up }, si, hid || cm.front === 'door', BZ, fc);
        } else {
          if (cm.fill === 'rail') {
            hw('Штанга Ø25, мм', Math.round(s.w - 4));
            hw('Штангодержатель', 2);
            extras.push({ type: 'rail', x0: x0 + 2, x1: x1 - 2, y: y1 - Math.max(30, Math.min(cm.h - 30, cm.railY ?? 60)), z: (D + BZ - backZ(r, m)) / 2, sec: si, comp: ci, node: kc });
          }
          // ящики в проёме, закрытом общей дверью, — внутренние
          const inn = hid && cm.fill === 'drawers' ? { ...cm, inner: cm.inner || cm.drawers, front: 'door' } : hid && cm.front !== 'door' ? { ...cm, front: 'door' } : cm;
          if (cm.fill !== 'drawers' || hid) interior(fc ? { ...m, D } : m, c, { s, si, ci, cm: inn, k, x0, x1, y0, y1, BZ });
        }
        return { cm, ci, y0, y1 };
      });

      if (r.back && !groove && !pre) {
        const nst = li < nl - 1 ? stepOf(li + 1) : st, bx0 = si === 0 ? 0 : st > stepOf(li - 1) ? x0 : x0 - tp / 2, bx1 = si === n - 1 ? W : st > nst ? x1 : x1 + R0.t / 2; // у глубокой перегородки стенка мелкой секции встаёт рядом с ней
        const kn = knee[li], b0 = !kn ? P : ranges.length > 1 ? ranges[1].y0 - shelfT(m, k, 0) : Hc; // без дна стенка — только над нижней нишей
        if (kn && ranges.length < 2) { // вместо стенки — царга под крышей: держит стойки
          const hr = Math.max(60, Math.min(+s.rail || 150, ranges[0].y1 - 300)); part({ key: `${k}-rail`, name: 'Царга', group: 'Корпус', mat: 'body', L: s.w, Wd: hr, T: t, edges: [ev, 0, 0, 0], box: [x0, y1b - hr, BZ, s.w, hr, t], sec: si });
        }
        if (Hc - b0 > 30) part({ key: `${k}-back`, name: 'Задняя стенка', group: 'Задняя стенка', mat: 'back', L: Hc - b0, Wd: bx1 - bx0 - 2, T: r.tBack, edges: [0, 0, 0, 0], box: [bx0 + 1, b0, st - r.tBack, bx1 - bx0 - 2, Hc - b0, r.tBack] });
        if (Hc - b0 > 30) hw('Гвоздь для ХДФ', Math.ceil(((Hc - b0) * 2 + (bx1 - bx0) * 2) / 150));
      }
      x = x1;
      if (hid) return;

      // Фасады: соседние отсеки с дверью объединяются в одну дверь (или несколько створок)
      const fx0 = inset ? x0 + r.gap / 2 : x0 - over(L0), fx1 = inset ? x1 - r.gap / 2 : x1 + over(R0);
      const cover = (i0, i1) => (inset ? [ranges[i0].y0 + r.gap / 2, ranges[i1].y1 - r.gap / 2] : [
        ranges[i0].y0 - (i0 === 0 ? over(b.d) : shelfT(m, k, i0 - 1) / 2),
        ranges[i1].y1 + (i1 === s.comps.length - 1 ? over(b.u) : shelfT(m, k, i1) / 2),
      ]);
      for (let i = 0; i < ranges.length; i++) {
        const cm = ranges[i].cm;
        if (cm.front === 'door') {
          let j = i;
          while (j + 1 < ranges.length && ranges[j + 1].cm.front === 'door' && !ranges[j + 1].cm.split) j++;
          if (r.doors === 'slide') { i = j; continue; } // у купе свои двери на всю ширину
          // двери создаются после всех секций: дверь может перекрыть и соседнюю секцию (joinNext)
          const [yA, yB] = cover(i, j);
          doorGroups.push({ s, li, list, si, k, i, j, yA, yB, fx0, fx1, fc, D, deepL, deepR, l: L0, r: R0, secs: [si], mirror: ranges.slice(i, j + 1).some((q) => q.cm.acc?.includes('mirror')) });
          i = j;
        } else if (!cm.sub?.length && cm.front === 'drawer' && cm.fill === 'drawers' && cm.drawers > 0) {
          const [yA, yB] = cover(i, i);
          const nd = cm.drawers;
          const HF = drawerHeights(cm, yB - yA - r.gap * nd);
          let fyNext = yA + r.gap / 2;
          const wF = fx1 - fx0 - r.gap;
          if (wF > 1000) warnings.push(`${nm}: фасад ящика ${Math.round(wF)} мм шире 1000 мм.`);
          if (Math.min(...HF) < 100) warnings.push(`${nm}: фасад ящика ниже 100 мм.`);
          for (let q = 0; q < nd; q++) {
            const kd = `${k}-c${i}-d${q}`, M = at(m, kd), rd = M.rules, tb = rd.tBox;
            const L = [...RUNNERS].reverse().find((v) => v <= ZF - 10 - BZ && !(rd.slideLen > 0 && v > rd.slideLen)) || RUNNERS[0];
            const rg = runGap(M), bw = s.w - 2 * rg;
            const hF = HF[q], fy = fyNext, hb = Math.max(60, Math.round(hF - 50));
            fyNext += hF + r.gap;
            part({ key: `${kd}-front`, name: 'Фасад ящика', group: 'Фасады', mat: 'front', L: wF, Wd: hF, T: r.tFront, edges: [ev, ev, ev, ev], box: [fx0 + r.gap / 2, fy, ZF, wF, hF, r.tFront], sec: si, handleDir: m.doorCfg?.[`${kd}-front`]?.handle || 'auto' });
            const by = Math.max(ranges[i].y0 + 5, fy + 15);
            const Lb = boxLen(M, L), bx = x0 + rg, bz = ZF - Lb;
            part({ key: `${kd}-side-l`, name: 'Бок ящика', group: 'Ящики', mat: 'box', L: Lb, Wd: hb, T: tb, edges: [eh, 0, 0, 0], box: [bx, by, bz, tb, hb, Lb], sec: si, run: L, load: +rd.drawerKg || 0 });
            part({ key: `${kd}-side-r`, name: 'Бок ящика', group: 'Ящики', mat: 'box', L: Lb, Wd: hb, T: tb, edges: [eh, 0, 0, 0], box: [bx + bw - tb, by, bz, tb, hb, Lb], sec: si, run: L });
            part({ key: `${kd}-fr`, name: 'Лоб ящика', group: 'Ящики', mat: 'box', L: bw - 2 * tb, Wd: hb, T: tb, edges: [eh, 0, 0, 0], box: [bx + tb, by, ZF - tb, bw - 2 * tb, hb, tb], sec: si });
            part({ key: `${kd}-bk`, name: 'Задняя стенка ящика', group: 'Ящики', mat: 'box', L: bw - 2 * tb, Wd: hb, T: tb, edges: [eh, 0, 0, 0], box: [bx + tb, by, bz, bw - 2 * tb, hb, tb], sec: si });
            drawerBottom(M, part, hw, { kd, bx, by, bz, bw, L: Lb, zF: ZF - tb, si });
            hw(`Направляющие ${L} мм (пара)`, 1, `${kd}-side-l`);
            handleHw(m, hw, `${kd}-front`);
          }
        }
      }
    });
  };
  bay(m.sections, tL, P + tB, Hc - tT, '', { l: { t: tL, out: true }, r: { t: tR, out: true }, d: { t: tB, out: true }, u: { t: tT, out: true } }, null, false);
  if (groove) {
    // одна стенка на весь корпус: в паз заходит на 8 мм с каждой стороны, в четверть — на 10 мм (клей и саморезы сзади)
    const gd = rebate ? 10 : 8, cl = rebate ? 1 : 0, bw = Wi + 2 * gd - 2 * cl, bh = Hc - P - tT - tB + 2 * gd - 2 * cl;
    part({ key: 'back', name: 'Задняя стенка', group: 'Задняя стенка', mat: 'back', L: bh, Wd: bw, T: r.tBack, edges: [0, 0, 0, 0], box: [tL - gd + cl, P + tB - gd + cl, rebate ? 0 : 10, bw, bh, r.tBack], note: rebate ? `в четверть ${gd} мм по заднему краю боков, крыши и дна` : `в паз ${gd} мм; паз ${r.tBack + 0.5} мм в боках, крыше и дне, 10 мм от заднего края` });
    if (rebate) hw('Саморез для задней стенки', 2 * (Math.ceil(bw / 200) + Math.ceil(bh / 200)));
    // сам паз (четверть) — операция на детали: виден в 3D, на чертеже и в DXF
    const w = rebate ? r.tBack : r.tBack + 0.5, z = rebate ? w / 2 : 10 + r.tBack / 2;
    for (const [key, side] of [['side-l', '+'], ['side-r', '-'], ['top', '-'], ['bottom', '+']]) {
      const p = c.parts.find((x) => x.key === key), v = key.startsWith('side');
      const y0 = v && P ? Math.max(0, P + tB - gd - p.box[1]) : 0; // у боков паз не выходит на низ
      p.auto = [{ id: 'back', t: 'groove', dir: v ? 'v' : 'h', x: z, y: z, ax: 0, ay: 0, h: w, depth: gd, side, a0: y0, a1: 0, src: 'back', rebate }];
    }
    if (Math.min(bw, bh) > r.sheetW || Math.max(bw, bh) > r.sheetL) warnings.push(`Задняя стенка ${rebate ? '«в четверть»' : '«в паз»'} ${Math.round(bh)} × ${Math.round(bw)} мм больше листа — сделайте накладную.`);
  }
  stepBack(m, c, stepOf, cuts);
  hingedDoors(m, c, doorGroups);
  if (!m.slope) alignHinges(m, c.parts);
  if (r.doors === 'slide') slidingDoors(m, c, P, Hc);
  if (Object.keys(c.hardware).some((h) => h.startsWith('Светодиодная'))) hw('Блок питания LED', 1);
  return finish(m, c);
}

// Секция с отступом сзади (короб, труба, колонна): дно, крыша и столешница с вырезом, крайний бок мельче, задние опоры ближе
function stepBack(m, c, stepOf, cuts) {
  const n = m.sections.length, st = m.sections.map((_, i) => stepOf(i));
  if (m.sections.some((s) => s.step > 0) && !st.some((v) => v > 0)) c.warnings.push('Отступ секции от стены работает только с накладной задней стенкой: выберите «Накладная».');
  const front = cuts.some((v) => v > 0), back = st.some((v) => v > 0);
  if (!back && !front) return;
  const by = (k) => c.parts.find((p) => p.key === k);
  for (const [k, v] of [['side-l', st[0]], ['side-r', st[n - 1]]]) { const p = by(k), f = cuts[k === 'side-l' ? 0 : n - 1]; if (v > 0) { p.box[2] += v; setShelfDepth(p, p.box[5] - v); } if (f > 0) setShelfDepth(p, p.box[5] - f); }
  // границы ступени в плане: перегородка между мелкой и глубокой секцией идёт на полную глубину
  const lines = (v) => { // v[i] — отступ секции; граница — у внутренней стороны той перегородки, что идёт на полную глубину
    const xs = []; let x = by('side-l').T;
    for (let i = 0; i < n; i++) { const tp = i ? partT(m, `s${i}-partition`) : 0; x += tp; xs.push([i ? (v[i] > v[i - 1] ? x : x - tp) : -1e4, 0]); if (i) xs[i - 1][1] = xs[i][0]; x += m.sections[i].w; }
    xs[n - 1][1] = 1e4; return xs;
  };
  const xs = lines(st), xf = lines(cuts);
  for (const p of c.parts.filter((q) => /^(top|bottom\d*|cornice)$/.test(q.key) || q.key.startsWith('countertop'))) {
    const [bx, , bz, w, , d] = p.box, pts = [];
    st.forEach((v, i) => { const a = Math.max(0, xs[i][0] - bx), b = Math.min(w, xs[i][1] - bx); if (b - a > 0.5) pts.push([a, v - bz], [b, v - bz]); });
    const fr = []; cuts.forEach((v, i) => { const a = Math.max(0, xf[i][0] - bx), b = Math.min(w, xf[i][1] - bx); if (b - a > 0.5) fr.push([a, v], [b, v]); });
    const slim = (l) => l.filter((a, i) => !((i && i < l.length - 1) && a[1] === l[i - 1][1] && a[1] === l[i + 1][1]));
    const lo = Math.min(...pts.map((q) => q[1])), lf = Math.min(...fr.map((q) => q[1])), q = slim(pts), f = slim(fr);
    if (lo > 0 || lf > 0) { p.box[2] += lo; setShelfDepth(p, d - lo - lf); }
    const d1 = p.box[5], e = p.edges?.[0] || 0;
    if (q.some((a) => a[1] !== lo) || f.some((a) => a[1] !== lf)) p.form = { p: [...q.map(([a, z]) => ({ x: a, y: z - lo })), ...f.reverse().map(([a, z], i) => ({ x: a, y: d1 - (z - lf), ...(i < f.length - 1 && e ? { e } : {}) }))] };
    p.note = [p.note, back && 'вырез сзади под короб или трубу', f.some((a) => a[1] !== lf) && 'ступень спереди'].filter(Boolean).join('; ');
  }
  for (const e of c.extras) if ((e.type === 'leg' || e.type === 'wheel') && e.z < m.D / 2) { const i = xs.findIndex(([a, b]) => e.x >= a && e.x < b); e.z += Math.min(st[i] || 0, m.D - 160); }
    else if (e.type === 'leg' || e.type === 'wheel') { const i = xf.findIndex(([a, b]) => e.x >= a && e.x < b); e.z -= cuts[i] || 0; }
}

// ---------- Остров с круглым торцом ----------
// Прямой корпус (секции с ящиками и дверями, рабочая сторона — фасад z = D) строится как обычный шкаф,
// по бокам — круглые торцы радиусом D/2: полукруглые дно, крыша и полки (фрезеровка на ЧПУ по DXF)
// и две гнутые двери (гнутый МДФ). Сторона для сидения (z < 0) закрыта рифлёной облицовкой,
// цоколь — латунь по контуру, столешница из камня с круглым торцом, свесом для сидения и вырезом под варочную панель.
function buildIsland(m) {
  const I = m.island, r = m.rules, t = r.t, ev = r.edgeVisible;
  const R = m.D / 2, D = m.D;
  const L = I.ends === 'l' || I.ends === 'both', Rt = I.ends === 'r' || I.ends === 'both';
  const xL = L ? R : 0, Wc = m.W - (L ? R : 0) - (Rt ? R : 0);
  const topT = r.top === 'countertop' ? r.topT : 0;
  // корпус — обычный шкаф без столешницы; потом сдвигаем на место (слева может быть круглый торец)
  const mm = { ...m, raw: true, island: null, W: Wc, H: m.H - topT, rules: { ...r, top: 'none' } };
  const cab = buildCabinet(mm);
  const shift = (b) => { b[0] += xL; };
  const parts = cab.parts.filter((p) => p.key !== 'plinth');
  // цоколь утоплен по всему контуру: боковины корпуса стоят на цоколе, а не на полу
  const P0 = baseH(m);
  for (const p of parts) if ((p.key === 'side-l' || p.key === 'side-r') && P0 > 0) { p.box[1] = P0; p.box[4] -= P0; p.L -= P0; }
  parts.forEach((p) => { shift(p.box); if (p.pivotX != null) p.pivotX += xL; if (p.jointX != null) p.jointX += xL; });
  for (const e of cab.extras) { if (e.box) shift(e.box); if (e.x != null) e.x += xL; if (e.x0 != null) { e.x0 += xL; e.x1 += xL; } }
  const c = collector(m);
  cab.owned.forEach((v, k) => c.owned.set(k, v));
  c.parts.push(...parts); Object.assign(c.hardware, cab.hardware); c.warnings.push(...cab.warnings); c.extras.push(...cab.extras);
  const { part, hw, warnings, extras } = c;
  const P = baseH(m), Hc = m.H - topT, tc = r.tFront;
  const flute = I.clad === 'flute' ? { rib: Math.max(8, I.rib || 30), gap: Math.max(0, I.ribGap || 0), dep: Math.max(1, Math.min(tc, I.ribDepth || 8)) } : null;
  const fd = flute ? flute.dep : 0, zb = -(r.back ? r.tBack : 0); // где кончается корпус сзади
  const prism = (pts, y0, h, extra = {}) => { const [x0, z0, x1, z1] = bbox(pts); return { prism: { pts, y0, h, ...extra }, box: [x0, y0, z0, x1 - x0, h, z1 - z0] }; };
  // контур детали «в плоскости листа» для ЧПУ (DXF): u — вдоль длины L, v — вдоль ширины Wd
  const flat = (pr, alongZ) => { const [x0, , z0] = pr.box, f = ([x, z]) => (alongZ ? [z - z0, x - x0] : [x - x0, z - z0]); return { outline: pr.prism.pts.map(f), outlineHoles: (pr.prism.holes || []).map((h) => h.map(f)) }; };
  const fluteNote = flute ? `рифление: рейки ${Math.round(flute.rib)} мм${flute.gap ? ` через ${flute.gap} мм` : ' вплотную'}, глубина ${flute.dep} мм (фрезеровка МДФ)` : '';

  // облицовка стороны для сидения
  if (Wc > 0) {
    const pr = prism(flatProfile(xL, xL + Wc, zb - tc, tc, -1, flute), P, Hc - P);
    part({ key: 'clad-back', name: 'Облицовка', group: 'Облицовка', mat: 'clad', L: Hc - P, Wd: Wc, T: tc, edges: [0, 0, 0, 0], ...pr, note: ['сторона для сидения', fluteNote].filter(Boolean).join('; ') });
    hw('Конфирмат', 6);
  }
  // прямой торец тоже облицован (иначе видна боковина с петлями)
  const sideClad = (key, xFace, dx) => {
    const pts = flatProfile(zb - tc - fd, D, xFace, tc, dx, flute).map(([a, b]) => [b, a]);
    const pr = prism(pts.reverse(), P, Hc - P);
    part({ key, name: 'Облицовка торца', group: 'Облицовка', mat: 'clad', L: Hc - P, Wd: D - zb + tc + fd, T: tc, edges: [0, 0, 0, 0], ...pr, note: fluteNote });
  };
  if (!L) sideClad('clad-l', -tc, -1);
  if (!Rt) sideClad('clad-r', m.W + tc, 1);
  // круглые торцы
  const ends = [...(Rt ? [{ k: 'er', cx: xL + Wc, dir: 1 }] : []), ...(L ? [{ k: 'el', cx: xL, dir: -1 }] : [])];
  for (const e of ends) {
    const zc = D / 2, ri = R - tc;
    const a0 = e.dir > 0 ? -Math.PI / 2 : Math.PI / 2; // от задней кромки (z = 0) к фасаду (z = D)
    const layer = (key, name, y) => {
      const pts = halfDisc(e.cx, zc, ri - 1, e.dir), pr = prism(pts, y, t);
      part({ key: `${e.k}-${key}`, name, group: 'Круглый торец', mat: 'body', L: pr.box[5], Wd: pr.box[3], T: t, edges: [0, 0, 0, 0], ...pr, ...flat(pr, true), cnc: true, note: `полукруг R ${Math.round(ri - 1)} мм: фрезеровка на ЧПУ по контуру (DXF)` });
    };
    layer('bot', 'Дно торца', P);
    layer('top', 'Крыша торца', Hc - t);
    const ns = Math.max(0, Math.min(4, I.endShelves ?? 1));
    for (let i = 1; i <= ns; i++) layer(`shelf${i}`, 'Полка торца', P + ((Hc - P - t) * i) / (ns + 1));
    hw('Конфирмат', 4 * (2 + ns));
    // гнутые двери (две четверти) или глухая облицовка
    const h = Hc - P - r.gap, y = P + r.gap / 2;
    const leaves = I.endDoors === 0 ? [{ a: a0, b: a0 + e.dir * Math.PI, i: 0 }] : [{ a: a0, b: a0 + (e.dir * Math.PI) / 2, i: 0 }, { a: a0 + (e.dir * Math.PI) / 2, b: a0 + e.dir * Math.PI, i: 1 }];
    for (const lf of leaves) {
      const g = (r.gap / 2) / R; // зазор между дверями по дуге
      const aa = lf.i === 1 ? lf.a + e.dir * g : lf.a, bb = lf.i === 0 && leaves.length > 1 ? lf.b - e.dir * g : lf.b;
      const pts = bentProfile(e.cx, zc, ri, R, aa, bb, flute), pr = prism(pts, y, h), arc = arcLen(R, aa, bb);
      const door = I.endDoors !== 0;
      // петли у корпуса: задняя дверь — у задней кромки, передняя — у фасада
      const px = e.cx, pz = zc + R * Math.sin(lf.i === 0 ? lf.a : lf.b);
      part({ key: `${e.k}-${door ? `door${lf.i}` : 'clad'}`, name: door ? 'Дверь гнутая' : 'Облицовка гнутая', group: door ? 'Фасады' : 'Облицовка', mat: 'clad', L: h, Wd: arc, T: tc, edges: [0, 0, 0, 0], ...pr,
        bent: { r: R, arc, h }, ...(door ? { hinge: lf.i === 0 ? 'r' : 'l', pivot: [px, pz], noHandle: true } : {}),
        note: [`гнутый МДФ: радиус ${Math.round(R)} мм (наружный), развёртка ${Math.round(arc)} × ${Math.round(h)} мм`, fluteNote].filter(Boolean).join('; ') });
      if (door) { hw('Петля для гнутого фасада', hingesFor(h)); hw('Толкатель push-to-open', 1); }
    }
  }
  // цоколь по контуру: прямые участки и гнутые (латунь на гнутом основании)
  if (P > 0) {
    const sb = Math.max(20, r.plinthSetback || 60), tp = 16;
    const plinth = (key, name, pts, note) => { const pr = prism(pts, 0, P); part({ key, name, group: 'Цоколь', mat: 'trim', L: pr.box[3] > pr.box[5] ? pr.box[3] : pr.box[5], Wd: P, T: tp, edges: [0, 0, 0, 0], ...pr, note }); };
    const x0 = L ? xL : sb, x1 = Rt ? xL + Wc : m.W - sb;
    plinth('plinth', 'Цоколь', rectPts(x0, D - sb - tp, x1, D - sb), 'отделка: латунь');
    plinth('plinth-back', 'Цоколь задний', rectPts(x0, sb, x1, sb + tp), 'отделка: латунь');
    if (!L) plinth('plinth-l', 'Цоколь боковой', rectPts(sb, sb, sb + tp, D - sb), 'отделка: латунь');
    if (!Rt) plinth('plinth-r', 'Цоколь боковой', rectPts(m.W - sb - tp, sb, m.W - sb, D - sb), 'отделка: латунь');
    for (const e of ends) {
      const a0 = e.dir > 0 ? -Math.PI / 2 : Math.PI / 2, ro = R - sb;
      const pts = bentProfile(e.cx, D / 2, ro - tp, ro, a0, a0 + e.dir * Math.PI);
      plinth(`${e.k}-plinth`, 'Цоколь гнутый', pts, `гнутый: радиус ${Math.round(ro)} мм, развёртка ${Math.round(arcLen(ro, 0, Math.PI))} мм; отделка: латунь`);
    }
    hw('Опора регулируемая', 4 + 2 * ends.length);
  }
  // столешница: камень, круглые торцы, свес для сидения, вырез под варочную панель
  if (topT) {
    const z0 = zb - tc - fd - Math.max(0, I.seat ?? 300), z1 = D + r.topOverFront;
    const x0 = L ? 0 : -r.topOverSide - tc - fd, x1 = Rt ? m.W : m.W + r.topOverSide + tc + fd;
    // круглый торец столешницы — по её глубине, центр совпадает с центром торца корпуса
    const Rt2 = (z1 - z0) / 2, ext = Rt2 - R;
    const sx0 = L ? x0 - ext : x0, sx1 = Rt ? x1 + ext : x1;
    const round = L && Rt ? 'both' : L ? 'l' : Rt ? 'r' : 'none';
    const pts = slabOutline(sx0, sx1, z0, z1, round);
    const holes = [];
    if (I.hob) {
      const hw0 = 560, hd0 = 490, cx = xL + Wc / 2, cz = D / 2 + 20;
      holes.push(rectPts(cx - hw0 / 2, cz - hd0 / 2, cx + hw0 / 2, cz + hd0 / 2).reverse());
      extras.push({ type: 'hob', box: [cx - 295, Hc + topT, cz - 260, 590, 5, 520] });
      if (Wc < 700) warnings.push('Остров: прямая часть уже 700 мм — варочная панель не помещается.');
    }
    const pr = prism(pts, Hc, topT, { holes, bevel: 3 });
    part({ key: 'countertop', name: 'Столешница', group: 'Столешница', mat: 'top', L: pr.box[3], Wd: pr.box[5], T: topT, edges: [0, 0, 0, 0], ...pr, ...flat(pr, false), cnc: true,
      note: ['камень/кварц: по шаблону (DXF)', round !== 'none' ? `круглый торец R ${Math.round(Rt2)} мм` : '', I.hob ? 'вырез под варочную панель 560 × 490 мм' : '', I.seat ? `свес для сидения ${Math.round(I.seat)} мм` : ''].filter(Boolean).join('; ') });
    if ((I.seat ?? 300) > 350) warnings.push(`Свес столешницы ${Math.round(I.seat)} мм — нужны кронштейны-опоры под камень.`);
    // барные стулья (только для вида — эксперимент)
    const ns = Math.max(0, Math.min(6, I.stools ?? 0));
    for (let i = 0; i < ns; i++) extras.push({ type: 'stool', x: xL + (Wc * (i + 0.5)) / ns, z: z0 + 60, h: Math.max(450, m.H - 260), deco: true });
  }
  if (R < 200) warnings.push(`Остров: глубина ${Math.round(D)} мм — круглый торец слишком мал для дверей и полок.`);
  return finish(m, c);
}

// Распашные двери. Группа двери, у секции которой стоит joinNext, сливается с группой соседней
// секции справа, если они совпадают по высоте: получается одна дверь на две (и больше) секции.
// Двери по обе стороны одной перегородки: если винты планок попадают почти в одно место, петли второй двери ставим
// на ту же высоту, что у первой (сквозное отверстие вместо двух пересекающихся). Заданные руками высоты не трогаем.
function alignHinges(m, parts) {
  const ds = parts.filter((p) => p.name === 'Дверь' && (p.mech || 'hinge') !== 'lift' && p.mech !== 'flap' && p.fold !== 2 && p.hinges), bad = (d) => d > 0.5 && (d < 6 || Math.abs(d - 32) < 6);
  for (const a of ds.filter((p) => p.hinge === 'r')) for (const b of ds.filter((p) => p.hinge === 'l')) {
    const gap = b.box[0] - a.box[0] - a.box[3]; if (gap < -1 || gap > 40) continue;
    const A = hingeAt(a, a.box[4]).map((y) => y + a.box[1]), B = hingeAt(b, b.box[4]).map((y) => y + b.box[1]);
    const own = (p) => p.hy && !p.hyAuto, [p, mine, other] = own(b) ? [a, A, B] : [b, B, A]; if (own(p)) continue;
    const put = (p, mine, other) => {
      const len = Math.min(p.box[4], p.hs || Infinity), e = len < 300 ? 38 : 60, fit = (y) => y - p.box[1] >= e && y - p.box[1] <= len - e, to = [];
      for (const y of mine) {
        const o = other.find((v) => bad(Math.abs(v - y)));
        // на той же высоте уже стоит своя петля (низкая дверь под скатом) — отходим от неё на 44 мм
        to.push(o === undefined ? y : fit(o) && !to.some((v) => Math.abs(v - o) < 38) ? o : [y > o ? o + 44 : o - 44, y > o ? o - 44 : o + 44].find((v) => fit(v) && !other.some((q) => bad(Math.abs(q - v))) && !to.some((q) => Math.abs(q - v) < 38)) ?? y);
      }
      if (to.some((y, i) => y !== mine[i])) p.hy = to.map((y) => Math.round((y - p.box[1]) * 10) / 10);
      return to;
    };
    const now = put(p, mine, other), q = p === a ? b : a; if (!own(q)) put(q, other, now);
  }
}
function hingedDoors(m, c, groups) {
  const r = m.rules, inset = r.fronts === 'inset', ev = r.edgeVisible, { part, hw, warnings } = c;
  const used = new Set();
  for (const g of groups) {
    if (used.has(g)) continue;
    const D = g.D - (inset ? r.tFront : 0);
    let cur = g;
    while (cur.s.joinNext && !inset) { // вкладная дверь через перегородку не пройдёт
      const nx = groups.find((h) => h.list === cur.list && h.li === cur.li + 1 && h.fc === g.fc && !used.has(h) && Math.abs(h.yA - g.yA) < 2 && Math.abs(h.yB - g.yB) < 2);
      if (!nx) break;
      used.add(nx); g.fx1 = nx.fx1; g.r = nx.r; g.deepR = nx.deepR; if (nx.si !== cur.si) g.secs.push(nx.si); g.wide = true; g.span = (g.span || 1) + 1; g.mirror ||= nx.mirror; cur = nx;
    }
    const { si, k, i, j, yA, yB, fx0, fx1 } = g;
    const leaves = Math.max(1, g.s.leaves | 0);
    const wLeaf = (fx1 - fx0 - r.gap * leaves) / leaves;
    const hDoor = yB - yA - r.gap;
    for (let q = 0; q < leaves; q++) {
      const lx = fx0 + r.gap / 2 + q * (wLeaf + r.gap);
      // петли: у одной створки — слева, у пары — снаружи, у третьей — справа; у каждой двери можно поменять
      const key = `${k}-door${i}-${q}`, cfg = m.doorCfg?.[key] || {};
      const hinge = cfg.hinge || (leaves === 1 ? 'l' : q === 0 ? 'l' : q === leaves - 1 ? 'r' : 'l');
      const mech = DOOR_MECH[cfg.mech] ? cfg.mech : 'hinge';
      const side = mech === 'hinge' || mech === 'fold';
      const MB = at(m, key), blum = isBlum(MB), wKg = mech === 'fold' ? wLeaf / 2 : wLeaf;
      const kg = Math.round((blum ? frontKg(hDoor, wKg, r.tFront, !!FRONT_STYLES[m.style?.front]?.mdf) + (g.mirror ? doorKg(hDoor, wKg, 0, { mirror: true }) : 0) : doorKg(hDoor, wKg, r.tFront, { dens: +MB.rules.frontDens || DOOR_DENS, mirror: !!g.mirror })) * 100) / 100;
      const hnd = HANDLES[handleOf(m, key)], push = hnd?.shape === 'push', lift = blum && mech === 'lift' ? pickLift({ h: yB - yA, w: fx1 - fx0, d: D - backZ(r, m), kg: kg + (push || hnd?.gola ? 0 : 2 * HANDLE_KG), push }) : null;
      const byRule = (v) => (blum ? blumHinges(v, kg) : hingesFor(v, kg));
      const hy = side ? hingeList(cfg.hy, hDoor) : null, hinges = hy ? hy.length : side ? (cfg.hn > 0 ? Math.min(12, cfg.hn) : byRule(hDoor)) : lift?.ok ? lift.nh : Math.max(2, hingesFor(wLeaf));
      const common = { group: 'Фасады', mat: 'front', ...(g.fc ? { fc: g.fc } : {}), L: hDoor, T: r.tFront, edges: [ev, ev, ev, ev], sec: si, secs: g.secs, ...(g.span ? { span: g.span } : {}), comps: [i, j], hinge, mech, handleDir: cfg.handle || 'auto', hinges, kg, ...(side ? { need: byRule(hDoor), byH: blum ? blumHinges(hDoor) : hingesFor(hDoor) } : {}), ...(hy ? { hy } : {}), ...(lift?.ok ? { lift } : lift ? { liftWhy: lift.why } : {}) };
      // вид петли: на боковине дверь накрывает торец целиком, на перегородке — половину, вкладная стоит внутри
      const hk = HINGE_KINDS[cfg.hk] ? cfg.hk : HINGE_KINDS[r.hingeKind] ? r.hingeKind : inset || (hinge === 'l' ? q === 0 && g.deepL : q === leaves - 1 && g.deepR) ? 'inset' : (hinge === 'l' ? q === 0 && !g.l.out : q === leaves - 1 && !g.r.out) ? 'half' : 'full';
      const hm = hingeOf(m, key);
      if (side) { common.hk = hk; if (hm !== 'std' && mech === 'hinge') common.hm = hm; }
      const y = yA + r.gap / 2;
      if (mech === 'fold') {
        // гармошка: две половины на петлях между собой; первая — у петель на корпусе, вторая — с ручкой
        const wp = (wLeaf - r.gap) / 2;
        const x1 = hinge === 'l' ? lx : lx + wLeaf - wp, x2 = hinge === 'l' ? lx + wp + r.gap : lx;
        const pivotX = hinge === 'l' ? lx : lx + wLeaf, jointX = hinge === 'l' ? lx + wp + r.gap / 2 : lx + wLeaf - wp - r.gap / 2;
        part({ key, name: 'Дверь', ...common, Wd: wp, box: [x1, y, D, wp, hDoor, r.tFront], fold: 1, pivotX, ...(g.mirror ? { mirror: true } : {}) });
        part({ key: `${key}b`, name: 'Дверь', ...common, Wd: wp, box: [x2, y, D, wp, hDoor, r.tFront], fold: 2, foldOf: key, pivotX, jointX });
        hw('Петля для складной двери', hinges, key);
        hw('Направляющая складной двери', 1, key);
      } else {
        part({ key, name: 'Дверь', ...common, Wd: wLeaf, box: [lx, y, D, wLeaf, hDoor, r.tFront], ...(g.mirror ? { mirror: true } : {}) });
      }
      if (g.mirror) hw(ACCESSORIES.mirror.hw, 1, key);
      if (hinges) hw(hingeName(side ? hk : 'full', common.hm), hinges, key);
      if (mech === 'lift') hw(lift?.ok ? `Подъёмный механизм (пара), Blum ${lift.fam}` : 'Подъёмный механизм (пара)', 1, key);
      if (mech === 'flap') hw('Механизм откидной двери (пара)', 1, key);
      handleHw(m, hw, key);
      if (wLeaf > 600 && !g.wide && mech === 'hinge') warnings.push(`Секция ${si + 1}: створка шириной ${Math.round(wLeaf)} мм шире 600 мм.`);
    }
    if (hDoor > 2400) warnings.push(`Секция ${si + 1}: дверь высотой ${Math.round(hDoor)} мм выше 2400 мм.`);
  }
}

// Купе: полотна на всю высоту корпуса на двух направляющих перед корпусом, с нахлёстом.
// Чётные двери на дальней направляющей, нечётные — на ближней.
export const slideCount = (m) => (m.rules.slideN > 0 ? m.rules.slideN : Math.max(2, Math.ceil(m.W / 900)));
function slidingDoors(m, c, P, Hc) {
  const r = m.rules, { part, hw } = c, n = slideCount(m), ov = r.slideOverlap;
  const w = (m.W + ov * (n - 1)) / n, h = Hc - P - 20;
  for (let q = 0; q < n; q++) {
    // полотно в алюминиевом профиле: ЛДСП меньше двери на профиль (по 20 мм с каждой стороны)
    part({ key: `slide${q}`, name: 'Дверь-купе', group: 'Фасады', mat: 'front', L: h - 40, Wd: w - 40, T: 10, edges: [0, 0, 0, 0], box: [q * (w - ov), P + 10, m.D + 10 + (q % 2) * 35, w, h, 10], track: q % 2, slot: q, slideW: w - ov, count: n });
    hw('Профиль купе вертикальный, мм', Math.round(2 * h));
    hw('Профиль купе горизонтальный, мм', Math.round(2 * w));
    hw('Ролики купе (комплект на дверь)', 1);
  }
  hw('Направляющая купе верхняя, мм', Math.round(m.W));
  hw('Направляющая купе нижняя, мм', Math.round(m.W));
}

// Наполнение отсека от дизайнера: внутренние ящики (снизу), съёмные полки на полкодержателях, аксессуары.
// Всё необязательно: у старых проектов этих полей нет, и шкаф строится как раньше.
function interior(m, c, { s, si, ci, cm, k, x0, x1, y0, y1, BZ = backZ(m.rules, m) }) {
  const r = m.rules, t = r.t, D = m.D - (r.fronts === 'inset' && cm.front === 'door' && r.doors !== 'slide' ? r.tFront : 0), ev = r.edgeVisible, eh = r.edgeHidden;
  const { part, hw, warnings, extras } = c;
  const kc = `${k}-c${ci}`, bs = BZ - backZ(r, m); // bs — отступ секции от стены
  let yUsed = y0;

  // 1. Внутренние ящики за дверью: свой фасад из корпусного декора, проставки, чтобы не задеть петли.
  const nIn = Math.max(0, Math.min(cm.inner | 0, Math.floor((cm.h - 20) / INNER_SLOT)));
  if ((cm.inner | 0) > nIn) warnings.push(`Секция ${si + 1}: в отсек ${ci + 1} помещается только ${nIn} внутр. ящ.`);
  if (nIn > 0) {
    const sp = cm.front === 'door' || cm.sp > 0 ? Math.max(16, Math.min(80, +cm.sp || 0)) : 0; // проставка под направляющие (cm.sp — шире обычной)
    const fz = D - 25 - t; // лицо ящика за дверью
    const M0 = at(m, kc);
    const RUN = [...RUNNERS].reverse().find((v) => v <= fz - 10 - BZ && !(M0.rules.slideLen > 0 && v > M0.rules.slideLen)) || RUNNERS[0];
    const rg = runGap(M0), bw = s.w - 2 * (rg + sp), hb = 110;
    for (let q = 0; q < nIn; q++) {
      const kd = `${kc}-i${q}`, fy = y0 + 5 + q * INNER_SLOT, by = fy + 15, bx = x0 + rg + sp, Lb = boxLen(M0, RUN), bz = fz - Lb;
      part({ key: `${kd}-front`, name: 'Фасад внутр. ящика', group: 'Ящики', mat: 'body', L: s.w - 2 * sp - 4, Wd: 150, T: t, edges: [ev, ev, ev, ev], box: [x0 + sp + 2, fy, fz, s.w - 2 * sp - 4, 150, t], sec: si });
      part({ key: `${kd}-side-l`, name: 'Бок ящика', group: 'Ящики', mat: 'box', L: Lb, Wd: hb, T: M0.rules.tBox, edges: [eh, 0, 0, 0], box: [bx, by, bz, M0.rules.tBox, hb, Lb], sec: si, spacer: sp, run: RUN, load: +M0.rules.drawerKg || 0 });
      part({ key: `${kd}-side-r`, name: 'Бок ящика', group: 'Ящики', mat: 'box', L: Lb, Wd: hb, T: M0.rules.tBox, edges: [eh, 0, 0, 0], box: [bx + bw - M0.rules.tBox, by, bz, M0.rules.tBox, hb, Lb], sec: si, spacer: sp, run: RUN });
      part({ key: `${kd}-bk`, name: 'Задняя стенка ящика', group: 'Ящики', mat: 'box', L: bw - 2 * M0.rules.tBox, Wd: hb, T: M0.rules.tBox, edges: [eh, 0, 0, 0], box: [bx + M0.rules.tBox, by, bz, bw - 2 * M0.rules.tBox, hb, M0.rules.tBox], sec: si });
      drawerBottom(M0, part, hw, { kd, bx, by, bz, bw, L: Lb, zF: fz, si });
      hw(`Направляющие ${RUN} мм (пара)`, 1, `${kd}-side-l`);
      if (sp) hw('Проставка под направляющие', 2, `${kd}-side-l`);
    }
    yUsed = y0 + nIn * INNER_SLOT + 10;
  }

  // 2. Аксессуары, которые стоят внизу отсека (корзина, обувь) — над внутренними ящиками.
  const acc = new Set(cm.acc || []);
  const inset = 10, deep = Math.max(200, D - bs - 80);
  for (const a of ['basket', 'shoes']) {
    if (!acc.has(a)) continue;
    const h = a === 'basket' ? 150 : 110;
    if (yUsed + h > y1) { warnings.push(`Секция ${si + 1}: ${ACCESSORIES[a].name.toLowerCase()} не помещается в отсек ${ci + 1}.`); continue; }
    extras.push({ type: a, box: [x0 + inset, yUsed + 10, bs + 40, s.w - 2 * inset, h, deep], slide: deep * 0.6, sec: si, comp: ci });
    hw(ACCESSORIES[a].hw, 1);
    yUsed += h + 30;
  }
  if (acc.has('trousers')) {
    extras.push({ type: 'trousers', box: [x0 + 20, y1 - 120, bs + 40, s.w - 40, 80, deep - 20], slide: deep * 0.6, sec: si, comp: ci });
    hw(ACCESSORIES.trousers.hw, 1);
  }
  if (acc.has('lift')) {
    extras.push({ type: 'lift', x0: x0 + 2, x1: x1 - 2, y: y1 - 600, z: (D + bs) / 2, sec: si, comp: ci });
    hw(ACCESSORIES.lift.hw, 1);
  }
  if (acc.has('dryer')) {
    const h = Math.min(300, y1 - yUsed - 40);
    if (h < 200) warnings.push(`Секция ${si + 1}: сушка для посуды не помещается в отсек ${ci + 1}.`);
    else { extras.push({ type: 'dryer', box: [x0 + 15, y1 - h - 20, bs + 60, s.w - 30, h, Math.max(180, D - bs - 120)], sec: si, comp: ci }); hw(ACCESSORIES.dryer.hw, 1); }
  }
  if (acc.has('led')) {
    extras.push({ type: 'led', x0: x0 + 10, x1: x1 - 10, y: y1, z: D - 60, sec: si, comp: ci });
    hw(ACCESSORIES.led.hw, Math.round(s.w - 20));
  }

  // 3. Съёмные полки: по сетке 32 мм от низа свободной части, на четырёх полкодержателях.
  const ra = rulesAt(m, kc), ta = +ra.tShelf || t, ga = ra.shelfGap ?? 1;
  const nAdj = Math.max(0, cm.adj | 0);
  if (nAdj > 0) {
    const free = y1 - yUsed, step = free / (nAdj + 1);
    if (step < 120 + ta) warnings.push(`Секция ${si + 1}: съёмные полки в отсеке ${ci + 1} стоят чаще 120 мм.`);
    for (let j = 1; j <= nAdj; j++) {
      // своё место полки (перетащили в «Дизайнере») — от низа отсека, иначе поровну по сетке 32 мм
      const own = cm.adjY?.[j - 1];
      const yy = own != null ? Math.max(yUsed, Math.min(y1 - ta, y0 + own)) : yUsed + Math.round((step * j - ta / 2) / (r.pinStep || 32)) * (r.pinStep || 32);
      part({ key: `${kc}-adj${j - 1}`, name: 'Полка съёмная', group: 'Корпус', mat: 'body', L: s.w - 2 * ga, Wd: D - ra.shelfSetback - 10 - BZ, T: ta, edges: [ev, 0, 0, 0], box: [x0 + ga, yy, BZ, s.w - 2 * ga, ta, D - ra.shelfSetback - 10 - BZ], sec: si, adjustable: true });
      hw('Полкодержатель', 4, `${kc}-adj${j - 1}`);
    }
  }
}

// ---------- Стол: столешница, две опоры-панели, царга ----------
function buildTable(m) {
  if (FRAMES[m.frame?.k]) return buildFrame(m, collector(m), finish);
  const r = m.rules, t = r.t;
  const c = collector(m);
  const { part, hw, warnings } = c;
  const { W, H, D } = m;
  const ev = r.edgeVisible, eh = r.edgeHidden;
  const legH = H - r.topT;
  const legD = D - 2 * r.legInset;
  part({ key: 'top', name: 'Столешница', group: 'Стол', mat: 'front', L: W, Wd: D, T: r.topT, edges: [ev, ev, ev, ev], box: [0, legH, 0, W, r.topT, D] });
  part({ key: 'leg-l', name: 'Опора', group: 'Стол', mat: 'body', L: legH, Wd: legD, T: t, edges: [ev, ev, eh, 0], box: [r.legInset, 0, r.legInset, t, legH, legD] });
  part({ key: 'leg-r', name: 'Опора', group: 'Стол', mat: 'body', L: legH, Wd: legD, T: t, edges: [ev, ev, eh, 0], box: [W - r.legInset - t, 0, r.legInset, t, legH, legD] });
  const ml = W - 2 * r.legInset - 2 * t;
  if (r.modesty > 0) {
    part({ key: 'modesty', name: 'Царга', group: 'Стол', mat: 'body', L: ml, Wd: r.modesty, T: t, edges: [ev, 0, 0, 0], box: [r.legInset + t, legH - r.modesty, r.legInset + r.modestyInset, ml, r.modesty, t] });
  }
  hw('Подпятник', 4);
  if (ml > 1200) warnings.push(`Царга ${Math.round(ml)} мм: при длине больше 1200 мм нужна вторая опора.`);
  const [h0, h1] = PRODUCTS[m.kind]?.hRange || [600, 800];
  if (H < h0 || H > h1) warnings.push(`Высота стола ${Math.round(H)} мм вне обычных ${h0}–${h1} мм.`);
  if (r.legInset < 0 || legD < 200) warnings.push('Опоры слишком узкие для этой глубины.');
  return finish(m, c);
}

// ---------- «С нуля»: изделие из отдельных панелей ----------
const AX = { x: 3, y: 4, z: 5 };
export const freeDims = (fp) => {
  const [, , , w, h, d] = fp.box;
  const two = fp.ax === 'x' ? [h, d] : fp.ax === 'y' ? [w, d] : [w, h];
  return { T: fp.box[AX[fp.ax]], L: Math.max(...two), Wd: Math.min(...two) };
};
// Наложение (детали заходят друг в друга): глубина по каждой оси или null.
export function overlap(a, b, eps = 0.6) {
  const o = [0, 1, 2].map((i) => Math.min(a[i] + a[i + 3], b[i] + b[i + 3]) - Math.max(a[i], b[i]));
  return o.every((v) => v > eps) ? o : null;
}
// Деталь, поставленная вручную: у изделия «С нуля» — все детали, в шкафу — добавленные поверх правил.
function freeToPart(m, c, fp, box = fp.box) {
  const { part, hw } = c, f = box === fp.box ? fp : { ...fp, box };
  const { T, L, Wd } = freeDims(f);
  const door = fp.role === 'door';
  const o = { key: fp.id, name: door ? 'Дверь' : fp.name || 'Панель', label: fp.name, group: door ? 'Фасады' : fp.mat === 'body' ? 'Корпус' : fp.mat === 'front' ? 'Фасады' : fp.mat === 'back' ? 'Задняя стенка' : 'Ящики', mat: fp.mat, L, Wd, T, edges: [0, 1, 2, 3].map((i) => +fp.edges?.[i] || 0), box: [...box], role: fp.role, thAx: 'xyz'.indexOf(fp.ax), hand: true };
  if (fp.grain) o.grain = fp.grain;
  if (fp.ply?.length > 1) { o.ply = fp.ply; o.note = `склеить в пакет ${fp.ply.join('+')} мм: заготовки больше на ${GLUE_EXTRA} мм с каждой стороны, опилить после склейки`; }
  if (door) {
    const n = hingesFor(box[4]);
    Object.assign(o, { hinge: fp.hinge || 'l', mech: 'hinge', hinges: n, handleDir: 'v', sec: -1 });
    const hy = hingeList(m.doorCfg?.[fp.id]?.hy, box[4]);
    if (hy) { o.hy = hy; o.hinges = hy.length; }
    if (!m.basisHw) { hw('Петля накладная', o.hinges, fp.id); handleHw(m, hw, fp.id); }
  }
  // из Базиса: настоящий материал, номер позиции и кромки — уходят обратно при экспорте
  if (fp.matName) o.matName = fp.matName;
  if (fp.art) o.art = fp.art;
  if (fp.edgeMat) o.edgeMat = fp.edgeMat;
  if (fp.shaped) o.shaped = true;
  if (fp.cuts) o.cuts = fp.cuts;
  if (fp.b3d) o.b3d = fp.b3d;
  part(o);
  if (fp.matName) c.parts[c.parts.length - 1].decorName = fp.matName;
}
function handParts(m, c) {
  const by = new Map(c.parts.map((p) => [p.key, p]));
  for (const fp of m.free) freeToPart(m, c, fp, relBox(fp, by, m));
}
function buildFree(m) {
  const c = collector(m), { hw } = c;
  const fs = m.free || [];
  for (const fp of fs) freeToPart(m, c, fp);
  // задняя стенка — на саморезах; остальные стыки считает joints.js
  let nails = 0;
  if (!m.basisHw) for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
    const a = fs[i], b = fs[j];
    if (a.role === 'door' || b.role === 'door' || (a.mat !== 'back' && b.mat !== 'back') || m.edit?.[a.id]?.off || m.edit?.[b.id]?.off) continue;
    const len = contact(a.box, b.box);
    if (len) nails += Math.max(2, Math.ceil(len / 150));
  }
  if (nails) hw('Саморез для задней стенки', nails);
  for (const h of m.hwFree || []) if (h.name && h.n > 0) hw(h.name, +h.n);
  return finish(m, c);
}

export function summarize(m, parts) {
  const area = {}, edge = {};
  for (const p of parts) {
    area[p.mat] = (area[p.mat] || 0) + (p.L * p.Wd) / 1e6;
    for (const [e, len] of Object.entries(edgeMm(p))) edge[e] = (edge[e] || 0) + len / 1000;
  }
  const count = (name) => parts.filter((p) => p.name === name).length;
  return {
    size: `${Math.round(m.W)} × ${Math.round(m.H)} × ${Math.round(m.D)}`,
    sections: m.sections.length,
    doors: count('Дверь') + count('Дверь-купе') + count('Дверь гнутая'),
    drawers: count('Фасад ящика'),
    parts: parts.length,
    area, edge,
  };
}

// Карта раскроя: одинаковые детали (тот же декор, размер и кромка) объединяются с количеством.
export function cutList(parts) {
  const map = new Map();
  for (const p of parts) {
    const L = Math.round(p.L * 10) / 10, Wd = Math.round(p.Wd * 10) / 10;
    const nm = p.label || p.name, key = [nm, p.grain || '', p.mat, p.mk || '', p.sheet || '', p.buy ? 1 : 0, p.decorName, L, Wd, p.T, p.edges.join('/'), p.shapeSig || ''].join('|');
    const row = map.get(key) || { name: nm, ...(p.grain ? { grain: p.grain } : {}), group: p.group, mat: p.mat, cutL: p.cutL ?? L, cutWd: p.cutWd ?? Wd, ...(hasGrain(p) ? { grained: true, across: grainAcross(p) } : {}), ...(p.mk ? { mk: p.mk, mkName: p.mkName, mkKind: p.mkKind } : {}), ...(p.order ? { order: true } : {}), ...(p.sheet ? { sheet: p.sheet } : {}), ...(p.buy ? { buy: true } : {}), decorName: p.decorName, L, Wd, T: p.T, edges: p.edges, note: p.note || '', qty: 0, keys: [], ...(p.band ? { band: p.band, flat: p.flat } : {}), ...(p.outline ? { outline: p.outline, outlineHoles: p.outlineHoles || [], ...(p.outlineSegs ? { outlineSegs: p.outlineSegs } : {}), ...(p.outlineCirc ? { outlineCirc: p.outlineCirc } : {}), ...(p.mill?.length ? { mill: p.mill } : {}) } : {}) };
    row.qty++;
    row.keys.push(p.key);
    map.set(key, row);
  }
  return [...map.values()];
}

// «Выбрать похожие»: size — те же размеры (в любом повороте), mat — тот же материал, цвет и толщина, type — то же название
export function similarParts(parts, p, by) {
  const dim = (x) => [x.L, x.Wd].map((v) => Math.round(v * 2)).sort((a, b) => a - b).join() + `|${x.T}`, mat = (x) => [x.mat === 'front' ? 'front' : x.sheet || '', x.mk || '', x.decorName, x.T].join('|');
  const f = by === 'size' ? dim : by === 'mat' ? mat : (x) => x.name;
  return parts.filter((x) => x.mat !== 'hw' && f(x) === f(p));
}
// Для покраски «все такие»: детали с тем же названием и размером.
export function sameParts(parts, p) {
  return parts.filter((x) => x.name === p.name && Math.abs(x.L - p.L) < 0.5 && Math.abs(x.Wd - p.Wd) < 0.5 && x.T === p.T);
}
