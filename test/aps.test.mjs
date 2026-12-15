// Онлайн-преобразование через Autodesk: весь обмен на поддельном сервере (настоящий в тестах недоступен).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createAps, b64url, bucketFor } = require('../desktop/aps.cjs');

function fakeAutodesk({ failSvf = false, no3d = false } = {}) {
  const log = [];
  let svfPolls = 0, objPolls = 0, objJob = false;
  const res = (status, body, headers = {}) => ({
    status, headers: { get: (k) => headers[k.toLowerCase()] || null, getSetCookie: () => headers['set-cookie'] || [] },
    json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => (typeof body === 'string' ? new TextEncoder().encode(body).buffer : new ArrayBuffer(0)),
  });
  const fetch = async (url, o = {}) => {
    const u = new URL(url), p = u.pathname, m = o.method || 'GET';
    log.push(`${m} ${u.host === 's3.example' ? 'S3' : p}`);
    if (p === '/authentication/v2/token') {
      assert.match(o.headers.Authorization, /^Basic /);
      return o.headers.Authorization === `Basic ${Buffer.from('ID:SECRET').toString('base64')}` ? res(200, { access_token: 'T', expires_in: 3599 }) : res(401, { error: 'invalid_client' });
    }
    if (u.host === 'developer.api.autodesk.com') assert.equal(o.headers.Authorization, 'Bearer T');
    if (p === '/oss/v2/buckets' && m === 'POST') return res(409, { reason: 'exists' });
    if (p.endsWith('/signeds3upload') && m === 'GET') return res(200, { uploadKey: 'UK', urls: ['https://s3.example/put1'] });
    if (u.host === 's3.example') return res(200, '');
    if (p.endsWith('/signeds3upload') && m === 'POST') { assert.equal(JSON.parse(o.body).uploadKey, 'UK'); return res(200, { objectId: 'urn:adsk.objects:os.object:b/chair.skp' }); }
    if (p === '/modelderivative/v2/designdata/job') {
      const j = JSON.parse(o.body);
      assert.equal(j.input.urn, b64url('urn:adsk.objects:os.object:b/chair.skp'));
      if (j.output.formats[0].type === 'obj') { objJob = true; assert.deepEqual(j.output.formats[0].advanced.objectIds, [-1]); assert.equal(j.output.formats[0].advanced.modelGuid, 'G3D'); }
      return res(200, { result: 'created' });
    }
    if (p.endsWith('/manifest') && m === 'GET') {
      const svf = { outputType: 'svf', status: failSvf ? 'failed' : svfPolls++ < 1 ? 'inprogress' : 'success', progress: '50% complete', messages: failSvf ? [{ message: 'Unrecoverable' }] : [] };
      const ders = [svf];
      if (objJob) ders.push({ outputType: 'obj', status: objPolls++ < 1 ? 'inprogress' : 'success', children: [
        { type: 'resource', role: 'obj', urn: 'urn:adsk.viewing:fs.file:X/output/geometry/abc.obj' },
        { type: 'resource', role: 'obj', urn: 'urn:adsk.viewing:fs.file:X/output/geometry/abc.mtl' }] });
      return res(200, { status: svf.status, derivatives: ders });
    }
    if (p.endsWith('/metadata')) return res(200, { data: { metadata: no3d ? [{ role: '2d', guid: 'G2' }] : [{ role: '2d', guid: 'G2' }, { role: '3d', guid: 'G3D' }] } });
    if (p.endsWith('/signedcookies')) return res(200, { url: `https://cdn.example/${p.includes('.mtl') ? 'f.mtl' : 'f.obj'}` }, { 'set-cookie': ['CloudFront-Policy=a; Path=/', 'CloudFront-Signature=b', 'CloudFront-Key-Pair-Id=c'] });
    if (u.host === 'cdn.example') { assert.equal(o.headers.Cookie, 'CloudFront-Policy=a; CloudFront-Signature=b; CloudFront-Key-Pair-Id=c'); return res(200, p.endsWith('.obj') ? 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' : 'newmtl m\n'); }
    if (m === 'DELETE') return res(200, {});
    return res(404, { p });
  };
  return { fetch, log };
}
const keys = { id: 'ID', secret: 'SECRET' };
const opts = (f) => ({ fetch: f.fetch, sleep: async () => {} });

test('SketchUp file goes through Autodesk and comes back as OBJ + MTL; files removed afterwards', async () => {
  const f = fakeAutodesk(), steps = [];
  const out = await createAps(opts(f)).convert(keys, 'Стул.skp', Buffer.from('skp bytes'), (t) => steps.push(t));
  assert.deepEqual(out.map((x) => x.name), ['abc.obj', 'abc.mtl']);
  assert.match(out[0].data.toString(), /^v 0 0 0/);
  assert.ok(f.log.includes('PUT S3'));
  assert.ok(f.log.filter((x) => x.startsWith('DELETE')).length === 2, 'source and results deleted');
  assert.ok(steps.some((s) => /Отправляю/.test(s)));
});
test('clear messages: bad keys, RFA, failed translation, 2D-only drawing', async () => {
  await assert.rejects(createAps(opts(fakeAutodesk())).check({ id: 'x', secret: 'y' }), /не принял ключи/);
  await assert.rejects(createAps(opts(fakeAutodesk())).convert(keys, 'chair.rfa', Buffer.from('x')), /RFA/);
  await assert.rejects(createAps(opts(fakeAutodesk({ failSvf: true }))).convert(keys, 'a.dwg', Buffer.from('x')), /Unrecoverable/);
  await assert.rejects(createAps(opts(fakeAutodesk({ no3d: true }))).convert(keys, 'a.dwg', Buffer.from('x')), /3D-вида/);
});
test('bucket name is stable per key and valid for OSS', () => {
  assert.equal(bucketFor('ABC'), bucketFor('abc'));
  assert.match(bucketFor('ABC'), /^[-_.a-z0-9]{3,128}$/);
});
