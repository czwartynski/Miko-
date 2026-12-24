import { norm, core } from './util.js';
import { geocode } from './weather.js';
const long = d => new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
// Całe pytanie o godzinę lub datę, na wiele sposobów.
const HOUR = /^((ktora|jaka|jest|to|mamy|teraz|aktualn[aą]|dokladn[aą]) )*godzin[ae]( jest| mamy| teraz| to)*$|^(ile jest godzin|(jaki (jest|mamy) )?(teraz )?(czas|zegar(ek)?)|ktora (jest|mamy|teraz)( teraz)?)$/;
const DAY = /^(jaki|ktory|ktorego)( to| jest| mamy)*( dzis| dzisiaj)?( to| jest| mamy)*( dzien)?( tygodnia| miesiaca)?( jest| mamy)*( dzis| dzisiaj)?( jest| mamy)*$|^(jaka (jest |mamy )?)?(dzis |dzisiaj )?(dzisiejsz[aą] |aktualna )?dat[aeę]( dzis| dzisiaj| jest)*$|^co dzis za dzien$/;

const ZONES = [[/toki/, 'Asia/Tokyo', 'W Tokio'], [/londyn/, 'Europe/London', 'W Londynie'], [/nowym jorku|nowy jork/, 'America/New_York', 'W Nowym Jorku'], [/los angeles|kaliforni/, 'America/Los_Angeles', 'W Los Angeles'], [/chicago/, 'America/Chicago', 'W Chicago'], [/toronto/, 'America/Toronto', 'W Toronto'], [/sydney/, 'Australia/Sydney', 'W Sydney'], [/dubaj/, 'Asia/Dubai', 'W Dubaju'], [/pekin|szanghaj/, 'Asia/Shanghai', 'W Chinach'], [/seul/, 'Asia/Seoul', 'W Seulu'], [/bangkok/, 'Asia/Bangkok', 'W Bangkoku'], [/singapur/, 'Asia/Singapore', 'W Singapurze'], [/delhi|indiach/, 'Asia/Kolkata', 'W Indiach'], [/kijow/, 'Europe/Kyiv', 'W Kijowie'], [/stambul/, 'Europe/Istanbul', 'W Stambule'], [/paryz/, 'Europe/Paris', 'W Paryżu'], [/berlin/, 'Europe/Berlin', 'W Berlinie'], [/rzym/, 'Europe/Rome', 'W Rzymie'], [/madry/, 'Europe/Madrid', 'W Madrycie'], [/lizbon/, 'Europe/Lisbon', 'W Lizbonie'], [/aten/, 'Europe/Athens', 'W Atenach'], [/rio|brazyli/, 'America/Sao_Paulo', 'W Brazylii'], [/reykjavik|islandi/, 'Atlantic/Reykjavik', 'Na Islandii']];
const clock = timeZone => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date());

export default {
  name: 'data_i_godzina',
  description: 'Podaje aktualną datę i godzinę u użytkownika albo w podanej strefie.',
  inputSchema: { type: 'object', properties: { timezone: { type: 'string', description: 'strefa IANA, np. Asia/Tokyo; pomiń dla czasu lokalnego' } }, additionalProperties: false },
  direct: i => Boolean(i.what),
  match(text) {
    const t = norm(text), c = core(text);
    if (HOUR.test(c)) return { what: 'time' };
    if (/\b(dzis|dzisiaj|dzien|dat[ae]|ktorego|dzisiejsza)\b/.test(c) && DAY.test(c)) return { what: 'date' };
    const m = c.match(/^(?:ktora|jaka)?(?: jest| teraz)*(?: godzin[ae]| czas)(?: jest| teraz)* (?:we?|na) (.+)$/) ?? c.match(/^godzin[ae] (?:we?|na) (.+)$/);
    if (m || /ktora (jest )?(teraz )?godzin|jaki czas/.test(t)) {
      const zone = ZONES.find(([re]) => re.test(t)); if (zone) return { timezone: zone[1], where: zone[2] };
      const city = m && text.match(/\s(?:we?|na)\s+(\p{L}[\p{L} -]+?)[?.!\s]*$/iu)?.[1]; if (city) return { what: 'city', city };
      return / w [a-z]{4,}/.test(t) ? null : { what: 'time' };
    }
    if (/jaki (mamy )?(dzis|dzisiaj)|ktory dzis|jaka (jest )?(dzis|dzisiaj)? ?data|dzisiejsza data/.test(t)) return { what: 'date' };
    return null;
  },
  run({ what, city, timezone, where }) {
    if (timezone) {
      try { return { say: `${where ?? timezone} jest teraz ${clock(timezone)}.` }; } catch { return { say: 'Nie znam takiej strefy czasowej.' }; }
    }
    if (what === 'city') return geocode(city).then(p => ({ say: p?.timezone ? `${p.name}: jest teraz ${clock(p.timezone)}.` : `Nie znalazłem miejscowości ${city}. Podaj samą nazwę miasta.` }));
    const now = new Date();
    const time = new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(now);
    if (what === 'time') return { say: `Jest ${time}.` };
    return { say: what === 'date' ? `Dziś jest ${long(now)}.` : `${long(now)}, godzina ${time}` };
  },
};
