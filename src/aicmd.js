// Строка команд + ИИ: ответ Claude (список действий по строгой схеме) → правки изделия.
// Чистые функции: схема ответа, когда отправлять в ИИ, применение действий к модели.
// Сам запрос и показ «что уйдёт» — в main.js; тексты указаний модели — в aiprompt.js.
import { brokenLocks, lockedValues, lockName } from './cfg.js';
import { solve } from './layout.js';
import { PRODUCTS, SECTION_PRESETS, DECORS, FRONT_STYLES, HANDLES, ACCESSORIES, compartment, section, presetSection, newProduct, newId } from './model.js';
import { KINDS, CMD_RULES } from './aiprompt.js';
import { spliceSections } from './divide.js';
import { findDecor } from './commands.js';

const str = { type: 'string' }, int = { type: 'integer' };
export const CMD_OPS = ['size', 'product', 'section', 'add-section', 'del-section', 'rule', 'decor', 'style', 'open', 'view'];
const COMP = {
  type: 'object', additionalProperties: false, required: ['h', 'fill', 'drawers', 'front', 'adj', 'acc'],
  properties: {
    h: int, fill: { type: 'string', enum: ['none', 'rail', 'drawers'] }, drawers: int,
    front: { type: 'string', enum: ['door', 'drawer', 'open'] }, adj: int, acc: { type: 'string', enum: ['', ...Object.keys(ACCESSORIES)] },
  },
};
export const CMD_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['reply', 'ops'],
  properties: {
    reply: str,
    ops: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['op', 'si', 'W', 'H', 'D', 'w', 'leaves', 'value', 'key', 'comps'],
      properties: { op: { type: 'string', enum: CMD_OPS }, si: int, W: int, H: int, D: int, w: int, leaves: int, value: str, key: str, comps: { type: 'array', items: COMP } } } },
  },
};

// Отдать ли текст ИИ, даже если правила что-то в нём узнали: длинная фраза или несколько просьб сразу.
export function wantsAi(text, parsed) {
  const s = String(text || '').trim().toLowerCase();
  if (!parsed) return true;
  if (parsed.t === 'help') return true;
  const words = s.split(/\s+/).filter(Boolean).length;
  return words > 6 || /,|;|\s(и|а также|затем|потом|and|then)\s/.test(s);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v)));
const HEX = /^#[0-9a-f]{6}$/i;
const NUMR = { t: [8, 40], tFront: [8, 40], plinth: [0, 300], legH: [0, 400], topT: [10, 80], topOverFront: [0, 400], topOverSide: [0, 400], fasciaH: [20, 600], fillL: [0, 300], fillR: [0, 300], gap: [1, 10], shelfSetback: [0, 200] };
const ENUMR = { base: ['plinth', 'legs', 'none'], top: ['panel', 'countertop', 'cornice', 'fascia'], backMode: ['nail', 'groove', 'rebate'], back: ['0', '1'], joint: ['confirmat', 'cam', 'dowel', 'mix', 'corner', 'screw'], doors: ['hinged', 'slide'], hwSys: ['std', 'blum', 'hettich'] };

function compFrom(c) {
  const fill = ['none', 'rail', 'drawers'].includes(c.fill) ? c.fill : 'none';
  const front = fill === 'drawers' ? 'drawer' : ['door', 'open'].includes(c.front) ? c.front : 'door';
  const x = compartment(clamp(c.h || 350, 60, 2800), fill, false, { front, drawers: fill === 'drawers' ? clamp(c.drawers || 2, 1, 8) : 0 });
  if (c.adj > 0) x.adj = clamp(c.adj, 1, 8);
  if (c.acc && ACCESSORIES[c.acc]) x.acc = [c.acc];
  return x;
}
function fillSection(s, o, front) {
  if (o.value && SECTION_PRESETS[o.value]) {
    const p = presetSection(o.value, front, o.leaves > 0 ? clamp(o.leaves, 1, 3) : s.leaves);
    s.comps = p.comps; s.preset = o.value; s.leaves = p.leaves; if (p.knee) s.knee = true; else delete s.knee;
  } else if ((o.comps || []).length) { s.comps = o.comps.slice(0, 16).map(compFrom); s.preset = 'custom'; }
  if (o.leaves > 0) s.leaves = clamp(o.leaves, 1, 3);
  if (o.w > 0) { s.w = clamp(o.w, 100, 3000); s.fixed = true; }
}

