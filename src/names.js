// Dopasowanie odmienionych imion i nazwisk: "Ani" -> Ania, "Marka" -> Marek, "Kowalskiego" -> Kowalski.
import { norm } from './skills/util.js';
const words = s => norm(s).split(/[^\p{L}\d]+/u).filter(Boolean);
const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
const bones = s => s.replace(/[aeiouy]/g, ''); // Marka i Marek różnią się tylko samogłoską
export function wordScore(w, x) { // 0 = to nie to słowo
  if (w === x) return 10;
  const c = common(w, x), a = bones(w), b = bones(x);
  if (c < Math.max(2, Math.min(w.length, x.length) - 2) || c < Math.min(3, w.length) || c < w.length - 4 || Math.abs(w.length - x.length) > 4 || x.length - c > 2) return 0;
  return 4 + (a === b ? 3 : common(a, b) === Math.min(a.length, b.length) ? 2 : 0) - Math.abs(w.length - x.length) * 0.25;
}
export function nameScore(query, name) {
  const q = words(query), n = words(name); if (!q.length) return 0;
  let sum = 0; for (const w of q) { const s = Math.max(0, ...n.map(x => wordScore(w, x))); if (!s) return 0; sum += s; }
  return sum / q.length;
}
// Najlepsze trafienia: jedno, gdy wyraźnie wygrywa, albo kilka do wyboru.
export function bestNames(query, list, by = x => x.name) {
  const hit = list.map(x => ({ x, s: nameScore(query, by(x)) })).filter(h => h.s).sort((a, b) => b.s - a.s);
  return hit.filter(h => h.s >= hit[0].s - 0.5).map(h => h.x);
}
const END = /^(|a|e|i|o|u|y|ie|em|iem|im|ym|om|ow|owi|owie|ami|imi|ach|ich|ych|ego|iego|emu|iemu|ej|iej)$/;
// Czy tekst wspomina tę osobę lub firmę (liczy się nazwisko, czyli ostatnie słowo nazwy).
export function mentions(text, name) {
  const last = words(name).filter(w => w.length > 2 && !/^(sp|zoo|spolka|firma)$/.test(w)).at(-1); if (!last) return false;
  const stem = /[aeiouy]$/.test(last) && last.length > 4 ? last.slice(0, -1) : last;
  const stems = /[^aeiouy]ek$/.test(last) ? [stem, `${last.slice(0, -2)}k`] : [stem]; // Kwiatek, Kwiatka
  return words(text).some(w => stems.some(s => w.startsWith(s) && END.test(w.slice(s.length))));
}
