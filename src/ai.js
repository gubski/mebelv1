// ИИ-помощник (Claude, ключ пользователя). Выключен, пока пользователь сам не включит.
// Запросы идут прямо с устройства в Anthropic; ключ хранится только на этом устройстве:
// в настольной программе — зашифрованным средствами системы (safeStorage), в браузере — в localStorage.
// Здесь: настройки, ключ, запрос к API и чистые функции (сводка модели, схемы ответов, сборка модели из ответа).
import Anthropic from '@anthropic-ai/sdk';
import { newProduct, PRODUCTS, compartment, section } from './model.js';
import { ROOM_TYPES, APPLIANCES, OPENINGS, newRoom, addItem, wallLen, dimsOf } from './room.js';
import { KINDS, ROOM_REFS } from './aiprompt.js';
import { EDGES } from './phroom.js';
export { modelSummary, CMD_SYSTEM, cmdRequest, CHECK_SYSTEM, checkRequest, KINDS, DESCRIBE_SYSTEM, describeRequest, COMPARE_SYSTEM, compareRequest, ROOM_REFS, PHOTO_SYSTEM, photoRequest, PLAN_SYSTEM, planRequest } from './aiprompt.js';

const SKEY = 'mebel3d.ai', KKEY = 'mebel3d.aikey';
const DT = () => (typeof window !== 'undefined' ? window.desktop : null);
const LS = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

// ---------- настройки ----------
export function aiSettings() {
  try { return { on: false, model: '', models: [], ...JSON.parse(LS()?.getItem(SKEY) || '{}') }; } catch { return { on: false, model: '', models: [] }; }
}
export function setAiSettings(patch) {
  const s = { ...aiSettings(), ...patch };
  try { LS()?.setItem(SKEY, JSON.stringify(s)); } catch { /* нет хранилища */ }
  return s;
}
export const aiOn = () => aiSettings().on;

// ---------- ключ ----------
export async function aiKey() {
  if (DT()?.ai) return (await DT().ai.get()) || '';
  return LS()?.getItem(KKEY) || '';
}
export async function setAiKey(k) {
  k = String(k || '').trim();
  if (DT()?.ai) return DT().ai.set(k);
  LS()?.setItem(KKEY, k);
  return true;
}
export async function clearAiKey() {
  if (DT()?.ai) await DT().ai.clear();
  LS()?.removeItem(KKEY);
  setAiSettings({ models: [], model: '' });
}
export const keySafe = () => !!DT()?.ai; // ключ зашифрован системой
export const maskKey = (k) => (k ? `${k.slice(0, 10)}…${k.slice(-4)}` : '');

const client = (apiKey) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 180000 });

// Список моделей, доступных по ключу (новые первыми). Модель по умолчанию — самая новая Opus.
export async function listModels(key) {
  const out = [];
  for await (const x of client(key).models.list()) {
    const c = x.capabilities || {};
    out.push({ id: x.id, name: x.display_name || x.id, img: c.image_input?.supported !== false, json: c.structured_outputs?.supported !== false, effort: !!c.effort?.supported && !!c.effort?.medium?.supported });
  }
  return out;
}
export const pickDefault = (models) => (models.find((x) => /opus/i.test(x.id) && x.img && x.json) || models.find((x) => x.img && x.json) || models[0])?.id || '';

// Понятное сообщение об ошибке API
export function aiError(e) {
  const s = e?.status;
  if (e instanceof Anthropic.AuthenticationError || s === 401) return 'Ключ не подошёл. Проверьте его в кабинете Anthropic (console.anthropic.com) и введите заново.';
  if (e instanceof Anthropic.PermissionDeniedError || s === 403) return 'У ключа нет доступа к этой модели. Выберите другую модель.';
  if (e instanceof Anthropic.NotFoundError || s === 404) return 'Модель не найдена. Обновите список моделей в настройках ИИ.';
  if (e instanceof Anthropic.RateLimitError || s === 429) return 'Слишком много запросов или исчерпан лимит расходов. Подождите минуту или проверьте лимит в кабинете Anthropic.';
  if (s === 402) return 'На счёте Anthropic нет средств. Пополните баланс в кабинете Anthropic.';
  if (s === 529 || s === 503) return 'Сервис Anthropic сейчас перегружен. Попробуйте через несколько минут.';
  if (e instanceof Anthropic.APIConnectionError) return 'Нет связи с Anthropic. Проверьте интернет.';
  if (e instanceof Anthropic.BadRequestError || s === 400) return `Запрос отклонён: ${e.message || ''}`;
  return String(e?.message || e);
}

