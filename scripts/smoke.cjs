// Szybka próba zbudowanej aplikacji w przeglądarce. Potrzebuje Playwrighta; gdy go nie ma, mówi o tym i kończy bez błędu.
const { spawn } = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch { console.log('POMINIĘTE: brak Playwrighta, próba w przeglądarce nie została wykonana.'); process.exit(0); }
const PORT = 4199, root = path.join(__dirname, '..');
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', PORT, '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
const CASES = [['Ile to 12 razy 12', /144/], ['Zapisz: klient z Krakowa', /Zapisałem/], ['Przypomnij mi jutro o 10 o fakturze', /Przypomnę jutro o 10:00/], ['Zatańcz', /Muzyka/], ['Śledź temat żużel', /Śledzę/], ['Zrób ofertę: malowanie 1800 zł', /modułu AI/]];
(async () => {
  let b;
  try {
    for (let i = 0; ; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); } }
    b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = []; p.on('pageerror', e => { if (!/^próbna awaria/.test(e.message)) errors.push(e.message); }); // próbną wywołujemy sami
    await p.goto(`http://localhost:${PORT}/`);
    for (const [q, want] of CASES) {
      await p.fill('#text', q); await p.press('#text', 'Enter');
      await p.waitForFunction(re => new RegExp(re).test(document.getElementById('reply').textContent), want.source, { timeout: 5000 }).catch(async () => assert.fail(`${q} -> ${await p.textContent('#reply')}`));
      console.log('ok', q);
    }
    const menu = async id => { await p.click('#btn-menu'); const tab = await p.evaluate(i => document.querySelector(i).closest('[data-panel]').dataset.panel, id); await p.click(`#tab-${tab}`); await p.click(id); };
    await menu('#btn-notes'); assert.equal(await p.locator('#notes button').count(), 2);
    await p.click('#note-close');
    await p.evaluate(() => { setTimeout(() => { throw new Error('próbna awaria https://x.pl/a?key=tajne sk-ant-abc123def'); }); console.warn(Object.assign(new Error('limit'), { status: 429 })); }); await p.waitForFunction(() => /próbna awaria/.test(localStorage['android-agent:log'] ?? ''));
    for (const q of ['Dodaj masło do listy zakupów', 'Moje listy']) { await p.fill('#text', q); await p.press('#text', 'Enter'); await p.waitForTimeout(150); }
    await p.fill('#list-new', 'mleko, chleb'); await p.press('#list-new', 'Enter'); await p.click('.item input >> nth=0');
    assert.deepEqual(await p.locator('.item span').allTextContents(), ['mleko', 'chleb', 'masło']); assert.equal(await p.locator('.ticked').count(), 1); console.log('ok lista zakupów');
    if (process.env.SHOT2) await p.screenshot({ path: process.env.SHOT2 });
    await p.click('#dlg-lists .close');
    await menu('#btn-rem'); await p.fill('#rem-text', 'tabletka na ciśnienie'); await p.click('#rem-times button'); await p.click('#rem-save');
    await p.waitForFunction(() => document.querySelectorAll('#reminders .item').length === 2); assert.match(await p.textContent('#reminders'), /codziennie o 8:00 i 20:00/); await p.click('#dlg-rem .close'); console.log('ok przypomnienie cykliczne');
    await menu('#btn-safe'); await p.fill('#safe-text', 'InPost: paczka wstrzymana, dopłać 1,50 zł: https://inpost-doplata.click/pl'); await p.click('#safe-check');
    await p.waitForSelector('#safe-out[data-level=bad]'); await p.click('#dlg-safe .close'); console.log('ok kontrola oszustwa');
    await menu('#btn-settings'); await p.click('#themes button >> nth=5'); assert.equal(await p.getAttribute('html', 'data-theme'), 'jasny'); assert.match(await p.textContent('#version'), /^Miko \d+\.\d+\.\d+, przeglądarka$/); await p.click('#btn-log'); const text = await p.textContent('#log-text');
    assert.match(text, /próbna awaria/); assert.match(text, /\(429\) limit/); assert.doesNotMatch(text, /tajne|abc123/); console.log('ok dziennik błędów');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    assert.equal(await p.isVisible('#stage'), true, 'postać się nie narysowała'); assert.deepEqual(errors, []);
    console.log('Próba w przeglądarce przeszła.');
  } catch (e) { console.error('BŁĄD', e.message); process.exitCode = 1; }
  await b?.close(); server.kill();
})();
