// Losowanie hasła w przeglądarce. Nic nie jest zapisywane ani wysyłane.
export const SETS = { small: 'abcdefghijklmnopqrstuvwxyz', big: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', signs: '!@#$%&*+-=?_.' };
const LOOKALIKE = /[Il1O0o]/g;
export function pick(n, rnd = a => crypto.getRandomValues(a)) { const top = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do rnd(a); while (a[0] >= top); return a[0] % n; } // bez faworyzowania początku zestawu
export function password({ length = 20, small = true, big = true, digits = true, signs = true, clear = false } = {}) {
  const sets = Object.entries({ small, big, digits, signs }).filter(([, on]) => on).map(([k]) => clear ? SETS[k].replace(LOOKALIKE, '') : SETS[k]); if (!sets.length) return '';
  const all = sets.join(''), len = Math.max(8, Math.min(64, length)); let out;
  do out = Array.from({ length: len }, () => all[pick(all.length)]).join(''); while (!sets.every(s => [...out].some(c => s.includes(c)))); // z każdego zestawu choć jeden znak
  return out;
}
export const strength = (length, o) => { const n = Object.keys(SETS).filter(k => o[k]).reduce((a, k) => a + (o.clear ? SETS[k].replace(LOOKALIKE, '') : SETS[k]).length, 0), bits = length * Math.log2(n || 1); return bits < 60 ? 'Słabe' : bits < 80 ? 'Dobre' : bits < 110 ? 'Silne' : 'Bardzo silne'; };
