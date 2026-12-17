Мебель 3D → Blender
===================

В этой папке: scene.glb (изделие или помещение, камера и движение), job.json (размер кадра, качество, свет), render.py (сценарий).

1. Установите Blender (бесплатно): https://www.blender.org/download/ — версия 4.2 или новее.
2. Распакуйте архив в любую папку.
3. Откройте командную строку (Терминал на Mac) в этой папке и выполните:

   Mac:      /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P render.py
   Windows:  "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" -b --factory-startup -P render.py
             (номер версии в пути — как у вас)

4. Готовое видео появится в этой же папке (файл .mp4). Ход работы виден по строкам «MEBEL FRAME 12 660».

Проще: в настольной программе «Мебель 3D» Blender запускается сам — кнопка «Снять в Blender».


Mebel 3D → Blender (English)
============================

This folder holds scene.glb (the piece or room, camera and motion), job.json (frame size, quality, light) and render.py (the script).

1. Install Blender (free): https://www.blender.org/download/ — version 4.2 or newer.
2. Unzip into any folder.
3. Open a terminal in that folder and run:

   Mac:      /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P render.py
   Windows:  "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" -b --factory-startup -P render.py

4. The finished .mp4 appears in the same folder. Progress shows as lines «MEBEL FRAME 12 660».

Easier: the Mebel 3D desktop app starts Blender by itself — the «Record in Blender» button.
