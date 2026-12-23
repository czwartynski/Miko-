import { norm, plural } from './util.js';
import { isNative, Assistant } from '../native.js';
const WORDS = { jedna: 1, jeden: 1, minute: 1, dwie: 2, dwa: 2, trzy: 3, cztery: 4, piec: 5, dziesiec: 10, pietnascie: 15, dwadziescia: 20, trzydziesci: 30, 'pol godziny': 30 };
export const human = s => s % 3600 === 0 ? `${s / 3600} ${plural(s / 3600, 'godzina', 'godziny', 'godzin')}` : s % 60 === 0 ? `${s / 60} ${plural(s / 60, 'minuta', 'minuty', 'minut')}` : `${s} ${plural(s, 'sekunda', 'sekundy', 'sekund')}`;
let timers = [];
export default {
  name: 'minutnik',
  description: isNative ? 'Ustawia minutnik w systemowej aplikacji Zegar.' : 'Ustawia minutnik lub przypomnienie. Działa tylko, dopóki aplikacja jest otwarta na ekranie.',
  inputSchema: { type: 'object', properties: { seconds: { type: 'integer' }, label: { type: 'string', description: 'o czym przypomnieć' } }, required: ['seconds'], additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/(anuluj|wylacz|zatrzymaj|usun).*(minutnik|timer|przypomn)/.test(t)) return { cancel: true };
    if (!/minutnik|timer|przypomnij|odlicz|stoper/.test(t)) return null;
    const m = t.match(/(\d+)\s*(sek|min|godz)/), w = Object.keys(WORDS).reverse().find(k => t.includes(k));
    if (!m && !w) return null;
    const unit = m?.[2] ?? (w === 'pol godziny' ? 'min' : t.match(/sek|min|godz/)?.[0] ?? 'min');
    const seconds = (m ? Number(m[1]) : WORDS[w]) * { sek: 1, min: 60, godz: 3600 }[unit];
    const label = text.match(/przypomnij(?: mi)?.*?(?:żeby|o|że)\s+(?!\d)(.+?)(?:\s+za\s+.*)?[.!?]*$/i)?.[1];
    return { seconds, label };
  },
  async run({ seconds, label, cancel }, ctx) {
    if (cancel && isNative) { await Assistant.showTimers(); return { say: 'Otwieram minutniki w telefonie.' }; }
    if (cancel) { const n = timers.length; timers.forEach(clearTimeout); timers = []; return { say: n ? 'Minutnik wyłączony.' : 'Żaden minutnik nie działa.' }; }
    if (!(seconds > 0 && seconds <= 86400)) return { say: 'Mogę odliczać od jednej sekundy do doby.' };
    if (isNative) { await Assistant.setTimer({ seconds, label: label ?? '' }); return { say: `Gotowe, odliczam: ${human(seconds)}.`, gesture: 'nod' }; }
    ctx.keepAwake();
    const id = setTimeout(() => { timers = timers.filter(t => t !== id); ctx.announce(label ? `Przypominam: ${label}.` : `Czas minął! ${human(seconds)}.`); }, seconds * 1000);
    timers.push(id);
    return { say: `Gotowe, odliczam: ${human(seconds)}.${label ? ` Przypomnę: ${label}.` : ''} Zostaw mnie otwartego na ekranie.` };
  },
};
