// Kalendarz bez AI i bez sieci: święta, odliczanie, dni tygodnia, dni wolne, niedziele handlowe, zmiana czasu, Księżyc.
import { core, plural, addDays, dayOffset, getJson, localDate } from './util.js';
const long = d => new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
const MONTHS = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'pazdz', 'listop', 'grud'];
const NAMES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const gap = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
const on = (m, d) => y => new Date(y, m - 1, d), move = n => y => addDays(easter(y), n);
// [wzorzec całej nazwy, nazwa, data, wolne od pracy]
const FEASTS = [
  [/(poniedzialku?|lanego poniedzialku|lany poniedzialek|smigusa?.?dyngusa?|drugi dzien wielkanocy) ?(wielkanocn(y|ego))?/, 'Poniedziałek Wielkanocny', move(1), 1], [/niedziel[ai] palmow(a|ej)/, 'Niedziela Palmowa', move(-7)], [/wielki(ego)? piat(ek|ku)/, 'Wielki Piątek', move(-2)],
  [/wielkan(oc|ocy)|swi(eta|at) wielkan(oc|ocy|ocne|ocnych)/, 'Wielkanoc', move(0), 1], [/tlust(y|ego) czwart(ek|ku)/, 'Tłusty czwartek', move(-52)], [/srod[ay] popielcow(a|ej)|popiel(ec|ca)/, 'Środa Popielcowa', move(-46)],
  [/zielon(e|ych) swi(atki|atek)/, 'Zielone Świątki', move(49), 1], [/boze(go)? cial[oa]/, 'Boże Ciało', move(60), 1],
  [/now(y|ego) rok(u)?/, 'Nowy Rok', on(1, 1), 1], [/(swieta )?trzech kroli/, 'Trzech Króli', on(1, 6), 1], [/dni?a? babci|dzien babci/, 'Dzień Babci', on(1, 21)], [/(dnia|dzien) dziadka/, 'Dzień Dziadka', on(1, 22)], [/walentyn(ki|ek)/, 'Walentynki', on(2, 14)], [/(dnia|dzien) kobiet/, 'Dzień Kobiet', on(3, 8)],
  [/majowk[ai]|(swieta|swieto) pracy/, 'Majówka', on(5, 1), 1], [/(swieta |swieto )?konstytucji( 3 maja)?/, 'Święto Konstytucji 3 Maja', on(5, 3), 1], [/(dnia|dzien) (matki|mamy)/, 'Dzień Matki', on(5, 26)], [/(dnia|dzien) dziecka/, 'Dzień Dziecka', on(6, 1)], [/(dnia|dzien) (ojca|taty)/, 'Dzień Ojca', on(6, 23)],
  [/wniebowziecie|wniebowziecia|(swieta|swieto) wojska polskiego|matki boskiej zielnej/, 'Wniebowzięcie i Święto Wojska Polskiego', on(8, 15), 1], [/(dnia|dzien) chlopaka/, 'Dzień Chłopaka', on(9, 30)], [/(dnia|dzien) nauczyciela/, 'Dzień Nauczyciela', on(10, 14)],
  [/wszystkich swietych/, 'Wszystkich Świętych', on(11, 1), 1], [/zadusz(ki|ek)/, 'Zaduszki', on(11, 2)], [/(dnia |dzien |swieta |swieto )?niepodleglosci/, 'Święto Niepodległości', on(11, 11), 1], [/mikolaj(ki|ek)/, 'Mikołajki', on(12, 6)],
  [/wigili(a|i)/, 'Wigilia', on(12, 24), 1], [/swi(at|eta)( bozego narodzenia)?|boze(go)? narodzeni[ae]|gwiazdk[ai]/, 'Boże Narodzenie', on(12, 25), 1], [/sylwest(er|ra)/, 'Sylwester', on(12, 31)],
].map(([re, name, at, free]) => ({ re: new RegExp(`^(${re.source})$`), name, at, free }));
const next = (f, now) => { const t = addDays(now, 0), d = f.at(t.getFullYear()); return d >= t ? d : f.at(t.getFullYear() + 1); };
const FREE = [...FEASTS.filter(f => f.free), { name: 'Drugi dzień Bożego Narodzenia', at: on(12, 26) }];
export const holiday = d => FREE.find(f => gap(f.at(d.getFullYear()), d) === 0)?.name ?? null;
// Niedziele handlowe: ustawa, stan od 2025 roku (trzy przed Wigilią).
export function tradingSundays(y) {
  const last = m => { const d = new Date(y, m, 0); return addDays(d, -d.getDay()); }, eve = new Date(y, 11, 24), s = addDays(eve, -(eve.getDay() || 7));
  return [last(1), addDays(easter(y), -7), last(4), last(6), last(8), addDays(s, -14), addDays(s, -7), s].sort((a, b) => a - b);
}
const lastSunday = (y, m) => { const d = new Date(y, m, 0); return addDays(d, -d.getDay()); };
// Nów (half = 0) lub pełnia (half = .5) numer k, wzór Meeusa z głównymi poprawkami; dokładność kilkunastu minut.
export function moonAt(k) {
  const T = k / 1236.85, r = Math.PI / 180, full = Math.abs(k % 1) > .25, M = (2.5534 + 29.1053567 * k) * r, N = (201.5643 + 385.81693528 * k + .0107582 * T * T) * r, F = (160.7108 + 390.67050284 * k) * r, O = (124.7746 - 1.56375588 * k) * r, s = Math.sin;
  const c = (full ? -.40614 : -.4072) * s(N) + (full ? .17302 : .17241) * s(M) + .01609 * s(2 * N) + .0104 * s(2 * F) + .00735 * s(N - M) - .00515 * s(N + M) + .00208 * s(2 * M) - .00111 * s(N - 2 * F) - .00057 * s(N + 2 * F) - .00042 * s(3 * N) - .00017 * s(O);
  return new Date((2451550.09766 + 29.530588861 * k + .00015437 * T * T + c - 2440587.5) * 864e5 - 69e3);
}
function moon(now) {
  let k = Math.floor((now / 864e5 + 2440587.5 - 2451550.1) / 29.530588861) - 1; while (moonAt(k + 1) <= now) k++;
  const from = moonAt(k), full = moonAt(k + .5), to = moonAt(k + 1), day = 864e5, near = (a, b) => Math.abs(a - b) < day;
  const phase = near(now, from) || near(now, to) ? 'nów' : near(now, full) ? 'pełnia' : near(now, (+from + +full) / 2) ? 'pierwsza kwadra' : near(now, (+full + +to) / 2) ? 'ostatnia kwadra' : now < full ? 'Księżyc przybywa' : 'Księżyca ubywa';
  return { phase, full: full > now ? full : moonAt(k + 1.5), dark: to };
}
export function parse(x, now) { // "15 marca 2027", "3.05", "piątku", "końca roku" -> data
  const m = x.match(/^(\d{1,2})[. ]+(?:(\d{1,2})|([a-z]{3,}))(?:[. ]+(\d{4}))?(?: roku)?$/);
  if (m) {
    const mo = m[2] ? m[2] - 1 : MONTHS.findIndex(s => m[3].startsWith(s) || (s === 'maj' && m[3] === 'maja')); if (mo < 0 || mo > 11) return null;
    const mk = y => { const d = new Date(y, mo, +m[1]); return d.getMonth() === mo ? d : null; }; if (m[4]) return mk(+m[4]);
    const d = mk(now.getFullYear()); return d && d < addDays(now, 0) ? mk(now.getFullYear() + 1) : d ?? mk(now.getFullYear() + 1);
  }
  if (/^konca roku$/.test(x)) return new Date(now.getFullYear(), 11, 31); if (/^konca miesiaca$/.test(x)) return new Date(now.getFullYear(), now.getMonth() + 1, 0);
  if (/^(weekendu?|soboty)$/.test(x)) return addDays(now, (6 - now.getDay() + 7) % 7);
  return /^(we? )?(poniedzial|wtor|srod|czwart|piat|sobot|niedziel)[a-z]*$|^(dzis|dzisiaj|jutr[oa]|pojutrze)$/.test(x) ? addDays(now, dayOffset(x, now)) : null;
}
const away = (d, now) => { const n = gap(now, d); return n === 0 ? 'to dziś' : n === 1 ? 'to jutro' : n < 0 ? `${-n} ${plural(-n, 'dzień', 'dni', 'dni')} temu` : `za ${n} ${plural(n, 'dzień', 'dni', 'dni')}`; };
export function matchDate(text, now = new Date()) {
  const t = core(text), feast = x => FEASTS.findIndex(f => f.re.test(x));
  if (/^(ktory|jaki)( jest| mamy)?( teraz| dzis)? rok( jest| mamy)?$/.test(t)) return { k: 'year' };
  if (/^(ktory|jaki)( jest| mamy)?( teraz)? miesiac( jest| mamy)?$/.test(t)) return { k: 'month' };
  if (/^(ktory|jaki)( to| jest| mamy)?( teraz)? tydzien( roku)?( jest| mamy)?$|^numer tygodnia$/.test(t)) return { k: 'week' };
  if (/^(ktory|jaki)( to| jest| mamy)?( dzis)? dzien roku$/.test(t)) return { k: 'yearday' };
  if (/faz[ae] ksiezyca|^(kiedy|za ile)( jest| bedzie)?( najblizsza| nastepna)? (pelnia|now)( ksiezyca)?$|^(dzis )?(jest )?pelnia( dzis)?$|^jaki (jest )?(dzis )?ksiezyc$/.test(t)) return { k: 'moon' };
  if (/^kiedy( jest| bedzie)?( nastepna| najblizsza)? (zmiana czasu|zmieniamy czas|przestawiamy (zegarki|zegary|czas))|^(kiedy )?(zmiana czasu|czas (letni|zimowy))$/.test(t)) return { k: 'dst' };
  if (/niedziel\S* handlow|handlow\S* niedziel/.test(t) || /^(dzis |jutro |w (te |najblizsza )?niedziele )?(sa )?(otwarte |czynne )?sklepy( sa)?( otwarte| czynne)?( dzis| jutro| w (te |najblizsza )?niedziele)$|^(dzis|jutro) (sa )?(otwarte |czynne )?sklepy( sa)?( otwarte| czynne)?$/.test(t)) return { k: 'shops', day: /\bdzis/.test(t) ? 0 : /jutr/.test(t) ? 1 : null };
  if (/^(kiedy |jaki |jakie )?(jest |bedzie )?(najblizsz[ye]|nastepn[ye]) (swieto|(dzien )?woln[ye]( dzien)?( od pracy)?)$|^dni wolne( od pracy)?( w tym roku)?$/.test(t)) return { k: 'free' };
  let m = t.match(/^(.+?)( jest| bedzie| to)*( dzien)? (woln[ye]( od pracy)?|swieto)$/); if (m) { const d = parse(m[1], now); if (d) return { k: 'isfree', at: localDate(d) }; }
  m = t.match(/^ile dni ma (\S+?)( (\d{4}))?( roku)?$/); if (m) { const i = MONTHS.findIndex(s => m[1].startsWith(s)); if (i >= 0) return { k: 'len', i, y: +(m[3] ?? now.getFullYear()) }; }
  m = t.match(/^(?:rok )?(\d{4})(?: rok)?(?: jest| bedzie| byl)?(?: to)?(?: rok(?:iem)?)? przestepn[ya]m?$/) ?? (/^kiedy( jest| bedzie)?( nastepny| najblizszy)? rok przestepny$/.test(t) ? [] : null); if (m) return { k: 'leap', y: m[1] ? +m[1] : null };
  m = t.match(/^(?:kto (?:ma|obchodzi)|czyje sa|czyje|jakie sa|jakie)?\s*(?:dzis |dzisiaj |jutro )?(?:sa )?imieniny(?: dzis| dzisiaj| jutro)?(?: (\d.+))?$|^kto (?:dzis |dzisiaj |jutro )(?:ma|obchodzi) imieniny$/); if (m) { const d = m[1] ? parse(m[1], now) : addDays(now, /jutro/.test(t) ? 1 : 0); return d && { k: 'names', at: localDate(d) }; }
  m = t.match(/^(?:w )?jaki(?: to)?(?: jest| bedzie| byl| wypada)?(?: to)? dzien(?: tygodnia)?(?: to)?(?: jest| bedzie| byl| wypada| wypadnie| wypadaja| sa)* (.+)$/) ?? t.match(/^(.+?) (?:to|jest|bedzie|wypada) (?:w )?jaki dzien(?: tygodnia)?$/);
  if (m) { const x = m[1].replace(/^w /, ''), i = feast(x); if (i >= 0) return { k: 'feast', i }; const d = parse(x, now); return d ? { k: 'day', at: localDate(d) } : null; }
  m = t.match(/^(?:za )?ile(?: jest| zostalo| jeszcze| mamy)*(?: dni| tygodni| czasu)?(?: jest| zostalo| jeszcze)*(?: do)? (.+)$/) ?? t.match(/^(?:kiedy|ktorego|jaka data)(?: jest| sa| bedzie| beda| wypada| wypadaja| przypada| w tym roku| obchodzimy)* (.+?)(?: w tym roku)?$/);
  if (m) { const i = feast(m[1]); if (i >= 0) return { k: 'feast', i }; const d = /ile/.test(t) ? parse(m[1], now) : null; return d ? { k: 'day', at: localDate(d) } : null; }
  return null;
}
export default {
  name: 'daty', direct: true, ui: true, description: 'Święta, odliczanie dni, dni wolne.', inputSchema: { type: 'object', properties: {} },
  match: text => matchDate(text),
  async run({ k, i, y, at, day }, ctx, now = new Date()) {
    const Y = now.getFullYear(), d = at && new Date(`${at}T00:00`);
    if (k === 'year') return { say: `Mamy rok ${Y}.` };
    if (k === 'month') return { say: `Mamy ${NAMES[now.getMonth()]} ${Y}.` };
    if (k === 'yearday') { const n = gap(new Date(Y, 0, 1), now) + 1; return { say: `To ${n}. dzień roku. Do końca ${plural(gap(now, new Date(Y, 11, 31)), 'został', 'zostały', 'zostało')} ${gap(now, new Date(Y, 11, 31))}.` }; }
    if (k === 'week') { const th = addDays(now, 3 - (now.getDay() + 6) % 7), n = 1 + Math.floor(gap(new Date(th.getFullYear(), 0, 1), th) / 7); return { say: `To ${n}. tydzień roku.` }; }
    if (k === 'feast') { const f = FEASTS[i], x = next(f, now); return { say: `${f.name}: ${long(x)}, ${away(x, now)}.` }; }
    if (k === 'day') return { say: `${long(d).replace(/^./, c => c.toUpperCase())}, ${away(d, now)}.` };
    if (k === 'len') { const n = new Date(y, i + 1, 0).getDate(); return { say: `${NAMES[i].replace(/^./, c => c.toUpperCase())} ${y} ma ${n} dni.` }; }
    if (k === 'leap') { const is = v => new Date(v, 2, 0).getDate() === 29; if (y) return { say: is(y) ? `Tak, rok ${y} jest przestępny.` : `Nie, rok ${y} nie jest przestępny.` }; let v = Y; while (!is(v)) v++; return { say: v === Y ? `Rok ${Y} jest przestępny.` : `Najbliższy rok przestępny to ${v}.` }; }
    if (k === 'isfree') { const h = holiday(d), w = d.getDay(); return { say: h ? `Tak, ${long(d)} jest wolne: ${h}.` : w === 0 ? `${long(d)}: niedziela, ale bez święta.` : w === 6 ? `${long(d)}: sobota, bez święta.` : `Nie, ${long(d)} to zwykły dzień roboczy.` }; }
    if (k === 'free') { const all = [Y, Y + 1].flatMap(v => FREE.map(f => ({ f, d: f.at(v) }))).filter(x => x.d >= addDays(now, 0)).sort((a, b) => a.d - b.d), x = all[0]; return { say: `Najbliższe święto to ${x.f.name}: ${long(x.d)}, ${away(x.d, now)}.`, lines: all.slice(1, 7).map(z => `${z.f.name}: ${long(z.d)}`) }; }
    if (k === 'shops') {
      const all = [...tradingSundays(Y), ...tradingSundays(Y + 1)], x = all.find(z => z >= addDays(now, 0)), then = `Najbliższa niedziela handlowa: ${long(x)}.`;
      if (day == null) return { say: then, lines: all.filter(z => z > x).slice(0, 4).map(long) };
      const q = addDays(now, day), h = holiday(q), when = day ? 'jutro' : 'dziś';
      return { say: h ? `Nie, ${when} jest święto: ${h}. Większość sklepów będzie zamknięta.` : q.getDay() ? `Tak, ${when} sklepy mogą być otwarte jak zwykle, bo to nie niedziela ani święto.` : all.some(z => gap(z, q) === 0) ? `Tak, ${when} jest niedziela handlowa.` : `Nie, ${when} nie jest niedziela handlowa. ${then}` };
    }
    if (k === 'dst') { const all = [Y, Y + 1].flatMap(v => [[lastSunday(v, 3), 'letni, z 2:00 na 3:00, śpimy godzinę krócej'], [lastSunday(v, 10), 'zimowy, z 3:00 na 2:00, śpimy godzinę dłużej']]), x = all.find(z => z[0] >= addDays(now, 0)); return { say: `Najbliższa zmiana czasu: ${long(x[0])}, ${away(x[0], now)}. Przechodzimy na czas ${x[1]}.` }; }
    if (k === 'moon') { const m = moon(now); return { say: `Teraz: ${m.phase}. Najbliższa pełnia: ${long(m.full)}, a nów: ${long(m.dark)}.` }; }
    // imieniny z polskiej Wikipedii: strona dnia, np. „24 grudnia”
    const title = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'long' }).format(d), link = { url: `https://pl.wikipedia.org/wiki/${encodeURIComponent(title.replace(' ', '_'))}`, title: `Wikipedia: ${title}` };
    const p = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', titles: title, prop: 'extracts', explaintext: '1' });
    const list = (await getJson(`https://pl.wikipedia.org/w/api.php?${p}`)).query?.pages?.[0]?.extract?.match(/imieniny (?:obchodzą|obchodzi)\s*:?\s*([^\n]+)/i)?.[1].replace(/[.;]\s*$/, '').split(/,\s*| i /).filter(Boolean);
    return list?.length ? { say: `Imieniny, ${title}: ${list.slice(0, 8).join(', ')}.`, lines: list.length > 8 ? [`Także: ${list.slice(8).join(', ')}`] : undefined, links: [link] } : { say: `Nie udało mi się odczytać imienin na ${title}. Sprawdź je na stronie.`, links: [link] };
  },
};
