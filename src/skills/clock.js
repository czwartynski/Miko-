// Godzina powiedziana słowami albo zapisana inaczej niż 6:20. Rozpoznawanie mowy potrafi zwrócić „szósta dwadzieścia”, „6 dwadzieścia”, „6,20” albo „620”,
// a bez zamiany minuty by zginęły. Działa tylko w zdaniach o budziku, przypomnieniach i terminach.
import { norm } from './util.js';
const ORD = ['', 'pierwsz', 'drug', 'trzec', 'czwart', 'piat', 'szost', 'siodm', 'osm', 'dziewiat', 'dziesiat', 'jedenast', 'dwunast', 'trzynast', 'czternast', 'pietnast', 'szesnast', 'siedemnast', 'osiemnast', 'dziewietnast', 'dwudziest'];
const ONE = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'piec', 'szesc', 'siedem', 'osiem', 'dziewiec'], CARD = ['', 'pierwsza', 'dwie', 'trzy', 'cztery', 'piec', 'szesc', 'siedem', 'osiem', 'dziewiec', 'dziesiec', 'jedenascie', 'dwanascie'];
const TEEN = ['dziesiec', 'jedenascie', 'dwanascie', 'trzynascie', 'czternascie', 'pietnascie', 'szesnascie', 'siedemnascie', 'osiemnascie', 'dziewietnascie'], TENS = { dwadziescia: 20, trzydziesci: 30, czterdziesci: 40, piecdziesiat: 50 };
const ABOUT = /budzik|obudz|zbudz|\bbudz\b|pobudk|\bwsta[cj]|przypom|spotkani|kalendarz|\bumow|zaplanuj|wizyt|nie przeszkadz|cisz[aey]|skrot|nawyk/, OTHER = /^(?:miko[, ]+)?(?:(?:zapisz|zrob|dodaj|nowa)(?: mi)? notat|zanotuj|napisz|wyslij|przetlumacz|jak (?:jest|powiedziec))/;
const ALARM = /budzik|obudz|zbudz|\bbudz\b|pobudk|\bwstac/, PREP = /^(?:na|o|od|do|przed|godzin\p{L}*)$/u;
const COUNTED = /^(?:min|sek|zl|proc|tab|kaps|sztuk|jaj|raz|osob|dni|kg|gram|dag|litr|ml|mg|km|metr|stron|euro|dolar|pomp|przysiad|krok)/; // „o 6 20 tabletek” to nie 6:20
const clean = w => norm(w).replace(/[.,;:]+$/, '');
function hour(w, i, ending) {
  const at = s => { const n = ORD.findIndex((o, k) => k && new RegExp(`^${o}i?(?:${ending})$`).test(s ?? '')); return n > 0 ? n : 0; }, a = at(w[i]); if (!a) return null;
  const b = a === 20 ? at(w[i + 1]) : 0; return b && b < 4 ? { h: 20 + b, n: 2 } : { h: a, n: 1 };
}
function minute(w, i, small) {
  const a = w[i] ?? ''; if (/^[0-5]\d$/.test(a) || (small && /^\d$/.test(a))) return { m: Number(a), n: 1 };
  if (a === 'zero') { const u = /^\d$/.test(w[i + 1] ?? '') ? Number(w[i + 1]) : ONE.indexOf(w[i + 1] || '-'); return u > 0 ? { m: u, n: 2 } : w[i + 1] === 'zero' ? { m: 0, n: 2 } : null; }
  if (TEEN.includes(a)) return { m: 10 + TEEN.indexOf(a), n: 1 }; if (small && ONE.indexOf(a || '-') > 0) return { m: ONE.indexOf(a), n: 1 }; if (small && a === 'kwadrans') return { m: 15, n: 1 };
  if (TENS[a]) { const u = ONE.indexOf(w[i + 1] || '-'); return u > 0 ? { m: TENS[a] + u, n: 2 } : { m: TENS[a], n: 1 }; } return null;
}
export function spokenTime(raw) {
  const all = norm(raw); if (!ABOUT.test(all) || OTHER.test(all)) return raw;
  const src = raw.normalize('NFC').trim().split(/\s+/), w = src.map(clean), alarm = ALARM.test(all), out = [];
  const put = (h, m, last, prep) => out.push(`${prep && !PREP.test(clean(out.at(-1) ?? '')) ? 'o ' : ''}${h}:${String(m).padStart(2, '0')}${src[last].match(/[.,;:!?]+$/)?.[0] ?? ''}`);
  for (let i = 0; i < w.length; i++) {
    const prep = PREP.test(w[i - 1] ?? ''), skip = k => /^min/.test(w[k] ?? '') ? k + 1 : k;
    if (w[i] === 'za') { // „za dwadzieścia siódma”
      const m = minute(w, i + 1, true), k = m && skip(i + 1 + m.n), h = m && hour(w, k, 'a'); if (h && m.m) { put((h.h + 23) % 24, 60 - m.m, k + h.n - 1, true); i = k + h.n - 1; continue; }
    }
    const p = minute(w, i, true); if (p) { // „dwadzieścia po szóstej”, „20 po 6”
      const k = skip(i + p.n), d = prep && /^\d{1,2}$/.test(w[k + 1] ?? '') && Number(w[k + 1]) < 24 ? { h: Number(w[k + 1]), n: 1 } : null, h = w[k] === 'po' ? hour(w, k + 1, 'ej') ?? d : null; if (h) { put(h.h, p.m, k + h.n, true); i = k + h.n; continue; }
    }
    const one = prep && src[i].match(alarm ? /^(\d{1,2})(?:[,-]|(?=\d\d\D*$))([0-5]\d)[.,;:!?]*$/ : /^(\d{1,2}),([0-5]\d)[.,;:!?]*$/); if (one && Number(one[1]) < 24 && !COUNTED.test(w[i + 1] ?? '')) { put(Number(one[1]), Number(one[2]), i); continue; }
    const card = alarm && prep ? CARD.indexOf(w[i] || '-') : 0, h = hour(w, i, 'a|ej') ?? (prep && /^\d{1,2}$/.test(w[i]) && Number(w[i]) < 24 ? { h: Number(w[i]), n: 1 } : card > 0 ? { h: card, n: 1 } : null);
    if (h && !/[,;]$/.test(src[i + h.n - 1])) {
      let k = i + h.n; const sep = /^(?:i|h|godzin\p{L}*|minut\p{L}*)$/u.test(w[k] ?? '') ? w[k++] : '', m = minute(w, k), end = m && k + m.n, min = /^min/.test(w[end] ?? '');
      if (m && (sep !== 'i' || min) && (min ? sep || alarm : !COUNTED.test(w[end] ?? ''))) { put(h.h, m.m, min ? end : end - 1, true); i = min ? end : end - 1; continue; }
    }
    out.push(src[i]);
  }
  return out.join(' ');
}
