// Zrzuty z wersji na komputer. Użycie: xvfb-run -a node docs/instrukcja/zrzuty-komputer.cjs <folder>
const { _electron } = require('playwright'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), OUT = process.argv[2], D = path.join(__dirname, '../../desktop');
(async () => {
  const a = await _electron.launch({ executablePath: D + '/node_modules/electron/dist/electron', args: [D, '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-device-scale-factor=2', '--lang=pl', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'miko-'))], env: { ...process.env, TZ: 'Europe/Warsaw' }, timeout: 25000 }), p = await a.firstWindow(); await p.waitForTimeout(1500);
  const say = async t => { await p.fill('#text', t); await p.press('#text', 'Enter'); await p.waitForTimeout(500); };
  await say('Przypominaj mi codziennie o 20:00 o witaminach'); await say('Dodaj wysłać ofertę do listy zadań'); await say('Ile to 15% z 240?'); await p.waitForTimeout(600); await p.screenshot({ path: OUT + '/komputer.png' });
  await say('Nagraj ekran'); await p.waitForSelector('#scr-list button'); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/nagrywanie.png' }); await p.evaluate(() => document.getElementById('dlg-screen').close());
  const [w] = await Promise.all([a.waitForEvent('window'), p.evaluate(() => mikoDesktop.showWidget(false))]); await w.waitForTimeout(800); await w.fill('#q', 'Która godzina w Tokio?'); await w.press('#q', 'Enter'); await w.waitForTimeout(900); await w.screenshot({ path: OUT + '/widzet.png', omitBackground: true });
  const [i] = await Promise.all([a.waitForEvent('window'), p.evaluate(() => mikoDesktop.showWidget(true))]); await i.waitForTimeout(700); await i.screenshot({ path: OUT + '/ikonka.png', omitBackground: true }); await a.evaluate(({ app }) => app.exit(0));
})().catch(e => { console.log('BŁĄD', e.message.slice(0, 500)); process.exit(1); });
