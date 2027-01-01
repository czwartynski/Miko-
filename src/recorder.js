// Nagrania notatek: dźwięk trzymany w IndexedDB pod identyfikatorem notatki, tylko w tym urządzeniu.
// Nagranie -> WAV 16 kHz mono (base64), taki format przyjmuje Gemini. Długie nagrania idą w częściach po 5 minut.
export async function samples(blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000), src = await ctx.decodeAudioData(await blob.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(src.duration * 16000)), 16000), node = off.createBufferSource();
  node.buffer = src; node.connect(off.destination); node.start();
  return (await off.startRendering()).getChannelData(0);
}
export const toWav = async blob => wav(await samples(blob));
export async function toWavs(blob, seconds = 300) {
  const pcm = await samples(blob), out = [];
  for (let i = 0; i < pcm.length; i += seconds * 16000) out.push(wav(pcm.subarray(i, i + seconds * 16000)));
  return out;
}
function wav(pcm) {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const s = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  const bytes = new Uint8Array(v.buffer); let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
}
const db = () => new Promise((ok, no) => {
  if (!globalThis.indexedDB) return no(new Error('Tu nie mogę przechowywać nagrań.'));
  const r = indexedDB.open('android-agent', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('audio');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, f) {
  const d = await db();
  try { return await new Promise((ok, no) => { const t = d.transaction('audio', mode), q = f(t.objectStore('audio')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { d.close(); }
}
export const putAudio = (id, blob) => run('readwrite', s => s.put(blob, id));
export const getAudio = id => run('readonly', s => s.get(id));
export const deleteAudio = id => run('readwrite', s => s.delete(id));

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
// Film: kamera jest włączona od podglądu, a nagrywa się dopiero na życzenie. H.264 otworzy każdy telefon i komputer.
const FILM = ['video/mp4;codecs=avc1.42001f,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
export const openFilm = facing => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { max: 30 } } });
export function recordFilm(stream) {
  const type = FILM.find(t => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 1.5e6, audioBitsPerSecond: 64000 }), parts = [], at = Date.now();
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; const ended = new Promise(ok => { rec.onstop = () => ok(new Blob(parts, { type: rec.mimeType.split(';')[0] })); }); rec.start(1000);
  return { ended, seconds: () => Math.round((Date.now() - at) / 1000), stop() { if (rec.state !== 'inactive') rec.stop(); return ended; } };
}
export async function startRecording({ onLevel } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ['audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 }), parts = [];
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  let meter = 0, audio = null;
  if (onLevel) {
    audio = new AudioContext(); const an = audio.createAnalyser(), buf = new Float32Array(an.fftSize = 1024); audio.createMediaStreamSource(stream).connect(an);
    meter = setInterval(() => { an.getFloatTimeDomainData(buf); onLevel(Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length)); }, 100);
  }
  const ended = new Promise(ok => { rec.onstop = () => { clearInterval(meter); audio?.close(); stream.getTracks().forEach(t => t.stop()); lock?.release?.().catch?.(() => {}); ok(new Blob(parts, { type: rec.mimeType })); }; });
  const at = Date.now(); rec.start(1000);
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  return { seconds: () => Math.round((Date.now() - at) / 1000), stop() { if (rec.state !== 'inactive') rec.stop(); return ended; } };
}
