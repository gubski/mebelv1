# Features

Status of every feature from the task list, judged by what the code does. The IDs follow `constructor-specification.md`.

`missing` = not there, `partial` = works in part, `done` = works as described. File names are in `src/` unless a folder is given.

## Summary

| Stage | Features | Done | Partial | Missing |
|---|---|---|---|---|
| 1 | 85 | 85 | 0 | 0 |
| 2 | 76 | 74 | 2 | 0 |
| 3 | 42 | 7 | 18 | 17 |

## CFG: levels and settings

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| CFG-1 | 1 | done | cfg.js, levels.js, levelui.js, roomset.js | Project → set → product → section → opening → drawer or door → part → hole. |
| CFG-2 | 1 | done | cfg.js, roomset.js | Shared sizes pass down from the room or kitchen set; exceptions are kept, marked and reset with one click. |
| CFG-3 | 1 | done | cfg.js stamp, levelui.js | Dot beside each value: standard, inherited, calculated, you, AI, read from a sketch, guessed. |
| CFG-4 | 1 | done | levelui.js, roomset.js | This one / all alike / the whole product / the set / the whole room, with the number of modules. |
| CFG-5 | 1 | done | cfg.js, aicmd.js | Locks hold against recalculation, AI, standards and presets. |
| CFG-6 | 1 | done | layout.js, levelui.js |  |
| CFG-7 | 2 | done | layout.js, formula.js, levelui.js | Limits, linked, allowed sizes, formula. |
| CFG-8 | 1 | done | compat.js, checks.js | Reason and a replacement for every option that does not fit. |
| CFG-9 | 1 | done | main.js commit, cfg.js summary | Summary of changes; rolls back whole if something fails. |
| CFG-10 | 1 | done | main.js, index.html | Quick, Detailed; Engineering opens the part editor. |
| CFG-11 | 2 | done | partui.js, outlineui.js, jointui.js | Outline by points with cut and rounded corners, joint step and positions, holes and grooves. |
| CFG-12 | 2 | done | standards.js, stdui.js | Several standards, versions, "newer version" notice, file export and import, comparison on the open product. |
| CFG-13 | 2 | done | standards.js, stdui.js | Budget, standard, premium and your own; shows what will change before applying. |
| CFG-14 | 2 | done | setcopy.js, stdui.js | Product, section, opening, door, drawer; choose what and where. |
| CFG-15 | 2 | done | compare.js, stdui.js | Picture, size, parts, board, sheets, edge, holes, weight, price side by side. |
| CFG-16 | 3 | missing | - |  |
| CFG-17 | 2 | done | blocks.js, blockui.js | Linked block of an opening or a section: change one copy and all follow, detach one, nested blocks. The author ticks what each copy may change (contents, size, colour, handles, hardware). |

## KIT: kitchens and sets

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| KIT-1 | 2 | done | room.js, roomset.js | Shared heights, depths, plinth and worktop; fronts of all lower units end on one line. |
| KIT-2 | 2 | done | corner.js, room.js | L-shaped, diagonal, blind and angled end units, left and right; fitted into the corner with filler strips. |
| KIT-3 | 2 | done | rules.js, room.js | Units for appliances, air gap behind them and a vent grille in the plinth. Gaps are typical values until a real appliance model is chosen. |
| KIT-4 | 2 | done | room.js, kitchen.js | Real worktop slabs with sink and hob cut-outs (own size possible), corner joint, splashback, end strips. |
| KIT-5 | 2 | done | kitchen.js, room.js | Neighbours and stacked units get connector bolts with holes in both panels; «+ Top box above» puts a matching unit on a tall cabinet |
| KIT-6 | 2 | done | slope.js, rules.js, topui.js | Sloped top, step at the wall (pipe, duct), step at the front (one section shallower), all with notched top / bottom and correct hinges |
| KIT-7 | 2 | done | rules.js golaCuts | Handle-free profiles with lowered fronts and cut-outs in the sides. |
| KIT-8 | 3 | partial | model.js | Vanity units without siphon and pipe cut-outs. |
| KIT-9 | 3 | done | rules.js buildIsland |  |
| KIT-10 | 3 | missing | ai.js | Only AI from a photo, with your own key. |

