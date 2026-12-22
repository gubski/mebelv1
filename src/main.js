import { HANGS, HANG_KG, HANG_LOAD } from './hang.js';
import { slopeLine, slopeOn, slopeWhy } from './slope.js';
import { FRAMES, frameOf } from './frames.js';
import { cornerOf, setCornerKind, twoWalls, CORNER_KINDS } from './corner.js';
import { lang, setLang, tr } from './i18n.js';
import { unit, UNITS, setUnit, startUnits, cmdToMm, cmdShow, uNum, uName } from './units.js';
import { viewHtml } from './viewfile.js';
import { createDxfUI } from './dxfui.js';
import { startTouch, saveTouch, readTouch } from './touch.js';
import { loadPrices } from './prices.js';
import { ISLAND_ENDS, ISLAND_DEFAULT, FRONT_STYLES, HANDLES, HW_SYSTEMS, BACK_MODES, exampleWardrobe, newProduct, migrate, compartment, newId, presetSection, TEXTURES, splitFinish, joinFinish, effTex, LIB_TEX_NAMES, DOOR_SYSTEMS, DOOR_MECH, HANDLE_DIRS, DECORS, BRAND_DECORS, linkDecorPhotos, FILLS, FRONTS, BASES, TOPS_MIN, PRODUCTS, SECTION_PRESETS, DEFAULT_RULES, DEFAULT_TABLE, DEFAULT_FREE, productOptions, normalizeFree, fromBasis } from './model.js';
import { solve, setSectionWidth, setCompHeight } from './layout.js';
import { JOINT_NAMES, JOINTS as JOINT_KINDS } from './joints.js';
import { keysHtml } from './keysui.js';
import { bandEdges, bareEdges } from './verify.js';
import { build, cutList, sameParts, similarParts, decorInfo, slideCount, thickAx, TILT_AX } from './rules.js';
import { CORNER_NAMES, faceAxes, shapeTrace, isShaped } from './shape.js';
import { ensureConsent, openLegal } from './legal.js';
import { decorPal } from './decorpal.js';
import { createView } from './view3d.js';
import { createPartView } from './partview.js';
import { download, setDownloadError, toCSV, toOBJ, toDXF, toXLSX, MAT_NAMES, matName } from './export.js';
import { createSketchUI } from './sketchui.js';
import { check, NICHE_GAP } from './checks.js';
import { swatchUrl, registerLibTexture, forgetLibTexture } from './textures.js';
import { createLibrary } from './libui.js';
import { manualDims, delDim } from './dims.js';
import { createTopUI } from './topui.js';
import { guideMarks, setGuide } from './guides.js';
import { packHist, saveHist, loadHist, histUse, crashCheck } from './recover.js';
import { createTemplates } from './tplui.js';
import { createBlockUI } from './blockui.js';
import { createWizard } from './wizui.js';
import { settle, strayed, swapFill } from './blocks.js';
import { splitPanel, joinPanels, gluePanels } from './panelops.js';
import { applyOpsTpl, pieceTpl, sectionTpl, blockTpl, pieceFrom, insertSection, insertBlock } from './templates.js';
import { createMatUI, bindSwatchDrag } from './matui.js';
import { MAT_KINDS, setMaterial } from './materials.js';
import { spliceSections, spliceComps, divide, shareSections, splitPlan } from './divide.js';
import { catalogHtml, bindCatalog } from './catalogui.js';
import { HOME_SKETCH, HOME_WARDROBE } from './homeart.js';
import { fileBlob, libDel } from './library.js';
import { createWorkshop } from './workshop.js';
import { billOfMaterials, createCost } from './costs.js';
import { createLevelUI } from './levelui.js';
import { boxOf, coverOf, direct, emptyIn, exists as lvExists, isNode, keepOf, nid, nkey, parentOf, partsOf, pathAt, pathOf, pick } from './levels.js';
import { brokenLocks, brokenParts, isPartLocked, lockedParts, setPartLock, chain, compAt, levelOf, lockName, lockedValues, nodeName, partPatch, sectionAt, spreadPatch, stamp, summary, values } from './cfg.js';
import { createDesigner, moveShelf } from './designer.js';
import { parseRoomCommand, ROOM_EX } from './roomcmd.js';
import { applyRoomCmd, findItem, rotItem } from './roomops.js';
import { parseCommand, findDecor, CMD_EX } from './commands.js';
import { CMD_SCHEMA, wantsAi, applyOps } from './aicmd.js';
import { aiSettings, setAiSettings, aiKey, ask, aiError, CMD_SYSTEM, cmdRequest } from './ai.js';
import { createEditUI, ED_TOOLS, MAIN_TOOLS } from './editui.js';
import { createNavHelp } from './navhelp.js';
import { createCutUI } from './cutui.js';
import { openingAt, parseLen, drillOps, flipJoint, setThickness, stretchFree } from './partops.js';
import { createPartUI } from './partui.js';
import { createHwUI } from './hwui.js';
import { createBooks } from './bookui.js';
import { artsFor, orderRows } from './hworder.js';
import { createVersionUI } from './verui.js';
import { verSave } from './versions.js';
import { toSTEP } from './step.js';
import { XLSX_TYPE } from './xlsx.js';
import { blumParts, blumRef, BLUM_RUNS, BLUM_SRC } from './blum.js';
import { createStdUI } from './stdui.js';
import { FITS, newFit, fitTo } from './fittings.js';
import { sizeHV, SIDES, ANCHORS } from './machine.js';
import { createScratch } from './scratch.js';
import { isB3D, readB3D, b3dToParts, materialColors, modelToB3D, packSide, unpackSide, toB64, fromB64 } from './basis.js';
import { newRef, putSide, getSide } from './b3dstore.js';
import { buildRoom, checkRoom, migrateRoom, roomAsProject, itemName, newRoom, addItem, dimsOf, roomFloor } from './room.js';
import { createRoomUI, roomRows } from './roomui.js';
import { createFiles } from './filesui.js';
import { createAiGen } from './aiui.js';
import { createPhotoRoom } from './phroomui.js';
import { createPhoto } from './photoui.js';
import { createVideo } from './videoui.js';
import { newPid, projectData, roomData, fromProject, projWrite, projList, projRead, sortProjects, whenText, projIsFolder, isRoomProject, projDevice, projHere, projLeave } from './projects.js';
import { drillMap, holeCount } from './drill.js';
import { hwInfo, hardwarePlace } from './hardware.js';
import { texKey } from './packs.js';
import { packMatsHtml } from './packui.js';
import { styleHtml, hwSysHtml } from './styleui.js';
import { loadPacks } from './assets.js';
import { fillPics, forgetThingMats } from './things3d.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
const mm = (v) => String(v).replace('.', ',');
const KEY = 'mebel3d.project';
const ROOMKEY = 'mebel3d.room';
const UIKEY = 'mebel3d.ui';

let m, built, layoutWarnings = [], sel = [], issues = [], knownErr = null; // sel — ключи выделенных деталей
let tab = 'asm', paint = { on: false, color: 'sonoma', scope: 'one', open: false, pip: false, recent: [] };
// Два отдельных рабочих места (переключатель «Изделие | Помещение» вверху):
//  • space 'furn' — один предмет мебели furn (m === furn);
//  • space 'room' — помещение RM с модулями; editing — id модуля, открытого как m (m === его it.m).
// У каждого места своя история отмены и свой проект в «Мои файлы»; друг друга они не трогают.
let space = 'furn', furn = null, roomEditing = null;
const lastTab = { furn: 'asm', room: 'room' };
const hist = { furn: { undo: [], redo: [] }, room: { undo: [], redo: [] } };
const H = () => hist[space];
let RM = null, RB = null, roomIssues = [], roomSel = null, editing = null, wsScope = 'item';
// выбранная в помещении вещь, которая не изготавливается (диван, техника, модель из «Загрузок»):
// на вкладках «Модуль», «Дизайнер», «Детали» показывается она, а не последний открытый шкаф
let objFocus = null;
const objIt = () => (space === 'room' && !editing && objFocus ? RM?.items.find((x) => x.id === objFocus && !x.m) || null : null);
// «Мои файлы»: born — каким родился новый проект (нетронутый пример не сохраняем), lastSaved — что уже записано
const born = new Map(), bornNew = new Set(), lastSaved = new Map(), thumbs = new Map();
let saveT = 0;
const ui = (() => { try { return JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) { return {}; } })();
const saveUi = () => { try { localStorage.setItem(UIKEY, JSON.stringify(ui)); } catch (e) { /* нет хранилища */ } };

function load() {
  try { const s = localStorage.getItem(KEY); if (s) return migrate(JSON.parse(s)); } catch (e) { /* нет хранилища */ }
  return exampleWardrobe();
}

function loadRoom() {
  try { const s = localStorage.getItem(ROOMKEY); if (s) return migrateRoom(JSON.parse(s)); } catch (e) { /* нет хранилища */ }
  return null;
}
// левая и правая панели показывают помещение: на «Плане» и когда модуль не открыт
const roomSide = () => space === 'room' && (tab === 'room' || !editing);
const editItem = () => (RM && editing ? RM.items.find((x) => x.id === editing) : null);
let cutSync = () => {}; // панель разреза подстраивается под новые размеры
function recompute() {
  if (m.type === 'free') normalizeFree(m);
  layoutWarnings = solve(m);
  built = build(m);
  if (RM) {
    RB = buildRoom(RM);
    roomIssues = checkRoom(RM, RB);
    if (roomSel && !RM.items.some((x) => x.id === roomSel)) roomSel = null;
  }
  if (space === 'furn') furn = m;
  // новый проект (пример, вопросы, эскиз, новое помещение) получает свой номер — и своё место в «Мои файлы»
  // (в английском интерфейсе стандартное имя нового проекта тоже по-английски)
  if (!furn.pid) { furn.pid = newPid(); bornNew.add(furn.pid); if (furn.name) furn.name = tr(furn.name); }
  if (RM && !RM.pid) { RM.pid = newPid(); bornNew.add(RM.pid); if (RM.name) RM.name = tr(RM.name); }
  try {
    localStorage.setItem(KEY, JSON.stringify(furn));
    if (RM) localStorage.setItem(ROOMKEY, JSON.stringify(RM)); else localStorage.removeItem(ROOMKEY);
    localStorage.setItem(`${KEY}.at`, String(Date.now()));
  } catch (e) { /* нет хранилища или переполнено: рабочее состояние есть в истории (recover.js) */ }
  keepHist();
  for (const pid of bornNew) born.set(pid, projKey(pid)); // каким родился: пока не правили, в список не пишем
  bornNew.clear();
  scheduleSave();
}
// снимок для отмены — только своего рабочего места: изделие или помещение (с модулями и открытым модулем)
const snap = () => (space === 'room' ? JSON.stringify({ RM, editing }) : JSON.stringify(furn));
function restore(str) {
  const d = JSON.parse(str);
  if (space === 'room') {
    RM = d.RM ? migrateRoom(d.RM) : null; editing = d.editing || null;
    const it = editItem();
    if (it?.m) m = it.m; else { editing = null; m = furn; }
  } else { furn = migrate(d); m = furn; }
}
// история отмены — на диск, чтобы пережить перезагрузку и сбой
let histT = 0, histOn = false;
function keepHist() { if (!histOn) return; clearTimeout(histT); histT = setTimeout(histNow, 700); }
function histNow() { clearTimeout(histT); if (!histOn) return; if (furn?.pid) saveHist(packHist('furn', furn.pid, JSON.stringify(furn), hist.furn)); if (RM?.pid) saveHist(packHist('room', RM.pid, JSON.stringify({ RM, editing }), hist.room)); }
function pushUndo() { const h = H(); h.undo.push(snap()); if (h.undo.length > 300) h.undo.shift(); h.redo.length = 0; }
// правка помещения: fn(RM) может вернуть { replace: новое помещение }
function commitRoom(fn) {
  if (space !== 'room') setSpace('room', null);
  pushUndo();
  const r = RM ? fn(RM) : fn(null);
  if (r?.replace) { RM = r.replace; roomSel = null; editing = null; m = furn; }
  const it = editItem();
  if (editing && !it?.m) { editing = null; m = furn; } else if (it) m = it.m;
  recompute();
  render();
}
// из библиотеки в помещение: если помещения ещё нет, создаётся гостиная; вещь сразу выбрана
function addToRoom(row) {
  let fits = true; if (space !== 'room') setSpace('room', null);
  if (editing) { editing = null; m = furn; }
  if (!RM) commitRoom(() => ({ replace: newRoom('living') }));
  commitRoom((R) => { const r = addItem(R, row, roomUI.st.to || 'b'); fits = r.fits; roomSel = r.it.id; });
  setTab('room'); render();
  showNote(fits ? `«${itemName(RM.items.find((x) => x.id === roomSel))}» стоит в помещении. Перетащите на место мышью.` : 'Свободного места не нашлось — вещь поставлена с наложением. Сдвиньте её или уберите лишнее.');
}
// закрыть модуль: в помещении остаётся план
function leaveModule() { editing = null; m = furn; sel = []; recompute(); setTab('room'); render(); }

// Любая правка проходит через commit: история (своего рабочего места), пересчёт, перерисовка.
// who — кто правит ('user' | 'ai'): отметка «откуда значение». Запертые значения правка изменить не может:
// всё возвращается как было и предлагается снять замок (unlock). Если пересчёт сломался — тоже возвращаемся назад.
function commit(fn, { who = 'user', unlock = null, blk = null } = {}) {
  const h = H(), redo = h.redo.slice(), was = snap(), m0 = m, before = values(m), locks = m.lock ? lockedValues(m) : null, held = m.plock ? lockedParts(m, built.parts) : null, b0 = built, iss0 = new Set(issues.map((x) => x.id)), sc = LV.scope(), at0 = curKey();
  const back = () => { h.undo.pop(); h.redo.push(...redo); restore(was); recompute(); render(); };
  pushUndo();
  let extra, paths = [];
  try {
    if (unlock) for (const p of unlock) if (p[0] === '#') setPartLock(m, Object.keys(m.plock || {}).filter((k) => `#${m.plock[k]}` === p), false); else if (m.lock) delete m.lock[p];
    extra = fn(m) || [];
    if (m === m0) {
      paths = stamp(m, before, who);
      // охват: то же самое — остальным выбранным деталям, одним шагом отмены
      if (sc && sc.keys.length > 1 && at0) { const patch = partPatch(paths, m, at0); if (patch.length) { spreadPatch(m, patch, sc.keys.filter((k) => k !== at0)); stamp(m, before, who); } }
    }
    const it = editItem();
    if (it) it.m = m; // модуль помещения правится в обычном редакторе
    recompute();
    if (m === m0 && who === 'user') stamp(m, before, who); // размеры, которые зафиксировал пересчёт
  } catch (e) {
    console.error(e); back();
    showNote(`Не получилось: ${e.message || e}. Всё осталось как было.`); return false;
  }
  const broken = locks && m === m0 ? brokenLocks(m, locks) : [], bp = held && m === m0 ? brokenParts(m, held, built.parts) : [];
  if (broken.length || bp.length) {
    const names = broken.map((p) => lockName(m, p)); broken.push(...bp.map((q) => `#${q.id}`));
    back(); names.push(...bp.map((q) => labelOf(q.key))); showLocked(names, () => commit(fn, { who, unlock: [...(unlock || []), ...broken], blk })); return false;
  }
  // правка копии связанного блока: закрытые настройки меняются у всех копий или копию отвязывают
  const stray = m === m0 && m.blocks ? strayed(m) : [];
  if (stray.length) {
    if (!blk) { const q = BL.askText(stray); if (q.n > 1) { back(); showBlockAsk(q, (how) => commit(fn, { who, unlock, blk: how })); return false; } }
    settle(m, blk || 'all', stray); recompute(); stamp(m, before, who);
  }
  layoutWarnings = Object.assign([...new Set([...(Array.isArray(extra) ? extra : []), ...layoutWarnings])], { bad: layoutWarnings.bad });
  render();
  // новая ошибка после правки — сразу говорим об этом
  const fresh = issues.filter((x) => x.level === 'error' && !knownErr?.has(x.id));
  // в «С нуля» детали часто временно пересекаются — там только подсветка
  if (fresh.length && modal.hidden && tab !== 'free') showToast(fresh[0]);
  else if (!issues.some((x) => x.level === 'error')) hideToast();
  knownErr = new Set(issues.filter((x) => x.level === 'error').map((x) => x.id));
  showChange(m === m0 ? summary(b0, built) : null, issues.filter((x) => !iss0.has(x.id)).length);
  return true;
}
// Что изменилось после правки: одна строка под шапкой; щелчок — подсветить эти детали
let chgT = 0, chgKeys = [];
function showChange(s, warn) {
  const el = $('#chg'), n = s ? s.changed.length + s.added.length + s.removed.length : 0;
  clearTimeout(chgT);
  if (!s || (n < 2 && !s.hw.length && !warn)) { el.hidden = true; return; }
  chgKeys = [...s.changed, ...s.added];
  el.innerHTML = `<button data-act="chg-show" title="Подсветить эти детали">${esc(LV.summaryText(s, warn))}</button>`; el.hidden = false;
  chgT = setTimeout(() => { el.hidden = true; }, 9000);
}
let blkRun = null;
function showBlockAsk(q, run) {
  blkRun = run;
  toast.innerHTML = `<span><b>Это копия блока «${esc(q.name)}».</b> Копий: ${q.n}. Закрыто для отдельной правки: ${q.what}.</span><div class="fx"><button class="pri" data-act="blk-all">Изменить все копии</button><button data-act="blk-off">Отвязать и изменить только её</button><button class="x" data-act="toast-close" aria-label="Закрыть">×</button></div>`;
  toast.classList.add('note'); toast.hidden = false; clearTimeout(noteT);
}
let unlockRun = null;
function showLocked(names, run) {
  unlockRun = run;
  toast.innerHTML = `<b>Значение заперто:</b> ${names.map((n) => `«${esc(n)}»`).join(', ')}. Правка его изменила бы, поэтому ничего не сделано.<div class="fx"><button class="pri" data-act="unlock-run">Снять замок и выполнить</button><button class="x" data-act="toast-close" aria-label="Закрыть">×</button></div>`;
  toast.classList.add('note'); toast.hidden = false; clearTimeout(noteT);
}
function step(dir, quiet = false) {
  const h = H(), from = dir < 0 ? h.undo : h.redo, to = dir < 0 ? h.redo : h.undo;
  if (!from.length) return;
  if (!quiet) to.push(snap());
  restore(from.pop());
  recompute();
  render();
}

const view = createView($('#view'), {
  onPick: (p, o) => { if (objIt()) return; onPick(p, o); },
  onHolo: (on) => { if (on) { sel = []; renderSpecs(); } },
  // перетащили полку или перегородку в режиме «Двигать»: соседние размеры меняются, общий — нет
  onMove: (o) => shiftPart(o),
  onEdit: (e) => EU.onEdit(e), onLive: (e) => EU.onLive(e), onDbl: (p, pt) => dblPick(p, pt), topOf: () => { const b = $('.lvbar'); return b.offsetHeight ? b.offsetTop + b.offsetHeight + 8 : 64; }, onHover: (p, pt) => hoverInfo(p, pt), grabs: (p) => EU.S.tool === 'sel' && !paint.on && !document.body.classList.contains('pres') && !objIt() && sel.length === 1 && sel[0] === p.key,
  onPad: () => showNote('Похоже, у вас тачпад: двумя пальцами — сдвиг, щипком — ближе и дальше. Поменять можно в памятке «?».'), onDim: (d, x, y) => LV.askDim(d, x, y), onAdd: (k, x, y) => LV.openAdd(k, x, y),
  // панель в проём: где встанет и какого размера будет
  panelAt: (pt) => {
    const op = openingAt(m, built, pt); if (!op) return null;
    const q = EU.S.panel, t = q.t ? parseLen(q.t, EU.S.unit) || m.rules.t : m.rules.t || 18, i = q.kind === 'v' ? 0 : q.kind === 'h' ? 1 : 2, b = [...op];
    b[3 + i] = t; if (i === 2) b[2] = op[2] + op[5] - t; else { b[i] = Math.max(op[i], Math.min(op[i] + op[3 + i] - t, pt[i] - t / 2)); if (+q.setback > 0 && op[5] > +q.setback + 50) b[5] -= +q.setback; }
    const o = [0, 1, 2].filter((x) => x !== i);
    return { op, box: b, text: `${Math.round(b[3 + o[0]])} × ${Math.round(b[3 + o[1]])} × ${t} мм` };
  },
});
const toolBtn = (t, row) => `<button class="${row ? 'fly-it' : 'tb-ic'}" data-edt="${t[0]}" ${row ? 'role="menuitem"' : ''} aria-pressed="${t[0] === 'sel'}" title="${esc(t[1])}"><svg viewBox="0 0 24 24" aria-hidden="true">${t[3]}</svg><span>${esc(t[2])}</span></button>`;
$('.ed-tools').innerHTML = MAIN_TOOLS.map((k) => toolBtn(ED_TOOLS.find((t) => t && t[0] === k))).join('');
$('.tb-fly').innerHTML = ED_TOOLS.filter((t) => t && !MAIN_TOOLS.includes(t[0])).map((t) => toolBtn(t, true)).join('');
const flyOpen = (on) => { $('.tb-fly').hidden = !on; $('#moretools').setAttribute('aria-expanded', String(on)); };
$('#moretools').onclick = () => { const b = $('#moretools'); flyOpen($('.tb-fly').hidden); $('.tb-fly').style.top = `${b.offsetTop - b.closest('.tb-v').scrollTop - 4}px`; };
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.tb-fly,#moretools')) flyOpen(false); });
const EU = createEditUI({
  view, bar: $('#valbar'), setSel: (k) => setSel(k), commit: (fn) => commit(fn), stepBack: () => step(-1, true), note: (t) => showNote(t),
  get: () => ({ m, built, sel, active: tab === 'asm' && !objIt() && !document.body.classList.contains('pres') && !view.isHolo() && modal.hidden && !paint.on }),
  onDrill: (e, q) => drillHere(e, q), labelOf: (k) => labelOf(k), ctx: () => barCtx(), onCtx: (a) => barAct(a),
  afterTool: (t) => { if (t && t !== 'sel' && paint.on) { paint.on = false; paint.open = paint.pip = false; renderPaintBar(); } if (t) setMoveMode(t === 'move'); syncTools(); syncKnobs(); },
});
for (const box of ['.ed-tools', '.tb-fly']) $(box).addEventListener('click', (e) => { const b = e.target.closest('[data-edt]'); if (b) { flyOpen(false); if (b.dataset.edt === 'sel' && paint.on) { paint.on = false; renderPaintBar(); } EU.setTool(b.dataset.edt); } });
// отверстие (или ряд) щелчком в 3D
function drillHere(e, q) {
  const p = built.parts.find((x) => x.key === e.key); if (!p) return;
  if (EU.S.fit) { placeFit(p, e, EU.S.fit); return; }
  const ops = drillOps(p, e, q);
  commit((m) => { ((m.ops ||= {})[e.key] ||= []).push(...ops); });
  setSel([e.key]);
}
// фурнитура из каталога: щелчок по пласти детали — встанет туда вместе со своими отверстиями
function placeFit(p, e, f) {
  const ax = thickAx(p), b = p.box;
  if (e.f % 3 !== ax) { showNote('Щёлкните по плоской стороне детали, не по торцу.'); return; }
  const [H, V] = sizeHV(ax, b), h = e.at[ax === 0 ? 2 : 0] - b[ax === 0 ? 2 : 0], v = e.at[ax === 1 ? 2 : 1] - b[ax === 1 ? 2 : 1];
  const o = fitTo(newFit(f.k, p.key, { id: newId('f'), p: { ...f.p }, col: f.col || FITS[f.k].col, side: e.f < 3 ? '-' : '+', ax: h > H / 2 ? 2 : 0, ay: v > V / 2 ? 2 : 0 }), h, v, H, V);
  commit((m) => { (m.fit ||= []).push(o); });
  setSel([p.key]);
}
const BK = createBooks({
  get: () => ({ m }), commit: (fn) => commit(fn), note: (t) => showNote(t), download: (n, d, t) => download(n, d, t), rerender: () => { renderPanel(); renderSpecs(); if (tab === 'cost') cost.render(); },
  canAdd: () => !(space === 'room' && !editing),
  pieces: () => (space === 'room' && RM && RB && !editing ? { title: RM.name, list: [...RB.items.filter((e) => e.built).map((e) => ({ m: e.m, built: e.built, title: itemName(e.it) }))] } : { title: m.name, list: [{ m, built, title: m.name }] }),
});
let blumCache = null;
const blumNow = () => (blumCache?.b === built ? blumCache.r : (blumCache = { b: built, r: blumParts(m, built) }).r);
const TOP = createTopUI({ get: () => ({ m, room: space === 'room' }), commit: (fn) => commit(fn), note: (t) => showNote(t), opt: (o, v) => opt(o, v), more: (...a) => more(...a), redraw: () => renderSpecs() });
const HU = createHwUI({
  books: BK,
  get: () => ({ m, built, sel, hw: hwSel }), commit: (fn) => { const h = hwSel; commit(fn); keepHw(h); }, note: (t) => showNote(t), openModal, modal: $('#modal'), closeModal, lang: () => lang,
  place: (k, o) => { if (tab === 'parts') { PU.pickFit(k, o); return; } if (tab !== 'asm') setTab('asm'); EU.S.fit = { k, p: { ...(o.p || {}) }, col: FITS[k].col, name: FITS[k].name }; EU.setTool('drill', true); },
  openPart: (k, id) => { PU.openAt(k, id); setSel([k]); setTab('parts'); }, rerender: () => { renderPanel(); renderSpecs(); }, nameOf: (p) => labelOf(p.key) || p.label || p.name,
});
// после замены крепежа выбранное место остаётся выбранным — уже с новой фурнитурой
function keepHw(h) {
  if (!h?.joint) { if (h && !built.hardware[h.name]) { hwSel = null; renderSpecs(); } return; }
  const n = hardwarePlace(m, built).find((x) => x.joint === h.joint && x.pt === h.pt) || hardwarePlace(m, built).find((x) => x.joint === h.joint);
  hwSel = n || { ...h, name: 'Без крепежа', label: 'Без крепежа', where: '' };
  syncLevel(); renderSpecs();
}
// открыть редактор стыка из списка соединений детали
function openJoint(id) {
  const n = hardwarePlace(m, built).find((x) => x.joint === id);
  sel = []; node = null; hwSel = n ? { ...n } : { joint: id, pt: 0, name: 'Без крепежа', label: 'Без крепежа', where: '' };
  if (tab !== 'asm') setTab('asm');
  view.select(n?.id || null); syncLevel(); renderPanel(); renderSpecs(); $('#specs').scrollTop = 0;
}
const MU = createMatUI({
  get: () => ({ m, built, sel, editing: !!editing, room: space === 'room' && RM && RB ? RB : null }), commit: (fn) => commit(fn), note: (t) => showNote(t), openModal, closeModal, modal: $('#modal'),
  finishPicker: (t, c) => finishPicker(t, c), swOf: (v) => swOf(v), nameOf: (v) => decorName(v), decorPal, refresh: () => renderSpecs(),
  addImage: (b, peek, o) => lib.addImage(b, peek, o), setThick: (m, ps, T) => ps.forEach((p) => setThickness(m, built, p.key, T)),
  commitAll: (fn) => { // замена материала во всём помещении: каждый модуль, столешница, цвета комнаты
    let n = 0; const from = MU.from();
    commitRoom((R) => {
      for (const it of R.items) if (it.m) n += fn(it.m, RB.parts.filter((p) => p.item === it.id));
      const to = MU.rep(); if (!to || from.split('¦')[0]) return;
      for (const k of ['body', 'front', 'top']) if (decorInfo(R.decor[k])?.key === from.split('¦')[1]) { R.decor[k] = to; if (k === 'top') n += RB.parts.filter((p) => p.mat === 'top' && !p.item).length; }
    });
    return n;
  },
});
// образец цвета или материала можно бросить на деталь: в 3D или на строку в «Составе»
bindSwatchDrag({
  valueOf: (el) => {
    const t = el.dataset;
    if (tab !== 'asm' || objIt()) return null;
    if (t.mk) return { mk: t.mk };
    if (t.act === 'paint-recent') return { fin: t.v };
    if (t.kind === 'base') return { fin: t.c };
    if (t.kind === 'tex' && el.closest('.fin')) return { fin: joinFinish(/^(lib|pk):/.test(t.t) ? '#ffffff' : splitFinish(finCurrent(el.closest('.fin').dataset.fin)).c, t.t) };
    return null;
  },
  look: (v, el) => (v.fin ? swOf(v.fin) : swOf(MU.all().find((x) => x.id === v.mk)?.fin || MAT_KINDS[v.mk]?.fin || 'white')),
  partAt: (x, y) => {
    const el = document.elementFromPoint(x, y); if (!el) return null;
    if (el.closest('#view')) { const p = view.edit.partAt(x, y); return p && p.mat !== 'back' ? p.key : null; }
    const r = el.closest('[data-act="tr-sel"]'); return r ? treeModel().groups.find((g) => g.id === r.dataset.g)?.items[+r.dataset.i]?.keys[0] || null : null;
  },
  onHover: (k) => { const p = k && built.parts.find((q) => q.key === k); view.select(p ? [p.id] : hiIds()); },
  onDrop: (k, v, o) => {
    const p = built.parts.find((q) => q.key === k); if (!p) return;
    const keys = (o.all ? sameParts(built.parts, p) : [p]).map((q) => q.key);
    commit((m) => { for (const q of keys) { if (v.mk) setMaterial(m, q, v.mk === 'chip' && !m.mk?.[`@${p.mat}`] ? '' : v.mk, { mine: MU.all() }); else m.paint[q] = v.fin; } });
    showNote(o.all ? `Материал поставлен: ${keys.length} дет.` : `«${labelOf(k)}»: ${v.fin ? decorName(v.fin) : MU.all().find((x) => x.id === v.mk)?.name || MAT_KINDS[v.mk].name}. С клавишей Alt — на все такие.`);
  },
});
const PU = createPartUI({
  host: $('#parts'), nameOf: (p) => labelOf(p.key) || p.name, get: () => ({ m, built, sel }), commit: (fn) => commit(fn), setSel: (k) => setSel(k), note: (t) => showNote(t),
  side: { render: () => renderSpecs(), isOpen: (id) => openSet.has(id) },
  partHtml: (p) => EU.partHtml(p), paintHtml: (p) => finishPicker('row', p.decor || paint.color), show3d: (p) => pview.show(p, m.rules.edgeVisible), catalog: () => HU.openCatalog({ type: '' }),
  patterns: { save: (t, n) => TPL.askSave(t, n), open: () => TPL.open(['ops']) },
});
const pview = createPartView(PU.host3d);
const dz = createDesigner($('#design'), {
  get: () => ({ m, built }),
  commit: (fn) => commit(fn),
  gotoFree: (id) => { if (space === 'room') return; if (id) setSel([id]); setTab('free'); },
  show3d: (k) => { setTab('asm'); selectKey(k); },
});
const fz = createScratch($('#free'), { get: () => ({ m, built }), commit: (fn) => commit(fn), getSel: () => sel, setSel: (k) => setSel(k), getIssues: () => issues });
fz.setReplace((nm) => { m = nm; setTimeout(() => view.reframe(m)); });
const cost = createCost($('#cost'), {
  get: (scope) => {
    // «Изделие» — только сам предмет мебели; в «Помещении» — всё помещение или открытый модуль
    const holes = (mm, bb) => { let n = 0; for (const h of drillMap(mm, bb).values()) n += holeCount(h); return n; };
    if (space === 'room' && RM && RB && (scope === 'room' || !editing)) {
      let n = 0; for (const e of RB.items) if (e.built) n += holes(e.m, e.built);
      return { parts: RB.parts, hardware: RB.hardware, rules: RM.rules, title: RM.name, hasRoom: !!editing, holes: n, arts: (nm) => { const o = {}; for (const e of RB.items) if (e.built) for (const r of artsFor(blumParts(e.m, e.built), nm)) o[r.art] = (o[r.art] || 0) + r.n; return Object.entries(o).map(([art, k]) => ({ art, n: k })); },
        size: `помещение ${RM.room.W} × ${RM.room.D} мм`, img: () => quoteImg(rview) };
    }
    return { parts: built.parts, hardware: built.hardware, rules: m.rules, std: m.std, title: m.name, hasRoom: space === 'room' && !!RB, holes: holes(m, built), arts: (nm) => artsFor(blumNow(), nm),
      size: `${Math.round(m.W)} × ${Math.round(m.H)} × ${Math.round(m.D)} мм (ширина × высота × глубина)`, img: () => quoteImg(view) };
  },
  download: (n, d, t) => download(n, d, t),
});
const ws = createWorkshop($('#ws'), {
  get: () => {
    if (space === 'room' && RM && RB && (wsScope === 'room' || !editing)) {
      // всё помещение: детали всех модулей, присадка — по каждому модулю
      const drill = () => { const all = new Map(); for (const e of RB.items) if (e.built) for (const [k, h] of drillMap(e.m, e.built)) all.set(`${e.it.id}:${k}`, h); for (const p of RB.parts) if (!all.has(p.key)) all.set(p.key, []); return all; };
      return { m: roomAsProject(RM, RB), built: RB, room: true, hasRoom: !!editing, drill };
    }
    return { m, built, hasRoom: space === 'room' && !!RB };
  },
  commit: (fn) => commit(fn), goto3d: () => setTab('asm'),
  setScope: (v) => { wsScope = v; ws.render(); },
  setRule: (k, v) => { if (space === 'room' && RM && (wsScope === 'room' || !editing)) commitRoom((R) => { R.rules[k] = v; }); else commit((m) => { m.rules[k] = v; }); },
});

