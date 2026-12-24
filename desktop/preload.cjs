const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mikoDesktop', {
  platform: process.platform,
  fetchText: url => ipcRenderer.invoke('fetch-text', url),
  vt: req => ipcRenderer.invoke('vt', req),
  mail: ['darwin', 'win32'].includes(process.platform) ? { read: () => ipcRenderer.invoke('mail-read'), reply: m => ipcRenderer.invoke('mail-reply', m) } : null,
  notify: text => ipcRenderer.send('notify', text),
  widget: data => ipcRenderer.send('widget', data),
  showWidget: icon => ipcRenderer.send('widget-show', icon === true),
  onText: f => ipcRenderer.on('text', (_, t) => f(t)),
  onProblem: f => ipcRenderer.on('problem', (_, t) => f(t)),
  onVisible: f => ipcRenderer.on('visible', (_, v) => f(v)),
  onAsk: f => ipcRenderer.on('ask', (_, t) => f(t)),
  onCommand: f => ipcRenderer.on('command', (_, c) => f(c)),
});
