// Komputer: rozumienie mowy bez internetu i „Hej Miko”. Dźwięk nie opuszcza komputera.
import { desktop } from './native.js';
import { settings, saveSettings } from './settings.js';
const E = desktop?.ear, $ = id => document.getElementById(id);
let now = { step: 'none' };
export const earReady = () => now.step === 'ready';
export const hearLocal = pcm => E.hear(pcm);
// „Hej Miko, która godzina?” -> „która godzina?”; samo „Hej Miko” -> ''; brak wołania -> null. Model słyszy też „Micho” albo „Mika”.
export function wakeWord(text) {
  const m = String(text).trim().match(/^(?:hej|hey|ej|okej|ok|halo)[\s,.!-]+(?:mi+[kc]h?k?[oau]|miku|mikro|nico)(?![\p{L}])[\s,.!?-]*(.*)$/iu); return m ? m[1].trim() : null;
}
export function createEar({ idle, onWake, onChange }) {
  if (!E) return { available: false };
  let mic = null, audio = null, wanted = false, turning = Promise.resolve(); const info = t => { $('ear-info').textContent = t; };
  const pct = p => `${Math.round((p ?? 0) * 100)}%`;
  function paint() {
    const s = now.step, busy = s === 'get' || s === 'unpack'; $('ear').hidden = s === 'no'; $('ear-get').hidden = busy || s === 'ready'; $('ear-stop').hidden = !busy; $('ear-del').hidden = $('ear-hey-row').hidden = s !== 'ready';
    info(s === 'get' ? `Pobieram: ${pct(now.part)}.` : s === 'unpack' ? `Rozpakowuję: ${pct(now.part)}. To potrwa kilka minut.` : s === 'ready' ? 'Gotowe. Rozumiem mowę bez internetu i bez klucza.' : s === 'error' ? now.why : 'Pobierz raz około 490 MB, a będę rozumieć mowę bez klucza i bez internetu. Zajmuje to około 700 MB na dysku i 1 GB pamięci podczas słuchania.');
    $('ear-hey').checked = settings.hey === true; $('ear-till').hidden = !(settings.hey && settings.heyTill); $('ear-till').textContent = settings.heyTill ? `Słucham do ${new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(settings.heyTill)}.` : '';
    E.hey({ step: s, on: settings.hey === true && s === 'ready', till: settings.heyTill, minutes: settings.heyMinutes });
  }
  // minuty: 0 wyłącza, -1 słucha cały czas, inna liczba wyłącza mikrofon po tym czasie
  function listenFor(minutes) { const on = minutes !== 0, timed = minutes > 0; saveSettings({ hey: on, heyTill: timed ? Date.now() + minutes * 6e4 : 0, heyMinutes: timed ? minutes : 0 }); paint(); return hey(); }
  const expire = () => { if (settings.hey && settings.heyTill && settings.heyTill <= Date.now()) listenFor(0); };
  const set = s => { const was = now.step; now = s ?? { step: 'none' }; paint(); if (was !== now.step) { onChange?.(); hey(); } };
  async function open() {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); audio = new AudioContext({ sampleRate: 16000 }); await audio.audioWorklet.addModule('./ucho.js');
    const node = new AudioWorkletNode(audio, 'ucho', { numberOfOutputs: 0 }); audio.createMediaStreamSource(mic).connect(node); node.port.onmessage = e => { if (idle()) E.stream(e.data); };
  }
  function close() { mic?.getTracks().forEach(t => t.stop()); audio?.close().catch(() => {}); mic = audio = null; }
  const hey = () => (turning = turning.then(async () => {
    const on = settings.hey === true && earReady(); if (on === wanted) return; wanted = on;
    try { if (on) { if (!await E.watch(true)) throw new Error('brak modelu'); await open(); } else { close(); await E.watch(false); } }
    catch (e) { console.warn(e); wanted = false; close(); E.watch(false).catch(() => {}); if (on) { const why = 'Nie mogę słuchać „Hej Miko”, bo nie mam dostępu do mikrofonu.'; saveSettings({ hey: false, heyTill: 0 }); paint(); info(why); desktop.notify(why); } }
  }));
  expire(); setInterval(expire, 15000); E.onHey(m => listenFor(Number(m) || 0)); // z menu przy zegarze
  E.onState(set); E.state().then(set, console.warn);
  E.onLost(() => { wanted = false; close(); setTimeout(hey, 3000); });
  E.onHeard(t => { if (!wanted || !idle()) return; const q = wakeWord(t); if (q !== null) onWake(q); });
  $('ear-get').onclick = () => E.get().catch(console.warn); $('ear-stop').onclick = () => E.stop().catch(console.warn);
  $('ear-del').onclick = () => { listenFor(0).then(() => E.remove()).catch(console.warn); };
  $('ear-hey').onchange = e => { listenFor(e.target.checked ? -1 : 0); };
  return { available: true, listenFor, get on() { return settings.hey === true && earReady(); }, open() { $('ear').scrollIntoView({ block: 'center' }); } };
}
