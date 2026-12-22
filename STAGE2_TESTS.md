# Stage 2: end tests with exact numbers

These tests are run in the running app at the end of Stage 2. Stage 2 is complete only when all of them pass.

**Final run (22 December 2026):** all 11 tests were run in the running app, by clicking and typing in it, and all of them pass. Details that were found and fixed on the way: hinges under a sloped ceiling were counted for the uncut door and gave a false warning; a click on an outline point without moving it added an empty undo step.

**Status:** `passes` = already works in the app, `to build` = the feature is not there yet, the number is what it must give.
Numbers marked **typical** are common shop practice, not manufacturer data. They can be changed in the workshop standard.

## 1. Two workshop standards on one product — passes

Wardrobe 2000 × 2400 × 600, two sections, one divider in the middle.

| Check | Standard A | Standard B |
|---|---|---|
| Board, joint, front edge band, back | 18 mm, confirmat, 1 mm, nailed on | 16 mm, cam and dowel, 2 mm, in a groove |
| Inner width without the divider | 2000 − 36 = **1964** | 2000 − 32 = **1968** |
| Each section | (1964 − 18) ÷ 2 = **973** | (1968 − 16) ÷ 2 = **976** |
| Adjustable shelf, 1 mm gap each side | **971** | **974** |
| Cut depth of a 500 mm shelf | 500 − 1 = **499** | 500 − 2 = **498** |
| Front row of shelf-pin holes | **37** from the front edge of the side | **37** |

- The comparison window shows both results and does not change the product.
- Standard B is saved again with a plinth of 120 instead of 100. The product stays at **100** and shows "version 1, a newer version exists". After "Update" it is **120**.
- A plinth of 70 typed by hand stays **70** when a standard is applied, and the app says so.

## 2. Sliding wardrobe — passes

Doors overlap by 30 mm. Door width = (width + 30 × (doors − 1)) ÷ doors.

| Wardrobe width | Doors | Door width |
|---|---|---|
| 2000 | 2 | (2000 + 30) ÷ 2 = **1015** |
| 2000 | 3 | (2000 + 60) ÷ 3 = **686.7** |
| 2600 | 3 | (2600 + 60) ÷ 3 = **886.7** |

- A drawer that stands behind the place where two doors overlap cannot come out fully. The app names the drawer and offers to move it.

## 3. L-shaped kitchen with one worktop — passes

Back wall 3000: corner 900, sink 800, dishwasher 600, drawers 700. Left wall 2000: corner 900, oven 600, base unit 500.

| Check | Expected |
|---|---|
| Back row | 900 + 800 + 600 + 700 = **3000** |
| Left row | 900 + 600 + 500 = **2000** |
| Height of all bodies with 100 mm legs | 850 − 38 = **812** |
| Worktop pieces with a straight joint in the corner | **3000 × 600** and 2000 − 600 = **1400 × 600** |
| Worktop area before cut-outs | 1.80 + 0.84 = **2.64 m²** |
| Cut-out 560 × 490 for the sink | a real hole in the part, on the drawing and in the DXF, centred at 900 + 400 = **1300** from the left end |
| Bodies that overlap in the corner | **0** |
| Upper line of all fronts | one height for the whole run |

- The corner unit is a real L-shaped body, and can be switched to diagonal or blind.
- The oven unit has no back behind the oven and has a gap for air. The gap comes from the workshop standard until a real oven model is chosen.
- Making the sink unit 700 wide leaves a gap of **100**, and the app offers to close it.

## 4. A panel with its own outline — passes

Panel 800 × 600 in the part editor. One corner has a rectangular notch 100 × 50, the opposite corner is rounded with radius 150.

| Check | Expected |
|---|---|
| Area | 480 000 − 5 000 − 22 500 × (1 − π ÷ 4) = **470 171.46 mm²** |
| Edge length | 2800 − 300 + π × 150 ÷ 2 = **2735.62 mm** |
| Edge band on all sides | 2.74 m, before the reserve |

- Each point can be dragged or typed. The same outline appears in 3D, on the drawing, in the DXF and after saving and reopening.
- A hole that ends up outside the outline is reported.

## 5. Joint editor — passes

A joint 600 mm long, 50 mm from each end.

| Largest step | Fasteners | Positions |
|---|---|---|
| 500 | **2** | 50, 550 |
| 250 | **3** | 50, 300, 550 |
| 160 | **5** | 50, 175, 300, 425, 550 |

- The change can be applied to one joint, to all alike or to the whole product, with the number of joints shown first.
- Holes in both parts, the hardware list and the price follow.

## 6. Hinges by height and weight — passes

Door 1500 × 600 × 18, density 750 kg/m³: 1.5 × 0.6 × 0.018 × 750 = **12.15 kg**.

- By height, 3 hinges are enough. By weight (typical: up to 6 kg 2, up to 12 kg 3, up to 17 kg 4, up to 22 kg 5) it needs **4**. The app takes the larger number and says why.

## 7. Linked block — passes

A block with 3 drawers is placed in 4 openings: **12** drawers.

- Change the block to 4 drawers: **16** drawers everywhere.
- Detach one copy, then return the block to 3 drawers: 3 × 3 + 4 = **13** drawers.
- The author opens only the front colour for changes. Every other field of a copy is closed.

## 8. Variants and copied settings — passes

- Two variants of one product, 18 mm and 16 mm. Opening one and then the other loses nothing. The comparison shows different weight and price, but the same size.
- Settings of section 1 are pasted into section 2 without its width. The width of section 2 does not change. The app shows the number of changed parts first. One undo returns everything.

## 9. Sloped ceiling — passes

Cabinet 1000 wide, 2400 high on the left and 1800 on the right, 18 mm board.

- Angle of the top: arctan(600 ÷ 1000) = **30.96°**. Length along the slope: √(1000² + 600²) = **1166.19 mm**.

## 10. Doors and drawers that hit something — passes

- A 600 mm wide door in a corner opens into a cabinet that stands 400 mm away. The app names both parts and offers to hinge the door on the other side or add a filler strip.

## 11. Nothing is lost, nothing is slow — passes

- Nine different changes in one project (width, section width, linked block, drawers, board thickness, a second variant, slope, front style, a typed command), undo everything, redo everything, reload, save to a file and open it. The model is identical every time.
- 200 parts and 2,000 holes: a size change must take less than **0.5 s**, selection less than **0.05 s**. Measured on a computer without a graphics card with 316 parts and 2,550 holes: 0.27–0.46 s and 0.02–0.04 s.
