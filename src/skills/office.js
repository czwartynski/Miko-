import { norm } from './util.js';
import { desktop } from '../native.js';
import { templates } from '../docs.js';
// Otwiera okna do pracy: dokumenty, poczta i teksty, rachunek ze zdjęcia, kopia zapasowa.
export default {
  name: 'biuro', direct: true, ui: true, description: 'Dokumenty, poczta i rachunki.', inputSchema: { type: 'object', properties: {} },
  match(text) {
    const t = norm(text).replace(/[.]$/, '');
    if (/^(prosze )?(zeskanuj|skanuj|zapisz|odczytaj|dodaj)( mi)? (ten |ta )?(paragon|fakture|rachunek)( ze zdjecia)?$/.test(t)) return { do: 'bill' };
    if (/^(prosze )?(zapytaj o|stresc|przeczytaj|przeanalizuj|sprawdz|otworz)( mi)? (ten |moj )?(plik|pdf|umowe|dokument)( pdf| word)?$/.test(t)) return { do: 'file' };
    if (/^(prosze )?((otworz|pokaz)( mi)? )?(moje )?(dokumenty|szablony)$/.test(t)) return { do: 'docs' };
    if (/^(prosze )?(zeskanuj|skanuj|skan|zrob skan)( mi)? ?(ten |nowy )?(dokumentu?|kartk[eai]|kartke|umowe|pismo|strony|dokumenty|do pdf)?( do pdf| jako pdf| w pdf)?$/.test(t)) return { do: 'scan' };
    const m = t.match(/^(?:prosze )?(?:zrob|utworz|przygotuj|stworz|wypelnij)(?: mi)? (?:nowy |nowe )?(?:dokument|szablon|plik word)(?: word)?[: ]*(.*)$/); if (m) return { do: 'docs', template: m[1] };
    const own = t.match(/^(?:prosze )?(?:zrob|utworz|przygotuj|stworz)(?: mi)? (.+?) z szablonu$/)?.[1]; if (own) return { do: 'docs', template: own };
    const p = t.match(/^(?:prosze )?(?:zrob|utworz|przygotuj)(?: mi)? (protokol(?: odbioru)?|pismo|umowe|zlecenie|przypomnienie o platnosci|oferte z pozycjami|notatke ze spotkania)$/)?.[1]; if (p) return { do: 'docs', template: p.startsWith('notatk') ? 'notatka' : p === 'umowe' ? 'umowa' : p === 'oferte z pozycjami' ? 'oferta z' : p };
    if (/^(prosze )?((otworz|pokaz) )?(poczta|poczte)$|^pomoz mi (z|w) (mailem|mailu|poczta|tekstem)/.test(t)) return { do: 'mail' };
    if (/^(prosze )?(odpisz|odpowiedz) na (tego |ten |te )?(maila?|wiadomosc)$|^(prosze )?(stresc|skroc|popraw|zrecenzuj|ocen|przetlumacz|pobierz|przeczytaj) (mi )?(ten |tego |zaznaczony |otwarty )?(mail|maila)$/.test(t)) return { do: 'mail', fetch: true };
    if (/^(prosze )?(zrob|zapisz|utworz) (kopie( zapasowa)?|backup)( danych)?$/.test(t)) return { do: 'backup' };
    return null;
  },
  run(i, ctx) {
    if (i.do === 'file') { ctx.openFile?.(); return { say: 'Wybierz plik i zadaj pytanie.' }; }
    if (i.do === 'scan') { ctx.openScan?.(); return { say: 'Zrób zdjęcia stron albo wybierz je z galerii.' }; }
    if (i.do === 'bill') { ctx.scanBill(); return { say: 'Zrób zdjęcie całego rachunku albo wybierz je z galerii.' }; }
    if (i.do === 'docs') { const t = i.template && templates().find(x => norm(x.name).startsWith(i.template)); ctx.openDocs({ template: t?.name }); return { say: t ? `Otwieram szablon: ${t.name}.` : 'Wybierz szablon.' }; }
    if (i.do === 'mail') { ctx.openMail('', i.fetch); return { say: i.fetch && desktop?.mail ? 'Pobieram zaznaczony mail. Wybierz, co mam z nim zrobić.' : 'Wklej treść maila i wybierz, co mam z nim zrobić.' }; }
    ctx.backup(); return { say: 'Przygotowuję kopię zapasową.' };
  },
};
