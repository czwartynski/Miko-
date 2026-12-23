// Ruch ust z samego tekstu: przeglądarka nie daje dostępu do dźwięku syntezatora.
// Kształt ust: [otwarcie 0-1, szerokość 0-1, względny czas trwania]
const SHAPES = {
  a: [0.95, 0.62, 1.5], ą: [0.7, 0.3, 1.5], e: [0.62, 0.8, 1.3], ę: [0.55, 0.75, 1.3],
  i: [0.28, 1.0, 1.1], y: [0.36, 0.78, 1.1], o: [0.75, 0.22, 1.4], ó: [0.38, 0.06, 1.2], u: [0.38, 0.06, 1.2],
  m: [0, 0.5, 0.9], b: [0, 0.5, 0.8], p: [0, 0.5, 0.8], f: [0.1, 0.62, 0.8], w: [0.1, 0.62, 0.7],
  ł: [0.25, 0.1, 0.7], r: [0.3, 0.55, 0.7], l: [0.34, 0.6, 0.7],
};
const HISS = [0.18, 0.32, 1.1], OTHER = [0.22, 0.6, 0.75];
const DIGRAPHS = ['sz', 'cz', 'rz', 'dż', 'dź', 'dz', 'ch'];
const DIGIT = [[0.5, 0.75, 1.4], [0.2, 0.6, 0.8], [0.7, 0.4, 1.4], [0.2, 0.5, 0.8]];

export function visemes(text) {
  const out = [], s = text.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (DIGRAPHS.includes(s.slice(i, i + 2))) { out.push({ at: i, shape: HISS }); i++; }
    else if (/\d/.test(c)) DIGIT.forEach(shape => out.push({ at: i, shape }));
    else if (/[.,;:!?…–]/.test(c)) out.push({ at: i, shape: [0, 0.5, c === ',' ? 1.6 : 2.6] });
    else if (/\s/.test(c)) out.push({ at: i, shape: [0.12, 0.55, 0.45] });
    else if (/[śćźżsc]/.test(c)) out.push({ at: i, shape: [0.16, 0.7, 0.9] });
    else if (/\p{L}/u.test(c)) out.push({ at: i, shape: SHAPES[c] ?? OTHER });
  }
  return out;
}

export function createLipsync(setMouth) {
  let unit = 0.066, timer = 0, seq = [], idx = 0, started = 0, total = 0; // unit: sekundy na jednostkę
  function step() {
    if (idx >= seq.length) { setMouth(0, 0.5); return; }
    const { shape } = seq[idx++];
    setMouth(shape[0], shape[1]);
    timer = setTimeout(step, shape[2] * unit * 1000);
  }
  return {
    start(text) {
      clearTimeout(timer);
      seq = visemes(text); idx = 0; started = performance.now();
      total = seq.reduce((n, v) => n + v.shape[2], 0);
      step();
    },
    // Zdarzenie "boundary" syntezatora: doganiamy właściwe słowo.
    sync(charIndex) {
      const i = seq.findIndex(v => v.at >= charIndex);
      if (i >= 0 && Math.abs(i - idx) > 2) { clearTimeout(timer); idx = i; step(); }
    },
    // Po każdym pełnym zdaniu uczymy się tempa wybranego głosu.
    stop(finished = false) {
      clearTimeout(timer);
      if (finished && total > 25) {
        const real = (performance.now() - started) / 1000 / total;
        if (real > 0.03 && real < 0.16) unit = unit * 0.5 + real * 0.5;
      }
      seq = []; idx = 0; total = 0; setMouth(0, 0.5);
    },
  };
}
