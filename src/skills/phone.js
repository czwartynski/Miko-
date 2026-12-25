import { norm } from './util.js';
import { bestNames } from '../names.js';
import { showNumber, sosList } from '../sos.js';
import { allClients } from '../clients.js';
import { relatives } from '../memory.js';
import { isNative, Assistant } from '../native.js';
const NUM = /^\+?[\d -]{3,}$/;
export const cleanNumber = n => n.replace(/[^\d+]/g, ''); // bez * i #, żeby nie dało się wywołać kodu operatora
// Kontakty czytam dopiero na polecenie i nigdzie ich nie zapisuję ani nie wysyłam.
export async function people() { const mine = allClients().filter(c => c.phone).map(c => ({ name: c.name, number: c.phone })); return isNative ? [...mine, ...(await Assistant.contacts()).contacts] : mine; }
export function pickPeople(q, list) {
  const seen = new Set(); return bestNames(q, list).filter(p => { const k = `${norm(p.name)}|${cleanNumber(p.number).slice(-9)}`; return !seen.has(k) && seen.add(k); }).slice(0, 6);
}
// „żony”, „mojej mamy” -> osoby z pamięci: z numerem od razu, bez numeru szukam po imieniu w kontaktach.
export async function family(who) {
  const r = relatives(who); if (!r) return null; const known = r.list.filter(p => p.phone).map(p => ({ name: p.name, number: p.phone })); if (known.length || !r.list.length) return { rel: r.rel, hit: known, unknown: !r.list.length };
  const all = await people(); return { rel: r.rel, hit: r.list.flatMap(p => pickPeople(p.contact ?? p.name, all)).slice(0, 6) };
}
// Osoba do wyboru: nazwa, a pod nią mniejszą czcionką rodzaj i numer.
export const numberPick = (p, act) => ({ label: p.name, small: [p.kind, showNumber(p.number)].filter(Boolean).join(', '), ...act });
const open = url => window.open(url, '_blank', 'noopener');
// SMS tylko przygotowuję: wysyła go zawsze użytkownik w aplikacji do wiadomości.
export async function sms(number, body) { const to = cleanNumber(number ?? ''); if (isNative) await Assistant.sms({ number: to, body }); else open(`sms:${to}?body=${encodeURIComponent(body)}`); }
export function smsPicks(body, to, ctx) {
  const send = (x, label) => ({ label, ...(x ? { small: numberPick(x).small } : {}), run: () => sms(x?.number, body).catch(e => { console.warn(e); ctx.reply({ say: e.message }); }) });
  return [...(to ? [...[to, ...(to.more ?? [])].map(x => send(x, `SMS: ${x.name}`)), send(null, 'SMS do kogoś innego')] : [send(null, 'Wyślij SMS')]), { label: 'Kopiuj', run: () => navigator.clipboard.writeText(body).then(() => ctx.reply({ say: 'Skopiowane.' }), () => ctx.reply({ say: 'Nie udało się skopiować.' })) }];
}
// Adresat: ktoś z kontaktów albo kontakt awaryjny; null, gdy żadnego nie wpisano. Gdy pasuje kilka numerów, reszta jest w more, żeby użytkownik wybrał sam.
export async function smsTo(who) {
  const pack = ([a, ...more]) => a ? { ...a, ...(more.length ? { more } : {}) } : null; if (!who) return pack(sosList());
  const f = await family(who), hit = f?.hit.length ? f.hit : pickPeople(who, await people()); if (!hit.length) throw new Error(`Nie znalazłem w kontaktach: ${who}.`); return pack(hit);
}
const textOf = s => { const t = s.trim().replace(/^się\s+(\p{L}+)/iu, '$1 się'); return t.replace(/^\p{Ll}/u, c => c.toUpperCase()); }; // „że się spóźnię” -> „Spóźnię się”
export default {
  name: 'telefon', direct: true, ui: true, // ui: dzwonić może tylko użytkownik, nigdy AI z własnej inicjatywy
  description: 'Dzwoni do osoby z kontaktów.', inputSchema: { type: 'object', properties: {} },
  match(text) {
    const s = text.replace(/[.!?]+$/, '').match(/^(?:(?:miko|hej|proszę)[, ]+)*(?:napisz|wyślij)\s+(?:(sms-?a?|esemesa|smsa)\s+)?do\s+((?:moje[jgm]\w*\s+)?\p{L}+(?:\s+(?!że\s|ze\s)\p{Lu}\p{L}+)?)(?:\s*[,:]?\s+(?:że\s+)?(.+)|)$/iu); if (s && (s[1] || relatives(s[2]))) return { who: s[2], sms: true, body: textOf(s[3] ?? '') };
    const m = text.replace(/[.!?]+$/, '').match(/^(?:(?:miko|hej|proszę)[, ]+)*(?:zadzwoń|dzwoń|połącz mnie|wykonaj telefon|zatelefonuj)\s+(?:do|z|ze|na(?: numer)?|pod(?: numer)?)\s+(.+)$/iu); return m ? { who: m[1].trim() } : null;
  },
  async run({ who, sms: write, body }, ctx) {
    if (write) { const to = await smsTo(who); return { say: to.more ? `Pasuje kilka numerów. Do kogo wysłać${body ? `: ${body}` : ''}?` : body ? `SMS do: ${to.name}. Treść: ${body}` : `Otwieram SMS do: ${to.name}.`, picks: smsPicks(body, to, ctx).filter(p => body || p.label !== 'Kopiuj') }; }
    if (NUM.test(who)) return { say: `Dzwonię pod numer ${who}.`, call: { name: who, number: cleanNumber(who) } };
    if (/kontakt\w* awaryjn/.test(norm(who))) { const l = sosList(); return !l.length ? { say: 'Nie masz jeszcze kontaktu awaryjnego. Powiedz „Dodaj kontakt awaryjny” i podaj imię.' } : l.length === 1 ? { say: `Dzwonię: ${l[0].name}.`, call: l[0] } : { say: 'Do kogo zadzwonić?', picks: l.map(p => numberPick(p, { call: p })) }; }
    const q = who.replace(/^(pana|pani|firmy|klienta|klientki)\s+/iu, ''), f = await family(q), hit = f?.hit.length ? f.hit : pickPeople(q, await people());
    if (!hit.length && f) return { say: f.unknown ? `Nie wiem jeszcze, kto to. Powiedz na przykład: „Zapamiętaj, że ${f.rel.label} to Anna”.`.replace('Anna', f.rel.woman ? 'Anna' : 'Jan') : `Pamiętam tę osobę, ale nie mam numeru: ${f.rel.label}. Dodasz go w menu, w „Pamięć”.` };
    if (!hit.length) return { say: isNative ? `Nie znalazłem w kontaktach: ${q}.` : `Nie znalazłem numeru: ${q}. Na komputerze widzę tylko klientów z kartoteki.` };
    if (hit.length === 1) return { say: `Dzwonię: ${hit[0].name}.`, call: hit[0] };
    return { say: 'Pasuje kilka numerów. Który wybrać?', picks: hit.map(p => numberPick(p, { call: p })) };
  },
};
