# What it takes to compete with the Basis ecosystem

*Plan, December 2026. Written for the owner, in plain words. Sizes are rough: S = a day or two of work, M = about a week, L = several weeks, XL = months.*

## 1. What Basis is, in short

Basis (Базис-Центр) is not one program but a set that covers the whole path of a furniture order. The main parts, as far as I know (exact names and the full list can differ by version):

| Basis module | What it does |
|---|---|
| Базис-Мебельщик | Main 3D designer: any panel shape, cutouts, grooves, profiles, hardware, drawings |
| Базис-Шкаф (and kitchen add-ons) | Fast parametric cabinets from templates |
| Базис-Раскрой | Cutting maps for panel saws, offcut stock, saw programs |
| Базис-Смета | Costing: materials, hardware, labour, mark-ups, quotes |
| Базис-ЧПУ | Programs for CNC machines (drilling, milling) |
| Базис-Упаковка | Packing lists and package labels |
| Базис-Салон | Simple designer for shops and customers, with prices |
| Libraries / catalogs | Materials, edge bands and hardware from real manufacturers |

To compete, we don't have to copy all of it at once. A small workshop needs a closed loop: **design → check → cut → drill/CNC → documents → cost → track the order**. The plan below closes that loop first, then adds the rest.

## 2. What we already have

- Parametric cabinets (wardrobes, kitchens, office, tables…), sections, doors (hinged, sliding, folding, lift-up), drawers, interior accessories.
- «С нуля» free modelling with rectangular panels and three orthographic views.
- Room planner for every room type except toilets, with dragging in plan and 3D.
- Construction rules and checks with one-click fixes.
- Cutting map (MaxRects), kerf, trim, offcuts, oversize parts split with dowels.
- Drilling map (confirmat or cam + dowel, hinges, runners, shelf pins, handles), DXF R12 with drilling layers.
- Labels with Code 128 barcodes, part drawings, assembly diagram with steps.
- Hardware shown in 3D with a reference card for each fitting.
- Quantities tab (no prices yet), CSV export.
- Basis `.b3d` import and export (round trip).
- Works offline as one file, light/dark theme, works on a phone.

## 3. Gaps, by area

**P1** = needed before a workshop could actually use us instead of Basis. **P2** = needed to be clearly competitive. **P3** = later, or to go beyond Basis.

### A. Modelling core (the biggest gap, and the hardest)
| # | Work | Pri | Size |
|---|---|---|---|
| A1 | Panels of any shape: contour with lines and arcs, rounded corners, cutouts (sink, pipes, sockets) | P1 | L |
| A2 | Machining on a panel: grooves (пазы), rebates (четверти), blind pockets, edge profiles | P1 | L |
| A3 | Panels at any angle (not only along x/y/z), for corner and slanted units | P2 | M |
| A4 | Save my own module or assembly as a reusable block (library), place it many times | P1 | M |
| A5 | Parametric formulas: sizes depend on W/H/D and variables (like Basis parametric models) | P2 | L |
| A6 | Copy, mirror, array, align, snap to faces and edges in 3D (not only in the ortho views) | P1 | M |
| A7 | Non-panel parts: aluminium profiles, glass, worktops with any outline, plinths around corners | P2 | M |
| A8 | Import 3D models of hardware and appliances (OBJ / glTF / STL) to show in the model | P3 | M |

### B. Materials and hardware catalogs (the database from `konkurenty-i-baza.md`)
| # | Work | Pri | Size |
|---|---|---|---|
| B1 | Sheet materials catalog: manufacturer, decor, thickness, sheet size, grain direction (Egger, Kronospan, Lamarty…) | P1 | M |
| B2 | Edge band catalog: thickness, width, colour match to the decor | P1 | S |
| B3 | Hardware catalog with articles: Blum, Hettich, GTV, Boyard… (hinges, runners, lifts, handles) with their drilling rules | P1 | L |
| B4 | Import of supplier price lists (Excel/CSV) | P2 | M |
| B5 | Storage on the computer (IndexedDB plus a file on disk), about 300 MB, as planned in the competitor study | P1 | M |
| B6 | Textures from real decor photos (now generated), optional | P3 | M |

### C. Production: cutting, edging, drilling
| # | Work | Pri | Size |
|---|---|---|---|
| C1 | Guillotine cutting maps for panel saws (current maps are fine for CNC nesting but not for a saw) | P1 | M |
| C2 | Grain direction respected in cutting; pattern matching on fronts | P1 | S |
| C3 | Offcut stock: save offcuts, use them in the next order | P2 | M |
| C4 | Edge banding allowances (pre-milling, overhang) and «oversize then trim» | P1 | S |
| C5 | Programs for the saw (e.g. Holzma/HOMAG, Giben, or plain CSV for OptiCut/Cutting) | P2 | M |
| C6 | Drilling templates editable by the user, per hardware article | P2 | M |