// ---------- Помещение ----------
const roomUI = createRoomUI({
  host: $('#room'),
  get: () => ({ R: RM, b: RB, sel: roomSel, issues: roomIssues, openIds: [...openSet] }),
  commit: (fn) => commitRoom(fn),
  onSelect: (id) => { roomSel = id; pickModule(id); renderRoomSide(); roomUI.render(); if (id) $('#specs').scrollTop = 0; },
  onEdit: (id) => enterModule(id),
  tpl: { list: () => TPL.list().filter((x) => x.t.kind === 'piece'), pic: (x) => TPL.pic(x), byId: (id) => TPL.byId(id) },
  onAi: (mode) => (mode === 'plan' ? aiGen.open('plan') : phRoom.open({ type: RM?.roomType || '' })),
  notify: (what) => { if (what === 'panel') renderPanel(); else if (what === 'specs') renderRoomSide(); else if (what === 'check') roomSub('check'); else if (what) showNote(what); },
});
// Тёмная тема: класс на body, фон 3D в обоих видах, выбор запоминается.
const THEMEKEY = 'mebel3d.theme';
function setTheme(dark) {
  document.body.classList.toggle('dark', dark);
  document.querySelectorAll('[data-act="theme"]').forEach((b) => b.setAttribute('aria-pressed', String(dark)));
  view.setDark(dark); rview?.setDark(dark);
  try { localStorage.setItem(THEMEKEY, dark ? 'dark' : 'light'); } catch (e) { /* нет хранилища */ }
}
const rview = createView(roomUI.viewHost, {
  onPick: (p) => { roomSel = p?.item || null; pickModule(roomSel); renderRoomSide(); roomUI.render(); if (roomSel) $('#specs').scrollTop = 0; },
  topOf: () => 64, roomDrag: { calc: roomUI.dragCalc, commit: roomUI.dragCommit },
  onHover: (p) => { const it = p.item && RM?.items.find((x) => x.id === p.item); if (!it) return null; const on = roomSel === it.id; return { on, item: it.id, cursor: on ? 'grab' : 'pointer', text: `${tr(it.name || itemName(it))}${on ? ` — ${tr('тяните, чтобы переставить')}` : ''}` }; },
  onPad: () => showNote('Похоже, у вас тачпад: двумя пальцами — сдвиг, щипком — ближе и дальше. Поменять можно в памятке «?».'),
});

// ---------- Загрузки (цвета и текстуры) ----------
// Фото декора → холст не больше 2048 px по длинной стороне. Огромные снимки (3685×7937 из пакета EGGER) иначе
// съедают память видеокарты, и при нескольких таких декорах часть текстур выходит чёрной; заодно CMYK/ICC/progressive
// JPEG перерисовываются в обычный RGB.
const PHOTO_MAX = 2048;
function fitPhoto(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) return null;
  const s = Math.min(1, PHOTO_MAX / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const libTexLoaded = new Map(); // 'lib:id' → подпись (имя + размер куска), чтобы не грузить картинку повторно
const libTexOk = new Set();
function syncLibTextures(list) {
  const keep = new Set();
  const jobs = [];
  for (const e of list.filter((x) => x.kind === 'texture')) {
    const k = `lib:${e.id}`, sig = `${e.name}|${e.tile.join('x')}`;
    keep.add(k); LIB_TEX_NAMES[k] = e.name;
    if (libTexLoaded.get(k) === sig) continue;
    libTexLoaded.set(k, sig);
    jobs.push(new Promise((ok) => {
      const img = new Image(); img.onload = () => { const c = fitPhoto(img); URL.revokeObjectURL(img.src); if (!c) { libTexOk.delete(k); return ok(); } registerLibTexture(k, { img: c, tile: e.tile, name: e.name }); libTexOk.add(k); ok(); }; img.onerror = () => { libTexOk.delete(k); ok(); };
      fileBlob(e, e.files[0]).then((bl) => { img.src = URL.createObjectURL(bl); }, ok);
    }));
  }
  for (const k of [...libTexLoaded.keys()]) if (!keep.has(k)) { libTexLoaded.delete(k); libTexOk.delete(k); delete LIB_TEX_NAMES[k]; forgetLibTexture(k); }
  for (const k of [...swCache.keys()]) if (k.startsWith('lib:')) swCache.delete(k);
  Promise.all(jobs).then(() => {
    // фото декора EGGER (в имени файла есть код, например H3157) сразу становится его текстурой;
    // только если картинка открылась — иначе декор остался бы белым
    const before = BRAND_DECORS.map((c) => DECORS[c].lib || '').join();
    linkDecorPhotos(list.filter((x) => libTexOk.has(`lib:${x.id}`)));
    if (jobs.length) forgetThingMats(); if (jobs.length || keep.size !== libTexLoaded.size || before !== BRAND_DECORS.map((c) => DECORS[c].lib || '').join()) { recompute(); render(); }
  });
}
// Свои шаблоны: изделие — новым проектом, секция и блок — в открытое изделие
const STDU = createStdUI({
  get: () => ({ m, built }), commit: (fn, o) => commit(fn, o), openModal: (t, h) => openModal(t, h), closeModal: () => closeModal(), get modal() { return modal; },
  note: (t) => showNote(t), download: (n, d, t) => download(n, d, t), refresh: () => { if (built) renderSpecs(); },
  replace: (fn) => { commit(() => { m = migrate(fn(m)); }); view.reframe(m); },
  // новые ошибки, которые появятся после правки (считаем на копии)
  errors: (fn) => { const c = JSON.parse(JSON.stringify(m)); fn(c); const w = solve(c), old = new Set(issues.map((i) => i.id)); return check(c, build(c), w).filter((i) => i.level === 'error' && !old.has(i.id)).map((i) => i.text); },
  changed: (c) => { solve(c); const s = summary(built, build(c)); return s.changed.length + s.added.length + s.removed.length; },
});
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-std]'); if (b) STDU.click(b); const t = e.target.closest?.('button[data-tp]'); if (t) TOP.click(t); });
const TPL = createTemplates({
  openModal: (t, h) => openModal(t, h), closeModal: () => closeModal(), get modal() { return modal; }, note: (t) => showNote(t),
  onChanged: () => { if (space === 'room' && tab === 'room') roomUI.render(); },
  onUse(t, name) {
    if (t.kind === 'piece') { setSpace('furn', null); commit(() => { m = pieceFrom(t); m.name = name; }); setTab('asm'); view.reframe(m); return; }
    if (t.kind === 'section') { if (m.type !== 'cabinet') { showNote('Секцию можно поставить только в шкаф или тумбу.'); return; } let at = 0; commit((m) => { at = insertSection(m, t); }); node = `sec:${at}`; view.select(hiIds()); render(); view.reframe(m); showNote(`Секция «${name}» поставлена справа.`); return; }
    if (t.kind === 'fill') {
      const k = curKey(), lv = k == null || m.type !== 'cabinet' ? '' : levelOf(k);
      if (lv !== t.level) { showNote(t.level === 'sec' ? 'Сначала выберите секцию, наполнение которой заменить.' : 'Сначала выберите отсек, наполнение которого заменить.'); return; }
      commit((m) => { swapFill(m, k, JSON.parse(JSON.stringify(t.g))); }); showNote(`«${name}» стоит на выбранном месте.`); return;
    }
    if (t.kind === 'ops') {
      const keys = (tab === 'parts' ? [PU.current()?.key] : sel).filter((k) => built.parts.some((p) => p.key === k && !p.prism));
      if (!keys.length) { showNote('Сначала выберите деталь, на которую поставить присадку.'); return; }
      commit((m) => applyOpsTpl(m, keys, t)); showNote(`Присадка «${name}» стоит на деталях: ${keys.length}.`); return;
    }
    let ids = []; commit((m) => { ids = insertBlock(m, built, t); }); setSel(ids); view.reframe(m); showNote(`Блок «${name}» стоит справа от изделия. Подвиньте его на место.`);
  },
});
const lib = createLibrary($('#lib'), {
  onNew: (k, s) => { setSpace('furn', null); commit(() => { m = newProduct(k, s ? { W: s[0], H: s[1], D: s[2] } : undefined); }); setTab('asm'); view.reframe(m); },
  onRoom: (row) => addToRoom(row), note: (t) => showNote(t),
  onTexture: (e, target) => { if (space === 'room' && !editing) setSpace('furn', null); commit((mm) => { mm.decor[target] = `#ffffff|lib:${e.id}`; }); setTab('asm'); },
  onChanged: (list) => syncLibTextures(list),
  swatch: (k, c) => texImg(k, c),
});
try { if (localStorage.getItem(THEMEKEY) === 'dark') setTheme(true); } catch (e) { /* нет хранилища */ }
// «Реалистично» в меню «Вид»: выбор запоминается (на слабом компьютере можно выключить)
// Свет: Студия / День (солнце в окне) / Вечер (лампы) — для обоих видов, запоминается
function setLight(v) {
  view.setLook({ light: v }); rview.setLook({ light: v });
  document.querySelectorAll('[data-look="light"]').forEach((x) => { x.value = v; });
  try { localStorage.setItem('mebel3d.light', v); } catch (e) { /* нет хранилища */ }
}
try { const l = localStorage.getItem('mebel3d.light'); if (l) setTimeout(() => setLight(l), 0); } catch (e) { /* нет хранилища */ }
try { if (localStorage.getItem('mebel3d.real') === '0') { view.setLook({ real: false }); rview.setLook({ real: false }); const c = document.querySelector('[data-look="real"]'); if (c) c.checked = false; document.querySelectorAll('[data-act="look-style"]').forEach((x) => { x.value = 'solid'; }); } } catch (e) { /* нет хранилища */ }
roomUI.setView(rview);
// Выбранный на плане модуль становится открытым модулем помещения: на вкладках «Модуль», «Дизайнер»,
// «Мастерская» этого рабочего места — он. Отдельное изделие («Изделие» вверху) при этом не меняется.
function pickModule(id) {
  const it = id && RM?.items.find((x) => x.id === id);
  if (space !== 'room') return;
  if (it && !it.m) { objFocus = id; if (editing) { editing = null; m = furn; sel = []; recompute(); } return; }
  objFocus = null;
  if (!it?.m || editing === id) return;
  editing = id; m = it.m; sel = []; wsScope = 'item';
  recompute(); view.reframe(m);
}
function renderRoomSide() { renderPanel(); renderSpecs(); renderIssueBadge(); }
function enterModule(id) {
  const it = RM?.items.find((x) => x.id === id);
  if (!it) return;
  if (space !== 'room') setSpace('room', null);
  if (!it.m) { editing = null; m = furn; objFocus = id; roomSel = id; sel = []; recompute(); setTab('asm'); render(); return; }
  objFocus = null;
  editing = id; roomSel = id; m = it.m; sel = []; wsScope = 'item';
  recompute(); setTab('asm'); render(); view.reframe(m);
}
// Убрать вещь из помещения (кнопка, клавиша Delete)
function delRoomItem(id) {
  const it = RM?.items.find((x) => x.id === id);
  if (!it) return;
  if (objFocus === id) objFocus = null;
  if (roomSel === id) roomSel = null;
  commitRoom((R) => { R.items = R.items.filter((x) => x.id !== id); });
  if (MODULE_TABS.includes(tab) && !editing && !objIt()) setTab('room');
  showNote(`«${itemName(it)}» убрано из помещения. Вернуть — «Отменить» (Ctrl+Z).`);
}
// Покупная вещь отдельно: та же вещь, что в помещении, одна на подиуме
function showObj3d(it) {
  const d = dimsOf(it), pad = 900;
  const c = { ...JSON.parse(JSON.stringify(it)), wall: 'free', cx: (d.W + 2 * pad) / 2, cz: (d.D + 2 * pad) / 2, rot: 0, y: 0 };
  const R2 = { ...RM, room: { W: d.W + 2 * pad, D: d.D + 2 * pad, H: Math.max(d.H + 600, 1500) }, items: [c], openings: [], cols: [], marks: [] };
  view.updateRoom(R2, buildRoom(R2), { walls: false, floor: roomFloor(RM) });
}
function objKind(it) {
  if (it.lib) return { e: null, text: 'Старая загруженная модель — показана коробкой. Замените её изделием из каталога.' };
  return { e: null, text: it.thing ? 'Вещь из 3D-библиотеки' : it.a ? 'Техника или мебель для плана' : 'Вещь для плана' };
}
function objCardHtml(it) {
  const d = dimsOf(it), k = objKind(it), e = k.e;
  const rr = (v) => Math.round(v || 0);
  return `<div class="objcard"><div class="oc-in">
    <div class="oc-head">${e?.thumb ? `<img src="${esc(e.thumb)}" alt="">` : ''}<div><h2>${esc(itemName(it))}</h2><p class="hint">${k.text}</p></div></div>
    <div class="dims"><label>Ширина<input type="number" data-oc="W" value="${rr(d.W)}"></label><label>Высота<input type="number" data-oc="H" value="${rr(d.H)}"></label><label>Глубина<input type="number" data-oc="D" value="${rr(d.D)}"></label><label>От пола<input type="number" data-oc="y" value="${rr(it.y)}"></label></div>
    <div class="row2"><button data-act="oc-rot">↻ Повернуть</button><button data-act="oc-dup">Копия рядом</button><button data-act="oc-plan">Показать на плане</button><button class="danger" data-act="obj-del">Удалить</button></div>
    <p class="hint">Покупная вещь: в раскрой, чертежи и присадку не входит. В помещении её можно двигать мышью и менять размер здесь.</p>
  </div></div>`;
}
// Копия модуля → новое отдельное изделие (в «Изделие»); в помещении модуль остаётся как был
async function moduleToFurn() {
  const it = editItem();
  if (!it?.m) return;
  const c = JSON.parse(JSON.stringify(it.m));
  delete c.pid; c.name = itemName(it);
  await autosave();
  setSpace('furn', null);
  pushUndo();
  m = migrate(c); furn = m;
  recompute();
  born.delete(furn.pid); // сделано нарочно — сохранить сразу
  scheduleSave();
  setTab('asm'); render(); view.reframe(m);
  showNote(`«${c.name}» скопирован в «Изделие» как отдельный проект. В помещении модуль остался без изменений.`);
}

// полка или перегородка сдвинута: соседние размеры меняются, общий — нет
const showInTree = () => $('#panel .tr-it[aria-pressed=true], #panel .tr-n.on')?.scrollIntoView({ block: 'center' });
function shiftPart({ kind, sec, si, ci, d }) {
  commit((m) => {
    if (kind === 'shelf') { const S = sectionAt(m, sec), cs = S.comps; cs[ci].h += d; cs[ci + 1].h -= d; cs[ci].fixed = true; S.preset = 'custom'; }
    else { const up = sec.replace(/-?s\d+$/, ''), ss = up ? compAt(m, up).sub : m.sections; ss[si - 1].w += d; ss[si].w -= d; ss[si - 1].fixed = true; }
  });
}
function onPick(p, o = {}) {
  if (paint.on && p) {
    // пипетка: взять отделку с детали в кисть
    if (paint.pip) { if (!p.hw) { paint.color = m.paint[p.key] || p.decor || 'white'; paint.pip = false; } renderPaintBar(); view.select(null); return; }
    if (p.hw) return;
    paint.open = false;
    paint.recent = [paint.color, ...paint.recent.filter((v) => v !== paint.color)].slice(0, 8);
    const keys = paint.scope === 'one' ? [p.key] : paint.scope === 'same' ? sameParts(built.parts, p).map((x) => x.key) : built.parts.filter((x) => x.group === p.group).map((x) => x.key);
    commit((m) => { keys.forEach((k) => { m.paint[k] = paint.color; }); });
    view.select(null);
    return;
  }
  if (p?.hw) { sel = []; node = null; hwSel = p.hw; view.select(p.id); syncLevel(); renderPanel(); renderSpecs(); return; }
  if (!p) { if (!o.add) setSel([]); return; }
  // шкаф: щелчок выбирает предмет того же уровня (сначала — изделие), двойной — глубже; Ctrl/⌘ — сразу деталь
  if (!o.add && levelsOn() && p.key && !p.hand && EU.pickKeys(p.key).length < 2) {
    if (ui.byLevel) { selectKey(pick(curPath(), pathAt(m, p, o.pt), false)); return; }
    selectKey(direct(curKey(), pathOf(m, p.key))); showInTree(); return;
  }
  const ks = p.key ? EU.pickKeys(p.key) : [p.key], all = ks.every((k) => sel.includes(k));
  if (o.add) setSel(all ? sel.filter((k) => !ks.includes(k)) : [...new Set([...sel, ...ks])]);
  else setSel(all && sel.length === ks.length && EU.S.tool === 'sel' ? [] : ks);
}
const selParts = () => sel.map((k) => built.parts.find((p) => p.key === k)).filter(Boolean);
// ---------- Уровни ----------
const levelsOn = () => m.type === 'cabinet' && tab === 'asm' && EU.S.tool === 'sel' && !paint.on && !document.body.classList.contains('pres') && !objIt();
// что выбрано: '' — изделие, ключ узла или детали; null — ничего или группа
const curKey = () => (sel.length === 1 ? sel[0] : sel.length ? null : nkey(node));
const curPath = () => { const k = curKey(); return k ? pathOf(m, k) : ['']; };
function selectKey(k) {
  if (k && !isNode(k)) { setSel([k]); return; }
  sel = []; hwSel = null; node = k == null ? null : nid(k);
  if (k) for (const q of chain(k)) treeOpen.add(nid(q));
  saveTree(); view.select(hiIds()); EU.sync(); renderPanel(); renderSpecs(); syncLevel();
}
function dblPick(p, pt) {
  if (!p.key || p.hw) return false;
  if (!levelsOn()) return EU.dbl(p.key);
  if (p.hand || EU.pickKeys(p.key).length > 1) return EU.dbl(p.key) || true;
  // двойной щелчок: дверь или ящик — открыть и закрыть, остальное — показать крупно
  if (!ui.byLevel) {
    const d = DRW.exec(p.key)?.[1], id = d || (/^Дверь/.test(p.name) ? p.key : null);
    selectKey(direct(null, pathOf(m, p.key)));
    if (id) view.toggleDoors([id]); else view.focus([p.key]);
    EU.sync(); return true;
  }
  const path = pathAt(m, p, pt), k = curKey();
  if (k && k === path[path.length - 1]) { setTab('parts'); return true; } // дальше — сама панель: отверстия, пазы, кромка
  selectKey(pick(curPath(), path, true)); return true;
}
// рамка и приглушение в 3D, строка пути
function syncLevel() {
  const on = tab === 'asm' && m.type === 'cabinet' && !objIt() && !document.body.classList.contains('pres'), k = curKey(), sc = LV.scope();
  $('#crumbs').innerHTML = on || (tab === 'asm' && !objIt()) ? LV.crumbs() : '';
  const jn = on && hwSel?.joint && !paint.on ? built.joints.find((j) => j.id === hwSel.joint) : null;
  if (jn) { view.setLevel({ box: null, keep: new Set([jn.end.key, jn.face.key]), adds: [] }); return; }
  syncKnobs();
  if (!on || k == null || paint.on || EU.S.tool !== 'sel') { view.setLevel(null); return; }
  const fade = !sc && !!view.look().fade;
  view.setLevel({ box: isNode(k) && !isDrw(k) && k !== '' ? boxOf(m, built, k) : null, keep: fade ? keepOf(m, built, k) : null, cover: fade ? null : coverOf(m, built, k), adds: emptyIn(m, k) });
}
const isDrw = (k) => /-[di]\d+$/.test(k || '');
const sz3 = (b) => b.map((v) => Math.round(v)).filter((v) => v > 0).join(' × ');
// что выберет щелчок: имя и размеры у курсора, рамка на самой детали
function hoverInfo(p, pt) {
  if (objIt() || document.body.classList.contains('pres')) return null;
  if (p.hw) return paint.on ? null : { text: tr(p.hw.name || p.hw.label || 'Фурнитура') };
  if (!p.key) return null;
  let k = p.key;
  if (levelsOn() && !p.hand && EU.pickKeys(p.key).length < 2) k = ui.byLevel ? pick(curPath(), pathAt(m, p, pt), false) : direct(curKey(), pathOf(m, p.key));
  const node = isNode(k), keys = node ? partsOf(m, built, k).map((x) => x.key) : EU.pickKeys(k), b = node ? boxOf(m, built, k) : p.box, on = k === curKey();
  const name = k === '' ? PRODUCTS[m.kind]?.name || 'Изделие' : node ? LV.crumbName(k) : labelOf(k) || p.name;
  const grab = on && /-(shelf\d+|partition)$/.test(k);
  return { on, keys: node && b && !isDrw(k) ? null : keys, text: `${tr(name)} · ${sz3(b.slice(3))}${grab ? ` — ${tr('тяните, чтобы переставить')}` : ''}`, cursor: paint.on ? '' : grab ? (/partition$/.test(k) ? 'ew-resize' : 'ns-resize') : 'pointer' };
}
// панель рядом с выбранным
function barCtx() {
  if (tab !== 'asm' || objIt() || paint.on || hwSel) return null;
  const k = curKey(); if (!sel.length && !k) return null;
  const node = k != null && isNode(k), keys = node ? partsOf(m, built, k).map((p) => p.key) : sel, ps = keys.map((x) => built.parts.find((p) => p.key === x)).filter(Boolean); if (!ps.length) return null;
  const ids = openIds(), up = k && m.type === 'cabinet' ? parentOf(m, k) : null, b = node ? boxOf(m, built, k) : ps.length === 1 ? ps[0].box : null;
  return { keys, name: node ? LV.crumbName(k) : sel.length > 1 ? plural(sel.length, 'деталь', 'детали', 'деталей') : labelOf(sel[0]) || ps[0].name, size: b ? sz3(b.slice(3)) : '', open: ids.length ? view.openKeys(ids) : null,
    add: node && /-c\d+$/.test(k) && !compAt(m, k)?.sub?.length, up: up == null ? '' : up === '' ? PRODUCTS[m.kind]?.name || 'Изделие' : LV.crumbName(up), at: node && b && !isDrw(k) ? { box: b } : { keys } };
}
// двери и ящики выбранного: сама дверь, ящик, у секции — все её фасады
function openIds() {
  const k = curKey(), ks = k ? partsOf(m, built, k).concat(built.parts.filter((p) => p.key === k)) : sel.length ? selParts() : [];
  return [...new Set(ks.map((p) => DRW.exec(p.key)?.[1] || (p.name === 'Дверь' || p.name === 'Дверь-купе' ? p.key : null)).filter(Boolean))];
}
function barAct(a) {
  const k = curKey();
  if (a === 'open') { const ids = openIds(); if (ids.length) view.toggleDoors(ids); EU.sync(); }
  if (a === 'up' && k) selectKey(parentOf(m, k));
  if (a === 'guides') { syncKnobs(); return; }
  if (a === 'edit') setTab('parts');
  if (a === 'add' && k) { const r = $('#valbar [data-ed="x-add"]').getBoundingClientRect(); LV.openAdd(k, r.left, r.bottom + 10); }
}
// ручки с числами: у всего изделия — ширина, высота, глубина; у выбранной полки или перегородки — её место
function syncKnobs() {
  const k = curKey();
  if (tab === 'asm' && EU.S.tool === 'guide' && !objIt() && view.edit.st.guides !== false) { // разметка: ручка на каждой отметке
    const lim = [m.W, m.H, m.D], seen = {};
    view.setKnobs(guideMarks(m).map((q) => {
      const g = m.guides.find((x) => x.id === q.id), f = seen[q.id] ? 'at2' : 'at'; seen[q.id] = 1;
      const at = g.k === 'line' ? [0, 1, 2].map((i) => (i === g.ax ? lim[i] * (f === 'at' ? 0.35 : 0.65) : i === [0, 1, 2].find((j) => j !== g.ax) ? g.at : g.at2)) : [m.W + 60, m.H * 0.72, m.D].map((v, i) => (i === g.ax ? g.at : v));
      return { id: `${q.id}${f}`, axis: q.ax, at, text: mm(q.at), title: 'Линия разметки: тяните или впишите место в строке под моделью. Alt — без шага 5 мм',
        live: (d, alt) => { const st = alt ? 1 : 5, v = Math.round((q.at + d) / st) * st; return { d: v - q.at, text: mm(v) }; }, done: (d) => { if (Math.abs(d) > 0.05) commit((x) => { setGuide(x, q.id, f, q.at + d); }); view.edit.refresh(); syncKnobs(); },
        click: () => { const i = $(`#valbar [data-ed-in="g:${q.id}:${f}"]`); i?.focus(); i?.select(); } };
    })); return;
  }
  if (tab !== 'asm' || objIt() || paint.on || hwSel || EU.S.tool !== 'sel' || document.body.classList.contains('pres') || view.isHolo() || view.look().explode) { view.setKnobs(null); return; }
  if (!sel.length && !k) {
    if (m.type === 'free') { view.setKnobs(null); return; }
    const dim = (id, axis, at, title) => ({ id, axis, at, title, text: String(Math.round(m[id])),
      live: (d, alt) => { const st = alt ? 1 : 10, v = Math.max(100, Math.min(6000, Math.round((m[id] + d) / st) * st)), q = { W: m.W, H: m.H, D: m.D, [id]: v }; return { d: v - m[id], text: String(v), box: [0, 0, 0, q.W, q.H, q.D] }; },
      done: (d) => { if (Math.abs(d) > 0.5) commit((q) => { q[id] = Math.round(q[id] + d); }); syncKnobs(); }, click: (x, y) => LV.askDim({ v: m[id], path: id }, x, y) });
    view.setKnobs([dim('W', 0, [m.W + 70, m.H * 0.5, m.D], 'Ширина: тяните или щёлкните и введите число'), dim('H', 1, [m.W * 0.5, m.H + 70, m.D], 'Высота: тяните или щёлкните и введите число'), dim('D', 2, [m.W * 0.5, 0, m.D + 130], 'Глубина: тяните или щёлкните и введите число')]);
    return;
  }
  const p = sel.length === 1 && built.parts.find((x) => x.key === sel[0]), q = p && view.shiftOf(p.key, 0, true);
  if (!q) { view.setKnobs(null); return; }
  const v = q.mv.axis === 'y', b = p.box;
  view.setKnobs([{ id: 'part', axis: v ? 1 : 0, move: p.key, at: [b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5]], text: v ? String(Math.round(b[1])) : String(Math.round(b[0])), title: v ? 'Тяните вверх или вниз. Alt — без шага 32 мм' : 'Тяните влево или вправо. Alt — без шага',
    live: (d, alt) => { const r = view.shiftOf(p.key, d, alt); return r && { d: r.d, text: r.text }; }, done: (d) => { if (Math.abs(d) > 0.5) shiftPart({ ...q.mv, d }); else syncLevel(); } }]);
}
// показать результат правки в 3D, ничего не меняя; null — вернуть как есть
function previewEdit(fn) {
  if (!fn) { view.update(m, built); view.select(hiIds()); syncLevel(); return; }
  try { const c = JSON.parse(JSON.stringify(m)); fn(c); solve(c); view.setLevel(null); view.update(c, build(c)); } catch (e) { /* не получилось показать — останется текущее */ }
}
const LV = createLevelUI({
  get: () => ({ m, built, cur: curKey(), deep: !!ui.byLevel, rootName: space === 'room' ? editItem()?.name || PRODUCTS[m.kind]?.name || 'Изделие' : PRODUCTS[m.kind]?.name || 'Изделие', top: space === 'room' ? RM?.name || '' : '', goTop: () => setTab('room'),
    isOpen: (k) => openSet.has(k), refresh: () => { view.select(hiIds()); renderSpecs(); syncLevel(); } }),
  commit: (fn) => commit(fn), select: (k) => selectKey(k), labelOf: (k) => labelOf(k), note: (t) => showNote(t), preview: previewEdit, block: (k) => BL.html(k),
});
const BL = createBlockUI({
  get: () => ({ m, built }), commit: (fn) => commit(fn), note: (t) => showNote(t), openModal: (t, h) => openModal(t, h), closeModal: () => closeModal(), get modal() { return modal; },
  nameOf: (k) => nodeName(k), templates: () => TPL.list(), pic: (t) => TPL.svg(t), saveTpl: (t, n) => TPL.askSave(t, n),
  showParts: (keys) => { const s = keys.flatMap((k) => partsOf(m, built, k).map((p) => p.key)); setSel([...new Set(s)]); showNote(`Выделено копий: ${keys.length}.`); },
});
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-bk]'); if (b) { e.preventDefault(); BL.click(b); } });
document.addEventListener('change', (e) => { if (e.target.dataset?.bks) BL.change(e.target); });
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-lv]'); if (b) { e.preventDefault(); LV.click(b); } });
// Enter в поле размера секции или отсека закрепляет его, даже если число не изменилось
document.addEventListener('keydown', (e) => { const t = e.target; if (e.key === 'Enter' && t.dataset?.lvs === 'v0' && t.value === t.defaultValue) LV.change(t); });
document.addEventListener('change', (e) => { if (e.target.dataset?.lvs || e.target.dataset?.lvp) LV.change(e.target); });
function setSel(keys) { if (keys.length !== 1 || keys[0] !== sel[0]) LV.clearScope(); sel = keys; hwSel = null; node = null; syncLevel(); view.select(hiIds()); EU.sync(); renderPanel(); if (tab === 'parts' && !objIt()) renderParts(); else renderSpecs(); }

