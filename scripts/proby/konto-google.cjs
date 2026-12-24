const { chromium } = require('playwright'), S = process.argv[2], assert = require('assert'); let file = null, unauth = false;
(async () => { const b = await chromium.launch({ args: ['--disable-3d-apis'] }), p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.on('pageerror', e => console.log('E', e.message));
 await p.route(/www\.googleapis\.com/, r => { const q = r.request(), u = new URL(q.url()), J = (s, j) => r.fulfill({ status: s, json: j, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (q.method() === 'OPTIONS') return J(200, {}); if (unauth) { unauth = false; return J(401, {}); }
  if (u.pathname.endsWith('/about')) return J(200, { user: { emailAddress: 'test@example.com' } });
  if (u.pathname === '/drive/v3/files' && q.method() === 'GET') return J(200, { files: file === null ? [] : [{ id: 'f' }] }); if (u.pathname === '/drive/v3/files') { file = ''; return J(200, { id: 'f' }); }
  if (u.pathname.startsWith('/upload/')) { file = q.postData(); return J(200, {}); } r.fulfill({ status: 200, body: file, headers: { 'access-control-allow-origin': '*' } }); });
 await p.addInitScript(() => { window.androidBridge = { postMessage() {} }; window.calls = []; window.mode = 'g10';
  const m = n => ({ name: n, rtype: 'promise' });
  window.Capacitor = { PluginHeaders: [{ name: 'Assistant', methods: ['googleToken', 'googleForget', 'appIdentity', 'speak', 'stopSpeaking', 'listen', 'cancelListening', 'stopListening'].map(m).concat([{ name: 'addListener', rtype: 'callback' }, m('removeListener')]) }, { name: 'LocalNotifications', methods: ['requestPermissions', 'checkPermissions', 'createChannel', 'schedule', 'cancel', 'registerActionTypes'].map(m).concat([{ name: 'addListener', rtype: 'callback' }]) }],
   nativeCallback: () => 'x', nativePromise: async (pl, me, o) => { calls.push([me, o?.ask]); if (me === 'appIdentity') return { name: 'pl.miko.asystent', sha1: '10:C0:8B' }; if (/Permissions/.test(me)) return { display: 'granted' };
    if (me === 'googleToken') { if (mode === 'ok' || (mode === 'login' && o.ask)) return { token: 't' + calls.length, scopes: 'https://www.googleapis.com/auth/drive.file' }; throw Object.assign(new Error('Google: ' + mode), { code: mode }); } return {}; } }; });
 await p.goto('http://localhost:4181/'); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => Capacitor.isNativePlatform()));
 const st = async () => (await p.textContent('#acc-state')).trim(), sync = async () => { await p.click('#acc-sync'); await p.waitForTimeout(600); };
 await p.fill('#text', 'Zapisz: klient z Krakowa'); await p.press('#text', 'Enter'); await p.waitForTimeout(200); await p.click('#btn-menu'); await p.click('#tab-ustawienia'); await p.click('#btn-settings');
 for (const m of ['g10', 'cancelled']) { await p.evaluate(x => { mode = x; }, m); await p.click('#acc-in'); await p.waitForTimeout(300); console.log(m, '->', await st(), '| konfiguracja otwarta:', await p.evaluate(() => document.getElementById('acc-setup').open)); }
 await p.locator('#acc-setup').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/nat.png` });
 await p.evaluate(() => { mode = 'ok'; }); await p.click('#acc-in'); await p.waitForFunction(() => /Ostatnia/.test(document.getElementById('acc-state').textContent), null, { timeout: 5000 }); console.log('ok ->', await st(), file.length > 50);
 unauth = true; await sync(); console.log('401 ->', await st(), JSON.stringify(await p.evaluate(() => calls.filter(c => /google/.test(c[0])))));
 await p.evaluate(() => { const k = 'android-agent:account', a = JSON.parse(localStorage[k]); a.until = 0; localStorage[k] = JSON.stringify(a); mode = 'network'; }); await sync(); console.log('brak sieci ->', await st());
 await p.evaluate(() => { mode = 'login'; }); await sync(); console.log('wygasło ->', await st(), await p.isVisible('#acc-in')); await p.click('#acc-in'); await p.waitForTimeout(900); console.log('ponownie ->', await st(), 'notatek:', await p.evaluate(() => JSON.parse(localStorage['android-agent:notes']).length));
 await b.close(); })().catch(e => { console.log('BŁĄD', e.message); process.exit(1); });
