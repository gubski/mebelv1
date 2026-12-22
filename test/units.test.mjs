// Единицы на экране: показ, ввод с дробями и выражениями, тексты, команды
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uNum, uLen, fromU, uText, cmdToMm, cmdShow } from '../src/units.js';
import { parseCommand, CMD_EX } from '../src/commands.js';
import { ROOM_EX, parseRoomCommand } from '../src/roomcmd.js';

test('показ: см, дюймы, дроби до 1/16', () => {
  assert.equal(uNum(1800, 'cm'), '180'); assert.equal(uNum(597.5, 'cm'), '59,75'); assert.equal(uNum(1800, 'in'), '70,87');
  assert.equal(uNum(1800, 'fr'), '70 7/8'); assert.equal(uNum(18, 'fr'), '11/16'); assert.equal(uNum(304.8, 'fr'), '12'); assert.equal(uNum(0.4, 'fr'), '0,016'); assert.equal(uNum(0, 'fr'), '0');
  assert.equal(uLen(600, 'cm'), '60 см'); assert.equal(uLen(600, 'in'), '23,62″');
});
test('ввод: своя и чужая единица, дроби, футы, выражения', () => {
  const E = [['180', 'cm', 1800], ['59,75 см', 'cm', 597.5], ['18 мм', 'cm', 18], ['1,2 м', 'cm', 1200], ['180+20', 'cm', 2000], ['60*2', 'cm', 1200], ['120/2', 'cm', 600], ['(180-20)/2', 'cm', 800],
    ['70 7/8', 'fr', 1800.225], ['7/8', 'in', 22.225], ['70.87″', 'in', 1800.098], ["5'10\"", 'in', 1778], ["6'", 'in', 1828.8], ['12"', 'cm', 304.8], ['100 mm', 'in', 100], ['-5', 'cm', -50], ['10/2', 'in', 127]];
  for (const [t, u, mm] of E) assert.ok(Math.abs(+fromU(t, u) - mm) < 0.01, `${t} ${u} → ${fromU(t, u)}, ждали ${mm}`);
  assert.equal(fromU('+5', 'cm'), '+50'); assert.equal(fromU('', 'cm'), ''); assert.equal(fromU('абв', 'cm'), 'абв'); assert.equal(fromU('sideHeight - 2 * t', 'cm'), 'sideHeight - 2 * t');
});
test('туда и обратно: число на экране даёт размер не дальше шага показа', () => {
  for (const u of ['cm', 'in', 'fr']) for (const mm of [16, 18, 320, 563.5, 597, 720, 1800, 2694]) assert.ok(Math.abs(+fromU(uLen(mm, u), u) - mm) <= { cm: 0.051, in: 0.13, fr: 0.8 }[u], `${mm} ${u}: ${uLen(mm, u)}`);
});
test('тексты: размеры меняются, мелкие мм, площадь, коды и счёт — нет', () => {
  const T = (s) => uText(s, 'cm');
  assert.equal(T('1800 × 2400 × 600'), '180 × 240 × 60 см'); assert.equal(T('447 × 1634 × 18 мм'), '44,7 × 163,4 × 1,8 см'); assert.equal(T('от 200 до 3000 мм'), 'от 20 до 300 см');
  assert.equal(T('ЛДСП 18 мм'), 'ЛДСП 18 мм'); assert.equal(T('24,4 м²'), '24,4 м²'); assert.equal(T('Дверь × 4'), 'Дверь × 4'); assert.equal(T('H1180 ST37'), 'H1180 ST37'); assert.equal(T('Деталей: 56'), 'Деталей: 56');
  assert.equal(T(T('Ниша 1810 мм')), 'Ниша 181 см'); assert.equal(uText('1800 mm', 'in'), '70,87″'); assert.equal(uText('1800 мм', 'mm'), '1800 мм');
});
test('команды: числа без единицы — в выбранных единицах, номера и количества целы', () => {
  assert.deepEqual(parseCommand(cmdToMm('ширина 180', 'cm')), { t: 'dim', k: 'W', v: 1800, rel: 0 });
  assert.deepEqual(parseCommand(cmdToMm('180 x 240 x 60', 'cm')), { t: 'size', W: 1800, H: 2400, D: 600 });
  assert.deepEqual(parseCommand(cmdToMm('подними полку 2 на 6,4', 'cm')), { t: 'shelf', si: 0, ci: 1, dy: 64 });
  assert.deepEqual(parseCommand(cmdToMm('width 2000 mm', 'in')), { t: 'dim', k: 'W', v: 2000, rel: 0 });
  assert.equal(cmdToMm('ширина 180 см', 'mm'), 'ширина 1800'); assert.equal(cmdToMm('фасады H1180', 'cm'), 'фасады H1180'); assert.equal(cmdToMm('поставь шкаф 3-дверный', 'cm'), 'поставь шкаф 3-дверный'); assert.equal(cmdToMm('поверни на 90 градусов', 'cm'), 'поверни на 90 градусов');
  for (const t of CMD_EX) assert.equal(cmdToMm(t, 'mm'), t);
  // примеры, показанные в других единицах, означают то же самое
  for (const u of ['cm', 'in']) for (const [L, P] of [[CMD_EX, parseCommand], [ROOM_EX, parseRoomCommand]]) for (const t of L) {
    const a = P(t), b = P(cmdToMm(cmdShow(t, u), u)); const near = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 1 : x && typeof x === 'object' ? Object.keys(x).every((k) => near(x[k], y?.[k])) : x === y);
    assert.ok(near(a, b), `${t} → ${cmdShow(t, u)}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`);
  }
});
