// „Zatankowałem 40 litrów za 260 zł przy 123400 km”, „Wymieniłem olej przy 123 tys. km”, „Naprawa auta: klocki 450 zł”, „Ile pali auto?”, „Kiedy wymieniałem klocki?”.
import { core, norm } from './util.js';
import { money } from '../expenses.js';
import { allCar, carNote, costs, describe, lastKm, oilDue, oilText, parseKm, parseLitres, planCar, putCar, removeCar, thousands, usageText } from '../car.js';
import { parseMoney } from '../bills.js';
const SUM = /(?:za\s+)?(\d[\d ]*(?:[.,]\d{1,2})?)\s*(?:zł\p{L}*|pln)(?=[\s,.;]|$)/iu, KM = /[\s,]*(?:przy\s+(?:przebiegu\s+)?|przebieg(?:u)?[: ]+|na liczniku\s+|stan licznika[: ]+)(\d[\d .]*(?:,\d+)?(?:\s*tys\p{L}*\.?)?)\s*(?:km|kilometr\p{L}*)?(?=[\s,.;]|$)|[\s,]*(?:przy\s+)?(\d[\d ]{3,}|\d+(?:,\d+)?\s*tys\p{L}*\.?)\s*(?:km|kilometr\p{L}*)(?=[\s,.;]|$)/iu, LIT = /(\d+(?:[.,]\d{1,2})?)\s*(?:l|litr\p{L}*)(?=[\s,.;]|$)/iu;
const PART = /\b(klock|tarcz|opon|akumulator|rozrzad|filtr|swiec|zarow|amortyzator|sprzegl|hamul|pasek|paska|wycieracz|chlodnic|wydech|tlumik|zawiesz|wahacz|lozysk|uszczelk|alternator|rozruszn|plyn)/, CAR = /\b(auto|auta|aucie|autem|samochod\w*)\b/;
const cutKm = s => { const m = s.match(KM); return [m ? parseKm(m[1] ?? m[2]) : null, m ? s.replace(m[0], ' ').replace(/\s+/g, ' ').trim() : s]; }, cutSum = s => { const m = s.match(SUM); return [m ? parseMoney(m[1]) : 0, m ? s.replace(m[0], ' ').replace(/\s+/g, ' ').trim() : s]; };
const tidy = s => s.replace(/^[\s,:;-]+|[\s,:;-]+$/g, '').replace(/^(?:w (?:aucie|samochodzie)|auta|samochodu)[\s:,]*/iu, '').replace(/[\s,]+(?:w (?:aucie|samochodzie)|za|przy)$/iu, '').trim();
export default {
  name: 'dziennik_auta', local: true, direct: true, description: 'Dziennik auta: add (kind fuel, oil, repair albo km; km, litres, cost, what), usage (spalanie), oil (kiedy wymiana oleju), cost (koszty w tym roku), find (kiedy była naprawa, what).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'usage', 'oil', 'cost', 'find'] }, kind: { type: 'string', enum: ['fuel', 'oil', 'repair', 'km'] }, km: { type: 'number' }, litres: { type: 'number' }, cost: { type: 'number' }, what: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[„”"]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').replace(/^(?:(?:miko|hej|proszę)[, ]+)+/iu, ''), t = core(text);
    if (/^(otworz |moj |pokaz )*(dziennik (auta|samochodu)|ksiazka serwisowa|naprawy( auta| samochodu)?|historia (napraw|auta|samochodu)( auta| samochodu)?)$/.test(t)) return { action: 'open', ...(/napraw/.test(t) ? { only: 'fix' } : {}) };
    if (/^(ile|jak duzo) (srednio )?(mi )?(pali|spala)( mi)?( srednio)?( moje?)? (auto|samochod)$|^(jakie (mam |jest )?)?(srednie )?spalanie( auta| samochodu)?$/.test(t)) return { action: 'usage' };
    if (/^kiedy( mam| musze| trzeba| jest| bedzie| nastepna| wypada)* (wymiana oleju|wymienic olej|wymiane oleju)( w aucie| w samochodzie)?$|^(za )?ile (km |kilometrow )?(zostalo )?do wymiany oleju$/.test(t)) return { action: 'oil' };
    if (/^ile (kosztuje|kosztowalo|wydal[ae]m)( mnie)?( na)?( moje)? (auto|samochod|utrzymanie auta)( w tym roku)?$/.test(t)) return { action: 'cost' };
    const past = text.match(/^(?:kiedy|ostatni raz kiedy)(?: ostatnio| ostatni raz)? (?:wymieni\p{L}+|zmieni\p{L}+|naprawi\p{L}+|był\p{L}* (?:wymieni\p{L}+|naprawi\p{L}+)|robił[ae]m)(?: ostatnio)? (.+)$/iu); if (past) { const q = tidy(past[1]); if (/^olej/iu.test(q) || PART.test(norm(q)) || CAR.test(norm(past[1])) || found(q).length) return { action: 'find', what: q }; }
    if (/^(ile|czy|kiedy|jak|gdzie|po ile|przypom)\b|^przypom/.test(t)) return null;
    if (/^(zatankowal[ae]m|tankowanie|zatankowane|wlal[ae]m)\b/.test(norm(text))) { const [km, a] = cutKm(text), [cost, b] = cutSum(a); return { action: 'add', kind: 'fuel', km, cost, litres: parseLitres(b.match(LIT)?.[1]), ...(/\b(nie do pelna|dolewk|czesciow)/.test(t) ? { full: false } : {}) }; }
    const only = text.match(/^(?:zapisz |dodaj |mój |aktualny )*(?:przebieg|stan licznika)(?: auta| samochodu)?(?: to| wynosi|:)?\s+(\d[\d .]*(?:,\d+)?(?:\s*tys\p{L}*\.?)?)\s*(?:km|kilometr\p{L}*)?$/iu); if (only) return { action: 'add', kind: 'km', km: parseKm(only[1]) };
    if (/^(wymienil[ae]m|wymieniony|zmienil[ae]m|nowy|wymiana) olej/.test(norm(text)) || /^wymiana oleju/.test(norm(text))) { const [km, a] = cutKm(text), [cost, b] = cutSum(a); return { action: 'add', kind: 'oil', km, cost, what: tidy(b.replace(/^\S+(?: \p{Lu}?ole\p{L}*)?/iu, '')) }; }
    const fix = text.match(/^(?:dodaj |zapisz )?(?:(?:naprawa|naprawę|serwis) (?:auta|samochodu)|naprawił[ae]m (?:auto|samochód|w aucie|w samochodzie))[: ,-]*(.*)$/iu), swap = text.match(/^(?:wymienił[ae]m|zmienił[ae]m|naprawił[ae]m) (.+)$/iu);
    if (fix || (swap && (PART.test(norm(swap[1])) || CAR.test(norm(swap[1]))))) { const [km, a] = cutKm((fix ?? swap)[1]), [cost, b] = cutSum(a), what = tidy(b); return what ? { action: 'add', kind: 'repair', km, cost, what } : { action: 'open', kind: 'repair', ...(km ? { km } : {}) }; }
    return null;
  },
  async run({ action, only, ...i }, ctx) {
    if (action === 'open') { ctx.openCar?.({ only, ...i }); return { say: i.kind ? 'Wpisz, co było robione, i zapisz.' : 'Oto dziennik auta.' }; }
    if (action === 'usage') return { say: usageText() }; if (action === 'oil') return { say: oilText(oilDue()) };
    if (action === 'cost') { const c = costs(+new Date(new Date().getFullYear(), 0, 1)); return { say: c.all ? `Auto kosztowało w tym roku ${money(c.all)}: paliwo ${money(c.fuel)}, naprawy i olej ${money(c.service)}.` : 'Nie mam jeszcze kosztów auta z tego roku.' }; }
    if (action === 'find') { const hit = found(i.what), when = e => new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long', year: 'numeric' }).format(e.at), km = hit[0]?.km && lastKm() - hit[0].km; return { say: hit.length ? `${when(hit[0])}: ${describe(hit[0])}.${km > 0 ? ` Od tamtej pory ${thousands(km)}.` : ''}` : `Nie mam zapisanej takiej naprawy: ${i.what}.`, lines: hit.slice(1, 8).map(e => `${when(e)}: ${describe(e)}`) }; }
    let e; try { e = putCar({ ...i, km: i.km ?? null, litres: i.litres ?? null, cost: i.cost ?? 0 }); } catch (x) { return { say: x.message, picks: [{ label: 'Otwórz dziennik auta', run: () => ctx.openCar?.({ kind: i.kind }) }] }; }
    let more = carNote(e); try { await planCar(); } catch (x) { console.warn(x); more += ` ${x.message}`; }
    return { say: `Zapisałem: ${describe(e)}.${more ? ` ${more}` : ''}${e.kind === 'fuel' && !e.km ? ' Podaj też przebieg, a policzę spalanie.' : ''}${e.cost ? ' Koszt jest w wydatkach.' : ''}`, data: e, gesture: 'nod', undo: async () => { await removeCar(e.id); return 'Wpis usunięty.'; } };
  },
};
function found(q) { const s = norm(q).split(' ').filter(w => w.length > 2).map(w => w.slice(0, Math.max(3, w.length - 2))); return s.length ? allCar().filter(e => (e.kind === 'repair' || e.kind === 'oil') && s.every(x => norm(`${e.kind === 'oil' ? 'olej' : ''} ${e.what ?? ''}`).includes(x))) : []; }
