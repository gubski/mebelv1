// Окно «Шкаф по вопросам»: четыре коротких шага, справа сразу видно, что получается. Расчёт — wizard.js.
import { NEEDS, WIZ0, wizardCabinet } from './wizard.js';
import { frontSvg } from './thumb.js';
import { DECORS, FRONT_STYLES } from './model.js';
import { frontIcon } from './styleui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const STEPS = ['Место', 'Что хранить', 'Двери', 'Вид'];
const COLORS = ['white', 'beige', 'sonoma', 'craft', 'walnut', 'wenge', 'grey', 'black', 'sage', 'navy', 'powder'].filter((k) => DECORS[k]);
const LIM = { W: [400, 6000], H: [600, 3000], D: [250, 900] };

export function createWizard({ openModal, closeModal, modal, onCreate, onCatalog }) {
  let a, step, r;
  const seg = (k, o) => `<div class="wz-seg" role="radiogroup">${Object.entries(o).map(([v, [n, s]]) => `<button type="button" role="radio" aria-checked="${String(a[k]) === v}" data-wz="set" data-k="${k}" data-v="${v}"><b>${n}</b><small>${s}</small></button>`).join('')}</div>`;
  const num = (k, l, v, ph = '') => `<label>${l}<input type="number" inputmode="numeric" data-wzn="${k}" value="${v || ''}" placeholder="${ph}"></label>`;
  const sizes = () => (a.place === 'niche'
    ? `<p class="cap">Ширина ниши, мм</p><div class="wz-3">${['Вверху', 'Посередине', 'Внизу'].map((l, i) => num(`niche.w.${i}`, l, a.niche.w[i], '1800')).join('')}</div>
       <p class="cap">Высота ниши, мм</p><div class="wz-3">${['Слева', 'Посередине', 'Справа'].map((l, i) => num(`niche.h.${i}`, l, a.niche.h[i], '2500')).join('')}</div><div class="wz-3">${num('D', 'Глубина шкафа, мм', a.D)}</div>
       <p class="hint">Ниши почти всегда неровные: замерьте в трёх местах. Шкаф будет меньше самого узкого места и пройдёт под потолком при подъёме.</p>`
    : `<div class="wz-3">${num('W', 'Ширина, мм', a.W)}${num('H', 'Высота, мм', a.H)}${num('D', 'Глубина, мм', a.D)}</div>`);
  const pages = [
    () => `${seg('place', { wall: ['У стены', 'размер выбираете сами'], niche: ['В нише', 'между двумя стенами'] })}${sizes()}`,
    () => `<div class="wz-need">${Object.entries(NEEDS).map(([k, q]) => `<div><span><b>${q.name}</b><small>${q.hint}</small></span><span class="wz-st"><button type="button" data-wz="dec" data-k="${k}" aria-label="Меньше" ${a.need[k] ? '' : 'disabled'}>−</button><output>${a.need[k]}</output><button type="button" data-wz="inc" data-k="${k}" aria-label="Больше" ${a.need[k] < q.max ? '' : 'disabled'}>+</button></span></div>`).join('')}</div>
      <label class="ck"><input type="checkbox" data-wzc="top" ${a.top ? 'checked' : ''}><span>Антресоль наверху для чемоданов и коробок</span></label>`,
    () => `${seg('doors', { hinged: ['Распашные', 'видно всё сразу'], slide: ['Купе', 'не нужно место перед шкафом'], none: ['Без дверей', 'открытый'] })}
      ${a.doors === 'hinged' ? `<label class="ck"><input type="checkbox" data-wzc="drawersIn" ${a.drawersIn ? 'checked' : ''}><span>Ящики спрятать за дверями</span></label><label class="ck"><input type="checkbox" data-wzc="mirror" ${a.mirror ? 'checked' : ''}><span>Зеркало на первой двери</span></label>` : ''}${a.doors === 'slide' ? '<p class="hint">Ящики будут за дверями. Программа сама расставит их так, чтобы двери не мешали.</p>' : ''}`,
    () => `${['body', 'front'].map((k) => (k === 'front' && a.doors === 'none' ? '' : `<p class="cap">${k === 'body' ? 'Корпус' : 'Фасады'}</p><div class="wz-col">${COLORS.map((c) => `<button type="button" data-wz="set" data-k="${k}" data-v="${c}" aria-pressed="${a[k] === c}" title="${esc(DECORS[c].name)}"><i style="background:${DECORS[c].color}"></i><span>${esc(DECORS[c].name)}</span></button>`).join('')}</div>`)).join('')}
      ${a.doors === 'hinged' ? `<p class="cap">Рисунок фасада</p><div class="wz-col wz-fr">${['flat', 'shaker', 'slim', 'fluted', 'glass'].map((k) => `<button type="button" data-wz="set" data-k="style" data-v="${k}" aria-pressed="${(a.style || 'flat') === k}">${frontIcon(k)}<span>${FRONT_STYLES[k].name}</span></button>`).join('')}</div>` : ''}<p class="hint">Любой другой цвет, материал и ручки — потом в «Конструкторе».</p>`,
  ];
  const side = () => {
    if (!r) return '<p class="hint">Проверьте размеры.</p>';
    const { m, built } = r, inn = built.parts.filter((p) => p.group !== 'Фасады' || p.name === 'Фасад ящика'), S = 260, lost = Object.entries(r.left);
    return `<div class="wz-pics" style="--tf:${DECORS[a.front]?.color};--tc:${DECORS[a.body]?.color};--ts:#6b655c">${a.doors === 'none' ? '' : `<figure>${frontSvg(built.parts, m.W, m.H, { size: S, tight: true })}<figcaption>Снаружи</figcaption></figure>`}<figure>${frontSvg(inn, m.W, m.H, { size: S, tight: true, rails: built.extras.filter((e) => e.type === 'rail') })}<figcaption>Внутри</figcaption></figure></div>
      <p class="wz-dim">${n1(m.W)} × ${n1(m.H)} × ${n1(m.D)} мм</p>
      ${lost.length ? `<div class="wz-warn"><p>Не поместилось: ${lost.map(([k, n]) => `${NEEDS[k].name.toLowerCase()} — ${n}`).join(', ')}.</p>${r.needW && a.place !== 'niche' ? `<button type="button" data-wz="wide">Сделать ширину ${r.needW} мм</button>` : ''}</div>` : ''}
      ${r.slim ? '<div class="wz-warn"><p>Для купе нужно от 1000 мм ширины — двери сделаны распашными.</p></div>' : ''}
      ${r.issues.slice(0, 2).map((x) => `<div class="wz-warn"><p>${esc(x.text)}</p></div>`).join('')}`;
  };
  const calc = () => { try { r = Object.entries(LIM).every(([k, [lo, hi]]) => a[k] >= lo && a[k] <= hi) ? wizardCabinet(a) : null; if (r && (r.m.W < 400 || r.m.H < 600)) r = null; } catch (e) { console.error(e); r = null; } };
  function draw() {
    calc();
    openModal('Шкаф по вопросам', `<div class="wz"><div class="wz-l"><div class="wz-steps">${STEPS.map((s, i) => `<button type="button" data-wz="step" data-v="${i}" aria-current="${i === step}">${i + 1}. ${s}</button>`).join('')}</div><div class="wz-p">${pages[step]()}</div>
      <div class="row2 wz-nav">${step ? '<button type="button" data-wz="back">Назад</button>' : '<button type="button" data-wz="cat">Другая мебель…</button>'}${step < 3 ? '<button type="button" class="pri" data-wz="next">Дальше</button>' : ''}<button type="button" class="${step < 3 ? '' : 'pri'}" data-wz="ok" ${r ? '' : 'disabled'}>Создать</button></div></div><div class="wz-r">${side()}</div></div>`);
    const box = modal.querySelector('.wz'); modal.querySelector('.box').classList.add('wide');
    box.onclick = (e) => {
      const b = e.target.closest('[data-wz]'); if (!b) return;
      const { wz, k, v } = b.dataset;
      if (wz === 'set') { a[k] = v; if (k === 'doors' && v === 'hinged') a.drawersIn = false; }
      if (wz === 'inc') a.need[k]++; if (wz === 'dec') a.need[k]--;
      if (wz === 'step') step = +v; if (wz === 'next') step++; if (wz === 'back') step--;
      if (wz === 'wide') a.W = r.needW;
      if (wz === 'cat') { onCatalog(); return; }
      if (wz === 'ok') { closeModal(); onCreate(r.m); return; }
      draw(); const f = modal.querySelector(`[data-wz="${wz}"]${k ? `[data-k="${k}"]` : ''}${v ? `[data-v="${v}"]` : ''}`); (f && !f.disabled ? f : modal.querySelector('.wz .pri'))?.focus();
    };
    const redraw = () => { calc(); box.querySelector('.wz-r').innerHTML = side(); box.querySelector('[data-wz=ok]').disabled = !r; };
    box.oninput = (e) => { const p = e.target.dataset.wzn; if (!p) return; const q = p.split('.'), v = Math.max(0, parseFloat(e.target.value) || 0); if (q.length === 1) a[p] = v; else a.niche[q[1]][+q[2]] = v; redraw(); };
    box.onchange = (e) => { const c = e.target.dataset.wzc; if (c) { a[c] = e.target.checked; redraw(); } };
  }
  return { open() { a = JSON.parse(JSON.stringify(WIZ0)); step = 0; draw(); } };
}
