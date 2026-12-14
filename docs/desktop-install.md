# How to install and open «Мебель 3D» (desktop version)

The program is not on a website. You download an installer once and install it on your computer, like any other program. After that it works without internet.

---

## Step 1. Download the installer

1. Open https://github.com/gubski/mebelv1/actions in your browser and **sign in to GitHub** (top right, «Sign in»). GitHub only lets signed-in people download build files.
2. In the list on the left, click **«Desktop app»**.
3. Click the **top run in the list** (the newest one). It must have a **green tick ✓**. A yellow circle means it is still building: wait a few minutes and refresh the page. A red cross means the build failed: tell Claude.
4. Scroll to the bottom of the page, to the **«Artifacts»** section.
5. Click the file for your computer:
   - **Windows:** `Mebel3D-Windows` (about 80 MB)
   - **Mac:** `Mebel3D-macOS`
   - **Linux:** `Mebel3D-Linux`
6. A **.zip** file downloads (usually into the «Downloads» / «Загрузки» folder).

## Step 2. Unpack the zip

- **Windows:** right-click the zip → **«Extract All…» / «Извлечь все…»** → «Extract». Inside is a file like `Mebel3D-0.1.0-win-x64.exe`.
- **Mac:** double-click the zip. A file like `Mebel3D-0.1.0-mac-universal.dmg` appears next to it.

---

## Step 3 (Windows). Install

1. Double-click `Mebel3D-0.1.0-win-x64.exe`.
2. A blue window **«Windows protected your PC» / «Система Windows защитила ваш компьютер»** may appear. This happens because the program is not yet signed with a paid certificate; it does not mean a virus.
   → Click **«More info» / «Подробнее»** → then the **«Run anyway» / «Выполнить в любом случае»** button.
3. The installer opens in Russian:
   1. choose **«Только для меня»** (just for me) → «Далее»;
   2. leave the folder as suggested → **«Установить»**;
   3. wait for it to finish → **«Готово»**. The program starts.
4. From now on, open it with the **«Мебель 3D» icon on the desktop** or from the **Start menu** (type «Мебель»).

If the browser (Edge/Chrome) itself says the file "is not commonly downloaded": click «…» next to the download → **«Keep» / «Сохранить»** → «Keep anyway».

## Step 3 (Mac). Install

1. Double-click the `.dmg` file. A window opens with the app icon.
2. **Drag the «Мебель 3D» icon into the «Applications» folder** shown in the same window.
3. Open **Applications** (Finder → Программы) and double-click **«Мебель 3D»**.
4. The Mac will say it **cannot check the developer**, because the program is unsigned. Click «Done» / «OK», then:
   - open  → **System Settings → Privacy & Security** («Конфиденциальность и безопасность»);
   - scroll down: there is a line about «Мебель 3D» was blocked → click **«Open Anyway» / «Всё равно открыть»** → enter your Mac password → **«Open»**.
5. This is needed only the first time. After that it opens normally (you can keep it in the Dock: right-click the icon in the Dock → Options → Keep in Dock).

**If the Mac says the app "is damaged and can't be opened":** open the **Terminal** app (Applications → Utilities → Terminal), paste this line and press Enter:

```bash
xattr -cr "/Applications/Мебель 3D.app"
```

Then open the program again. (This removes the "downloaded from the internet" mark; nothing else changes.)

## Step 3 (Linux)

Right-click the `.AppImage` → Properties → Permissions → tick «Allow executing as a program». Then double-click it.

---

## Using it

- **Your work is saved automatically** on this computer between launches.
- **Exports** (cut map, DXF, CSV, project file…) open a normal «Сохранить как» window. By default they go to **Documents → «Мебель 3D»**. Menu **Файл → Папка с сохранёнными файлами** opens that folder.
- **Open a saved project:** menu **Файл → Открыть проект…** (or Ctrl+O, ⌘O on Mac).
- **Text too small or too big:** menu **Вид → Крупнее / Мельче / Обычный размер**.
- **Something looks frozen:** menu **Вид → Перезапустить страницу**. Your work is kept.

## Updating to a new version

When the program is changed, GitHub builds a new installer automatically. Repeat steps 1–3. On Windows, just install over the old one; on Mac, drag it into Applications and choose «Replace». Your saved work stays.

## Removing

- **Windows:** Settings → Apps → «Мебель 3D» → Uninstall.
- **Mac:** drag «Мебель 3D» from Applications to the Trash.
