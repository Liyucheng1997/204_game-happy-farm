const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  saveGame: (json) => ipcRenderer.invoke('save:write', json),
  loadGame: () => ipcRenderer.invoke('save:read'),
  deleteGame: () => ipcRenderer.invoke('save:delete'),
  quit: () => ipcRenderer.send('app:quit'),
  toggleFullscreen: () => ipcRenderer.send('app:fullscreen'),
  saveScreenshot: (dataUrl) => ipcRenderer.invoke('shot:save', dataUrl),
});
contextBridge.exposeInMainWorld('steam', {
  unlock: (name) => ipcRenderer.send('steam:unlock', name),
  info: () => ipcRenderer.invoke('steam:info'),
});
