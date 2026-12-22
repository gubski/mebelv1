// Мост между окном и компьютером: сообщает приложению, что оно настольное, и даёт доступ
// к папке библиотеки (только к ней — читать, создавать записи, удалять в Корзину) и к папке проектов.
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  isDesktop: true,
  setLang: call('app:lang'),
  lib: {
    root: call('lib:root'), list: call('lib:list'), read: call('lib:read'), create: call('lib:create'),
    save: call('lib:save'), adopt: call('lib:adopt'), remove: call('lib:remove'), open: call('lib:open'), choose: call('lib:choose'),
  },
  // «Мои файлы»: проекты в папке Документы/Мебель 3D/Проекты и журнал выгрузок
  proj: { root: call('proj:root'), list: call('proj:list'), read: call('proj:read'), write: call('proj:write'), remove: call('proj:remove'), open: call('proj:open'),
    device: call('proj:device'), here: call('proj:here'), leave: call('proj:leave') },
  // прежние версии проектов: Проекты/.versions/<номер проекта>/
  ver: { list: call('ver:list'), read: call('ver:read'), write: call('ver:write'), remove: call('ver:remove'), drop: call('ver:drop') },
  // синхронизация: папка «Мебель 3D» в Google Диске; onChanged — файлы в папке изменились (пришли с другого компьютера)
  sync: { info: call('sync:info'), move: call('sync:move'), choose: call('sync:choose'),
    onChanged: (fn) => { const h = (e, what) => fn(what); ipcRenderer.on('fs:changed', h); return () => ipcRenderer.removeListener('fs:changed', h); } },
  exp: { list: call('exp:list'), show: call('exp:show'), open: call('exp:open'), forget: call('exp:forget') },
  data: { root: call('app:data'), open: call('app:openData') },
  // ключ ИИ-помощника: хранится зашифрованным системой в служебной папке
  ai: { get: call('ai:get'), set: call('ai:set'), clear: call('ai:clear'), safe: call('ai:safe') },
  // пакеты моделей и материалов (файлы — по адресам masset://…)
  assets: { packs: call('assets:packs'), folder: call('assets:folder') },
  // видео через Blender: найти, выбрать вручную, отрисовать (ход — в onProgress), остановить, показать файл
  blender: { find: call('blender:find'), choose: call('blender:choose'), render: call('blender:render'), cancel: call('blender:cancel'), show: call('blender:show'),
    onProgress: (fn) => { const h = (e, p) => fn(p); ipcRenderer.on('blender:progress', h); return () => ipcRenderer.removeListener('blender:progress', h); } },
});