// Запрос с ответом строго по JSON-схеме. images: [{type:'image/jpeg', data: base64}].
// Возвращает { data, usage }. Отказ модели и обрыв ответа — понятные ошибки.
const noFallback = new Set(); // модели, для которых сервер не принял запасной вариант
export async function ask({ key, model, system, text, images = [], schema, maxTokens = 16000, caps = null }) {
  const c = client(key);
  const content = [...images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } })), { type: 'text', text }];
  const body = {
    model, max_tokens: maxTokens, system,
    messages: [{ role: 'user', content }],
    output_config: { format: { type: 'json_schema', schema }, ...(caps?.effort ? { effort: 'medium' } : {}) },
  };
  // при отказе модели по правилам безопасности сервер сам повторит запрос на запасной модели
  let r;
  if (!noFallback.has(model)) {
    try { r = await c.beta.messages.stream({ ...body, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage(); }
    catch (e) { if (e?.status === 400 && /fallback/i.test(e.message || '')) noFallback.add(model); else throw e; }
  }
  // длинный ответ идёт потоком: так запрос не обрывается по времени
  if (!r) r = await c.messages.stream(body).finalMessage();
  if (r.stop_reason === 'refusal') throw new Error('Модель отказалась отвечать на этот запрос.');
  if (r.stop_reason === 'max_tokens') throw new Error('Ответ получился слишком длинным и оборвался. Попробуйте ещё раз.');
  const t = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try { data = JSON.parse(t); } catch { throw new Error('Ответ пришёл в неожиданном виде. Попробуйте ещё раз.'); }
  return { data, usage: r.usage, model: r.model };
}


// ---------- 1. Проверка ----------
export const FIX_FIELDS = { none: '', W: 'Ширина', H: 'Высота', D: 'Глубина', t: 'Толщина ЛДСП', plinth: 'Высота цоколя', legH: 'Высота опор', topT: 'Толщина столешницы' };
const str = { type: 'string' };
export const CHECK_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['overall', 'remarks'],
  properties: {
    overall: str,
    remarks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['level', 'text', 'why', 'keys', 'fix'],
      properties: {
        level: { type: 'string', enum: ['error', 'warn'] }, text: str, why: str,
        keys: { type: 'array', items: str },
        fix: { type: 'object', additionalProperties: false, required: ['field', 'value', 'label'],
          properties: { field: { type: 'string', enum: Object.keys(FIX_FIELDS) }, value: { type: 'number' }, label: str } },
      } } },
  },
};

// Замечания ИИ → пункты проверки программы (уровень, текст, детали, кнопка исправления)
export function remarksToIssues(data, m, built) {
  const known = new Set(built.parts.map((p) => p.key));
  return (data?.remarks || []).slice(0, 12).map((x, i) => {
    const f = x.fix && x.fix.field !== 'none' && FIX_FIELDS[x.fix.field] && Number.isFinite(+x.fix.value) && +x.fix.value > 0 ? x.fix : null;
    return {
      id: `ai-${i}`, ai: true, level: x.level === 'error' ? 'error' : 'warn', text: String(x.text || ''), why: String(x.why || ''),
      keys: (x.keys || []).filter((k) => known.has(k)),
      fixes: f ? [{ label: f.label || `${FIX_FIELDS[f.field]}: ${Math.round(+f.value)} мм`, apply: (mm) => applyFix(mm, f.field, +f.value) }] : [],
    };
  });
}
export function applyFix(m, field, v) {
  v = Math.round(v);
  if (['W', 'H', 'D'].includes(field)) m[field] = Math.max(50, Math.min(6000, v));
  else if (field in FIX_FIELDS && field !== 'none') m.rules[field] = Math.max(0, Math.min(field === 't' || field === 'topT' ? 60 : 400, v));
}

// ---------- 2. Фото или эскиз → модель ----------
const int = { type: 'integer' };
export const DESCRIBE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['seen', 'kind', 'asCatalog', 'name', 'W', 'H', 'D', 'base', 'doors', 'sections', 'notes'],
  properties: {
    seen: str, kind: { type: 'string', enum: KINDS }, asCatalog: { type: 'boolean' }, name: str, W: int, H: int, D: int,
    base: { type: 'string', enum: ['plinth', 'legs', 'none'] }, doors: { type: 'string', enum: ['hinged', 'slide'] },
    sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['w', 'leaves', 'comps'],
      properties: { w: int, leaves: int, comps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['h', 'fill', 'drawers', 'front'],
        properties: { h: int, fill: { type: 'string', enum: ['none', 'rail', 'drawers'] }, drawers: int, front: { type: 'string', enum: ['door', 'drawer', 'open'] } } } } } } },
    notes: str,
  },
};

