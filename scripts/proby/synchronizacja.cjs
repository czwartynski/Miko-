const { chromium } = require('playwright'), S = process.argv[2], assert = require('assert');
let file = null, polls = 0, tok = 0, writes = 0, expire = false, bad = false, badSecret = false, scope = 'openid https://www.googleapis.com/auth/drive.file';
const jwt = 'x.' + Buffer.from(JSON.stringify({ email: 'test@example.com' })).toString('base64url') + '.y';
const google = async r => { const q = r.request(), u = new URL(q.url()), b = new URLSearchParams(q.postData() ?? ''), J = (status, json) => r.fulfill({ status, json, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
 if (q.method() === 'OPTIONS') return J(200, {});
 if (u.pathname === '/device/code') return bad ? J(401, { error: 'invalid_client' }) : J(200, { device_code: 'd', user_code: 'ABCD-EFGH', verification_url: 'https://www.google.com/device', expires_in: 1800, interval: 1 });
 if (u.pathname === '/token') { if (b.get('device_code') === 'proba') return badSecret ? J(401, { error: 'invalid_client' }) : J(400, { error: 'invalid_grant' }); if (b.get('grant_type') === 'refresh_token') return J(200, { access_token: 't' + ++tok, expires_in: 3600 }); return polls++ % 2 ? J(200, { access_token: 't' + ++tok, refresh_token: 'r', scope, expires_in: 3600, id_token: jwt }) : J(428, { error: 'authorization_pending' }); }
 if (expire) { expire = false; return J(401, {}); }
 if (u.pathname === '/drive/v3/files' && q.method() === 'GET') return J(200, { files: file === null ? [] : [{ id: 'f1', size: String(file.length) }] });
 if (u.pathname === '/drive/v3/files') { file = ''; return J(200, { id: 'f1' }); }
 if (u.pathname.startsWith('/upload/')) { file = q.postData(); writes++; return J(200, {}); }
 return r.fulfill({ status: 200, body: file, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }); };
(async () => { const br = await chromium.launch({ args: ['--disable-3d-apis'] });
 const dev = async (w, theme) => { const c = await br.newContext({ viewport: { width: w, height: 844 } }), p = await c.newPage(); p.on('pageerror', e => console.log('E', e.message)); await c.route(/oauth2\.googleapis\.com|www\.googleapis\.com/, google); await p.addInitScript(t => { localStorage['android-agent:settings'] ??= JSON.stringify({ theme: t, googleSyncId: 'id', googleSyncSecret: 'tajne', apiKey: 'sk-ant-SEKRET' }); }, theme); await p.goto('http://localhost:4181/'); await p.waitForTimeout(600); return p; };
 const T0 = Date.now(), L = m => console.log(((Date.now() - T0) / 1000).toFixed(1), m);
 const say = async (p, t) => { await p.fill('#text', t); await p.press('#text', 'Enter'); await p.waitForTimeout(200); };
 const menu = async (p, id) => { await p.click('#btn-menu'); await p.click(id); await p.waitForTimeout(350); };
 const login = async (p, shot) => { L('login'); await menu(p, '#btn-settings'); await p.click('#acc-in'); await p.waitForFunction(() => /ABCD/.test(document.getElementById('acc-pin').textContent), null, { timeout: 8000 }); if (shot) { await p.locator('#acc-code').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${S}/acc1.png` }); } await p.waitForFunction(() => /Ostatnia synchronizacja/.test(document.getElementById('acc-state').textContent), null, { timeout: 9000 }); if (shot) await p.screenshot({ path: `${S}/acc2.png` }); await p.click('#dlg-settings .close'); };
 const now = async p => { L('now'); await menu(p, '#btn-settings'); const t = Date.now(); await p.click('#acc-sync'); await p.waitForFunction(x => Number(localStorage['android-agent:synced']) >= x, t, { timeout: 5000 }); await p.click('#dlg-settings .close'); };
 const get = (p, k) => p.evaluate(x => JSON.parse(localStorage['android-agent:' + x] ?? 'null'), k);
 const a = await dev(390, 'jasny'), b = await dev(1000, 'ciemny');
 bad = true; await menu(a, '#btn-settings'); await a.click('#acc-in'); await a.waitForTimeout(400); console.log('zły klient:', await a.textContent('#acc-state')); bad = false; badSecret = true; await a.click('#acc-in'); await a.waitForTimeout(400); console.log('złe hasło:', await a.textContent('#acc-state')); badSecret = false; scope = 'openid'; await a.click('#acc-in'); await a.waitForTimeout(2600); console.log('bez zgody:', await a.textContent('#acc-state')); scope = 'drive.file'; await a.click('#dlg-settings .close');
 await say(a, 'Dodaj mleko i chleb do listy zakupów'); await say(a, 'Zapisz: klient z Krakowa'); await say(a, 'Przypominaj mi codziennie o 8 i 20 o lekach'); await say(a, 'Śledź temat żużel');
 await say(b, 'Dodaj masło do listy zakupów'); assert.equal(writes, 0);
 await login(a, true); await login(b); await now(a);
 console.log('A', await get(a, 'list-zakupy'), 'B', await get(b, 'list-zakupy')); assert.deepEqual((await get(a, 'list-zakupy')).sort(), (await get(b, 'list-zakupy')).sort());
 assert.equal((await get(b, 'notes')).length, 1); assert.equal((await get(b, 'reminders'))[0].repeat.times.length, 2); assert.deepEqual((await get(b, 'settings')).topics, ['żużel']); assert.equal((await get(b, 'settings')).theme, 'ciemny');
 assert.ok(!/SEKRET|tajne|ciemny/.test(file), 'klucz w chmurze'); const w = writes; await now(a); await now(b); assert.equal(writes, w, 'zbędne zapisy');
 await menu(b, '#btn-lists'); await b.click('.item input >> nth=0'); await b.click('#dlg-lists .close'); await b.waitForTimeout(3600); console.log('samoczynnie po zmianie:', writes > w); // bez przycisku
 expire = true; await menu(a, '#btn-lists'); const seen = await a.locator('.ticked').count(); await a.click('#dlg-lists .close'); await now(a); console.log('odhaczone na A:', seen, '->', await get(a, 'done-zakupy'));
 await a.evaluate(() => { const n = JSON.parse(localStorage['android-agent:notes']); n[0].text = 'wersja A'; localStorage['android-agent:notes'] = JSON.stringify(n); }); await b.evaluate(() => { const n = JSON.parse(localStorage['android-agent:notes']); n[0].text = 'wersja B'; localStorage['android-agent:notes'] = JSON.stringify(n); });
 await now(a); await now(b); await a.waitForTimeout(3500); await now(b); await now(a); console.log('obie wersje:', (await get(a, 'notes')).map(n => n.text), JSON.stringify(await get(a, 'notes')) === JSON.stringify(await get(b, 'notes')));
 await say(a, 'Usuń przypomnienie o lekach'); await now(a); await now(b); assert.deepEqual(await get(b, 'reminders'), []);
 // wydatki, ważne daty i czas pracy
 await say(a, 'Wydałem 50 zł na paliwo'); await say(a, 'Ubezpieczenie auta kończy się 15 maja'); await say(a, 'Włącz licznik czasu pracy'); await a.waitForTimeout(300); await now(a); await now(b); await b.waitForTimeout(400);
 assert.equal((await get(b, 'expenses')).length, 1); assert.equal((await get(b, 'important')).length, 1); assert.ok(await b.isVisible('#btn-work-now'), 'licznik widać na drugim urządzeniu'); await b.waitForTimeout(3200); await now(b); await now(a); await a.waitForTimeout(400);
 const rem = async p => (await get(p, 'reminders')).map(r => `${r.id} ${r.text}`).sort(); assert.deepEqual(await rem(a), await rem(b)); assert.equal(new Set((await rem(b)).map(t => t.split(' ').slice(1).join(' '))).size, (await rem(b)).length, 'przypomnienia o dacie bez powtórzeń'); console.log('przypomnienia o dacie:', await rem(b));
 await b.evaluate(() => { const k = 'android-agent:work-now', w = JSON.parse(localStorage[k]); w.from -= 9e5; localStorage[k] = JSON.stringify(w); }); await say(b, 'Stop licznik'); await now(b); await now(a); assert.equal(await get(a, 'work-now'), null); assert.equal((await get(a, 'work')).length, 1); assert.ok(!await a.isVisible('#btn-work-now')); assert.equal(JSON.parse(file).v, 4);
 await menu(a, '#btn-settings'); await a.click('#acc-out'); console.log(await a.textContent('#acc-state')); assert.equal((await get(a, 'notes')).length, 2);
 console.log('OK, plik:', file.length, 'B'); await br.close(); })().catch(e => { console.log('BŁĄD', e.message); process.exit(1); });
