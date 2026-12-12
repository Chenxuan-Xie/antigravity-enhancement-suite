'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agyDesktopPet', {
  platform: process.platform,
  setIgnoreMouse: (ignore) => ipcRenderer.send('agy-pet-ignore-mouse', Boolean(ignore)),
  startDrag: () => ipcRenderer.send('agy-pet-drag-start'),
  moveDrag: () => ipcRenderer.send('agy-pet-drag-move'),
  endDrag: () => ipcRenderer.send('agy-pet-drag-end'),
  resizeWindow: (opts) => ipcRenderer.send('agy-pet-resize', opts || {}),
  showContextMenu: (payload) => ipcRenderer.send('agy-pet-context-menu', payload || {}),
  returnToApp: () => ipcRenderer.send('agy-pet-return-to-app'),
  onMenuAction: (handler) => {
    if (typeof handler !== 'function') return () => {};
    const wrapped = (_event, action) => handler(action);
    ipcRenderer.on('agy-pet-menu-action', wrapped);
    return () => ipcRenderer.removeListener('agy-pet-menu-action', wrapped);
  },
});