// ---------- Левая панель ----------
const JOINTS = Object.fromEntries(Object.entries(JOINT_NAMES).filter(([k]) => k !== 'none'));
const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.name)}</option>`).join('');
const lock = (fixed, act, attrs) => `<button class="lock ${fixed ? 'on' : ''}" data-act="${act}" ${attrs} title="${fixed ? 'Зафиксировано' : 'Тянется'}" aria-pressed="${fixed}">${fixed ? 'фикс' : 'тянется'}</button>`;
const numIn = (label, k, v, act = 'rule') => `<label>${label}<input type="number" step="any" data-act="${act}" data-k="${k}" value="${v}"></label>`;

// Деление: число частей, доли (1:2:1) или размеры (600; *)
const SPLIT_HINT = '3 — поровну · 1:2:1 — доли · 600; * — размеры';
let splitErr = '', splitAt = '';
const splitHtml = (s, si) => `<div class="dvd"><span class="cap">Разделить</span><select data-split-at aria-label="Что разделить"><option value="">Секцию — перегородками (${n1(s.w)} мм)</option>${s.comps.map((c, ci) => `<option value="${ci}" ${splitAt === String(ci) ? 'selected' : ''}>Отсек ${ci + 1} — полками (${n1(c.h)} мм)</option>`).join('')}</select>
    <div class="dvd-r"><input type="text" data-split-t placeholder="1:2:1" autocomplete="off" aria-label="На сколько частей, доли или размеры"><button data-act="split-go" data-s="${si}">Разделить</button></div><p class="hint">${SPLIT_HINT}</p>${splitErr ? `<p class="hint bad" role="alert">${esc(splitErr)}</p>` : ''}</div>`;
const shareHtml = () => (m.sections.length < 2 ? '' : more('share', `<span class="ins-mn"><b>Секции: ${m.sections.length}</b><small>${m.sections.map((s) => n1(s.w)).join(' · ')} мм</small></span>`, `<div class="dvd-r"><input type="text" data-share-t placeholder="${m.sections.map(() => 1).join(':')}" autocomplete="off" aria-label="Доли или размеры секций"><button data-act="share-go">Применить</button><button data-act="share-eq">Поровну</button></div><p class="hint">Доли через «:» (1:2) или размеры через «;» (600; *).</p>${splitErr ? `<p class="hint bad" role="alert">${esc(splitErr)}</p>` : ''}`));
// с чем деталь соединена и кто кого накрывает в углу
function jointsHtml(p) {
  const js = (built.joints || []).filter((j) => j.end.key === p.key || j.face.key === p.key);
  if (!js.length) return '';
  return more('joints', `Соединения: ${js.length}`, `<div class="jn-list">${js.map((j) => { const end = j.end.key === p.key, o = end ? j.face : j.end; return `<div class="jn"><span><b>${esc(labelOf(o.key))}</b><small>${JOINT_NAMES[j.kind]}${j.pts.length ? ` × ${j.pts.length}` : ''} · ${end ? 'эта деталь упирается торцом' : 'эта деталь накрывает'}</small></span><button data-act="j-open" data-j="${esc(j.id)}" class="jn-ed" title="Вид крепежа, шаг, отступ, точные места">Настроить</button><button data-act="j-flip" data-j="${esc(j.id)}" title="Поменять, какая деталь накрывает другую в этом углу">⇄</button></div>`; }).join('')}</div><p class="hint">⇄ меняет, какая деталь идёт до края, а какая упирается в неё.</p>`);
}
function secHtml(s, si) {
  return `
    <div class="sec">
      <div class="dims two">
        <label>Створок на дверь<select data-act="leaves" data-s="${si}">${[1, 2, 3].map((k) => `<option ${k === s.leaves ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        ${m.type === 'cabinet' && !m.island ? `<label title="Короб, труба или колонна за секцией: секция станет мельче, фасады останутся на одной линии">Отступ от стены, мм<input type="number" min="0" data-act="sec-step" data-s="${si}" value="${Math.round(s.step || 0)}"></label>
        ${m.rules.doors === 'slide' ? '' : `<label title="Секция мельче остальных спереди: её фасады отступают вглубь, соседняя секция выступает">Мельче спереди, мм<input type="number" min="0" data-act="sec-stepf" data-s="${si}" value="${Math.round(s.stepF || 0)}"></label>`}` : ''}
      </div>
      ${m.type === 'cabinet' && !m.island ? `<label class="tog" title="Место для ног, стиральной машины, велосипеда: у секции нет дна и цоколя, перегородки стоят на полу"><input type="checkbox" data-act="sec-knee" data-s="${si}" ${s.knee ? 'checked' : ''} ${m.slope || m.rules.base === 'none' ? 'disabled' : ''}> Без дна, до пола</label>` : ''}
      <div class="comps">
        ${s.comps.map((c, ci) => ({ c, ci })).reverse().map(({ c, ci }) => `
        <div class="comp">
          <button class="cn" data-lv="go" data-k="s${si}-c${ci}" title="Открыть отсек" aria-label="Открыть отсек ${ci + 1}">${ci + 1}</button>
          <input type="number" class="ch" data-act="comp-h" data-s="${si}" data-c="${ci}" value="${Math.round(c.h)}" aria-label="Высота отсека ${ci + 1}">
          ${lock(c.fixed, 'comp-lock', `data-s="${si}" data-c="${ci}"`)}
          <button class="x" data-act="del-comp" data-s="${si}" data-c="${ci}" ${s.comps.length < 2 ? 'disabled' : ''} aria-label="Удалить отсек">×</button>
          ${c.sub?.length ? `<div class="fr"><button class="cn-sub" data-lv="go" data-k="s${si}-c${ci}">Разделён на секции: ${c.sub.length}</button></div>` : `<div class="fr">
            <select data-act="fill" data-s="${si}" data-c="${ci}" aria-label="Наполнение">${opt(FILLS, c.fill)}</select>
            ${c.fill === 'drawers' ? `<input type="number" class="nd" min="1" max="8" data-act="ndr" data-s="${si}" data-c="${ci}" value="${c.drawers}" aria-label="Количество ящиков" title="Ящиков">` : ''}
            <select data-act="front" data-s="${si}" data-c="${ci}" aria-label="Фасад">${opt(FRONTS, c.front)}</select>
          </div>`}
          ${ci < s.comps.length - 1 ? `<div class="fr"><select data-act="shelf-kind" data-s="${si}" data-c="${ci}" aria-label="Полка над отсеком" title="Полка над отсеком">${opt({ '': 'Полка сверху: жёсткая', adj: 'Полка сверху: съёмная', glass: 'Полка сверху: стекло' }, c.shelf || '')}</select></div>` : ''}
          ${c.fill === 'drawers' && c.drawers > 1 ? `<div class="fr"><input type="text" data-act="dr-h" data-s="${si}" data-c="${ci}" value="${(c.dh || []).some((v) => v > 0) ? c.dh.map((v) => v || '-').join('; ') : ''}" placeholder="Высоты ящиков: поровну" aria-label="Высоты фасадов ящиков снизу вверх" title="Высоты фасадов снизу вверх через точку с запятой, прочерк — из остатка: 140; 140; -"></div>` : ''}
        </div>`).join('')}
      </div>
      <button class="add" data-act="add-comp" data-s="${si}">+ отсек сверху</button>
      ${splitHtml(s, si)}
      ${m.sections.length > 1 ? `<button class="del-sec" data-act="del-sec" data-s="${si}">Удалить секцию</button>` : ''}
    </div>`;
}

function renderPanel() {
  if (roomSide()) { $('#panel').innerHTML = roomUI.panelHtml(); fillPics($('#panel')); return; }
  $('#panel').innerHTML = treeHtml();
}

// ---------- Простой режим: путь по шагам, лишнее спрятано под «Подробнее» ----------
const simple = () => ui.mode !== 'full';
const openSet = new Set(ui.open || []);
// Замеры ниши: 3 по ширине и 3 по высоте — стены и потолок редко ровные
function nicheHtml() {
  const n = m.niche || {}, f = (k, i, lbl) => `<label>${lbl}<input type="number" data-act="niche" data-k="${k}" data-i="${i}" value="${n[k]?.[i] > 0 ? Math.round(n[k][i]) : ''}" placeholder="—"></label>`;
  const set = [...(n.w || []), ...(n.h || [])].some((x) => x > 0);
  return more('niche', `Встраивается в нишу — замеры${set ? ' ✓' : ''}`, `
    <p class="hint">Замерьте место в трёх точках. Изделие проверится по самому узкому месту с зазором ${NICHE_GAP} мм, а высокий шкаф — ещё и на подъём под потолок.</p>
    <h3 class="cl">Ширина ниши</h3><div class="dims">${f('w', 0, 'Вверху')}${f('w', 1, 'В середине')}${f('w', 2, 'Внизу')}</div>
    <h3 class="cl">Высота ниши</h3><div class="dims">${f('h', 0, 'Слева')}${f('h', 1, 'В середине')}${f('h', 2, 'Справа')}</div>
    ${set ? '<button class="wide" data-act="niche-clear">Убрать замеры</button>' : ''}`);
}
// Скат потолка: низкая сторона и высота с неё
function slopeHtml() {
  if (m.type !== 'cabinet' || m.island) return '';
  const s = m.slope, L = s && slopeOn(m) ? slopeLine(m, built.parts.find((p) => p.key === 'top')?.T) : null, why = slopeWhy(m);
  return more('slope', `Под скатом потолка${s ? ' ✓' : ''}`, `
    <p class="hint">Высота изделия — с высокой стороны. Крыша станет наклонной, боковины, задняя стенка и двери обрежутся по скату.</p>
    <div class="dims two"><label>Низкая сторона<select data-act="slope-side">${opt({ '': 'Ската нет', r: 'Справа', l: 'Слева' }, s?.side || '')}</select></label>
    ${s ? `<label>Высота там, мм<input type="number" data-act="slope-h" min="300" value="${Math.round(s.h)}"></label>` : ''}</div>
    ${s && why ? `<p class="hint warn">${why}</p>` : L ? `<p class="hint">Наклон ${n1(L.deg)}°, крыша по скату ${n1(L.len)} мм.</p>` : ''}`);
}
const styleAttr = (k, v) => `data-act="style" data-k="${k}" data-v="${v}"`;
const more = (id, title, body) => `<details class="more" data-open="${id}" ${openSet.has(id) ? 'open' : ''}><summary>${title}</summary><div class="more-in">${body}</div></details>`;
const decorName = (v) => decorInfo(v)?.name || '';
const swatches = (k, cur) => `${decorPal(cur, (dk) => `data-act="decor-b" data-k="${k}" data-c="${dk}"`)}<span class="hint">${esc(DECORS[cur]?.name || '')}</span>`;
const presetNames = () => Object.fromEntries(Object.entries(SECTION_PRESETS).map(([k, v]) => [k, v.name]));

// у изделия «с нуля» габариты считаются по деталям — здесь только показываем
const freeDimsHtml = () => `<div class="ins-grid3">${[['Ширина', 'W'], ['Высота', 'H'], ['Глубина', 'D']].map(([l, k], i) => `<label>${l}<input type="text" inputmode="decimal" data-act="free-dim" data-k="${i}" value="${mm(Math.round(m[k] * 10) / 10)}" title="Сквозные детали удлинятся, остальные сдвинутся" ${m.free.length ? '' : 'disabled'}></label>`).join('')}</div><button data-act="goto-free">Детали — во вкладке «С нуля»</button>`;

// Остров с круглым торцом: торцы, облицовка, столешница, стулья
const ISL_CLAD = { flute: 'Рифлёная (рейки)', flat: 'Гладкая' };
const ISL_DOORS = { 2: 'Две гнутые двери', 0: 'Глухая облицовка' };
function islandHtml() {
  if (!m.island) return '';
  const I = { ...ISLAND_DEFAULT, ...m.island };
  const n = (label, k, v, attrs = '') => `<label>${label}<input type="number" step="any" data-act="isl" data-k="${k}" value="${v}" ${attrs}></label>`;
  return `<section class="blk">${more('island', 'Остров: торцы, облицовка, столешница', `
    <div class="dims two"><label>Торцы<select data-act="isl-s" data-k="ends">${opt(ISLAND_ENDS, I.ends)}</select></label>
      <label>В круглом торце<select data-act="isl-s" data-k="endDoors">${opt(ISL_DOORS, String(I.endDoors))}</select></label></div>
    <div class="dims two">${n('Полок в торце', 'endShelves', I.endShelves, 'min="0" max="4"')}${n('Свес для сидения', 'seat', I.seat, 'min="0" max="600"')}</div>
    <div class="dims two"><label>Облицовка<select data-act="isl-s" data-k="clad">${opt(ISL_CLAD, I.clad)}</select></label><span></span></div>
    ${I.clad === 'flute' ? `<div class="dims three">${n('Рейка, мм', 'rib', I.rib, 'min="8"')}${n('Глубина, мм', 'ribDepth', I.ribDepth, 'min="1"')}${n('Зазор, мм', 'ribGap', I.ribGap, 'min="0"')}</div>` : ''}
    <div class="dims two"><label class="tog"><input type="checkbox" data-act="isl-b" data-k="hob" ${I.hob ? 'checked' : ''}> Варочная панель</label>
      ${n('Барные стулья (для вида)', 'stools', I.stools, 'min="0" max="6"')}</div>
    <p class="hint">Круглый торец: дно, крыша и полки — фрезеровка на ЧПУ (контур в DXF), двери и цоколь — гнутые (радиус и развёртка в списке деталей). Стулья пока только для вида — эксперимент.</p>`)}</section>`;
}
// Угловой модуль: вид, сторона, глубина плеча, полки, петли
function cornerHtml() {
  if (m.type !== 'corner') return '';
  const C = cornerOf(m), n = (label, k, v, a = '') => `<label>${label}<input type="number" step="any" data-act="cor" data-k="${k}" value="${mm(v)}" ${a}></label>`, s = (label, k, o, v) => `<label>${label}<select data-act="cor-s" data-k="${k}">${opt(o, v)}</select></label>`, two = twoWalls(m);
  return `${cap('Угловой модуль')}<div class="dims two">${s('Вид', 'k', CORNER_KINDS, C.k)}${s(C.k === 'end' ? 'Глубокая сторона' : 'Угол комнаты', 'side', { l: 'Слева', r: 'Справа' }, C.side)}
      ${two ? n('Глубина у стен', 'd', C.d, 'min="150"') : C.k === 'end' ? n('Глубина торца', 'd', C.d, 'min="100"') : n('До двери от угла', 'blind', C.blind, 'min="150"')}${n('Полок', 'shelves', C.shelves, 'min="0" max="8"')}
      ${s('Петли', 'hinge', two ? { r: 'У задней стены', l: 'У боковой стены' } : { r: C.k === 'end' ? 'На торцевом боку' : 'На дальнем боку', l: C.k === 'end' ? 'На глубоком боку' : 'У стыка' }, C.hinge)}</div>
    <p class="hint">${{ L: 'Две створки складываются и открываются вместе — виден весь угол.', diag: 'Одна дверь под углом. Столешница над ней срезана по той же линии.', blind: 'Часть модуля уходит за соседний ряд и закрыта фальшпанелью.', end: 'Боковая сторона короче, фасад идёт наискосок — удобно у прохода.' }[C.k]}</p>`;
}
const cornerConstr = () => { const r = m.rules; return `${r.base === 'none' ? hangHtml() : ''}<div class="dims two"><label>Основание<select data-act="rule-s" data-k="base">${opt(BASES, r.base)}</select></label>${r.base === 'none' ? '<span></span>' : numIn('Высота опор', 'legH', r.legH)}
    <label>Верх<select data-act="rule-s" data-k="top">${opt(TOPS_MIN, r.top)}</select></label>${r.top === 'countertop' ? numIn('Толщина столешницы', 'topT', r.topT) : '<span></span>'}</div>
    <label>Крепёж корпуса<select data-act="rule-s" data-k="joint">${opt(JOINTS, r.joint || 'confirmat')}</select></label><div class="row2"><button data-act="open-rules">Правила…</button></div>`; };
// цвета деталей острова: столешница, облицовка, цоколь
const islandColors = (h) => (m.island ? [['top', 'Столешница'], ['clad', 'Облицовка'], ['trim', 'Цоколь']].map(([k, name]) => h(k, name)).join('') : '');
document.addEventListener('toggle', (e) => {
  const id = e.target.dataset?.open;
  if (!id) return;
  e.target.open ? openSet.add(id) : openSet.delete(id);
  ui.open = [...openSet]; saveUi();
}, true);

// ---------- Стартовый экран ----------
function openStart() { setTab('home'); }
// режимы большой «зоны для файла» на Главной: что перетащить и что получится
const HMODE = {
  piece: { h: ['Перетащите эскиз, чертёж или фото —', 'получите 3D с фурнитурой'], p: 'Размеры, секции, двери и ящики распознаются сами. Петли и направляющие подбираются по правилам мастерской.', a: [['file', 'Выбрать файл'], ['ai-piece', 'По фото через ИИ']] },
  room: { h: ['Перетащите фото комнаты —', 'получите комнату в 3D'], p: 'Отметьте на снимке углы комнаты и впишите один настоящий размер — остальные программа посчитает. Мебель и окна может отметить ИИ.', a: [['ai-room', 'Выбрать фото'], ['room', 'Пустое помещение']] },
  plan: { h: ['Перетащите план квартиры —', 'получите комнаты с размерами'], p: 'План от застройщика, скан или PDF. Каждую комнату потом можно обставить.', a: [['file', 'Выбрать план']] },
};
// плитки «Или начните с готового»: группы разделов каталога
const HCATS = [['Шкафы и гардеробные', ['Шкафы', 'Гардеробная', 'Прихожая']], ['Кухни', ['Кухня: нижние', 'Кухня: верхние', 'Кухня: пеналы и острова']], ['Спальня и кровати', ['Спальня', 'Кровати']],
  ['Гостиная и стеллажи', ['Гостиная', 'Стеллажи и полки']], ['Столы и рабочее место', ['Столы', 'Рабочее место', 'Офис']], ['Ванная и детская', ['Ванная', 'Детская']],
  ['Хозяйство и питомцы', ['Хозяйство и питомцы']], ['Магазин, кафе, панели', ['Магазин и кафе', 'Панели и перегородки']]];
const home = { mode: 'piece', q: '', list: [] };
function homeFile(f) {
  if (!f) return;
  const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name), img = /^image\//.test(f.type);
  if (home.mode === 'piece') { setSpace('furn'); sketch.open({ onBack: () => openStart() }); sketch.loadFile(f); return; }
  (home.mode === 'room' ? phRoom.open(img ? { image: f, name: f.name } : {}) : aiGen.open(home.mode, img && !pdf ? { image: f, name: f.name } : {}));
}
function homeHero() {
  const M = HMODE[home.mode];
  return `<div class="h2-hero-t">
    <div class="seg" role="group" aria-label="Что создаём">${[['piece', 'Изделие'], ['room', 'Помещение'], ['plan', 'План квартиры']].map(([k, t]) => `<button data-hmode="${k}" aria-pressed="${home.mode === k}">${t}</button>`).join('')}</div>
    <h2><span>${M.h[0]}</span><br><span>${M.h[1]}</span></h2>
    <p>${M.p}</p>
    <div class="h2-act">${M.a.map(([k, t], i) => `<button class="${i ? '' : 'pri'}" data-st="${k}">${t}</button>`).join('')}</div>
    <div class="h2-links"><span>Или:</span><button data-st="pick">Каталог изделий</button><button data-st="tpl">Мои шаблоны</button><button data-st="free">Собрать с нуля</button><button data-st="example">Пример: шкаф 30605977</button><button data-st="open">Открыть файл</button><button data-st="new">Шкаф по вопросам</button></div>
  </div>
  <div class="h2-pic" aria-hidden="true"><div class="h2-sk">${HOME_SKETCH}</div><svg class="h2-arrow" viewBox="0 0 36 20"><path d="M3 10h28M25 4l6 6-6 6"/></svg><div class="h2-wd">${HOME_WARDROBE}</div></div>`;
}
function homeRecent() {
  const box = $('#home .h2-recent'); if (!box) return;
  const cur = [furn?.pid, RM?.pid].filter(Boolean);
  const list = sortProjects(home.list, home.q).slice(0, home.q ? 8 : 4);
  if (!list.length) { box.innerHTML = `<div class="h2-empty" style="grid-column:1/-1">${home.q ? 'Ничего не нашлось.' : 'Здесь появятся ваши проекты. Начните с файла выше или с готового изделия ниже.'}</div>`; return; }
  box.innerHTML = list.map((p) => {
    const room = p.project === 'room', th = p.thumb || thumbs.get(p.pid), now = cur.includes(p.pid);
    const what = room ? 'Помещение' : esc(PRODUCTS[p.kind]?.name || 'Изделие');
    return `<button class="h2-card${now ? ' now' : ''}" data-hp="${esc(p.pid)}"><span class="h2-th">${th ? `<img src="${esc(th)}" alt="">` : (room ? 'План' : 'Изделие')}</span>
      <span><b>${esc(p.name)}</b><small>${what} · ${now ? 'открыт сейчас' : whenText(p.saved)}</small></span></button>`;
  }).join('');
}
async function homeLoad() { try { home.list = await projList(); } catch { home.list = []; } homeRecent(); }
function drawHome() {
  const st = $('#home .home-new');
  const n = (cs) => Object.values(PRODUCTS).filter((P) => cs.includes(P.cat)).length;
  st.innerHTML = `<div class="h2 start-box">
    <div class="h2-top"><div><div class="h2-hi">${new Date().getHours() < 12 ? 'Доброе утро' : new Date().getHours() < 18 ? 'Добрый день' : 'Добрый вечер'}</div><h1>Что делаем сегодня?</h1></div>
      <label class="h2-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" data-hq placeholder="Найти проект" aria-label="Найти проект" value="${esc(home.q)}"></label></div>
    <section class="h2-hero">${homeHero()}</section>
    <input type="file" data-hfile accept="image/*,.pdf,application/pdf" hidden>
    <section class="h2-sec"><div class="h2-sec-h"><h2>Недавние</h2><button data-st="all">Все проекты</button></div><div class="h2-recent"></div></section>
    <section class="h2-sec"><div class="h2-sec-h"><h2>Или начните с готового</h2><button data-st="pick">Весь каталог · ${Object.keys(PRODUCTS).length - 1}</button></div>
      <div class="h2-cats">${HCATS.map(([t, cs], i) => `<button data-hcat="${i}"><span>${t}</span><small>${n(cs)}</small></button>`).join('')}</div>
      <div class="st-kinds" hidden><div class="h2-sec-h"><h3>Какое изделие?</h3><button data-st="back">Закрыть</button></div><div class="st-cat"></div></div>
      <form class="st-size" hidden>
        <h3>Размеры, мм</h3>
        <div class="dims">
          <label>Ширина<input name="W" type="number" min="200" max="5000"></label>
          <label>Высота<input name="H" type="number" min="200" max="3000"></label>
          <label>Глубина<input name="D" type="number" min="150" max="1200"></label>
        </div>
        <button class="pri big">Создать</button>
      </form>
    </section>
  </div>`;
  homeRecent(); homeLoad();
  let kind = null;
  const cst = { q: '', cat: '' }, catBox = st.querySelector('.st-cat');
  const drawCat = () => { catBox.innerHTML = catalogHtml(cst, (k) => `data-st-kind="${k}"${k === kind ? ' aria-pressed="true"' : ''}`, { size: 84 }); };
  bindCatalog(catBox, cst, drawCat);
  const showCat = (cat) => {
    cst.cat = cat; cst.q = ''; drawCat();
    st.querySelector('.st-kinds').hidden = false; st.querySelector('.st-size').hidden = true;
    st.querySelector('.st-kinds').scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const hero = st.querySelector('.h2-hero'), fin = st.querySelector('[data-hfile]');
  fin.onchange = () => { const f = fin.files[0]; fin.value = ''; homeFile(f); };
  hero.addEventListener('dragover', (e) => { e.preventDefault(); hero.classList.add('drag'); });
  hero.addEventListener('dragleave', (e) => { if (!hero.contains(e.relatedTarget)) hero.classList.remove('drag'); });
  hero.addEventListener('drop', (e) => { e.preventDefault(); hero.classList.remove('drag'); homeFile(e.dataTransfer.files[0]); });
  st.querySelector('[data-hq]').oninput = (e) => { home.q = e.target.value; homeRecent(); };
  st.onclick = async (e) => {
    const hm = e.target.closest('[data-hmode]');
    if (hm) { home.mode = hm.dataset.hmode; hero.innerHTML = homeHero(); return; }
    const hp = e.target.closest('[data-hp]');
    if (hp) {
      const p = home.list.find((x) => x.pid === hp.dataset.hp);
      if (p && [furn?.pid, RM?.pid].includes(p.pid)) { setSpace(p.project === 'room' ? 'room' : 'furn', p.project === 'room' ? 'room' : null); return; }
      if (p) openProject(await projRead(p.pid), { openBy: p.openBy || null });
      return;
    }
    const hc = e.target.closest('[data-hcat]');
    if (hc) {
      st.querySelectorAll('[data-hcat]').forEach((x) => x.setAttribute('aria-pressed', x === hc));
      showCat(HCATS[+hc.dataset.hcat][1]); return;
    }
    const b = e.target.closest('[data-st],[data-st-kind]');
    if (!b) return;
    if (b.dataset.stKind) {
      kind = b.dataset.stKind;
      st.querySelectorAll('.cat-card').forEach((x) => x.classList.toggle('on', x === b));
      const P = PRODUCTS[kind], f = st.querySelector('.st-size');
      for (const k of ['W', 'H', 'D']) { const [lo, hi] = P.lim?.[k] || [50, 6000]; f[k].min = Math.min(lo, P[k]); f[k].max = Math.max(hi, P[k]); f[k].value = P[k]; } // пределы — свои у каждого изделия
      f.querySelector('h3').textContent = `${P.name}: размеры, мм`;
      f.hidden = false; f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); f.W.focus();
      return;
    }
    const a = b.dataset.st;
    if (a === 'file') fin.click();
    if (a === 'tpl') TPL.open(['piece']);
    if (a === 'pick') { st.querySelectorAll('[data-hcat]').forEach((x) => x.setAttribute('aria-pressed', 'false')); showCat(''); }
    if (a === 'back') { st.querySelector('.st-kinds').hidden = true; st.querySelector('.st-size').hidden = true; kind = null; st.querySelectorAll('[data-hcat]').forEach((x) => x.setAttribute('aria-pressed', 'false')); }
    if (a === 'all') { const box = $('#home .home-proj'); box.hidden = !box.hidden; if (!box.hidden) box.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    if (a === 'new') openWizard();
    if (a === 'sketch') { setSpace('furn'); sketch.open({ onBack: () => openStart() }); }
    if (a === 'free') setSpace('furn', 'free');
    if (a === 'room') newRoomSpace();
    if (a === 'ai-room') phRoom.open(); if (a === 'ai-piece' || a === 'ai-plan') aiGen.open(a.slice(3));
    if (a === 'example') { setSpace('furn', null); commit(() => { m = exampleWardrobe(); }); setTab('asm'); view.reframe(m); }
    if (a === 'open') $('#file').click();
  };
  st.querySelector('.st-size').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target, v = (k) => +f[k].value || PRODUCTS[kind][k];
    setSpace('furn', null);
    commit(() => { m = newProduct(kind, { W: v('W'), H: v('H'), D: v('D') }); });
    setTab('asm');
    view.reframe(m);
    if (kind === 'free') setTab('free');
  };
}
function closeStart() { $('#start').hidden = true; $('#start').innerHTML = ''; }

// ---------- Режим: простой / полный ----------
function setMode(mode) {
  ui.mode = mode; saveUi();
  document.body.classList.toggle('simple', mode !== 'full');
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  if (mode !== 'full') paint.on = false;
  updateNext();
  render();
}


