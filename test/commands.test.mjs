import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, findDecor } from '../src/commands.js';
import { DECORS } from '../src/model.js';

test('команды: размеры', () => {
  assert.deepEqual(parseCommand('ширина 2000'), { t: 'dim', k: 'W', v: 2000, rel: 0 });
  assert.deepEqual(parseCommand('Высота: 2400'), { t: 'dim', k: 'H', v: 2400, rel: 0 });
  assert.deepEqual(parseCommand('depth 600'), { t: 'dim', k: 'D', v: 600, rel: 0 });
  assert.deepEqual(parseCommand('2000 x 2400 x 600'), { t: 'size', W: 2000, H: 2400, D: 600 });
  assert.deepEqual(parseCommand('1800 на 2100 на 450'), { t: 'size', W: 1800, H: 2100, D: 450 });
  assert.deepEqual(parseCommand('шире на 100'), { t: 'dim', k: 'W', v: 100, rel: 1 });
  assert.deepEqual(parseCommand('ниже на 50'), { t: 'dim', k: 'H', v: -50, rel: 1 });
});
test('команды: полки, секции, двери, вид', () => {
  assert.deepEqual(parseCommand('подними полку 2 на 64 мм'), { t: 'shelf', si: 0, ci: 1, dy: 64 });
  assert.deepEqual(parseCommand('опусти полку 3 в секции 2 на 32'), { t: 'shelf', si: 1, ci: 2, dy: -32 });
  assert.deepEqual(parseCommand('полку выше', { shelf: { si: 1, ci: 0 } }), { t: 'shelf', si: 1, ci: 0, dy: 32 });
  assert.equal(parseCommand('полку выше').t, 'help');
  assert.deepEqual(parseCommand('shelf 1 up by 96'), { t: 'shelf', si: 0, ci: 0, dy: 96 });
  assert.deepEqual(parseCommand('добавь секцию'), { t: 'add-sec' });
  assert.deepEqual(parseCommand('убери секцию 2'), { t: 'del-sec', si: 1 });
  assert.deepEqual(parseCommand('открой двери'), { t: 'open', on: true });
  assert.deepEqual(parseCommand('закрой'), { t: 'open', on: false });
  assert.deepEqual(parseCommand('двери купе'), { t: 'doors', v: 'slide' });
  assert.deepEqual(parseCommand('вид спереди'), { t: 'view', v: 'front' });
  assert.deepEqual(parseCommand('вид 3D'), { t: 'view', v: 'iso' });
  assert.deepEqual(parseCommand('отменить'), { t: 'undo' });
  assert.equal(parseCommand('что-то непонятное 7'), null);
  assert.equal(parseCommand(''), null);
});
test('команды: цвет', () => {
  assert.deepEqual(parseCommand('корпус белый'), { t: 'color', who: 'body', q: 'белый' });
  assert.deepEqual(parseCommand('фасады дуб'), { t: 'color', who: 'front', q: 'дуб' });
  assert.deepEqual(parseCommand('покрась всё в графит'), { t: 'color', who: 'all', q: 'графит' });
  assert.equal(findDecor('белый', DECORS), 'white');
  assert.ok(findDecor('дуб', DECORS));
  assert.equal(findDecor('H1180', DECORS), 'H1180');
  assert.equal(findDecor('zzzz', DECORS), null);
});
test('команды: английские примеры тоже понимаются', () => {
  assert.deepEqual(parseCommand('width 2000'), { t: 'dim', k: 'W', v: 2000, rel: 0 });
  assert.deepEqual(parseCommand('wider by 100'), { t: 'dim', k: 'W', v: 100, rel: 1 });
  assert.deepEqual(parseCommand('raise shelf 2 by 64'), { t: 'shelf', si: 0, ci: 1, dy: 64 });
  assert.deepEqual(parseCommand('lower shelf 3 in section 2'), { t: 'shelf', si: 1, ci: 2, dy: -32 });
  assert.deepEqual(parseCommand('add section'), { t: 'add-sec' });
  assert.deepEqual(parseCommand('remove section 2'), { t: 'del-sec', si: 1 });
  assert.deepEqual(parseCommand('open doors'), { t: 'open', on: true });
  assert.deepEqual(parseCommand('close doors'), { t: 'open', on: false });
  assert.deepEqual(parseCommand('sliding doors'), { t: 'doors', v: 'slide' });
  assert.deepEqual(parseCommand('hinged doors'), { t: 'doors', v: 'hinged' });
  assert.deepEqual(parseCommand('front view'), { t: 'view', v: 'front' });
  assert.deepEqual(parseCommand('top view'), { t: 'view', v: 'top' });
  assert.deepEqual(parseCommand('body white'), { t: 'color', who: 'body', q: 'white' });
  assert.deepEqual(parseCommand('fronts oak'), { t: 'color', who: 'front', q: 'oak' });
  assert.equal(findDecor('white', DECORS, (d) => [d.name === 'Белый' ? 'White' : '']), 'white');
});
