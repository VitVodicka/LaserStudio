const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('laserApi', {
  saveIld: (defaultName, bytes) =>
    ipcRenderer.invoke('save-ild', { defaultName, bytes: Array.from(bytes) }),
  writeAutosave: (jsonStr) => ipcRenderer.invoke('autosave-write', jsonStr),
  readAutosave: () => ipcRenderer.invoke('autosave-read'),
});