## CAM: camera and view

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| CAM-1 | 1 | done | view3d.js | Orbit, pan, zoom to the cursor; one and two fingers. Pencil gestures come in Stage 2. |
| CAM-2 | 1 | done | view3d.js viewPreset, index.html | Front, side, top in the bar; back, left, bottom and true isometric under "···". |
| CAM-3 | 1 | done | view3d.js zoomTo | Button "Zoom in" and key F. |
| CAM-4 | 1 | done | view3d.js setOrtho | "No perspective" under "···". |
| CAM-5 | 1 | done | view3d.js applyLook, main.js setLookStyle | View → Style: realistic, plain colour, wireframe, transparent. |
| CAM-6 | 1 | done | editui.js, view3d.js setHidden | Hide (H), only this (I), show all (Shift+H). The hidden set is not saved with the project. |
| CAM-7 | 2 | done | view3d.js setOpen, anim.js | All at once or one by double click; video export too. |
| CAM-8 | 2 | done | view3d.js look.explode | Slider. |
| CAM-9 | 2 | done | cut3d.js, cutui.js | Side, front or top section at a typed depth, hatched cut faces, either half; opens the matching drawing. |
| CAM-10 | 2 | done | view3d.js, marks.js | Dimensions, hardware, holes and edge banding by thickness. |
| CAM-11 | 2 | done | cutui.js | Saved views keep the camera and the section, with the project. |
| CAM-12 | 3 | partial | view3d.js eyeView | Eye-level view, no walking. |
| CAM-13 | 3 | missing | - | Needs a phone app or a public web link. |

## EDT: select, move, rotate, copy

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| EDT-1 | 1 | done | edit3d.js, editui.js | Click, Cmd/Ctrl+click, frame (left to right = inside, right to left = touching), Ctrl+A. |
| EDT-2 | 2 | done | rules.js similarParts, main.js | Same type, same size or same material; the count is shown first. |
| EDT-3 | 1 | done | edit3d.js, editui.js, partops.js moveParts | Arrows, free drag, Shift = one axis, typed distance right after a drag or without one. |
| EDT-4 | 1 | done | edit3d.js, editui.js, partops.js rotateParts | Rings with a live angle, ±90°, typed angle, pivot picked on a corner or edge. |
| EDT-5 | 1 | done | edit3d.js, editui.js, partops.js resizePart | Handles on all six sides, typed W/H/D, choice of the side that stays. |
| EDT-6 | 1 | done | edit3d.js, partops.js mirrorParts | Draggable plane on X/Y/Z or typed position, with or without the original; holes are mirrored. |
| EDT-7 | 1 | done | editui.js, partops.js toClip | Ctrl+C / X / V / D, also between projects on this computer. |
| EDT-8 | 1 | done | editui.js, partops.js arrayGrid, arrayCircle | Row, grid, circle; `x25` and `/4` after a copy. |
| EDT-9 | 3 | missing | - |  |
| EDT-10 | 1 | done | edit3d.js | Corners, edges, midpoints, faces, grid 1–100 mm with a hint; Ctrl turns it off. |
| EDT-11 | 1 | done | editui.js, partops.js alignParts | All three axes, by the part selected first. |
| EDT-12 | 1 | done | editui.js, partops.js distributeParts | "Equal gaps" in Align. |
| EDT-13 | 1 | done | editui.js, partops.js groupParts | Ctrl+G; double-click edits inside, Esc leaves. |
| EDT-14 | 2 | done | blocks.js, blockui.js | Same as CFG-17; undo in one step. When a closed setting is edited the app asks: all copies or only this one. |
| EDT-15 | 2 | done | cfg.js, main.js | Lock one or several parts (key L). Any change that would move, resize or machine a locked part is stopped, with "Unlock and do it". |
| EDT-16 | 1 | done | edit3d.js, partops.js measure | Distance with X/Y/Z, then angle, area and path. |
| EDT-17 | 2 | done | guides.js, edit3d.js, editui.js | Guide planes and lines: typed position, drag, snapping of parts and shelves, hide, delete |
| EDT-18 | 1 | done | main.js pushUndo | 300 steps, separate for product and room. |
| EDT-19 | 1 | done | partops.js deleteParts | Any part; its fasteners and holes in neighbours go with it. |
| EDT-20 | 1 | done | editui.js openPad | For any size field, mm/cm/m and simple sums. Opens by itself on touch screens. |