// ---------- Проверка: ошибки и предупреждения по порядку ----------
const plural = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c}`;
const issueCount = () => {
  const e = issues.filter((x) => x.level === 'error').length, w = issues.length - e;
  return [e ? plural(e, 'ошибка', 'ошибки', 'ошибок') : '', w ? plural(w, 'замечание', 'замечания', 'замечаний') : ''].filter(Boolean).join(', ');
};
const fixButtons = (x, i) => `${x.fixes.map((f, fi) => `<button class="${fi === 0 ? 'pri' : ''}" data-act="iss-fix" data-i="${i}" data-f="${fi}">${esc(f.label)}</button>`).join('')}${x.keys.length ? `<button data-act="iss-show" data-i="${i}">Показать</button>` : ''}`;
function issuesHtml() {
  if (!issues.length) return '<section class="blk ok">Проверка: всё в порядке ✓</section>';
  return `<section class="blk issues"><div class="hrow"><h3>Проверка: ${issueCount()}</h3><button data-act="iss-steps">По шагам</button></div>
    <ol>${issues.map((x, i) => `<li class="iss ${x.level}"><span class="lv">${x.level === 'error' ? 'Ошибка' : 'Замечание'}</span> ${esc(x.text)}
      ${x.why ? `<span class="why">${esc(x.why)}</span>` : ''}<div class="fx">${fixButtons(x, i)}</div></li>`).join('')}</ol></section>`;
}
function renderIssueBadge() {
  const b = $('#issbtn');
  if (roomSide()) {
    const e = roomIssues.filter((x) => x.level === 'error').length, w = roomIssues.length - e;
    b.hidden = !roomIssues.length; b.className = `issbtn ${e ? 'error' : 'warn'}`;
    b.textContent = [e ? plural(e, 'ошибка', 'ошибки', 'ошибок') : '', w ? plural(w, 'замечание', 'замечания', 'замечаний') : ''].filter(Boolean).join(', ');
    return;
  }
  const e = issues.filter((x) => x.level === 'error').length;
  b.hidden = !issues.length;
  b.className = `issbtn ${e ? 'error' : 'warn'}`;
  b.textContent = issueCount();
  const dot = document.querySelector('.mnav-dot'); if (dot) dot.hidden = !issues.length;
}
const toast = $('#toast');
function showToast(x) {
  toast.classList.remove('note');   toast.innerHTML = `<b>Похоже на ошибку:</b> ${esc(x.text)}<div class="fx">${x.fixes[0] ? `<button class="pri" data-act="iss-fix" data-i="${issues.indexOf(x)}" data-f="0">${esc(x.fixes[0].label)}</button>` : ''}<button data-act="iss-steps">Разобрать по шагам</button><button class="x" data-act="toast-close" aria-label="Закрыть">×</button></div>`;
  toast.hidden = false;
}
function hideToast() { toast.hidden = true; toast.classList.remove('note'); }
let noteT = 0;
function showNote(t) {
  toast.innerHTML = `${esc(t)}<div class="fx"><button class="x" data-act="toast-close" aria-label="Закрыть">×</button></div>`;
  toast.classList.add('note'); toast.hidden = false;
  clearTimeout(noteT); noteT = setTimeout(hideToast, 5000);
}
let stepAt = 0;
function openSteps(i = 0) {
  hideToast();
  view.select(null);
  if (!issues.length) {
    openModal('Проверка', '<p class="ok-big">Всё в порядке ✓<br><span class="hint">Ошибок и замечаний нет.</span></p><div class="row2"><button class="pri" data-act="close">Готово</button></div>');
    return;
  }
  stepAt = Math.max(0, Math.min(i, issues.length - 1));
  const x = issues[stepAt];
  openModal('Проверка по шагам', `
    <p class="stepn">Шаг ${stepAt + 1} из ${issues.length}</p>
    <div class="iss big ${x.level}"><span class="lv">${x.level === 'error' ? 'Ошибка' : 'Замечание'}</span>
      <p>${esc(x.text)}</p>${x.why ? `<p class="why">${esc(x.why)}</p>` : ''}
      <div class="fx">${fixButtons(x, stepAt)}</div></div>
    <div class="row2 stepnav"><button data-act="step-prev" ${stepAt ? '' : 'disabled'}>← Предыдущая</button><button data-act="step-next">${stepAt < issues.length - 1 ? 'Следующая →' : 'Закрыть'}</button></div>`);
  if (x.keys.length) view.select(x.keys);
}
function applyFix(i, f) {
  const x = issues[i];
  if (!x?.fixes[f]) return;
  const inSteps = !modal.hidden;
  commit((m) => { x.fixes[f].apply(m); });
  view.reframe(m);
  if (inSteps) openSteps(stepAt);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act;
  if (a === 'iss-fix') applyFix(+el.dataset.i, +el.dataset.f);
  if (a === 'iss-show') { const x = issues[+el.dataset.i]; sel = []; view.select(x.keys); }
  if (a === 'iss-steps') { if (roomSide()) { roomSub('check'); return; } openSteps(0); }
  if (a === 'to-room') leaveModule();
  if (a === 'to-room') setTab('room');
  if (a === 'leave-module') leaveModule();
  if (a === 'module-to-furn') moduleToFurn();
  if (a === 'obj-del') delRoomItem(el.dataset.id || objFocus || roomSel);
  if (a === 'oc-rot' && objIt()) commitRoom((R) => { const it = R.items.find((x) => x.id === objFocus); if (it.wall !== 'free') { rotItem(R, it, 90); return; } it.rot = ((it.rot || 0) + 90) % 360; });
  if (a === 'oc-dup' && objIt()) commitRoom((R) => { const s0 = R.items.find((x) => x.id === objFocus), c = JSON.parse(JSON.stringify(s0)); c.id = newId('i'); if (c.wall === 'free') c.cx += dimsOf(c).W + 50; else c.u = (c.u || 0) + dimsOf(c).W + 20; R.items.push(c); roomSel = c.id; objFocus = c.id; });
  if (a === 'oc-plan') { roomSel = objFocus; setTab('room'); }

  if (a === 'toast-close') hideToast();
  if (a === 'next-step') { const n = nextStep(); if (n) setTab(n); return; }
  if (a === 'theme') setTheme(!document.body.classList.contains('dark'));
  if (a === 'lang') { setLang(lang === 'en' ? 'ru' : 'en'); langLabels(); }
  if (a === 'photo') photo.open();
  if (a === 'video') video.open();
  if (a === 'look-reset') { setLookStyle('real'); view.setLook({ explode: 0, ghost: 0, dims: false, dimsIn: false, hw: true, fade: false, holes: false, bands: false }); CU.off(); document.querySelectorAll('[data-look]').forEach((x) => { if (x.type === 'checkbox') { if (x.dataset.look !== 'real') x.checked = x.dataset.look === 'hw' || x.dataset.look === 'fade'; } else if (x.tagName !== 'SELECT') x.value = 0; }); }
  if (a === 'step-prev') openSteps(stepAt - 1);
  if (a === 'step-next') { if (stepAt < issues.length - 1) openSteps(stepAt + 1); else { closeModal(); view.select(null); } }
});

// ---------- Правая панель: спецификация ----------
// ---------- Конструктор: слева «Состав» (дерево деталей), справа — свойства выбранного ----------
// node — выбранная строка-группа дерева (не деталь): 'body' | 'fronts' | 'hw' | 'sec:N' | 'g:<группа>'
let node = null;
const treeOpen = new Set(ui.tree || ['sec:0']);
const saveTree = () => { ui.tree = [...treeOpen]; saveUi(); };
const DRW = /^(s\d.*-c\d+-[di]\d+|s\d+-c\d+-[di]\d+)-/;
const SHELF = /^(s\d+(?:-c\d+-s\d+)*)-shelf(\d+)$/;
const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
let treeCache = null;
// дерево: группы со строками; строка = деталь (или ящик целиком), подписи «Полка 2», «Ящик 1»
function treeModel() {
  if (treeCache?.b === built && treeCache.m === m) return treeCache.t;
  const P = built.parts, isCab = m.type === 'cabinet';
  const used = new Set(), label = new Map();
  const take = (f) => P.filter((p) => !used.has(p.key) && f(p)).map((p) => { used.add(p.key); return p; });
  const items = (ps) => {
    const out = [], drw = new Map(), cnt = {}, tot = {};
    ps.forEach((p) => { if (!DRW.test(p.key)) tot[p.name] = (tot[p.name] || 0) + 1; });
    for (const p of ps) {
      const d = DRW.exec(p.key);
      if (d) {
        if (!drw.has(d[1])) { const it = { label: '', id: d[1], keys: P.filter((x) => x.key.startsWith(`${d[1]}-`)).map((x) => x.key), drawer: true }; drw.set(d[1], it); out.push(it); }
        continue;
      }
      cnt[p.name] = (cnt[p.name] || 0) + 1;
      const l = tot[p.name] > 1 ? `${p.name} ${cnt[p.name]}` : p.name;
      const l2 = p.label || l; label.set(p.key, l2);
      out.push({ label: l2, keys: [p.key], id: p.key });
    }
    let k = 0;
    out.forEach((it) => { if (it.drawer) { ++k; it.label = m.names?.[it.id] || `Ящик ${k}`; it.keys.forEach((x) => { if (!label.has(x)) label.set(x, `${it.label} · ${P.find((p) => p.key === x)?.name || ''}`); }); } });
    return out;
  };
  const groups = [];
  // свои группы и добавленные детали — отдельными ветками, остальное — по конструкции
  const mine = (m.groups || []).map((g) => ({ g, ps: take((p) => g.keys.includes(p.key)) })).filter((x) => x.ps.length);
  const added = m.type === 'free' ? [] : take((p) => p.hand);
  const fr = take((p) => p.group === 'Фасады');
  const secs = isCab ? m.sections.map((sc, si) => take((p) => p.sec === si)) : [];
  const body = take((p) => p.group === 'Корпус' || p.group === 'Задняя стенка');
  const rest = {};
  P.forEach((p) => { if (!used.has(p.key)) (rest[p.group || 'Прочее'] ||= []).push(p); });
  if (body.length) groups.push({ id: 'body', name: 'Корпус', meta: String(body.length), items: items(body) });
  secs.forEach((ps, si) => {
    const pr = SECTION_PRESETS[m.sections[si].preset]?.name;
    groups.push({ id: `sec:${si}`, name: m.sections[si].name || `Секция ${si + 1}`, ren: true, meta: pr ? pr.toLowerCase() : String(ps.length), items: items(ps) });
  });
  if (added.length) groups.push({ id: 'added', name: 'Добавленные детали', meta: String(added.length), items: items(added) });
  mine.forEach(({ g, ps }) => groups.push({ id: `grp:${g.id}`, name: g.name, ren: true, meta: String(ps.length), items: items(ps) }));
  Object.entries(rest).forEach(([g, ps]) => groups.push({ id: `g:${g}`, name: g, meta: String(ps.length), items: items(ps) }));
  if (fr.length) groups.push({ id: 'fronts', name: 'Фасады', meta: String(fr.length), items: items(fr) });
  const hw = Object.entries(built.hardware).sort((a, b) => a[0].localeCompare(b[0], 'ru'));
  if (hw.length) groups.push({ id: 'hw', name: 'Фурнитура', meta: String(hw.reduce((a, [n, v]) => a + (/, мм$/.test(n) ? 0 : v), 0)), hw, items: [] });
  const t = { groups, label };
  treeCache = { b: built, m, t };
  return t;
}
const labelOf = (key) => treeModel().label.get(key) || built.parts.find((p) => p.key === key)?.name || '';
const nodeKeys = (id) => nkey(id) != null ? partsOf(m, built, nkey(id)).map((p) => p.key) : (treeModel().groups.find((g) => g.id === id)?.items || []).flatMap((it) => it.keys);
const hwQty = (n, v) => (/, мм$/.test(n) ? `${n1(v / 1000)} м` : String(v));
// что подсветить в 3D: выбранные детали или все детали выбранной группы
const hiIds = () => (LV.scope()?.keys.length > 1 ? built.parts.filter((p) => LV.scope().keys.some((k) => p.key === k || p.key.startsWith(`${k}-`))).map((p) => p.id) : node && nkey(node) != null ? [] : sel.length ? selParts().map((p) => p.id) : node ? nodeKeys(node).map((k) => built.parts.find((p) => p.key === k)?.id).filter(Boolean) : []);
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5C5.5 12.4 8.500 14 12 14s6.500-1.600 8.500-4.500M6 12.700 4.200 15M12 14v3M18 12.700 19.800 15"/></svg>';
// Переименование прямо в дереве: p:<ключ детали или ящика>, g:<группа>
let renaming = null;
function startRename(id) { renaming = id; renderPanel(); const i = $('#panel .tr-ren'); if (i) { i.focus(); i.select(); } }
function endRename(save) {
  const i = $('#panel .tr-ren'), id = renaming; if (!id) return;
  renaming = null;
  const v = i ? i.value.trim() : '', old = i ? i.defaultValue : '';
  if (!save || !i || v === old) { renderPanel(); return; }
  commit((m) => setName(m, id, v));
}
// пустое имя возвращает обычное
function setName(m, id, v) {
  const k = id.slice(2);
  if (id.startsWith('g:sec:')) { const s = m.sections[+k.slice(4)]; if (s) { if (v) s.name = v; else delete s.name; } return; }
  if (id.startsWith('g:grp:')) { const g = m.groups?.find((x) => x.id === k.slice(4)); if (g && v) g.name = v; return; }
  if (/^s\d.*-[di]\d+$/.test(k)) { m.names ||= {}; if (v) m.names[k] = v; else delete m.names[k]; if (!Object.keys(m.names).length) delete m.names; return; }
  const f = m.free?.find((x) => x.id === k);
  if (f && m.type === 'free') { if (v) f.name = v; return; }
  const o = ((m.edit ||= {})[k] ||= {});
  if (v) o.name = v; else delete o.name;
  if (!Object.keys(o).length) delete m.edit[k];
}
// первый щелчок перерисовывает дерево, поэтому двойной ловим по счётчику щелчков, а не по dblclick
document.addEventListener('click', (e) => { if (e.detail !== 2) return; const r = e.target.closest?.('[data-ren-id]'); if (r) setTimeout(() => startRename(r.dataset.renId)); });
document.addEventListener('keydown', (e) => {
  if (e.target.classList?.contains('tr-ren')) { e.stopPropagation(); if (e.key === 'Enter') endRename(true); if (e.key === 'Escape') endRename(false); return; }
  if (e.key === 'F2') { const r = document.activeElement?.closest?.('[data-ren-id]') || $('#panel [data-ren-id][aria-pressed=true]') || $('#panel .tr-g.on [data-ren-id]'); if (r) { e.preventDefault(); startRename(r.dataset.renId); } }
}, true);
document.addEventListener('focusout', (e) => { if (e.target.classList?.contains('tr-ren') && renaming) endRename(true); });
function treeHtml() {
  const T = treeModel(), on = new Set(sel);
  const isOn = (it) => (it.drawer ? nkey(node) === it.id : false) || it.keys.length > 0 && it.keys.every((k) => on.has(k));
  const hid = EU.S.hidden, off = (keys) => keys.length > 0 && keys.every((k) => hid.has(k));
  const eye = (keys, at) => `<button class="tr-eye" data-act="tr-eye" ${at} aria-pressed="${off(keys)}" title="${off(keys) ? 'Показать в 3D' : 'Скрыть в 3D'}" aria-label="${off(keys) ? 'Показать в 3D' : 'Скрыть в 3D'}">${off(keys) ? EYE_OFF : EYE}</button>`;
  const field = (id, val) => `<input class="tr-ren" data-ren="${esc(id)}" value="${esc(val)}" maxlength="60" aria-label="Новое название">`;
  const lk = (it) => (it.keys.length && it.keys.some((k) => isPartLocked(m, k)) ? `<span class="tr-lock" title="Деталь заперта">${PLOCK(true)}</span>` : '');
  const row = (g, it, i) => (renaming === `p:${it.id}` ? field(renaming, it.label) : `<div class="tr-r ${off(it.keys) ? 'off' : ''}"><button class="tr-it" data-act="tr-sel" data-g="${esc(g.id)}" data-i="${i}" data-ren-id="p:${esc(it.id)}" aria-pressed="${isOn(it)}" title="Двойной щелчок или F2 — переименовать"><span>${esc(it.label)}</span></button>${lk(it)}${eye(it.keys, `data-g="${esc(g.id)}" data-i="${i}"`)}</div>`);
  // секция: полки и отсеки сверху вниз, внутри отсека — ящики, детали и вложенные секции
  const curN = nkey(node);
  const branch = (g, sec) => {
    const S = sectionAt(m, sec), own = new Map();
    g.items.forEach((it, i) => { const c = chain(it.id), up = c[c.length - 2] || sec; if (!own.has(up)) own.set(up, []); own.get(up).push([it, i]); });
    const rows = (list) => list.map(([it, i]) => row(g, it, i)).join('');
    const nodeRow = (k, name, meta, inner) => { const id = nid(k), op = treeOpen.has(id); return `<div class="tr-n ${curN === k ? 'on' : ''}"><button class="tr-tog" data-act="tr-tog" data-n="${esc(id)}" aria-expanded="${op}" aria-label="Развернуть: ${esc(name)}" ${inner ? '' : 'disabled'}>${inner ? CHEV : ''}</button><button class="tr-gl" data-act="tr-lv" data-n="${esc(id)}"><span>${esc(name)}</span></button><span class="tr-meta">${esc(meta)}</span></div>${op && inner ? `<div class="tr-kids">${inner}</div>` : ''}`; };
    const secRows = (S1, s1) => S1.comps.map((c, ci) => {
      const k = `${s1}-c${ci}`, all = own.get(k) || [], shelf = all.filter(([it]) => SHELF.test(it.id)), ins = all.filter(([it]) => !SHELF.test(it.id));
      const inner = c.sub?.length ? c.sub.map((x, si) => nodeRow(`${k}-s${si}`, `Секция ${si + 1}`, `${n1(x.w)}`, rows(own.get(`${k}-s${si}`) || []) + secRows(x, `${k}-s${si}`))).join('') + rows(ins) : rows(ins);
      return rows(shelf) + nodeRow(k, LV.crumbName(k), `${n1(c.h)}`, inner);
    }).reverse().join('');
    return rows(own.get(sec) || []) + secRows(S, sec);
  };
  const grp = (g) => {
    const open = treeOpen.has(g.id) || g.items.some((it) => it.keys.some((k) => on.has(k))) || (g.id === 'hw' && !!hwSel);
    const kids = !open ? '' : g.hw
      ? g.hw.map(([n, v]) => `<button class="tr-it" data-act="tr-hw" data-n="${esc(n)}" aria-pressed="${hwSel?.name === n}" title="${esc(n)}"><span>${esc(n)}</span><i>${hwQty(n, v)}</i></button>`).join('')
      : nkey(g.id) != null ? branch(g, nkey(g.id)) : g.items.map((it, i) => row(g, it, i)).join('');
    const gk = g.items.flatMap((it) => it.keys);
    return `<div class="tr-g ${node === g.id ? 'on' : ''}"><button class="tr-tog" data-act="tr-tog" data-n="${esc(g.id)}" aria-expanded="${open}" aria-label="Развернуть: ${esc(g.name)}">${CHEV}</button>${renaming === `g:${g.id}` ? field(renaming, g.name) : `<button class="tr-gl" data-act="tr-node" data-n="${esc(g.id)}"${g.ren ? ` data-ren-id="g:${esc(g.id)}" title="Двойной щелчок или F2 — переименовать"` : ''}>${esc(g.name)}</button>`}<span class="tr-meta">${esc(g.meta)}</span>${gk.length ? eye(gk, `data-g="${esc(g.id)}"`) : ''}</div>${kids ? `<div class="tr-kids">${kids}</div>` : ''}`;
  };
  const root = !sel.length && (!node || node === 'prod') && !hwSel;
  const add = m.type === 'cabinet' ? '<button class="tr-add" data-act="add-sec-b">+ Добавить секцию</button><button class="tr-add tpl" data-act="tpl-open" data-k="section,block" title="Поставить сохранённую секцию или блок">Из шаблона…</button>' : m.type === 'free' ? '<button class="tr-add" data-act="goto-free">+ Добавить деталь</button><button class="tr-add tpl" data-act="tpl-open" data-k="block" title="Поставить сохранённый блок деталей">Из шаблона…</button>' : '';
  return `<div class="tr-head"><span class="cap">Состав</span><span class="tr-cnt">${plural(built.parts.length, 'деталь', 'детали', 'деталей')}</span></div>
    <button class="tr-root" data-act="tr-lv" data-n="prod" aria-pressed="${root}"><b>${esc(PRODUCTS[m.kind]?.name || 'Изделие')}</b><span>${Math.round(m.W)} × ${Math.round(m.H)} × ${Math.round(m.D)}</span></button>
    <div class="tr" role="tree" aria-label="Состав изделия">${T.groups.map(grp).join('')}</div>
    ${add ? `<div class="tr-foot">${add}</div>` : ''}`;
}

// ---------- Правая панель: свойства ----------
const cap = (t) => `<p class="cap">${t}</p>`;
const valBox = (l, v) => `<div class="ins-v"><span>${l}</span><b>${v}</b></div>`;
const swOf = (v) => decorInfo(v)?.color || '#cccccc';
const matCard = (k, name) => more(`fin-${k}`, `<span class="ins-sw" style="background:${swOf(finCurrent(k))}"></span><span class="ins-mn"><b>${name}</b><small>${esc(decorName(finCurrent(k)))}</small></span>`, finishPicker(k) + (k === 'front' && ['cabinet', 'corner'].includes(m.type) ? innerHtml() : ''));
// Навесной шкаф: чем висит и сколько держит
function hangHtml() {
  const r = m.rules, P = built.hang, n = P ? P.items.length + (P.thru?.length || 0) : 0;
  return `<label>Как висит на стене<select data-act="rule-s" data-k="hang">${opt(HANGS, HANGS[r.hang] ? r.hang : 'plate')}</select></label>
    ${r.hang === 'own' ? '<p class="hint">Крепление подбираете сами: в список фурнитуры ничего не добавлено.</p>' : `<div class="dims two">${numIn('Вещей на метр полки, кг', 'hangLoad', r.hangLoad > 0 ? r.hangLoad : HANG_LOAD)}${numIn('Держит один навес, кг', 'hangKg', r.hangKg > 0 ? r.hangKg : HANG_KG[P?.items.some((q) => q.flat) ? 'flat' : r.hang] || HANG_KG.plate)}</div>
    ${P ? `<p class="hint">Шкаф около ${Math.round(P.kg)} кг, вещи до ${Math.round(P.stuff)} кг. Точек крепления: ${n + P.brackets.length}, держат ${Math.round(P.held)} кг. Нагрузка типовая — сверьте с паспортом навеса.</p>` : ''}`}`;
}
function constrHtml() {
  const r = m.rules;
  const thk = (l, k) => `<div class="thk"><span>${l}</span><span class="seg" role="group" aria-label="${l}, мм">${[16, 18, 22].map((v) => `<button data-act="thk" data-k="${k}" data-v="${v}" aria-pressed="${r[k] === v}">${v}</button>`).join('')}</span><input type="text" inputmode="decimal" data-act="thk-in" data-k="${k}" value="${mm(r[k])}" aria-label="${l}: своя толщина, мм"></div>`;
  return `<div class="thks"><span class="cap">Толщина плиты, мм</span>${thk('Корпус', 't')}${thk('Фасады', 'tFront')}${thk('Ящики', 'tBox')}</div>
    <div class="dims two">${numIn('Кромка на видимых краях', 'edgeVisible', r.edgeVisible)}${numIn('Кромка на скрытых краях', 'edgeHidden', r.edgeHidden)}</div>
    ${bandHtml()}
    <div class="dims two">
      <label>Основание<select data-act="rule-s" data-k="base">${opt(BASES, r.base)}</select></label>
      ${r.base === 'plinth' ? numIn('Высота цоколя', 'plinth', r.plinth) : ['legs', 'clip', 'wheels'].includes(r.base) ? numIn('Высота опор', 'legH', r.legH) : '<span></span>'}
    </div>
    ${r.base === 'none' ? hangHtml() : ''}
    ${TOP.html()}
    ${r.base === 'plinth' || r.base === 'clip' ? `<div class="dims two">${numIn('Отступ цоколя от фасада', 'plinthSetback', r.plinthSetback)}<span></span></div>` : ''}
    <label class="tog"><input type="checkbox" data-act="back" ${r.back ? 'checked' : ''}> Задняя стенка ХДФ</label>
    ${r.back ? `<label>Как крепится<select data-act="rule-s" data-k="backMode">${opt(BACK_MODES, r.backMode || 'nail')}</select></label>` : ''}
    <label>Крепёж корпуса<select data-act="rule-s" data-k="joint">${opt(JOINTS, r.joint || 'confirmat')}</select></label>
    ${m.type === 'cabinet' ? HU.rulesHtml() : ''}
    <label class="tog" title="Детали длиннее листа режутся на части со стыком на шкантах"><input type="checkbox" data-act="rule-b" data-k="splitBig" ${r.splitBig ? 'checked' : ''}> Длинные детали — составные</label>
    <label class="tog"><input type="checkbox" data-act="linked" ${m.linked ? 'checked' : ''}> Связанные изменения <span class="hint">правка одного размера подгоняет соседние, габарит не меняется</span></label>
    <div class="row2"><button data-act="open-stretch">Растяжение и фиксация…</button><button data-act="open-rules">Правила…</button></div>`;
}
const doorSysHtml = () => `<label>Двери<select data-act="rule-s" data-k="doors">${opt(DOOR_SYSTEMS, m.rules.doors)}</select></label>
  ${m.rules.doors === 'slide' ? `<label>Дверей-купе (0 — сами)<input type="number" min="0" max="6" data-act="rule" data-k="slideN" value="${m.rules.slideN}"></label>` : ''}`;
// Рамные изделия (frames.js): кровати, вешалки, фигурные столы — у каждого вида свои размеры
function frameHtml() {
  const F = FRAMES[m.frame.k], o = frameOf(m), at = (k) => `data-act="frame" data-k="${k}"`, E = Object.entries(F.opts);
  return `<div class="dims two">${E.filter(([, q]) => !q.flag).map(([k, q]) => (q.list ? `<label>${q.label}<select ${at(k)}>${opt(q.list, o[k])}</select></label>` : `<label title="${q.a}–${q.b}">${q.label}<input type="number" min="${q.a}" max="${q.b}" ${at(k)} value="${o[k]}"></label>`)).join('')}
    ${numIn('Толщина плит', 't', m.rules.t)}${['table', 'desk'].includes(m.frame.k) ? numIn('Толщина столешницы', 'topT', m.rules.topT) : ''}</div>
    ${E.filter(([, q]) => q.flag).map(([k, q]) => `<label class="tog"><input type="checkbox" ${at(k)} ${o[k] ? 'checked' : ''}> ${q.label}</label>`).join('')}
    <label>Крепёж корпуса<select data-act="rule-s" data-k="joint">${opt(JOINTS, m.rules.joint || 'confirmat')}</select></label>`;
}
const tableHtml = () => { if (m.frame) return frameHtml(); const r = m.rules; return `<div class="dims two">${numIn('Толщина столешницы', 'topT', r.topT)}${numIn('Отступ опор от края', 'legInset', r.legInset)}${numIn('Высота царги (0 — нет)', 'modesty', r.modesty)}${numIn('Отступ царги от заднего края', 'modestyInset', r.modestyInset)}</div>`; };
const styleMore = () => more('style', `Фасады и ручки: ${esc(FRONT_STYLES[m.style.front]?.name || '')}, ${esc((HANDLES[m.style.handle]?.name || '').toLowerCase())}`, styleHtml(m.style, styleAttr, { compact: true }));
// Blum: какие направляющие брать и нагрузка на ящик — от неё зависит артикул
const blumOpts = () => { const r = m.rules; return `<div class="dims two"><label>Направляющие Blum<select data-act="rule-s" data-k="blumRun">${opt(BLUM_RUNS, r.blumRun === 'tandem' ? 'tandem' : 'movento')}</select></label><label>Нагрузка на ящик, кг<input type="number" min="0" max="70" data-act="rule" data-k="drawerKg" value="${+r.drawerKg || ''}" placeholder="до ${r.blumRun === 'tandem' ? 30 : 40}"></label></div>`; };
const hwSysMore = () => more('hwsys', `Фурнитура: ${esc(HW_SYSTEMS[m.rules.hwSys || 'std']?.name || '')}`, hwSysHtml(m.rules.hwSys, (k, v) => `data-act="hwsys" data-v="${v}"`, blumOpts()));
function listsHtml() {
  const s = built.summary, cl = cutList(built.parts);
  return `<details class="more"><summary>Материалы по площади</summary><div class="more-in"><dl class="kv">${Object.entries(s.area).map(([k, v]) => `<dt>${MAT_NAMES[k]}</dt><dd>${n1(v)} м²</dd>`).join('')}</dl></div></details>
  <details class="more" data-open="hw" ${openSet.has('hw') ? 'open' : ''}><summary>Фурнитура (${Object.keys(built.hardware).length} наименований)</summary><div class="more-in">
    <p class="hint">Нажмите на строку — что это, размеры, присадка, как ставить.</p>${BK.addedHtml()}
    ${Object.entries(built.hardware).sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(([k, v]) => `<details class="hw-row"><summary><span>${esc(k)}</span><b>${hwQty(k, v)}</b></summary>${hwCard(k, null)}</details>`).join('')}</div></details>
  <details class="more"><summary>Детали (${cl.length} позиций)</summary><div class="more-in"><div class="tw"><table><thead><tr><th>Деталь</th><th>Д</th><th>Ш</th><th>Т</th><th>Шт</th></tr></thead>
    <tbody>${cl.map((r, i) => `<tr ${simple() ? '' : `class="lnk" data-act="row-part" data-i="${i}"`}><td>${esc(r.name)}</td><td data-len>${n1(r.L)}</td><td data-len>${n1(r.Wd)}</td><td data-len>${r.T}</td><td>${r.qty}</td></tr>`).join('')}</tbody></table></div></div></details>`;
}
// ничего не выбрано — само изделие: размеры, материалы, стиль, конструкция, сводка
// размеры, оставленные инструментом «Измерить»
function dimListHtml() {
  const l = manualDims(m, built.parts);
  return !l.length ? '' : more('mydims', `Размеры на модели: ${l.length}`, `<div class="jn-list">${l.map((d) => { const q = m.dims.find((x) => x.id === d.id); return `<div class="jn dimrow"><span><b>${n1(d.v)} мм</b> <small>${esc(labelOf(q.a[0]))} — ${esc(labelOf(q.b[0]))}</small></span><button class="x" data-act="dim-del" data-id="${esc(d.id)}" aria-label="Удалить размер">×</button></div>`; }).join('')}</div>`);
}
function productHtml() {
  const s = built.summary, isCab = m.type === 'cabinet', isFree = m.type === 'free', isCor = m.type === 'corner';
  const dims = isFree ? freeDimsHtml() : `<div class="ins-grid3">
      <label>Ширина<input type="number" data-act="dim" data-k="W" value="${Math.round(m.W)}"></label>
      <label>Высота<input type="number" data-act="dim" data-k="H" value="${Math.round(m.H)}"></label>
      <label>Глубина<input type="number" data-act="dim" data-k="D" value="${Math.round(m.D)}"></label>
    </div>${nicheHtml()}${slopeHtml()}`;
  return `${cap('Изделие')}<h2 class="ins-h">${esc(m.name)}</h2>
    <label class="kindsel">Вид изделия<select data-act="kind" aria-label="Изделие">${productOptions(m.kind)}</select></label>
    ${dims}${cornerHtml()}${islandHtml()}${isCab ? STDU.prodRow() : ''}
    ${cap('Материалы')}
    ${matCard('body', isCab || isFree || isCor ? 'Корпус' : m.frame ? FRAMES[m.frame.k].mats[0] : 'Опоры и царга')}${matCard('front', isCab || isFree || isCor ? 'Фасады' : m.frame ? FRAMES[m.frame.k].mats[1] : 'Столешница')}
    ${islandColors((k, name) => matCard(k, name))}
    <div class="row2"><button data-mk-act="replace" title="Все детали с одним материалом получат другой">Заменить материал…</button></div>
    ${isCab ? shareHtml() + styleMore() + hwSysMore() : isCor ? styleMore() : ''}
    ${isCab ? more('constr', 'Конструкция: основание, верх, задняя стенка, крепёж', constrHtml() + doorSysHtml()) : isCor ? more('constr', 'Конструкция: основание, верх, крепёж', cornerConstr()) : !isFree ? (m.frame ? `<h3>Устройство</h3>${tableHtml()}` : more('constr', 'Конструкция стола', tableHtml())) : ''}
    ${cap('Сводка')}
    <dl class="kv">
      ${isCab ? `<dt>Секций</dt><dd>${s.sections}</dd><dt>Дверей</dt><dd>${s.doors}</dd><dt>Ящиков</dt><dd>${s.drawers}</dd>` : ''}
      <dt>Деталей</dt><dd>${s.parts}</dd>
      <dt>ЛДСП</dt><dd>${n1((s.area.body || 0) + (s.area.front || 0) + (s.area.box || 0))} м²</dd>
      <dt>Кромка</dt><dd>${Object.entries(s.edge).map(([k, v]) => `${mm(k)} мм: ${n1(v)} м`).join('<br>') || '—'}</dd>
    </dl>
    ${dimListHtml()}${listsHtml()}<div class="row2"><button data-act="tpl-piece" title="Изделие целиком — чтобы ставить его в другие проекты и помещения">Сохранить как шаблон</button></div>${moduleActs()}`;
}
// открыт модуль помещения: что с ним можно сделать как с целой вещью
function moduleActs() {
  const it = space === 'room' && editItem();
  return !it ? '' : `${cap('Модуль помещения')}<div class="mod-acts"><button data-act="module-to-furn" title="Сделать копию этого модуля отдельным изделием. В помещении он останется как был">Копия в «Изделие»</button><button class="danger" data-act="obj-del" data-id="${esc(it.id)}">Удалить из помещения</button></div>`;
}
// выбрана группа в дереве
function nodeHtml(id) {
  const lk = nkey(id);
  if (lk === '') return productHtml();
  if (lk && !/^s\d+$/.test(lk)) return LV.nodeHtml(lk);
  const g = treeModel().groups.find((x) => x.id === id);
  if (!g) return productHtml();
  const head = (c, sub) => `${cap(c)}<h2 class="ins-h">${esc(g.name)}</h2><p class="ins-sub">${sub}</p>`;
  if (id.startsWith('sec:')) {
    const si = +id.slice(4), sec = m.sections[si];
    if (!sec) return productHtml();
    return `${head('Секция', `${Math.round(sec.w)} мм шириной · ${plural(nodeKeys(id).length, 'деталь', 'детали', 'деталей')}`)}
      <label>Наполнение<select data-act="preset" data-s="${si}">${opt({ ...(sec.preset === 'custom' || !sec.preset ? { custom: 'Своё' } : {}), ...presetNames() }, sec.preset || 'custom')}</select></label>
      ${LV.secExtra(`s${si}`)}${secHtml(sec, si)}<div class="row2"><button data-act="tpl-sec" data-s="${si}">Сохранить секцию как шаблон</button></div>`;
  }
  if (id === 'body') return `${head('Группа', plural(nodeKeys(id).length, 'деталь', 'детали', 'деталей'))}${cap('Материал')}${matCard('body', 'Корпус')}${m.type === 'cabinet' ? cap('Конструкция') + constrHtml() : ''}`;
  if (id === 'fronts') return `${head('Группа', plural(nodeKeys(id).length, 'деталь', 'детали', 'деталей'))}${cap('Материал')}${matCard('front', 'Фасады')}
    ${m.type === 'corner' ? cornerHtml() + cap('Фасады и ручки') + styleHtml(m.style, styleAttr, { compact: true }) : ''}${m.type === 'cabinet' ? `${cap('Двери')}${doorSysHtml()}${cap('Фасады и ручки')}${styleHtml(m.style, styleAttr, { compact: true })}` : ''}`;
  if (id === 'hw') return `${head('Группа', `${g.hw.length} наименований`)}${m.type === 'cabinet' ? cap('Система') + hwSysHtml(m.rules.hwSys, (k, v) => `data-act="hwsys" data-v="${v}"`, blumOpts()) : ''}${cap('Каталоги и заказ')}${BK.addedHtml()}
    <p class="hint">Щелчок по строке в «Составе» — справка и где стоит в 3D.</p>`;
  return `${head('Группа', plural(nodeKeys(id).length, 'деталь', 'детали', 'деталей'))}`;
}
function renderSpecs() {
  if (roomSide()) { $('#specs').innerHTML = roomUI.specsHtml(); fillPics($('#specs')); return; }
  const body = tab === 'parts' && !hwSel ? PU.specsHtml() : hwSel ? hwSelHtml() : sel.length ? selHtml() : node ? nodeHtml(node) : productHtml();
  const cpk = tab === 'asm' && !hwSel && sel.length < 2 ? curKey() : null, cpr = cpk == null ? '' : STDU.copyRow(cpk);
  const err = issues.some((x) => x.level === 'error');
  const foot = !issues.length ? issuesHtml() : `<details class="iss-dd ${err ? 'error' : 'warn'}" data-open="iss" ${openSet.has('iss') ? 'open' : ''}><summary>Проверка: ${issueCount()}</summary>${issuesHtml()}</details>`;
  const eng = tab === 'parts', depth = ['asm', 'parts'].includes(tab) && !objIt() ? `<div class="seg lv-depth" role="group" aria-label="Глубина правки"><button data-mode="simple" aria-pressed="${!eng && simple()}" title="Шаблоны, размеры, секции, цвета">Быстро</button><button data-mode="full" aria-pressed="${!eng && !simple()}" title="Все настройки: стыки, зазоры, фурнитура, исключения">Подробно</button><button data-act="depth-eng" aria-pressed="${eng}" title="Одна деталь: контур, отверстия, пазы, кромка">Инженерно</button></div>` : '';
  $('#specs').innerHTML = `${depth}<div class="ins">${body}${cpr}</div><div class="ins-foot">${foot}</div>`;
  LV.decorate($('#specs .ins'));
}

// Выделение: одна деталь — размеры; несколько (Cmd/Ctrl + щелчок) — сводка, покраска и настройки дверей.
// Справка по одной позиции фурнитуры (щелчок по ней в 3D или строка в списке «Фурнитура»)
let hwSel = null;
// артикулы Blum к строке фурнитуры: что заказать, страница каталога и веб-код
function artHtml(name, key = '') {
  const rows = artsFor(blumNow(), name, key); if (!rows.length) return '';
  const refs = [...new Set(rows.map((r) => r.pg))].map(blumRef).filter(Boolean), url = refs.find((r) => r.url)?.url, code = refs.find((r) => r.code)?.code;
  return `<div class="arts"><b>Артикулы Blum${key ? ' для этого места' : ''}</b>${rows.map((r) => `<div><code>${esc(r.art)}</code><span>${esc(r.name)}</span><b>× ${r.n}</b></div>`).join('')}
    <p class="hint">${BLUM_SRC}, стр. ${refs.map((r) => r.page).join(', ')}${code ? ` · веб-код ${code}` : ''}. Чертежи и модели CAD — на сайте Blum${url ? `: <a href="${url}" target="_blank" rel="noopener">${url.replace('https://www.', '')} ↗</a>` : ''}</p></div>`;
}
function hwCard(name, n, key = '') {
  const i = hwInfo(name);
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
  const link = i?.link ? `<p class="hw-link"><a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.site || 'Сайт производителя')} ↗</a><br><span class="hint">Модель в 3D — наша, упрощённая; точные размеры и присадка — в каталоге производителя.</span></p>` : '';
  return `${artHtml(name, key)}${i ? `<p>${esc(i.what)}</p>${i.sys ? `<p class="hw-sys">${esc(i.sys)}</p>` : ''}<dl class="kv hw-kv">${row('Материалы', i.mat)}${row('Размер', i.size)}${row('Присадка', i.holes)}${row('Монтаж', i.how)}${row('Совет', i.tip)}</dl>${link}` : '<p class="hint">Справки по этой позиции пока нет.</p>'}
    ${n != null ? `<p class="hint">В изделии: ${n} шт.</p>` : ''}<div class="row2"><button data-act="hw-show" data-n="${esc(name)}">Показать все в 3D</button></div>`;
}
function hwSelHtml() {
  const h = hwSel, n = built.hardware[h.name];
  return `<section class="blk pick"><h3>${h.joint ? 'Стык' : 'Фурнитура'}: ${esc(h.label || h.name)}</h3>${h.joint ? '' : `<p class="hint">${esc(h.name)} · ${esc(h.where || '')}</p>`}${HU.itemHtml(h)}${n != null || !h.joint ? (h.joint ? more('hwinfo', 'Справка по крепежу', hwCard(h.name, n)) : hwCard(h.name, n, h.key || '')) : ''}
    <div class="row2"><button data-act="sel-clear">Снять выделение</button></div></section>`;
}
function selHtml() {
  if (hwSel) return hwSelHtml();
  const ps = selParts();
  if (!ps.length) return productHtml();
  const one = ps.length === 1 ? ps[0] : null;
  const counts = {};
  ps.forEach((p) => { counts[p.name] = (counts[p.name] || 0) + 1; });
  const area = ps.reduce((a, p) => a + (p.L * p.Wd) / 1e6, 0);
  const pal = finishPicker('sel');
  if (!one) {
    return `${cap('Выбрано')}<h2 class="ins-h">${plural(ps.length, 'деталь', 'детали', 'деталей')}</h2>
      <p class="ins-sub">${Object.entries(counts).map(([k, v]) => `${esc(k)} × ${v}`).join(', ')}<br>Площадь: ${n1(area)} м²</p>
      ${lockHtml(ps)}${doorHtml(ps)}${flatHtml(ps)}${cap('Покрасить выбранные')}<div class="sel-paint">${pal}</div>
      <div class="row2"><button data-act="tpl-block">Сохранить блок как шаблон</button></div><div class="row2"><button data-act="sel-clear">Снять выделение</button></div>`;
  }
  const sh = SHELF.exec(one.key), y = Math.round(one.box[1]);
  const where = m.type === 'cabinet' && one.sec != null ? `Секция ${one.sec + 1} · ${one.group}${one.adjustable ? ' · съёмная' : ''}` : one.group || '';
  const yBox = sh && m.type === 'cabinet'
    ? `<label class="ins-v ed"><span>Высота от пола</span><input type="number" step="1" data-act="shelf-y" data-s="${esc(sh[1])}" data-c="${sh[2]}" value="${y}" title="Полка встанет на эту высоту, отсеки пересчитаются"></label>`
    : valBox('Высота от пола', y);
  return `${cap('Выбрано')}<h2 class="ins-h">${esc(labelOf(one.key))}</h2><p class="ins-sub">${esc(where)}</p>
    ${lockHtml(ps)}${LV.scopeHtml()}${EU.partHtml(one)}${LV.partExtra(one)}${sh && m.type === 'cabinet' ? `<div class="ins-grid2">${yBox}</div>` : ''}
    ${cap('Материал')}
    <details class="more ins-mat"><summary><span class="ins-sw" style="background:${one.color}"></span><span class="ins-mn"><b>${esc(one.decorName)}</b><small>${esc(matName(one))} · ${one.T} мм${one.painted ? ' · покрашена отдельно' : ''}</small></span></summary><div class="more-in sel-paint">${pal}${one.painted || m.mk?.[one.key] ? '<button data-act="sel-unpaint">Вернуть материал изделия</button>' : ''}</div></details>
    ${sidesHtml(one)}
    <div class="ins-rows">${one.note ? `<div class="ins-row"><span>Примечание</span><b>${esc(one.note)}</b></div>` : ''}</div>
    <div class="row2"><button class="pri" data-act="show-part" data-k="${esc(one.key)}" title="Чертёж детали: отверстия, вырезы, пазы, перфорация, фурнитура">Обработать деталь</button></div>
    ${jointsHtml(one)}${doorHtml(ps)}${shapeHtml(one)}${cutUpHtml(one)}${simHtml(one)}
    <div class="row2">${simple() ? '' : `<button data-act="show-part" data-k="${esc(one.key)}">Во вкладке «Детали»</button>`}<button data-act="sel-clear">Снять выделение</button></div>`;
}
// Замок на детали и «Выбрать похожие»
const PLOCK = (on) => `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="${on ? 'M5.500 7V5a2.500 2.500 0 0 1 5 0v2' : 'M5.500 7V4.500a2.500 2.500 0 0 1 4.800-1'}"/></svg>`;
function lockHtml(ps) {
  const on = ps.every((p) => isPartLocked(m, p.key));
  return `<div class="plk"><button data-act="part-lock" aria-pressed="${on}" title="Размер, место, кромка и обработка не изменятся, пока замок не снят. Клавиша L">${PLOCK(on)}<span>${on ? 'Деталь заперта' : ps.length > 1 ? 'Запереть детали' : 'Запереть деталь'}</span></button></div>`;
}
function simHtml(one) {
  const sim = [['type', 'Того же вида'], ['size', 'Того же размера'], ['mat', 'Из того же материала']].map(([k, n]) => [k, n, similarParts(built.parts, one, k).length]).filter((x) => x[2] > 1);
  return `${sim.length ? `<div class="sim"><span class="cap">Выбрать похожие</span>${sim.map(([k, n, c]) => `<button data-act="sel-sim" data-v="${k}"><span>${n}</span><i>${c}</i></button>`).join('')}</div>` : ''}`;
}
function toggleLock(keys) {
  if (!keys.length) return;
  const on = !keys.every((k) => isPartLocked(m, k)); commit((mm) => setPartLock(mm, keys, on), { unlock: on ? null : keys.map((k) => `#${m.plock?.[k]}`) });
  showNote(on ? 'Заперто: размер, место и обработка не изменятся.' : 'Замок снят.');
}
// Кромка на все видимые края одной кнопкой (боксы ящиков со скрытой кромкой не трогаем)
const thinEdges = () => bareEdges(m, built.parts, +m.rules.edgeVisible || 1).filter((x) => x.p.group !== 'Ящики' || x.p.mat === 'front');
function bandHtml() {
  const n = thinEdges().length, e = +m.rules.edgeVisible || 1;
  return n ? `<div class="row2"><button data-act="band-all" title="Края, которые видно снаружи и у которых кромки нет или она тоньше">На все видимые края: кромка ${mm(e)} мм, краёв ${n}</button></div>` : `<p class="hint">Все видимые края с кромкой, ${mm(e)} мм.</p>`;
}
// «Разрезать»: одна деталь → две или больше; «Соединить» и «Склеить» — для нескольких выбранных
const splitSt = { dir: 'h', n: 2, at: '' };
function cutUpHtml(p) {
  if (p.prism || p.bent || p.mat === 'hw' || p.mat === 'glass' || !p.box || p.tilt) return '';
  const ax = thickAx(p), len = Math.round(p.box[3 + (splitSt.dir === 'h' ? (ax === 0 ? 2 : 0) : ax === 1 ? 2 : 1)]);
  return `<details class="shp" data-open="cutup" ${openSet.has('cutup') ? 'open' : ''}><summary>Разрезать деталь</summary>
    <div class="seg">${[['h', ax === 0 ? 'По глубине' : 'По ширине'], ['v', ax === 1 ? 'По глубине' : 'По высоте']].map(([k, n]) => `<button data-act="cutup-dir" data-v="${k}" aria-pressed="${k === splitSt.dir}">${n}</button>`).join('')}</div>
    <div class="ins-grid2"><label class="ins-v ed"><span>Равных частей</span><input type="number" min="2" max="20" step="1" data-act="cutup-n" value="${splitSt.n}"></label>
    <label class="ins-v ed"><span>Или резы от края, мм</span><input type="text" data-act="cutup-at" value="${esc(splitSt.at)}" placeholder="${Math.round(len / 2)}" title="Одно число или несколько через пробел"></label></div>
    <div class="row2"><button data-act="cutup-go">Разрезать</button></div>
    <p class="hint">Длина по этой стороне ${len} мм. Части станут отдельными деталями и перестанут меняться вместе с изделием.</p></details>`;
}
function flatHtml(ps) {
  if (ps.some((p) => p.prism || p.bent || !p.box || p.mat === 'hw') || new Set(ps.map(thickAx)).size > 1) return '';
  return `${cap('Панели')}<div class="row2"><button data-act="pan-join" title="Детали в одной плоскости, касаются краями">Соединить в одну</button><button data-act="pan-glue" title="Одинаковые детали, лежат друг на друге">Склеить в толщину</button></div>`;
}
function panelAct(fn, ok) {
  let r = null; const undo = built;
  const c = JSON.parse(JSON.stringify(m)); r = fn(c, undo);
  if (!r.ids.length) { showNote(r.why); return; }
  commit((mm) => { r = fn(mm, undo); }); setSel(r.ids); showNote(ok(r));
}
// «Торцы под углом» (45° под ус и т. п.): угол и какая пласть короче
function bevHtml(p, ax, sh) {
  const nm = ANCHORS[ax], b = sh.bev || {}, S = SIDES[ax];
  return `<label class="lbl">Торцы под углом, °</label><div class="bev-g">${[['v1', nm.v[2]], ['v0', nm.v[0]], ['h0', nm.h[0]], ['h1', nm.h[2]]].map(([k, n]) => `<label><span>${n}</span><input type="number" min="0" max="60" step="1" data-act="shp-bev" data-k="${k}" value="${Math.abs(b[k] || 0)}"></label><select data-act="shp-bside" data-k="${k}" ${b[k] ? '' : 'disabled'} title="Какая пласть короче"><option value="1" ${(b[k] || 1) > 0 ? 'selected' : ''}>короче ${S['-']}</option><option value="-1" ${b[k] < 0 ? 'selected' : ''}>короче ${S['+']}</option></select>`).join('')}</div>`;
}
// «Форма детали»: срезать или скруглить углы, косой торец (срез на всю сторону), наклон в «С нуля».
const SHP_T = { '': 'Прямой', cut: 'Срез', round: 'Скругление', notch: 'Вырез' };
let shpOpen = false;
function shapeHtml(p) {
  if (p.prism || p.bent || p.mat === 'hw' || !p.box) return '';
  const sh = m.shape?.[p.key] || {}, c = sh.c || [], ax = thickAx(p), [ua, va] = faceAxes(ax);
  const U = p.box[3 + ua], V = p.box[3 + va], names = CORNER_NAMES[ax];
  // превью: деталь, как её видно (y вверх), с размерами по сторонам
  const k = 150 / Math.max(U, V), w = U * k, h = V * k, flipV = ax !== 1;
  const own = sh.p?.length > 1, pts = shapeTrace(sh, U, V, ax).pts.map(([u, v]) => `${(6 + u * k).toFixed(1)},${(6 + (flipV ? V - v : v) * k).toFixed(1)}`).join(' ');
  // углы на превью — места подписей 1–4 (как в списке ниже)
  const P = [[0, 0], [U, 0], [U, V], [0, V]].map(([u, v]) => [6 + u * k, 6 + (flipV ? V - v : v) * k]);
  const svg = `<svg class="shp-svg" viewBox="0 0 ${w + 12} ${h + 12}" width="${w + 12}" height="${h + 12}"><polygon points="${pts}"/>${P.map(([x, y], i) => `<text x="${x + (x > w / 2 ? -9 : 9)}" y="${y + (y > h / 2 ? -5 : 13)}" text-anchor="middle">${i + 1}</text>`).join('')}</svg>`;
  const row = (i) => {
    const q = c[i] || {}, t = q.a > 0 ? q.t || 'cut' : '';
    return `<div class="shp-row"><span class="shp-n">${i + 1}</span><div class="shp-c"><span class="shp-l">${names[i]}</span><div class="shp-in">
      <select data-act="shp-t" data-i="${i}">${Object.entries(SHP_T).map(([v, l]) => `<option value="${v}" ${v === t ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${t ? `<input type="number" min="1" step="1" data-act="shp-a" data-i="${i}" value="${Math.round(q.a)}" title="${t === 'round' ? 'Радиус, мм' : 'Срез по горизонтали на превью, мм'}">` : ''}
      ${t === 'cut' || t === 'notch' ? `<input type="number" min="1" step="1" data-act="shp-b" data-i="${i}" value="${Math.round(q.b || q.a)}" title="Срез по вертикали на превью, мм">` : ''}</div></div></div>`;
  };
  const tilt = m.type === 'free' ? `<label class="lbl">Наклон детали</label><div class="shp-row"><select data-act="shp-tax">${Object.entries(TILT_AX).map(([v, l]) => `<option value="${v}" ${v === (sh.tilt?.ax || 'x') ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input type="number" min="-80" max="80" step="1" data-act="shp-deg" value="${Math.round(sh.tilt?.deg || 0)}" title="Угол, градусов">°</div>` : '';
  const any = isShaped(sh) || +sh.tilt?.deg || !!sh.bev;
  return `<details class="shp" ${shpOpen || any ? 'open' : ''}><summary>Форма детали${any ? ' · изменена' : ''}</summary>
    <div class="shp-box">${svg}<p class="hint">${Math.round(U)} × ${Math.round(V)} мм. Срез угла на всю сторону — косой торец.</p></div>
    ${own ? `<p class="hint">Свой контур, точек: ${sh.p.length}. Углы меняются в редакторе контура.</p>` : [0, 1, 2, 3].map(row).join('')}
    <div class="row2"><button class="pri" data-act="shp-edit">${own ? 'Править контур' : 'Нарисовать свой контур'}</button></div>
    <div class="row2">${own ? '' : '<button data-act="shp-all" data-t="round">Скруглить все углы R50</button><button data-act="shp-all" data-t="cut">Срезать все углы 50</button>'}${any ? '<button data-act="shp-reset">Сбросить форму</button>' : ''}</div>
    ${bevHtml(p, ax, sh)}${tilt}<p class="hint">Форма уходит в раскрой (контур для ЧПУ в DXF), на чертежи и в 3D.</p></details>`;
}
const segBtns = (act, f, obj, cur) => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-act="${act}" data-f="${f}" data-v="${k}" aria-pressed="${k === cur}">${esc(v)}</button>`).join('')}</div>`;
const same = (arr) => (arr.length && arr.every((x) => x === arr[0]) ? arr[0] : null);
// Секции двери на любом уровне вложенности: список, где они стоят, и секции, которые дверь перекрывает
function doorPlace(m, d) {
  const q = /^(.*?)s(\d+)$/.exec(d.key.replace(/-door\d+-\d+b?$/, '')), li = q ? +q[2] : d.sec;
  const list = q && q[1] ? compAt(m, q[1].slice(0, -1))?.sub || [] : m.sections, last = li + (d.span || 1) - 1;
  return { list, last, secs: list.slice(li, last + 1) };
}
function doorHtml(ps) {
  if (m.type !== 'cabinet') return '';
  const doors = ps.filter((p) => p.name === 'Дверь' && p.fold !== 2), fronts = ps.filter((p) => p.name === 'Фасад ящика'), slides = ps.filter((p) => p.name === 'Дверь-купе');
  let h = '';
  if (doors.length) {
    const many = doors.length > 1 ? ` (${doors.length})` : '';
    const secs = [...new Set(doors.map((d) => doorPlace(m, d).secs[0]).filter(Boolean))];
    const canSplit = doors.some((d) => d.comps && d.comps[1] > d.comps[0]);
    const secOf = (d) => doorPlace(m, d).secs[0];
    const canUp = doors.some((d) => { const cs = secOf(d).comps; return cs[d.comps[1] + 1]?.front === 'door'; });
    const canDown = doors.some((d) => { const cs = secOf(d).comps; return d.comps[0] > 0 && cs[d.comps[0] - 1]?.front === 'door'; });
    h += `<div class="door-cfg"><h4>Дверь${many}</h4>
      <label class="lbl">Петли — с какой стороны</label>${segBtns('door-cfg', 'hinge', { l: 'Слева', r: 'Справа' }, same(doors.map((d) => d.hinge)))}
      <label class="lbl">Как открывается</label>${segBtns('door-cfg', 'mech', DOOR_MECH, same(doors.map((d) => d.mech || 'hinge')))}
      <label class="lbl">Ручка</label>${segBtns('door-cfg', 'handle', HANDLE_DIRS, same(doors.map((d) => d.handleDir || 'auto')))}
      ${HU.frontHtml(doors)}
      <label class="lbl">Створок в секции${secs.length > 1 ? 'ях' : ''}</label>${segBtns('sel-leaves', 'leaves', { 1: 'Одна большая', 2: 'Две (двойная)', 3: 'Три' }, String(same(secs.map((x) => x.leaves))))}
      <label class="lbl">Одна дверь на несколько секций</label>
      <div class="row2"><button data-act="door-join" ${doors.some((d) => { const q = doorPlace(m, d); return q.last < q.list.length - 1; }) ? '' : 'disabled'}>Объединить с секцией справа</button>
        <button data-act="door-unjoin" ${doors.some((d) => d.span > 1) ? '' : 'disabled'}>Отдельные двери по секциям</button></div>
      <label class="lbl">Двери друг над другом</label>
      <div class="row2"><button data-act="door-split" ${canSplit ? '' : 'disabled'} title="Отдельная дверь на каждый отсек">Разделить по полкам</button>
        <button data-act="door-merge-up" ${canUp ? '' : 'disabled'}>Объединить с верхней</button>
        <button data-act="door-merge-down" ${canDown ? '' : 'disabled'}>Объединить с нижней</button></div>
      <div class="row2"><button data-act="door-open">Открыть / закрыть</button><button data-act="to-slide">Сделать купе</button></div></div>`;
  }
  if (fronts.length && !doors.length) h += `<div class="door-cfg"><h4>Фасад ящика${fronts.length > 1 ? ` (${fronts.length})` : ''}</h4><label class="lbl">Ручка</label>${segBtns('door-cfg', 'handle', HANDLE_DIRS, same(fronts.map((d) => d.handleDir || 'auto')))}${HU.frontHtml(fronts)}</div>`;
  if (slides.length) h += `<div class="door-cfg"><h4>Купе</h4><label class="lbl">Сколько дверей</label>${segBtns('slide-n', 'n', { 0: 'Сами', 2: '2', 3: '3', 4: '4' }, String(m.rules.slideN || 0))}
      <p class="hint">Сейчас дверей: ${slideCount(m)}. Двойной щелчок по двери — откатить её.</p>
      <div class="row2"><button data-act="to-hinged">Сделать распашными</button></div></div>`;
  return h;
}

// ---------- Вкладка «Детали» ----------
// Чертёж одной детали с инструментами (partui.js); какая деталь — выбирают в «Составе» слева или в 3D.
function renderParts() {
  if (!sel.length && built.parts.length) { sel = [PU.st.key && built.parts.some((p) => p.key === PU.st.key) ? PU.st.key : (built.parts.find((p) => p.key === 'side-l') || built.parts[0]).key]; hwSel = null; node = null; renderPanel(); }
  PU.render(); renderSpecs();
}

// ---------- Цвет и текстура: готовые декоры, любой цвет RGB, текстуры ----------
// target: 'pick' (кисть покраски), 'row' (строка во вкладке «Детали»), 'body' / 'front' (весь корпус / все фасады).
const rgbOpen = new Set();
const swCache = new Map();
const texImg = (t, color) => { const k = `${t}|${color}`; if (!swCache.has(k)) swCache.set(k, swatchUrl(t, color)); return swCache.get(k); };
const hexOf = (c) => DECORS[c]?.color || (/^#[0-9a-f]{6}$/i.test(c) ? c : '#cccccc');
const FIN_DEF = { body: 'white', front: 'white', top: 'marbleW', trim: 'brass', clad: 'powder' };
// стороны плиты: 'side:+' / 'side:-' — выбранной детали, 'inner' — изнанка всех фасадов
const sideCur = (t) => { if (t === 'inner') return m.sides?.['@front']?.['-']; const p = selParts()[0]; return p && (m.sides?.[p.key] || (p.mat === 'front' && m.sides?.['@front']))?.[t.slice(5)]; };
function setSide(m, key, k, v) { const base = m.sides?.[key] || (key[0] !== '@' && built.parts.find((p) => p.key === key)?.mat === 'front' ? m.sides?.['@front'] : null), s = { ...base }; if (v) s[k] = v; else delete s[k]; const role = key[0] !== '@' && built.parts.find((p) => p.key === key)?.mat === 'front' && m.sides?.['@front']; if (Object.keys(s).length || role) (m.sides ||= {})[key] = s; else if (m.sides) delete m.sides[key]; if (m.sides && !Object.keys(m.sides).length) delete m.sides; }
function sidesHtml(p) {
  if (!p.decor || p.look || p.mat === 'back' || p.mat === 'glass' || p.bent || p.prism) return '';
  const N = SIDES[p.tilt && p.mat === 'front' ? 2 : thickAx(p)], row = (k) => { const v = sideCur(`side:${k}`); return `<div class="sd-row"><span class="ins-sw" style="background:${swOf(v || p.decor)}"></span><span><b>${N[k][0].toUpperCase()}${N[k].slice(1)}</b><small>${esc(v ? decorName(v) : 'как вся деталь')}</small></span><button data-act="side-pick" data-k="${k}" aria-expanded="${ui.side === k}">Цвет…</button>${v ? `<button class="x" data-act="side-off" data-k="${k}" title="Как вся деталь" aria-label="Как вся деталь">×</button>` : ''}</div>${ui.side === k ? `<div class="sel-paint">${finishPicker(`side:${k}`)}</div>` : ''}`; };
  return more('sides', `Стороны: ${p.sides ? esc(p.decorName) : 'одного цвета'}`, `${row('+')}${row('-')}<p class="hint">Кромка и торцы — цвета всей детали. Двухцветная плита считается отдельным листом.</p>`);
}
const innerHtml = () => { const v = sideCur('inner'); return `<label class="tog"><input type="checkbox" data-act="inner" ${v ? 'checked' : ''}> Фасады изнутри другого цвета</label>${v ? finishPicker('inner') : ''}`; };
const finCurrent = (target) => (target === 'inner' ? sideCur('inner') || 'white' : /^side:/.test(target) ? sideCur(target) || selParts()[0]?.decor || 'white' : target === 'rep' ? MU.rep() || 'white' : target === 'sel' ? selParts()[0]?.decor || 'white' : FIN_DEF[target] ? m.decor[target] || FIN_DEF[target] : paint.color);
function finishPicker(target, cur = finCurrent(target)) {
  const { c } = splitFinish(cur), t = effTex(cur), hex = hexOf(c);
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `<div class="fin" data-fin="${target}">${['body', 'front', 'top'].includes(target) ? MU.kindsHtml(`@${target}`) : target === 'sel' ? MU.kindsHtml('sel') : ''}${target === 'front' && m.type !== 'table' ? `<div class="pf-all"><span>Волокна</span><span class="seg">${[['', 'по длине'], ['v', 'вертикально'], ['h', 'горизонтально']].map(([k, l]) => `<button data-act="front-grain" data-v="${k}" aria-pressed="${(m.rules.frontGrain || '') === k}">${l}</button>`).join('')}</span></div>` : ''}
    ${decorPal(c, (k) => `data-kind="base" data-c="${k}"`, `<button class="rgbtog ${rgbOpen.has(target) ? 'on' : ''} ${/^#/.test(c) ? 'cur' : ''}" data-kind="rgbtog" aria-pressed="${rgbOpen.has(target)}" title="Любой цвет"><span style="background:${hex}"></span>RGB</button>`)}
    ${rgbOpen.has(target) ? `<div class="rgb">
      <input type="color" data-kind="hex" value="${hex}" aria-label="Выбрать цвет">
      ${['R', 'G', 'B'].map((n, i) => `<label class="rgbl">${n}<input type="range" min="0" max="255" value="${rgb[i]}" data-kind="ch" data-i="${i}" aria-label="${n}"><input type="number" min="0" max="255" value="${rgb[i]}" data-kind="ch" data-i="${i}" aria-label="${n}, число"></label>`).join('')}
      <label class="rgbl">HEX<input type="text" value="${hex.toUpperCase()}" data-kind="hext" maxlength="7" spellcheck="false" aria-label="Код цвета"></label>
    </div>` : ''}
    <div class="texs" role="group" aria-label="Текстура">${[...Object.entries(TEXTURES), ...Object.entries(LIB_TEX_NAMES)].map(([k, name]) => `<button class="texb ${(t || 'none') === k ? 'on' : ''}" data-kind="tex" data-t="${k}" title="${esc(name)}" aria-pressed="${(t || 'none') === k}"><img src="${texImg(k, hex)}" alt=""><span>${esc(name.replace(' (без текстуры)', ''))}</span></button>`).join('')}</div>
    ${packMatsHtml(t, (e) => `data-kind="tex" data-t="${texKey(e)}"`)}
  </div>`;
}
function setFinish(target, value) {
  if (target === 'pick') { paint.color = value; renderPaintBar(); return; }
  if (target === 'row') { paintRow(value); return; }
  if (target === 'rep') { MU.setRep(value); return; }
  if (target === 'sel') { const keys = [...sel]; commit((m) => { keys.forEach((k) => { m.paint[k] = value; }); }); return; }
  if (target === 'inner') { commit((m) => setSide(m, '@front', '-', value)); return; }
  if (/^side:/.test(target)) { const k = selParts()[0]?.key; if (k) commit((m) => setSide(m, k, target.slice(5), value)); return; }
  commit((m) => { m.decor[target] = value; });
}
function finishEvent(el, isChange) {
  const box = el.closest('.fin');
  if (!box || !el.dataset.kind) return false;
  const target = box.dataset.fin, cur = splitFinish(finCurrent(target));
  const kind = el.dataset.kind;
  if (!isChange) {
    if (kind === 'base') { if (target === 'pick') paint.open = false; setFinish(target, joinFinish(el.dataset.c, cur.t)); } // кисть: выбрал цвет — сразу красить
    // картинка из библиотеки — это уже готовый цвет: основу ставим белой, чтобы не затемнять фото
    if (kind === 'tex') setFinish(target, joinFinish(/^(lib|pk):/.test(el.dataset.t) ? '#ffffff' : cur.c, el.dataset.t));
    if (kind === 'rgbtog') { rgbOpen.has(target) ? rgbOpen.delete(target) : rgbOpen.add(target); rerenderFinish(target); }
    return true;
  }
  let hex = hexOf(cur.c);
  if (kind === 'hex') hex = el.value;
  if (kind === 'hext') { const v = el.value.trim().replace(/^#?/, '#'); if (!/^#[0-9a-f]{6}$/i.test(v)) return true; hex = v.toLowerCase(); }
  if (kind === 'ch') { const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); rgb[+el.dataset.i] = Math.max(0, Math.min(255, Math.round(+el.value) || 0)); hex = `#${rgb.map((x) => x.toString(16).padStart(2, '0')).join('')}`; }
  setFinish(target, joinFinish(hex, cur.t));
  return true;
}
// стиль показа: реалистичный, простой цвет, каркас, прозрачный
function setLookStyle(v) {
  const real = v === 'real', c = document.querySelector('[data-look="real"]'), g = $('#asm [data-look="ghost"]');
  if (c) c.checked = real; if (g) g.value = v === 'ghost' ? 0.7 : 0;
  view.setLook({ real, wire: v === 'wire', ghost: v === 'ghost' ? 0.7 : 0 }); rview.setLook({ real });
  document.querySelectorAll('[data-act="look-style"]').forEach((x) => { x.value = v; });
  try { localStorage.setItem('mebel3d.real', real ? '1' : '0'); } catch (e2) { /* нет хранилища */ }
}
const syncOrtho = () => { const c = document.querySelector('[data-act="ortho"]'); if (c) c.checked = view.isOrtho(); };
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset?.act === 'look-style') setLookStyle(t.value);
  if (t.dataset?.act === 'ortho') view.setOrtho(t.checked);
  if (HU.change(t)) return;
  if (t.dataset.tp && TOP.change(t)) return;
  if (t.closest?.('#specs')) { if (PU.specsChange(t)) return; EU.specsChange(t); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.pf) { e.preventDefault(); e.target.blur(); } });
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-ed2]'); if (b) EU.specsClick(b.dataset.ed2); const h = e.target.closest?.('[data-hu],[data-hbdel],[data-je-do],[data-je-scope]'); if (h) HU.click(h); const mk = e.target.closest?.('[data-mk],[data-mk-act]'); if (mk) MU.click(mk); const u = e.target.closest?.('[data-pu],[data-ou-do],[data-ou-pre],[data-ou-seg],[data-ou-pt]'); if (u) PU.specsClick(u); });
document.addEventListener('input', (e) => { if (e.target.dataset?.hq) HU.change(e.target); });
function rerenderFinish(target) {
  if (target === 'rep') { MU.redraw(); return; }
  if (target === 'pick') renderPaintBar(); else if (target === 'row') renderParts(); else { renderPanel(); renderSpecs(); }
}
// живой предпросмотр цвета у ползунков RGB, без пересчёта модели
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.look === 'light') { setLight(el.value); return; }
  if (el.dataset.look) { const v = el.type === 'checkbox' ? el.checked : +el.value; view.setLook({ [el.dataset.look]: v }); if (el.dataset.look === 'real') { rview.setLook({ real: v }); try { localStorage.setItem('mebel3d.real', v ? '1' : '0'); } catch (e2) { /* нет хранилища */ } } return; }
  if (el.dataset.kind !== 'ch' || !el.closest('.fin')) return;
  const lab = el.closest('.rgbl');
  lab.querySelectorAll('input').forEach((x) => { if (x !== el) x.value = el.value; });
});
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('shp')) shpOpen = e.target.open; }, true);
document.addEventListener('click', (e) => { const el = e.target.closest('[data-kind]'); if (el && el.tagName === 'BUTTON') finishEvent(el, false); });
document.addEventListener('change', (e) => { if (e.target.dataset?.kind) finishEvent(e.target, true); });

