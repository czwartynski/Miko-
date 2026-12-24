// Mowa bez internetu: pobranie modelu na życzenie, sprawdzenie sumy kontrolnej i rozmowa z osobnym procesem (ear.cjs).
const { app, net, utilityProcess } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const BASE = process.env.MIKO_MOWA ?? 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'; // zmienna tylko do prób
const MODEL = { url: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2', size: 488251891, sha: 'a2bc508667e1016024d4a335627c1f3d866a0b9e70a2279fed299b18e756e3d1' }, VAD = { url: 'silero_vad.onnx', size: 643854, sha: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6' };
const DIR = () => path.join(app.getPath('userData'), 'mowa'), DONE = () => path.join(DIR(), 'gotowe'), ARCH = () => process.platform === 'linux' || process.platform === 'win32' ? process.arch === 'x64' : ['x64', 'arm64'].includes(process.arch);
let child = null, waits = new Map(), next = 1, idle = 0, watching = false, job = null, state = null, emit = () => {};
const say = s => { state = s; emit('ear-state', s); };
const kill = () => { clearTimeout(idle); child?.kill(); child = null; };
function proc() {
  if (child) return child;
  const me = child = utilityProcess.fork(path.join(__dirname, 'ear.cjs'), [], { serviceName: 'Miko, mowa' });
  me.on('message', m => { if (m.heard) return emit('ear-heard', m.heard); if (m.unpack !== undefined) return say({ step: 'unpack', part: m.unpack }); const w = waits.get(m.id); waits.delete(m.id); if (w) m.error ? w.no(new Error(m.error)) : w.ok(m); });
  me.on('exit', () => { if (child === me) child = null; for (const w of waits.values()) w.no(new Error('Rozpoznawanie mowy przerwało pracę.')); waits.clear(); if (watching) { watching = false; emit('ear-lost'); } });
  return me;
}
const ask = m => new Promise((ok, no) => { clearTimeout(idle); const id = next++; waits.set(id, { ok, no }); proc().postMessage({ ...m, id, dir: DIR() }); }).finally(() => { clearTimeout(idle); if (!watching) idle = setTimeout(kill, 5 * 6e4); }); // zwalniam pamięć po pięciu minutach
const ready = () => fs.existsSync(DONE());
async function get({ url, size, sha }, to, signal, step) {
  const r = await net.fetch(BASE + url, { signal, credentials: 'omit' }); if (!r.ok) throw new Error(`Serwer z plikami odpowiedział błędem ${r.status}.`);
  const hash = createHash('sha256'), fd = fs.openSync(to, 'w'); let n = 0, shown = 0;
  try { for await (const d of r.body) { fs.writeSync(fd, d); hash.update(d); n += d.length; if (step && n - shown > 4e6) { shown = n; say({ step: 'get', part: n / size }); } } } finally { fs.closeSync(fd); }
  if (hash.digest('hex') !== sha) throw new Error('Pobrany plik jest uszkodzony. Spróbuj jeszcze raz.');
}
async function fetchAll() {
  if (job || ready()) return; const ctl = job = new AbortController(), dir = DIR(), pack = path.join(dir, 'model.tar.bz2');
  try {
    fs.mkdirSync(dir, { recursive: true }); const s = fs.statfsSync(dir); if (s.bavail * s.bsize < 1.8e9) throw new Error('Na dysku jest za mało miejsca. Potrzebuję około 2 GB na czas instalacji.');
    say({ step: 'get', part: 0 }); await get(VAD, path.join(dir, VAD.url), ctl.signal); await get(MODEL, pack, ctl.signal, true);
    say({ step: 'unpack', part: 0 }); await ask({ unpack: pack }); if (ctl.signal.aborted) throw new Error('stop'); fs.writeFileSync(DONE(), MODEL.sha); say({ step: 'ready' });
  } catch (e) { const stopped = ctl.signal.aborted; if (!stopped) console.error(e); fs.rmSync(dir, { recursive: true, force: true }); say(stopped ? { step: 'none' } : { step: 'error', why: /^(Na dysku|Pobrany|Serwer)/.test(e.message) ? e.message : 'Nie udało się pobrać rozpoznawania mowy. Sprawdź internet i spróbuj jeszcze raz.' }); }
  finally { job = null; fs.rmSync(pack, { force: true }); }
}
module.exports = {
  setup({ ipcMain, own, tell }) {
    emit = tell; const on = (name, f) => ipcMain.handle(name, (e, x) => { if (!own(e.senderFrame?.url)) throw new Error('niedozwolone'); return f(x); });
    on('ear-state', () => !ARCH() ? { step: 'no' } : ready() ? { step: 'ready' } : job ? state : { step: 'none' });
    on('ear-get', () => { fetchAll(); }); on('ear-stop', () => { job?.abort(); if (state?.step === 'unpack') kill(); });
    on('ear-remove', () => { watching = false; kill(); fs.rmSync(DIR(), { recursive: true, force: true }); say({ step: 'none' }); });
    on('ear-hear', async pcm => { if (!ready() || !(pcm instanceof Float32Array) || pcm.length > 16000 * 7200) throw new Error('Rozpoznawanie mowy nie jest gotowe.'); return (await ask({ pcm })).text; });
    on('ear-watch', async v => { if (!ready()) return false; watching = v === true; if (!watching && !child) return true; await ask({ watch: watching }); return true; });
    ipcMain.on('ear-stream', (e, pcm) => { if (watching && own(e.senderFrame?.url) && pcm instanceof Float32Array && pcm.length < 32000) child?.postMessage({ stream: pcm, dir: DIR() }); });
    app.on('will-quit', kill);
  },
};
