const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miko', {
  onData: f => ipcRenderer.on('data', (_, d) => f(d)),
  command: c => ipcRenderer.send('widget-command', c),
  size: h => ipcRenderer.send('widget-size', h),
});
