// Синхронизация через облачную папку (desktop/syncfs.cjs): поиск Google Диска, перенос без потерь,
// «открыт на другом компьютере», двойники и конфликт записи. Временные папки, без Electron.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../desktop/syncfs.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mebel-sync-'));
const put = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data)); };

test('облачные папки: Google Диск на Mac (CloudStorage), Dropbox; вид по пути', () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, 'Library/CloudStorage/GoogleDrive-anna@example.com/Мой диск'), { recursive: true });
  fs.mkdirSync(path.join(home, 'Dropbox'));
  const c = S.findClouds({ home, platform: 'darwin', env: {} });
  assert.equal(c[0].kind, 'gdrive');
  assert.ok(c[0].label.includes('anna@example.com') && c[0].path.endsWith('Мой диск'));
  assert.ok(c.some((x) => x.kind === 'dropbox'));
  assert.equal(S.cloudKind(path.join(c[0].path, 'Мебель 3D')), 'gdrive');
  assert.equal(S.cloudKind('G:\\My Drive\\Мебель 3D'), 'gdrive');
  assert.equal(S.cloudKind('/Users/a/Library/Mobile Documents/com~apple~CloudDocs/Мебель 3D'), 'icloud');
  assert.equal(S.cloudKind('/Users/a/Documents/Мебель 3D'), null);
});

test('перенос: проекты и библиотека копируются, тот же проект — остаётся свежий, старое не трогается', () => {
  const a = tmp(), b = tmp();
  put(path.join(a, 'Проекты/Шкаф.mebel.json'), { pid: 'p1', name: 'Шкаф', saved: 200, rules: {} });
  put(path.join(a, 'Проекты/Кухня.mebel.json'), { pid: 'p2', name: 'Кухня', saved: 100, rules: {} });
  put(path.join(a, 'Библиотека/Стол/info.json'), { id: 'L1', name: 'Стол' });
  put(path.join(a, 'Библиотека/Стол/table.obj'), 'v 0 0 0');
  // в новой папке уже есть: тот же «Шкаф» старее, другая «Кухня» с тем же именем файла, та же запись библиотеки
  put(path.join(b, 'Проекты/Шкаф.mebel.json'), { pid: 'p1', name: 'Шкаф', saved: 150, rules: {} });
  put(path.join(b, 'Проекты/Кухня.mebel.json'), { pid: 'pX', name: 'Кухня', saved: 999, rules: {} });
  put(path.join(b, 'Библиотека/Стол/info.json'), { id: 'L1', name: 'Стол' });
  const r = S.copyInto({ fromProj: path.join(a, 'Проекты'), fromLib: path.join(a, 'Библиотека'), toHome: b });
  assert.deepEqual(r, { proj: 2, lib: 0, same: 1 });
  const read = (f) => JSON.parse(fs.readFileSync(path.join(b, 'Проекты', f), 'utf8'));
  assert.equal(read('Шкаф.mebel.json').saved, 200, 'свежий заменил старый');
  assert.equal(read('Кухня.mebel.json').pid, 'pX', 'чужая «Кухня» не затёрта');
  assert.equal(read('Кухня (2).mebel.json').pid, 'p2');
  assert.ok(fs.existsSync(path.join(a, 'Проекты/Шкаф.mebel.json')), 'старая папка цела');
});

test('«открыт на другом компьютере»: свои отметки не видны, старые — устаревают', () => {
  const r = tmp(), me = { id: 'A', name: 'Mac' }, anna = { id: 'B', name: 'Anna-PC' };
  S.presenceSet(r, 'p1', anna, 1000);
  S.presenceSet(r, 'p2', me, 1000);
  assert.deepEqual(S.presenceOthers(r, 'A', 1000 + 60e3), { p1: anna });
  assert.deepEqual(S.presenceOthers(r, 'A', 1000 + S.FRESH + 1), {});
  S.presenceClear(r, 'p1', 'A'); // чужую отметку не снимаем
  assert.deepEqual(S.presenceOthers(r, 'A', 2000), { p1: anna });
  S.presenceClear(r, 'p2', 'A');
  assert.equal(fs.readdirSync(path.join(r, '.open')).length, 1);
});

test('двойники от Google Диска и конфликт записи', () => {
  const l = S.markDuplicates([{ pid: 'p1', file: 'Шкаф.mebel.json', saved: 5 }, { pid: 'p1', file: 'Шкаф (1).mebel.json', saved: 9 }, { pid: 'p2', file: 'x', saved: 1 }]);
  assert.equal(l[1].pid, 'p1', 'свежий остаётся основным');
  assert.ok(l[0].dup && l[0].pid === 'p1#Шкаф.mebel.json');
  assert.ok(!l[2].dup);
  const disk = { saved: 500, by: { id: 'B' } };
  assert.equal(S.isConflict(disk, 400, 'A'), true, 'чужая более новая запись');
  assert.equal(S.isConflict(disk, 500, 'A'), false, 'та же версия');
  assert.equal(S.isConflict({ saved: 500, by: { id: 'A' } }, 400, 'A'), false, 'своя');
  assert.equal(S.isConflict(disk, null, 'A'), false, 'без проверки');
});
