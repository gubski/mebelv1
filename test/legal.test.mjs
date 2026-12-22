// Правовые документы: есть на двух языках, одинаковые разделы, все подстановки заполняются, разметка работает.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mdToHtml } from '../src/md.js';

const DIR = new URL('../src/legal/', import.meta.url);
const IDS = ['terms', 'privacy', 'storage', 'ai', 'third'];
const V = { VERSION: '1', DATE: '15.12.2026', OWNER: 'X', CONTACT: 'c@example.com', COUNTRY: 'Y' };

test('документы: русский и английский, одинаковое число разделов, без пустых подстановок', () => {
  for (const id of IDS) {
    const ru = fs.readFileSync(new URL(`${id}.ru.md`, DIR), 'utf8'), en = fs.readFileSync(new URL(`${id}.en.md`, DIR), 'utf8');
    const h2 = (t) => t.split('\n').filter((l) => /^##\s/.test(l)).length;
    assert.equal(h2(ru), h2(en), `${id}: разделы`);
    for (const t of [ru, en]) {
      const html = mdToHtml(t, V);
      assert.ok(!/\{\{\w+\}\}/.test(html), `${id}: подстановки`);
      assert.ok(html.startsWith('<h1>'));
    }
    assert.ok(!/[а-яё]/i.test(en.replace(/«Мебель 3D»/g, '')), `${id}: английский без русских слов`);
  }
});

test('разметка: списки, таблица, жирный, ссылки, экранирование', () => {
  const h = mdToHtml('# T\n\ntext **b** <x> https://a.b/c.\n\n- a\n- b\n\n1. one\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  assert.ok(h.includes('<b>b</b>') && h.includes('&lt;x&gt;') && h.includes('<a href="https://a.b/c"') && h.includes('</a>.'));
  assert.ok(h.includes('<ul><li>a</li><li>b</li></ul>') && h.includes('<ol><li>one</li></ol>'));
  assert.ok(h.includes('<th>A</th>') && h.includes('<td>2</td>') && !h.includes('---'));
});
