import { norm, core, dayOffset, dayName, getJson, num, plural } from './util.js';
import { settings } from '../settings.js';

const CODES = { 0: 'bezchmurnie', 1: 'prawie bezchmurnie', 2: 'częściowe zachmurzenie', 3: 'pochmurno', 45: 'mgła', 48: 'mgła osadzająca szadź', 51: 'lekka mżawka', 53: 'mżawka', 55: 'gęsta mżawka', 56: 'marznąca mżawka', 57: 'marznąca mżawka', 61: 'słaby deszcz', 63: 'deszcz', 65: 'ulewny deszcz', 66: 'marznący deszcz', 67: 'marznący deszcz', 71: 'słaby śnieg', 73: 'śnieg', 75: 'intensywny śnieg', 77: 'ziarnisty śnieg', 80: 'przelotny deszcz', 81: 'przelotny deszcz', 82: 'gwałtowne ulewy', 85: 'przelotny śnieg', 86: 'intensywne opady śniegu', 95: 'burza', 96: 'burza z gradem', 99: 'burza z gradem' };
const KNOWN = { krakowa: 'Kraków', opola: 'Opole', sosnowca: 'Sosnowiec', czestochowy: 'Częstochowa', gdyni: 'Gdynia', kielc: 'Kielce', bialegostoku: 'Białystok', bydgoszczy: 'Bydgoszcz', radomia: 'Radom', torunia: 'Toruń',  opolu: 'Opole', sosnowcu: 'Sosnowiec', czestochowie: 'Częstochowa', zamosciu: 'Zamość',  krakowie: 'Kraków', lodzi: 'Łódź', bialymstoku: 'Białystok', 'zielonej gorze': 'Zielona Góra', 'jeleniej gorze': 'Jelenia Góra', 'bielsku-bialej': 'Bielsko-Biała', 'bielsku bialej': 'Bielsko-Biała', 'nowym saczu': 'Nowy Sącz', 'gorzowie wielkopolskim': 'Gorzów Wielkopolski', kielcach: 'Kielce', katowicach: 'Katowice', gliwicach: 'Gliwice', suwalkach: 'Suwałki', sopocie: 'Sopot', zakopanem: 'Zakopane', londynie: 'Londyn', paryzu: 'Paryż', berlinie: 'Berlin', rzymie: 'Rzym', pradze: 'Praga', wiedniu: 'Wiedeń', 'nowym jorku': 'Nowy Jork' };
const ENDINGS = [[/owa$/i, ['ów', 'owo']], [/szawy$/i, ['szawa']], [/ska$/i, ['sk']], [/nia$/i, ['ń', 'nie']], [/awia$/i, ['aw']], [/ina$/i, ['in']], [/yna$/i, ['yn']], [/ic$/i, ['ice']], [/ni$/i, ['nia']], [/owie$/i, ['ów', 'owo']], [/szawie$/i, ['szawa']], [/wie$/i, ['wa', 'wo', 'w']], [/wiu$/i, ['w']], [/niu$/i, ['ń']], [/lu$/i, ['l']], [/ku$/i, ['k', 'ko']], [/znaniu$/i, ['znań']], [/cinie$/i, ['cin']], [/nie$/i, ['n', 'no', 'na']], [/szczy$/i, ['szcz']], [/czy$/i, ['cz', 'cza']], [/dzie$/i, ['d', 'da', 'dy']], [/cie$/i, ['t', 'ta', 'to']], [/ach$/i, ['y', 'e', 'i']], [/le$/i, ['ła', 'ło', 'ł', 'l']], [/rze$/i, ['ra', 'r']], [/szu$/i, ['sz']], [/iu$/i, ['']], [/u$/i, ['']], [/i$/i, ['ia', 'a', '']]];

