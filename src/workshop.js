// Вкладка «Мастерская»: карта раскроя, чертежи с размерами, присадка, этикетки, комната, фасады и ручки.
// Ничего не меняет в изделии, кроме раздела «Фасады и ручки» (m.style) и размеров комнаты (m.room).

import { styleHtml } from './styleui.js';
import { cutList } from './rules.js';
import { nestGroups } from './nesting.js';
import { code128Svg } from './barcode.js';
import { panelSvg, panelLegend, variantsOf } from './partdraw.js';
import { assemblySvg, assemblySteps } from './assembly.js';
import { drillMap, holeCount, holeName } from './drill.js';
import { MAT_NAMES, matName, download } from './export.js';
import { extent, autoCut, sectionSvg, assemblySheets } from './sheet.js';
import { loadPrices } from './prices.js';
import { trText } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = Math.round;
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
const SECTIONS = { cut: 'Раскрой', draw: 'Чертежи', drill: 'Присадка', asm: 'Схема сборки', labels: 'Этикетки', room: 'Комната', style: 'Фасады и ручки' };

// в «Мастерской» всего помещения — только то, что имеет смысл для набора модулей
const ROOM_SECTIONS = ['cut', 'drill', 'labels'];
export function createWorkshop(host, { get, commit, goto3d, setScope = () => {}, setRule = (k, v) => commit((m) => { m.rules[k] = v; }) }) {
  const st = { sec: 'cut', asmK: 0.35, cutLines: true, drawView: 'sheet', drawFronts: true, drillRow: 0, cut: {}, nums: true };
  host.innerHTML = `<nav class="ws-nav" role="tablist"><span class="ws-scope seg" hidden><button data-wsscope="item">Модуль</button><button data-wsscope="room">Всё помещение</button></span>${Object.entries(SECTIONS).map(([k, v]) => `<button role="tab" data-ws="${k}">${v}</button>`).join('')}
    <button class="ws-print" data-wsa="print" title="Напечатать или сохранить в PDF текущий раздел">Печать / PDF</button></nav><div class="ws-body"></div>`;
  const body = host.querySelector('.ws-body');

  function render() {
    const g = get();
    const sc = host.querySelector('.ws-scope');
    sc.hidden = !g.hasRoom;
    sc.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.wsscope === 'room') === !!g.room)));
    host.querySelectorAll('[data-ws]').forEach((b) => { b.hidden = !!g.room && !ROOM_SECTIONS.includes(b.dataset.ws); });
    if (g.room && !ROOM_SECTIONS.includes(st.sec)) st.sec = 'cut';
    host.querySelectorAll('[data-ws]').forEach((b) => b.setAttribute('aria-selected', b.dataset.ws === st.sec));
    const { m, built } = g;
    const r = { cut: renderCut, draw: renderDraw, drill: renderDrill, asm: renderAsm, labels: renderLabels, room: renderRoom, style: renderStyle }[st.sec];
    body.innerHTML = r(m, built);
    body.dataset.sec = st.sec;
  }

  // ---------- 1. Раскрой ----------
  function renderCut(m, built) {
    const groups = nestGroups(built.parts, m.rules);
    const total = groups.reduce((a, g) => a + g.sheets.length, 0);
    const kerf = m.rules.kerf ?? 4, trim = m.rules.trim ?? 10, offMin = m.rules.offMin ?? 200;
    const saw = m.rules.cutMode !== 'cnc';
    const offs = groups.reduce((a, g) => a + g.sheets.reduce((b, sh) => b + sh.offcuts.length, 0), 0);
    const cuts = groups.reduce((a, g) => a + g.sheets.reduce((b, sh) => b + sh.cuts.length, 0), 0);
    return `<div class="ws-head"><h2>Карта раскроя</h2>
      <div class="ws-set">
        <label title="Форматно-раскроечный станок режет только насквозь, от края до края. ЧПУ вырезает детали фрезой — раскладка плотнее, но пилой её не распилить">Станок<select data-wsm="cutMode">
          <option value="saw" ${saw ? 'selected' : ''}>Форматно-раскроечный</option>
          <option value="cnc" ${saw ? '' : 'selected'}>ЧПУ (фрезер)</option></select></label>
        <label>Лист, длина<input type="number" min="1000" max="4000" data-wsr="sheetL" value="${m.rules.sheetL}"></label>
        <label>ширина<input type="number" min="600" max="2500" data-wsr="sheetW" value="${m.rules.sheetW}"></label>
        <label title="Ширина пропила пилы">Пропил<input type="number" min="0" max="10" step="0.1" data-wsr="kerf" value="${kerf}"></label>
        <label title="Сколько обрезается с каждого края листа (заводская кромка неровная)">Обрезка края<input type="number" min="0" max="50" data-wsr="trim" value="${trim}"></label>
        <label title="Кусок меньше этого по любой стороне — в отходы">Мин. остаток<input type="number" min="50" max="1000" step="10" data-wsr="offMin" value="${offMin}"></label>
      </div>
      <label class="tog" title="Дерево, шлифованный металл и фото-текстуры лежат по волокнам всегда. Однотонные детали можно поворачивать — раскладка плотнее"><input type="checkbox" data-wsm="grainAll" ${m.rules.grainAll ? 'checked' : ''}> Не поворачивать и однотонные детали</label>
      ${saw ? `<label class="tog"><input type="checkbox" data-wsk="cutLines" ${st.cutLines ? 'checked' : ''}> Показывать резы и их номера на листах</label>` : ''}
      <p class="hint">Всего листов: <b>${total}</b>. Деловых остатков: <b>${offs}</b> (заштрихованы на листах, размеры — под листом).${saw ? ` Резов: <b>${cuts}</b>, все сквозные — раскладку можно пилить на форматно-раскроечном станке. Порядок резов — под каждым листом.` : ' Раскладка для ЧПУ: детали стоят плотнее, но не все резы сквозные — пилой такой лист не распилить.'}</p></div>
      ${groups.map((g) => `<section class="ws-group">
        <h3>${esc(matName(g))} ${g.T} мм · ${esc(g.decorName)} — ${g.sheets.length} ${g.sheets.length === 1 ? 'лист' : g.sheets.length < 5 ? 'листа' : 'листов'}</h3>
        ${g.unplaced.length ? `<p class="ws-bad">Больше листа ${g.size[0]} × ${g.size[1]} (с обрезкой краёв): ${g.unplaced.map((u) => `${esc(u.part.name)} ${R(u.L)}×${R(u.W)}`).join(', ')}. Закажите такую деталь из плиты большего формата, сделайте её составной или уменьшите размер.</p>` : ''}
        <div class="sheets${saw ? ' saw' : ''}">${g.sheets.map((sh, i) => sheetSvg(sh, g, i, m, saw)).join('')}</div></section>`).join('')}`;
  }
  function sheetSvg(sh, g, i, m, saw) {
    const [L, W] = g.size, trim = m.rules.trim ?? 10;
    const lines = saw && st.cutLines && sh.cuts.length;
    return `<figure class="sheet"><svg viewBox="-20 -20 ${L + 40} ${W + 40}" role="img" aria-label="Лист ${i + 1}">
      <rect x="0" y="0" width="${L}" height="${W}" class="sh-bg"/>
      ${sh.placed.map((p) => {
        const big = p.w > 260 && p.h > 110, fs = Math.min(60, p.h / 3.2, p.w / 7);
        return `<g><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${esc(p.item.part.color)}" class="sh-part"/>
        ${big ? `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle">${p.item.n}. ${esc(p.item.part.name)}</text>
        <text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 + fs * 1.15}" font-size="${fs * 0.8}" text-anchor="middle" dominant-baseline="middle" class="sz">${R(p.item.across ? p.item.W : p.item.L)} × ${R(p.item.across ? p.item.L : p.item.W)}${p.rot || p.item.across ? ' ↻' : ''}</text>` : p.w > 60 && p.h > 40 ? `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" font-size="${Math.min(40, p.h / 2, p.w / 2.5)}" text-anchor="middle" dominant-baseline="middle">${p.item.n}</text>` : ''}</g>`;
      }).join('')}
      ${sh.offcuts.map((o) => `<g class="sh-off"><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"/>${o.w > 240 && o.h > 90 ? `<text x="${o.x + o.w / 2}" y="${o.y + o.h / 2}" font-size="${Math.min(56, o.h / 3, o.w / 8)}" text-anchor="middle" dominant-baseline="middle">${o.w} × ${o.h}</text>` : ''}</g>`).join('')}
      ${lines ? `${trim > 0 ? `<rect x="${trim}" y="${trim}" width="${L - 2 * trim}" height="${W - 2 * trim}" class="cut-trim"/>` : ''}${sh.cuts.map(cutMark).join('')}` : ''}</svg>
      <figcaption>Лист ${i + 1} · деталей ${sh.placed.length} · использовано ${R(sh.util * 100)}%${saw && sh.cuts.length ? ` · резов ${sh.cuts.length}, ступеней ${sh.stages}` : ''}${sh.offcuts.length ? `<br>Остатки: ${sh.offcuts.map((o) => `${Math.max(o.w, o.h)}×${Math.min(o.w, o.h)}`).join(', ')}` : ''}</figcaption>
      ${saw && sh.cuts.length ? cutTable(sh, trim, L, W) : ''}</figure>`;
  }
  // линия реза: первая ступень (полосы) толще; номер — в кружке у начала реза
  function cutMark(c) {
    const r = 44, dx = c.along ? r + 8 : 0, dy = c.along ? 0 : r + 8;
    return `<g class="cut s${Math.min(c.stage, 3)}"><line x1="${c.x1}" y1="${c.y1}" x2="${c.x2}" y2="${c.y2}"/>
      <circle cx="${c.x1 + dx}" cy="${c.y1 + dy}" r="${r}"/><text x="${c.x1 + dx}" y="${c.y1 + dy}" font-size="${c.n > 99 ? 38 : 50}" text-anchor="middle" dominant-baseline="central">${c.n}</text></g>`;
  }
  function cutTable(sh, trim, L, W) {
    const sz = (a) => `${n1(a[0])} × ${n1(a[1])}`;
    const piece = (c) => c.kind === 'part' ? `<b>${c.pn ?? ''}. ${esc(c.name)}</b>` : c.kind === 'strip' ? `полоса ${sz(c.piece)}` : c.kind === 'off' ? `остаток ${sz(c.piece)}` : 'отход';
    return `<details class="cuts"><summary>Порядок резов (${sh.cuts.length})</summary>
      ${trim > 0 ? `<p class="hint">Сначала обрежьте края листа по ${n1(trim)} мм: ${L} × ${W} → ${L - 2 * trim} × ${W - 2 * trim}. Упор — размер отрезаемого куска от края, без пропила.</p>` : '<p class="hint">Упор — размер отрезаемого куска от края, без пропила.</p>'}
      <table class="cut-tbl"><thead><tr><th>№</th><th>Ступень</th><th>Рез</th><th>Упор, мм</th><th>Отрезаем</th><th>Остаётся</th></tr></thead><tbody>
      ${sh.cuts.map((c) => `<tr class="st${Math.min(c.stage, 3)}"><td>${c.n}</td><td>${c.stage}</td><td>${c.along ? 'вдоль листа' : 'поперёк листа'}${c.rest <= 0 ? ', подрезка' : ''}</td><td>${n1(c.size)}</td><td>${piece(c)}</td><td>${c.rest > 0 ? sz(c.left) : '—'}</td></tr>`).join('')}
      </tbody></table></details>`;
  }

  // ---------- 2. Чертежи ----------
  function renderDraw(m, built) {
    const views = { sheet: 'Сборочный чертёж', front: 'Вид спереди', side: 'Вид сбоку', top: 'Вид сверху', secV: 'Разрез сбоку', secH: 'Разрез сверху', parts: 'Детали' };
    if (st.drawView === 'parts') return renderPanels(m, built, views);
    const seg = `<div class="seg">${Object.entries(views).map(([k, v]) => `<button data-wsv="${k}" aria-pressed="${st.drawView === k}">${v}</button>`).join('')}</div>`;
    const save = '<span class="sp"></span><button data-wsa="d-svg">Скачать SVG</button><button data-wsa="d-png">Скачать PNG</button>';
    // место разреза — у каждого изделия своё; пока не выбрано, режем там, где видно больше всего деталей
    const c = (st.cut[m.pid || ''] ||= {}), pos = (k, ax) => { const [a, b] = extent(built.parts, ax); return Math.min(Math.floor(b) - 1, Math.max(Math.ceil(a) + 1, c[k] ?? autoCut(m, built, ax))); };
    if (st.drawView === 'sheet') {
      const S = assemblySheets(m, built, { cutX: pos('x', 0), cutY: pos('y', 1), firm: loadPrices().firm?.name || '' });
      return `<div class="ws-head"><h2>Сборочный чертёж</h2>${seg}${save}</div>${S.sheets.map((q) => `<div class="drawing a3">${q}</div>`).join('')}
        <p class="hint">Лист А3, масштаб 1:${String(S.scale).replace('.', ',')}. Номера деталей — как в раскрое и на этикетках. Для печати и PDF: «Печать», формат А3, альбомная.</p>`;
    }
    if (st.drawView === 'secV' || st.drawView === 'secH') {
      const [k, ax, t] = st.drawView === 'secV' ? ['x', 0, 'От левого края, мм'] : ['y', 1, 'От пола, мм'], [a, b] = extent(built.parts, ax), at = pos(k, ax);
      return `<div class="ws-head"><h2>${views[st.drawView]}</h2>${seg}${save}</div>
        <div class="cutpos"><label>${t}<input type="number" data-wscut="${k}" value="${at}" min="${Math.ceil(a)}" max="${Math.floor(b)}"></label><input type="range" data-wscut="${k}" value="${at}" min="${Math.ceil(a) + 1}" max="${Math.floor(b) - 1}" step="1" aria-label="${t}"><label class="tog"><input type="checkbox" data-wsk="nums" ${st.nums ? 'checked' : ''}> Номера деталей</label></div>
        <div class="drawing" data-secbox>${sectionSvg(m, built, { axis: ax, at, nums: st.nums })}</div>
        <p class="hint">Штриховка — деталь попала в разрез, без штриховки — видна за ним. Номера — как в раскрое.</p>`;
    }
    return `<div class="ws-head"><h2>Чертёж с размерами</h2>${seg}
      ${st.drawView === 'front' ? `<label class="tog"><input type="checkbox" data-wsk="drawFronts" ${st.drawFronts ? 'checked' : ''}> Показывать фасады (снимите, чтобы увидеть полки и отсеки)</label>` : ''}</div>
      <div class="drawing">${drawingSvg(m, built, st.drawView, st.drawFronts)}</div>
      <p class="hint">Размеры в миллиметрах. Цепочки: ширины секций сверху, высоты отсеков справа от каждой секции.</p>`;
  }

  // ---------- 3. Присадка ----------
  function renderDrill(m, built) {
    const holes = (get().drill || drillMap)(m, built);
    // одна позиция раскроя с разной присадкой (левый и правый бок) — отдельные строки: 5а, 5б
    const rows = cutList(built.parts).flatMap((row, i) => variantsOf(row, holes).map((v) => ({ row, h: v.h, v, pos: `${i + 1}${v.letter}` })));
    st.drillRow = Math.min(st.drillRow, rows.length - 1);
    const { row, h, v, pos } = rows[st.drillRow];
    const p = built.parts.find((x) => x.key === v.keys[0]);
    return `<div class="ws-head"><h2>Карта присадки</h2><p class="hint">Типовые правила: конфирмат Ø7 в пласти и Ø5×50 в торце, чашка петли Ø35×12 в 22,5 мм от края, планка петли и направляющие Ø5 по системе 32. Ручки — во вкладке «Фасады и ручки».</p></div>
      <div class="drill">
        <div class="drill-list"><table><thead><tr><th>Деталь</th><th>Шт</th><th>Отв.</th></tr></thead><tbody>${rows.map((x, i) => `<tr class="lnk ${i === st.drillRow ? 'cur' : ''}" data-wsr="${i}"><td>${x.pos}. ${esc(x.row.name)} <span class="hint">${R(x.row.L)}×${R(x.row.Wd)}</span></td><td>${x.v.keys.length}</td><td>${x.h.length || '—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="drill-main"><h3>${pos}. ${esc(row.name)} · ${n1(row.L)} × ${n1(row.Wd)} × ${row.T} мм · ${v.keys.length} шт</h3>
          ${panelSvg(p, h)}${p.mill?.length ? `<p class="hint">${esc(panelLegend(p, []).join('; '))}</p>` : ''}
          ${h.length ? `<table class="holes"><thead><tr><th>№</th><th>X</th><th>Y</th><th>Ø</th><th>Глубина</th><th>Сторона</th><th>Назначение</th></tr></thead><tbody>${h.map((x, i) => `<tr><td>${i + 1}</td><td>${n1(x.x)}</td><td>${n1(x.y)}</td><td>${x.len ? holeName(x) : x.d}</td><td>${typeof x.depth === 'number' ? x.depth : esc(x.depth)}</td><td>${esc(x.side || '')}</td><td>${esc(x.note)}</td></tr>`).join('')}</tbody></table>` : '<p class="hint">На этой детали отверстий нет.</p>'}
          <p class="hint">X — вдоль длины от левого края, Y — вдоль ширины от нижнего края (как на рисунке). Сплошной круг — в пласть, пунктир — с внутренней стороны фасада, оранжевый квадрат — в торец. «Правая/левая сторона» — как деталь стоит в шкафу, если смотреть спереди.</p></div></div>`;
  }
  // Чертежи всех деталей: по одному на вид детали и присадки, для печати
  function renderPanels(m, built, views) {
    const holes = (get().drill || drillMap)(m, built);
    const cards = cutList(built.parts).flatMap((r, i) => variantsOf(r, holes).map((v) => {
      const p = built.parts.find((x) => x.key === v.keys[0]), lg = panelLegend(p, v.h);
      return `<figure class="pcard"><figcaption><b>${i + 1}${v.letter}. ${esc(r.name)}</b><span>${v.keys.length} шт</span>
        <small>${n1(r.L)} × ${n1(r.Wd)} × ${r.T} мм${r.cutL !== r.L || r.cutWd !== r.Wd ? ` · пильный ${n1(r.cutL)} × ${n1(r.cutWd)}` : ''} · ${esc(matName(r))}, ${esc(r.decorName)}</small></figcaption>
        ${panelSvg(p, v.h, { numbers: false, k: 1.6 })}${lg.length ? `<ul>${lg.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</figure>`;
    }));
    return `<div class="ws-head"><h2>Чертежи деталей</h2>
      <div class="seg">${Object.entries(views).map(([k, v]) => `<button data-wsv="${k}" aria-pressed="${st.drawView === k}">${v}</button>`).join('')}</div>
      <p class="hint">Размеры отверстий и пазов — от левого и нижнего края. Красная линия — кромка от 1 мм, синяя — тонкая. Пунктир — обработка с другой стороны, оранжевое — отверстия в торец. Буква у номера: размеры одинаковые, а отверстия разные.</p></div>
      <div class="pcards">${cards.join('')}</div>`;
  }

  // ---------- 4. Этикетки ----------
  // ---------- Схема сборки ----------
  function renderAsm(m, built) {
    const rows = cutList(built.parts);
    return `<div class="ws-head"><h2>Схема сборки</h2>
      <label class="ws-k">Разлёт деталей <input type="range" min="0" max="0.8" step="0.05" value="${st.asmK}" data-wsasm="1"></label>
      <p class="hint">Номера — позиции из карты раскроя и этикеток.</p></div>
      <div class="as-wrap"><div class="as-fig">${assemblySvg(m, built, { explode: st.asmK })}</div>
      <div class="as-side"><h3>Порядок сборки</h3><ol class="as-steps">${assemblySteps(m, built).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <h3>Позиции</h3><table class="as-tab"><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${R(r.L)}×${R(r.Wd)}</td><td>${r.qty} шт</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  function renderLabels(m, built) {
    const rows = cutList(built.parts);
    let k = 0;
    const total = rows.reduce((a, r) => a + r.qty, 0);
    const holes = (get().drill || drillMap)(m, built);
    const labels = rows.flatMap((r, ri) => variantsOf(r, holes).flatMap((v) => v.keys.map(() => v.letter)).map((letter) => {
      k++;
      return `<div class="label"><div class="lt"><b>${k}</b><span>/${total}</span><span class="lp">${esc(m.name)}</span></div>
        <div class="ln">${esc(r.name)}</div>
        <div class="ls">${R(r.L)} × ${R(r.Wd)} × ${r.T}</div>${r.cutL !== r.L || r.cutWd !== r.Wd ? `<div class="lc">пильный ${n1(r.cutL)} × ${n1(r.cutWd)}</div>` : ''}
        <div class="lm">${esc(matName(r))} · ${esc(r.decorName)}</div>
        <div class="le">${edgeIcon(r)}<span>поз. ${ri + 1}${letter}</span><span class="lbw">${code128Svg(`P${ri + 1}-${k}`, { h: 24 })}<i>P${ri + 1}-${k}</i></span></div></div>`;
    }));
    return `<div class="ws-head"><h2>Этикетки на детали</h2><p class="hint">${total} этикеток, по одной на каждую деталь. Печать: A4, 3 × 8 на листе (самоклейка 70 × 37 мм). Внизу — штрихкод «позиция-номер» (Code 128, читается любым сканером). Справа — схема кромки: красная — ${m.rules.edgeVisible} мм, синяя — ${m.rules.edgeHidden} мм.</p></div>
      <div class="labels">${labels.join('')}</div>`;
  }
  const edgeIcon = (r) => {
    const w = 46, h = Math.max(14, Math.min(30, (46 * r.Wd) / r.L));
    const e = r.edges, col = (v) => (v >= 1 ? '#e0453a' : v ? '#1f5fbf' : '#c4c8ce'), sw = (v) => (v ? 3 : 1);
    return `<svg width="${w + 4}" height="${h + 4}" viewBox="-2 -2 ${w + 4} ${h + 4}" aria-hidden="true">
      <line x1="0" y1="0" x2="${w}" y2="0" stroke="${col(e[0])}" stroke-width="${sw(e[0])}"/><line x1="0" y1="${h}" x2="${w}" y2="${h}" stroke="${col(e[1])}" stroke-width="${sw(e[1])}"/>
      <line x1="0" y1="0" x2="0" y2="${h}" stroke="${col(e[2])}" stroke-width="${sw(e[2])}"/><line x1="${w}" y1="0" x2="${w}" y2="${h}" stroke="${col(e[3])}" stroke-width="${sw(e[3])}"/></svg>`;
  };

  // ---------- 5. Комната ----------
  function renderRoom(m, built) {
    const room = roomOf(m);
    const doors = built.parts.filter((p) => p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge');
    const maxLeaf = Math.max(0, ...doors.map((d) => d.box[3]));
    const pull = Math.max(0, ...built.parts.filter((p) => p.name === 'Бок ящика').map((p) => p.L));
    const tilt = Math.sqrt(m.H ** 2 + m.D ** 2);
    const checks = [
      [room.x + m.W <= room.W, `По ширине: изделие ${R(m.W)} мм от ${R(room.x)} мм до ${R(room.x + m.W)} мм, стена ${R(room.W)} мм.`],
      [m.D + maxLeaf <= room.D, maxLeaf ? `Двери открываются: глубина ${R(m.D)} + створка ${R(maxLeaf)} = ${R(m.D + maxLeaf)} мм, до противоположной стены ${R(room.D)} мм.` : 'Дверей нет.'],
      [m.D + pull <= room.D, pull ? `Ящики выдвигаются на ${R(pull)} мм: нужно ${R(m.D + pull)} мм свободно, есть ${R(room.D)} мм.` : 'Ящиков нет.'],
      [m.H <= room.H, `По высоте: ${R(m.H)} мм, потолок ${R(room.H)} мм${room.H - m.H < 30 && m.H <= room.H ? ' — впритык' : ''}.`],
      [tilt <= room.H ? true : 'warn', `Подъём при сборке: шкаф собирают лёжа и поднимают — нужно ${R(tilt)} мм до потолка (√(высота² + глубина²)), есть ${R(room.H)} мм.${tilt > room.H ? ' Собирайте стоя или уменьшите высоту.' : ''}`],
    ];
    const ok = checks.every((c) => c[0] !== false);
    return `<div class="ws-head"><h2>Изделие в комнате</h2>
      <div class="room-in">
        <label>Длина стены, мм<input type="number" data-room="W" value="${R(room.W)}"></label>
        <label>Глубина комнаты, мм<input type="number" data-room="D" value="${R(room.D)}"></label>
        <label>Высота потолка, мм<input type="number" data-room="H" value="${R(room.H)}"></label>
        <label>Отступ от левой стены, мм<input type="number" data-room="x" value="${R(room.x)}"></label>
      </div></div>
      <ul class="room-checks">${checks.map(([good, t]) => `<li class="${good === 'warn' ? 'warn' : good ? 'ok' : 'bad'}">${good === 'warn' ? '!' : good ? '✓' : '✕'} ${esc(t)}</li>`).join('')}</ul>
      ${ok ? '' : '<p class="ws-bad">Есть препятствия — проверьте пункты с крестиком.</p>'}
      <div class="room-views"><figure><figcaption>План (вид сверху): дуги — открывание дверей, пунктир — выдвинутые ящики</figcaption>${roomPlan(m, built, room)}</figure>
      <figure><figcaption>Развёртка стены</figcaption>${roomWall(m, room)}</figure></div>`;
  }
  function roomPlan(m, built, room) {
    const pad = 200, X = room.x;
    const arcs = built.parts.filter((p) => p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge').map((d) => {
      const [dx, , , dw] = d.box, hx = X + (d.hinge === 'r' ? dx + dw : dx), y0 = m.D + d.box[5], s = d.hinge === 'r' ? -1 : 1;
      return `<path d="M ${hx} ${y0} L ${hx + s * dw} ${y0} A ${dw} ${dw} 0 0 ${s > 0 ? 1 : 0} ${hx} ${y0 + dw} Z" class="swing"/><line x1="${hx}" y1="${y0}" x2="${hx}" y2="${y0 + dw}" class="leaf"/>`;
    }).join('');
    const seen = new Set();
    const drawers = built.parts.filter((p) => p.name === 'Бок ящика' && p.key.endsWith('side-l')).filter((p) => { const k = R(p.box[0]); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((p) => `<rect x="${X + p.box[0]}" y="${m.D}" width="${(built.parts.find((q) => q.key === p.key.replace('side-l', 'bot'))?.L) || 300}" height="${p.L}" class="pull"/>`).join('');
    return `<svg class="room-svg" viewBox="${-pad} ${-pad} ${room.W + 2 * pad} ${room.D + 2 * pad}">
      <rect x="0" y="0" width="${room.W}" height="${room.D}" class="room"/>
      ${drawers}${arcs}
      <rect x="${X}" y="0" width="${m.W}" height="${m.D}" class="furn"/>
      <text x="${room.W / 2}" y="${-pad / 3}" text-anchor="middle" font-size="${pad * 0.45}">${R(room.W)}</text>
      <text x="${room.W + pad / 2}" y="${room.D / 2}" text-anchor="middle" font-size="${pad * 0.45}" transform="rotate(90 ${room.W + pad / 2} ${room.D / 2})">${R(room.D)}</text></svg>`;
  }
  function roomWall(m, room) {
    const pad = 200;
    return `<svg class="room-svg" viewBox="${-pad} ${-pad} ${room.W + 2 * pad} ${room.H + 2 * pad}">
      <rect x="0" y="0" width="${room.W}" height="${room.H}" class="room"/>
      <rect x="${room.x}" y="${room.H - m.H}" width="${m.W}" height="${m.H}" class="furn"/>
      <text x="${room.x + m.W / 2}" y="${room.H - m.H / 2}" text-anchor="middle" font-size="${pad * 0.5}">${R(m.W)} × ${R(m.H)}</text>
      <text x="${room.W + pad / 2}" y="${room.H / 2}" text-anchor="middle" font-size="${pad * 0.45}" transform="rotate(90 ${room.W + pad / 2} ${room.H / 2})">${R(room.H)}</text>
      ${room.H - m.H > 0 ? `<text x="${room.x + m.W / 2}" y="${(room.H - m.H) / 2}" text-anchor="middle" dominant-baseline="middle" font-size="${pad * 0.4}" class="sz">до потолка ${R(room.H - m.H)}</text>` : ''}</svg>`;
  }

  // ---------- 6. Фасады и ручки ----------
  function renderStyle(m) {
    const s = m.style;
    return `<div class="ws-head"><h2>Фасады и ручки</h2><p class="hint">Выбор применяется ко всем дверям и фасадам ящиков. Видно сразу во вкладке «Сборка». <button class="link" data-wsa="to3d">Открыть 3D</button></p></div>
      ${styleHtml(s, (k, v) => `data-style="${k}" data-v="${v}"`)}
      <label class="swc" title="Любой цвет"><input type="color" data-stylec="handleColor" value="${esc(s.handleColor)}" aria-label="Любой цвет ручек"></label>
      <p class="hint">Шейкер, рамки, рифлёные и фрезерованные фасады делаются из МДФ без кромки — в раскрое они на отдельных листах «МДФ фасад». Стекло считается в м², алюминиевые рамки — покупные. Gola: верх фасада ниже на 30 мм, профиль — в фурнитуре.</p>`;
  }

  // чертёж с экрана — в файл: SVG как есть или картинка 300 точек на дюйм для листа А3
  async function saveDraw(png) {
    const el = [...host.querySelectorAll('.drawing svg')], nm = get().m.name || 'Чертёж';
    for (const [i, svg] of el.entries()) {
      const name = `${nm} — чертёж${el.length > 1 ? ` ${i + 1}` : ''}`, txt = trText(svg.outerHTML);
      if (!png) { await download(`${name}.svg`, txt, 'image/svg+xml'); continue; }
      const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number), k = 4960 / Math.max(w, h), img = new Image();
      img.src = URL.createObjectURL(new Blob([txt.replace('<svg ', `<svg width="${w * k}" height="${h * k}" `)], { type: 'image/svg+xml' })); await img.decode();
      const c = document.createElement('canvas'); c.width = R(w * k); c.height = R(h * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0); URL.revokeObjectURL(img.src);
      await download(`${name}.png`, await new Promise((ok) => c.toBlob(ok, 'image/png')), 'image/png');
    }
  }

  // ---------- события ----------
  host.addEventListener('click', (e) => {
    const b = e.target.closest('button,tr[data-wsr]');
    if (!b) return;
    if (b.dataset.ws) { st.sec = b.dataset.ws; render(); }
    if (b.dataset.wsscope) setScope(b.dataset.wsscope);
    if (b.dataset.wsv) { st.drawView = b.dataset.wsv; render(); }
    if (b.dataset.wsr) { st.drillRow = +b.dataset.wsr; render(); }
    if (b.dataset.style) commit((m) => { m.style[b.dataset.style] = b.dataset.v; });
    if (b.dataset.wsa === 'print') { host.querySelectorAll('details.cuts').forEach((d) => { d.open = true; }); document.body.classList.add('print-ws'); window.print(); }
    if (b.dataset.wsa === 'to3d') goto3d();
    if (b.dataset.wsa === 'd-svg' || b.dataset.wsa === 'd-png') saveDraw(b.dataset.wsa === 'd-png');
  });
  host.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.wsk) { st[el.dataset.wsk] = el.checked; render(); }
    if (el.dataset.wscut && Number.isFinite(+el.value) && el.value !== '') { (st.cut[get().m.pid || ''] ||= {})[el.dataset.wscut] = +el.value; render(); }
    if (el.dataset.wsasm) { st.asmK = +el.value; render(); }
    if (el.dataset.wsm) setRule(el.dataset.wsm, el.type === 'checkbox' ? el.checked : el.value);
    if (el.dataset.wsr && el.value !== '' && Number.isFinite(+el.value) && +el.value >= 0) setRule(el.dataset.wsr, +el.value);
    if (el.dataset.room && +el.value > 0) commit((m) => { m.room = { ...roomOf(m), [el.dataset.room]: +el.value }; });
    if (el.dataset.stylec) commit((m) => { m.style[el.dataset.stylec] = el.value; });
  });
  host.addEventListener('input', (e) => { // ползунок разреза: чертёж меняется сразу
    const el = e.target; if (!el.dataset.wscut || el.type !== 'range') return;
    const { m, built } = get(); (st.cut[m.pid || ''] ||= {})[el.dataset.wscut] = +el.value;
    const n = host.querySelector('input[type=number][data-wscut]'), box = host.querySelector('[data-secbox]'); if (n) n.value = el.value;
    if (box) box.innerHTML = sectionSvg(m, built, { axis: el.dataset.wscut === 'x' ? 0 : 1, at: +el.value, nums: st.nums });
  });
  addEventListener('afterprint', () => document.body.classList.remove('print-ws'));
  // setSec — раздел из строки вкладок «Производства»; roomOk — есть ли раздел у всего помещения
  return { render, st, setCut: (k, at) => { (st.cut[get().m.pid || ''] ||= {})[k] = at; }, setSec: (k) => { if (k in SECTIONS) st.sec = k; }, roomOk: (k) => ROOM_SECTIONS.includes(k) };
}

export const roomOf = (m) => ({ W: Math.max(3000, m.W + 600), D: 3000, H: 2700, x: 300, ...(m.room || {}) });

// ---------- Чертёж (SVG): проекции деталей и размерные цепочки ----------
export function drawingSvg(m, built, view, withFronts = true) {
  const proj = {
    front: (b) => [b[0], b[1], b[3], b[4], b[2] + b[5]],
    side: (b) => [b[2], b[1], b[5], b[4], b[0] + b[3]],
    top: (b) => [b[0], b[2], b[3], b[5], b[1] + b[4]],
  }[view];
  const parts = built.parts.filter((p) => withFronts || view !== 'front' || p.mat !== 'front').map((p) => ({ p, r: proj(p.wbox || p.box) })).sort((a, b) => a.r[4] - b.r[4]);
  const xs = parts.flatMap(({ r }) => [r[0], r[0] + r[2]]), ys = parts.flatMap(({ r }) => [r[1], r[1] + r[3]]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const Wv = maxX - minX, Hv = maxY - minY, u = Math.max(Wv, Hv) / 60; // u — «единица» для шрифта и отступов
  const flip = (y) => (view === 'top' ? y : maxY - y + minY); // вид спереди/сбоку: y вверх
  const dims = [];
  const dimH = (x1, x2, y, label, lvl) => { const yy = y + lvl * u * 2.6; dims.push(`<g class="dim"><line x1="${x1}" y1="${y}" x2="${x1}" y2="${yy + u * 0.5}"/><line x1="${x2}" y1="${y}" x2="${x2}" y2="${yy + u * 0.5}"/><line x1="${x1}" y1="${yy}" x2="${x2}" y2="${yy}" marker-start="url(#ar)" marker-end="url(#ar)"/><text x="${(x1 + x2) / 2}" y="${yy - u * 0.45}" font-size="${u * 1.1}" text-anchor="middle">${label}</text></g>`); };
  const dimV = (y1, y2, x, label, lvl) => { const xx = x + lvl * u * 2.6; dims.push(`<g class="dim"><line x1="${x}" y1="${y1}" x2="${xx + Math.sign(lvl) * u * 0.5}" y2="${y1}"/><line x1="${x}" y1="${y2}" x2="${xx + Math.sign(lvl) * u * 0.5}" y2="${y2}"/><line x1="${xx}" y1="${y1}" x2="${xx}" y2="${y2}" marker-start="url(#ar)" marker-end="url(#ar)"/><text x="${xx - u * 0.45}" y="${(y1 + y2) / 2}" font-size="${u * 1.1}" text-anchor="middle" transform="rotate(-90 ${xx - u * 0.45} ${(y1 + y2) / 2})">${label}</text></g>`); };
  const Y = (y) => flip(y);
  const fx = (v) => R(v);
  // деталь со срезанными/скруглёнными углами видна плоскостью — рисуем её контур
  const VIEW_AX = { front: 2, side: 0, top: 1 };
  const faceOn = (p) => p.face && !p.tilt && p.face.ax === VIEW_AX[view];
  const facePts = (p, pts = p.face.pts) => { const b = p.box; return pts.map(([u, v]) => (view === 'front' ? [b[0] + u, Y(b[1] + v)] : view === 'side' ? [b[2] + v, Y(b[1] + u)] : [b[0] + u, b[2] + v])); };
  if (view === 'front') {
    dimH(0, m.W, Y(minY), fx(m.W), 1.6);
    dimV(Y(maxY), Y(minY), minX, fx(maxY - minY), -1.6);
    const roof = built.parts.find((p) => p.wpoly); // под скатом — ещё высота с низкой стороны и угол
    if (roof) { const [a, b] = roof.wpoly, lo = a[1] < b[1] ? a : b; dimV(Y(lo[1]), Y(minY), a[1] < b[1] ? minX : maxX, fx(lo[1]), a[1] < b[1] ? -0.6 : 2.8); dims.push(`<text x="${(a[0] + b[0]) / 2}" y="${Y((a[1] + b[1]) / 2) - u * 1.2}" font-size="${u}" text-anchor="middle" class="sz">${String(R(roof.slope.deg * 10) / 10).replace('.', ',')}° · ${R(roof.slope.len)}</text>`); }
    if (m.type === 'cabinet') {
      let x = m.rules.t + (m.island && (m.island.ends === 'l' || m.island.ends === 'both') ? m.D / 2 : 0);
      const t = m.rules.t;
      m.sections.forEach((s, si) => {
        dimH(x, x + s.w, Y(maxY), fx(s.w), -1.2);
        if (!withFronts || m.sections.length === 1 || si === m.sections.length - 1) {
          let y = (m.rules.base === 'plinth' ? m.rules.plinth : m.rules.base === 'legs' ? m.rules.legH : 0) + t;
          const xx = si === m.sections.length - 1 ? m.W : x + s.w;
          s.comps.forEach((c) => { dimV(Y(y + c.h), Y(y), xx, fx(c.h), si === m.sections.length - 1 ? 1.3 : -1); y += c.h + t; });
        }
        x += s.w + t;
      });
    }
  } else if (view === 'side') {
    dimH(minX, maxX, Y(minY), fx(maxX - minX), 1.6);
    dimV(Y(maxY), Y(minY), minX, fx(maxY - minY), -1.6);
  } else {
    dimH(minX, maxX, maxY, fx(maxX - minX), 1.6);
    dimV(minY, maxY, minX, fx(maxY - minY), -1.6);
  }
  const pad = u * 7;
  return `<svg class="draw-svg" viewBox="${minX - pad} ${(view === 'top' ? minY : Y(maxY)) - pad} ${Wv + 2 * pad} ${Hv + 2 * pad}" role="img" aria-label="Чертёж">
    <defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="${u * 0.9}" markerHeight="${u * 0.9}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 2 L10 5 L0 8 z" class="arr"/></marker></defs>
    ${parts.map(({ p, r }) => (view === 'top' && p.prism
    // фигурная деталь сверху — её настоящий контур (круглый торец, гнутые двери, рифление)
    ? `<path d="${[p.prism.pts, ...(p.prism.holes || [])].map((pts) => `M${pts.map(([x, z]) => `${R(x * 10) / 10} ${R(z * 10) / 10}`).join(' L')} Z`).join(' ')}" fill-rule="evenodd" class="dp dp-${p.mat}"/>`
    : p.wpoly && view === 'front' ? `<path d="M${p.wpoly.map(([x, y]) => `${R(x * 10) / 10} ${R(Y(y) * 10) / 10}`).join(' L')} Z" class="dp dp-${p.mat}"/>`
    : faceOn(p) ? `<path d="M${facePts(p).map(([x, y]) => `${R(x * 10) / 10} ${R(y * 10) / 10}`).join(' L')} Z" class="dp dp-${p.mat}"/>`
    : `<rect x="${r[0]}" y="${view === 'top' ? r[1] : Y(r[1] + r[3])}" width="${r[2]}" height="${r[3]}" class="dp dp-${p.mat}"/>`)).join('')}
    ${dims.join('')}
    <text x="${maxX + pad * 0.9}" y="${(view === 'top' ? maxY : Y(minY)) + pad * 0.85}" font-size="${u * 1}" text-anchor="end" class="sz">${esc(m.name)} · ${R(m.W)} × ${R(m.H)} × ${R(m.D)} мм</text></svg>`;
}
