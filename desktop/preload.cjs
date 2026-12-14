// Мост между окном и компьютером: сообщает приложению, что оно настольное, и даёт доступ
// к папке библиотеки (только к ней — читать, создавать записи, удалять в Корзину).
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  isDesktop: true,
  lib: {
    root: call('lib:root'), list: call('lib:list'), read: call('lib:read'), create: call('lib:create'),
    save: call('lib:save'), adopt: call('lib:adopt'), remove: call('lib:remove'), open: call('lib:open'), choose: call('lib:choose'),
  },
});