// «Покраска» — кисть: узкая строка над 3D (кисть, недавние, что красить, пипетка);
// большой выбор цвета открывается только по нажатию на кисть — окошком сбоку, модель остаётся видна.
const BRUSH_SCOPE = { one: 'Деталь', same: 'Такие же', group: 'Группу' };
function brushSw(v, big) {
  const { c } = splitFinish(v), t = effTex(v), hex = hexOf(c);
  const img = t ? texImg(t, /^lib:/.test(t) ? '#ffffff' : hex) : null;
  return `<span class="bdot ${big ? 'big' : ''}" style="background:${hex}">${img ? `<img src="${img}" alt="">` : ''}</span>`;
}
function renderPaintBar() {
  $('#paintbar').hidden = !paint.on;
  $('#paintbtn').setAttribute('aria-pressed', paint.on);
  syncTools();
  $('#view').classList.toggle('painting', paint.on && !paint.pip);
  $('#view').classList.toggle('picking', paint.on && paint.pip);
  if (!paint.on) return;
  const name = decorName(paint.color) || paint.color;
  $('#paintbar').innerHTML = `<div class="brush">
      <button class="bcur ${paint.open ? 'on' : ''}" data-act="paint-open" aria-expanded="${paint.open}" title="Выбрать цвет и текстуру кисти">${brushSw(paint.color, true)}<span class="bname">${esc(name)}</span><span class="bcar">▾</span></button>
      ${paint.recent.filter((v) => v !== paint.color).length ? `<span class="brec">${paint.recent.filter((v) => v !== paint.color).map((v) => `<button class="bsw" data-act="paint-recent" data-v="${esc(v)}" title="${esc(decorName(v) || v)}">${brushSw(v)}</button>`).join('')}</span>` : ''}
      <span class="seg bscope" role="group" aria-label="Что красить">${Object.entries(BRUSH_SCOPE).map(([k, n]) => `<button data-act="paint-sc" data-sc="${k}" aria-pressed="${paint.scope === k}">${n}</button>`).join('')}</span>
      <button data-act="paint-pip" aria-pressed="${paint.pip}" title="Пипетка: взять цвет с детали">Пипетка</button>
      <span class="hint">${paint.pip ? 'Щёлкните по детали — её цвет станет кистью' : 'Щёлкните по детали — покрасится'}</span>
      <span class="bsp"></span>
      <button data-act="paint-all" title="Покрасить кистью всё изделие">Всё изделие</button><button data-act="paint-clear" title="Убрать всю покраску">Сбросить</button><button class="primary" data-act="paint-done">Готово</button>
    </div>
    ${paint.open ? `<div class="brushpop" role="dialog" aria-label="Цвет кисти"><div class="bphead"><b>Кисть</b><button data-act="paint-open" aria-label="Закрыть">✕</button></div>${finishPicker('pick')}</div>` : ''}`;
}

let editPid = null; // другое изделие — спрятанное, группа и инструмент начинаются заново
function render() {
  if (editPid !== (m.pid || '')) { editPid = m.pid || ''; EU.reset(); }
  issues = check(m, built, layoutWarnings);
  sel = sel.filter((k) => built.parts.some((p) => p.key === k));
  if (node && !(nkey(node) != null ? lvExists(m, built, nkey(node)) : treeModel().groups.some((g) => g.id === node))) node = null;
  LV.closePop();
  renderIssueBadge();
  renderPanel();
  renderSpecs();
  renderPaintBar();
  const oi = objIt();
  if (oi) showObj3d(oi); else { view.update(m, built); cutSync(); }
  sel = sel.filter((k) => built.parts.some((p) => p.key === k));
  if (!oi) { view.select(hiIds()); EU.sync(); }
  syncLevel();
  showObjPane(tab, oi);
  if (tab === 'parts' && !oi) renderParts();
  if (tab === 'ws') ws.render();
  if (tab === 'cost') cost.render();
  if (tab === 'design' && !oi) dz.render();
  if (tab === 'free') fz.render();
  if (tab === 'room') roomUI.render();
  $('#name').value = space === 'room' ? (RM ? RM.name : 'Новое помещение') : m.name;
  $('#wshdim').textContent = roomSide() ? (RM ? `${mTxt(RM.room.W)} × ${mTxt(RM.room.D)} м` : '') : `${Math.round(m.W)} × ${Math.round(m.H)} × ${Math.round(m.D)}`;
  savedMark();
  syncCmdBadge();
  updateTabs(); updateNext(); updateShell();
  $('#undo').disabled = !H().undo.length;
  $('#redo').disabled = !H().redo.length;
}

const mTxt = (v) => (Math.round(v / 10) / 100).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
// подвкладка помещения: обстановка, стены и окна, проверка
function roomSub(sub) {
  roomUI.st.sub = sub;
  if (tab !== 'room') setTab('room'); else { renderPanel(); renderSpecs(); updateShell(); }
  $('#panel').scrollTop = 0; showSide('l', true);
}

// Шаги по порядку. «Изделие»: Сборка → Дизайнер → (Детали) → Мастерская → Стоимость.
// «Помещение»: План → Модуль → Дизайнер → (Детали) → Мастерская → Стоимость. Справа внизу — «Далее».
const STEP_NAMES = { room: 'План', asm: 'Сборка', design: 'Дизайнер', parts: 'Детали', ws: 'Мастерская', cost: 'Стоимость' };
const MODULE_TABS = ['asm', 'design', 'parts'];
const hasModules = () => !!RM?.items.length;
const stepTabs = () => (space === 'room' ? ['room', ...(hasModules() ? MODULE_TABS : []), 'ws', 'cost'] : MODULE_TABS.concat('ws', 'cost'));
function nextStep() { const a = stepTabs(), i = a.indexOf(tab); return i >= 0 && i < a.length - 1 ? a[i + 1] : null; }
const stepName = (k) => (space === 'room' && k === 'asm' ? 'Модуль' : STEP_NAMES[k]);
function updateNext() {
  const b = $('[data-act="next-step"]'), n = nextStep();
  if (!b) return;
  b.hidden = !n || (space === 'room' && tab === 'room' && !RM);
  if (n) { b.textContent = `Далее: ${stepName(n)} →`; b.title = 'Следующий шаг'; }
}
// Вкладки модуля в «Помещении» доступны, когда в помещении есть модули
function updateTabs() {
  const noMod = space === 'room' && !hasModules();
  for (const k of MODULE_TABS) {
    const b = document.querySelector(`.tabs [data-tab="${k}"]`);
    if (!b) continue;
    b.disabled = noMod;
    b.title = noMod ? 'Сначала поставьте что-нибудь в помещение (шкаф, тумбу, диван…)' : b.dataset.tip || '';
  }
}

