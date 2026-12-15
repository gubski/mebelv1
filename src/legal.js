// Правовые документы и согласие при первом запуске.
// Тексты — в src/legal/*.md (русский и английский отдельно, переводчик интерфейса их не трогает).
// Согласие хранится на этом устройстве: localStorage «mebel3d.consent» = {v, at}. Новая версия документов (LEGAL.version) —
// окно согласия покажется снова.
import { lang } from './i18n.js';
import { mdToHtml } from './md.js';
import termsRu from './legal/terms.ru.md';
import termsEn from './legal/terms.en.md';
import privacyRu from './legal/privacy.ru.md';
import privacyEn from './legal/privacy.en.md';
import storageRu from './legal/storage.ru.md';
import storageEn from './legal/storage.en.md';
import aiRu from './legal/ai.ru.md';
import aiEn from './legal/ai.en.md';
import thirdRu from './legal/third.ru.md';
import thirdEn from './legal/third.en.md';
import LIC from 'virtual:licenses';

// Заполнит владелец программы: кто отвечает, как связаться, право какой страны. Пустое — нейтральная формулировка.
export const LEGAL = { version: 3, date: '15.12.2026', owner: '', contact: '', country: '' };

const KEY = 'mebel3d.consent';
export const DOCS = [
  { id: 'terms', title: 'Пользовательское соглашение', ru: termsRu, en: termsEn },
  { id: 'privacy', title: 'Политика конфиденциальности', ru: privacyRu, en: privacyEn },
  { id: 'storage', title: 'Cookie и локальное хранение', ru: storageRu, en: storageEn },
  { id: 'ai', title: 'Условия ИИ-помощника', ru: aiRu, en: aiEn },
  { id: 'third', title: 'Сторонние компоненты и товарные знаки', ru: thirdRu, en: thirdEn },
];

const vars = () => {
  const en = lang === 'en';
  return {
    VERSION: String(LEGAL.version), DATE: LEGAL.date,
    OWNER: LEGAL.owner || (en ? 'the rights holder of «Мебель 3D»' : 'правообладатель программы «Мебель 3D»'),
    CONTACT: LEGAL.contact || (en ? 'the project page https://github.com/gubski/mebelv1/issues' : 'страница проекта https://github.com/gubski/mebelv1/issues'),
    COUNTRY: LEGAL.country || (en ? "the rights holder's country" : 'страны правообладателя'),
  };
};
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function docHtml(id) {
  const d = DOCS.find((x) => x.id === id) || DOCS[0];
  let h = mdToHtml(lang === 'en' ? d.en : d.ru, vars());
  if (id === 'third') {
    h += LIC.map((l) => `<details class="lg-lic"><summary><b>${escH(l.name)}</b> ${escH(l.version)} — ${escH(l.license)}</summary><p><a href="${escH(l.url)}" target="_blank" rel="noopener">${escH(l.url)}</a></p><pre>${escH(l.text)}</pre></details>`).join('');
  }
  return h;
}

export function consent() {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && c.v >= LEGAL.version ? c : null; } catch (e) { return null; }
}
export function revokeConsent() { try { localStorage.removeItem(KEY); } catch (e) { /* нет хранилища */ } }

let layer = null;
const close = () => { layer?.remove(); layer = null; };
// Окно документов: вкладки слева, текст справа. Поверх всего, в том числе окна согласия.
export function openLegal(id = 'terms') {
  const v = document.createElement('div');
  v.className = 'lg-view';
  const draw = (cur) => {
    v.innerHTML = `<div class="lg-box" role="dialog" aria-modal="true" aria-label="Правовая информация">
      <div class="lg-side"><h2>Правовая информация</h2>${DOCS.map((d) => `<button data-lg="${d.id}" aria-pressed="${d.id === cur}">${d.title}</button>`).join('')}
        <button class="lg-close" data-lg-close>Закрыть</button></div>
      <article class="lg-doc">${docHtml(cur)}</article></div>`;
    v.querySelector('.lg-doc').scrollTop = 0;
  };
  v.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === v || b?.dataset.lgClose !== undefined && b) { v.remove(); return; }
    if (b?.dataset.lg) draw(b.dataset.lg);
  });
  const esc = (e) => { if (e.key === 'Escape') { v.remove(); document.removeEventListener('keydown', esc, true); e.stopPropagation(); } };
  document.addEventListener('keydown', esc, true);
  draw(id);
  document.body.appendChild(v);
}

