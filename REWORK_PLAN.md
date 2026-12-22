# Rework plan

Based on `constructor-specification.md` and `furniture-app-rework-prompt.md`. Status: 22 December 2026.

## In short

- The constructor stays the core. Its base is new: levels, inheritance, exceptions, locks, sources, change summary.
- The first part of Stage 2 is built: workshop standards, presets, copying of settings, variants.
- The online part does not exist yet. It needs your decisions about accounts, hosting and money (see "Questions").
- The rework file asks for a plan and your approval before new code. You asked to start Stage 2, so constructor work goes on. Nothing online, paid or hard to undo starts before you answer.

## What was saved

The version before the rework is commit `c10b262` in this repository. A named tag could not be pushed because GitHub refused it from this session. Old projects open in the new version: missing fields are added on opening.

## Audit: what we keep, change or replace

| Part | Now | Decision |
|---|---|---|
| Parametric model and construction rules | Plain JavaScript modules without a screen, covered by tests | Keep and extend |
| 3D view | three.js | Keep |
| Constructor screen | New: path, tree, properties of the selected level | Keep, extend to set and project |
| Production: cutting, drilling, drawings, prices | Works | Keep; add custom outlines and joint editor |
| Room | Modules along walls | Change: the room becomes the "project" level, a kitchen run becomes a "set" |
| Flat | One room at a time, plan by AI | Replace: several rooms with shared walls |
| Sketch to 3D | Lines found without AI, or AI with your key | Change: show read and guessed sizes, ask when they conflict |
| AI | Your own key in the app; edits one product; cannot edit rooms | Change: one assistant everywhere, over the same commands as the buttons |
| Saving | Files, browser storage, shared Google Drive folder | Add online projects, keep local files |
| 3D library | 112 own products; a free pack with 60 models and 119 materials (desktop app) | Extend |

## Architecture

```
            buttons   shortcuts   text commands   AI
                 \        |            |         /
                  one set of checked commands (one undo step each)
                                |
                        PROJECT MODEL
     project → set → product → section → opening → drawer/door → part → edge, hole
                                |
        sizes → construction rules → joints and hardware → holes → checks
                                |
   3D   ·   drawings   ·   parts list   ·   cutting   ·   price   ·   room   ·   render
```

- **Inheritance.** A value is looked up from the selected level upwards: own exception, then parent, then product, then workshop standard. "Set" and "project" are added in the kitchen batch.
- **Stored in the project:** only what a person chose, exceptions, locks and where each value came from. Parts and holes are always calculated.
- **Order of recalculation:** sizes, parts, joints, holes, checks, summary. Every change goes once from top to bottom. Size formulas that refer to each other are found and reported, so there is no endless loop. If a step fails, the whole change is cancelled.
- **Old projects:** missing fields get defaults; nothing is recalculated under a newer standard without your consent.

## Workspaces

| Workspace | Shows | Gets from |
|---|---|---|
| Home (Projects) | Recent work, new project | — |
| Constructor | 3D, tree, properties of the selected level | Projects, sketch |
| Room and flat | Plan, walls, furniture | Constructor, plan |
| Library | Materials, templates, blocks, standards | — |
| Production | Cutting, drawings, holes, hardware, price | Constructor, room |
| Presentation | Photo, video, client offer | Constructor, room |

"Designer" from your list is part of the Constructor for now (inside view). Free decorating belongs to the room.

## Outside services

Prices change often, and I have not rechecked them for this plan. I will show current prices before anything is connected.

| Job | Proposal | Fallback |
|---|---|---|
| Assistant, reading sketches and plans | Claude | Lines found without AI, corrected by hand |
| Exact picture | Our own render and Blender (both free) | — |
| Beautiful picture | Gemini image, labelled as a visualisation | Another image service behind the same connector |
| Decor models from a photo | Meshy or Tripo | Free CC0 models |
| Video | Our own video and Blender; Kling or Higgsfield on request | — |
| Accounts, online projects, links | Not chosen: compare a hosted service with our own server | Shared Google Drive folder, as now |

A Google One subscription normally does not include access for other programs. That is a separate key with separate billing, so it has to be checked before we rely on it.

## Stages

| Step | Content | State |
|---|---|---|
| Constructor, Stage 1 | Core, editing, checks | Tests pass. "Set" and "project" levels are open |
| Constructor, Stage 2, batch 1 | Standards, presets, copying settings, variants | Built |
| Batch 2 | Custom outline and joint editor | Built |
| Hardware | Blum part numbers by rules, own catalogues (PDF, Excel, CSV), hardware list to download | Built |
| Batch 3 | Kitchens: set level, corner units, cut-outs, appliances, sloped ceiling | Done |
| Batch 4 | Linked blocks, wizard, doors that hit something, hinges by weight | Built |
| Batch 5 | Drawings with sections, purchase list, version history, export, section cut in 3D | |
| End of Stage 2 | All tests from `STAGE2_TESTS.md` in the running app | |
| Then | One full path: sketch → constructor → room → picture → parts list | |
| Then | Online projects, assistant in rooms, flats | Needs your answers |

## Risks and what is not realistic yet

- **Sketch to 3D.** Neither AI nor a person can restore sizes that are not on the sketch. The app will always ask you to confirm. The required trial with three real examples has not been done: I need your permission to send the photos to an AI service.
- **AI pictures.** An image service can change doors or proportions. The trial with three examples has not been done either; it needs a key.
- **BAZIS.** We read and write `.b3d`, but only checked on the files you gave. Full equality with BAZIS is years of work; we take the most used functions first.
- **CNC.** DXF works. A program for a certain machine needs its exact model and a test cut.
- **Hardware data.** Sizes of Blum and Hettich items are typical values, marked as unverified. They need checking against the manufacturers' tables before real production.
- **App size.** The app is one file of 5.5 MB. Going online will need it split into parts.

## Questions

Already decided: desktop for Mac and Windows, free now and about $30 a month later, Claude as the assistant, cabinet furniture first, Russian and English.

| # | Question | Options | My advice |
|---|---|---|---|
| 1 | What is the link to Belman AI? | — | Until then I compare with BPlanner AI and Flatma |
| 2 | Who comes first? | makers / designers / clients | Makers |
| 3 | What does "online" mean first? | sign in and open from another computer / link for a client / working together | Sign in first, then the client link |
| 4 | Where do online projects live? | hosted service with a free plan / own server | Hosted service; it needs an account in your name |
| 5 | May the app still work without internet? | yes / no | Yes, saving to the cloud when it returns |
| 6 | May I send your kitchen and living-room photos to an AI service for the trial? | yes / no | Yes, only those two |
| 7 | Which machines and cutting program do you use? | — | Needed for CNC files |
| 8 | Which hardware and board suppliers come first? | — | Two brands of hardware and one of board |
| 9 | Rooms or whole flats first? | — | Rooms, then flats |
| 10 | Pictures: exact, beautiful or cheap? | — | Exact first, beautiful on request |