// Переключить рабочее место. to — вкладка (null — не переключать вкладку, это сделает вызывающий).
function setSpace(s, to = undefined) {
  if (s !== space) {
    if (space === 'room') roomEditing = editing;
    space = s; sel = []; paint.on = false;
    if (s === 'furn') { editing = null; m = furn; }
    else {
      const it = RM?.items.find((x) => x.id === (roomEditing || roomSel) && x.m);
      editing = it ? it.id : null; m = it ? it.m : furn;
    }
    document.body.classList.toggle('sp-room', s === 'room');
    ui.space = s; saveUi();
    document.querySelectorAll('[data-space]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.space === s)));
    recompute();
  }
  if (to === null) return;
  setTab(to || lastTab[s]);
  render(); view.reframe(m);
}
// ---------- Оболочка: рельс рабочих мест слева, у каждого места своя строка вкладок ----------
// Места: Главная · Изделие · Помещение · Производство (раскрой … стоимость) · Подача (3D без правки, фото, видео, КП) · Библиотека · Настройки
const MAKE_TABS = ['ws', 'cost'];
let pres = false, lastMake = 'ws';
const wsp = () => (pres ? 'show' : tab === 'home' ? 'home' : tab === 'files' ? 'set' : tab === 'lib' ? 'lib' : MAKE_TABS.includes(tab) ? 'make' : space);
const WSP_TITLE = { home: 'Главная', lib: 'Библиотека', set: 'Настройки' };
function updateShell() {
  const w = wsp(), b = document.body;
  b.dataset.wsp = w;
  b.classList.toggle('wide', !['furn', 'room'].includes(w));
  document.querySelectorAll('.rail [data-go]').forEach((x) => { if (x.dataset.go === w) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  const roomScope = space === 'room' && (wsScope === 'room' || !editing);
  document.querySelectorAll('.tabs [data-tab]').forEach((x) => {
    const sec = x.dataset.sec;
    const sub = x.dataset.rsub, inMod = w === 'room' && MODULE_TABS.includes(tab);
    // в «Помещении» видны либо подвкладки комнаты, либо вкладки открытого модуля
    x.hidden = !x.classList.contains(`w-${w}`) || (!!sec && tab === 'ws' && roomScope && !ws.roomOk(sec)) || (w === 'room' && (sub ? inMod || !RM : !inMod));
    x.setAttribute('aria-selected', String(sec ? tab === 'ws' && ws.st.sec === sec : sub ? tab === 'room' && roomUI.st.sub === sub : x.dataset.tab === tab));
  });
  $('.tab-back').hidden = !(w === 'room' && MODULE_TABS.includes(tab));
  const tn = $('.tab-n'); tn.hidden = !roomIssues.length || !RM; tn.textContent = roomIssues.length;
  const h = $('.wsh-h'), title = WSP_TITLE[w];
  h.hidden = !title; if (title) h.textContent = title;
  $('#name').hidden = !!title;
  $('.scope-sw').hidden = !['make', 'show'].includes(w);
  document.querySelectorAll('.scope-sw [data-space]').forEach((x) => { x.disabled = x.dataset.space === 'room' && !RM; });
}
// «Подача»: изделие или помещение в 3D без панелей и инструментов правки; сверху — фото, видео, снимок, предложение
function setPres(on) {
  if (on) {
    paint.on = false;
    if (space === 'room' && RM) { roomSel = null; pickModule(null); setTab('room'); roomUI.render(); if (!roomUI.is3d()) { roomUI.st.view = 'split'; roomUI.render(); } }
    else setTab(space === 'room' ? 'room' : 'asm');
    renderPaintBar();
  }
  pres = !!on;
  document.body.classList.toggle('pres', pres);
  syncLevel(); // клиенту — без рамки уровня и приглушения
  updateShell();
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
function goWsp(g) {
  if (g === 'home') return setTab('home');
  if (g === 'lib') return setTab('lib');
  if (g === 'set') return setTab('files');
  if (g === 'show') return setPres(true);
  if (g === 'make') return setTab(lastMake);
  // «Изделие» / «Помещение»: последняя вкладка этого места
  if (g === space && pres) { setPres(false); return setTab(lastTab[space]); }
  if (g === space) return setTab(lastTab[space]);
  setSpace(g);
}
// в «Производстве» и «Подаче» переключатель «Изделие / Помещение» меняет, чьё это, но не уводит со страницы
function setScope(s) {
  const w = wsp();
  if (w !== 'make' && w !== 'show') return setSpace(s);
  if (s === 'room' && !RM) return;
  setSpace(s, null);
  if (w === 'make') { wsScope = s === 'room' ? 'room' : 'item'; cost.st.scope = wsScope; setTab(tab); render(); }
  else { setPres(true); render(); view.reframe(m); }
}
function setTab(t) {
  // вкладки чужого рабочего места переключают и место
  if (t === 'room' && space !== 'room') return setSpace('room', 'room');
  if (t === 'free' && space !== 'furn') return setSpace('furn', 'free');
  if (space === 'room' && MODULE_TABS.includes(t) && !editing && !objIt()) {
    // модуль не выбран — берём выбранный на плане (шкаф или покупную вещь) или первый
    const pick = RM?.items.find((x) => x.id === roomSel);
    if (pick && !pick.m) objFocus = pick.id;
    const it = objIt() ? null : RM?.items.find((x) => x.id === roomSel && x.m) || RM?.items.find((x) => x.m) || null;
    if (!it && !objIt() && RM?.items.length) objFocus = RM.items[0].id;
    if (objIt()) { /* показываем вещь */ } else if (it) { editing = it.id; roomSel = it.id; m = it.m; sel = []; recompute(); view.reframe(m); } else t = 'room';
  }
  const was = tab;
  tab = t;
  if (pres) { pres = false; document.body.classList.remove('pres'); }
  if (MAKE_TABS.includes(t)) lastMake = t;
  else if (!['files', 'lib', 'home'].includes(t)) lastTab[space] = t;
  // «Мастерская» и «Стоимость»: в «Изделии» — само изделие; в «Помещении» — всё помещение (с плана) или модуль (с его вкладок)
  if (t === 'ws' || t === 'cost') {
    const sc = space === 'room' && (!editing || was === 'room') ? 'room' : 'item';
    if (was !== 'ws' && was !== 'cost') { wsScope = sc; cost.st.scope = sc; }
  }
  $('#room').hidden = t !== 'room';
  document.body.classList.toggle('in-room', t === 'room');
  placeCmd();
  if (t === 'room' || was === 'room') { renderPanel(); renderSpecs(); renderIssueBadge(); }
  else if (t !== was) { renderSpecs(); syncLevel(); }
  $('#name').value = space === 'room' ? (RM ? RM.name : 'Новое помещение') : m.name;
  if (t === 'room') roomUI.render();
  $('#asm').hidden = t !== 'asm';
  if (t === 'asm' && !objIt()) navHelp.first(); if (t === 'room' && RM) roomUI.help.first();
  $('#parts').hidden = t !== 'parts';
  $('#ws').hidden = t !== 'ws';
  $('#cost').hidden = t !== 'cost';
  if (t === 'cost') cost.render();
  $('#design').hidden = t !== 'design';
  $('#free').hidden = t !== 'free';
  $('#lib').hidden = t !== 'lib';
  if (t === 'lib') lib.render();
  $('#files').hidden = t !== 'files';
  if (t === 'files') files.render();
  $('#home').hidden = t !== 'home';
  if (t === 'home') { drawHome(); homeFiles.render(); }
  updateTabs(); updateNext(); updateShell(); applyWidths();
  pview.setActive(t === 'parts'); PU.setActive(t === 'parts' && !objIt());
  const oi = objIt();
  showObjPane(t, oi);
  if (t === 'parts' && !oi) renderParts();
  if (t === 'ws') ws.render();
  if (t === 'design' && !oi) dz.render();
  if (t === 'free') fz.render();
}
// покупная вещь на «Дизайнере» и «Деталях»: её карточка вместо чертежа шкафа
function showObjPane(t, oi) {
  const on = !!oi && (t === 'design' || t === 'parts');
  document.body.classList.toggle('obj-mode', !!oi);
  $('#objpane').hidden = !on;
  if (on) { $('#design').hidden = true; $('#parts').hidden = true; $('#objpane').innerHTML = objCardHtml(oi); }
}

// ---------- События ----------
const num = (el) => { const v = parseFloat(el.value); return Number.isFinite(v) && v > 0 ? v : null; };
const comp = (el) => m.sections[+el.dataset.s].comps[+el.dataset.c];
const markCustom = (el) => { m.sections[+el.dataset.s].preset = 'custom'; };

document.addEventListener('change', (e) => {
  const el = e.target, a = el.dataset.act;
  if (!a) return;
  const v = num(el);
  if (a === 'dim' && v) commit((m) => { m[el.dataset.k] = v; });
  if (a === 'free-dim') { const s = parseLen(el.value); if (s >= 50 && s <= 10000) commit((m) => { stretchFree(m, +el.dataset.k, s); }); else renderSpecs(); }
  if (a === 'thk-in') { const T = parseLen(el.value); if (T >= 3 && T <= 60) commit((m) => { m.rules[el.dataset.k] = T; }); else { showNote('Толщина — от 3 до 60 мм.'); renderSpecs(); } }
  if (a === 'shelf-y' && v != null) { const k = `${el.dataset.s}-shelf${+el.dataset.c}`; commit((m) => { moveShelf(m, el.dataset.s, +el.dataset.c, v); }); if (built.parts.some((p) => p.key === k)) setSel([k]); }
  if (a === 'niche') commit((m) => { m.niche = m.niche || { w: [0, 0, 0], h: [0, 0, 0] }; m.niche[el.dataset.k][+el.dataset.i] = v > 0 ? v : 0; });
  if (a === 'slope-side') commit((m) => { if (!el.value) delete m.slope; else m.slope = { side: el.value, h: m.slope?.h || Math.max(300, Math.round((m.H * 0.75) / 10) * 10) }; });
  if (a === 'slope-h') { if (v >= 300 && v < m.H) commit((m) => { m.slope.h = v; }); else { showNote(`Низкая сторона — от 300 мм и меньше высоты изделия (${Math.round(m.H)} мм).`); renderSpecs(); } }
  if (a === 'sec-stepf') { const x = parseFloat(el.value) || 0, max = Math.round(m.D - 200); if (m.slope) { showNote('Под скатом все секции одной глубины спереди.'); renderSpecs(); } else if (x >= 0 && x <= max) commit((m) => { const s = m.sections[+el.dataset.s]; if (x > 0) s.stepF = x; else delete s.stepF; }); else { showNote(`Секцию можно сделать мельче на 0–${max} мм.`); renderSpecs(); } }
  if (a === 'sec-knee') commit((m) => { const s = m.sections[+el.dataset.s]; if (el.checked) { s.knee = true; if (m.rules.backMode && m.rules.backMode !== 'nail') m.rules.backMode = 'nail'; } else delete s.knee; });
  if (a === 'frame') { const k = el.dataset.k, q = FRAMES[m.frame?.k]?.opts[k]; if (q) { const x = q.flag ? +el.checked : q.list ? el.value : parseFloat(el.value); if (typeof x === 'number' && !q.flag && !(x >= q.a && x <= q.b)) { showNote(`${q.label}: от ${q.a} до ${q.b}.`); renderSpecs(); } else commit((m) => { m.frame[k] = x; }); } }
  if (a === 'sec-step') { const max = Math.round(m.D - 150); if (v >= 0 && v <= max) commit((m) => { const s = m.sections[+el.dataset.s]; if (v > 0) { s.step = v; if (m.rules.backMode && m.rules.backMode !== 'nail') { m.rules.backMode = 'nail'; showNote('Задняя стенка стала накладной: у секций разная глубина.'); } } else delete s.step; }); else { showNote(`Отступ от стены — от 0 до ${max} мм.`); renderSpecs(); } }
  // другое изделие из списка: новое с обычными размерами, прежнее вернёт ↶
  if (a === 'kind') {
    const k = el.value, keep = { body: m.decor.body, front: m.decor.front };
    commit(() => { m = newProduct(k, keep); });
    sel = []; view.reframe(m);
    if (k === 'free') setTab('free'); else if (tab === 'free') setTab('asm');
    showNote(`Новое изделие: «${PRODUCTS[k].name}». Прежнее можно вернуть кнопкой ↶.`);
  }
  if (a === 'linked') commit((m) => { m.linked = el.checked; });
  if (a === 'inner') commit((m) => setSide(m, '@front', '-', el.checked ? 'white' : null));
  if (a === 'back') commit((m) => { m.rules.back = el.checked ? 1 : 0; });
  if (a === 'decor') commit((m) => { m.decor[el.dataset.k] = el.value; });
  if (a === 'sec-w' && v) commit((m) => setSectionWidth(m, +el.dataset.s, v));
  if (a === 'comp-h' && v) commit((m) => { markCustom(el); return setCompHeight(m, +el.dataset.s, +el.dataset.c, v); });
  if (a === 'leaves') commit((m) => { m.sections[+el.dataset.s].leaves = +el.value; });
  if (a === 'shelf-kind') commit(() => { markCustom(el); if (el.value) comp(el).shelf = el.value; else delete comp(el).shelf; });
  if (a === 'dr-h') commit(() => { const d = el.value.split(/[;\s]+/).filter(Boolean).map((x) => Math.max(0, parseFloat(x.replace(',', '.')) || 0)), c = comp(el); markCustom(el); if (d.some((x) => x > 0)) c.dh = d.slice(0, c.drawers); else delete c.dh; });
  if (a === 'ndr' && v) commit(() => { markCustom(el); comp(el).drawers = Math.min(8, Math.round(v)); });
  if (a === 'fill') commit(() => {
    markCustom(el);
    const c = comp(el); c.fill = el.value;
    if (c.fill === 'drawers') { c.drawers = c.drawers || 2; c.front = 'drawer'; } else if (c.front === 'drawer') c.front = 'door';
  });
  if (a === 'front') commit(() => {
    markCustom(el);
    const c = comp(el); c.front = el.value;
    if (c.front === 'drawer') { c.fill = 'drawers'; c.drawers = c.drawers || 2; } else if (c.fill === 'drawers') c.fill = 'none';
  });
  if (a === 'preset' && el.value !== 'custom') commit((m) => {
    const s = m.sections[+el.dataset.s];
    const front = s.comps.some((c) => c.front === 'door') ? 'door' : 'open';
    s.comps = presetSection(el.value, front, s.leaves).comps;
    s.preset = el.value; if (SECTION_PRESETS[el.value]?.knee) s.knee = true; else delete s.knee;
  });
  if (a === 'add-sec' && el.value) commit((m) => {
    let s;
    if (el.value === 'copy') {
      s = JSON.parse(JSON.stringify(m.sections.at(-1)));
      s.id = newId('s'); s.comps.forEach((c) => { c.id = newId('c'); });
    } else s = presetSection(el.value, 'door', m.sections.at(-1)?.leaves || 2);
    s.fixed = false;
    s.w = m.sections.reduce((a, x) => a + x.w, 0) / m.sections.length;
    if (!m.linked) m.W += s.w + m.rules.t;
    m.sections.push(s);
  });
  if (a === 'rule' && el.dataset.k === 'drawerKg' && el.value === '') { commit((m) => { delete m.rules.drawerKg; }); return; }
  if (a === 'rule' && el.value !== '' && Number.isFinite(+el.value)) commit((m) => { m.rules[el.dataset.k] = parseFloat(el.value); });
  if (a === 'rule-s') commit((m) => { m.rules[el.dataset.k] = el.value; });
  if (a === 'cor' && el.value !== '' && Number.isFinite(parseFloat(el.value))) commit((m) => { m.corner = { ...cornerOf(m), [el.dataset.k]: Math.max(0, parseFloat(el.value.replace(',', '.'))) }; });
  if (a === 'cor-s') commit((m) => { if (el.dataset.k === 'k') setCornerKind(m, el.value); else m.corner = { ...cornerOf(m), [el.dataset.k]: el.value }; });
  if (a === 'isl' && el.value !== '' && Number.isFinite(+el.value)) commit((m) => { m.island[el.dataset.k] = Math.max(0, parseFloat(el.value)); });
  if (a === 'isl-s') commit((m) => { m.island[el.dataset.k] = el.dataset.k === 'endDoors' ? +el.value : el.value; });
  if (a === 'isl-b') commit((m) => { m.island[el.dataset.k] = el.checked; });
  if (a === 'cutup-n') splitSt.n = Math.max(2, Math.min(20, Math.round(+el.value) || 2)), splitSt.at = '';
  if (a === 'cutup-at') splitSt.at = el.value.trim();
  if ((a === 'shp-bev' || a === 'shp-bside') && sel.length === 1) {
    const key = sel[0], k = el.dataset.k;
    commit((m) => {
      const sh = ((m.shape ||= {})[key] ||= {}), b = (sh.bev ||= {});
      if (a === 'shp-bev') b[k] = (b[k] < 0 ? -1 : 1) * Math.max(0, Math.min(60, +el.value || 0)); else b[k] = Math.abs(b[k] || 0) * +el.value;
      if (!b[k]) delete b[k];
      if (!Object.keys(b).length) delete sh.bev;
      if (!Object.keys(sh).length) delete m.shape[key];
    });
  }
  if (/^shp-(t|a|b|tax|deg)$/.test(a) && sel.length === 1) {
    const key = sel[0], i = +el.dataset.i, p = built.parts.find((x) => x.key === key);
    if (/^shp-(a|b|deg)$/.test(a) && !(el.value !== '' && Number.isFinite(+el.value))) return;
    commit((m) => {
      m.shape ||= {};
      const sh = (m.shape[key] ||= {}), c = (sh.c ||= [null, null, null, null]);
      const dflt = Math.round(Math.min(50, (p ? Math.min(...p.box.slice(3).filter((v, j) => j !== thickAx(p))) : 100) / 3));
      if (a === 'shp-t') c[i] = el.value ? { t: el.value, a: c[i]?.a || dflt, ...(el.value !== 'round' ? { b: c[i]?.b || c[i]?.a || dflt } : {}) } : null;
      if (a === 'shp-a' && c[i]) c[i].a = Math.max(1, +el.value);
      if (a === 'shp-b' && c[i]) c[i].b = Math.max(1, +el.value);
      if (a === 'shp-tax') sh.tilt = { ax: el.value, deg: sh.tilt?.deg || 0 };
      if (a === 'shp-deg') sh.tilt = { ax: sh.tilt?.ax || 'x', deg: Math.max(-80, Math.min(80, +el.value)) };
      if (!c.some(Boolean)) delete sh.c;
      if (!+sh.tilt?.deg) delete sh.tilt;
      if (!Object.keys(sh).length) delete m.shape[key];
    });
  }
  if (a === 'rule-b') commit((m) => { m.rules[el.dataset.k] = el.checked; });
  if (a === 'fronts-view') { view.setFronts(el.value); view.update(m, built); view.select(hiIds()); syncLevel(); syncTools(); }
  if (a === 'by-level') { ui.byLevel = el.checked; saveUi(); }
  if (a === 'paint-scope') paint.scope = el.value;
  if (a === 'zoom') view.setZoom(2 ** +el.value);
});

function paintRow(color) {
  const p = built.parts.find((x) => x.key === sel[0]); if (!p) return;
  paint.color = color;
  commit((m) => { sameParts(built.parts, p).forEach((q) => { m.paint[q.key] = color; }); });
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const a = el.dataset.act, si = +el.dataset.s, ci = +el.dataset.c;
  if (a === 'goto-free') setTab('free');
  if (a === 'niche-clear') commit((m) => { delete m.niche; });
  if (a === 'sec-lock') commit((m) => { m.sections[si].fixed = !m.sections[si].fixed; });
  if (a === 'comp-lock') commit((m) => { const c = m.sections[si].comps[ci]; c.fixed = !c.fixed; });
  if (a === 'del-comp') commit((m) => { spliceComps(m, si, ci, 1); m.sections[si].preset = 'custom'; });
  if (a === 'add-comp') commit((m) => { m.sections[si].comps.push(compartment(300, 'none', false, { front: m.sections[si].comps.at(-1)?.front || 'door' })); m.sections[si].preset = 'custom'; });
  if (a === 'del-sec') commit((m) => { spliceSections(m, si, 1); });
  if (a === 'style') commit((m) => { m.style = { ...m.style, [el.dataset.k]: el.dataset.v }; });
  if (a === 'hwsys') commit((m) => { m.rules.hwSys = el.dataset.v; });
  if (a === 'open-stretch') openStretch();
  if (a === 'open-rules') openRules();
  if (a === 'close') closeModal();
  if (a === 'paint-open') { paint.open = !paint.open; renderPaintBar(); }
  if (a === 'paint-recent') { paint.color = el.dataset.v; renderPaintBar(); }
  if (a === 'paint-sc') { paint.scope = el.dataset.sc; renderPaintBar(); }
  if (a === 'paint-pip') { paint.pip = !paint.pip; paint.open = false; renderPaintBar(); }
  if (a === 'paint-done') { paint.on = false; paint.open = paint.pip = false; renderPaintBar(); }
  if (a === 'paint-all') commit((m) => { built.parts.filter((p) => p.mat !== 'back').forEach((p) => { m.paint[p.key] = paint.color; }); });
  if (a === 'paint-clear') commit((m) => { m.paint = {}; delete m.sides; });
  if (a === 'row-part') { setSel([cutList(built.parts)[+el.dataset.i].keys[0]]); setTab('parts'); }
  if (a === 'show-part') { setSel([el.dataset.k]); setTab('parts'); }
  if (a === 'zoom-in') view.zoomBy(1.25);
  if (a === 'zoom-out') view.zoomBy(0.8);
  if (a === 'zoom-fit') view.fit();
  if (a === 'nav-help') navHelp.toggle();
  if (a === 'decor-b') commit((m) => { m.decor[el.dataset.k] = el.dataset.c; });
  if (a === 'mode-full') setMode('full');
  // выделение и двери
  // у гармошки настройки хранятся у первой половины
  const sd = () => [...new Map(selParts().filter((p) => p.name === 'Дверь').map((p) => { const k = p.foldOf || p.key; return [k, built.parts.find((x) => x.key === k)]; })).values()];
  if (a === 'sel-clear') setSel([]);
  if (a === 'tr-tog') { const n = el.dataset.n; if (treeOpen.has(n)) treeOpen.delete(n); else treeOpen.add(n); saveTree(); renderPanel(); }
  if (a === 'tr-node') {
    const n = el.dataset.n || null;
    if (nkey(n) != null) { selectKey(nkey(n)); return; }
    sel = []; hwSel = null; node = n; syncLevel();
    if (n) { treeOpen.add(n); saveTree(); }
    view.select(hiIds()); renderPanel(); renderSpecs();
  }
  if (a === 'tr-eye') {
    const g = treeModel().groups.find((x) => x.id === el.dataset.g), keys = !g ? [] : el.dataset.i != null ? g.items[+el.dataset.i].keys : g.items.flatMap((it) => it.keys);
    EU.toggleHidden(keys); renderPanel();
  }
  if (a === 'dim-del') commit((m) => delDim(m, el.dataset.id));
  if (a === 'tpl-open') TPL.open(el.dataset.k ? el.dataset.k.split(',') : null);
  if (a === 'tpl-piece') TPL.askSave(pieceTpl(m), m.name);
  if (a === 'tpl-sec') TPL.askSave(sectionTpl(m, +el.dataset.s), m.sections[+el.dataset.s].name || `${m.name}: ${tr('Секция')} ${+el.dataset.s + 1}`);
  if (a === 'tpl-block') TPL.askSave(blockTpl(m, built, sel), sel.length === 1 ? labelOf(sel[0]) : `${m.name}: ${tr('блок')}`);
  if (a === 'tr-sel') {
    const it = treeModel().groups.find((g) => g.id === el.dataset.g)?.items[+el.dataset.i];
    if (it?.drawer && !(e.metaKey || e.ctrlKey) && m.type === 'cabinet') { selectKey(it.id); return; }
    if (it) setSel(e.metaKey || e.ctrlKey ? [...new Set([...sel, ...it.keys])] : it.keys);
  }
  if (a === 'tr-hw') {
    const n = el.dataset.n;
    sel = []; node = null; hwSel = { name: n, label: n, where: '' };
    view.select(view.hwList().map((h, i) => (h.name === n ? `hw:${i}` : null)).filter(Boolean));
    renderPanel(); renderSpecs();
  }
  if (a === 'go-make') goWsp('make'); if (a === 'versions') VER.open();
  if (a === 'tr-lv') selectKey(nkey(el.dataset.n));
  if (a === 'blk-all' || a === 'blk-off') { const f = blkRun; blkRun = null; hideToast(); f?.(a === 'blk-all' ? 'all' : 'off'); }
  if (a === 'part-lock') toggleLock(sel);
  if (a === 'sel-sim') { const p = selParts()[0]; if (p) setSel(similarParts(built.parts, p, el.dataset.v).map((x) => x.key)); }
  if (a === 'band-all') { const n = thinEdges().length; if (commit((mm) => { bandEdges(mm, thinEdges(), +mm.rules.edgeVisible || 1); })) showNote(`Кромка поставлена на края: ${n}.`); }
  if (a === 'keys') openModal('Горячие клавиши', keysHtml());
  if (a === 'unlock-run') { const f = unlockRun; unlockRun = null; hideToast(); f?.(); }
  if (a === 'chg-show') { selectKey(null); view.select(built.parts.filter((p) => chgKeys.includes(p.key)).map((p) => p.id)); }
  if (a === 'depth-eng') { if (simple()) setMode('full'); if (!sel.length) { const k = curKey(), p = k ? partsOf(m, built, k)[0] : built.parts[0]; if (p) setSel([p.key]); } setTab('parts'); }
  if (a === 'cmd-help') cmdHelp();
  if (a === 'cmd-ai-send') { const box = cmdBar.querySelector('[data-cmd-auto]'); if (box?.checked) setAiSettings({ cmdAuto: true }); aiCmdSend(); }
  if (a === 'cmd-ai-no') { cmdPending = null; closeCmdHelp(); }
  if (a === 'cmd-ai-undo') { closeCmdHelp(); $('#undo').click(); }
  if (a === 'cmd-ai-set') { closeCmdHelp(); setTab('files'); files.openAi(); }
  if (a === 'cmd-ex') { $('#cmdin').value = el.dataset.t; closeCmdHelp(); $('#cmdin').focus(); }
  if (a === 'hw-show') { const ids = view.hwList().map((h, i) => (h.name === el.dataset.n ? `hw:${i}` : null)).filter(Boolean); sel = []; view.select(ids); if (!ids.length) showNote('Эта фурнитура в 3D не рисуется (или выключена в меню «Вид»).'); }
  if (a === 'shp-all' && sel.length === 1) {
    const key = sel[0], t = el.dataset.t;
    commit((m) => { m.shape ||= {}; const sh = (m.shape[key] ||= {}); sh.c = [0, 1, 2, 3].map(() => (t === 'round' ? { t, a: 50 } : { t, a: 50, b: 50 })); });
  }
  if (a === 'cutup-dir') { splitSt.dir = el.dataset.v; renderSpecs(); }
  if (a === 'cutup-go' && sel.length === 1) {
    const at = splitSt.at.split(/[\s;]+/).map((q) => parseLen(q)).filter((v) => v > 0), key = sel[0];
    panelAct((mm, b) => splitPanel(mm, b, key, { dir: splitSt.dir, n: splitSt.n, at: at.length ? at : null }), (r) => `Деталь разрезана, частей: ${r.ids.length}.`);
  }
  if (a === 'pan-join') { const ks = [...sel]; panelAct((mm, b) => joinPanels(mm, b, ks), () => 'Детали соединены в одну.'); }
  if (a === 'pan-glue') { const ks = [...sel]; panelAct((mm, b) => gluePanels(mm, b, ks), (r) => (r.lost ? `Детали склеены. Обработка внутри склейки убрана: ${r.lost}.` : 'Детали склеены в одну толстую.')); }
  if (a === 'shp-edit' && sel.length === 1) { const k = sel[0]; PU.openAt(k); setSel([k]); setTab('parts'); PU.setTool('form'); }
  if (a === 'shp-reset' && sel.length === 1) { const key = sel[0]; commit((m) => { if (m.shape) delete m.shape[key]; }); }
  if (a === 'front-grain') commit((m) => { m.rules.frontGrain = el.dataset.v; });
  if (a === 'thk') { const T = +el.dataset.v, k = el.dataset.k; commit((m) => { m.rules[k] = T; }); }
  if (a === 'j-open') openJoint(el.dataset.j);
  if (a === 'j-flip') { const j = built.joints.find((x) => x.id === el.dataset.j); if (j) commit((m) => { flipJoint(m, j); }); }
  if (a === 'split-go') {
    const box = el.closest('.dvd'), si = +el.dataset.s, t = box.querySelector('[data-split-t]').value, at = box.querySelector('[data-split-at]').value, ci = at === '' ? null : +at, pl = splitPlan(m, si, ci, t);
    splitErr = pl.err || ''; splitAt = at;
    if (pl.err) { renderSpecs(); const i = $('[data-split-t]'); if (i) { i.value = t; i.focus(); } } else { splitAt = ''; commit((m) => { divide(m, si, ci, t); }); showNote(`Разделено на ${pl.n}: ${pl.sizes.map(n1).join(' · ')} мм`); }
  }
  if (a === 'share-go' || a === 'share-eq') {
    const t = a === 'share-eq' ? '=' : $('[data-share-t]')?.value || '', r = shareSections(JSON.parse(JSON.stringify(m)), t);
    splitErr = r.err || '';
    if (r.err) { renderSpecs(); const i = $('[data-share-t]'); if (i) { i.value = t; i.focus(); } } else commit((m) => { shareSections(m, t); });
  }
  if (a === 'side-pick') { ui.side = ui.side === el.dataset.k ? null : el.dataset.k; renderSpecs(); }
  if (a === 'side-off') { const k = selParts()[0]?.key; if (k) commit((m) => setSide(m, k, el.dataset.k, null)); }
  if (a === 'sel-unpaint') { const keys = [...sel]; commit((m) => { keys.forEach((k) => { delete m.paint[k]; if (m.mk) delete m.mk[k]; }); }); }
  if (a === 'sel-paint') { const keys = [...sel]; commit((m) => { keys.forEach((k) => { m.paint[k] = el.dataset.c; }); }); }
  if (a === 'door-cfg') {
    const ps = [...sd(), ...selParts().filter((p) => el.dataset.f === 'handle' && p.name === 'Фасад ящика')];
    const f = { hinge: 'hinge', mech: 'mech', handle: 'handle' }[el.dataset.f], v = el.dataset.v;
    commit((m) => { m.doorCfg ||= {}; ps.forEach((p) => { const c = { ...(m.doorCfg[p.key] || {}) }; if (v === 'auto' || (f === 'mech' && v === 'hinge')) delete c[f]; else c[f] = v; m.doorCfg[p.key] = c; }); });
  }
  if (a === 'sel-leaves') { const ds = sd(); commit((m) => ds.map((d) => doorPlace(m, d).secs[0]).forEach((x) => { x.leaves = +el.dataset.v; })); }
  if (a === 'door-split' || a === 'door-merge-up' || a === 'door-merge-down') {
    const ds = sd();
    commit((m) => ds.forEach((d) => {
      const S = doorPlace(m, d).secs[0], cs = S.comps, [i, j] = d.comps;
      if (a === 'door-split') for (let c = i + 1; c <= j; c++) cs[c].split = true;
      if (a === 'door-merge-up' && cs[j + 1]?.front === 'door') cs[j + 1].split = false;
      if (a === 'door-merge-down' && i > 0 && cs[i - 1]?.front === 'door') cs[i].split = false;
      S.preset = 'custom';
    }));
  }
  if (a === 'door-open') view.toggleDoors(sd().map((d) => d.key));
  if (a === 'door-join') { const ds = sd(); commit((m) => ds.forEach((d) => { const q = doorPlace(m, d); if (q.last < q.list.length - 1) q.list[q.last].joinNext = true; })); }
  if (a === 'door-unjoin') { const ds = sd(); commit((m) => ds.forEach((d) => doorPlace(m, d).secs.forEach((x) => { x.joinNext = false; }))); }
  if (a === 'to-slide') commit((m) => { m.rules.doors = 'slide'; });
  if (a === 'to-hinged') commit((m) => { m.rules.doors = 'hinged'; });
  if (a === 'slide-n') commit((m) => { m.rules.slideN = +el.dataset.v; });
  if (a === 'view-preset') { view.go(el.dataset.v); syncOrtho(); }
  if (a === 'zoom-sel') view.focus(barCtx()?.keys || sel);
  if (a === 'add-sec-b') addSection();
});
// новая секция справа — копия последней (габарит растёт, если размеры не связаны)
function addSection() {
  commit((m) => {
    const s = JSON.parse(JSON.stringify(m.sections.at(-1)));
    s.id = newId('s'); s.comps.forEach((c) => { c.id = newId('c'); }); s.fixed = false;
    if (!m.linked) m.W += s.w + m.rules.t;
    m.sections.push(s);
  });
}

$('#doorsbtn').onclick = () => view.setOpen(!view.isOpen());
view.onOpenChange((on) => { const b = $('#doorsbtn'); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Закрыть' : 'Открыть'; if (tab === 'asm') EU.sync(); });
// разрез модели и запомненные виды
const CU = createCutUI({ bar: $('#cutbar'), views: $('[data-vsave]'), view, get: () => ({ m, built }), commit: (fn) => commit(fn), onChange: () => syncTools(),
  openDraw: (sec, k, at) => { ws.st.drawView = sec; ws.setCut(k, at); ws.setSec('draw'); goWsp('make'); setTab('ws'); ws.render(); } });
cutSync = CU.sync;
$('[data-tool="cut"]').onclick = () => CU.toggle();
$('.vmore').addEventListener('toggle', (e) => { if (e.target.open) CU.drawViews(); });
// плавающая панель инструментов: выбор / двигать / покраска / размеры (одна кнопка «нажата»)
const dimsBox = () => $('#asm [data-look="dims"]');
function syncTools() {
  document.querySelectorAll('[data-edt]').forEach((b) => b.setAttribute('aria-pressed', String(!paint.on && b.dataset.edt === EU.S.tool)));
  $('[data-tool="dims"]').setAttribute('aria-pressed', String(!!dimsBox()?.checked));
  $('[data-tool="inside"]').setAttribute('aria-pressed', String($('[data-act="fronts-view"]').value !== 'solid'));
  $('#moretools').setAttribute('aria-pressed', String(!paint.on && !MAIN_TOOLS.includes(EU.S.tool)));
  $('#paintbtn').setAttribute('aria-pressed', String(!!paint.on));
  $('[data-tool="cut"]').setAttribute('aria-pressed', String(!!CU.cut()));
}
$('[data-tool="inside"]').onclick = () => { const f = $('[data-act="fronts-view"]'); f.value = f.value === 'solid' ? 'ghost' : 'solid'; view.setFronts(moveMode && f.value === 'solid' ? 'ghost' : f.value); view.update(m, built); view.select(hiIds()); syncLevel(); syncTools(); };
$('[data-tool="dims"]').onclick = () => { const c = dimsBox(); c.checked = !c.checked; view.setLook({ dims: c.checked }); syncTools(); };
dimsBox().addEventListener('change', syncTools);
$('#paintbtn').onclick = () => { paint.on = !paint.on; paint.open = paint.pip = false; if (paint.on) { if (EU.S.tool !== 'sel') EU.setTool('sel'); paint.on = true; setSel([]); } renderPaintBar(); };
// режим «Двигать»: фасады на это время прозрачные, чтобы было видно и можно было взять полки
let moveMode = false;
function setMoveMode(on) {
  if (on === moveMode) return;
  moveMode = on; view.setMove(on);
  const fv = $('[data-act="fronts-view"]').value;
  view.setFronts(on && fv === 'solid' ? 'ghost' : fv);
  view.update(m, built); view.select(hiIds()); EU.sync();
}

// ---------- Строка команд под 3D ----------
const cmdBar = $('.cmdbar');
// одна строка на оба места: в «Помещении» она под чертежом и понимает команды о комнате
function placeCmd() {
  const room = tab === 'room', host = room ? $('#room') : $('#asm');
  if (cmdBar.parentNode !== host) { closeCmdHelp(); host.append(cmdBar); }
  $('#cmdin').placeholder = cmdShow(tr(room ? '«Поставь посудомойку справа от мойки», «комната 4000 x 3000»' : 'Скажите, что изменить: «ширина 2000», «подними полку 2 на 64», «добавь секцию»'));
}
function closeCmdHelp() { cmdBar.querySelector('.cmd-pop')?.remove(); }
function cmdHelp(msg = '') {
  if (cmdBar.querySelector('.cmd-pop') && !msg) return closeCmdHelp();
  closeCmdHelp();
  const on = aiSettings().on, room = tab === 'room';
  if (room) {
    cmdBar.insertAdjacentHTML('afterbegin', `<div class="cmd-pop">${msg ? `<p class="cmd-msg">${esc(msg)}</p>` : ''}<p class="hint">Строка понимает такие команды о помещении — нажмите, чтобы подставить.</p>
      <div class="cmd-ex">${ROOM_EX.map((t) => cmdShow(tr(t))).map((t) => `<button type="button" data-act="cmd-ex" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`);
    return;
  }
  cmdBar.insertAdjacentHTML('afterbegin', `<div class="cmd-pop">${msg ? `<p class="cmd-msg">${esc(msg)}</p>` : ''}<p class="hint">Без интернета строка понимает такие команды — нажмите, чтобы подставить.
    ${on ? 'Всё остальное пишите своими словами: просьбу поймёт ИИ-помощник (Claude).' : 'Просьбы своими словами («сделай шкаф для прихожей поуже, с ящиками внизу») понимает ИИ-помощник — он включается в настройках.'}</p>
    ${on ? '' : '<p><button type="button" class="ghost" data-act="cmd-ai-set">Включить ИИ-помощника</button></p>'}
    <div class="cmd-ex">${CMD_EX.map((t) => cmdShow(tr(t))).map((t) => `<button type="button" data-act="cmd-ex" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`);
}
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.cmdbar')) closeCmdHelp(); });
// Команда о помещении: сначала пробуем на копии — неудача не оставляет шага в «Отменить»
function runRoomCmd(text) {
  const c = parseRoomCommand(cmdToMm(text));
  if (!RM) return false;
  if (!c) { cmdHelp(`Не понял: «${text}».`); return false; }
  closeCmdHelp();
  if (c.t === 'undo') { $('#undo').click(); return true; }
  if (c.t === 'redo') { $('#redo').click(); return true; }
  if (c.t === 'open') { rview.setOpen(c.on); return true; }
  if (c.t === 'view') { if (!roomUI.is3d()) { roomUI.st.view = 'split'; roomUI.render(); } rview.viewPreset(c.v); return true; }
  const opt = { sel: roomSel, rows: roomRows(RM.roomType), decors: DECORS, alt: (x) => [tr(x, true)] };
  if (c.t === 'edit' || c.t === 'select') {
    const it = c.q ? findItem(RM, c.q, opt.alt) : RM.items.find((x) => x.id === roomSel);
    if (!it) { showNote(c.q ? `В помещении нет «${c.q}».` : 'Сначала выберите модуль.'); return false; }
    if (c.t === 'edit') { enterModule(it.id); return true; }
    roomSel = it.id; pickModule(it.id); renderRoomSide(); roomUI.render(); return true;
  }
  const t = applyRoomCmd(JSON.parse(JSON.stringify(RM)), c, opt);
  if (t.err) { showNote(t.err); return false; }
  let r;
  commitRoom((R) => { r = applyRoomCmd(R, c, opt); });
  if (r.sel !== undefined) { roomSel = r.sel; pickModule(r.sel); renderRoomSide(); roomUI.render(); }
  if (r.note) showNote(r.note);
  return true;
}
function runCmd(text) {
  if (tab === 'room') return runRoomCmd(text);
  const p0 = selParts()[0], k0 = p0 && SHELF.exec(p0.key);
  const c = parseCommand(cmdToMm(text), { shelf: k0 && /^s\d+$/.test(k0[1]) ? { si: +k0[1].slice(1), ci: +k0[2] } : null });
  const cab = m.type === 'cabinet';
  const no = (t) => { showNote(t); return false; };
  if (aiSettings().on && wantsAi(text, c)) { aiCmd(text); return false; }
  if (!c) { cmdHelp(`Не понял: «${text}».`); return false; }
  closeCmdHelp();
  if (c.t === 'help') return no(c.why);
  if (c.t === 'undo') { $('#undo').click(); return true; }
  if (c.t === 'redo') { $('#redo').click(); return true; }
  if (c.t === 'open') { view.setOpen(c.on); return true; }
  if (c.t === 'view') { view.viewPreset(c.v); return true; }
  if ((c.t === 'size' || c.t === 'dim') && m.type === 'free') return no('У изделия «с нуля» размеры считаются по деталям.');
  if (c.t === 'size') { commit((m) => { m.W = c.W; m.H = c.H; m.D = c.D; }); return true; }
  if (c.t === 'dim') {
    const v = c.rel ? m[c.k] + c.v : c.v;
    if (!(v > 0)) return no('Такой размер не получится.');
    commit((m) => { m[c.k] = v; });
    return true;
  }
  if (!cab && ['shelf', 'add-sec', 'del-sec', 'doors'].includes(c.t)) return no('Эта команда — для шкафов и тумб.');
  if (c.t === 'shelf') {
    const k = `s${c.si}-shelf${c.ci}`, p = built.parts.find((x) => x.key === k);
    if (!p) return no(`В секции ${c.si + 1} нет полки ${c.ci + 1}.`);
    commit((m) => { moveShelf(m, c.si, c.ci, p.box[1] + c.dy); });
    if (built.parts.some((x) => x.key === k)) setSel([k]);
    return true;
  }
  if (c.t === 'add-sec') { addSection(); return true; }
  if (c.t === 'del-sec') {
    const si = c.si ?? m.sections.length - 1;
    if (m.sections.length < 2) return no('Последнюю секцию убрать нельзя.');
    if (!m.sections[si]) return no(`Секции ${si + 1} нет.`);
    commit((m) => { spliceSections(m, si, 1); });
    return true;
  }
  if (c.t === 'doors') { commit((m) => { m.rules.doors = c.v; }); return true; }
  if (c.t === 'color') {
    const k = findDecor(c.q, DECORS, (d) => [tr(d.name, true)]);
    if (!k) return no(`Не нашёл цвет «${c.q}». Цвета — в правой панели, «Материалы».`);
    commit((m) => { if (c.who !== 'front') m.decor.body = k; if (c.who !== 'body') m.decor.front = k; });
    return true;
  }
  return false;
}
cmdBar.addEventListener('submit', (e) => {
  e.preventDefault();
  const t = $('#cmdin').value.trim();
  if (t && runCmd(t)) $('#cmdin').value = '';
});

// ---------- Строка команд + ИИ (Claude по ключу пользователя) ----------
// Что правила не поняли (или длинная просьба из нескольких частей) — уходит в Claude вместе с описанием изделия.
// Перед первой отправкой окошко показывает, что именно уйдёт; галочка «больше не спрашивать» — в настройках ИИ.
const cmdHist = [];
let cmdPending = null, cmdBusy = false;
function syncCmdBadge() {
  const on = aiSettings().on, b = $('.cmdbar .cmd-badge');
  if (!b) return;
  b.classList.toggle('on', on);
  b.title = on ? 'ИИ-помощник включён: просьбы своими словами понимает Claude' : 'ИИ-помощник выключен: строка понимает только простые команды';
}
function selText() {
  const ps = selParts();
  if (ps.length) return ps.slice(0, 6).map((p) => `${labelOf(p.key)} (${p.key}${p.sec != null ? `, секция si=${p.sec}` : ''})`).join('; ');
  const sm = /^sec:(\d+)$/.exec(node || '');
  return sm ? `секция ${+sm[1] + 1} (si=${sm[1]})` : '';
}
function cmdPop(html) { closeCmdHelp(); cmdBar.insertAdjacentHTML('afterbegin', `<div class="cmd-pop cmd-ai">${html}</div>`); }
function cmdWait(on) {
  cmdBusy = on; cmdBar.classList.toggle('busy', on);
  $('#cmdin').disabled = on;
  if (on) cmdPop('<p class="cmd-think"><span class="spin" aria-hidden="true"></span>ИИ думает над просьбой…</p>');
}
// где мы сейчас: если за время ответа открыли другое изделие, правки применять нельзя
const cmdPlace = () => `${space}|${editing || ''}|${space === 'room' ? RM?.pid || '' : furn?.pid || ''}`;
async function aiCmd(text) {
  if (cmdBusy) return;
  if (!(await aiKey())) { cmdPop('<p class="cmd-msg">Нет ключа ИИ-помощника.</p><p><button type="button" class="ghost" data-act="cmd-ai-set">Открыть настройки ИИ</button></p>'); return; }
  const req = cmdRequest(text, m, built, { unit, sel: selText(), history: cmdHist.filter((x) => x.at === cmdPlace()) });
  cmdPending = { text, req, at: cmdPlace() };
  if (aiSettings().cmdAuto) return aiCmdSend();
  cmdPop(`<p class="cmd-msg">Отправить просьбу ИИ-помощнику?</p>
    <p class="hint">В Anthropic (модель Claude, по вашему ключу) уйдут ваш текст и описание изделия: размеры, секции, отделка, фурнитура${selText() ? ' и что выбрано' : ''}, а также описание того, что умеет программа. Названия проекта, цен, данных заказчиков и файлов Базиса там нет.</p>
    <details class="cmd-what"><summary>Показать, что уйдёт</summary><pre>${esc(req)}</pre></details>
    <label class="cmd-auto"><input type="checkbox" data-cmd-auto> Больше не спрашивать для строки команд</label>
    <div class="cmd-row"><button type="button" class="pri" data-act="cmd-ai-send">Отправить</button><button type="button" class="ghost" data-act="cmd-ai-no">Отмена</button></div>`);
}
async function aiCmdSend() {
  const P = cmdPending; if (!P) return;
  cmdPending = null;
  const s = aiSettings(), key = await aiKey();
  cmdWait(true);
  let data;
  try {
    ({ data } = await ask({ key, model: s.model, system: CMD_SYSTEM, text: P.req, schema: CMD_SCHEMA, maxTokens: 6000, caps: s.models.find((x) => x.id === s.model) }));
  } catch (e) {
    cmdWait(false);
    cmdPop(`<p class="cmd-msg">ИИ не ответил.</p><p class="hint">${esc(aiError(e))}</p>`);
    return;
  }
  cmdWait(false);
  if (P.at !== cmdPlace()) { cmdPop('<p class="cmd-msg">Пока ИИ думал, вы открыли другое изделие — ничего не изменено.</p>'); return; }
  const reply = String(data?.reply || '').trim();
  cmdHist.push({ q: P.text, a: reply, at: P.at });
  if (cmdHist.length > 6) cmdHist.shift();
  const ops = (data?.ops || []).filter((o) => o && o.op);
  if (!ops.length) { cmdPop(`<p class="cmd-msg">${esc(reply || 'ИИ ничего не поменял.')}</p>`); return; }
  let r = null;
  const model = ops.filter((o) => o.op !== 'open' && o.op !== 'view');
  if (model.length) {
    commit(() => { r = applyOps(m, model, { decorAlt: (d) => [tr(d.name, true)] }); m = r.m; }, { who: 'ai' });
    if (ops.some((o) => o.op === 'product')) view.reframe(m);
  }
  const ui = applyOps(m, ops.filter((o) => o.op === 'open' || o.op === 'view')).ui;
  for (const u of ui) { if (u.t === 'open') view.setOpen(u.on); if (u.t === 'view') view.viewPreset(u.v); }
  $('#cmdin').value = '';
  const skipped = r?.skipped || [];
  cmdPop(`<p class="cmd-msg">${esc(reply || 'Готово.')}</p>
    ${r?.done.length ? `<p class="hint">Сделано: ${esc(r.done.join(' · '))}</p>` : ''}
    ${skipped.length ? `<p class="hint warn">Не получилось: ${esc(skipped.join(' '))}</p>` : ''}
    ${model.length ? '<div class="cmd-row"><button type="button" class="ghost" data-act="cmd-ai-undo">Отменить</button></div>' : ''}`);
}
document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { if (b.dataset.sec) ws.setSec(b.dataset.sec); if (b.dataset.rsub) { roomSub(b.dataset.rsub); return; } setTab(b.dataset.tab); }; });
document.querySelector('.rail').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) goWsp(b.dataset.go); });
const navHelp = createNavHelp($('#asm')); $('[data-act="by-level"]').checked = !!ui.byLevel;

// ---------- Окна ----------
const modal = $('#modal');
function openModal(title, html) {
  modal.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Закрыть">×</button></div>${html}</div>`;
  modal.hidden = false;
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; modal.onclick = null; modal.onsubmit = null; }
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

function openStretch() {
  const html = () => `<p class="hint">«Фикс» — размер не меняется при изменении габаритов. «Тянется» — забирает или отдаёт разницу.</p>
    <h3>Ширины секций</h3>
    <table class="st">${m.sections.map((s, si) => `<tr><td>Секция ${si + 1}</td><td>${Math.round(s.w)} мм</td><td>${lock(s.fixed, 'sec-lock', `data-s="${si}"`)}</td></tr>`).join('')}</table>
    ${m.sections.map((s, si) => `<h3>Секция ${si + 1}: высоты отсеков</h3>
    <table class="st">${s.comps.map((c, ci) => ({ c, ci })).reverse().map(({ c, ci }) => `<tr><td>Отсек ${ci + 1} · ${FILLS[c.fill]}</td><td>${Math.round(c.h)} мм</td><td>${lock(c.fixed, 'comp-lock', `data-s="${si}" data-c="${ci}"`)}</td></tr>`).join('')}</table>`).join('')}
    <div class="row2"><button data-act="all-stretch">Всё тянется</button><button data-act="close" class="pri">Готово</button></div>`;
  openModal('Растяжение и фиксация', html());
  modal.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'all-stretch') commit((m) => { m.sections.forEach((s) => { s.fixed = false; s.comps.forEach((c) => { c.fixed = false; }); }); });
    if (['sec-lock', 'comp-lock', 'all-stretch'].includes(b.dataset.act)) setTimeout(() => { if (!modal.hidden) modal.querySelector('.box').innerHTML = modal.querySelector('.box .mh').outerHTML + html(); });
  };
}

const RULE_LABELS = {
  t: 'Толщина корпуса', tFront: 'Толщина фасадов', tBox: 'Толщина ЛДСП ящиков', tBack: 'Толщина задней стенки',
  plinth: 'Высота цоколя', plinthSetback: 'Отступ цоколя', legH: 'Высота опор', topT: 'Толщина столешницы',
  topMax: 'Плита столешницы, длина', topOverFront: 'Свес столешницы спереди', topOverSide: 'Свес столешницы по бокам',
  gap: 'Зазор между фасадами', shelfSetback: 'Отступ полки спереди', runnerGap: 'Зазор под направляющую (на сторону)',
  edgeVisible: 'Кромка видимая', edgeHidden: 'Кромка скрытая', sheetL: 'Лист, длина', sheetW: 'Лист, ширина',
  legInset: 'Отступ опор от края', modesty: 'Высота царги', modestyInset: 'Отступ царги от заднего края',
};
function openRules() {
  const defs = m.type === 'table' ? DEFAULT_TABLE : m.type === 'free' ? DEFAULT_FREE : DEFAULT_RULES;
  const keys = Object.keys(defs).filter((k) => typeof defs[k] === 'number' && RULE_LABELS[k] && !(m.frame && ['legInset', 'modesty', 'modestyInset', ...(['table', 'desk'].includes(m.frame.k) ? [] : ['topT'])].includes(k)));
  openModal('Правила построения', `<div class="rules">${keys.map((k) => numIn(`${RULE_LABELS[k]}, мм`, k, m.rules[k])).join('')}</div>
    <div class="row2"><button data-act="rules-reset">Сбросить</button><button data-act="close" class="pri">Готово</button></div>`);
  modal.onclick = (e) => { if (e.target.dataset.act === 'rules-reset') { commit((m) => { m.rules = { ...defs, ...(PRODUCTS[m.kind]?.rules || {}) }; }); openRules(); } };
}

// «Шкаф по вопросам» — первые шаги; остальная мебель — прежняя форма с размерами
const WZ = createWizard({
  openModal: (t, h) => openModal(t, h), closeModal: () => closeModal(), modal, onCatalog: () => openWizard('wardrobe', true),
  onCreate: (made) => { setSpace('furn', null); commit(() => { m = made; }); setTab('asm'); view.reframe(m); },
});
function openWizard(kind = 'wardrobe', form = false) {
  if (kind === 'wardrobe' && !form) { WZ.open(); return; }
  const P = PRODUCTS[kind];
  const isCab = P.type === 'cabinet', isCor = P.type === 'corner';
  const f = (k, label, v, t = 'number') => `<label>${label}<input type="${t}" name="${k}" value="${esc(v)}"></label>`;
  openModal('Новый проект: вопросы', `<form id="wiz" class="rules">
    <button type="button" class="full" id="wquiz">Подобрать шкаф по вопросам</button>
    <label class="full">Что делаем?<select name="kind" id="wkind">${productOptions(kind)}</select></label>
    ${f('name', 'Название', P.name, 'text')}
    ${f('W', 'Ширина, мм', P.W)}${f('H', 'Высота, мм', P.H)}${f('D', 'Глубина, мм', P.D)}
    ${isCab ? `${f('sections', 'Секций', P.sections.length)}
    <label>Наполнение секций<select name="preset"><option value="">как обычно для «${esc(P.name)}»</option>${opt(Object.fromEntries(Object.entries(SECTION_PRESETS).map(([k, v]) => [k, v.name])))}</select></label>
    ${f('leaves', 'Створок на секцию', P.sections[0][1])}
    <label>Двери<select name="doors"><option value="1">Да</option><option value="">Без дверей</option></select></label>
    ${f('t', 'Толщина ЛДСП, мм', 18)}` : ''}
    <label>${isCab || isCor || P.type === 'free' ? 'Корпус' : P.frame ? FRAMES[P.frame.k].mats[0] : 'Опоры'}<select name="body">${opt(DECORS, P.decor?.body || 'white')}</select></label>
    <label>${isCab || isCor || P.type === 'free' ? 'Фасады' : P.frame ? FRAMES[P.frame.k].mats[1] : 'Столешница'}<select name="front">${opt(DECORS, P.decor?.front || 'white')}</select></label>
    <div class="row2 full"><button type="button" data-act="close">Отмена</button><button class="pri">Создать</button></div>
  </form>`);
  $('#wkind').onchange = (e) => openWizard(e.target.value, true);
  $('#wquiz').onclick = () => WZ.open();
  $('#wiz').onsubmit = (e) => {
    e.preventDefault();
    const a = Object.fromEntries(new FormData(e.target));
    if ('doors' in a) a.doors = !!a.doors;
    setSpace('furn', null);
    commit(() => { m = newProduct(a.kind, a); });
    setTab(m.type === 'free' ? 'free' : 'asm');
    view.reframe(m);
    closeModal();
  };
}

function openCutList() {
  const cl = cutList(built.parts);
  openModal('Карта раскроя', `<div class="tw big"><table><thead><tr><th>№</th><th>Деталь</th><th>Материал</th><th>Декор</th><th>Чистовой размер</th><th>Пильный размер</th><th>Толщ.</th><th>Шт</th><th>Кромка Д1/Д2/Ш1/Ш2</th><th>Волокна</th></tr></thead>
    <tbody>${cl.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${matName(r)}</td><td>${esc(r.decorName)}</td><td>${n1(r.L)} × ${n1(r.Wd)}</td><td><b>${n1(r.cutL)} × ${n1(r.cutWd)}</b></td><td>${r.T}</td><td>${r.qty}</td><td>${r.edges.map((x) => (x ? mm(x) : '–')).join(' / ')}</td><td>${r.grained ? (r.across ? 'поперёк' : 'вдоль') : '–'}</td></tr>`).join('')}</tbody></table></div>
    <div class="row2"><button data-act="csv">Скачать для Excel (CSV)</button><button data-act="close" class="pri">Закрыть</button></div>`);
  modal.onclick = (e) => { if (e.target.dataset.act === 'csv') exportAs('csv'); };
}

const safe = () => m.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
// «Фото»: реалистичный расчёт света в отдельном окне; в помещении — его 3D-вид
const roomShown = () => space === 'room' && tab === 'room' && roomUI.is3d();
const photo = createPhoto({
  download,
  current: () => (roomShown() ? { view: rview, host: roomUI.viewHost, name: (RM?.name || 'Помещение').replace(/[^\p{L}\p{N}_-]+/gu, '_') } : { view, host: $('#view'), name: safe() }),
});
// «Видео»: ролик из того же 3D-вида, что и «Фото»
const video = createVideo({
  download,
  current: () => (roomShown() ? { view: rview, room: true, name: (RM?.name || 'Помещение').replace(/[^\p{L}\p{N}_-]+/gu, '_') } : { view, room: false, name: safe() }),
});
// Что выгружаем: открытое изделие или модуль; на плане помещения — всё помещение
const outOf = () => (space === 'room' && RB && (tab === 'room' || !editing) ? { room: true, parts: RB.parts, hardware: RB.hardware, rules: RM.rules, name: RM.name || 'Помещение', pieces: RB.items.filter((e) => e.built).map((e) => ({ m: e.m, built: e.built, title: e.m.name || itemName(e.it) })) } : { parts: built.parts, hardware: built.hardware, rules: m.rules, name: m.name, pieces: [{ m, built, title: m.name }] });
async function exportAs(kind) {
  const o = outOf(), fn = o.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
  if (kind === 'xlsx') download(`${fn}.xlsx`, toXLSX({ parts: o.parts, bill: billOfMaterials(o.parts, o.hardware, o.rules), order: orderRows(o.pieces) }), XLSX_TYPE);
  if (kind === 'step') {
    const r = toSTEP(o.name, o.parts, { holes: o.room ? null : drillMap(m, built), colors: (p) => (/^#[\da-f]{6}$/i.test(p.color || '') ? p.color : '#d9d4ca'), nameOf: (p) => tr(p.label || p.name) });
    await download(`${fn}.step`, r.text, 'application/step');
    showNote(`Записано тел: ${r.solids}${r.holes ? `, отверстий: ${r.holes}` : ''}.${o.room ? ' Отверстия — в файле отдельного модуля: откройте его и выгрузите ещё раз.' : r.skipped ? ` Не попало отверстий у самого края: ${r.skipped}.` : ''}`);
  }
  if (kind === 'glb') try { const v = o.room ? rview : view; await download(`${fn}.glb`, await v.exportGlb(), 'model/gltf-binary'); } catch (e) { alertBox(`Не получилось: ${e.message || e}`); }
  if (kind === 'view') openViewFile(o, fn);
  if (kind === 'csv') download(`${safe()}_раскрой.csv`, toCSV(m, built), 'text/csv');
  if (kind === 'obj') download(`${fn}.obj`, toOBJ({ name: o.name }, o));
  if (kind === 'dxf') download(`${safe()}_детали.dxf`, toDXF(m, built, drillMap(m, built)), 'application/dxf');
  // проект из Базиса: фурнитура, штанги и смета исходного файла едут внутри проекта (сжатыми)
  if (kind === 'json') projNow().then((d) => download(`${safe()}.mebel.json`, JSON.stringify(d), 'application/json'));
  if (kind === 'b3d') exportBasis();
  if (kind === 'png' || kind === 'png4k') {
    // снимок в высоком разрешении: Full HD 1920×1080 или 4K 3840×2160; в помещении — его 3D-вид
    const big = kind === 'png4k', size = big ? { w: 3840, h: 2160 } : { w: 1920, h: 1080 };
    const v = space === 'room' && tab === 'room' && roomUI.is3d() ? rview : view;
    const nm = space === 'room' && v === rview ? (RM.name || 'Помещение').replace(/[^\p{L}\p{N}_-]+/gu, '_') : safe();
    fetch(v.snapshot(size)).then((r) => r.blob()).then((b) => download(`${nm}_${big ? '4K' : 'FullHD'}.png`, b));
  }
}

// «Файл для клиента»: 3D без цен и чертежей одним файлом HTML
function openViewFile(o, fn) {
  const F = loadPrices().firm || {}, by = [F.name, F.phone].filter(Boolean).join('\n'), sz = o.room ? RM.room : m;
  openModal('Файл для клиента', `<form class="vf"><p>Один файл с 3D-моделью: клиент откроет его в браузере на компьютере или телефоне, покрутит и откроет двери. Программа и интернет не нужны.</p>
    <label>Название<input name="title" value="${esc(o.name)}" maxlength="80" required></label>
    <label class="tog"><input type="checkbox" name="size" checked> Показать габариты</label>
    ${by ? `<label class="tog"><input type="checkbox" name="by" checked> Показать мастерскую: ${esc(by.replace('\n', ', '))}</label>` : ''}
    <p class="hint">Цен, раскроя, чертежей, списка фурнитуры и артикулов в файле нет. Исправить модель по нему нельзя. Программа никуда его не отправляет: пришлите его клиенту сами.</p>
    <p class="hint" data-vf-st role="status"></p>
    <div class="row2"><button type="button" data-act="close">Отмена</button><button class="pri">Сохранить файл</button></div></form>`);
  modal.onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, go = f.querySelector('.pri'), st = f.querySelector('[data-vf-st]'); if (go.disabled) return; go.disabled = true; st.textContent = 'Готовлю модель…';
    const title = f.elements.title.value.trim() || o.name, size = f.elements.size.checked ? (o.room ? ['W', 'D', 'H'] : ['W', 'H', 'D']).map((k) => sz[k]) : null, sign = f.elements.by?.checked ? by : '';
    await new Promise((r) => setTimeout(r, 40));
    try {
      const v = o.room ? rview : view, K = v.animKeys(), keys = [...K.doors, ...K.drawers], n = 13;
      const glb = await v.exportAnim({ view: true, w: 16, h: 9, fps: n - 1, frames: n, stateAt: (t) => ({ az: 0, dist: 1, explode: 0, open: Object.fromEntries(keys.map((k) => [k, t])) }) });
      const html = viewHtml({ title, room: o.room, by: sign, glb, size: size ? `${size.map((q) => uNum(q)).join(' × ')}${uName()}` : '' }, { open: tr('Открыть двери'), close: tr('Закрыть двери'), front: tr('Спереди'), side: tr('Сбоку'), top: tr('Сверху'), load: tr('Загружаю модель…'), bad: tr('Модель не открылась') });
      await download(`${fn}_просмотр.html`, new Blob([html], { type: 'text/html' }), 'text/html'); closeModal(); showNote(`Файл сохранён, ${String(Math.round(html.length / 1e5) / 10).replace('.', ',')} МБ. Отправьте его клиенту.`);
    } catch (x) { st.textContent = `Не получилось: ${x.message || x}`; go.disabled = false; }
  };
}

// Окно «Из эскиза»
const openPiece = (nm) => { setSpace('furn', null); commit(() => { m = nm; }); setTab('asm'); view.reframe(m); };
// ИИ-помощник (необязательный, свой ключ): изделие по фото/эскизу, помещение по фото комнаты
const aiGen = createAiGen({
  onPiece: openPiece,
  onRoom: async (R) => { await autosave(); commitRoom(() => ({ replace: R })); setTab('room'); },
  onSettings: () => { setTab('files'); files.openAi(); },
});
const phRoom = createPhotoRoom({
  onRoom: async (R) => { await autosave(); commitRoom(() => ({ replace: R })); setTab('room'); roomSub('furnish'); setTimeout(() => rview.viewPreset('eye'), 60); },
  onSettings: () => { setTab('files'); files.openAi(); },
});
if (typeof window !== 'undefined') window.__phRoom = phRoom; // для проверки в браузере
const sketch = createSketchUI({ current: () => furn, onBuild: openPiece, onAi: (c, d) => aiGen.open('piece', { image: c, name: 'эскиз', ...d }) });

// Меню работ
$('#menu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-w]');
  if (!b) return;
  const w = b.dataset.w;
  if (w === 'new') openWizard(furn.kind in PRODUCTS ? furn.kind : 'wardrobe');
  if (w === 'example') { setSpace('furn', null); commit(() => { m = exampleWardrobe(); }); setTab('asm'); view.reframe(m); }
  if (w === 'open') $('#file').click();
  if (w === 'sketch') { setSpace('furn'); sketch.open(); }
  if (w === 'photo') photo.open();
  if (w === 'video') video.open();
  if (w === 'ai-room') phRoom.open(); if (w === 'ai-piece' || w === 'ai-plan') aiGen.open(w.slice(3));
  if (w === 'start') openStart();
  if (w === 'quote') { setTab('cost'); cost.openQuote(); }
  if (w === 'files') setTab('files');
  if (w === 'cut') openCutList();
  if (w === 'spec') { showSide('r', true); setTab('asm'); $('#specs').scrollTop = 0; document.querySelectorAll('#specs details').forEach((d) => { d.open = true; }); }
  if (w === 'versions') VER.open();
  if (w === 'dxf-in') $('#file').click();
  if (['csv', 'xlsx', 'step', 'glb', 'obj', 'dxf', 'json', 'png', 'png4k', 'b3d', 'view'].includes(w)) exportAs(w);
  b.closest('details')?.removeAttribute('open');
});
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  if (isB3D(head)) { e.target.value = ''; return openBasis(f); }
  if (/\.(dxf|dwg)$/i.test(f.name)) { const t = await f.text(); e.target.value = ''; return DXI.open(f.name, t); }
  try {
    const data = JSON.parse(await f.text());
    if (!data.rules) throw new Error('не тот формат');
    await openProject(data, { keep: true });
  } catch (err) { alertBox(`Не удалось открыть файл: ${err.message}`); }
  e.target.value = '';
});
// Детали из DXF: новое изделие «С нуля» или добавить к открытому
const DXI = createDxfUI({
  modal: (title, html, h) => { openModal(title, html); modal.onclick = h.click; modal.firstElementChild.onchange = h.change; }, close: () => closeModal(), model: () => m,
  onNew: (put, nm) => { closeStart(); setSpace('furn', null); let ids = []; commit(() => { m = newProduct('free', { empty: true }); m.name = nm || m.name; ids = put(m); }); sel = ids.slice(0, 1); setTab('asm'); renderSpecs(); view.reframe(m); showNote(`Деталей из чертежа: ${ids.length}.`); },
  onAdd: (put) => { let ids = []; commit((q) => { ids = put(q); }); sel = ids.slice(0, 1); renderSpecs(); view.reframe(m); showNote(`Добавлено деталей: ${ids.length}.`); },
});
// Файл Базиса: детали, материалы, кромки и фурнитура → изделие «С нуля»
async function openBasis(f) {
  try {
    const r = b3dToParts(readB3D(new Uint8Array(await f.arrayBuffer())));
    if (!r.parts.length) throw new Error('в модели нет панелей');
    r.colors = materialColors(r.parts);
    r.ref = newRef(); await putSide(r.ref, packSide(r));
    closeStart(); setSpace('furn', null); commit(() => { m = fromBasis(r); });
    sel = []; view.reframe(m); setTab('asm');
    const rp = r.report, arts = new Set(r.parts.map((p) => p.art).filter(Boolean)).size;
    const hwN = Object.values(r.hardware).reduce((a, b) => a + b, 0);
    openModal('Открыт файл Базиса', `<p><b>${esc(r.name)}</b>${r.app ? ` · Базис ${esc(r.app)}` : ''}</p>
      <dl class="kv"><dt>Панелей</dt><dd>${rp.panels}</dd><dt>Позиций</dt><dd>${arts}</dd><dt>Дверей на петлях</dt><dd>${rp.doors}</dd><dt>Фурнитура</dt><dd>${hwN} шт., ${Object.keys(r.hardware).length} наименований</dd><dt>Материалы</dt><dd>${[...new Set(r.parts.map((p) => p.matName))].map(esc).join('<br>')}</dd></dl>
      ${rp.shaped ? `<p class="hint">Фигурных деталей (вырезы, скругления): ${rp.shaped}.</p>` : ''}
      ${rp.rotated ? `<p class="hint">Деталей под углом: ${rp.rotated}.</p>` : ''}
      ${rp.kept ? `<p class="hint">Сложных пазов: ${rp.kept}. На 3D-модели их не видно, но в Базис они вернутся без изменений.</p>` : ''}
      <p class="hint">Изделие открыто как «своё»: детали можно двигать во вкладке «С нуля», спецификация и раскрой — справа и в «Мастерской». Обратно в Базис — «Экспорт → Базис-Мебельщик».</p>
      <div class="row2"><button data-act="close" class="pri">Готово</button></div>`);
  } catch (err) { alertBox(`Не удалось открыть файл Базиса: ${err.message}`); }
}
// картинка для коммерческого предложения: кадр 3D 1200×900, JPEG
async function quoteImg(v) {
  if (!v) return '';
  try {
    const img = new Image(); img.src = v.snapshot({ w: 1200, h: 900 }); await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.fillStyle = '#ECE6DD'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.88);
  } catch (e) { return ''; }
}
// снимок 3D 256×256 для картинки в файле Базиса
async function thumbPng(view) {
  try {
    const img = new Image();
    img.src = view.snapshot();
    await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    const k = Math.min(256 / img.width, 256 / img.height);
    g.drawImage(img, (256 - img.width * k) / 2, (256 - img.height * k) / 2, img.width * k, img.height * k);
    const b = await new Promise((res) => c.toBlob(res, 'image/png'));
    return new Uint8Array(await b.arrayBuffer());
  } catch (e) { return undefined; }
}
async function exportBasis() {
  const o = outOf(), rep = {}, order = orderRows(o.pieces), cutRows = cutList(o.parts), thumbnail = await thumbPng(o.room ? rview : view);
  let bytes, noSide = false;
  if (o.room) { const { W, H, D } = RM.room; bytes = modelToB3D({ name: o.name, W, H, D }, RB, { thumbnail, cutRows, order, report: rep }); }
  else {
    const raw = await getSide(m.b3dRef); noSide = !!m.b3dRef && !raw;
    bytes = modelToB3D(m, built, { thumbnail, cutRows, side: raw ? unpackSide(raw) : null, order, report: rep });
  }
  await download(`${o.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}.b3d`, new Blob([bytes], { type: 'application/octet-stream' }));
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
  openModal('Файл для Базиса записан', `<dl class="kv">${row('Панелей', rep.panels)}${row('Гнутых деталей', rep.profiles)}${row('Фигурных и наклонных', rep.shaped)}${row('Пазов и карманов', rep.cuts)}${row('Строк фурнитуры в смете', rep.hardware)}</dl>
    <p class="hint">Контуры, вырезы, пазы, кромка, волокна и материалы уже в модели. Петли, направляющие и стяжки записаны списком в смету: поставьте их в Базисе из своей базы, присадка появится вместе с ними.</p>
    ${rep.lost.length ? `<p class="hint"><b>Не передалось:</b></p><ul class="hint">${rep.lost.slice(0, 12).map((t) => `<li>${esc(tr(t))}</li>`).join('')}</ul>` : ''}
    ${noSide ? '<p class="hint">Фурнитура и штанги из исходного файла Базиса не найдены в этом браузере — в файл уйдут только детали. Откройте исходный .b3d заново, чтобы перенести всё.</p>' : ''}
    <div class="row2"><button data-act="close" class="pri">Готово</button></div>`);
}

setDownloadError((msg) => alertBox(msg));
function alertBox(msg) { openModal('Сообщение', `<p>${esc(msg)}</p><div class="row2"><button data-act="close" class="pri">OK</button></div>`); }

$('#name').addEventListener('change', (e) => {
  const v = e.target.value.trim() || 'Без названия';
  if (space === 'room') { if (RM) commitRoom((R0) => { R0.name = v; }); } else commit((m) => { m.name = v; });
});
// события панелей в режиме «Помещение»
document.addEventListener('click', (e) => { if (roomSide() && e.target.closest('#panel,#specs')) roomUI.onClick(e); });
document.addEventListener('input', (e) => { if (roomSide() && e.target.closest('#panel,#specs')) roomUI.onInput(e); });
document.addEventListener('change', (e) => { if (roomSide() && e.target.closest('#panel,#specs,.rtools')) roomUI.onChange(e); });
// размеры покупной вещи в её карточке («Дизайнер», «Детали»)
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.oc;
  if (!k || !objIt()) return;
  const v = Math.round(+e.target.value);
  if (!Number.isFinite(v) || (k !== 'y' && v < 10) || v < 0) return;
  commitRoom((R) => { const it = R.items.find((x) => x.id === objFocus); if (it) it[k] = v; });
});
$('#undo').onclick = () => step(-1);
$('#redo').onclick = () => step(1);
document.addEventListener('keydown', (e) => {
  if (e.key === 'F1' || (e.key === '?' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName))) { e.preventDefault(); if (modal.hidden) openModal('Горячие клавиши', keysHtml()); return; }
  if (modal.hidden && EU.key(e)) return;
  if (modal.hidden && tab === 'parts' && PU.key(e)) { e.preventDefault(); return; }
  if (e.key === 'Escape' && view.cancelKnob()) { syncKnobs(); return; }
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  if (e.key === 'Escape' && !$('#start').hidden) closeStart();
  if (e.key === 'Escape' && modal.hidden && tab === 'asm' && !sel.length && !node && CU.off()) return;
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  // Esc — на уровень выше, с уровня изделия — снять выбор
  if (e.key === 'Escape' && modal.hidden && (sel.length || node) && !view.isHolo()) { const k = curKey(); if (m.type === 'cabinet' && tab === 'asm' && k) selectKey(parentOf(m, k)); else if (tab === 'asm' && node) selectKey(null); else setSel([]); }
  if (e.code === 'KeyL' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && modal.hidden && tab === 'asm' && sel.length) { e.preventDefault(); toggleLock(sel); return; }
  if (e.code === 'KeyO' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && modal.hidden && tab === 'asm' && !objIt()) {
    // открыть выбранную дверь или ящик (секцию — все её двери), без выбора — всё
    const ids = openIds();
    e.preventDefault(); if (ids.length) view.toggleDoors(ids); else view.setOpen(!view.isOpen()); return;
  }
  // Delete / Backspace — убрать выбранную вещь из помещения (на плане или когда открыта сама вещь)
  if (space === 'room' && tab === 'room' && modal.hidden && roomUI.key(e)) { e.preventDefault(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && space === 'room' && modal.hidden && $('#start').hidden && (tab === 'room' || objIt()) && roomSel
    && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); delRoomItem(roomSel); return; }
  if (!(e.ctrlKey || e.metaKey) || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(1) : step(-1); }
  if (e.key.toLowerCase() === 'y') { e.preventDefault(); step(1); }
});

// Кнопка языка показывает, на какой язык переключит.
function langLabels() {
  document.querySelectorAll('.langbtn').forEach((b) => { b.textContent = lang === 'en' ? 'RU' : 'EN'; });
  document.querySelectorAll('.st-lang').forEach((b) => { b.textContent = lang === 'en' ? 'Русский' : 'English'; });
}
langLabels();

// Перетаскиваемые границы панелей: ширина 3D-области меняется мышью.
const app = $('.app');
// на «Дизайнере» свойства отсека уже рядом с чертежом — общая правая панель там по умолчанию скрыта
const rHidden = () => (tab === 'design' && !objIt() ? !ui.dzR : !!ui.hideR);
const applyWidths = () => {
  app.style.removeProperty('--lw'); app.style.removeProperty('--rw');
  if (ui.lw) app.style.setProperty('--lw', `${ui.lw}px`);
  if (ui.rw) app.style.setProperty('--rw', `${ui.rw}px`);
  // Скрытая панель — нулевая ширина, 3D занимает освободившееся место.
  if (ui.hideL) app.style.setProperty('--lw', '0px');
  if (rHidden()) app.style.setProperty('--rw', '0px');
  document.body.classList.toggle('hide-l', !!ui.hideL);
  document.body.classList.toggle('hide-r', rHidden());
  document.querySelectorAll('[data-side-tog]').forEach((b) => {
    const hid = b.dataset.sideTog === 'l' ? ui.hideL : rHidden();
    const what = b.dataset.sideTog === 'l' ? 'левую' : 'правую';
    b.setAttribute('aria-label', `${hid ? 'Показать' : 'Скрыть'} ${what} панель`);
    b.setAttribute('aria-expanded', hid ? 'false' : 'true');
  });
};
// Показать / скрыть боковую панель (side 'l' | 'r'; show: true/false, без него — переключить).
function showSide(side, show) {
  if (side === 'r' && tab === 'design' && !objIt()) { const on = show === undefined ? !ui.dzR : show; if (on) ui.dzR = true; else delete ui.dzR; saveUi(); applyWidths(); return; }
  const k = side === 'l' ? 'hideL' : 'hideR';
  const hide = show === undefined ? !ui[k] : !show;
  if (!!ui[k] === hide) return;
  if (hide) ui[k] = true; else delete ui[k];
  saveUi(); applyWidths();
}
document.querySelectorAll('[data-side-tog]').forEach((b) => b.addEventListener('click', () => showSide(b.dataset.sideTog)));
document.querySelectorAll('.split').forEach((h) => {
  h.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    const left = h.dataset.side === 'l';
    const move = (ev) => {
      const r = app.getBoundingClientRect();
      if (left) ui.lw = Math.max(240, Math.min(640, ev.clientX - r.left));
      else ui.rw = Math.max(220, Math.min(560, r.right - ev.clientX));
      applyWidths();
    };
    const up = () => { h.removeEventListener('pointermove', move); saveUi(); };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', up, { once: true });
  });
  h.addEventListener('dblclick', () => { delete ui.lw; delete ui.rw; applyWidths(); saveUi(); });
});
applyWidths();

// ---------- Проекты: сохраняются сами, список — во вкладке «Мои файлы» ----------
// Изделие и помещение — два отдельных проекта со своими номерами (furn.pid, RM.pid).
const projBase = () => furn;
function projKey(pid) { return RM && pid === RM.pid ? JSON.stringify(RM) : JSON.stringify(furn); }
function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(autosave, 1500); }
// «Сохранено» в шапке: проект этого рабочего места уже записан
function savedMark() { const o = space === 'room' ? RM : furn; $('#savest').textContent = o?.pid && lastSaved.has(o.pid) ? 'Сохранено' : ''; }
// маленький снимок 3D для карточки проекта: изделие — из «Сборки», помещение — из 3D плана
async function shot(url) {
  try {
    const img = new Image(); img.src = url; await img.decode();
    if (!img.width) return '';
    const W = 320, Hh = 240, c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d'); g.fillStyle = '#ECE6DD'; g.fillRect(0, 0, W, Hh);
    const k = Math.max(W / img.width, Hh / img.height);
    g.drawImage(img, (W - img.width * k) / 2, (Hh - img.height * k) / 2, img.width * k, img.height * k);
    return c.toDataURL('image/jpeg', 0.8);
  } catch (e) { return ''; }
}
function thumbOf(kind) {
  if (document.hidden) return Promise.resolve('');
  if (kind === 'furn' && space === 'furn' && tab === 'asm') return shot(view.snapshot());
  if (kind === 'room' && space === 'room' && tab === 'room' && roomUI.is3d()) return shot(rview.snapshot());
  return Promise.resolve('');
}
// данные проекта-изделия; файл Базиса едет внутри (в настольной версии и при «В файл»)
async function projNow({ withSide = true } = {}) {
  const raw = withSide && furn.b3dRef ? await getSide(furn.b3dRef) : null;
  return projectData(furn, null, { thumb: thumbs.get(furn.pid) || '', side: raw ? toB64(raw) : null });
}
const roomNow = () => roomData(RM, { thumb: thumbs.get(RM.pid) || '' });
let saving = null, bootReady = Promise.resolve();
async function autosave() {
  await bootReady;
  if (saving) { await saving; return scheduleSave(); }
  saving = (async () => {
    for (const kind of ['furn', 'room']) {
      const o = kind === 'room' ? RM : furn;
      if (!o?.pid) continue;
      const k = projKey(o.pid);
      if (lastSaved.get(o.pid) === k || born.get(o.pid) === k) continue; // уже записан / новый и нетронутый
      try {
        const t = await thumbOf(kind);
        if (t) thumbs.set(o.pid, t);
        const data = kind === 'room' ? roomNow() : await projNow({ withSide: projIsFolder() });
        const r = await projWrite(data, { base: diskSaved.has(o.pid) ? diskSaved.get(o.pid) : null });
        if (r?.conflict) { await forkMine(kind, o, r.conflict); continue; }
        diskSaved.set(o.pid, data.saved);
        lastSaved.set(o.pid, k); born.delete(o.pid);
        verAuto(data);
      } catch (e) { /* не получилось — попробуем при следующей правке */ }
    }
    if (tab === 'files') files.reload();
    if (tab === 'home') homeFiles.reload();
    savedMark();
  })();
  await saving; saving = null;
}
// Открыть проект (из списка или из файла). Изделие открывается в «Изделии», помещение — в «Помещении»;
// другое рабочее место не трогается. keep — файл с диска: сохранить в список, даже если не правили.
async function openProject(data, { keep = false, openBy = null } = {}) {
  if (openBy && !confirm(`Этот проект сейчас открыт на компьютере «${openBy.name}». Если вы оба будете его менять, получится две версии. Открыть всё равно?`)) return;
  let r;
  try { r = fromProject(data); } catch (e) { alertBox(`Не удалось открыть проект: ${e.message}`); return; }
  if (!keep && data.pid) await verAuto(data, 'при открытии');
  if (r.m && r.side) { if (!r.m.b3dRef) r.m.b3dRef = newRef(); await putSide(r.m.b3dRef, fromB64(r.side)); }
  await autosave(); // открытые сейчас проекты — сначала сохранить
  closeStart(); sel = [];
  const target = r.m ? 'furn' : 'room';
  setSpace(target, null);
  pushUndo();
  if (r.m) { m = r.m; furn = m; }
  if (r.RM) { RM = r.RM; roomSel = null; editing = null; roomEditing = null; if (!r.m) m = furn; } // в старых файлах — оба вместе
  const pid = r.m ? r.m.pid : r.RM.pid;
  if (r.thumb && pid) thumbs.set(pid, r.thumb);
  recompute();
  for (const o of [r.m, r.RM]) if (o?.pid) { born.delete(o.pid); if (keep) lastSaved.delete(o.pid); else lastSaved.set(o.pid, projKey(o.pid)); if (!keep && data.saved) diskSaved.set(o.pid, data.saved); }
  presence();
  if (keep || (r.m && r.RM)) scheduleSave();
  setTab(target === 'room' ? 'room' : 'asm'); render(); view.reframe(m);
}
// ---------- История версий ----------
const verNow = async () => { const k = space === 'room' && RM ? 'room' : 'furn', o = k === 'room' ? RM : furn, t = await thumbOf(k); if (t) thumbs.set(o.pid, t); return verData(); };
const verData = () => (space === 'room' && RM ? roomNow() : projNow({ withSide: false }));
const VER = createVersionUI({
  get modal() { return modal; }, openModal: (t, h) => openModal(t, h), closeModal: () => closeModal(), note: (t) => showNote(t), now: verNow,
  restore: (d) => { const r = fromProject(d); sel = []; if (r.RM) { r.RM.pid = RM.pid; commitRoom(() => ({ replace: r.RM })); setTab('room'); } else { const { pid } = furn; commit(() => { m = r.m; m.pid = pid; }); view.reframe(m); } },
  copy: async (d, v) => { const c = { ...d, pid: newPid(), name: `${d.name || 'Проект'} (${v.name || whenText(v.at)})` }; if (c.project === 'room') c.room = { ...c.room, pid: c.pid, name: c.name }; await openProject(c, { keep: true }); },
});
// сама по ходу работы: раз в 10 минут, если что-то изменилось
const verAuto = (data, why = '') => verSave({ ...data, b3dSide: undefined }, { auto: true, why }).catch(() => {});
async function saveCopy(data) {
  const d = data || (space === 'room' && RM ? roomNow() : await projNow());
  const copy = { ...d, pid: newPid(), name: `${d.name || 'Проект'} (копия)`, saved: Date.now() };
  if (copy.room && copy.project === 'room') copy.room = { ...copy.room, pid: copy.pid, name: copy.name };
  await projWrite(copy);
  showNote(`Копия сохранена: «${copy.name}» — в списке проектов на «Главной».`);
}
// Новое помещение: прежнее уже сохранено в «Мои файлы», план начинается с выбора типа комнаты
async function newRoomSpace() {
  await autosave();
  setSpace('room', null);
  if (RM) { pushUndo(); RM = null; RB = null; editing = null; roomSel = null; roomEditing = null; m = furn; recompute(); }
  setTab('room'); render();
}
// ---------- Синхронизация через общую папку (Google Диск) ----------
// diskSaved: pid → время сохранения версии файла, с которой работает это окно. Если файл сохранил другой компьютер
// позже — наша запись не затирает его: наши правки уходят отдельным проектом «… (моя версия)».
const diskSaved = new Map(), seenNewer = new Set();
let syncBar = null;
function showSync(text, acts = []) {
  syncBar ||= Object.assign(document.createElement('div'), { className: 'sync-bar', role: 'status' });
  syncBar.innerHTML = `<span>${esc(text)}</span>${acts.map((a) => `<button data-sync="${a.act}" ${a.pid ? `data-pid="${esc(a.pid)}"` : ''}>${esc(a.label)}</button>`).join('')}<button class="x" data-sync="close" aria-label="Закрыть">×</button>`;
  if (!syncBar.isConnected) document.body.appendChild(syncBar);
}
const whoWhen = (by, t) => `«${by?.name || 'другой компьютер'}»${t ? `, ${new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`;
async function forkMine(kind, o, c) {
  const old = o.pid, oldName = o.name || (kind === 'room' ? 'Помещение' : 'Проект'), dev = await projDevice();
  o.pid = newPid();
  o.name = `${oldName} (моя версия${dev?.name ? `, ${dev.name}` : ''})`;
  const data = kind === 'room' ? roomNow() : await projNow({ withSide: projIsFolder() });
  await projWrite(data);
  diskSaved.set(o.pid, data.saved); lastSaved.set(o.pid, projKey(o.pid)); born.delete(o.pid);
  projLeave(old); presence();
  showSync(`Проект «${oldName}» изменили на компьютере ${whoWhen(c.by, c.saved)}, пока вы работали здесь. Ваши правки сохранены отдельным проектом «${o.name}».`, [{ act: 'theirs', pid: old, label: 'Открыть их версию' }]);
  render();
}
// отметка «открыт здесь» для открытых проектов — раз в минуту; закрытые снимаются
let herePids = new Set();
function presence() {
  if (!projIsFolder()) return;
  const now = new Set([furn?.pid, RM?.pid].filter(Boolean));
  for (const p of herePids) if (!now.has(p)) projLeave(p);
  for (const p of now) projHere(p);
  herePids = now;
}
setInterval(presence, 60000);
window.addEventListener('pagehide', () => { for (const p of herePids) projLeave(p); });
// файлы в папке изменились (или окно снова в фокусе): списки обновить; открытый проект сохранили на другом
// компьютере — предложить загрузить ту версию
async function checkRemote() {
  if (!projIsFolder()) return;
  let list = [];
  try { list = await projList(); } catch (e) { return; }
  const dev = await projDevice();
  for (const o of [furn, RM]) {
    const p = o?.pid && list.find((x) => x.pid === o.pid);
    if (!p || !p.by || p.by.id === dev?.id) continue;
    const base = diskSaved.get(o.pid) ?? 0, key = `${o.pid}@${p.saved}`;
    if (p.saved > base && !seenNewer.has(key)) {
      seenNewer.add(key);
      showSync(`«${p.name}» сохранили на компьютере ${whoWhen(p.by, p.saved)}. Здесь открыта прежняя версия.`, [{ act: 'theirs', pid: o.pid, label: 'Загрузить новую версию' }]);
    }
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-sync]');
  if (!b) return;
  if (b.dataset.sync === 'theirs') {
    const pid = b.dataset.pid;
    try {
      await projList();
      const d = await projRead(pid);
      // открытая сейчас версия с тем же номером не сохраняется поверх загружаемой
      for (const o of [furn, RM]) if (o?.pid === pid) lastSaved.set(pid, projKey(pid));
      clearTimeout(saveT);
      await openProject(d);
    } catch (err) { alertBox(`Не удалось открыть: ${err.message}`); }
  }
  syncBar?.remove();
});
let syncT = null;
window.desktop?.sync?.onChanged?.((what) => {
  clearTimeout(syncT);
  syncT = setTimeout(() => {
    if (what.lib) { lib.reload?.(); TPL.load().catch(() => {}); STDU.load().catch(() => {}); }
    if (tab === 'files') files.reload();
    if (tab === 'home') homeFiles.reload();
    if (what.proj) checkRemote();
  }, 300);
});
window.addEventListener('focus', () => { checkRemote(); });

const filesOpt = {
  current: () => ({ pids: [furn?.pid, RM?.pid].filter(Boolean) }),
  // папка переехала: список проектов и библиотека — из новой папки, открытые проекты сохраняются туда
  onMoved: async () => { diskSaved.clear(); try { await projList(); } catch (e) { /* нет */ } await lib.reload?.(); await TPL.load(); await STDU.load(); lastSaved.clear(); scheduleSave(); presence(); },
  onOpen: (d, p) => openProject(d, { openBy: p?.openBy || null }),
  onNew: () => { setTab('home'); $('#home .home-new .cards')?.scrollIntoView({ block: 'center' }); },
  onNewRoom: () => newRoomSpace(),
  onOpenFile: () => $('#file').click(),
  onSaveCopy: (d) => saveCopy(d),
  onDownload: async (d) => {
    if (!d.b3dSide && d.b3dRef) { const raw = await getSide(d.b3dRef); if (raw) d.b3dSide = toB64(raw); }
    download(`${String(d.name || 'Проект').replace(/[^\p{L}\p{N}_-]+/gu, '_')}.mebel.json`, JSON.stringify(d), 'application/json');
  },
  lib,
  onLibShow: (id) => { lib.st.side = 'rest'; lib.st.sel = id; setTab('lib'); },
  onLibDel: async (e) => { await libDel(e); await lib.reload(); },
  onToLib: () => { lib.st.side = 'rest'; setTab('lib'); },
};
// «Настройки»: интерфейс, где хранятся файлы, загрузки, память, ИИ-помощник, правовая информация
const files = createFiles($('#files'), {
  ...filesOpt, only: ['sync', 'lib', 'exp', 'mem', 'ai', 'legal'], title: '',
  head: () => ({ title: 'Интерфейс', sub: `${lang === 'en' ? 'English' : 'Русский'} · ${document.body.classList.contains('dark') ? 'тёмная тема' : 'светлая тема'} · ${simple() ? 'простой режим' : 'полный режим'}`, html: `<div class="set-ui">
    <div class="set-row"><b>Язык</b><span class="seg"><button data-act="lang" aria-pressed="${lang !== 'en'}"${lang !== 'en' ? ' disabled' : ''}>Русский</button><button data-act="lang" aria-pressed="${lang === 'en'}"${lang === 'en' ? ' disabled' : ''}>English</button></span></div>
    <div class="set-row"><b>Единицы</b><span class="seg">${Object.entries(UNITS).map(([k, t]) => `<button data-set-unit="${k}" aria-pressed="${unit === k}">${t}</button>`).join('')}</span>
      <span class="fl-dim">Размеры в конструкторе и помещении. «Детали», производство и файлы для станков — всегда в миллиметрах. В поле можно вписать и другую единицу: «18 мм», «70 7/8″».</span></div>
    <div class="set-row"><b>Планшет и перо</b><span class="seg">${[['auto', 'Сам'], ['on', 'Крупные кнопки'], ['off', 'Обычные']].map(([k, t]) => `<button data-set-touch="${k}" aria-pressed="${readTouch().big === k}">${t}</button>`).join('')}</span>
      <label class="tog"><input type="checkbox" data-set-pen${readTouch().pen ? ' checked' : ''}> Когда есть перо, палец только двигает чертёж</label>
      <span class="fl-dim">Два пальца — сдвиг и масштаб. Касание двумя пальцами — отменить, тремя — вернуть. Долгое касание в 3D — выбрать ещё одну деталь.</span></div>
    <div class="set-row"><b>Стандарты мастерской</b><button data-std="open">Открыть…</button></div>
    <div class="set-row"><b>Горячие клавиши</b><button data-act="keys">Показать…</button></div>
    <div class="set-row"><b>Тема</b><span class="seg"><button data-set-theme="light" aria-pressed="${!document.body.classList.contains('dark')}">Светлая</button><button data-set-theme="dark" aria-pressed="${document.body.classList.contains('dark')}">Тёмная</button></span></div>
    <div class="set-row"><b>Режим</b><span class="seg"><button data-mode="simple" aria-pressed="${simple()}">Простой</button><button data-mode="full" aria-pressed="${!simple()}">Полный</button></span>
      <span class="fl-dim">Простой — только главное. Полный — покраска отдельных деталей, правила, фиксация размеров.</span></div>
  </div>` }),
});
// «Главная»: список всех проектов
const homeFiles = createFiles($('#home .home-proj'), { ...filesOpt, only: ['proj'], flat: true, title: '' });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-set-touch]'); if (b) { saveTouch({ big: b.dataset.setTouch }); files.render(); dispatchEvent(new Event('resize')); } });
document.addEventListener('change', (e) => { if (e.target.matches?.('[data-set-pen]')) saveTouch({ pen: e.target.checked }); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-set-unit]'); if (b) { clearTimeout(saveT); autosave(); setUnit(b.dataset.setUnit); } });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-set-theme]'); if (b) { setTheme(b.dataset.setTheme === 'dark'); files.render(); } });
// перед закрытием окна — сохранить последнюю правку
window.addEventListener('pagehide', () => { clearTimeout(saveT); autosave(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(saveT); autosave(); } });
// браузер не будет сам удалять данные программы при нехватке места (если разрешит)
try { navigator.storage?.persist?.().catch(() => {}); } catch (e) { /* нет */ }

