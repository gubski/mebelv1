// ИИ-помощник (Claude, ключ пользователя). Выключен, пока пользователь сам не включит.
// Запросы идут прямо с устройства в Anthropic; ключ хранится только на этом устройстве:
// в настольной программе — зашифрованным средствами системы (safeStorage), в браузере — в localStorage.
// Здесь: настройки, ключ, запрос к API и чистые функции (сводка модели, схемы ответов, сборка модели из ответа).
import Anthropic from '@anthropic-ai/sdk';
import { newProduct, PRODUCTS, compartment, section } from './model.js';
import { ROOM_TYPES, APPLIANCES, OPENINGS, newRoom, addItem, wallLen, dimsOf } from './room.js';
import { KINDS, ROOM_REFS, rowRef } from './aiprompt.js';
export { modelSummary, CMD_SYSTEM, cmdRequest, CHECK_SYSTEM, checkRequest, KINDS, DESCRIBE_SYSTEM, describeRequest, COMPARE_SYSTEM, compareRequest, ROOM_REFS, ROOM_SYSTEM, roomRequest, PLAN_SYSTEM, planRequest } from './aiprompt.js';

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

// ---------- 3. Фото комнаты → помещение ----------
// Строки каталогов всех видов помещений: ссылка 'k:<изделие>' или 'a:<техника>'.
const WALL4 = ['b', 'l', 'r', 'f'];
export const ROOM_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['seen', 'roomType', 'W', 'D', 'H', 'openings', 'items', 'notes'],
  properties: {
    seen: str, roomType: { type: 'string', enum: Object.keys(ROOM_TYPES) }, W: int, D: int, H: int,
    openings: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'wall', 'u', 'w', 'y', 'h'],
      properties: { kind: { type: 'string', enum: Object.keys(OPENINGS) }, wall: { type: 'string', enum: WALL4 }, u: int, w: int, y: int, h: int } } },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['ref', 'wall', 'W', 'name'],
      properties: { ref: { type: 'string', enum: ROOM_REFS }, wall: { type: 'string', enum: [...WALL4, 'free'] }, W: int, name: str } } },
    notes: str,
  },
};

// строка каталога для ссылки: сначала из каталога этого вида помещения (ближайшая по ширине), потом из любых
function rowFor(type, ref, W) {
  const rows = (t) => Object.values(ROOM_TYPES[t].catalog).flat().filter((c) => rowRef(c) === ref);
  let cs = rows(type);
  if (!cs.length) for (const t of Object.keys(ROOM_TYPES)) { cs = rows(t); if (cs.length) break; }
  if (!cs.length) return null;
  const w = (c) => c.W || (c.a ? APPLIANCES[c.a].W : PRODUCTS[c.k]?.W) || 600;
  return cs.slice().sort((a, b) => Math.abs(w(a) - W) - Math.abs(w(b) - W))[0];
}

// Ответ ИИ → помещение программы. Модули ставятся по порядку вдоль стен обычным способом (addItem).
export function aiToRoom(d) {
  const type = ROOM_TYPES[d?.roomType] ? d.roomType : 'kitchen', T = ROOM_TYPES[type];
  const R0 = newRoom(type, { W: clamp(d.W, 1000, 12000, T.W), D: clamp(d.D, 800, 12000, T.D), H: clamp(d.H, 2000, 4500, T.H) });
  R0.name = `${T.name} по фото`;
  for (const o of (d.openings || []).slice(0, 12)) {
    if (!OPENINGS[o?.kind] || !WALL4.includes(o.wall)) continue;
    const L = wallLen(R0, o.wall), w = clamp(o.w, 300, L, 900), u = clamp(o.u, 0, Math.max(0, L - w), 0);
    const h = clamp(o.h, 300, R0.room.H, o.kind === 'window' ? 1400 : 2100), y = o.kind === 'window' ? clamp(o.y, 0, R0.room.H - h, 850) : 0;
    R0.openings.push({ id: `o${R0.openings.length + 1}`, kind: o.kind, wall: o.wall, u, w, y, h });
  }
  const skipped = [];
  // сначала нижние модули, потом навесные: так навесные встают над нижними
  const rows = (d.items || []).slice(0, 60).map((x) => ({ x, c: rowFor(type, x?.ref, +x?.W || 600) }));
  const isWall = (c) => c && (c.level === 'wall' || (c.a && APPLIANCES[c.a].level === 'wall'));
  for (const { x, c } of [...rows.filter((r) => !isWall(r.c)), ...rows.filter((r) => isWall(r.c))]) {
    if (!c) { skipped.push(String(x?.name || x?.ref || '?')); continue; }
    const wall = WALL4.includes(x.wall) ? x.wall : 'b';
    const free = x.wall === 'free' || c.level === 'free' || (c.a && APPLIANCES[c.a].level === 'free');
    const row = { ...c, level: free && !c.a ? 'free' : c.level };
    if (!c.a && !c.corner) row.W = clamp(x.W, 150, 3000, c.W || PRODUCTS[c.k].W);
    if (x.name) row.name = String(x.name).slice(0, 60);
    try { addItem(R0, row, wall); } catch { skipped.push(String(x.name || x.ref)); }
  }
  // свободно стоящие — в середину комнаты, не друг на друга
  R0.items.filter((it) => it.wall === 'free').forEach((it, i, a) => { const { W } = dimsOf(it); it.cx = Math.round(R0.room.W / 2 + (i - (a.length - 1) / 2) * (W + 300)); it.cz = Math.round(R0.room.D / 2); });
  R0.cur = null;
  R0.aiNote = { seen: String(d.seen || ''), notes: String(d.notes || ''), skipped };
  return R0;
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