## PNL: panels and shapes

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| PNL-1 | 1 | done | editui.js, partops.js addPanel | Panel tool (P): vertical, horizontal, front, in any cabinet. |
| PNL-2 | 1 | done | partops.js openingAt, edit3d.js | Tap an opening: the panel fills it; thickness and front setback are typed. |
| PNL-3 | 1 | done | editui.js, partops.js setThickness, main.js constrHtml | 16 / 18 / 22 or any value, for one panel (neighbours follow) or for the whole carcass, fronts, drawers. |
| PNL-4 | 1 | done | joints.js, partops.js flipJoint, main.js jointsHtml | Every corner of the selected part has a swap button: which panel overlaps, which butts. |
| PNL-5 | 1 | done | partops.js setGap, editui.js | Exact gap to each neighbour, any panel. |
| PNL-6 | 2 | done | panelops.js | Split a panel by a typed line, with a joint between the halves. |
| PNL-7 | 2 | done | panelops.js | Join side by side or glue in layers; the glued part is cut with an allowance. |
| PNL-8 | 2 | done | rules.js applyShape, main.js shapeHtml | Each corner on its own. |
| PNL-9 | 2 | done | outlineui.js, shape.js | Points are dragged or typed; corners straight, cut or rounded. |
| PNL-10 | 2 | done | panelops.js, machine.js | Angle per edge, in the cut list and the drawing. |
| PNL-11 | 3 | partial | shape.js, rules.js buildIsland | Only on the kitchen island. |
| PNL-12 | 2 | done | edit3d.js | Size tool: every face of a part has a handle to pull; the value can be typed. |
| PNL-13 | 2 | done | panelops.js | Cornice, light rail or lipping along any edge, in metres in the parts list. |
| PNL-14 | 3 | partial | hardware.js, fittings.js | Legs as hardware only. |
| PNL-15 | 3 | partial | machine.js | Subtract inside a panel plane only. |
| PNL-16 | 3 | partial | rules.js | Fluted island cladding and fluted fronts. |
| PNL-17 | 1 | done | edits.js, main.js labelOf, rules.js cutList | Any part can be renamed; the rest are numbered automatically. |

## DRL: drilling, grooves and cutouts

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| DRL-1 | 1 | done | partui.js, editui.js drillHere | On the part drawing (tab Parts) or right in 3D (D), on a face or an edge. |
| DRL-2 | 1 | done | partui.js | Diameter, depth, distance from two chosen edges, typed or dragged. |
| DRL-3 | 1 | done | partui.js, machine.js | Empty depth = through. |
| DRL-4 | 1 | done | partui.js, partops.js | Drag, copy, mirror, repeat on identical or paired parts, delete. |
| DRL-5 | 1 | done | partui.js, machine.js rowOf | A row is one operation: count and pitch, default 5 mm / 32 mm. |
| DRL-6 | 1 | done | joints.js, fittings.js, drill.js | Joint fasteners drill both parts, hinges and slides drill the door / drawer and the side. |
| DRL-7 | 2 | done | machine.js, panelops.js |  |
| DRL-8 | 2 | done | machine.js | Countersink with diameter and depth. |
| DRL-9 | 3 | missing | - |  |
| DRL-10 | 1 | done | partui.js, rules.js backMode, partdraw.js | Own grooves and the automatic back groove, both on the drawings and in DXF. |
| DRL-11 | 2 | done | machine.js, partui.js |  |
| DRL-12 | 1 | done | partui.js, machine.js | Width, depth, offset from an edge, stop distance at each end. |
| DRL-13 | 2 | done | machine.js, partui.js | Real cut-outs in any part by hand. In kitchen worktops they come with batch 3. |
| DRL-14 | 2 | done | outlineui.js |  |
| DRL-15 | 3 | partial | machine.js | Own outline with depth: engine only. |
| DRL-16 | 3 | missing | - |  |
| DRL-17 | 3 | partial | machine.js | A groove can hold it; no ready channel. |
| DRL-18 | 2 | done | templates.js, tplui.js |  |

