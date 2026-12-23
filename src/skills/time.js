import { norm, plural, addDays } from './util.js';
const long = d => new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
const EVENTS = [[/wigili/, 11, 24, 'Wigilii'], [/swiat|bozego narodzenia/, 11, 25, 'Bożego Narodzenia'], [/sylwest/, 11, 31, 'sylwestra'], [/nowego roku/, 0, 1, 'Nowego Roku'], [/walentyn/, 1, 14, 'walentynek'], [/majow/, 4, 1, 'majówki']];

const ZONES = [[/toki/, 'Asia/Tokyo', 'W Tokio'], [/londyn/, 'Europe/London', 'W Londynie'], [/nowym jorku|nowy jork/, 'America/New_York', 'W Nowym Jorku'], [/los angeles|kaliforni/, 'America/Los_Angeles', 'W Los Angeles'], [/chicago/, 'America/Chicago', 'W Chicago'], [/toronto/, 'America/Toronto', 'W Toronto'], [/sydney/, 'Australia/Sydney', 'W Sydney'], [/dubaj/, 'Asia/Dubai', 'W Dubaju'], [/pekin|szanghaj/, 'Asia/Shanghai', 'W Chinach'], [/seul/, 'Asia/Seoul', 'W Seulu'], [/bangkok/, 'Asia/Bangkok', 'W Bangkoku'], [/singapur/, 'Asia/Singapore', 'W Singapurze'], [/delhi|indiach/, 'Asia/Kolkata', 'W Indiach'], [/kijow/, 'Europe/Kyiv', 'W Kijowie'], [/stambul/, 'Europe/Istanbul', 'W Stambule'], [/paryz/, 'Europe/Paris', 'W Paryżu'], [/berlin/, 'Europe/Berlin', 'W Berlinie'], [/rzym/, 'Europe/Rome', 'W Rzymie'], [/madry/, 'Europe/Madrid', 'W Madrycie'], [/lizbon/, 'Europe/Lisbon', 'W Lizbonie'], [/aten/, 'Europe/Athens', 'W Atenach'], [/rio|brazyli/, 'America/Sao_Paulo', 'W Brazylii'], [/reykjavik|islandi/, 'Atlantic/Reykjavik', 'Na Islandii']];
const clock = timeZone => new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date());

export default {
  name: 'data_i_godzina',
  description: 'Podaje aktualną datę i godzinę u użytkownika albo w podanej strefie.',
  inputSchema: { type: 'object', properties: { timezone: { type: 'string', description: 'strefa IANA, np. Asia/Tokyo; pomiń dla czasu lokalnego' } }, additionalProperties: false },
  match(text) {
    const t = norm(text);
    if (/ktora (jest )?(teraz )?godzin|jaki czas|ktora jest\b/.test(t)) {
      const zone = ZONES.find(([re]) => re.test(t));
      if (zone) return { timezone: zone[1], where: zone[2] };
      return / w [a-z]{4,}/.test(t) ? null : { what: 'time' }; // nieznane miasto: niech odpowie AI
    }
    if (/jaki (mamy )?(dzis|dzisiaj|dzien)|ktory dzis|jaka (jest )?(dzis|dzisiaj)? ?data|dzisiejsza data/.test(t)) return { what: 'date' };
    if (/ile dni/.test(t)) { const i = EVENTS.findIndex(([re]) => re.test(t)); if (i >= 0) return { what: 'until', i }; }
    return null;
  },
  run({ what, i, timezone, where }) {
    if (timezone) {
      try { return { say: `${where ?? timezone} jest teraz ${clock(timezone)}.` }; } catch { return { say: 'Nie znam takiej strefy czasowej.' }; }
    }
    const now = new Date();
    const time = new Intl.DateTimeFormat('pl', { hour: 'numeric', minute: '2-digit' }).format(now);
    if (what === 'time') return { say: `Jest ${time}.` };
    if (what === 'until') {
      const [, m, d, name] = EVENTS[i], today = addDays(now, 0);
      let target = new Date(now.getFullYear(), m, d); if (target < today) target = new Date(now.getFullYear() + 1, m, d);
      const n = Math.round((target - today) / 864e5);
      return { say: n === 0 ? 'To już dziś!' : `Do ${name} ${plural(n, 'został', 'zostały', 'zostało')} ${n} ${plural(n, 'dzień', 'dni', 'dni')}.` };
    }
    return { say: what === 'date' ? `Dziś jest ${long(now)}.` : `${long(now)}, godzina ${time}` };
  },
};
