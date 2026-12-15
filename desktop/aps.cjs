// Онлайн-преобразование закрытых форматов (AutoCAD DWG, SketchUp SKP, 3ds Max MAX, Revit RVT)
// в настоящую 3D-модель через Autodesk Platform Services (APS), ключи — свои у пользователя.
// Порядок (по спецификации APS, github.com/autodesk-platform-services/aps-sdk-openapi):
//   токен (2-legged) → корзина OSS (transient) → загрузка через подписанную ссылку S3 → завершение
//   → задание SVF → ожидание → modelGuid из metadata → задание OBJ (геометрия всего, objectIds -1)
//   → ожидание → скачивание OBJ/MTL через signedcookies → удаление файла и результатов у Autodesk.
// Сеть — только здесь (главный процесс), только по нажатию пользователя. fetch подменяется в тестах.
const crypto = require('crypto');

const HOST = 'https://developer.api.autodesk.com';
const SCOPES = 'data:read data:write data:create bucket:create bucket:read';
const CONVERTIBLE = ['dwg', 'skp', 'max', 'rvt', 'dxf', '3dm', 'nwd', 'nwc', 'dgn', 'iam', 'ipt', 'f3d', 'step', 'stp', 'sat', 'jt', 'catpart'];
const CHUNK = 50 * 1024 * 1024;