// Окно согласия при первом запуске (и после новой версии документов). Без согласия работать нельзя.
export function ensureConsent({ onLang, onDone } = {}) {
  if (consent()) { onDone?.(); return; }
  close();
  layer = document.createElement('div');
  layer.className = 'lg-consent';
  const desk = !!window.desktop?.isDesktop;
  const main = () => {
    layer.innerHTML = `<div class="lg-card" role="dialog" aria-modal="true" aria-labelledby="lg-t">
      <div class="lg-top"><h2 id="lg-t">Перед началом работы</h2><button class="lg-lang" data-lg-lang>${lang === 'en' ? 'Русский' : 'English'}</button></div>
      <ul class="lg-sum">
        <li>Программа работает на вашем компьютере. Учётная запись не нужна.</li>
        <li>Мы не собираем ваши данные: нет cookie, рекламы, аналитики и отслеживания.</li>
        <li>Проекты и настройки хранятся только у вас — и в вашем Google Диске, если вы включите синхронизацию.</li>
        <li>ИИ-помощник выключен. Если вы его включите, данные проекта будут отправляться в Anthropic — по вашему ключу и только после того, как вы увидите, что именно уходит.</li>
        <li>Расчёты и проверки — помощь, а не гарантия: перед производством проверяйте размеры.</li>
      </ul>
      <p class="lg-docs">Документы: ${DOCS.map((d) => `<button class="lnk" data-lg-doc="${d.id}">${d.title}</button>`).join(' · ')}</p>
      <label class="lg-ok"><input type="checkbox" data-lg-chk> Я прочитал(а) и принимаю Пользовательское соглашение и Политику конфиденциальности</label>
      <div class="lg-btns"><button class="ghost" data-lg-no>Не принимаю</button><button class="pri" data-lg-yes disabled>Принять и продолжить</button></div>
      <p class="lg-ver">Версия документов ${LEGAL.version} · ${LEGAL.date}</p></div>`;
  };
  const declined = () => {
    layer.innerHTML = `<div class="lg-card" role="dialog" aria-modal="true"><h2>Условия не приняты</h2>
      <p>Без согласия с Пользовательским соглашением и Политикой конфиденциальности пользоваться программой нельзя. Ваши файлы не тронуты.</p>
      <div class="lg-btns">${desk ? '<button class="ghost" data-lg-quit>Закрыть программу</button>' : ''}<button class="pri" data-lg-back>Вернуться к условиям</button></div></div>`;
  };
  layer.addEventListener('change', (e) => { if (e.target.dataset.lgChk !== undefined) layer.querySelector('[data-lg-yes]').disabled = !e.target.checked; });
  layer.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.lgDoc) openLegal(d.lgDoc);
    if (d.lgLang !== undefined) { const chk = layer.querySelector('[data-lg-chk]')?.checked; onLang?.(); main(); if (chk) { layer.querySelector('[data-lg-chk]').checked = true; layer.querySelector('[data-lg-yes]').disabled = false; } }
    if (d.lgNo !== undefined) declined();
    if (d.lgBack !== undefined) main();
    if (d.lgQuit !== undefined) window.close();
    if (d.lgYes !== undefined) {
      try { localStorage.setItem(KEY, JSON.stringify({ v: LEGAL.version, at: new Date().toISOString() })); } catch (err) { /* нет хранилища — спросим в следующий раз */ }
      close(); onDone?.();
    }
  });
  main();
  document.body.appendChild(layer);
}