### D. CNC (Basis-ЧПУ) — the second biggest gap
| # | Work | Pri | Size |
|---|---|---|---|
| D1 | Machine and tool settings (bed size, drills, cutters, zero point) | P1 | M |
| D2 | Export for the owner's own machine first: Biesse (`.bpp`/`.cix`), HOMAG woodWOP (`.mpr`), SCM (`.xxl`), or G-code | P1 | L per format |
| D3 | CNC nesting with toolpaths (contours, lead-ins, small parts last, tabs) | P2 | L |
| D4 | Check of programs before sending: simulation or preview of toolpaths | P2 | M |

### E. Documents
| # | Work | Pri | Size |
|---|---|---|---|
| E1 | ЕСКД drawings of the assembly (views, sections, auto dimensions, title block) — now we have part drawings only | P1 | L |
| E2 | Specification (спецификация) and lists in PDF and Excel, nicely printed | P1 | M |
| E3 | Packing (упаковка): which parts go in which package, package labels | P2 | M |
| E4 | Assembly instructions for installers (we have the base: assembly diagram plus steps) | P2 | S |

### F. Cost (later, owner's decision — prices off for now)
| # | Work | Pri | Size |
|---|---|---|---|
| F1 | Prices on materials, edge and hardware (from B4), labour per operation, mark-ups | P2 | M |
| F2 | Quote / commercial offer PDF | P2 | S |

### G. Orders and the workshop (small ERP)
| # | Work | Pri | Size |
|---|---|---|---|
| G1 | Projects library: many orders saved on the computer, search, copy an old order | P1 | M |
| G2 | Order statuses and barcode scanning (cut → edged → drilled → packed) — the label barcodes are ready for this | P2 | M |
| G3 | Sheet and hardware stock (what's in the warehouse, what to buy) | P3 | L |

### H. Interior, rooms and sales (later — app is not for customers yet)
| # | Work | Pri | Size |
|---|---|---|---|
| H1 | Rooms of any shape (L-shaped, slanted walls, columns, niches) | P2 | M |
| H2 | Realistic pictures (better light, shadows, materials; render to image) | P3 | L |
| H3 | Simple mode for a shop or customer (like Basis-Салон) | P3 | L |

### I. Exchange with other programs
| # | Work | Pri | Size |
|---|---|---|---|
| I1 | Basis `.b3d`: test on many real files, keep hardware and profiles (now partly kept aside) | P1 | M |
| I2 | DXF import (draw a panel shape in CAD, bring it in) | P2 | M |
| I3 | Export OBJ / glTF / STEP for other 3D programs | P3 | S–M |
| I4 | Import from PRO100 / K3 / Viyar if the owner's partners use them | P3 | M each |

### J. Platform and reliability
| # | Work | Pri | Size |
|---|---|---|---|
| J1 | Desktop app (Tauri or Electron): normal files and folders, sending programs to the CNC folder, no browser limits | P1 | M |
| J2 | Speed on big projects (a full kitchen plus wardrobes: thousands of parts) | P1 | M |
| J3 | Auto-save, backups, undo that never loses work | P1 | S |
| J4 | Real-order testing: rebuild 5–10 of the owner's past Basis orders and compare parts, holes and sheets | P1 | M |
| J5 | Help: short videos or step guides in the app | P2 | M |

## 4. Suggested order

1. **Stage 1 — "a real order goes through" (P1, about 2–3 months).** J4 (compare with real Basis orders) runs alongside everything. Then:
   - **First:** B5 + B1 + B2 (materials database), A4 + A6 (blocks, copy/mirror/snap), C1 + C2 + C4 (saw maps, grain, edging), G1 (projects library), J3.
   - **Then:** A1 + A2 (panel shapes and machining), D1 + D2 for the owner's CNC machine only, E1 + E2 (drawings and specification), B3 (hardware of the brands the owner uses), J1 + J2.
2. **Stage 2 — "competitive" (P2, about 3 more months).** Parametric formulas, panels at angles, CNC nesting, packing, offcut stock, prices and quotes, order tracking by barcode, rooms of any shape, DXF import.
3. **Stage 3 — "beyond Basis" (P3).** Realistic render, mode for shops and customers, warehouse, other formats, AI helpers (sketch → model already started).

Where we can be better than Basis from the start: it runs anywhere with no installation, it's simple by default (plain words, checks with one-click fixes), it works on a phone, and it opens Basis files, so switching is easy.

## 5. What I need from the owner

- **CNC and saw.** Which machines (brand and model) and which program formats they accept. Sample programs from Basis are ideal (with company data removed).
- **Sample orders.** 3–5 past orders: `.b3d` plus what Basis produced (cut list, drilling, CNC files). These stay on the owner's computer and are never put in the project.
- **Suppliers.** The materials and hardware brands actually used, ideally the suppliers' price lists in Excel.
- **Drawing standard.** What drawings and documents the workshop and installers really use (a photo of a typical set is enough).
- **Order of work.** Which of the P1 items hurts most today, so we start there.
