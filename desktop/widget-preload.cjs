const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('miko', {
  onData: f => ipcRenderer.on('data', (_, d) => f(d)),
  onTalk: f => ipcRenderer.on('talk', (_, d) => f(d)),
  command: c => ipcRenderer.send('widget-command', c),
  ask: t => ipcRenderer.send('widget-ask', String(t).slice(0, 1000)),
  drag: on => ipcRenderer.send('widget-drag', on === true),
  menu: () => ipcRenderer.send('widget-menu'),
  size: h => ipcRenderer.send('widget-size', h),
});