const clamp = (v, a, b, d) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v))) : d);
// Ответ ИИ → модель программы (дальше её подгоняет обычная раскладка и проверка)
export function aiToModel(d) {
  const kind = KINDS.includes(d?.kind) ? d.kind : 'wardrobe';
  const P = PRODUCTS[kind], lim = P.lim || {};
  const W = clamp(d.W, 150, 6000, P.W), H = clamp(d.H, 150, 3000, P.H), D = clamp(d.D, 100, 1200, P.D);
  const m = newProduct(kind, { W, H, D, name: String(d.name || '').trim() || `${P.name} по фото` });
  if (P.type !== 'cabinet') { m.aiNote = { seen: String(d.seen || ''), notes: String(d.notes || ''), lim }; return m; }
  if (['plinth', 'legs', 'none'].includes(d.base)) m.rules.base = d.base;
  if (d.doors === 'slide' || d.doors === 'hinged') m.rules.doors = d.doors;
  const secs = (d.sections || []).slice(0, 12).filter((s) => s && (s.comps || []).length);
  if (secs.length && !d.asCatalog) {
    m.sections = secs.map((s) => section(clamp(s.w, 100, 3000, 500), s.comps.slice(0, 16).map((c) => {
      const fill = ['none', 'rail', 'drawers'].includes(c.fill) ? c.fill : 'none';
      const front = fill === 'drawers' ? 'drawer' : ['door', 'open'].includes(c.front) ? c.front : 'door';
      return compartment(clamp(c.h, 60, 2800, 350), fill, false, { front, drawers: fill === 'drawers' ? clamp(c.drawers, 1, 8, 2) : 0 });
    }), clamp(s.leaves, 1, 3, 1)));
  }
  m.aiNote = { seen: String(d.seen || ''), notes: String(d.notes || ''), lim };
  return m;
}

// ---------- 4. Сравнение двух вариантов ----------
export const COMPARE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'rows', 'pick', 'why'],
  properties: {
    summary: str,
    rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['aspect', 'a', 'b', 'better'],
      properties: { aspect: str, a: str, b: str, better: { type: 'string', enum: ['a', 'b', 'same'] } } } },
    pick: { type: 'string', enum: ['a', 'b', 'same'] }, why: str,
  },
};

// ---------- Комната по фото: ИИ ставит отметки на снимке, размеры считает геометрия (phroom.js) ----------
const pts = (...k) => ({ type: 'object', additionalProperties: false, required: k, properties: Object.fromEntries(k.map((x) => [x, int])) });
const quad = (extra) => { const q = pts('x1', 'y1', 'x2', 'y2', 'x3', 'y3', 'x4', 'y4'); return { ...q, required: [...Object.keys(extra), ...q.required], properties: { ...extra, ...q.properties } }; };
export const PHOTO_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['seen', 'roomType', 'lines', 'openings', 'items', 'notes'],
  properties: {
    seen: str, roomType: { type: 'string', enum: Object.keys(ROOM_TYPES) },
    lines: { type: 'array', items: { ...pts('x1', 'y1', 'x2', 'y2'), required: ['edge', 'x1', 'y1', 'x2', 'y2'], properties: { edge: { type: 'string', enum: Object.keys(EDGES) }, ...pts('x1', 'y1', 'x2', 'y2').properties } } },
    openings: { type: 'array', items: quad({ kind: { type: 'string', enum: Object.keys(OPENINGS) }, wall: { type: 'string', enum: ['b', 'l', 'r'] } }) },
    items: { type: 'array', items: quad({ ref: { type: 'string', enum: ROOM_REFS }, name: str, wall: { type: 'string', enum: ['b', 'l', 'r', 'free'] }, bottomSeen: { type: 'boolean' },
      rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'h', 'n'], properties: { kind: { type: 'string', enum: ['door', 'drawer', 'glass', 'open'] }, h: int, n: int } } } }) },
    notes: str,
  },
};
// Ответ ИИ (точки отправленной картинки) → разметка в точках снимка в окне. Мусор и вырожденные фигуры отбрасываются.
export function cleanPhoto(d, k = 1, w = 1e4, h = 1e4) {
  const n = (v) => (Number.isFinite(+v) ? +v * k : NaN), inX = (v) => v > -w * 0.6 && v < w * 1.6, inY = (v) => v > -h * 0.6 && v < h * 1.6;
  const Q = (x) => { const q = x.q ? x.q.map(n) : [x.x1, x.y1, x.x2, x.y2, x.x3, x.y3, x.x4, x.y4].map(n); if (q.length !== 8 || !q.every((v, i) => (i % 2 ? inY(v) : inX(v)))) return null; const A = Math.abs([0, 2, 4, 6].reduce((s, i) => s + q[i] * q[(i + 3) % 8] - q[(i + 2) % 8] * q[i + 1], 0)) / 2; return A > w * h * 2e-4 ? q : null; };
  const lines = (d?.lines || []).slice(0, 40).map((m) => ({ e: m.edge || m.e, x1: n(m.x1), y1: n(m.y1), x2: n(m.x2), y2: n(m.y2) })).filter((m) => EDGES[m.e] && inX(m.x1) && inX(m.x2) && inY(m.y1) && inY(m.y2) && Math.hypot(m.x2 - m.x1, m.y2 - m.y1) > w * 0.02);
  const openings = (d?.openings || []).slice(0, 12).map((o) => ({ kind: o.kind, wall: o.wall, q: Q(o) })).filter((o) => OPENINGS[o.kind] && ['b', 'l', 'r'].includes(o.wall) && o.q);
  const items = (d?.items || []).slice(0, 60).map((x) => ({ ref: x.ref, name: String(x.name || '').slice(0, 60), wall: ['b', 'l', 'r', 'free'].includes(x.wall) ? x.wall : 'b', q: Q(x), ...(x.bottomSeen === false || x.top ? { top: true } : {}),
    rows: (x.rows || []).slice(0, 10).map((r) => ({ kind: ['door', 'drawer', 'glass', 'open'].includes(r.kind) ? r.kind : 'door', h: Math.max(1, +r.h || 1), n: Math.max(1, Math.min(3, r.n | 0 || 1)) })) })).filter((x) => ROOM_REFS.includes(x.ref) && x.q);
  return { roomType: ROOM_TYPES[d?.roomType] ? d.roomType : 'kitchen', lines, openings, items, seen: String(d?.seen || ''), notes: String(d?.notes || '') };
}


