// Krótki, wesoły dźwięk robota. Powstaje na miejscu, bez plików. Każde wywołanie brzmi trochę inaczej.
const TUNES = [[[520, 880, 0], [880, 1240, .13]], [[760, 560, 0], [560, 1100, .12], [1100, 1320, .24]], [[640, 960, 0], [640, 960, .15], [960, 1440, .27]], [[980, 700, 0], [700, 1180, .14]]];
export function chirp(audio, pick = Math.floor(Math.random() * TUNES.length)) {
  if (!audio) return 0;
  const out = audio.createGain(); out.gain.value = 0.16; out.connect(audio.destination);
  for (const [from, to, at] of TUNES[pick]) {
    const t = audio.currentTime + 0.01 + at, o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + 0.1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.14);
  }
  return 420; // ms do końca dźwięku
}
