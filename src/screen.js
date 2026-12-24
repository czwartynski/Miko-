// Nagrywanie ekranu (Windows, Mac) i przegląd zgód na Macu.
import { desktop } from './native.js';
const $ = id => document.getElementById(id), el = (t, p, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
export const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
// MP4 tylko z H.264, bo innego QuickTime i Windows nie otworzą
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42001f,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'];
export function createScreen({ before, tell }) {
  if (!desktop?.screen) return { available: false, open() {}, stop: () => false };
  const S = desktop.screen, win = desktop.platform === 'win32'; let pick = null, live = null, asked = false;
  const info = t => { $('scr-info').textContent = t; };
  $('scr-sound-row').hidden = !win;
  async function list() {
    pick = null; $('scr-start').disabled = true; $('scr-list').replaceChildren(); info('Szukam okien.');
    try {
      const all = await S.list(), perm = await S.perms();
      if (perm.mac && perm.screen !== 'granted') { info('Potrzebuję zgody Maca. W otwartych ustawieniach włącz Mika, potem zakończ go z ikonki na pasku menu i otwórz ponownie.'); $('scr-allow').hidden = false; if (!asked) { asked = true; S.allow('screen').catch(console.warn); } return; }
      $('scr-allow').hidden = true; info(all.length ? '' : 'Nie widzę żadnego ekranu.');
      $('scr-list').replaceChildren(...all.map(s => { const b = el('button', { type: 'button' }, el('img', { src: s.image, alt: '' }), el('span', { textContent: s.name })); b.setAttribute('aria-pressed', 'false'); b.onclick = () => { pick = s.id; for (const x of $('scr-list').children) x.setAttribute('aria-pressed', String(x === b)); $('scr-start').disabled = false; }; return b; }));
      $('scr-list').firstElementChild?.click();
    } catch (e) { console.warn(e); info('Nie udało się pobrać listy okien.'); }
  }
  async function start() {
    if (live || !pick) return; $('scr-start').disabled = true; let screen = null, mic = null, audio = null, opened = false;
    const clean = () => { for (const s of [screen, mic]) s?.getTracks().forEach(t => t.stop()); audio?.close().catch(() => {}); };
    try {
      const sound = win && $('scr-sound').checked;
      if ($('scr-mic').checked) try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { console.warn(e); throw new Error('Nie mam dostępu do mikrofonu. Zezwól na niego w ustawieniach systemu albo odznacz mikrofon.'); }
      await S.choose({ id: pick, sound }); screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 30 } }, audio: sound });
      const tracks = [...screen.getVideoTracks()], heard = [mic, screen].filter(s => s?.getAudioTracks().length);
      if (heard.length) { audio = new AudioContext(); const out = audio.createMediaStreamDestination(); for (const s of heard) audio.createMediaStreamSource(s).connect(out); tracks.push(...out.stream.getAudioTracks()); }
      const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(new MediaStream(tracks), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5e6 });
      await S.start(rec.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm'); opened = true;
      let queue = Promise.resolve(), broken = null; const at = Date.now();
      rec.ondataavailable = e => { if (e.data.size) queue = queue.then(async () => { if (!broken) await S.chunk(new Uint8Array(await e.data.arrayBuffer())); }).catch(err => { broken = err; console.warn(err); if (rec.state !== 'inactive') rec.stop(); }); };
      const tick = setInterval(() => { $('scr-time').textContent = clock(Math.round((Date.now() - at) / 1000)); }, 500);
      rec.onstop = async () => {
        clearInterval(tick); clean(); await queue; let name = null; try { name = await S.end(); } catch (e) { broken ??= e; } live = null; $('scr-bar').hidden = true;
        tell(broken ? { say: 'Nagrywanie zostało przerwane, bo nie mogłem dalej zapisywać pliku. Sprawdź wolne miejsce na dysku.' } : { say: 'Nagranie ekranu zapisane.', show: `Nagranie zapisane w folderze Miko, w Twoich filmach: ${name}`, picks: [{ label: 'Pokaż plik', run: () => S.show() }] });
      };
      screen.getVideoTracks()[0].onended = () => { if (rec.state !== 'inactive') rec.stop(); }; // zamknięto nagrywane okno
      live = rec; $('scr-time').textContent = '0:00'; $('scr-bar').hidden = false; rec.start(1000); $('dlg-screen').close(); desktop.hide();
    } catch (e) { console.warn(e); clean(); if (opened) S.end().catch(console.warn); $('scr-start').disabled = false; info(/mikrofon|okna/.test(e.message) ? e.message.replace(/^.*Error: /, '') : 'Nie udało się rozpocząć nagrywania.'); }
  }
  const stop = () => { if (!live || live.state === 'inactive') return false; live.stop(); return true; };
  $('scr-start').onclick = start; $('scr-stop').onclick = stop; $('scr-refresh').onclick = list; $('scr-allow').onclick = () => S.allow('screen').catch(console.warn);
  return { available: true, stop, open() { if (live) return tell({ say: 'Już nagrywam. Powiedz „zatrzymaj nagrywanie”, gdy skończysz.' }); before(); if (!$('dlg-screen').open) $('dlg-screen').showModal(); list(); } };
}
const STATE = { granted: 'Włączone', denied: 'Wyłączone', restricted: 'Zablokowane przez administratora', 'not-determined': 'Jeszcze nie pytałem' };
const PERMS = [['microphone', 'Mikrofon', 'rozmowa, dyktowanie i nagrania'], ['camera', 'Aparat', 'pokazywanie rzeczy Mikowi'], ['screen', 'Nagrywanie ekranu', 'po zmianie otwórz Mika ponownie'], ['automation', 'Poczta', 'pobieranie zaznaczonego maila'], ['files', 'Pliki i foldery', 'pliki wskazujesz sam, więc zwykle nic nie trzeba zmieniać']];
export async function showPermissions(box) {
  if (desktop?.platform !== 'darwin' || !desktop.screen) return; const s = await desktop.screen.perms(); box.hidden = false;
  box.querySelector('div').replaceChildren(...PERMS.map(([k, name, why]) => {
    const b = el('button', { type: 'button', textContent: s[k] === 'not-determined' && k !== 'screen' ? 'Zezwól' : 'Ustawienia' }); b.setAttribute('aria-label', `${name}: ${b.textContent}`);
    b.onclick = async () => { b.disabled = true; try { await desktop.screen.allow(k); } catch (e) { console.warn(e); } showPermissions(box).catch(console.warn); };
    return el('div', { className: 'perm' }, el('p', {}, el('strong', { textContent: name }), el('span', { textContent: `${s[k] ? `${STATE[s[k]] ?? 'Nie wiem'}, ` : ''}${why}` })), b);
  }));
}
