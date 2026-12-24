import { norm } from './util.js';
import { bestNames } from '../names.js';
import { settings } from '../settings.js';
import { allClients } from '../clients.js';
import { isNative, Assistant } from '../native.js';
const NUM = /^\+?[\d -]{3,}$/;
export const cleanNumber = n => n.replace(/[^\d+]/g, ''); // bez * i #, żeby nie dało się wywołać kodu operatora
// Kontakty czytam dopiero na polecenie i nigdzie ich nie zapisuję ani nie wysyłam.
export async function people() { const mine = allClients().filter(c => c.phone).map(c => ({ name: c.name, number: c.phone })); return isNative ? [...mine, ...(await Assistant.contacts()).contacts] : mine; }
export function pickPeople(q, list) {
  const seen = new Set(); return bestNames(q, list).filter(p => { const k = `${norm(p.name)}|${cleanNumber(p.number).slice(-9)}`; return !seen.has(k) && seen.add(k); }).slice(0, 6);
}
const open = url => window.open(url, '_blank', 'noopener');
// SMS tylko przygotowuję: wysyła go zawsze użytkownik w aplikacji do wiadomości.
export async function sms(number, body) { const to = cleanNumber(number ?? ''); if (isNative) await Assistant.sms({ number: to, body }); else open(`sms:${to}?body=${encodeURIComponent(body)}`); }
export function smsPicks(body, to, ctx) {
  const send = (x, label) => ({ label, run: () => sms(x?.number, body).catch(e => { console.warn(e); ctx.reply({ say: e.message }); }) });
  return [...(to ? [send(to, `SMS: ${to.name}`), send(null, 'SMS do kogoś innego')] : [send(null, 'Wyślij SMS')]), { label: 'Kopiuj', run: () => navigator.clipboard.writeText(body).then(() => ctx.reply({ say: 'Skopiowane.' }), () => ctx.reply({ say: 'Nie udało się skopiować.' })) }];
}
// Adresat: ktoś z kontaktów albo bliska osoba z ustawień; null, gdy żadnej nie wpisano.
export async function smsTo(who) {
  if (!who) return settings.sosPhone ? { name: settings.sosName || 'bliska osoba', number: settings.sosPhone } : null;
  const hit = pickPeople(who, await people()); if (!hit.length) throw new Error(`Nie znalazłem w kontaktach: ${who}.`); return hit[0];
}
export default {
  name: 'telefon', direct: true, ui: true, // ui: dzwonić może tylko użytkownik, nigdy AI z własnej inicjatywy
  description: 'Dzwoni do osoby z kontaktów.', inputSchema: { type: 'object', properties: {} },
  match(text) { const m = text.replace(/[.!?]+$/, '').match(/^(?:(?:miko|hej|proszę)[, ]+)*(?:zadzwoń|dzwoń|połącz mnie|wykonaj telefon|zatelefonuj)\s+(?:do|z|ze|na(?: numer)?|pod(?: numer)?)\s+(.+)$/iu); return m ? { who: m[1].trim() } : null; },
  async run({ who }) {
    if (NUM.test(who)) return { say: `Dzwonię pod numer ${who}.`, call: { name: who, number: cleanNumber(who) } };
    const q = who.replace(/^(pana|pani|firmy|klienta|klientki)\s+/iu, ''), hit = pickPeople(q, await people());
    if (!hit.length) return { say: isNative ? `Nie znalazłem w kontaktach: ${q}.` : `Nie znalazłem numeru: ${q}. Na komputerze widzę tylko klientów z kartoteki.` };
    if (hit.length === 1) return { say: `Dzwonię: ${hit[0].name}.`, call: hit[0] };
    return { say: 'Pasuje kilka numerów. Który wybrać?', picks: hit.map(p => ({ label: [p.name, p.kind, p.number].filter(Boolean).join(', '), call: p })) };
  },
};
