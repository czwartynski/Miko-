// Klika po Miku jak użytkownik. Użycie: npm run proby [nazwa ...]. Zrzuty i zapisy trafiają do folderu tymczasowego.
process.env.LANG ||= 'C.UTF-8'; // bez tego Chromium gubi polskie litery w nazwach pobieranych plików
const { spawn, execSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const ROOT = path.join(__dirname, '../..'), OUT = process.env.PROBY_OUT ?? fs.mkdtempSync(path.join(os.tmpdir(), 'miko-proby-')), LIMIT = 120000; fs.mkdirSync(OUT, { recursive: true });
const all = fs.readdirSync(__dirname).filter(f => f.endsWith('.cjs') && f !== 'uruchom.cjs').map(f => f.slice(0, -4)), want = process.argv.slice(2), HEAVY = ['mowa']; // mowa pobiera pół gigabajta, więc tylko na życzenie
const bad = want.filter(n => !all.includes(n)); if (bad.length) { console.error(`Nie znam: ${bad.join(', ')}. Są: ${all.join(', ')}`); process.exit(2); }
const list = want.length ? want : all.filter(n => !HEAVY.includes(n)), code = n => fs.readFileSync(path.join(__dirname, `${n}.cjs`), 'utf8');
const run = n => new Promise(ok => {
  const desk = /_electron|wtyczka'\)/.test(code(n)), at = Date.now(), log = fs.createWriteStream(path.join(OUT, `${n}.log`)), cmd = desk && process.platform === 'linux' ? ['xvfb-run', ['-a', '-s', '-screen 0 1280x800x24', 'node']] : ['node', []];
  const p = spawn(cmd[0], [...cmd[1], path.join(__dirname, `${n}.cjs`), OUT], { cwd: ROOT }), stop = setTimeout(() => p.kill(), HEAVY.includes(n) ? 6e5 : LIMIT); p.stdout.pipe(log, { end: false }); p.stderr.pipe(log, { end: false });
  p.on('close', c => { clearTimeout(stop); log.end(); const text = fs.readFileSync(path.join(OUT, `${n}.log`), 'utf8'), good = c === 0; console.log(`${good ? 'dobrze' : 'BŁĄD  '}  ${n}  ${((Date.now() - at) / 1000).toFixed(0)} s`); if (!good) console.log(text.split('\n').filter(l => /BŁĄD|^E |Assert|Timeout/.test(l)).slice(0, 4).map(l => `        ${l.slice(0, 220)}`).join('\n')); ok(good); });
});
(async () => {
  execSync('npm run -s build', { cwd: ROOT, stdio: 'ignore' }); execSync('node copy.cjs', { cwd: path.join(ROOT, 'desktop'), stdio: 'ignore' });
  const web = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4181', '--strictPort'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500)); if (web.exitCode !== null) { console.error('Port 4181 jest zajęty.'); process.exit(2); }
  const queue = [...list], res = []; try { await Promise.all(Array.from({ length: Math.min(3, Math.max(1, os.cpus().length - 1)) }, async () => { while (queue.length) res.push(await run(queue.shift())); })); } finally { web.kill(); }
  const fail = res.filter(x => !x).length; console.log(`${res.length - fail} z ${res.length} prób przeszło. Zrzuty i zapisy: ${OUT}`); process.exit(fail ? 1 : 0);
})();
