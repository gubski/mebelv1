// Мост между окном и компьютером. Пока только сообщает приложению, что оно запущено как настольное;
// сюда же потом добавятся папка с пакетами текстур и открытие файлов с диска.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('desktop', { platform: process.platform, isDesktop: true });