## HRD: hardware and joints

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| HRD-1 | 1 | done | hwcat.js, hwui.js | One catalogue: search by words, type, brand, size range, price limit. Prices only from the workshop price list, editable in the row. |
| HRD-2 | 1 | done | joints.js, hwcat.js, fittings.js | Confirmat, cam + dowel, dowel, screw, corner bracket: per product, per joint, per point; brackets also by a tap. |
| HRD-3 | 1 | done | joints.js jointPts, hwui.js | Count and spacing by joint length; edge offset and pitch are typed. |
| HRD-4 | 1 | done | hwui.js, hwcat.js | This point, this joint, or all of them. |
| HRD-5 | 1 | done | joints.js, drill.js | Holes are computed from the joints, tested on both parts of every joint. |
| HRD-6 | 2 | done | jointset.js, jointui.js | Move one fastener, type positions, swap the side. |
| HRD-7 | 1 | done | rules.js, drill.js, hwui.js | Full, half, inset; count and exact heights per door. |
| HRD-8 | 1 | done | model.js SLIDES, rules.js, hardware.js | Roller, ball-bearing, concealed; length by depth or chosen. |
| HRD-9 | 1 | done | drill.js handleGeom, hwui.js | Own model, position from two edges, rotation, centring, hole spacing per front. |
| HRD-10 | 2 | done | model.js, rules.js, drill.js, hardware.js, hwui.js | Plain / soft-close / push-to-open for the whole piece or one front: changes hinges, runners, pusher, holes, handle and 3D |
| HRD-11 | 2 | done | model.js, hardware.js | Lift doors with Blum / Hettich lifts. |
| HRD-12 | 1 | done | rules.js base, hardware.js | Legs, plinth on clips, castors. |
| HRD-13 | 1 | done | fittings.js, rules.js | Shelf pins, glass holders, hidden brackets. |
| HRD-14 | 2 | done | hang.js, weight.js, drill.js, hardware.js | Plates, rail, flat ears or own type; load from part weights and shelf load; hangers, holes and warnings; typical values to check with the maker |
| HRD-15 | 2 | done | model.js ACCESSORIES | Rail, trouser rack, baskets, pantograph. |
| HRD-16 | 3 | partial | model.js, fittings.js | LED strip in hardware list; no drivers. |
| HRD-17 | 2 | done | fittings.js, partui.js | Own item: name, sizes and a hole table (place, diameter, depth of every hole) |
| HRD-18 | 3 | partial | hwbook.js, bookui.js, hworder.js | Supplier PDF catalogues and price lists (Excel, CSV) are read into a searchable catalogue with part numbers and prices. Drilling data is not read from them. |

## FIL: doors, drawers and interior parts

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| FIL-1 | 1 | done | designer.js, rules.js | 1 to 3 leaves per section. |
| FIL-2 | 1 | done | model.js DOOR_MECH, main.js doorHtml | Left, right, up, down. |
| FIL-3 | 1 | done | rules.js fronts, main.js | Overlay or inset for the product; hinges follow. |
| FIL-4 | 1 | done | rules.js gap | One value for all fronts. |
| FIL-5 | 2 | done | rules.js slidingDoors | Count, overlap, tracks. |
| FIL-6 | 3 | partial | rules.js | Folding yes; corner doors no. |
| FIL-7 | 2 | done | model.js FRONT_STYLES | Glass, reeded glass, aluminium, panel; mirror on door. |
| FIL-8 | 3 | done | model.js FRONT_STYLES | Shaker, frame, fluted, grooves. |
| FIL-9 | 1 | done | rules.js | Box, bottom, front, slides. |
| FIL-10 | 1 | done | rules.js drawerHeights, main.js | Equal, or own front heights with the rest shared. |
| FIL-11 | 3 | done | rules.js inner |  |
| FIL-12 | 1 | done | rules.js, main.js secHtml | Fixed, adjustable, glass (glass is ordered separately, not nested on boards). |
| FIL-13 | 1 | done | divide.js, layout.js, main.js | Number of parts, shares (1:2:1) or sizes (600; *), for sections and for shelves. |
| FIL-14 | 1 | done | rules.js backMode | Nailed, groove, rebate. |
| FIL-15 | 2 | done | rules.js, topui.js | Cornice board, fascia to the ceiling with side returns, side filler strips to the wall (with cleats and screws) |
| FIL-16 | 2 | done | rules.js, topui.js, checks.js | Worktop on any cabinet: overhangs, joints (automatic or typed) with bolts, sink and hob cut-outs with typed sizes, checks for edges, joints, partitions, drawers |

