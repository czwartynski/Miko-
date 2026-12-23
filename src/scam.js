// Pierwszy bezpiecznik: rozpoznaje typowe oznaki oszustwa w treści i linkach. Działa w urządzeniu, bez AI.
import { norm } from './skills/util.js';
import { readsFeeds, nativeText } from './native.js';

// marka -> jej prawdziwe domeny
const BRANDS = {
  inpost: ['inpost.pl', 'inpost.eu'], allegro: ['allegro.pl', 'allegro.eu', 'allegrolokalnie.pl', 'allegrosmart.pl'], olx: ['olx.pl', 'olxgroup.com'], vinted: ['vinted.pl', 'vinted.com'],
  'poczta-polska': ['poczta-polska.pl'], pocztapolska: ['poczta-polska.pl'], dpd: ['dpd.com.pl', 'dpd.com', 'dpdgroup.com'], dhl: ['dhl.com', 'dhl.pl', 'dhl24.com.pl'], orlen: ['orlen.pl', 'orlenpaczka.pl'],
  mbank: ['mbank.pl'], pkobp: ['pkobp.pl'], ipko: ['ipko.pl'], santander: ['santander.pl', 'santander.com'], ing: ['ing.pl', 'ing.com'], pekao: ['pekao.com.pl', 'pekao24.pl'], millennium: ['bankmillennium.pl'], alior: ['aliorbank.pl'], blik: ['blik.com'],
  netflix: ['netflix.com'], facebook: ['facebook.com'], instagram: ['instagram.com'], whatsapp: ['whatsapp.com'], paypal: ['paypal.com'], microsoft: ['microsoft.com'], apple: ['apple.com'], google: ['google.com', 'google.pl'], pge: ['pge.pl', 'gkpge.pl'], tauron: ['tauron.pl'],
  epuap: ['epuap.gov.pl'], mobywatel: ['mobywatel.gov.pl', 'info.mobywatel.gov.pl'], podatki: ['podatki.gov.pl'], zus: ['zus.pl'],
};
const SHORT = /^(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rb\.gy|goo\.gl|ow\.ly|shorturl\.at|tiny\.cc|s\.id|t\.ly)$/;
const ODD_TLD = /\.(top|xyz|click|icu|cfd|sbs|cyou|shop|online|site|live|vip|buzz|rest|quest|monster|info|bond|lol|surf|cc|ru|tk|ml|ga|cf|gq|zip|mov)$/;
const of = (host, domain) => host === domain || host.endsWith(`.${domain}`);

