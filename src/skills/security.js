import { norm } from './util.js';
import { inspect, TITLE, ADVICE } from '../scam.js';
export default {
  name: 'kontrola_oszustwa',
  direct: true,
  description: 'Sprawdza treść SMS-a, maila lub link pod kątem typowych oznak oszustwa i listy ostrzeżeń CERT Polska. Brak oznak nie jest gwarancją.',
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'pełna treść wiadomości lub link' } }, required: ['text'], additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/[.]$/, '');
    if (/^sprawdz podejrzan\w+ (sms\w*|mail\w*|wiadomosc|link|plik|zalacznik)$|^(sprawdz|przeskanuj) (plik|zalacznik)( na wirusy| antywirusem)?$/.test(t) || /^(prosze )?((otworz|pokaz)( mi)? )?(bezpieczenstwo|ostrzezenia|zagrozenia|(jakie sa )?(aktualne |biezace |nowe )?(ostrzezenia|zagrozenia|oszustwa)( w sieci| w internecie)?)$/.test(t)) return { open: true };
    const m = text.match(/^(?:proszę\s+)?(?:(?:czy\s+)?(?:to|ten\s+(?:sms|mail|link|adres)|ta\s+(?:wiadomość|strona))\s+(?:to\s+|jest\s+|nie\s+jest\s+)*(?:oszustwo|bezpieczn\S+|podejrzan\S+|phishing|scam)|sprawdź(?:\s+mi)?\s+(?:czy\s+to\s+oszustwo|(?:ten\s+|tego\s+|tę\s+)?(?:sms\S*|mail\S*|link|adres|wiadomość|stronę)))\s*[:?,-]*\s*([\s\S]*)$/iu);
    return m ? m[1].trim().length > 3 ? { text: m[1].trim() } : { open: true } : null;
  },
  async run({ text, open }, ctx) {
    if (open || !text) { ctx.openSafety?.(); return { say: 'Wklej tu podejrzaną wiadomość, a ją sprawdzę.' }; }
    const r = await inspect(text);
    return { say: `${TITLE[r.level]}. ${r.why.slice(0, 2).join(' ')} ${ADVICE[r.level]}`.replace(/\s+/g, ' '), data: { ocena: TITLE[r.level], powody: r.why, porada: ADVICE[r.level], lista_cert: r.certChecked ? 'sprawdzona' : 'niesprawdzona' } };
  },
};