const hadSaved = (() => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } })();
m = load(); furn = m;
RM = loadRoom();
const hadRoom = !!RM;
// раньше модули помещения и изделие жили вместе: если помещение открыло модуль, в KEY могло остаться изделие — это нормально
recompute();
// работа, сохранённая до появления «Мои файлы», попадает в список
if (hadSaved) born.delete(furn.pid);
if (hadRoom && RM) born.delete(RM.pid);
// при запуске: если в списке уже лежит то же самое — не перезаписывать (иначе проект «поднимался» бы наверх)
bootReady = (async () => {
  try { await projList(); } catch (e) { /* список недоступен */ }
  for (const o of [furn, RM]) {
    if (!o?.pid) continue;
    try {
      const d = await projRead(o.pid);
      if (d.thumb) thumbs.set(o.pid, d.thumb);
      const mine = o === RM ? roomData(RM, { saved: 0 }) : projectData(furn, null, { saved: 0 });
      const strip = (x) => { const { thumb, b3dSide, saved, by, ...rest } = x; return JSON.stringify(rest); };
      const dev = await projDevice();
      if (strip(d) === strip(mine)) { lastSaved.set(o.pid, projKey(o.pid)); diskSaved.set(o.pid, d.saved || 0); }
      // в общей папке лежит другая версия, сохранённая на другом компьютере: не затирать её, предложить загрузить
      else if (d.by && dev && d.by.id !== dev.id) { diskSaved.set(o.pid, 0); seenNewer.add(`${o.pid}@${d.saved}`); showSync(`«${d.name}» сохранили на компьютере ${whoWhen(d.by, d.saved)}. Здесь открыта прежняя версия.`, [{ act: 'theirs', pid: o.pid, label: 'Загрузить новую версию' }]); }
      else diskSaved.set(o.pid, d.saved || 0);
    } catch (e) { /* такого проекта в списке ещё нет */ }
  }
  presence();
})();
render();
setTab('asm');
TPL.load().catch(() => {});
STDU.load().catch(() => {});
// история отмены прошлого раза; если программа закрылась аварийно — сказать, что работа цела
(async () => {
  const was = await crashCheck();
  let back = false;
  for (const s of ['furn', 'room']) {
    const rec = await loadHist(s), o = s === 'room' ? RM : furn;
    if (!o || hist[s].undo.length) continue; // уже начали работать
    let at = 0; try { at = +localStorage.getItem(`${KEY}.at`) || 0; } catch (e) { /* нет хранилища */ }
    if (!rec?.last) continue;
    // сравниваем в одном виде: при загрузке migrate() добавляет пустые поля
    let last; try { const d = JSON.parse(rec.last); last = JSON.stringify(s === 'room' ? migrateRoom(d.RM) : migrate(d)); } catch (e) { continue; }
    const use = histUse({ ...rec, last }, o.pid, JSON.stringify(o), at);
    if (!use) continue;
    if (use === 'late') rec.undo.push(rec.last);
    if (use === 'state') { const keep = space; space = s; restore(rec.last); recompute(); space = keep; if (space === 'furn') m = furn; back = true; }
    hist[s].undo = rec.undo; hist[s].redo = rec.redo;
  }
  histOn = true;
  render();
  if (was) showSync(`Прошлый раз программа закрылась неожиданно. Работа цела: открыто последнее состояние «${furn.name}», отмена шагов тоже действует.`);
})();
window.addEventListener('pagehide', histNow);
// пакеты 3D-моделей и фотоматериалов (настольная программа): когда загрузятся — обновить панели и помещение
loadPacks().then((P) => { if (P.list.length) { forgetThingMats(); render(); roomUI.render(); if (tab === 'lib') lib.render(); } });
// рабочее место, где закончили в прошлый раз
if (ui.space === 'room' && RM) setSpace('room');