// ---------- 4. План квартиры → помещение ----------
const SIDES = ['top', 'bottom', 'left', 'right'];
export const PLAN_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['seen', 'rooms', 'notes'],
  properties: {
    seen: str,
    rooms: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'roomType', 'W', 'D', 'shape', 'openings', 'note'],
      properties: { name: str, roomType: { type: 'string', enum: Object.keys(ROOM_TYPES) }, W: int, D: int, shape: { type: 'string', enum: ['rect', 'other'] }, note: str,
        openings: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'side', 'from', 'w'],
          properties: { kind: { type: 'string', enum: Object.keys(OPENINGS) }, side: { type: 'string', enum: SIDES }, from: int, w: int } } } } } },
    notes: str,
  },
};
// годные помещения из ответа (с разумными размерами)
export function planRooms(d) {
  return (d?.rooms || []).filter((r) => +r?.W >= 600 && +r?.D >= 600).slice(0, 30);
}
// Помещение с плана → помещение программы. Верх плана — задняя стена (b), низ — передняя (f).
// u у стены считается от её левого края, если стоять к ней лицом: так устроены placeOf/wallSeg в room.js.
export function planToRoom(r, { H } = {}) {
  const type = ROOM_TYPES[r?.roomType] ? r.roomType : 'living', T = ROOM_TYPES[type];
  const R0 = newRoom(type, { W: clamp(r.W, 1000, 15000, T.W), D: clamp(r.D, 800, 15000, T.D), H: clamp(H, 2000, 4500, T.H) });
  R0.name = String(r.name || T.name).slice(0, 60);
  const RW = R0.room.W, RD = R0.room.D;
  const wallOf = { top: 'b', bottom: 'f', left: 'l', right: 'r' };
  for (const o of (r.openings || []).slice(0, 12)) {
    const wall = wallOf[o?.side]; if (!wall || !OPENINGS[o.kind]) continue;
    const L = wall === 'b' || wall === 'f' ? RW : RD;
    const w = clamp(o.w, 300, L, o.kind === 'window' ? 1200 : 800), from = clamp(o.from, 0, Math.max(0, L - w), 0);
    // from — по плану (слева направо / сверху вниз); у f и l стена «смотрит» в обратную сторону
    const u = wall === 'b' || wall === 'r' ? from : L - from - w;
    const h = o.kind === 'window' ? Math.min(1400, R0.room.H - 900) : Math.min(2100, R0.room.H - 100);
    R0.openings.push({ id: `o${R0.openings.length + 1}`, kind: o.kind, wall, u, w, y: o.kind === 'window' ? 850 : 0, h });
  }
  R0.cur = null;
  R0.aiNote = { seen: '', notes: String(r.note || ''), skipped: [] };
  return R0;
}

// Картинка (Blob или canvas) → JPEG base64 не больше max пикселей по длинной стороне (так требует и экономит API).
export async function imagePart(src, max = 1568) {
  let bmp = src;
  if (typeof Blob !== 'undefined' && src instanceof Blob) bmp = await createImageBitmap(src);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
  const url = c.toDataURL('image/jpeg', 0.88);
  return { type: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), w, h, bytes: Math.round((url.length - 23) * 0.75), url };
}