## MAT: materials and edge banding

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| MAT-1 | 1 | done | materials.js, nesting.js, costs.js | Chipboard, MDF, plywood, solid wood with own sheets; glass, mirror, metal, stone ordered by size. |
| MAT-2 | 1 | done | matui.js, main.js paint | Brush by click; drag a sample onto a part in 3D or a row in the tree (Alt = all like it). |
| MAT-3 | 1 | done | matui.js, materials.js replaceMaterial | Piece or whole room; colour and material kind. |
| MAT-4 | 2 | done | rules.js, view3d.js, nesting.js, main.js | Own colour on each face of a board, one switch for the inside of all fronts; two-colour boards are cut from their own sheet |
| MAT-5 | 1 | done | editui.js, nesting.js, materials.js | Along / across per part, one switch for fronts; wood is never rotated on the sheet. |
| MAT-6 | 3 | done | view3d.js boxUV | In the 3D picture. |
| MAT-7 | 1 | done | matui.js, materials.js | Name, photo with real size, sheet, thickness, price. Copied into the project. |
| MAT-8 | 2 | done | materials.js, matui.js, view3d.js | Own materials: roughness, clear coat, metal reflection, transparency; empty = as in the texture |
| MAT-9 | 1 | done | editui.js | 0 / 0.4 / 1 / 2 or any value for each edge, or all at once. |
| MAT-10 | 2 | done | verify.js bandEdges, main.js | One button in the construction panel, also a fix in the checks. |
| MAT-11 | 1 | done | materials.js cutSize, rules.js, nesting.js | Cutting uses the cut size; both sizes are shown in the list, CSV, labels and the part panel. |
| MAT-12 | 3 | missing | - |  |
| MAT-13 | 2 | done | thumb.js, stdui.js | Variant pictures are drawn in the colours of each variant |

## ROM: room and placement

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| ROM-1 | 2 | done | walls.js, wallsui.js, view3d.js | Any outline: ready shapes, drawing by clicks with typed lengths, dragging corners and walls, wall length and corner angle by number, ceiling height. Furniture, worktops and collisions work at any angle. |
| ROM-2 | 2 | done | wallmarks.js, wallsui.js, room.js | Windows, doors, openings, niches (a cabinet goes inside and is fitted), columns, ducts, risers, beams. Worktops go round a column, a section steps back behind a duct. |
| ROM-3 | 2 | done | wallmarks.js, wallsui.js | Sockets, switches, cable, water, drain, gas and vents on the plan, wall view and in 3D, with checks and a cut-out in the back panel. |
| ROM-4 | 2 | done | room.js moveItem | Walls, floor, tops, neighbours, collisions. |
| ROM-5 | 3 | missing | - |  |
| ROM-6 | 2 | done | room.js APPLIANCES |  |
| ROM-7 | 3 | partial | packs.js | 60 models, grouped; search in the catalog. Desktop only. |
| ROM-8 | 3 | partial | ai.js planToRoom | Image / PDF through AI with your key. No tracing by hand, no DWG. |
| ROM-9 | 3 | missing | - | Needs an iPhone app or RoomPlan export. |
| ROM-10 | 3 | partial | view3d.js | Studio / day / evening. Lamps cannot be placed. |
| ROM-11 | 2 | done | view3d.js photo |  |
| ROM-12 | 3 | partial | anim.js, videoui.js | Video yes; 360° no. |

## TPL: templates and automatic rules

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| TPL-1 | 1 | done | model.js PRODUCTS, catalog.js, frames.js, test/products.test.mjs | 511 ready products in 18 groups: cabinets, kitchens, beds, tables, desks, shelving, hallway, bathroom, shop furniture. Each is a real design with cut list, holes and hardware. |
| TPL-2 | 1 | done | rules.js, layout.js | Everything rebuilds. |
| TPL-3 | 2 | done | wizard.js, wizui.js | Four steps (place, what to store, doors, look) with a live picture; says what did not fit and which width is needed. For wardrobes; other furniture keeps the size form. |
| TPL-7 | 1 | done | templates.js, tplui.js | A whole piece, one section or a block of parts; holes, paint and hardware come along. Kept in the library, so they sync; usable in rooms too. |
| TPL-8 | 2 | done | blocks.js, blockui.js | Replace contents in place with a block, another opening or a template; size, colours and handles can stay. |
| TPL-9 | 3 | partial | ai.js, aicmd.js | Works with your own AI key. |
| TPL-10 | 3 | missing | - |  |

