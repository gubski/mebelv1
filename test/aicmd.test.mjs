// Строка команд + ИИ: схема ответа, когда отправлять в ИИ, применение действий к изделию.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CMD_SCHEMA, wantsAi, applyOps } from '../src/aicmd.js';
import { CMD_SYSTEM, cmdRequest } from '../src/ai.js';
import { parseCommand } from '../src/commands.js';
import { newProduct, PRODUCTS } from '../src/model.js';
import { solve } from '../src/layout.js';
import { build } from '../src/rules.js';

function strict(s, path = '') {
  if (s.type === 'object') {
    assert.equal(s.additionalProperties, false, path);
    assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort(), path);
    for (const [k, v] of Object.entries(s.properties)) strict(v, `${path}.${k}`);
  }
  if (s.type === 'array') strict(s.items, `${path}[]`);
}
const op = (o) => ({ op: '', si: 0, W: 0, H: 0, D: 0, w: 0, leaves: 0, value: '', key: '', comps: [], ...o });
const comp = (o) => ({ h: 400, fill: 'none', drawers: 0, front: 'door', adj: 0, acc: '', ...o });
const fresh = () => { const m = newProduct('wardrobe', { W: 1600, H: 2400, D: 600 }); solve(m); return m; };

test('схема ответа строгая, указания знают каталог', () => {
  strict(CMD_SCHEMA);
  assert.match(CMD_SYSTEM, /hallway|wardrobe \(/);
  assert.match(CMD_SYSTEM, /shaker \(/);
  assert.match(CMD_SYSTEM, /blum/);
  const m = fresh(), r = cmdRequest('сделай поуже', m, build(m), { sel: 'Полка 2 (s0-shelf1)', history: [{ q: 'шире', a: 'Сделал шире.' }] });
  assert.match(r, /Просьба: сделай поуже/);
  assert.match(r, /Выбрано: Полка 2/);
  assert.match(r, /Предыдущие просьбы/);
  m.name = 'Шкаф для Ивановых'; assert.doesNotMatch(cmdRequest('x', m, build(m)), /Ивановых/); // название проекта не уходит
  assert.doesNotMatch(r, /Детали \(/); // без списка деталей — короче запрос
});

test('когда отправлять в ИИ', () => {
  assert.equal(wantsAi('ширина 2000', parseCommand('ширина 2000')), false);
  assert.equal(wantsAi('сделай мне шкаф для прихожей', parseCommand('сделай мне шкаф для прихожей')), true);
  const t = 'шире на 100 и добавь ящики внизу';
  assert.ok(parseCommand(t)); // правила что-то узнали…
  assert.equal(wantsAi(t, parseCommand(t)), true); // …но просьб несколько — пусть разберёт ИИ
  assert.equal(wantsAi('полку выше', parseCommand('полку выше')), true);
});

test('действия меняют изделие, плохие — пропускаются', () => {
  let m = fresh();
  const n0 = m.sections.length;
  const r = applyOps(m, [
    op({ op: 'size', W: 2000 }),
    op({ op: 'add-section', si: 99, value: 'drawers' }),
    op({ op: 'section', si: 0, w: 700, comps: [comp({ h: 500, fill: 'drawers', drawers: 3, front: 'drawer' }), comp({ h: 1700, fill: 'rail', acc: 'trousers' }), comp({ adj: 2 })] }),
    op({ op: 'rule', key: 'base', value: 'legs' }),
    op({ op: 'rule', key: 'hwSys', value: 'blum' }),
    op({ op: 'rule', key: 'plinth', value: '9999' }),
    op({ op: 'rule', key: 'top', value: 'countertop' }),
    op({ op: 'rule', key: 'sheetL', value: '1' }),
    op({ op: 'decor', key: 'front', value: 'Орех' }),
    op({ op: 'decor', key: 'body', value: '#AABBCC' }),
    op({ op: 'style', key: 'front', value: 'shaker' }),
    op({ op: 'style', key: 'handle', value: 'nope' }),
    op({ op: 'del-section', si: 42 }),
    op({ op: 'view', value: 'front' }),
  ]);
  m = r.m;
  assert.equal(m.W, 2000);
  assert.equal(m.sections.length, n0 + 1);
  assert.equal(m.sections.at(-1).preset, 'drawers');
  assert.equal(m.sections[0].w, 700); assert.equal(m.sections[0].fixed, true);
  assert.equal(m.sections[0].comps[0].drawers, 3);
  assert.deepEqual(m.sections[0].comps[1].acc, ['trousers']);
  assert.equal(m.sections[0].comps[2].adj, 2);
  assert.equal(m.rules.base, 'legs'); assert.equal(m.rules.hwSys, 'blum');
  assert.equal(m.rules.top, 'countertop');
  assert.equal(m.rules.plinth, 300); // ограничено
  assert.equal(m.decor.front, 'walnut'); assert.equal(m.decor.body, '#aabbcc');
  assert.equal(m.style.front, 'shaker');
  assert.equal(r.skipped.length, 3); // sheetL, ручка nope, секция 43
  assert.deepEqual(r.ui, [{ t: 'view', v: 'front' }]);
  solve(m); assert.ok(build(m).parts.length > 20);
});

test('другое изделие из каталога, цвета сохраняются', () => {
  const m = fresh(); m.decor.front = 'walnut'; m.pid = 'p1';
  const r = applyOps(m, [op({ op: 'product', value: 'chest', W: 1200 }), op({ op: 'product', value: 'free' })]);
  assert.equal(r.m.kind, 'chest'); assert.equal(r.m.W, 1200); assert.equal(r.m.H, PRODUCTS.chest.H);
  assert.equal(r.m.decor.front, 'walnut'); assert.equal(r.m.pid, 'p1');
  assert.equal(r.skipped.length, 1);
  solve(r.m); assert.ok(build(r.m).parts.length);
  // у стола нет секций
  const t = newProduct('dining');
  assert.equal(applyOps(t, [op({ op: 'add-section' })]).skipped.length, 1);
});
