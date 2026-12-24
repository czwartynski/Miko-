// „Wyślij moją lokalizację”, „Miałem wypadek”, „Gdzie jestem?”, „Znajdź najbliższą stację i nawiguj”. SMS zawsze wysyła użytkownik.
import { core } from './util.js';
import { isNative, Assistant } from '../native.js';
import { settings } from '../settings.js';
import { cleanNumber, people, pickPeople } from './phone.js';
const q = encodeURIComponent;
const PLACES = [[/ladowani/, 'stacja ładowania samochodów'], [/stacj|paliw|benzyn|cpn/, 'stacja benzynowa'], [/aptek/, 'apteka'], [/szpital|\bsor\b/, 'szpital'], [/przychodni|lekarz/, 'przychodnia'], [/dentyst|stomatolog/, 'dentysta'], [/warsztat|mechanik/, 'warsztat samochodowy'], [/wulkaniz/, 'wulkanizacja'], [/lawet|pomoc\w* drogow/, 'pomoc drogowa'], [/bankomat/, 'bankomat'], [/policj|komisariat|komend/, 'komisariat policji'], [/parking/, 'parking'], [/hotel|nocleg/, 'hotel'], [/restauracj/, 'restauracja'], [/kawiarn/, 'kawiarnia'], [/pizz/, 'pizzeria'], [/piekarn/, 'piekarnia'], [/budowlan/, 'sklep budowlany'], [/sklep|market/, 'sklep spożywczy'], [/paczkomat/, 'paczkomat'], [/poczt/, 'poczta'], [/toalet|\bwc\b/, 'toaleta publiczna'], [/przystan/, 'przystanek'], [/dworzec|dworca/, 'dworzec'], [/myjni/, 'myjnia samochodowa'], [/fryzjer/, 'fryzjer'], [/bank/, 'bank'], [/weterynar/, 'weterynarz']];
const HELP = { accident: 'Miałem wypadek i potrzebuję pomocy.', broken: 'Mam awarię i potrzebuję pomocy.', here: 'Oto moja lokalizacja.' };
export const locate = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('To urządzenie nie podaje lokalizacji.'));
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, off: Math.round(p.coords.accuracy) }), e => no(new Error(e.code === 1 ? 'Nie mam zgody na lokalizację. Włącz ją dla Mika w ustawieniach i spróbuj jeszcze raz.' : 'Nie udało się ustalić lokalizacji. Włącz GPS i spróbuj jeszcze raz, najlepiej na otwartej przestrzeni.')), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
});
export const mapLink = p => `https://maps.google.com/?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
export const helpText = (why, p) => `${HELP[why] ?? HELP.here} ${mapLink(p)} (dokładność około ${p.off} m)${p.address ? `, ${p.address}` : ''}`;
const dms = p => `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
const open = url => window.open(url, '_blank', 'noopener');
async function sms(number, body) { if (isNative) await Assistant.sms({ number: cleanNumber(number ?? ''), body }); else open(`sms:${cleanNumber(number ?? '')}?body=${q(body)}`); }
export default {
  name: 'lokalizacja', direct: true, ui: true, description: 'Lokalizacja użytkownika i najbliższe miejsca.', inputSchema: { type: 'object', properties: {} },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[.!?]+$/, '').trim(), t = core(text);
    if (/^(mial[ae]m|mielismy|mam|mamy) (wypadek|stluczke)\b|^(sos|potrzebuje (pilnie )?pomocy|ratunku)$/.test(t)) return { do: 'send', why: 'accident' };
    if (/^(mam|mamy|mial[ae]m) awarie\b|^(zepsul|popsul|rozkraczyl)\w* (mi )?sie (samochod|auto)$/.test(t)) return { do: 'send', why: 'broken' };
    const s = (text[0]?.toLowerCase() + text.slice(1)).match(/^(?:(?:miko|proszę)[, ]+)*(?:wyślij|prześlij|udostępnij)(?: mi)?(?: moją| swoją| moje)? (?:lokalizacj[ęe]|pozycj[ęe]|położenie|współrzędne)(?: gps)?(?: sms(?:-?em)?)?(?:\s+(?:do|dla)\s+(.+?)|\s+(?!sms|gps)(\p{Lu}\p{L}+))?$/u) ?? text.toLowerCase().match(/^(?:wyślij|prześlij|udostępnij)(?: moją)? (?:lokalizację|pozycję)$/); if (s) return { do: 'send', why: 'here', ...(s[1] ?? s[2] ? { who: s[1] ?? s[2] } : {}) };
    if (/^gdzie (ja )?(teraz )?(jestem|jestesmy|sie znajduje)( teraz)?$|^(podaj |jaka jest |jakie sa )?moj[ae] (lokalizacja|lokalizacje|pozycja|pozycje|wspolrzedne)( gps)?$/.test(t)) return { do: 'where' };
    const n = t.match(/^(?:(znajdz|gdzie (?:jest|sa|mam|znajde)|pokaz|poszukaj|szukam|wyszukaj)|(nawiguj|prowadz|zaprowadz mnie|zawiez mnie|jak dojechac|jak dojsc)(?: do| na)?)(?: mi)?(?: tu)? (?:najblizsz\w+ )(.+?)( (?:i |oraz )?(?:nawiguj|prowadz|zaprowadz|poprowadz)\b.*)?$/);
    if (n) { const place = PLACES.find(([re]) => re.test(n[3]))?.[1], go = Boolean(n[2] || n[4]); if (place) return { do: 'near', place, go }; }
    return null;
  },
  async run(i, ctx) {
    if (i.do === 'near') {
      const url = i.go ? `https://www.google.com/maps/dir/?api=1&destination=${q(i.place)}&travelmode=driving` : `https://www.google.com/maps/search/?api=1&query=${q(i.place)}`, links = [{ url, title: `${i.go ? 'Trasa' : 'Mapa'}: ${i.place}` }];
      if (isNative) open(url); return { say: isNative ? `Otwieram mapę: ${i.place}.` : `${i.place[0].toUpperCase()}${i.place.slice(1)}: dotknij, a otworzę mapę.`, links };
    }
    const sos = { label: 'Zadzwoń pod 112', call: { name: 'numer alarmowy', number: '112' } }, danger = i.why === 'accident';
    let to = null; if (i.who) { const hit = pickPeople(i.who, await people()); if (!hit.length) return { say: `Nie znalazłem w kontaktach: ${i.who}.` }; to = hit[0]; } else if (settings.sosPhone) to = { name: settings.sosName || 'bliska osoba', number: settings.sosPhone };
    const go = async () => {
      let p; try { p = await locate(); } catch (e) { return { say: e.message, ...(danger ? { picks: [sos] } : {}) }; }
      if (isNative) p.address = (await Assistant.address({ lat: p.lat, lon: p.lon }).catch(() => ({}))).address ?? '';
      const body = helpText(i.why, p), place = p.address || `współrzędne ${dms(p)}`;
      const send = x => ({ label: x ? `SMS: ${x.name}` : 'Wyślij SMS', run: () => sms(x?.number, body).catch(e => { console.warn(e); ctx.reply({ say: e.message }); }) });
      return { say: `${danger ? 'Jesteś tutaj' : 'Jesteś w miejscu'}: ${place}.`, lines: [`${p.address ? `Współrzędne: ${dms(p)}, d` : 'D'}okładność około ${p.off} m`], links: [{ url: mapLink(p), title: 'Pokaż na mapie' }], picks: [...(danger ? [sos] : []), send(to), ...(to ? [{ ...send(null), label: 'SMS do kogoś innego' }] : []), { label: 'Kopiuj', run: () => navigator.clipboard.writeText(body).then(() => ctx.reply({ say: 'Skopiowane.' }), () => ctx.reply({ say: 'Nie udało się skopiować.' })) }] };
    };
    if (!danger) return go();
    go().then(r => ctx.reply(r), console.warn); // 112 pokazuję od razu, nie czekam na GPS
    return { say: 'Jeśli ktoś jest ranny, dzwoń pod 112. Ustalam, gdzie jesteś.', picks: [sos] };
  },
};
