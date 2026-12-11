# mebelv1: notes for Claude

Browser app (Russian UI) that turns a furniture description into a 3D model, specs and cutting list by rules.
Owner is not a programmer: explain changes plainly, keep the app working offline as one file.

- Units: mm. Axes: x left→right, y up, z from back (0) to front (D).
- `src/model.js` product types (PRODUCTS: cabinet family + table), section templates (SECTION_PRESETS), defaults, example 30605977, `migrate()` for old saves.
- New furniture kinds: a cabinet variant is a PRODUCTS entry; a different construction gets its own builder in `rules.js` (see buildTable) and `type`.
- Every part has a stable `key` (e.g. `s0-door1-0`); paint is stored per key in `m.paint`. Keep keys stable when changing rules.
- `src/layout.js` stretch/fixed solver; `linked` mode keeps overall size.
- `src/rules.js` construction rules: buildCabinet, buildTable (parts, hardware, warnings). New rules go here, with a test in `test/`.
- `src/view3d.js` assembly view (zoom, paint picking); `src/partview.js` single-part view for the «Детали» tab.
- `src/sketch.js` offline line detection (Otsu binarize, projection profiles, stroke width vs outer frame: thin = dimension line → 'off'; plinth/drawer heuristics; `toModel`). Pure, tested in `test/sketch.test.mjs`. `src/sketchui.js` is the «Из эскиза» window (pdf.js legacy 3.11.174, worker embedded as text by the build plugin, `isEvalSupported:false`).
- `src/checks.js` sanity checks → ordered issues {id, level error|warn, text, why, keys, fixes[{label, apply(m)}]}; LIMITS per kind. `setSectionWidth/setCompHeight` return `{asked}` records when a typed size did not fit. Tested in `test/checks.test.mjs`.
- Finishes: decor value is `base|texture` (base = DECORS key or #hex; TEXTURES in model.js; `splitFinish/joinFinish`). Procedural textures in `src/textures.js` (canvas, no files). Picker `finishPicker(target)` in main.js.
- «Мастерская» tab: `src/workshop.js` (cut map via `src/nesting.js` MaxRects, drawings `drawingSvg`, drilling `src/drill.js`, labels, room `m.room`, front/handle style `m.style` = FRONT_STYLES/HANDLES, drawn in view3d). Tested in `test/workshop.test.mjs`. Avoid SVG class names that clash with UI CSS (e.g. `.box`).
- «Дизайнер» tab: `src/designer.js` (SVG elevation, `compRects(m)` mirrors rules geometry, shelf drag with 32 mm snap, inspector). Compartment fields `adj` (adjustable shelves, `adjustable:true`, no confirmats, shelf-pin holes in drill.js), `inner` (inner drawers, keys `sN-cM-iK-*`, `spacer`), `acc` (ACCESSORIES in model.js → hw + `extras` with `slide`; mirror sets `p.mirror` on doors). Built in `interior()` in rules.js; checked in `checkInterior()`. Tested in `test/designer.test.mjs`.
- 3D (`view3d.js`): every part sits in a unit (outer → mover → inner). Doors pivot on `p.hinge`, drawers (`-dN-`/`-iN-`) and extras with `slide` move out: `setOpen()` (all) or double-click (one; state per key in `openState`, inner items follow the door covering them). Easter egg: 5 clicks in one spot → `setHolo(true)` (exploded hologram), Esc/button/5 clicks to exit.
- Doors: `m.rules.doors` 'hinged'|'slide' (купе: `slidingDoors()` in rules.js, parts 'Дверь-купе' keys `slideN`, `slideCount(m)`). Per-door overrides `m.doorCfg[key]` = {hinge 'l'|'r', mech 'lift'|'flap', handle 'v'|'h'} (DOOR_MECH, HANDLE_DIRS in model.js); door parts carry `comps:[i,j]`, `mech`, `handleDir`. `cm.split` starts a new door at that compartment (stacked doors). Hinged doors are built after all sections in `hingedDoors()` from `doorGroups`; `s.joinNext` merges a group with the next section's group of equal height (door parts carry `secs`). Accordion `mech:'fold'`: parts `key` (fold 1) + `key+'b'` (fold 2, `foldOf`, `pivotX`, `jointX`), 3D folds via a joint group. Handle geometry `handleGeom()` in drill.js. Checks in `checkDoors()`. Tested in `test/doors.test.mjs`.
- Selection: main.js `sel` (part keys), Cmd/Ctrl-click adds (`onPick(p,{add})`), `selHtml()/doorHtml()` in the right panel. Move mode in view3d (`setMove`, shelves `sN-shelfC` on y, partitions on x → `onMove` commit), `viewPreset()`. Designer: `st.more` multi-select, `editAll()`, partition grips `.dz-pgrip`.
- UI modes: `ui.mode` 'simple' (default) | 'full'. `body.simple` hides `.adv`, shows `.smp`; simple panel is `renderPanelSimple()` (steps + `<details data-open>` remembered in `ui.open`), start screen `openStart()`. New advanced controls: mark `.adv` or keep them out of the simple panel.
- Build: `npm run build` → `dist/mebel.html` (single file, three.js bundled, no network). Commit the rebuilt dist.
- Test: `npm test`. Run both before every commit.
- No cloud services in the app for now (owner's decision). Basis (Базис-Мебельщик) export is planned once its format is known.
- Sample drawing: assembly drawing 30605977.000_СБ, wardrobe 1800×2694×570, 4 doors, 6 drawers.