// Miejscownik -> możliwe mianowniki ("Rzeszowie" -> "Rzeszów").
export function cityCandidates(raw) {
  const known = KNOWN[norm(raw)];
  const list = known ? [known] : [raw]; // najpierw dosłownie: miasto z ustawień jest już w mianowniku
  for (const [re, tails] of ENDINGS) if (re.test(raw)) for (const t of tails) list.push(raw.replace(re, t));
  return [...new Set(list)];
}
export function cityFrom(text) {
  const m = text.match(/(?:^|\s)(?:we?|dla)\s+(?!(?:poniedz|wtor|środ|czwart|piąt|sobot|niedziel|tym|przysz|ten\b|weekend|domu|ciągu|dzień|nocy|ogóle|tej|najbliż))(\p{L}[\p{L}-]+(?:\s+(?:\p{Lu}[\p{L}-]+))?)/iu);
  return m ? m[1].replace(/\s+(?:jutro|dziś|dzisiaj|pojutrze|teraz|w)$/i, '') : null;
}
export async function geocode(name) {
  for (const c of cityCandidates(name)) {
    const { results = [] } = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=pl&name=${encodeURIComponent(c)}`);
    // Tylko dokładne dopasowanie, bo wyszukiwarka zwraca też wioski o podobnej nazwie.
    const hit = results.filter(r => norm(r.name) === norm(c)).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
    if (hit) return hit;
  }
  return null;
}
const deg = n => `${n} ${plural(Math.abs(n), 'stopień', 'stopnie', 'stopni')}`;
const locate = () => new Promise((ok, no) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => ok({ name: 'Twojej okolicy', latitude: p.coords.latitude, longitude: p.coords.longitude, here: true }), no, { timeout: 8000, maximumAge: 6e5 }) : no());

export default {
  name: 'pogoda', online: true,
  description: 'Prognoza pogody (Open-Meteo) dla miasta na wybrany dzień, do 7 dni naprzód. Bez miasta używa miasta z ustawień albo lokalizacji telefonu.',
  inputSchema: { type: 'object', properties: { city: { type: 'string', description: 'Miasto w mianowniku, np. "Kraków". Pomiń, jeśli użytkownik go nie podał.' }, day_offset: { type: 'integer', description: '0 = dziś, 1 = jutro, maks. 7' } }, additionalProperties: false },
  match(text) {
    if (/\b(wschod|zachod)(zi)?\b.*slonc|slonce (wschodzi|zachodzi)|^o ktorej (sie )?(robi sie )?(jasno|ciemno|sciemni\S*)/.test(norm(text))) return { city: cityFrom(text) ?? undefined, day_offset: dayOffset(text) ?? 0, sun: true };
    if (!/^ile (jest )?(teraz )?stopni|^jak (jest )?na (dworze|zewnatrz)|^jak (sie |mam sie )?(dzis |dzisiaj |jutro )?ubrac|^(czy )?(wziac|brac|zalozyc) (kurtke|czapke|parasol)|\bwieje|\bwiatr/.test(core(text)) && !/pogod|temperatur|deszcz|\bpada|snieg|parasol|stopni (jest|bedzie)|cieplo|zimno/.test(norm(text))) return null;
    return { city: cityFrom(text) ?? undefined, day_offset: dayOffset(text) ?? 0 };
  },
  async run({ city, day_offset: n = 0, sun }) {
    n = Math.min(7, Math.max(0, n));
    let place;
    const wanted = city || settings.city;
    if (wanted) { place = await geocode(wanted); if (!place) return { say: `Nie znalazłem miejscowości ${wanted}. Spróbuj podać samą nazwę miasta.` }; }
    else try { place = await locate(); } catch { return { say: 'Powiedz, dla jakiego miasta mam sprawdzić pogodę, albo wpisz swoje miasto w ustawieniach.' }; }
    const d = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&forecast_days=8&timezone=auto`);
    if (sun) { const h = x => x.slice(11).replace(/^0/, ''); return { say: `${place.here ? 'W Twojej okolicy' : place.name}, ${dayName(n)}: wschód słońca o ${h(d.daily.sunrise[n])}, zachód o ${h(d.daily.sunset[n])}.` }; }
    const sky = CODES[d.daily.weather_code[n]] ?? 'zmiennie', max = Math.round(d.daily.temperature_2m_max[n]), min = Math.round(d.daily.temperature_2m_min[n]), rain = d.daily.precipitation_probability_max[n];
    const where = place.here ? 'W Twojej okolicy' : place.name;
    const range = `od ${min} do ${max} stopni`;
    const drops = rain == null ? '' : rain >= 50 ? ` Weź parasol, szansa opadów to ${rain}%.` : ` Szansa opadów: ${rain}%.`;
    const say = n === 0
      ? `${where}: teraz ${deg(Math.round(d.current.temperature_2m))}, odczuwalna ${Math.round(d.current.apparent_temperature)}, ${CODES[d.current.weather_code] ?? 'zmiennie'}. W ciągu dnia ${range}, ${sky}.${drops}`
      : `${where}, ${dayName(n)}: ${sky}, ${range}.${drops}`;
    return { say, data: { miejsce: place.name, dzien: d.daily.time[n], niebo: sky, max, min, szansa_opadow_proc: rain, teraz: n === 0 ? { temp: num(d.current.temperature_2m, 1), wiatr_kmh: d.current.wind_speed_10m } : undefined } };
  },
};
