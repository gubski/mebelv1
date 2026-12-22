// Правки помещения по команде (строка команд; позже — и ИИ-помощник). Чистые функции: меняют переданное помещение R.
// applyRoomCmd(R, c, { sel, rows, alt, decors, room }) → { ok, sel?, note? } | { err }
import { addItem, dimsOf, itemName, wallLen, spanOf, snapU, nextSpot, spotOn, blockedOn, itemBox, itemFrom, wallName, wallOf } from './room.js';
import { resizeRoom } from './walls.js';
import { newId } from './model.js';
import { bestBy } from './roomcmd.js';
import { findDecor } from './commands.js';

const lvl = (x) => (x.level === 'wall' ? 'wall' : 'floor');
const clash = (R, x) => { const [a, b] = spanOf(x); return blockedOn(R, x, x.wall).some((g) => g.a < b - 1 && g.b > a + 1); };

// Поставить it у стены вплотную к ref; соседи с этой стороны сдвигаются дальше, пока хватает места.
// Если не помещается, ничего не меняет и возвращает false.
export function insertBeside(R, it, ref, side = 'r') {
  if (ref.wall === 'free') return false;
  const W = dimsOf(it).W, L = wallLen(R, ref.wall), [r0, r1] = spanOf(ref);
  const keep = R.items.map((x) => [x, x.u]), was = { wall: it.wall, u: it.u };
  const back = () => { keep.forEach(([x, u]) => { x.u = u; }); Object.assign(it, was); return false; };
  it.wall = ref.wall;
  it.u = side === 'r' ? r1 : r0 - W;
  const moved = [it];
  if (lvl(it) === lvl(ref)) {
    const row = R.items.filter((x) => x !== it && x.id !== it.id && x !== ref && x.wall === ref.wall && lvl(x) === lvl(it));
    if (side === 'r') {
      let end = it.u + W;
      for (const x of row.filter((x) => x.u >= r1 - 1).sort((a, b) => a.u - b.u)) { if (x.u < end - 0.5) { x.u = end; moved.push(x); } else break; end = x.u + dimsOf(x).W; }
    } else {
      let end = it.u;
      for (const x of row.filter((x) => x.u + dimsOf(x).W <= r0 + 1).sort((a, b) => b.u - a.u)) { const w = dimsOf(x).W; if (x.u + w > end + 0.5) { x.u = end - w; moved.push(x); } else break; end = x.u; }
    }
  }
  const all = R.items.includes(it) ? R : { ...R, items: [...R.items, it] };
  if (moved.some((x) => x.u < -0.5 || x.u + dimsOf(x).W > L + 0.5 || clash(all, x))) return back();
  return true;
}

export function findItem(R, q, alt = () => []) {
  const byRole = { sink: /^мойк|^раковин|^sink/, hob: /^варочн|^плит|^hob|^cooktop|^stove/, oven: /^духов|^oven/ };
  for (const [k, re] of Object.entries(byRole)) if (re.test(q)) { const x = R.items.find((i) => i[k]); if (x) return x; }
  return bestBy(q, R.items, (x) => [itemName(x), ...alt(itemName(x))]);
}

