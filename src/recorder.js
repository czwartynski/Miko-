// Nagrania notatek: dźwięk trzymany w IndexedDB pod identyfikatorem notatki, tylko w tym urządzeniu.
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
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ['audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 }), parts = [];
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise(ok => { rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); lock?.release?.().catch?.(() => {}); ok(new Blob(parts, { type: rec.mimeType })); }; });
  const at = Date.now(); rec.start(1000);
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  return { seconds: () => Math.round((Date.now() - at) / 1000), stop() { if (rec.state !== 'inactive') rec.stop(); return ended; } };
}
