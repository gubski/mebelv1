# Realistic textures and catalog data: where they live

Status: proposal for discussion (December 2026). Nothing here is built yet. Some questions for the owner are at the end.

## 1. The problem

Today every finish in the app is drawn by code: `src/textures.js` paints wood, oak, concrete, marble and so on onto a canvas. That costs almost nothing in file size, but it will never look like a real Egger or Kronospan board.

Real decors are photographs (scans) of the actual board. A scan comes as a set of images that three.js uses together (a "PBR set"):

| Map | What it does | Needed? |
|---|---|---|
| Colour (albedo) | the picture of the decor | always |
| Normal | fine relief: wood pores, the "ST" texture of the surface | for good realism |
| Roughness | where the board is matte and where it shines | for gloss and pore effects |
| Thumbnail | small square for the picker | always |

Rough sizes per decor (WebP or JPEG):

| Resolution | One decor, full set | 300 decors | 1000 decors |
|---|---|---|---|
| 512 px (thumbnail / far away) | ~0.15 MB | ~45 MB | ~150 MB |
| 1K (normal work) | ~0.6 MB | ~180 MB | ~600 MB |
| 2K (close-ups, client images) | ~2.5 MB | ~750 MB | ~2.5 GB |
| 4K (print quality) | ~10 MB | ~3 GB | ~10 GB |

The whole app file is 2.5 MB today. Even ten decors at 2K would double it, so the textures **cannot live inside the app**, as you said. The same goes for future catalogs (hardware with article numbers, edges, prices): they change often and belong to suppliers, so they should be data the app loads, not code.

## 2. The idea in one picture

```
 ┌─────────────── app (mebel.html, stays small, works offline) ───────────────┐
 │ project saves only the decor ID:  "egger:H1145_ST10"                       │
 │ textures.js asks: "give me maps for egger:H1145_ST10 at 1K"                │
 │        │                                                                    │
 │        ▼                                                                    │
 │  1. browser cache (IndexedDB / Cache Storage)  ── found → use it           │
 │  2. texture pack loaded from disk (.zip / folder) ── found → copy to cache │
 │  3. online texture store (CDN), if allowed      ── found → copy to cache   │
 │  4. nothing found → today's drawn texture + the decor's colour (fallback)  │
 └─────────────────────────────────────────────────────────────────────────────┘
```

Key rules:

- **The project file stores only IDs.** A saved project is still a few KB. Anyone who opens it gets the real look if they have the pack. Without it they still see a sensible colour, never an empty grey.
- **Downloaded once, works offline afterwards.** Everything fetched is kept in the browser cache, so the app keeps its "works without internet" promise once a decor has been seen.
- **File names are content hashes** (for example `a3f9…c1.webp`). A file never changes under its name, so caches never go stale and a CDN can cache it forever. A new scan of the same decor gets a new hash, and the catalog points to it.

## 3. The catalog record (one decor)

A small JSON entry. The whole catalog index for 1000 decors is roughly 300 KB:

```json
{
  "id": "egger:H1145_ST10",
  "supplier": "Egger",
  "article": "H1145 ST10",
  "name": "Дуб Бардолино натуральный",
  "kind": "wood",
  "color": "#b08a5e",
  "repeat_mm": [2800, 2070],
  "grain": "long",
  "gloss": 0.25,
  "thickness_mm": [16, 18, 25],
  "edge_match": ["rehau:..."],
  "maps": {
    "thumb":  "a3f9c1.webp",
    "1k":   { "color": "7be2.webp", "normal": "91aa.webp", "rough": "0c4d.webp" },
    "2k":   { "color": "...",       "normal": "...",       "rough": "..." }
  },
  "license": "Egger designer download, internal use"
}
```

- `repeat_mm` is the real size of the scanned piece. The app maps it in millimetres, so the grain on a 600 mm door is true to size.
- `grain` gives the grain direction, so wood runs along the long side unless the part says otherwise. This also feeds the cut map later, because grain-locked parts cannot be rotated.
- `color` is the fallback and is also used for the cheap live preview.

Hardware, edge and sheet catalogs follow the same pattern: ID + article + data + optional 3D model / picture by hash.

## 4. Where the files physically sit: options