export function applyRoomCmd(R, c, { sel = null, rows = [], alt = () => [], decors = {} } = {}) {
  const item = c.q ? findItem(R, c.q, alt) : R.items.find((x) => x.id === sel);
  const need = () => (c.q ? { err: `В помещении нет «${c.q}».` } : { err: 'Сначала выберите модуль или назовите его: «сдвинь мойку влево на 100».' });
  const refIt = c.ref ? findItem(R, c.ref, alt) : null;
  if (c.ref && !refIt) return { err: `В помещении нет «${c.ref}».` };

  if (c.t === 'room') {
    for (const k of ['W', 'D', 'H']) if (c[k] != null) {
      if (!(c[k] >= 600 && c[k] <= 20000)) return { err: 'Размер комнаты — в миллиметрах, от 600 до 20 000.' };
      const err = k === 'H' ? (R.room.H = Math.round(c.H), '') : resizeRoom(R, k, Math.round(c[k])); if (err) return { err };
    }
    return { ok: 1 };
  }
  if (c.t === 'add') {
    const row = bestBy(c.q, rows, (r) => [r.name, r.en, ...alt(r.name)]);
    if (!row) return { err: `В каталоге нет «${c.q}».` };
    const src = { ...row.c, ...(c.W ? { W: c.W } : {}) };
    if (refIt && refIt.wall !== 'free') {
      const it = itemFrom(R, src);
      if (it.wall !== 'free' && (insertBeside(R, it, refIt, c.side || 'r'))) { R.items.push(it); R.cur = it.id; return { ok: 1, sel: it.id }; }
    }
    const wall = c.wall || (refIt && refIt.wall !== 'free' ? refIt.wall : 'b');
    const r = addItem(R, src, wall);
    return { ok: 1, sel: r.it.id, note: !r.fits ? 'У стен нет свободного места — элемент поставлен с наложением. Сдвиньте его или уберите лишнее.' : refIt ? 'Вплотную рядом места нет — поставлено на ближайшее свободное.' : '' };
  }
  if (c.t === 'color') {
    const d = findDecor(c.q, decors, (x) => alt(x.name));
    if (!d) return { err: `Не нашёл цвет «${c.q}».` };
    for (const k of c.who === 'all' ? ['body', 'front'] : [c.who]) { R.decor[k] = d; if (k !== 'top') R.items.forEach((x) => { if (x.m) x.m.decor[k] = d; }); }
    return { ok: 1 };
  }
  if (!item) return need();
  if (c.t === 'select') return { ok: 1, sel: item.id };
  if (c.t === 'del') { R.items = R.items.filter((x) => x !== item); return { ok: 1, sel: null }; }
  if (c.t === 'copy') return { ok: 1, sel: copyItem(R, item).id };
  if (c.t === 'rot') { rotItem(R, item, c.deg || 90); return { ok: 1, sel: item.id }; }
  if (c.t === 'dim') {
    const v = Math.round(c.rel ? dimsOf(item)[c.k] + c.v : c.v);
    if (!(v >= 20 && v <= 6000)) return { err: 'Такой размер не получится.' };
    (item.m || item)[c.k] = v;
    return { ok: 1, sel: item.id };
  }
  if (c.t === 'move') {
    if (refIt) {
      if (refIt === item) return { err: 'Нельзя поставить модуль рядом с самим собой.' };
      return insertBeside(R, item, refIt, c.side) ? { ok: 1, sel: item.id } : { err: `Рядом с «${itemName(refIt)}» нет места.` };
    }
    if (c.wall) {
      const s = spotOn(R, { ...item, wall: c.wall }, c.wall);
      if (!s) return { err: `${wallName(R, c.wall)}: нет свободного места.` };
      Object.assign(item, s);
      return { ok: 1, sel: item.id };
    }
    if (c.dy) {
      const y = Math.max(0, Math.min(R.room.H - dimsOf(item).H, (item.y || 0) + c.dy));
      item.y = Math.round(y);
      return { ok: 1, sel: item.id };
    }
    if (item.wall === 'free') { item.cx = Math.round(item.cx + c.du); return { ok: 1, sel: item.id }; }
    const t = { ...item, u: snapU(R, item, (item.u || 0) + c.du, true) };
    if (Math.abs(t.u - (item.u || 0)) < 1) return { err: 'Дальше стена.' };
    if (R.rules?.collide !== false && clash(R, t) && !clash(R, item)) return { err: 'Там уже стоит другой модуль или проём.' };
    item.u = t.u;
    return { ok: 1, sel: item.id };
  }
  return { err: 'Такой команды нет.' };
}

// Копия рядом (общая для кнопок и команд)
export function copyItem(R, src) {
  const c = JSON.parse(JSON.stringify(src));
  c.id = newId('i');
  if (c.wall === 'free') c.cx += dimsOf(c).W + 50; else Object.assign(c, nextSpot(R, c, c.wall));
  R.items.push(c);
  return c;
}
// Поворот: модуль у стены при повороте отходит от неё и становится свободным на том же месте
export function rotItem(R, it, deg) {
  if (it.wall !== 'free') toFree(R, it);
  it.rot = ((it.rot || 0) + deg + 360) % 360;
}
export function toFree(R, it, rot = it.wall === 'free' ? it.rot || 0 : wallOf(R, it.wall).r) {
  const b = itemBox(R, it);
  it.cx = b[0] + b[3] / 2; it.cz = b[2] + b[5] / 2; it.rot = rot; it.wall = 'free'; delete it.niche;
}
