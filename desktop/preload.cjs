const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mikoDesktop', {
  platform: process.platform,
  fetchText: url => ipcRenderer.invoke('fetch-text', url),
  vt: req => ipcRenderer.invoke('vt', req),
  mail: ['darwin', 'win32'].includes(process.platform) ? { read: () => ipcRenderer.invoke('mail-read'), reply: m => ipcRenderer.invoke('mail-reply', m) } : null,
  screen: { perms: () => ipcRenderer.invoke('perm-state'), allow: k => ipcRenderer.invoke('perm-ask', k), list: () => ipcRenderer.invoke('screen-list'), choose: o => ipcRenderer.invoke('screen-choose', o), start: ext => ipcRenderer.invoke('rec-start', ext), chunk: d => ipcRenderer.invoke('rec-chunk', d), end: () => ipcRenderer.invoke('rec-end'), show: () => ipcRenderer.invoke('rec-show') },
  hide: () => ipcRenderer.send('hide'),
  notify: text => ipcRenderer.send('notify', text),
  widget: data => ipcRenderer.send('widget', data),
  showWidget: icon => ipcRenderer.send('widget-show', icon === true),
  onText: f => ipcRenderer.on('text', (_, t) => f(t)),
  onProblem: f => ipcRenderer.on('problem', (_, t) => f(t)),
  onVisible: f => ipcRenderer.on('visible', (_, v) => f(v)),
  onAsk: f => ipcRenderer.on('ask', (_, t) => f(t)),
  onCommand: f => ipcRenderer.on('command', (_, c) => f(c)),
});