// Применить действия к модели m (меняет её). Вернёт { m (может быть новым изделием), done, skipped, ui }:
// done/skipped — короткие строки для пользователя, ui — действия над видом (open/view).
export function applyOps(m, ops, { decorAlt } = {}) {
  const done = [], skipped = [], ui = [];
  const skip = (t) => skipped.push(t);
  // запертое пользователем ИИ не меняет: действие отменяется целиком, причина — в ответе
  let keep = null, m0 = null;
  const verify = () => {
    if (!keep) return;
    solve(m);
    const b = brokenLocks(m, keep);
    if (b.length) { for (const k of Object.keys(m)) delete m[k]; Object.assign(m, JSON.parse(m0)); done.length = n0; skip(`Не сделано: ${b.map((p) => `«${lockName(m, p)}»`).join(', ')} — заперто. Снимите замок или измените другой размер.`); }
    keep = null;
  };
  let n0 = 0;
  for (const o of (ops || []).slice(0, 40)) {
    verify();
    if (m.lock) { keep = lockedValues(m); m0 = JSON.stringify(m); n0 = done.length; }
    const cab = m.type === 'cabinet';
    if (o.op === 'size') {
      if (m.type === 'free') { skip('У изделия «с нуля» размеры считаются по деталям.'); continue; }
      for (const k of ['W', 'H', 'D']) if (o[k] > 0) m[k] = clamp(o[k], 50, 6000);
      done.push(`Размеры ${m.W}×${m.H}×${m.D}`);
    } else if (o.op === 'product') {
      if (!KINDS.includes(o.value)) { skip(`Нет такого изделия в каталоге: ${o.value}.`); continue; }
      if (m.lock) { skip('Другое изделие не поставлено: в этом есть запертые значения.'); continue; }
      const n = newProduct(o.value, { W: o.W > 0 ? clamp(o.W, 150, 6000) : 0, H: o.H > 0 ? clamp(o.H, 150, 3000) : 0, D: o.D > 0 ? clamp(o.D, 100, 1200) : 0 });
      n.decor = { ...n.decor, body: m.decor?.body || n.decor.body, front: m.decor?.front || n.decor.front };
      if (m.pid) n.pid = m.pid;
      m = n;
      done.push(`Изделие: ${PRODUCTS[o.value].name}`);
    } else if (['section', 'add-section', 'del-section'].includes(o.op) && !cab) {
      skip('Секции есть только у шкафов и тумб.');
    } else if (o.op === 'section') {
      const s = m.sections[o.si];
      if (!s) { skip(`Секции ${o.si + 1} нет.`); continue; }
      fillSection(s, o, s.comps[0]?.front === 'open' ? 'open' : 'door');
      done.push(`Секция ${o.si + 1}`);
    } else if (o.op === 'add-section') {
      if (m.sections.length >= 12) { skip('Больше 12 секций не получится.'); continue; }
      const at = clamp(o.si < 0 ? m.sections.length : o.si, 0, m.sections.length);
      const near = m.sections[Math.min(at, m.sections.length - 1)];
      const s = JSON.parse(JSON.stringify(near));
      s.id = newId('s'); s.comps.forEach((c) => { c.id = newId('c'); }); s.fixed = false;
      fillSection(s, o, 'door');
      if (!m.linked) m.W += s.w + m.rules.t;
      spliceSections(m, at, 0, s);
      done.push(`Новая секция ${at + 1}`);
    } else if (o.op === 'del-section') {
      if (m.sections.length < 2) { skip('Последнюю секцию убрать нельзя.'); continue; }
      if (!m.sections[o.si]) { skip(`Секции ${o.si + 1} нет.`); continue; }
      spliceSections(m, o.si, 1);
      done.push(`Убрана секция ${o.si + 1}`);
    } else if (o.op === 'rule') {
      const k = o.key, v = String(o.value ?? '').trim();
      if (!(k in CMD_RULES) || m.type === 'free') { skip(`Это правило здесь не меняется: ${k}.`); continue; }
      if (NUMR[k]) { const x = parseFloat(v); if (!Number.isFinite(x)) { skip(`Не число: ${v}.`); continue; } m.rules[k] = clamp(x, ...NUMR[k]); }
      else if (ENUMR[k]?.includes(v)) m.rules[k] = k === 'back' ? +v : v;
      else { skip(`Не подходит значение «${v}» для ${k}.`); continue; }
      done.push(`${k} = ${m.rules[k]}`);
    } else if (o.op === 'decor') {
      const slot = ['body', 'front', 'top', 'trim', 'clad'].includes(o.key) ? o.key : null;
      if (!slot) { skip(`Не знаю, что красить: ${o.key}.`); continue; }
      const k = HEX.test(o.value) ? o.value.toLowerCase() : DECORS[o.value] ? o.value : findDecor(o.value, DECORS, decorAlt);
      if (!k) { skip(`Не нашёл цвет «${o.value}».`); continue; }
      m.decor = { ...m.decor, [slot]: k };
      done.push(`Цвет: ${DECORS[k]?.name || k}`);
    } else if (o.op === 'style') {
      m.style = m.style || {};
      if (o.key === 'front' && FRONT_STYLES[o.value]) { m.style.front = o.value; done.push(`Фасад: ${FRONT_STYLES[o.value].name}`); }
      else if (o.key === 'handle' && HANDLES[o.value]) { m.style.handle = o.value; done.push(`Ручка: ${HANDLES[o.value].name}`); }
      else if (o.key === 'handleColor' && HEX.test(o.value)) { m.style.handleColor = o.value.toLowerCase(); done.push('Цвет ручек'); }
      else skip(`Нет такого стиля: ${o.value}.`);
    } else if (o.op === 'open') ui.push({ t: 'open', on: o.value !== 'off' });
    else if (o.op === 'view') { if (['front', 'side', 'top', 'eye', 'iso'].includes(o.value)) ui.push({ t: 'view', v: o.value }); }
    else skip(`Неизвестное действие: ${o.op}.`);
  }
  verify();
  return { m, done, skipped, ui };
}
