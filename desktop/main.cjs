// Miko na Windows i Maca: ta sama aplikacja co PWA, a po zamknięciu okna zostaje w zasobniku (Windows) lub na pasku menu (Mac).
const { app, BrowserWindow, Tray, Menu, clipboard, globalShortcut, Notification, nativeImage, protocol, net, ipcMain, screen, shell, session, systemPreferences } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const MAC = process.platform === 'darwin', ROOT = path.join(__dirname, 'app'), ORIGIN = 'app://miko';
const FEEDS = ['www.polsatnews.pl', 'tvn24.pl', 'www.rmf24.pl', 'news.google.com', 'cert.pl', 'hole.cert.pl']; // tylko te adresy strona może czytać z pominięciem CORS
const mail = require('./mail.cjs'), capture = require('./capture.cjs'), ear = require('./ear-host.cjs');
let win = null, tray = null, quitting = false;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
// miko://poczta z wtyczki w przeglądarce: treść czeka w schowku, z samego adresu nic nie czytam.
const isMail = u => /^miko:\/\/poczta\/?$/.test(String(u)); let mailWaits = process.argv.some(isMail);
app.on('second-instance', (_, argv) => argv.some(isMail) ? fromClipboard() : show());
app.on('open-url', (e, u) => { e.preventDefault(); if (!isMail(u)) return; if (win && !win.webContents.isLoading()) fromClipboard(); else mailWaits = true; });
app.setAppUserModelId('pl.miko.asystent');

const tell = (channel, value) => { if (win && !win.isDestroyed()) win.webContents.send(channel, value); };
process.on('uncaughtException', e => { console.error(e); tell('problem', `${e.name}: ${e.message}`); });
function show(command) {
  if (!win) create();
  if (MAC) app.dock.show();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus(); if (command) tell('command', command);
}
// Mail z dowolnego programu: użytkownik kopiuje treść, a skrót otwiera ją w oknie „Poczta i teksty”.
const fromClipboard = async () => { let t = ''; try { t = String(await clipboard.readText()).slice(0, 100000); } catch (e) { console.error(e); } show(); tell('text', t); }; // w Electronie 45 schowek odpowiada z opóźnieniem
const toggle = () => win?.isVisible() && win.isFocused() ? win.hide() : show();

