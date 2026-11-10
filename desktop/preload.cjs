'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  service: (method, parameters) => ipcRenderer.invoke('desktop:service', method, parameters),
  fullscreen: () => ipcRenderer.invoke('desktop:fullscreen'),
  glass: (on) => ipcRenderer.invoke('desktop:glass', on === true),
  info: () => ipcRenderer.invoke('desktop:info'),
  onAction: (callback) => {
    const listener = (_event, action) => callback(action);
    ipcRenderer.on('desktop:action', listener);
    return () => ipcRenderer.removeListener('desktop:action', listener);
  }
});
