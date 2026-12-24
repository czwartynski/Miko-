// Sprawdza składnię skryptów pocztowych na właściwym systemie (GitHub, przed budowaniem). Bez programu pocztowego odpowiedzią ma być „brak”.
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { scripts, read } = require('./mail.cjs');
(async () => {
  if (process.platform === 'darwin') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miko-'));
    for (const k of ['JXA_READ', 'JXA_REPLY']) { const f = path.join(dir, `${k}.js`); fs.writeFileSync(f, scripts[k]); execFileSync('/usr/bin/osacompile', ['-l', 'JavaScript', '-o', path.join(dir, `${k}.scpt`), f], { stdio: 'inherit' }); }
  } else if (process.platform === 'win32') {
    for (const k of ['PS_READ', 'PS_REPLY']) execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[void][ScriptBlock]::Create([Console]::In.ReadToEnd())'], { input: scripts[k], stdio: ['pipe', 'inherit', 'inherit'] });
    const r = await read(); if (r.error !== 'brak') throw new Error(`Nieoczekiwana odpowiedź: ${JSON.stringify(r).slice(0, 200)}`);
  } else return console.log('POMINIĘTE: tylko Windows i Mac.');
  console.log('Skrypty pocztowe poprawne.');
})().catch(e => { console.error(e); process.exit(1); });
