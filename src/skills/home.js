// „Nawiguj do domu”, „Mój adres domowy to Długa 5, Kraków”, „Zapisz to miejsce jako pracę”, „Ile mam do domu?”.
import { core } from './util.js';
import { settings } from '../settings.js';
import { isNative, Assistant } from '../native.js';
import { PLACES, distance, far, placeOf, pointOf, putPlace, routeTo } from '../places.js';
import { locate } from './place.js';
const ID = w => /^(dom|domem|domu|domow)/.test(w) ? 'home' : 'work', cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
// Bez słowa „adres” zapisuję tylko coś, co wygląda jak ulica z numerem, a nie „Dom na 100 procent”.
const STREET = /^(?:(?:ul\.?|ulic[ay]|al\.?|alej[ai]|os\.?|osiedl[eu]|plac\p{L}*)\s+\p{L}|\p{Lu}).*\s\d+\p{L}?(?:\/\d+)?(?=,|\s|$)/u, NOT = /\d+\s*(?:lat|rok|mies|min|godz|km|os[oó]b|pok|piętr|dni|zł|proc|%)/iu;
const looks = s => STREET.test(s) && !NOT.test(s);
export async function pointFor(address) { // współrzędne z adresu umie podać tylko telefon
  if (!isNative) return {}; try { const p = await Assistant.findAddress({ address }); return p?.found ? { lat: p.lat, lon: p.lon } : {}; } catch (e) { console.warn(e); return {}; }
}
export default {
  name: 'dom_praca', private: true, local: true, direct: true, ui: true, description: 'Trasa i odległość do domu lub pracy użytkownika oraz zapisanie tych adresów.',
  inputSchema: { type: 'object', properties: { do: { type: 'string', enum: ['go', 'far', 'which'] }, id: { type: 'string', enum: ['home', 'work'] } }, required: ['do', 'id'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').trim().replace(/[.!?]+$/, ''), t = core(text); let m;
    if (m = t.match(/^(?:nawiguj|nawigacja|prowadz|zaprowadz|zawiez|jedz|jedziemy|jade|wracam|wracamy|trasa|droga|jak (?:dojechac|dojsc|wrocic|dojade|dojde)|pokaz (?:trase|droge)|trase|droge)(?: mnie)?(?: teraz)? do (domu|pracy)$/)) return { do: 'go', id: ID(m[1]) };
    if (m = t.match(/^(?:ile (?:(?:kilometrow|km|drogi|metrow|stad|mam|jest|zostalo|jeszcze) ?)*|jak daleko(?: (?:mam|jest|jestem|stad))*|jaka (?:jest )?odleglosc|ile (?:czasu )?(?:zajmie|potrwa) (?:mi )?(?:droga|dojazd)) ?(?:do|od) (domu|pracy)$/)) return { do: 'far', id: ID(m[1]) };
    if (m = t.match(/^(?:jaki (?:jest |mam )?(?:moj )?adres (domu|domowy|pracy)|gdzie (?:ja )?(mieszkam|pracuje))$/)) return m[2] && !placeOf(m[2] === 'mieszkam' ? 'home' : 'work') ? null : { do: 'which', id: /^(mieszkam|dom)/.test(m[1] ?? m[2]) ? 'home' : 'work' };
    if (m = t.match(/^(?:zapisz|zapamietaj|ustaw)(?: ze)? (?:to miejsce|ta lokalizacje|tutaj|tu)(?: jest| jako)?(?: moj| moja)? (dom|praca|prace)$/) ?? t.match(/^(?:zapisz |zapamietaj )?(?:ze )?(?:tu|tutaj) (mieszkam|jest (?:moj )?dom|pracuje|jest (?:moja )?praca)$/)) return { do: 'here', id: /mieszkam|dom/.test(m[1]) ? 'home' : 'work' };
    if (m = t.match(/^(?:usun|skasuj|zapomnij) (?:moj )?adres (domu|domowy|pracy)$/)) return { do: 'drop', id: ID(m[1]) };
    m = text.match(/^(?:(?:miko|proszę)[, ]+)*(?:(?:zapisz|zapamiętaj|ustaw|zmień)[, ]+(?:że\s+)?)?(?:(?:mój\s+)?adres\s+(?:do\s+|mojego\s+|mojej\s+)?(domu|domowy|pracy)|(?:mój\s+)?(dom)|(?:moja\s+)?(praca))\s*(?:to|jest|na|:)?:?\s+(.+)$/iu);
    const where = m?.[4].replace(/^(?:to|jest|na|:)\s+/iu, '').trim(); if (m && where.length > 3 && (m[1] ? !NOT.test(where) : looks(where))) return { do: 'set', id: ID((m[1] ?? m[2] ?? m[3]).toLowerCase()), address: cap(where) };
    m = text.match(/^(?:mieszkam|(pracuję)) (?:przy|na) ((?:ul\.?|ulicy|al\.?|alei|os\.?|osiedlu)?\s*.+\d.*)$/iu); if (m && looks(m[2])) return { do: 'set', id: m[1] ? 'work' : 'home', address: cap(m[2].replace(/^(ulicy|ul\.?)\s+/iu, '')) };
    return null;
  },
  async run(i, ctx) {
    const w = PLACES[i.id], p = placeOf(i.id), old = p, undo = () => { const { id, ...v } = old ?? {}; putPlace(i.id, old ? v : null); return 'Cofnięte.'; };
    if (i.do === 'set') { const address = settings.city && !i.address.includes(',') && !core(i.address).includes(core(settings.city)) ? `${i.address}, ${settings.city}` : i.address, at = await pointFor(address); putPlace(i.id, { address, ...at }); return { say: `Zapisałem adres ${w.of}: ${address}. Teraz działa „Nawiguj ${w.to}”.`, gesture: 'nod', undo }; }
    if (i.do === 'here') { const at = await locate(), address = isNative ? (await Assistant.address({ lat: at.lat, lon: at.lon }).catch(() => ({}))).address ?? '' : ''; putPlace(i.id, { address, lat: at.lat, lon: at.lon }); return { say: `Zapamiętałem to miejsce jako ${i.id === 'home' ? 'dom' : 'pracę'}${address ? `: ${address}` : ''}.`, lines: at.off > 100 ? [`Dokładność tylko około ${at.off} m. Lepiej podaj adres.`] : [], gesture: 'nod', undo }; }
    if (!p) return { say: `Nie znam jeszcze adresu ${w.of}. Powiedz na przykład „Adres ${w.of} to Długa 5, Kraków”.`, picks: [{ label: `Jestem teraz ${i.id === 'home' ? 'w domu' : 'w pracy'}`, run: () => ctx.ask(`Zapisz to miejsce jako ${w.name}`) }] };
    const links = [{ url: routeTo(p), title: `Trasa ${w.to}` }], spot = p.address || 'zapisane miejsce na mapie';
    if (i.do === 'drop') { putPlace(i.id, null); return { say: `Usunąłem adres ${w.of}.`, undo }; }
    if (i.do === 'which') return { say: `Adres ${w.of}: ${spot}.`, links };
    if (i.do === 'far') {
      if (!pointOf(p)) return { say: `Czas i odległość ${w.to} pokażą Mapy Google, dotknij odnośnika.`, links };
      return { say: `${cap(w.to)} masz około ${far(distance(await locate(), p))} w linii prostej. Drogę i czas z korkami pokaże mapa.`, links };
    }
    if (isNative) window.open(routeTo(p), '_blank', 'noopener');
    return { say: isNative ? `Prowadzę ${w.to}.` : `Trasa ${w.to} gotowa, dotknij odnośnika.`, links };
  },
};
