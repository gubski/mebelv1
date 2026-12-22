// Жесты планшета: касания и щипок
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tapKind, pinch, manyFingers } from '../src/touch.js';

test('касание двумя пальцами — отмена, тремя — возврат; один палец, долгое и со сдвигом — ничего', () => {
  assert.equal(tapKind({ max: 2, far: 3, ms: 150 }), 'undo'); assert.equal(tapKind({ max: 3, far: 5, ms: 200 }), 'redo');
  for (const q of [{ max: 1, far: 0, ms: 80 }, { max: 2, far: 40, ms: 150 }, { max: 2, far: 2, ms: 700 }, { max: 4, far: 0, ms: 100 }]) assert.equal(tapKind(q), null);
});
test('щипок: масштаб и сдвиг середины', () => {
  const q = pinch([[0, 0], [100, 0]], [[0, 10], [200, 10]]); assert.deepEqual([q.k, q.at, q.dx, q.dy], [2, [100, 10], 50, 10]);
  assert.equal(pinch([[5, 5], [5, 5]], [[0, 0], [50, 0]]).k, 50); assert.equal(manyFingers({ pointerType: 'mouse' }), false);
});
