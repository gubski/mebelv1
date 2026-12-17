import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOTS, RECIPES, FORMATS, timeline, stateAt, frameCount } from '../src/anim.js';

const keys = { doors: ['d0', 'd1', 'd2'], drawers: ['w0', 'w1'] };

test('видео: расписание сцен, длина и кадры', () => {
  const tl = timeline(RECIPES.reel.shots, keys);
  assert.equal(tl.total, RECIPES.reel.shots.reduce((a, k) => a + SHOTS[k].dur, 0));
  assert.equal(frameCount(tl, 30), tl.total * 30);
  for (const f of Object.values(FORMATS)) assert.ok(f.w % 2 === 0 && f.h % 2 === 0, 'чётные размеры для H.264');
  // без дверей и ящиков такие сцены пропускаются, в помещении нет «сборки»
  assert.deepEqual(timeline(['doors', 'drawers', 'orbit'], {}).shots.map((s) => s.k), ['orbit']);
  assert.deepEqual(timeline(['assemble', 'orbit'], keys, { room: true }).shots.map((s) => s.k), ['orbit']);
  assert.equal(timeline([{ k: 'orbit', dur: 3 }], keys).total, 3, 'своя длительность');
});

test('видео: двери открываются по очереди, «закрыть» закрывает, сборка сходится', () => {
  const tl = timeline(['assemble', 'doors', 'drawers', 'close', 'orbit'], keys, { drift: false });
  const [as, dr, dw, cl, or] = tl.shots;
  assert.equal(stateAt(tl, 0).explode, 1, 'в начале детали разлетелись');
  assert.equal(stateAt(tl, as.t0 + as.dur).explode, 0, 'собрано');
  const mid = stateAt(tl, dr.t0 + dr.dur * 0.3).open;
  assert.ok((mid.d0 || 0) > (mid.d2 || 0), 'левая дверь раньше правой');
  const end = stateAt(tl, dw.t0 + dw.dur);
  for (const k of [...keys.doors, ...keys.drawers]) assert.equal(end.open[k], 1, `${k} открыт`);
  const shut = stateAt(tl, cl.t0 + cl.dur);
  for (const k of Object.keys(shut.open)) assert.equal(shut.open[k], 0, `${k} закрыт`);
  assert.ok(Math.abs(stateAt(tl, or.t0 + or.dur).az - Math.PI * 2) < 1e-9, 'полный облёт');
  assert.equal(stateAt(tl, or.t0).az, 0, 'до облёта камера на месте');
});

test('видео: наезд и покачивание камеры', () => {
  const tl = timeline(['push', 'orbit'], keys);
  assert.ok(stateAt(tl, tl.shots[0].dur).dist < 0.8);
  assert.ok(stateAt(tl, tl.total).dist < 0.8, 'наезд сохраняется');
  assert.ok(stateAt(tl, 0).az < 0 && stateAt(tl, tl.total).az > Math.PI * 2, 'лёгкое покачивание поверх облёта');
});
