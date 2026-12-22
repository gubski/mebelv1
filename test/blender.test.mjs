import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { unzipSync, strFromU8 } from 'fflate';
import { BLENDER_Q, blenderJob, blenderZip, jobName } from '../src/blenderjob.js';

const require = createRequire(import.meta.url);
const bl = require('../desktop/blender.cjs');
const PY = readFileSync(new URL('../src/blender/render.py', import.meta.url), 'utf8');

test('Blender: задание и архив', () => {
  const j = blenderJob({ w: 1081, h: 1919, fps: 30, q: 'best', info: { light: 'day' }, name: 'Шкаф_2026' });
  assert.deepEqual([j.w, j.h], [1082, 1920], 'чётные размеры');
  assert.equal(j.samples, BLENDER_Q.best[1]);
  assert.equal(j.preview, null);
  assert.equal(j.engine, 'cycles');
  assert.equal(j.draft, false);
  const f = blenderJob({ w: 1080, h: 1920, fps: 24, q: 'fast', info: {}, name: 'x' });
  assert.equal(f.engine, 'eevee', 'быстрое качество — движок EEVEE');
  assert.equal(blenderJob({ w: 2, h: 2, fps: 24, q: '??', info: {}, name: 'x' }).engine, 'eevee', 'по умолчанию быстро');
  assert.match(PY, /use_persistent_data = True/, 'сцена остаётся загруженной между кадрами');
  assert.match(PY, /BLENDER_EEVEE_NEXT/);
  assert.equal(jobName('Шкаф 30605977', new Date(2026, 11, 17, 9, 5)), 'Шкаф_30605977_2026-12-17_09-05');
  const z = unzipSync(blenderZip(new Uint8Array([1, 2, 3]).buffer, j, { py: PY, readme: 'r' }));
  assert.deepEqual(Object.keys(z).sort(), ['README.txt', 'job.json', 'render.py', 'scene.glb']);
  assert.equal(JSON.parse(strFromU8(z['job.json'])).samples, j.samples);
  assert.equal(strFromU8(z['render.py']), PY);
});

test('Blender: сценарий только латиницей и с метками хода работы', () => {
  assert.ok(/^[\x00-\x7f]*$/.test(PY), 'без кириллицы — запускается в любой системе');
  for (const k of ["log('FRAME'", "log('DONE'", "print('MEBEL'", 'import_scene.gltf', "'FFMPEG'", "'H264'", 'media_type']) assert.ok(PY.includes(k), k);
});

test('Blender: поиск, версия, строки хода работы', () => {
  const ls = (d) => ({ 'C:\\Program Files\\Blender Foundation': ['Blender 4.2', 'Blender 5.0', 'Blender 3.6'], '/Applications': ['Blender.app', 'Safari.app'] }[d] || []);
  const win = bl.candidates('win32', { ProgramFiles: 'C:\\Program Files' }, ls);
  assert.equal(win[0], 'C:\\Program Files\\Blender Foundation\\Blender 5.0\\blender.exe', 'новее первой');
  assert.deepEqual(bl.candidates('darwin', { HOME: '/Users/a' }, ls), ['/Applications/Blender.app/Contents/MacOS/Blender']);
  assert.equal(bl.exeOf('/Applications/Blender.app', 'darwin'), '/Applications/Blender.app/Contents/MacOS/Blender');
  assert.equal(bl.parseVersion('Blender 4.2.1 LTS\n\tbuild date'), '4.2.1');
  assert.ok(bl.okVersion('3.6.0') && bl.okVersion('5.3.1') && !bl.okVersion('3.4') && !bl.okVersion(null));
  assert.deepEqual(bl.parseLine('MEBEL FRAME 12 660'), { frame: 12, total: 660 });
  assert.deepEqual(bl.parseLine('MEBEL DONE /a/b c.mp4'), { done: '/a/b c.mp4' });
  assert.deepEqual(bl.parseLine('MEBEL DEVICE OPTIX RTX 4070'), { device: 'OPTIX RTX 4070' });
  assert.equal(bl.parseLine('Fra:1 Mem:12M'), null);
});
