// Słuch. Trzy możliwości: dyktowanie claude.ai, rozpoznawanie mowy przeglądarki albo brak (wtedy zostaje klawiatura).
const SILENCE_MS = 1500;

export function createHearing({ onPartial, onDone, onError }) {
  let claude = null, native = null, active = null;

  function viaClaude() {
    let finals = '', partial = '', timer = 0, ended = false;
    const offs = [];
    const text = () => `${finals} ${partial}`.trim();
    const finish = async () => {
      if (ended) return; ended = true; clearTimeout(timer);
      try { await claude.stop(); } catch { /* już zatrzymane */ }
      offs.forEach(f => typeof f === 'function' && f());
      active = null; onDone(text());
    };
    const bump = () => { onPartial(text()); clearTimeout(timer); timer = setTimeout(finish, SILENCE_MS); };
    offs.push(claude.onPartial(e => { partial = e.text; bump(); }));
    offs.push(claude.onFinal(e => { finals = `${finals} ${e.text}`.trim(); partial = ''; onPartial(text()); }));
    offs.push(claude.onState(e => { if (e.state === 'idle' && (finals || partial)) setTimeout(finish, 150); }));
    timer = setTimeout(finish, 9000);
    claude.start().catch(err => {
      if (ended) return; ended = true; clearTimeout(timer); active = null;
      offs.forEach(f => typeof f === 'function' && f());
      if (err?.code === 'not_granted') claude = null;
      onError('denied');
    });
    return { stop: finish, abort() { ended = true; clearTimeout(timer); offs.forEach(f => typeof f === 'function' && f()); claude.stop()?.catch?.(() => {}); } };
  }

  function viaBrowser(Rec) {
    const rec = new Rec();
    rec.lang = 'pl-PL'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let text = '', failed = null, aborted = false, timer = 0;
    rec.onresult = e => {
      text = Array.from(e.results, r => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      onPartial(text);
      clearTimeout(timer); timer = setTimeout(() => rec.stop(), SILENCE_MS); // iOS sam nie zawsze kończy
    };
    rec.onerror = e => { failed = e.error; };
    rec.onend = () => {
      clearTimeout(timer); if (aborted) return; active = null;
      if (!text && failed && failed !== 'no-speech' && failed !== 'aborted')
        onError(failed === 'network' ? 'network' : failed === 'audio-capture' ? 'nomic' : 'denied');
      else onDone(text);
    };
    rec.start();
    return { stop: () => rec.stop(), abort() { aborted = true; clearTimeout(timer); rec.abort(); } };
  }

  // APK: WebView nie ma rozpoznawania mowy, więc robi to Android.
  function viaNative() {
    let done = false;
    const sub = native.addListener('partial', e => { if (!done) onPartial(e.text); });
    const clean = () => { done = true; Promise.resolve(sub).then(s => s.remove()); };
    native.listen({ lang: 'pl-PL' }).then(
      ({ text }) => { if (done) return; clean(); active = null; onDone(text ?? ''); },
      e => { if (done) return; clean(); active = null; onError(e?.code === 'network' ? 'network' : 'denied'); });
    return { stop: () => native.stopListening(), abort() { clean(); native.cancelListening(); } };
  }

  const Browser = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  let allowBrowser = true;
  return {
    useClaude(d) { claude = d; },
    useNative(n) { native = n; },
    disableBrowser() { allowBrowser = false; },
    get available() { return Boolean(claude || native || (allowBrowser && Browser())); },
    get active() { return Boolean(active); },
    start() {
      if (active) return true;
      if (!this.available) return false;
      try { active = claude ? viaClaude() : native ? viaNative() : viaBrowser(Browser()); return true; }
      catch { active = null; onError('denied'); return true; }
    },
    stop() { active?.stop(); },
    abort() { active?.abort(); active = null; },
  };
}
