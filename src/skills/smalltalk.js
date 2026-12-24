import { norm } from './util.js';
import { settings } from '../settings.js';
const pick = a => a[Math.floor(Math.random() * a.length)];
const JOKES = ['Dlaczego programiści mylą Halloween z Bożym Narodzeniem? Bo 31 oct to 25 dec.', 'Mój ulubiony taniec? Oczywiście robot.', 'Poszedłem do lekarza, bo miałem wirusa. Kazał mi się zrestartować i dużo spać.'];
export const HELP = ['Która godzina?', 'Jaka pogoda?', 'Kup mleko i chleb', 'Moje przypomnienia', 'Ile dni do świąt?', 'Kiedy niedziela handlowa?', 'O której zachód słońca?', 'Kto ma dziś imieniny?', 'Ile to 100 euro?', 'Ile to 23% z 450?', 'Jaka faza Księżyca?', 'Wylosuj liczbę od 1 do 49', 'Zadaj zagadkę', 'Wygeneruj hasło', 'Stolica Australii', 'Tryb ciemny', 'Mów wolniej'];
// Tylko dla trybu bez mózgu AI: Claude nie dostaje tego jako narzędzia.
export default {
  name: 'rozmowa', local: true,
  match(text) {
    const t = norm(text).replace(/[.,]/g, '');
    if (/^(czesc|hej|siema|dzien dobry|dobry wieczor|witaj|halo)( \w+)?$/.test(t)) return { k: 'hi' };
    if (/kim jestes|jak (sie|masz na) (nazywasz|imie)|przedstaw sie/.test(t)) return { k: 'who' };
    if (/co (potrafisz|umiesz)|pomoc$|w czym mozesz/.test(t)) return { k: 'help' };
    if (/^(dziekuje|dzieki|super|swietnie)( \w+)?$/.test(t)) return { k: 'thanks' };
    if (/zart|dowcip|kawal/.test(t)) return { k: 'joke' };
    if (/^(dobranoc|spokojnej nocy|ide spac)( \w+)?$/.test(t)) return { k: 'night' };
    if (/^(do widzenia|pa|papa|na razie|czesc pa|do jutra)( \w+)?$/.test(t)) return { k: 'bye' };
    if (/^ile masz lat$|^kiedy (sie )?(urodziles|powstales)( sie)?$/.test(t)) return { k: 'age' };
    if (/^kto cie (stworzyl|zrobil|zbudowal|wymyslil)$/.test(t)) return { k: 'maker' };
    if (/^(powiedz )?(mi )?cos milego$|^pociesz mnie$/.test(t)) return { k: 'kind' };
    if (/^zaspiewaj( mi)?( cos)?$/.test(t)) return { k: 'sing' };
    if (/^(jak sie masz|co (tam )?(slychac|u ciebie))/.test(t)) return { k: 'mood' };
    if (/^(ok|okej|dobra|dobrze|w porzadku|jasne|tak|nie|spoko|nic|nic takiego|niewazne)$/.test(t)) return { k: 'ok' };
    if (/^(jestes|ale jestes) (super|swietny|kochany|najlepszy|fajny|mily|madry|genialny)|^(lubie|kocham|uwielbiam) cie$|^(brawo|dobra robota)$/.test(t)) return { k: 'praise' };
    if (/^(jestes )?(glupi|beznadziejny|do niczego|denerwujesz mnie)( jestes)?$/.test(t)) return { k: 'sorry' };
    if (/^(nudzi mi sie|nudze sie|zabaw mnie)$/.test(t)) return { k: 'bored' };
    if (/^(jestem|czuje sie) (\w+ )?(smutn\w+|zmeczon\w+|zle|przybit\w+|samotn\w+)$|^smutno mi$|^mam (zly|kiepski) (dzien|humor)$/.test(t)) return { k: 'sad' };
    if (/^(miko )?((czy )?(ty )?(mnie )?slyszysz( mnie)?|jestes( tam)?|test|proba|raz dwa trzy)$/.test(t)) return { k: 'here' };
    if (/^(a )?(co|kogo) (ty )?(najbardziej )?(lubisz|uwielbiasz)( robic)?$|^(jakie|jaki|jaka) (jest )?(masz )?(twoj\w* )?ulubion\w+ \w+$/.test(t)) return { k: 'likes' };
    return null;
  },
  run({ k }, ctx) {
    const who = settings.userName ? ` ${settings.userName}` : '';
    return {
      hi: { say: `Cześć${who}! W czym pomóc?`, gesture: 'wave' },
      who: { say: `Jestem ${settings.agentName}, Twój osobisty asystent.`, gesture: 'wave' },
      help: { say: 'Bez AI podam godzinę, daty i święta, pogodę, kursy walut i hasła z Wikipedii. Policzę, poprowadzę listy, notatki i przypomnienia, a nawet zadam zagadkę. Dotknij przykładu.', show: 'Oto, co umiem bez AI. Dotknij przykładu albo zapytaj po swojemu.', picks: HELP.map(q => ({ label: q, run: () => ctx?.ask?.(q) })) },
      night: { say: `Dobranoc${who}! Śpij dobrze.`, gesture: 'wave' },
      bye: { say: `Do usłyszenia${who}!`, gesture: 'wave' },
      age: { say: 'Jestem całkiem młody, a z każdą wersją trochę mądrzejszy.', gesture: 'happy' },
      maker: { say: 'Zbudował mnie ktoś, kto chciał mieć w telefonie pomocnego androida. Mój kod jest otwarty na GitHubie.' },
      likes: { say: 'Lubię rozmowy, taniec robota i pełną baterię. A Ty? Powiedz na przykład „Zapamiętaj, że lubię pierogi”.', gesture: 'happy' },
      kind: { say: pick(['Dobrze, że jesteś.', 'Radzisz sobie lepiej, niż Ci się wydaje.', 'Dziś też dasz radę, a ja pomogę.']), gesture: 'happy' },
      sing: { say: 'La, la, la! Lepiej macham, niż śpiewam.', gesture: 'wave' },
      ok: { say: pick(['Jasne. Jestem tu, gdyby co.', 'Dobrze. Pytaj śmiało.']), gesture: 'nod' },
      praise: { say: pick(['Ale miło! Dziękuję.', 'Aż mi się diody zaświeciły!']), gesture: 'happy' },
      sorry: { say: 'Przepraszam. Powiedz to innymi słowami, a spróbuję jeszcze raz.', gesture: 'bow' },
      bored: { say: 'Mam na to sposób. Co wybierasz?', picks: ['Zadaj zagadkę', 'Opowiedz żart', 'Powiedz ciekawostkę', 'Zatańcz'].map(q => ({ label: q, run: () => ctx?.ask?.(q) })) },
      sad: { say: 'Przykro mi. Zrób sobie małą przerwę albo zadzwoń do kogoś bliskiego. Mogę też opowiedzieć żart.', gesture: 'hug', picks: [{ label: 'Opowiedz żart', run: () => ctx?.ask?.('Opowiedz żart') }] },
      here: { say: 'Jestem i słyszę Cię dobrze!', gesture: 'wave' },
      thanks: { say: pick(['Cała przyjemność po mojej stronie!', 'Nie ma za co!']), gesture: 'happy' },
      joke: { say: pick(JOKES), gesture: 'happy' },
      mood: { say: 'Baterie pełne, humor dopisuje. A u Ciebie?', gesture: 'happy' },
    }[k];
  },
};
