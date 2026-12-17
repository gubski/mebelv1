import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { tr } from '../src/i18n.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const CY = /[А-Яа-яЁё]/;

// Все русские строки интерфейса: литералы и куски шаблонов в src/*.js, текст и подсказки в index.html.
function uiStrings() {
  const out = new Map();
  const add = (s, f) => { s = s.replace(/\s+/g, ' ').trim(); if (CY.test(s) && !out.has(s)) out.set(s, f); };
  const segs = (s, f) => {
    for (const m of s.matchAll(/[\w-]+="([^"]*)("|$)/g)) add(m[1], f);
    for (const m of s.matchAll(/^([^"<>]*)"/g)) add(m[1], f);
    s = s.replace(/[\w-]+="[^"]*("|$)/g, ' ').replace(/^[^"<>]*"/, ' ');
    s.split(/<[^>]*>|<[^>]*$|^[^<]*?>|&[a-z]+;|&#\d+;/).forEach((x) => add(x, f));
  };
  for (const f of fs.readdirSync(SRC)) {
    if (f === 'lang-en.js' || f === 'i18n.js' || !path.extname(f)) continue; // папки (src/legal — документы на двух языках) пропускаем
    const t = fs.readFileSync(path.join(SRC, f), 'utf8');
    if (f.endsWith('.html')) { segs(t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''), f); continue; }
    if (!f.endsWith('.js')) continue;
    if (t.startsWith('// i18n: prompts')) continue; // тексты запросов к ИИ — не интерфейс
    walk.full(acorn.parse(t, { ecmaVersion: 'latest', sourceType: 'module' }), (n) => {
      if (n.type === 'Literal' && typeof n.value === 'string') segs(n.value, f);
      if (n.type === 'Property' && n.key.type === 'Literal' && typeof n.key.value === 'string') segs(n.key.value, f);
      if (n.type === 'TemplateElement') segs(n.value.cooked ?? n.value.raw, f);
    });
  }
  return out;
}

// Окончания, которые программа приклеивает к словам, регулярные выражения и имена папок на диске.
const SKIP = new Set(['а', 'ов', 'ях', 'створк', 'Русский', '\\s*мм', '\\s*[\\/*×xх]\\s*\\d+']);

test('every Russian UI string has an English translation', () => {
  const miss = [];
  for (const [s, f] of uiStrings()) {
    if (SKIP.has(s) || /^Мебель 3D$/.test(s) || /Мебель 3D\//.test(s)) continue; // имена папок на диске
    const t = tr(s, true);
    if (CY.test(t.replace(/Мебель 3D/g, ''))) miss.push(`${f}: ${s} → ${t}`);
  }
  assert.deepEqual(miss, [], `Add these to src/lang-en.js:\n${miss.join('\n')}`);
});

test('composed strings are translated piece by piece', () => {
  assert.equal(tr('Секция 2', true), 'Section 2');
  assert.equal(tr('Удалить проект «Шкаф»?', true), 'Delete project «Wardrobe»?'.replace('Wardrobe', tr('Шкаф', true)));
  assert.equal(tr('  Готово ', true), '  Done ');
  assert.equal(tr('Направляющая купе верхняя', true), 'Top sliding track');
  assert.equal(tr('1200 × 600 мм', true), '1200 × 600 mm');
  // настоящие пути к папке программы не трогаем
  assert.equal(tr('/Users/a/Documents/Мебель 3D/Проекты', true), '/Users/a/Documents/Мебель 3D/Проекты');
  // без английского языка строки не меняются
  assert.equal(tr('Готово'), 'Готово');
});