function create(hidden = false) {
  win = new BrowserWindow({
    width: 430, height: 780, minWidth: 340, minHeight: 520, show: !hidden, title: 'Miko', autoHideMenuBar: true,
    ...(MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 20 }, vibrancy: 'under-window', visualEffectState: 'active', backgroundColor: '#00000000' } : { titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#fff6e6', height: 48 }, backgroundColor: '#0d4f54' }),
    icon: path.join(ROOT, 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.webContents.once('did-finish-load', () => { if (mailWaits) { mailWaits = false; setTimeout(fromClipboard, 500); } });
  win.loadURL(`${ORIGIN}/index.html`);
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  win.on('hide', () => { tell('visible', false); if (MAC) app.dock.hide(); });
  win.on('show', () => tell('visible', true));
  let crashes = 0;
  win.webContents.on('render-process-gone', (_, d) => {
    if (quitting || crashes++ > 2) return;
    win.webContents.once('did-finish-load', () => tell('problem', `Okno zamknęło się awaryjnie: ${d.reason}`)); win.reload();
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:\/\/|mailto:|tel:|sms:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault(); });
}
// ---- widżet na pulpicie: małe okno z planem dnia; dane przysyła główne okno
const WFILE = () => path.join(app.getPath('userData'), 'widget.json');
let widget = null, wdata = null, wstate = { on: false, top: false, icon: false };
const wsave = () => { try { fs.writeFileSync(WFILE(), JSON.stringify(wstate)); } catch (e) { console.error(e); } };
// Dwa rodzaje: plan dnia albo sama głowa Mika. Każdy pamięta własne miejsce.
function showWidget(on = true, icon = wstate.icon) {
  if (!on || icon !== wstate.icon) { closeBubble(); if (talkState) tell('talk-end'); }
  if (widget && icon !== wstate.icon) { widget.destroy(); widget = null; }
  wstate.on = on; wstate.icon = icon; wsave(); if (tray) menu();
  if (!on) { widget?.destroy(); widget = null; return; }
  if (widget) return widget.showInactive();
  const area = screen.getPrimaryDisplay().workArea, W = icon ? 104 : 300, x = icon ? wstate.ix : wstate.x, y = icon ? wstate.iy : wstate.y;
  const visible = Number.isFinite(x) && Number.isFinite(y) && screen.getAllDisplays().some(({ workArea: a }) => x + W > a.x + 40 && x < a.x + a.width - 40 && y >= a.y - 5 && y < a.y + a.height - 60);
  widget = new BrowserWindow({
    width: W, height: icon ? 104 : 160, x: visible ? x : area.x + area.width - W - 20, y: visible ? y : area.y + 20, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: icon || wstate.top, title: 'Miko, widżet',
    webPreferences: { preload: path.join(__dirname, 'widget-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  widget.loadFile(path.join(__dirname, icon ? 'miko-icon.html' : 'widget.html'));
  widget.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); widget.webContents.on('will-navigate', e => e.preventDefault());
  widget.webContents.on('did-finish-load', () => { if (wdata) widget?.webContents.send('data', wdata); widget?.showInactive(); });
  const me = widget; me.on('moved', () => { const [px, py] = me.getPosition(); Object.assign(wstate, icon ? { ix: px, iy: py } : { x: px, y: py }); wsave(); });
  me.on('closed', () => { if (widget === me) widget = null; });
}
// ---- rozmowa z widżetu: główne okno słucha w tle, a odpowiedź widać w widżecie albo w dymku przy ikonce
let bubble = null;
const talkers = () => [widget, bubble].filter(w => w && !w.isDestroyed());
function placeBubble(h) {
  if (!bubble || !widget) return; const i = widget.getBounds(), a = screen.getDisplayMatching(i).workArea, W = 300;
  const x = Math.max(a.x + 8, Math.min(i.x + i.width / 2 - W / 2, a.x + a.width - W - 8)), below = i.y + i.height / 2 < a.y + a.height / 2;
  bubble.setBounds({ x: Math.round(x), y: Math.round(below ? i.y + i.height + 4 : i.y - h - 4), width: W, height: Math.ceil(h) });
}
function closeBubble() { bubble?.destroy(); bubble = null; }
function openBubble() {
  if (bubble) return;
  const me = bubble = new BrowserWindow({ width: 300, height: 120, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Miko, dymek', webPreferences: { preload: path.join(__dirname, 'widget-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  placeBubble(120); me.loadFile(path.join(__dirname, 'bubble.html'));
  me.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); me.webContents.on('will-navigate', e => e.preventDefault());
  me.webContents.on('did-finish-load', () => { if (bubble !== me) return; if (wdata) me.webContents.send('data', wdata); if (talkState) me.webContents.send('talk', talkState); me.showInactive(); });
  me.on('closed', () => { if (bubble === me) bubble = null; });
}
let talkState = null;
function talkTo(text) {
  if (!win || win.webContents.isLoading()) { show(); return; }
  if (wstate.icon) openBubble(); tell('talk', text ?? true);
}
// Nasłuch „Hej Miko”: okno mówi, czy słucha (hey), a stąd włącza się go i wyłącza. Poza tym mikrofon jest zamknięty.
let hey = { step: 'no', on: false, till: 0, minutes: 0 };
const HEY = [['Wyłączony', 0], ['Przez 15 minut', 15], ['Przez godzinę', 60], ['Cały czas', -1]];
const clock = t => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
function heyMenu() {
  if (hey.step === 'no') return [];
  if (hey.step !== 'ready') return [{ label: 'Włącz nasłuch „Hej Miko”…', click: () => show('ear') }]; // najpierw trzeba pobrać rozumienie mowy
  return [{ label: `Nasłuch „Hej Miko”${!hey.on ? '' : hey.till ? `: do ${clock(hey.till)}` : ': włączony'}`, submenu: HEY.map(([label, m]) => ({ label, type: 'radio', checked: m === (hey.on ? hey.till ? hey.minutes : -1 : 0), click: () => tell('hey', m) })) }];
}
const tip = () => tray?.setToolTip(capture.recording() ? 'Miko nagrywa ekran' : hey.on ? 'Miko czeka na „Hej Miko”' : 'Miko');
function menu() {
  const login = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Pokaż Mika', click: () => show() },
    { label: 'Mów do Mika', click: () => show('listen') },
    ...heyMenu(),
    { label: 'Nowa notatka', click: () => show('note') },
    { label: 'Moje listy', click: () => show('lists') },
    { label: 'Przypomnienia', click: () => show('rem') },
    { label: 'Sprawdź podejrzaną wiadomość', click: () => show('safe') },
    ...(mail.SUPPORTED ? [{ label: 'Pomóż z zaznaczonym mailem', click: () => show('mail') }] : []),
    { label: 'Pomóż ze skopiowanym tekstem', accelerator: 'Control+Alt+K', registerAccelerator: false, click: fromClipboard },
    { label: 'Moje tematy', click: () => show('topics') },
    capture.recording() ? { label: 'Zatrzymaj nagrywanie ekranu', click: () => show('screenstop') } : { label: 'Nagraj ekran', click: () => show('screen') },
    { type: 'separator' },
    { label: 'Widżet na pulpicie', submenu: [['Wyłączony', false], ['Plan dnia', true, false], ['Ikonka Miko', true, true]].map(([label, on, icon]) => ({ label, type: 'radio', checked: on === wstate.on && (!on || icon === wstate.icon), click: () => showWidget(on, icon) })) },
    { label: 'Plan dnia zawsze na wierzchu', type: 'checkbox', checked: wstate.top, enabled: wstate.on && !wstate.icon, click: i => { wstate.top = i.checked; wsave(); widget?.setAlwaysOnTop(i.checked); } },
    ...(process.platform === 'linux' ? [] : [{ label: 'Uruchamiaj razem z komputerem', type: 'checkbox', checked: login, click: i => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--hidden'] }) }]),
    { type: 'separator' },
    { label: 'Zakończ', click: () => { quitting = true; app.quit(); } },
  ]));
}
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {});
app.on('activate', () => show());

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
    return file.startsWith(ROOT + path.sep) ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 404 });
  });
  const allowed = ['media', 'notifications', 'clipboard-sanitized-write', 'clipboard-read', 'screen-wake-lock', 'persistent-storage'];
  const own = u => String(u ?? '').startsWith(ORIGIN);
  session.defaultSession.setPermissionCheckHandler((wc, p, origin) => own(origin) && (allowed.includes(p) || p === 'display-capture'));
  session.defaultSession.setPermissionRequestHandler(async (wc, p, done, d) => {
    if (own(wc?.getURL()) && p === 'display-capture') return done(capture.ready()); // tylko po wybraniu ekranu w oknie Mika
    if (!own(wc?.getURL()) || !allowed.includes(p)) return done(false);
    if (MAC && p === 'media') for (const t of d.mediaTypes ?? []) if (!await systemPreferences.askForMediaAccess(t === 'video' ? 'camera' : 'microphone')) { capture.pane(t === 'video' ? 'camera' : 'microphone'); return done(false); }
    done(true);
  });
  ear.setup({ ipcMain, own, tell });
  capture.setup({ ipcMain, session: session.defaultSession, own, onChange: () => { if (!tray) return; tip(); menu(); } });
  ipcMain.on('hey-state', (e, s) => { if (!own(e.senderFrame?.url)) return; hey = { step: String(s?.step), on: s?.on === true, till: Number(s?.till) || 0, minutes: Number(s?.minutes) || 0 }; if (tray) { tip(); menu(); } });
  ipcMain.on('hide', e => { if (own(e.senderFrame?.url)) win.hide(); });
  ipcMain.handle('fetch-text', async (e, url) => {
    const u = new URL(url);
    if (!own(e.senderFrame?.url) || u.protocol !== 'https:' || !FEEDS.includes(u.hostname)) throw new Error('niedozwolony adres');
    const r = await net.fetch(u.href, { signal: AbortSignal.timeout(u.hostname === 'hole.cert.pl' ? 30000 : 9000), credentials: 'omit' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  });
  // VirusTotal: tylko trzy znane ścieżki, plik wskazuje użytkownik w oknie.
  ipcMain.handle('vt', async (e, { path: p, key, name, bytes }) => {
    if (!own(e.senderFrame?.url) || !/^\/(files|files\/[0-9a-f]{64}|analyses\/[\w=-]+)$/.test(p) || Boolean(bytes) !== (p === '/files')) throw new Error('niedozwolone zapytanie');
    let body; if (bytes) { body = new FormData(); body.append('file', new Blob([bytes]), String(name).replace(/[^\w.]/g, '')); }
    const r = await net.fetch(`https://www.virustotal.com/api/v3${p}`, { method: body ? 'POST' : 'GET', headers: { 'x-apikey': String(key), accept: 'application/json' }, body, credentials: 'omit', signal: AbortSignal.timeout(body ? 180000 : 15000) });
    return { status: r.status, data: await r.text() };
  });
  ipcMain.handle('mail-read', e => { if (!own(e.senderFrame?.url)) throw new Error('niedozwolone'); return mail.read().then(r => { if (r.error === 'zgoda') capture.pane('automation'); return r; }); });
  ipcMain.handle('mail-reply', async (e, { id, store, text }) => {
    if (!own(e.senderFrame?.url) || typeof id !== 'string' || !id || typeof text !== 'string') throw new Error('niedozwolone');
    await clipboard.writeText(text); return mail.reply({ id, store, text: text.slice(0, 100000) }); // schowek na wypadek, gdyby program nie przyjął treści
  });
  let note = null; ipcMain.on('unnotify', () => { note?.close(); note = null; });
  ipcMain.on('notify', (e, text) => {
    if (win.isVisible() && win.isFocused()) return;
    const n = note = new Notification({ title: 'Miko', body: String(text).slice(0, 300) }); n.on('click', () => show()); n.show();
  });
  const mine = e => widget && e.sender === widget.webContents;
  ipcMain.on('widget', (e, d) => { if (!own(e.senderFrame?.url)) return; wdata = d; for (const w of talkers()) w.webContents.send('data', d); });
  ipcMain.on('talk', (e, d) => { if (!own(e.senderFrame?.url)) return; talkState = d; for (const w of talkers()) w.webContents.send('talk', d); if (!d) closeBubble(); });
  ipcMain.on('present', e => { if (own(e.senderFrame?.url)) show(); });
  ipcMain.on('title-color', (e, c) => { if (!MAC && own(e.senderFrame?.url) && /^#[0-9a-f]{6}$/i.test(c)) win.setTitleBarOverlay({ color: '#00000000', symbolColor: c, height: 48 }); });
  ipcMain.on('widget-show', (e, icon) => { if (own(e.senderFrame?.url)) showWidget(true, icon === true); });
  let grab = null; // przeciąganie ikonki; samo dotknięcie włącza rozmowę
  ipcMain.on('widget-drag', (e, on) => { if (!mine(e) || !wstate.icon) return; clearInterval(grab); if (!on) return; const p = screen.getCursorScreenPoint(), [x, y] = widget.getPosition(), end = Date.now() + 30000; grab = setInterval(() => { if (!widget || Date.now() > end) return clearInterval(grab); const c = screen.getCursorScreenPoint(); widget.setBounds({ x: x + c.x - p.x, y: y + c.y - p.y, width: 104, height: 104 }); }, 16); });
  ipcMain.on('widget-menu', e => { if (mine(e)) Menu.buildFromTemplate([{ label: 'Mów do Mika', click: () => talkTo() }, ...heyMenu(), { label: 'Otwórz Mika', click: () => show() }, { label: 'Pokaż plan dnia', click: () => showWidget(true, false) }, { type: 'separator' }, { label: 'Schowaj ikonkę', click: () => showWidget(false) }]).popup({ window: widget }); });
  const ours = e => mine(e) || (bubble && e.sender === bubble.webContents);
  ipcMain.on('widget-command', (e, c) => {
    if (!ours(e)) return;
    if (c === 'hide') showWidget(false); else if (c === 'listen') talkTo(); else if (c === 'talk-end') { tell('talk-end'); closeBubble(); } else show(c === 'rem' ? c : undefined);
  });
  ipcMain.on('widget-ask', (e, t) => { if (mine(e) && typeof t === 'string' && t.trim()) talkTo(t.slice(0, 1000)); });
  ipcMain.on('widget-size', (e, h) => { if (bubble && e.sender === bubble.webContents) { if (h > 40 && h < 500) placeBubble(h); return; } if (mine(e) && !wstate.icon && h > 40 && h < 700) { widget.setResizable(true); widget.setSize(300, Math.ceil(h)); widget.setResizable(false); } });
  try { wstate = { ...wstate, ...JSON.parse(fs.readFileSync(WFILE(), 'utf8')) }; } catch { /* pierwszy start */ }
  if (app.isPackaged) app.setAsDefaultProtocolClient('miko');
  if (!MAC) Menu.setApplicationMenu(null);
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icons', MAC ? 'trayTemplate.png' : 'tray.png')));
  tip(); menu();
  if (!MAC) tray.on('click', toggle);
  const hidden = process.argv.includes('--hidden') || (MAC && app.getLoginItemSettings().wasOpenedAtLogin);
  create(hidden); if (hidden && MAC) app.dock.hide();
  if (wstate.on) showWidget();
  if (!globalShortcut.register('Control+Alt+K', fromClipboard)) console.warn('Skrót Control+Alt+K zajmuje inny program.');
});