| Option | How it works | Plus | Minus |
|---|---|---|---|
| **A. Pack file on disk** | A `.zip` "texture pack" (e.g. `Egger-2026-1K.zip`) is dragged into the app or picked with «Загрузить пакет». The app copies it into the browser cache. | No cloud, no accounts, fits today's "no cloud" rule. Works in the workshop without internet. | Every computer has to load the pack; updates are sent by hand. |
| **B. Shared folder** | The app reads a folder on a disk or network share (File System Access API, Chrome/Edge only). | One copy for the whole office; update by replacing files. | Chrome/Edge only; asks for folder permission each session. |
| **C. Online store (CDN)** | Files sit in object storage (Yandex Object Storage, Cloudflare R2, S3) behind a CDN. The app downloads what a project needs and caches it. | Nothing to install. A new decor appears for everyone at once. Only used decors are downloaded. | Needs internet the first time. Monthly cost (small: about 10 GB storage plus traffic, roughly 1–10 USD/month at this scale). Changes the "no cloud" decision. |
| **D. Desktop app** | Wrap the app (Tauri/Electron) with a local texture folder. | Unlimited local storage, fastest. | A second product to build and update; we lose "one HTML file". |

**Recommendation: A now, C later, using the same format.** The catalog format and the cache are identical for both, so the pack from option A is literally the same files that will later be uploaded to the CDN. B can be added cheaply later as "read pack from folder". D is not worth it now.

## 5. Image format

- **Start with WebP** (or JPEG): every browser reads it, and it is easy to produce.
- **Later, KTX2 (Basis Universal):** a GPU-compressed format. It uses about 4–6× less video memory, which matters in a kitchen with 20 decors, and loads faster. three.js supports it via `KTX2Loader`. The decoder (~0.5 MB) would be embedded in the app. We switch when we hit memory limits, without changing the catalog, because only the map entries change.
- **Levels of detail:** the picker uses `thumb`, the live 3D uses `1k`, and a "client photo" or close-up uses `2k`/`4k`. Only the level actually shown is downloaded.

## 6. What gets built, in order

1. **Texture provider in the app (no cloud needed).**
   - `textures.js` gets `decorMaps(id, level)`: cache → loaded pack → fallback to today's drawn texture.
   - Finishes accept a catalog ID next to today's `base|texture` value, so old projects keep working.
   - The «Цвет» picker gets a «Каталог» group with search by article and name.
   - Also: «Загрузить пакет текстур (.zip)» and a list of loaded packs with their sizes and a delete button.
2. **Pack builder script** (`scripts/pack.mjs`, runs on our computer): takes a folder of supplier scans plus a CSV of articles and names. It makes 512/1K/2K WebP files, hashes them, writes `catalog.json` and zips the pack. It also checks for missing maps and wrong sizes.
3. **Realistic material use:** normal and roughness maps go into the materials that already exist in realistic mode, with true-scale UVs in mm and grain direction per part.
4. **Online store (option C)**, once you say yes: upload the same pack to object storage. The app gets a setting «Онлайн-каталог: вкл/выкл» and downloads by hash.
5. **KTX2**, when memory or speed requires it.

Step 1 and part of step 3 can be done right away with two or three test decors made by us. Real scans are needed before the result looks right.

## 7. Where to get real scans

- Board makers publish decor files for designers: Egger, Kronospan, Kastamonu, Lamarty, Swiss Krono, Cleaf, Fundermax. Usually a colour image, sometimes with normal or gloss maps. These are on the list in `data-to-collect.docx`.
- **Read each licence.** Many say "for visualisation of our products only", which fits us. Some forbid redistribution, which matters for option C (public CDN). The `license` field above exists to keep track of this.
- If a maker gives only a flat photo, the normal and roughness maps can be generated from it (a pack-builder step). This is good enough for pores and gloss, but not as good as a real scan.

## 8. Questions for the owner

1. **Cloud for textures:** is a read-only online texture store OK? It holds no customer data, only decor pictures. This would relax the current "no cloud services" rule for this one purpose. If yes, which host: Yandex Cloud (Russia) or Cloudflare R2 / another?
2. **Offline in the workshop:** must the app work on computers with no internet at all? If yes, packs on disk (option A) stay permanent, not just a first step.
3. **Which suppliers first?** Name the 2–3 board makers you use most, so the first pack is useful.
4. **Quality target:** is 1K enough for daily work, with 2K only for client pictures? This decides how big packs are.
5. **Licences:** who will check that each maker's terms allow us to use and (for option C) host their scans?