export function findLinks(text) {
  const out = new Map();
  for (const [raw] of text.matchAll(/\b(?:h(?:tt|xx)ps?:\/\/\S+|(?:[a-z0-9-]+\.)+(?:pl|com|eu|net|org|info|top|xyz|click|icu|cfd|sbs|cyou|shop|online|site|live|vip|buzz|ly|me|io|app|ru|cc|link|tk|co|gd|id|surf|bond|lol)\b(?:\/\S*)?)/gi)) {
    try { const u = new URL((/^h/i.test(raw) && raw.includes('://') ? raw.replace(/^hxxp/i, 'http') : `https://${raw}`).replace(/[.,;)\]>"'”]+$/, '')); out.set(u.href, u); } catch { /* to nie adres */ }
  }
  return [...out.values()].slice(0, 20);
}
export function checkLink(u) {
  const h = u.hostname.toLowerCase().replace(/^www\./, ''), why = []; let score = 0;
  const add = (n, w) => { score += n; why.push(w); };
  if (u.username || u.password) add(3, `Adres ${h} ma ukryty prawdziwy cel za znakiem @.`);
  if (/^\d+(\.\d+){3}$/.test(h)) add(3, `Link prowadzi do samego numeru IP (${h}), a nie do strony firmy.`);
  if (h.includes('xn--')) add(3, `W adresie ${h} są litery udające inne litery.`);
  if (SHORT.test(h)) add(1, `Skrócony link ${h} ukrywa, dokąd prowadzi.`);
  const plain = h.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/vv/g, 'w');
  for (const [b, real] of Object.entries(BRANDS)) {
    if (real.some(d => of(h, d)) ) break;
    const hit = b.length <= 4 ? new RegExp(`(^|[.-])${b}\\d*([.-]|$)`).test(h) || new RegExp(`(^|[.-])${b}\\d*([.-]|$)`).test(plain) : h.includes(b) || plain.includes(b);
    if (hit) { add(3, `Strona ${h} udaje markę ${b}, a prawdziwy adres to ${real[0]}.`); break; }
  }
  if (/gov/.test(h) && !/\.gov\.pl$|^gov\.pl$|\.gov$|\.gov\.\w\w$/.test(h)) add(3, `Strona ${h} udaje urząd. Polskie urzędy mają adresy z końcówką gov.pl.`);
  if (ODD_TLD.test(h)) add(1, `Końcówka adresu ${h} często pojawia się w oszustwach.`);
  if ((h.match(/-/g) ?? []).length >= 3 || h.split('.').length > 4) add(1, `Adres ${h} jest nienaturalnie rozbudowany.`);
  if (/\.(apk|exe|scr|bat|js|vbs|iso|msi)$/i.test(u.pathname)) add(2, 'Link pobiera program. Aplikacje instaluj tylko z oficjalnego sklepu.');
  if (u.protocol === 'http:') add(1, `Połączenie z ${h} nie jest szyfrowane.`);
  return { host: h, score, why };
}
const SIGNS = [
  [3, /\b(podaj|wpisz|przeslij|wyslij|podyktuj)\b.{0,40}\b(kod blik|blik|pin|haslo|hasla|cvv|cvc|numer karty|dane karty|kod sms|kod z sms|kod autoryzac)/, 'Ktoś prosi o kod, hasło, PIN albo dane karty. Bank ani kurier nigdy tego nie robi.'],
  [3, /anydesk|teamviewer|rustdesk|quicksupport|zdalny pulpit|zainstaluj (aplikacje|program)/, 'Namawia do instalacji programu, który może przejąć kontrolę nad urządzeniem.'],
  [2, /(dopla(ta|c)|doplate|niedoplat|oplat\w* (manipulac|celn|za ponown|w wysokosci)|oplac).{0,80}(paczk|przesyl|dostaw|kurier)|(paczk|przesyl|dostaw|kurier).{0,120}(dopla|niedoplat|oplat|zaplac)/, 'Prosi o drobną dopłatę do paczki. To jedno z najczęstszych oszustw.'],
  [2, /(paczk|przesyl|dostaw).{0,80}(wstrzyman|zatrzyman|nie (moze|mogla|zostala)|zaktualizuj|potwierdz|adres)/, 'Straszy zatrzymaną paczką, żebyś kliknął.'],
  [2, /(konto|karta|dostep|profil)\w*.{0,50}(zablok|zawiesz|wygas|ogranicz|usunie)|(zablok|zawiesz)\w*.{0,40}(konto|karte|dostep)/, 'Straszy blokadą konta.'],
  [2, /(energi|prad|gaz)\w*.{0,60}(odlacz|wstrzym|zalegl|niedoplat)|odlaczenie (energii|pradu)/, 'Straszy odcięciem prądu lub gazu.'],
  [2, /\b(mamo|tato|babciu|dziadku)\b.{0,80}(nowy numer|zepsul|zgubil|telefon)|to moj nowy numer/, 'Podaje się za kogoś bliskiego z nowym numerem. Zadzwoń na stary numer i sprawdź.'],
  [2, /gwarantowan\w* zysk|zarob(isz|iles|ic)? .{0,30}(dziennie|tygodniowo)|inwestycj\w*.{0,60}(zysk|pewn|kryptowalut)|bitcoin.{0,40}(zysk|podwoj)/, 'Obiecuje pewny zysk. Takie inwestycje to zwykle oszustwo.'],
  [2, /wygral(es|as)|nagrod\w*.{0,40}(odbierz|czeka)|odbierz (nagrode|bon|zwrot|prezent)|zwrot (podatku|srodkow|pieniedzy).{0,50}(odbierz|kliknij|formularz|link)/, 'Kusi nagrodą albo zwrotem pieniędzy.'],
  [2, /(policj|prokurat|komornik|urzad skarbowy|sad)\w*.{0,80}(natychmiast|przelew|zaplac|kliknij|bezpieczne konto)|bezpieczne konto/, 'Podszywa się pod urząd lub policję i naciska na szybkie działanie.'],
  [1, /natychmiast|pilne|w ciagu \d+ ?(h|godz|min)|ostatnie ostrzezenie|do dzisiaj|jeszcze dzis|w przeciwnym razie/, 'Pośpiesza, żebyś nie zdążył się zastanowić.'],
  [1, /kliknij|wejdz w link|zaloguj sie (tutaj|pod|przez)|link ponizej/, 'Namawia do kliknięcia w link.'],
  [1, /nie mow nikomu|zachowaj (to )?w tajemnicy|nikomu nie/, 'Prosi o zachowanie tajemnicy.'],
];
export function checkText(text) {
  const t = norm(text), why = []; let score = 0;
  for (const [n, re, w] of SIGNS) if (re.test(t)) { score += n; why.push([n, w]); }
  const links = findLinks(text).map(checkLink);
  for (const l of links) { score += l.score; why.push(...l.why.map(w => [l.score, w])); }
  if (links.length && why.some(([n]) => n === 2)) score += 1; // groźba albo pokusa razem z linkiem
  return { level: score >= 4 || why.some(([n]) => n >= 3) ? 'bad' : score >= 1 ? 'warn' : 'ok', why: [...new Set(why.sort((a, b) => b[0] - a[0]).map(([, w]) => w))].slice(0, 5), hosts: [...new Set(links.map(l => l.host))] };
}
// Lista ostrzeżeń CERT Polska pobierana w całości, więc sprawdzany adres nigdzie nie wychodzi. Przeglądarka nie może jej czytać (CORS).
let known = null;
export async function onCertList(hosts) {
  if (!readsFeeds || !hosts.length) return null;
  if (!known || Date.now() - known.at > 36e5) known = { at: Date.now(), set: new Set((await nativeText('https://hole.cert.pl/domains/v2/domains.txt')).split(/\s+/).filter(Boolean)) };
  if (known.set.size < 1000) { known = null; return null; }
  return hosts.filter(h => h.split('.').some((_, i, a) => i < a.length - 1 && known.set.has(a.slice(i).join('.'))));
}
export const TITLE = { bad: 'To wygląda na oszustwo', warn: 'Zachowaj ostrożność', ok: 'Nie widzę typowych oznak oszustwa' };
export const ADVICE = {
  bad: 'Nie klikaj, nie odpisuj i nic nie płać. Podejrzany SMS przekaż na numer 8080, a stronę lub mail zgłoś na incydent.cert.pl. Jeśli podałeś już dane karty lub hasło, od razu zadzwoń do banku na numer z karty i zmień hasło.',
  warn: 'Nie korzystaj z linku. Wejdź na stronę firmy samodzielnie albo zadzwoń na numer z jej oficjalnej strony.',
  ok: 'To nie jest gwarancja. Gdy ktoś prosi o pieniądze, kod lub hasło, sprawdź to innym kanałem, najlepiej telefonicznie.',
};
export async function inspect(text) {
  const r = checkText(text); let listed = null;
  try { listed = await onCertList(r.hosts); } catch (e) { console.warn(e); }
  if (listed?.length) { r.level = 'bad'; r.why.unshift(`Adres ${listed.join(', ')} jest na liście ostrzeżeń CERT Polska.`); }
  return { ...r, listed, certChecked: listed !== null };
}