## CHK: error checks

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| CHK-1 | 1 | done | verify.js, checks.js | All products, tilted parts too, with a fix button. |
| CHK-2 | 1 | done | rules.js, checks.js | With a fix. |
| CHK-3 | 1 | done | verify.js, joints.js | Holes that meet, holes too near a face; fasteners also move apart by themselves. |
| CHK-4 | 1 | done | verify.js | Joints without fasteners and loose parts. |
| CHK-5 | 1 | done | verify.js | Visible raw edges, one-click banding. |
| CHK-6 | 2 | done | swing.js, checks.js, room.js | Inner drawers behind sliding doors; doors and drawers against neighbours and walls in a room. Fixes are tried on a copy before they are offered. |
| CHK-7 | 2 | done | checks.js, hwcat.js, blum.js | Runner length against the section depth, sides of different length, wrong gap, load; each with a fix |
| CHK-8 | 2 | done | hinges.js, checks.js | Count by height and by weight, the larger wins, with the reason shown. Weight steps are typical shop practice; Blum uses its own chart. |
| CHK-9 | 3 | done | checks.js sag |  |
| CHK-10 | 3 | done | rules.js tipBrackets, room.js |  |
| CHK-11 | 2 | done | checks.js, main.js | List, highlight, fixes. |

## OUT: drawings, cutting, CNC and price

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| OUT-1 | 1 | done | view3d.js, dims.js, edit3d.js | Overall, sections and compartments; measured dimensions can stay on the model and follow it. |
| OUT-2 | 1 | done | export.js, main.js | Finished and cut size, material, banding, grain, quantity. |
| OUT-3 | 1 | done | export.js, costs.js |  |
| OUT-4 | 1 | done | partdraw.js, workshop.js | Holes, cut-outs, grooves, banding, dimensions, grain; same size with different holes gets a letter. |
| OUT-5 | 2 | done | sheet.js, workshop.js | A3 sheet with title block, front view without fronts, two sections, numbered parts; SVG, PNG, print. |
| OUT-6 | 3 | done | assembly.js |  |
| OUT-7 | 2 | done | nesting.js |  |
| OUT-8 | 2 | done | workshop.js |  |
| OUT-9 | 3 | missing | - |  |
| OUT-10 | 3 | missing | - | Curved parts are nested as rectangles. |
| OUT-11 | 3 | partial | export.js | DXF R12 with drill layers. |
| OUT-12 | 3 | missing | - |  |
| OUT-13 | 2 | done | barcode.js |  |
| OUT-14 | 2 | done | costs.js, prices.js |  |
| OUT-15 | 2 | done | prices.js quoteHtml |  |
| OUT-16 | 2 | done | buy.js, costs.js | Suppliers per group or item, list and message for each, Excel with or without prices. |
| OUT-17 | 3 | missing | - |  |

## PRJ: project, files and sharing

| ID | Stage | Status | Files | What is lacking / notes |
|---|---|---|---|---|
| PRJ-1 | 1 | done | projects.js, recover.js, main.js | Autosave, recovery after a crash, undo history survives a restart (last 60 steps). |
| PRJ-2 | 2 | done | versions.js, verui.js | Automatic and named versions, comparison, restore with undo, open as a copy. |
| PRJ-3 | 1 | done | main.js treeModel | Select, rename (double-click or F2), hide with the eye. Hiding is for the view and is not saved. |
| PRJ-4 | 1 | done | editui.js partHtml, main.js selHtml | Name, size, position, edges, grain, material, shape, holes, doors. |
| PRJ-5 | 2 | partial | basis.js, b3dread.js, dxfin.js, dxfui.js | Basis .b3d and DXF outlines (lines, arcs, circles, polylines, splines, blocks; units; holes and cut-outs) become parts. DWG: save as DXF first. 3D formats (STEP, OBJ, SKP, GLB) were dropped on your decision. |
| PRJ-6 | 2 | done | step.js, xlsx.js, export.js | PNG, CSV, XLSX, DXF, SVG, STEP with holes, GLB, OBJ, print to PDF. |
| PRJ-7 | 2 | partial | viewfile.js, viewer/viewer.js | "File for the client": one HTML file with a 3D view, doors open, no prices or part data, works without internet. A web link needs hosting (a server or your own site). |
| PRJ-8 | 3 | missing | - |  |
| PRJ-9 | 3 | partial | syncfs.cjs | Shared folder with conflict protection, not simultaneous editing. |
| PRJ-10 | 3 | missing | - |  |
| PRJ-11 | 2 | done | touch.js | Large buttons, pinch and pan in 3D and drawings, two / three finger tap = undo / redo, long press = add to selection, pen draws while fingers move the drawing. Tested with simulated touch, not on a real tablet. |
| PRJ-12 | 2 | done | keysui.js | F1 or ? opens the list; also in Settings and in the 3D help card. |
| PRJ-13 | 3 | missing | - |  |
| PRJ-14 | 2 | done | units.js, i18n.js | Russian and English; mm, cm, inches, inch fractions on screen, in fields and in commands. Parts, production and machine files stay in mm. |