const b64url = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bucketFor = (clientId) => `mebel3d-${crypto.createHash('sha1').update(String(clientId).toLowerCase()).digest('hex').slice(0, 20)}`;
const extOf = (n) => (String(n).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
const safeKey = (n) => `${Date.now().toString(36)}-${String(n).replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80)}`;

class ApsError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

// Понятный текст ошибки для окна программы
function explain(status, body, what) {
  if (status === 401 || status === 400 && /client|credential|invalid_client/i.test(body)) return 'Autodesk не принял ключи (Client ID / Client Secret). Проверьте их в «Мои файлы › Онлайн-преобразование».';
  if (status === 403) return 'У приложения Autodesk нет доступа к нужной службе. В кабинете aps.autodesk.com откройте своё приложение и включите API «Model Derivative» и «Data Management».';
  if (status === 429) return 'Autodesk просит подождать: слишком много запросов. Попробуйте через минуту.';
  if (status >= 500) return `Сервис Autodesk сейчас не отвечает (${what}). Попробуйте позже.`;
  return `Autodesk: ${what} — ошибка ${status}${body ? `: ${String(body).slice(0, 200)}` : ''}`;
}

function createAps({ fetch = (...a) => globalThis.fetch(...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = {}) {
  let tok = null;
  async function call(method, path, { token, json, headers = {}, body, ok = [200, 201, 202], what = path } = {}) {
    let r;
    try {
      r = await fetch(path.startsWith('http') ? path : HOST + path, {
        method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: json ? JSON.stringify(json) : body,
      });
    } catch (e) { throw new ApsError('Нет связи с Autodesk. Проверьте интернет.', 0); }
    if (!ok.includes(r.status)) throw new ApsError(explain(r.status, await r.text().catch(() => ''), what), r.status);
    return r;
  }
  async function token(keys) {
    if (tok && tok.id === keys.id && tok.until > now() + 60000) return tok.value;
    const r = await call('POST', '/authentication/v2/token', {
      headers: { Authorization: `Basic ${Buffer.from(`${keys.id}:${keys.secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: SCOPES }).toString(), what: 'вход',
    });
    const j = await r.json();
    tok = { id: keys.id, value: j.access_token, until: now() + (j.expires_in || 3600) * 1000 };
    return tok.value;
  }
  // проверка ключей: получить токен
  async function check(keys) { tok = null; await token(keys); return true; }

  async function ensureBucket(t, bucket) {
    // 409 — корзина уже есть (наша); transient — Autodesk сам удаляет файлы через сутки
    await call('POST', '/oss/v2/buckets', { token: t, json: { bucketKey: bucket, policyKey: 'transient' }, ok: [200, 409], what: 'корзина' });
  }
  async function upload(t, bucket, key, data) {
    const parts = Math.max(1, Math.ceil(data.length / CHUNK));
    const base = `/oss/v2/buckets/${bucket}/objects/${encodeURIComponent(key)}/signeds3upload`;
    const s = await (await call('GET', `${base}?parts=${parts}&minutesExpiration=60`, { token: t, what: 'загрузка' })).json();
    for (let i = 0; i < parts; i++) {
      await call('PUT', s.urls[i], { body: data.subarray(i * CHUNK, Math.min(data.length, (i + 1) * CHUNK)), what: 'отправка файла' });
    }
    const done = await (await call('POST', base, { token: t, json: { uploadKey: s.uploadKey }, what: 'завершение загрузки' })).json();
    return done.objectId;
  }
  async function job(t, urn, format) {
    await call('POST', '/modelderivative/v2/designdata/job', { token: t, json: { input: { urn }, output: { formats: [format] } }, what: 'задание' });
  }
  const walk = (n, out = []) => { if (!n) return out; out.push(n); for (const c of n.children || []) walk(c, out); return out; };
  // ждать, пока производная нужного типа будет готова; progress(доля, текст)
  async function waitFor(t, urn, type, progress, limitMs) {
    const t0 = now();
    for (let i = 0; ; i++) {
      const r = await call('GET', `/modelderivative/v2/designdata/${urn}/manifest`, { token: t, ok: [200, 202], what: 'проверка готовности' });
      const m = await r.json();
      const d = (m.derivatives || []).find((x) => String(x.outputType).toLowerCase() === type);
      const st = d?.status || (type === 'svf' ? m.status : 'pending');
      if (st === 'success') return { m, d };
      if (st === 'failed' || st === 'timeout') {
        const msg = walk(d || m).flatMap((x) => x.messages || []).map((x) => x.message).filter(Boolean)[0];
        throw new ApsError(`Autodesk не смог прочитать файл${msg ? `: ${msg}` : ''}.`, 0);
      }
      progress?.(String(d?.progress || m.progress || ''));
      if (now() - t0 > limitMs) throw new ApsError('Autodesk слишком долго обрабатывает файл. Попробуйте позже — результат может быть уже готов.', 0);
      await sleep(Math.min(10000, 2000 + i * 1000));
    }
  }
  async function download(t, urn, derUrn) {
    const r = await call('GET', `/modelderivative/v2/designdata/${urn}/manifest/${encodeURIComponent(derUrn)}/signedcookies`, { token: t, what: 'ссылка на результат' });
    const j = await r.json();
    const cookies = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')].filter(Boolean)).map((c) => c.split(';')[0]).join('; ');
    const f = await call('GET', j.url, { headers: cookies ? { Cookie: cookies } : {}, what: 'скачивание результата' });
    return Buffer.from(await f.arrayBuffer());
  }

  // name — имя файла, data — Buffer. Возвращает [{name, data}] (OBJ, MTL, картинки материалов).
  async function convert(keys, name, data, progress = () => {}) {
    const ext = extOf(name);
    if (ext === 'rfa') throw new ApsError('Семейства Revit (RFA) служба Autodesk не преобразует. Скачайте вещь в FBX, OBJ, GLB, 3DS, IFC или GSM — или в RVT/DWG/SKP, их можно преобразовать здесь.', 0);
    if (!CONVERTIBLE.includes(ext)) throw new ApsError(`Формат .${ext} не преобразуется онлайн.`, 0);
    progress('Вход в Autodesk…');
    const t = await token(keys);
    const bucket = bucketFor(keys.id), key = safeKey(name);
    await ensureBucket(t, bucket);
    progress(`Отправляю файл (${(data.length / 1048576).toFixed(1)} МБ)…`);
    const objectId = await upload(t, bucket, key, data);
    const urn = b64url(objectId);
    try {
      progress('Autodesk читает файл…');
      await job(t, urn, { type: 'svf', views: ['3d'] });
      await waitFor(t, urn, 'svf', (p) => progress(`Autodesk читает файл… ${p}`), 20 * 60000);
      const meta = await (await call('GET', `/modelderivative/v2/designdata/${urn}/metadata`, { token: t, what: 'виды модели' })).json();
      const view = (meta.data?.metadata || []).find((x) => x.role === '3d');
      if (!view) throw new ApsError('В файле нет 3D-вида (только 2D-чертёж). Для мебели нужен 3D-файл.', 0);
      progress('Получаю форму (OBJ)…');
      await job(t, urn, { type: 'obj', advanced: { modelGuid: view.guid, objectIds: [-1], unit: 'millimeter' } });
      const { d } = await waitFor(t, urn, 'obj', (p) => progress(`Получаю форму… ${p}`), 20 * 60000);
      const files = walk(d).filter((x) => x.urn && /\.(obj|mtl|png|jpe?g)$/i.test(x.urn) && (x.type === 'resource' || !x.children));
      if (!files.some((x) => /\.obj$/i.test(x.urn))) throw new ApsError('Autodesk не выдал OBJ для этого файла.', 0);
      const out = [];
      for (const f of files) {
        progress(`Скачиваю ${out.length + 1} из ${files.length}…`);
        out.push({ name: decodeURIComponent(f.urn.split('/').pop()), data: await download(t, urn, f.urn) });
      }
      return out;
    } finally {
      // убрать за собой: исходный файл и результаты у Autodesk
      await call('DELETE', `/modelderivative/v2/designdata/${urn}/manifest`, { token: t, ok: [200, 202, 204, 404], what: 'удаление' }).catch(() => {});
      await call('DELETE', `/oss/v2/buckets/${bucket}/objects/${encodeURIComponent(key)}`, { token: t, ok: [200, 204, 404], what: 'удаление' }).catch(() => {});
    }
  }
  return { convert, check, token };
}

module.exports = { createAps, ApsError, CONVERTIBLE, bucketFor, b64url, HOST };