// Режим и стартовый экран
document.addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) { if (b.closest('#specs') && tab === 'parts') setTab('asm'); setMode(b.dataset.mode); if (tab === 'files') files.render(); } });
document.querySelectorAll('[data-space]').forEach((b) => { b.onclick = () => setScope(b.dataset.space); });
setMode(simple() ? 'simple' : 'full');
// программа открывается на «Главной»: продолжить открытое, создать новое, все проекты
setTab('home');
// правовые документы: окно согласия при первом запуске (поверх всего), документы — из меню и «Моих файлов»
window.mebelLegal = openLegal;
ensureConsent({ onLang: () => { setLang(lang === 'en' ? 'ru' : 'en'); langLabels(); } });
knownErr = new Set(issues.filter((x) => x.level === 'error').map((x) => x.id));

// ---------- Телефон: внизу «Настройки · Модель · Итог», на экране один раздел ----------
const phone = matchMedia('(max-width:720px)');
function setMv(v) {
  document.body.classList.remove('mv-panel', 'mv-stage', 'mv-specs');
  document.body.classList.add(`mv-${v}`);
  document.querySelectorAll('.mnav [data-mv]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mv === v)));
  if (v === 'stage') requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
setMv('stage');
document.querySelector('.mnav')?.addEventListener('click', (e) => { const b = e.target.closest('[data-mv]'); if (b) setMv(b.dataset.mv); });
// «Разобрать по шагам» и замечания живут в «Итоге»; переход к вкладке или к 3D — в «Модель»
document.addEventListener('click', (e) => {
  if (!phone.matches) return;
  if (e.target.closest('[data-act="iss-steps"]')) setMv('specs');
  else if (e.target.closest('[data-act="goto-free"], [data-w="spec"]')) setMv(e.target.closest('[data-w="spec"]') ? 'specs' : 'stage');
}, true);

startTouch({ undo: () => { if (!$('#undo').disabled) { $('#undo').click(); showNote('Отменено.'); } }, redo: () => { if (!$('#redo').disabled) { $('#redo').click(); showNote('Возвращено.'); } }, note: showNote });
startUnits();

document.addEventListener('click', (e) => { if (e.target.closest('[data-w-dxf]')) $('#file').click(); });
