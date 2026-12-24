// Rozumienie mowy bez internetu. Osobny proces, żeby okno nie zacinało się podczas liczenia. Model: NVIDIA Parakeet TDT 0.6B v3 (CC BY 4.0) przez sherpa-onnx.
const fs = require('node:fs'), path = require('node:path'), RATE = 16000, NEED = ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'];
let rec = null, vad = null, sherpa = null, dir = '', watching = false;
const send = m => process.parentPort.postMessage(m);
function load() {
  if (rec) return; sherpa ??= require('sherpa-onnx-node'); const f = n => path.join(dir, n), threads = Math.max(1, Math.min(4, Math.floor(require('node:os').cpus().length / 2)));
  rec = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f(NEED[0]), decoder: f(NEED[1]), joiner: f(NEED[2]) }, tokens: f(NEED[3]), numThreads: threads, provider: 'cpu', modelType: 'nemo_transducer' } });
}
const newVad = () => new sherpa.Vad({ sileroVad: { model: path.join(dir, 'silero_vad.onnx'), threshold: 0.5, minSilenceDuration: 0.6, minSpeechDuration: 0.25, windowSize: 512, maxSpeechDuration: 20 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 60);
const text = samples => { const s = rec.createStream(); s.acceptWaveform({ sampleRate: RATE, samples }); rec.decode(s); return rec.getResult(s).text.trim(); };
const pull = (v, f) => { while (!v.isEmpty()) { const s = v.front(false).samples; v.pop(); f(s); } };
function hear(pcm) {
  load(); if (pcm.length <= 25 * RATE) return text(pcm);
  const v = newVad(), out = []; // długie nagranie dzielę w miejscach ciszy
  for (let i = 0; i + 512 <= pcm.length; i += 512) { v.acceptWaveform(pcm.subarray(i, i + 512)); pull(v, s => out.push(text(s))); }
  v.flush(); pull(v, s => out.push(text(s))); return out.filter(Boolean).join(' ');
}
let rest = new Float32Array(0);
function stream(pcm) {
  if (!watching) return; load(); vad ??= newVad();
  const all = new Float32Array(rest.length + pcm.length); all.set(rest); all.set(pcm, rest.length); let i = 0;
  for (; i + 512 <= all.length; i += 512) vad.acceptWaveform(all.subarray(i, i + 512));
  rest = all.slice(i); pull(vad, s => { if (s.length < 14 * RATE) { const t = text(s); if (t) send({ heard: t }); } });
}
// Rozpakowanie: z archiwum .tar.bz2 biorę tylko cztery znane pliki.
function unpack(from, to) {
  return new Promise((ok, no) => {
    const bz = require('unbzip2-stream')(), total = fs.statSync(from).size; let buf = Buffer.alloc(0), file = null, left = 0, pad = 0, read = 0; const got = [];
    const src = fs.createReadStream(from, { highWaterMark: 1 << 20 }); src.on('data', d => { read += d.length; send({ unpack: read / total }); }); src.on('error', no); bz.on('error', no);
    bz.on('data', d => {
      try {
        buf = buf.length ? Buffer.concat([buf, d]) : d;
        while (buf.length) {
          if (left) { const n = Math.min(left, buf.length); if (file !== null) fs.writeSync(file, buf, 0, n); buf = buf.subarray(n); left -= n; if (!left && file !== null) { fs.closeSync(file); file = null; } continue; }
          if (pad) { const n = Math.min(pad, buf.length); buf = buf.subarray(n); pad -= n; continue; }
          if (buf.length < 512) break;
          const name = path.basename(buf.toString('utf8', 0, 100).replace(/\0.*$/s, '')), size = parseInt(buf.toString('ascii', 124, 136), 8) || 0, plain = buf[156] === 48 || buf[156] === 0; buf = buf.subarray(512);
          left = size; pad = (512 - size % 512) % 512; if (plain && size && NEED.includes(name)) { file = fs.openSync(path.join(to, name), 'w'); got.push(name); }
        }
      } catch (e) { src.destroy(); no(e); }
    });
    bz.on('end', () => got.length === NEED.length ? ok() : no(new Error('W archiwum brakuje plików.'))); src.pipe(bz);
  });
}
process.parentPort.on('message', async ({ data: m }) => {
  try {
    if (m.dir) dir = m.dir;
    if (m.unpack) { await unpack(m.unpack, m.dir); send({ id: m.id, ok: true }); }
    else if (m.pcm) send({ id: m.id, text: hear(m.pcm) });
    else if (m.stream) stream(m.stream);
    else if ('watch' in m) { watching = m.watch; vad = null; rest = new Float32Array(0); if (watching) load(); send({ id: m.id, ok: true }); }
  } catch (e) { console.error(e); send({ id: m.id, error: String(e?.message ?? e) }); }
});
