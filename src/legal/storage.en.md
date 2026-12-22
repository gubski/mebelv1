# Cookie and Local Storage Policy

Version {{VERSION}}, {{DATE}}

## Cookies

«Мебель 3D» **does not use cookies** — neither its own nor third-party ones. It has no advertising, visitor counters, analytics or tracking.

## What the Program keeps on your device

To work, the Program keeps data on your device. All of it is **needed for the Program to work** or keeps your settings; none of it is used for tracking or sent to us.

| What | Where | Why |
|---|---|---|
| Projects | «…mebel.json» files in the projects folder; in a browser — IndexedDB "mebel3d-proj" | your furniture and rooms |
| Library | the library folder; in a browser — IndexedDB "mebel3d-lib" | colours, textures, your own templates, workshop standards, presets and the hardware catalogues you load |
| Undo history | IndexedDB "mebel3d-hist" | the last 60 steps of the open furniture and room, so undo survives a restart or a crash |
| Version history | the ".versions" folder inside the projects folder; in a browser, IndexedDB "mebel3d-ver" | earlier versions of your projects, to compare or go back; if the projects folder is in your cloud, the versions sync with it |
| Texture cache | IndexedDB "mebel3d-tex" | not drawing textures again, faster start |
| Bazis data | IndexedDB, program memory | returning a .b3d file without losses |
| Settings | localStorage (keys "mebel3d.*") | language, theme, units, large buttons, mode, panels, last room, last copied settings, favourites and your own variants of 3D library models, consent record |
| Window and folders | the desktop version's data folder | window size, chosen folders, export log |
| AI assistant key | the data folder (encrypted by the system); in a browser — localStorage | only if you turned the AI assistant on |

## Consent

Because this storage is needed for the Program to work, no separate consent is required for it; on first start the Program tells you about it and asks you to accept the terms. Sending data to the AI assistant is turned on only by you, separately.

## How to delete

- texture cache and Bazis data — "Settings → Program memory";
- projects and the library — on "Home", in "Settings" or in the folders themselves;
- versions — in the "Version history" window; deleting a project also deletes its versions;
- everything — by removing the Program and its folders, and in a browser by clearing the site data.
