// Głos. Kolejka zdań: agent zaczyna mówić, zanim cała odpowiedź będzie gotowa.
import { settings } from './settings.js';

export const polishVoices = () => (globalThis.speechSynthesis?.getVoices() ?? []).filter(v => /^pl/i.test(v.lang));

function pickVoice(lang) {
  if (!/^pl/.test(lang)) { const own = (globalThis.speechSynthesis?.getVoices() ?? []).filter(v => v.lang.slice(0, 2).toLowerCase() === lang.slice(0, 2)); return own.find(v => v.lang.replace('_', '-') === lang) ?? own[0] ?? null; }
  const list = polishVoices();
  return list.find(v => v.voiceURI === settings.voice)
    ?? list.find(v => /natural|enhanced|premium|google/i.test(v.name)) ?? list[0] ?? null;
}

export function createSpeaker({ lipsync, onStart, onIdle }) {
  let claude = null, native = null, queue = [], busy = false, open = false, gen = 0, muted = false, paused = false, current = '';
  const hush = () => { globalThis.speechSynthesis?.cancel(); claude?.stop()?.catch?.(() => {}); native?.stopSpeaking(); lipsync.stop(); };

  const browserSay = (text, lang = 'pl-PL') => new Promise(done => {
    const synth = globalThis.speechSynthesis;
    if (!synth) return done(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = settings.rate;
    const v = pickVoice(lang); if (v) u.voice = v; else if (!/^pl/.test(lang) && synth.getVoices().length) return done(false);
    let started = false;
    // Gdy system nie ma głosu, zdarzenia mogą nigdy nie nadejść.
    let guard = setTimeout(() => finish(false), 4000);
    const finish = ok => { clearTimeout(guard); lipsync.stop(ok); done(ok); };
    u.onstart = () => {
      started = true; clearTimeout(guard);
      guard = setTimeout(() => finish(false), 6000 + text.length * 160);
      lipsync.start(text);
    };
    u.onboundary = e => lipsync.sync(e.charIndex);
    u.onend = () => finish(started); u.onerror = () => finish(false);
    synth.speak(u); synth.resume();
  });

  const claudeSay = async (text, lang = 'pl-PL') => {
    const off = claude.onState(e => { if (e.state === 'speaking') lipsync.start(text); });
    try { await claude.speak(text.slice(0, 2000), { language: lang.slice(0, 2), rate: Math.min(1.5, Math.max(0.7, settings.rate)) }); lipsync.stop(true); return true; }
    catch (e) { lipsync.stop(); if (e?.code === 'not_granted') claude = null; return false; }
    finally { typeof off === 'function' && off(); }
  };

  const nativeSay = async (text, lang = 'pl-PL') => {
    const a = await native.addListener('speakStart', () => lipsync.start(text));
    const b = await native.addListener('speakRange', e => lipsync.sync(e.start));
    try { await native.speak({ text, rate: settings.rate, lang }); lipsync.stop(true); return true; }
    catch { lipsync.stop(); return false; }
    finally { a.remove(); b.remove(); }
  };

  async function pump() {
    if (busy || paused) return;
    busy = true; const mine = gen;
    while (queue.length && mine === gen) {
      const text = current = queue.shift();
      onStart();
      if (muted) continue;
      const ok = await (claude ? claudeSay(text) : native ? nativeSay(text) : browserSay(text));
      if (!ok && mine === gen) await new Promise(r => setTimeout(r, 250));
    }
    if (mine !== gen) return;
    busy = false; current = '';
    if (!open) onIdle();
  }

  return {
    useClaude(t) { claude = t; },
    useNative(n) { native = n; },
    set muted(v) { muted = v; if (v) this.stop(); }, get muted() { return muted; },
    // iPhone pozwala mówić dopiero po dotknięciu ekranu.
    unlock() {
      if (this.unlocked || !globalThis.speechSynthesis) return;
      this.unlocked = true;
      const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
    },
    // Czyta wskazany tekst w podanym języku, także gdy Miko jest wyciszony, bo to wyraźna prośba. Zwraca false, gdy brak głosu.
    async say(text, lang) {
      this.stop(); const mine = gen, parts = [];
      for (const s of text.match(/[^.!?…\n]+[.!?…]*/g) ?? []) if (/[\p{L}\d]/u.test(s)) { if (parts.length && parts.at(-1).length + s.length < 180) parts[parts.length - 1] += s; else parts.push(s.trim()); }
      for (const p of parts) {
        onStart(); const ok = await (claude ? claudeSay(p, lang) : native ? nativeSay(p, lang) : browserSay(p, lang));
        if (mine !== gen) return true;
        if (!ok) { onIdle(); return false; }
      }
      onIdle(); return true;
    },
    begin() { this.stop(); open = true; },
    push(text) { const t = text.trim(); if (/[\p{L}\d]/u.test(t)) { queue.push(t); pump(); } },
    end() { open = false; if (!busy && !queue.length && !paused) onIdle(); },
    // Wstrzymanie: po wznowieniu Miko powtarza od początku zdanie, w którym przerwał.
    pause() { if (paused) return; paused = true; if (busy) { gen++; busy = false; if (current) queue.unshift(current); hush(); } },
    resume() { if (!paused) return; paused = false; if (queue.length) pump(); else if (!open) onIdle(); },
    stop() { gen++; queue = []; busy = false; open = false; paused = false; current = ''; hush(); },
  };
}

// Dzieli napływający tekst na zdania. Zwraca { push(delta), flush() }.
export function sentenceSplitter(emit) {
  let buf = '';
  const ABBR = /(?:^|\s)(?:np|m\.in|tzn|tzw|ok|godz|ul|dr|prof|św|nr|itp|itd|\d+)\.$/i;
  return {
    push(delta) {
      buf += delta;
      const re = /[.!?…]+["”)]*\s+|\n+/g;
      let m, from = 0;
      while ((m = re.exec(buf))) {
        const end = m.index + m[0].length, s = buf.slice(from, end).trim();
        if (s.length < 12 || ABBR.test(s)) continue;
        emit(s); from = end;
      }
      buf = buf.slice(from);
    },
    flush() { if (buf.trim()) emit(buf.trim()); buf = ''; },
  };
}
