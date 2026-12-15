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
  proj: { root: call('proj:root'), list: call('proj:list'), read: call('proj:read'), write: call('proj:write'), remove: call('proj:remove'), open: call('proj:open') },
  exp: { list: call('exp:list'), show: call('exp:show'), open: call('exp:open'), forget: call('exp:forget') },
  data: { root: call('app:data'), open: call('app:openData') },
});
