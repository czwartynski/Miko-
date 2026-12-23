const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mikoDesktop', {
  platform: process.platform,
  fetchText: url => ipcRenderer.invoke('fetch-text', url),
  notify: text => ipcRenderer.send('notify', text),
  onProblem: f => ipcRenderer.on('problem', (_, t) => f(t)),
  onVisible: f => ipcRenderer.on('visible', (_, v) => f(v)),
  onCommand: f => ipcRenderer.on('command', (_, c) => f(c)),
});
