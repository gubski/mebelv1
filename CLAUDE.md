# mebelv1: notes for Claude

Browser app (Russian UI) that turns a furniture description into a 3D model, specs and cutting list by rules.
Owner is not a programmer: explain changes plainly, keep the app working offline as one file.

- Units: mm. Axes: x left→right, y up, z from back (0) to front (D).
- `src/model.js` cabinet description (sections left→right, compartments bottom→top), defaults, example 30605977.
- `src/layout.js` stretch/fixed solver; `linked` mode keeps overall size.
- `src/rules.js` all construction rules (parts, hardware, warnings). New rules go here, with a test in `test/`.
- Build: `npm run build` → `dist/mebel.html` (single file, three.js bundled, no network). Commit the rebuilt dist.
- Test: `npm test`. Run both before every commit.
- No cloud services in the app for now (owner's decision). Basis (Базис-Мебельщик) export is planned once its format is known.
- Sample drawing: assembly drawing 30605977.000_СБ, wardrobe 1800×2694×570, 4 doors, 6 drawers.
