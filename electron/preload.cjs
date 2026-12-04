const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lqNative', {
  listSaves: () => ipcRenderer.invoke('saves:list'),
  writeSave: (slot, data) => ipcRenderer.invoke('saves:write', slot, data),
  readSave: (slot) => ipcRenderer.invoke('saves:read', slot),
  deleteSave: (slot) => ipcRenderer.invoke('saves:delete', slot),
  readSettings: () => ipcRenderer.invoke('settings:read'),
  writeSettings: (d) => ipcRenderer.invoke('settings:write', d),
  setFullscreen: (on) => ipcRenderer.send('app:fullscreen', on),
  quit: () => ipcRenderer.send('app:quit'),
  appendLog: (text) => ipcRenderer.send('log:append', text),
  logShot: (tag) => ipcRenderer.invoke('log:shot', tag),
  recFrame: (n) => ipcRenderer.invoke('rec:frame', n),
  logInfo: () => ipcRenderer.invoke('log:info'),
});
