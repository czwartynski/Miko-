// Nagrywanie ekranu i zgody systemu. Film zapisuje się na bieżąco do folderu Filmy/Miko, więc długie nagranie nie zajmuje pamięci.
const { app, desktopCapturer, powerSaveBlocker, shell, systemPreferences } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const MAC = process.platform === 'darwin';
const PANE = { microphone: 'Privacy_Microphone', camera: 'Privacy_Camera', screen: 'Privacy_ScreenCapture', automation: 'Privacy_Automation', files: 'Privacy_FilesAndFolders' };
let chosen = null, file = null, lastFile = null, blocker = null;
// Zgoda odrzucona wcześniej: system już nie zapyta, więc otwieram właściwe miejsce w ustawieniach (najwyżej raz na minutę).
const opened = {}; const pane = (k, force) => { if (!MAC || (!force && Date.now() - (opened[k] ?? 0) < 6e4)) return; opened[k] = Date.now(); return shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${PANE[k]}`); };
const status = k => MAC ? systemPreferences.getMediaAccessStatus(k) : 'granted';
module.exports = {
  pane, recording: () => Boolean(file), ready: () => Boolean(chosen),
  setup({ ipcMain, session, own, onChange }) {
    const on = (name, f) => ipcMain.handle(name, (e, x) => { if (!own(e.senderFrame?.url)) throw new Error('niedozwolone'); return f(x); });
    const finish = () => { if (!file) return null; try { fs.closeSync(file.fd); } catch (e) { console.error(e); } lastFile = file.name; file = null; if (blocker !== null) powerSaveBlocker.stop(blocker); blocker = null; onChange(); return path.basename(lastFile); };
    session.setDisplayMediaRequestHandler((r, done) => { const c = chosen; chosen = null; if (!c || !own(r.frame?.url)) return done(null); done({ video: c.source, ...(c.sound && process.platform === 'win32' ? { audio: 'loopback' } : {}) }); });
    on('perm-state', () => ({ mac: MAC, microphone: status('microphone'), camera: status('camera'), screen: status('screen') }));
    on('perm-ask', async k => {
      if (!MAC || !Object.hasOwn(PANE, k)) return;
      if (['microphone', 'camera'].includes(k) && status(k) === 'not-determined') return systemPreferences.askForMediaAccess(k);
      if (k === 'screen' && status(k) !== 'granted') await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).catch(() => []); // dopisuje Mika do listy w ustawieniach
      await pane(k, true);
    });
    on('screen-list', async () => (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 } })).filter(s => s.name !== 'Miko, widżet' && !s.thumbnail.isEmpty()).slice(0, 24).map((s, i) => ({ id: s.id, name: s.id.startsWith('screen') ? s.name.replace(/^(Entire screen|Screen (\d+))$/i, (_, a, n) => n ? `Ekran ${n}` : 'Cały ekran') : s.name, image: s.thumbnail.toDataURL() })));
    on('screen-choose', async ({ id, sound }) => { const source = (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 1, height: 1 } })).find(s => s.id === id); if (!source) throw new Error('Tego okna już nie ma. Wybierz jeszcze raz.'); chosen = { source, sound: sound === true }; });
    on('rec-start', ext => {
      if (file) throw new Error('Nagrywanie już trwa.');
      const dir = path.join(app.getPath('videos'), 'Miko'), d = new Date(), p = n => String(n).padStart(2, '0'); fs.mkdirSync(dir, { recursive: true });
      const name = path.join(dir, `Ekran ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.${ext === 'mp4' ? 'mp4' : 'webm'}`);
      file = { name, fd: fs.openSync(name, 'wx') }; blocker = powerSaveBlocker.start('prevent-display-sleep'); onChange();
    });
    on('rec-chunk', data => { if (!file) throw new Error('Nagrywanie nie trwa.'); fs.writeSync(file.fd, Buffer.from(data)); });
    on('rec-end', finish);
    on('rec-show', () => { if (lastFile) shell.showItemInFolder(lastFile); });
    app.on('will-quit', finish);
    return { finish };
  },
};
