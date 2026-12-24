// „Znajdź u mnie pralka”, „Poszukaj wszędzie Kowalski”, „Gdzie zapisałem numer polisy?”.
import { search } from '../find.js';
import { plural } from './util.js';
export default {
  name: 'szukaj_u_mnie', local: true, direct: true, description: 'Szuka tekstu w notatkach, listach, przypomnieniach, klientach, ważnych datach i wydatkach użytkownika.',
  inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false },
  match(raw) {
    const t = raw.normalize('NFC').replace(/[?!.„”"]+$/g, '').replace(/^(?:(?:miko|hej|proszę)[, ]+)*/i, '').trim();
    if (/^(otwórz |włącz )?(szukaj|wyszukiwarka|wyszukiwarkę|szukaj u mnie|szukaj wszędzie)$/i.test(t)) return { text: '' };
    const m = t.match(/^(?:znajdź|szukaj|poszukaj|wyszukaj|przeszukaj)(?: mi)? (?:u mnie|wszędzie|w miko|w moich (?:rzeczach|danych|zapiskach|notatkach i listach)|w całym miko)[: ]+(.+)$/iu) ?? t.match(/^(?:znajdź|szukaj|poszukaj|wyszukaj)(?: mi)? (.+?) (?:u mnie|wszędzie|w moich (?:rzeczach|danych|zapiskach))$/iu) ?? t.match(/^gdzie (?:ja )?(?:mam )?(?:zapisał[ae]m|zanotował[ae]m|zapisane|zapisany|zapisaną|zapisany)\s+(.+)$/iu);
    return m ? { text: m[1].trim() } : null;
  },
  run({ text }, ctx) {
    const hit = text ? search(text) : []; ctx.openFind?.(text); if (!text) return { say: 'Czego szukamy?' };
    return { say: hit.length ? `Mam ${hit.length} ${plural(hit.length, 'trafienie', 'trafienia', 'trafień')}. ${hit[0].kind}: ${hit[0].text}.` : `Nie znalazłem u Ciebie: ${text}.`, data: hit.slice(0, 15).map(({ kind, text, small, full }) => ({ kind, text, opis: full?.slice(0, 1500) ?? small })) };
  },
};
