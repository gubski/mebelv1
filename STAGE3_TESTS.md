# Stage 3: proposed end tests with exact numbers

**Status: proposal, nothing here is built yet.** Stage 3 starts after the owner agrees with this list. It is complete only when every agreed test passes in the running app.

Numbers marked **typical** are common shop practice, not manufacturer data. They can be changed in the workshop standard.

## Batch 1. Kitchens and rows

| Test | What it must give |
|---|---|
| **Fill a wall** 3620 long with base cabinets of 600 (ROM-5) | 6 × 600 = 3600, one filler strip of **20**. With "equal widths": 3620 ÷ 6 = **603.3** each, no filler. |
| **Automatic kitchen** on a wall of 3600: sink, dishwasher, hob, drawers (KIT-10) | All widths add up to **3600**. The dishwasher stands next to the sink, the hob has at least **300** of worktop on each side, the room check shows **0** notes. Every module can be edited afterwards. One undo removes the whole layout. |
| **Size series** from one base cabinet: 400, 500, 600, 800 (CFG-16) | **4** products. Adjustable shelf = width − 36 − 2: **362, 462, 562, 762**. |
| **Bathroom unit** with a siphon cut-out 240 wide in a drawer bottom 744 wide (KIT-8) | Cut-out in the middle, **252** left on each side, and it is in the DXF file. |
| **Corner doors** (FIL-6) | Two leaves of a corner cabinet open together and hit nothing. The hinge list names the right hinge type or says that it must be chosen by hand. |

## Batch 2. Shapes and milling

| Test | What it must give |
|---|---|
| **Slatted panel** 1200 wide, slat 30, gap 15 (PNL-16) | **27** slats: 27 × 30 + 26 × 15 = 1200. With 20 slats typed instead: gap (1200 − 600) ÷ 19 = **31.6**. |
| **Bent panel**, outer radius 300, 90°, 18 thick (PNL-11) | Length: outer **471.2**, middle **457.1**, inner **443.0**. |
| **Angled hole** Ø8 at 30° through 18 mm (DRL-9) | Drill travel 18 ÷ cos 30° = **20.8**. Shown in 3D and on the drawing. |
| **Milled handle and own outline** to a depth of 10 (DRL-15, DRL-16) | The remaining thickness of an 18 mm front is **8**. The app warns when less than 6 (typical) remains. |
| **LED channel** in a 900 shelf, strip 14.4 W per metre (typical) (DRL-17, HRD-16) | Power 0.9 × 14.4 = **13 W**, with a 20 % reserve 15.6 W, so a **20 W** driver goes into the hardware list. |
| **Copy along a curve**, solids add / subtract / intersect, turned legs (EDT-9, PNL-14, PNL-15) | Equal steps along the line. The volume after a subtraction equals the difference to 1 %. |

## Batch 3. Workshop and machines

| Test | What it must give |
|---|---|
| **Offcut stock** (OUT-9) | Project 1 leaves 1200 × 600. Project 2 has one part 1100 × 500: it is cut from that offcut, **0** new sheets, and the offcut leaves the stock. |
| **Nesting of curved parts** (OUT-10): two L-shaped parts 1000 × 1000 with arms of 400, cutter 8 | They take **1408 × 1000** together, not 2008 × 1000. |
| **Tool path preview** (OUT-12): rectangle 600 × 400, cutter 8 | Path length 2 × (600 + 400) + 2π × 4 = **2025**. The part stays 600 × 400. |
| **CNC export** for a chosen machine (OUT-11) | A file for your machine. **Needs its make and model from you.** |
| **Edge banding order** (MAT-12), **packing plan** (OUT-17) | Every edge appears once. No box is above the set limit, and the boxes add up to the weight of the product. |

## Batch 4. Rooms and presentation

| Test | What it must give |
|---|---|
| **Trace a floor plan** from a picture (ROM-8) | A known wall of 4000 marked as 1000 pixels: a wall of 250 pixels becomes **1000**. Works without AI. |
| **Walk mode** (CAM-12) | Eye height 1600. You cannot walk through walls or furniture. |
| **360° panorama** (ROM-12) | A picture with sides 2 : 1, for example 4096 × 2048, that joins at its edges. |
| **Lamps in the room** (ROM-10), larger decor library in the browser too (ROM-7) | A placed lamp changes the 3D view and the photo render. |
| **Comments on parts** (PRJ-8), **own toolbar** (PRJ-13) | A comment stays with its part after a size change and a restart. |

## Decisions needed first

| Feature | Why |
|---|---|
| View-only web link, several people in one project, roles (PRJ-7, PRJ-9, PRJ-10) | They need a server and accounts, which cost money every month. |
| AR at real size, room scan with a phone (CAM-13, ROM-9) | They need a phone app. A scan needs an iPhone or iPad with LiDAR. |
| Scripts and plug-ins (TPL-10) | Someone else's code would run inside the app, so the safety rules must be agreed first. |
| Drawing drafts from text or photo (TPL-9) | Already works with your own AI key. The test would use your key and cost a few cents. |
