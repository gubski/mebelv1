// Памятка «Как управлять 3D»: показывается при первом запуске, потом — по кнопке «?».
import { readNav, saveNav } from './nav3d.js';

const I = {
  drag: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 3.5V10H7"/><path d="M3.5 9.5L1.5 12l2 2.5M20.5 9.5l2 2.5-2 2.5"/>',
  pan: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 3.5V10h5"/><path d="M2.5 12h2M19.5 12h2"/>',
  wheel: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 7v3.5M21 8v8M19 10l2-2 2 2M19 14l2 2 2-2"/>',
  click: '<path d="M6 3.5l12 7.2-5.3 1.2 3.2 6.1-2.4 1.3-3.2-6.2L6 17z"/>',
  dbl: '<path d="M5 20.5V3.5h9v17"/><path d="M14 4.5l5 2v14l-5-1"/><path d="M11 12v1.5"/>',
  move: '<path d="M12 3v18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3"/>',
  pad: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M9.5 9.5v3M14.5 9.5v3"/>',
};
const touchRows = (room) => [
  ['drag', 'Повернуть вид', 'ведите одним пальцем'],
  ['pad', 'Сдвинуть и приблизить', 'двумя пальцами'],
  ['click', 'Выбрать', room ? 'касание' : 'касание; долгое — выбрать ещё одну деталь'],
  room ? ['move', 'Переставить', 'сначала выберите, потом тяните'] : ['move', 'Изменить', 'тяните ручки со стрелками, касание числа — ввод'],
  ['dbl', 'Открыть дверь или ящик', 'двойное касание'],
  ['pan', 'Отменить и вернуть', 'касание двумя и тремя пальцами'],
];
const rows = (pad, room) => (document.body.classList.contains('touch') ? touchRows(room) : [
  ['drag', 'Повернуть вид', 'тяните по любому месту'],
  pad ? ['pad', 'Сдвинуть вид', 'двигайте двумя пальцами'] : ['pan', 'Сдвинуть вид', 'тяните правой кнопкой'],
  pad ? ['pad', 'Ближе и дальше', 'щипок двумя пальцами'] : ['wheel', 'Ближе и дальше', 'крутите колесо'],
  ['click', 'Выбрать', 'один щелчок: подсвечено то, что выберется'],
  room ? ['move', 'Переставить', 'сначала выберите, потом тяните'] : ['move', 'Изменить', 'тяните ручки со стрелками, щелчок по числу — ввод'],
  ['dbl', 'Открыть дверь или ящик', 'двойной щелчок'],
]);

export function createNavHelp(host, { room = false } = {}) {
  const el = document.createElement('section'); el.className = 'nav-help no-pres'; el.setAttribute('aria-label', 'Как управлять 3D'); el.hidden = true; host.appendChild(el);
  const draw = () => {
    const pad = readNav().dev === 'pad';
    el.innerHTML = `<header><b>Как управлять</b><div class="seg" role="group" aria-label="Чем вы управляете"><button type="button" data-nh="mouse" aria-pressed="${!pad}">Мышь</button><button type="button" data-nh="pad" aria-pressed="${pad}">Тачпад</button></div></header>
      <ul>${rows(pad, room).map(([k, a, b]) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg><span><b>${a}</b><small>${b}</small></span></li>`).join('')}</ul>
      <button type="button" class="nh-keys" data-act="keys">Горячие клавиши (F1)</button>
      <button type="button" class="primary" data-nh="ok">Понятно</button>`;
  };
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-nh]')?.dataset.nh; if (!a) return;
    if (a === 'ok') { saveNav({ seen: 1 }); el.hidden = true; } else saveNav({ dev: a });
  });
  addEventListener('mebel-nav', () => { if (readNav().seen && !el.dataset.forced) el.hidden = true; if (!el.hidden) draw(); });
  return { el, first() { if (!readNav().seen) { draw(); el.hidden = false; } }, toggle() { el.hidden = !el.hidden; if (el.hidden) { delete el.dataset.forced; saveNav({ seen: 1 }); } else { el.dataset.forced = 1; draw(); } } };
}
