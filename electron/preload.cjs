const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('anivault', {
  load: () => ipcRenderer.invoke('load'),
  save: (text, aside) => ipcRenderer.invoke('save', String(text), !!aside),
  remote: (action, body) => ipcRenderer.invoke('remote', String(action), String(body)),
  titleBar: dark => ipcRenderer.send('titlebar', !!dark),
});
