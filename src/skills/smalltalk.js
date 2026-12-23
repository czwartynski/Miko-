import { norm } from './util.js';
import { settings } from '../settings.js';
const pick = a => a[Math.floor(Math.random() * a.length)];
const JOKES = ['Dlaczego programiści mylą Halloween z Bożym Narodzeniem? Bo 31 oct to 25 dec.', 'Mój ulubiony taniec? Oczywiście robot.', 'Poszedłem do lekarza, bo miałem wirusa. Kazał mi się zrestartować i dużo spać.'];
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
    if (/rzuc moneta|orzel czy reszka/.test(t)) return { k: 'coin' };
    if (/jak sie masz|co (tam )?slychac/.test(t)) return { k: 'mood' };
    return null;
  },
  run({ k }) {
    const who = settings.userName ? ` ${settings.userName}` : '';
    return {
      hi: { say: `Cześć${who}! W czym pomóc?`, gesture: 'wave' },
      who: { say: `Jestem ${settings.agentName}, Twój osobisty asystent.`, gesture: 'wave' },
      help: { say: 'Sprawdzę pogodę, kalendarz, kurs waluty albo hasło w Wikipedii. Policzę, rozwiążę równanie, poprowadzę listę zakupów i notatki, przypomnę o lekach i sprawdzę, czy wiadomość to nie oszustwo.' },
      thanks: { say: pick(['Cała przyjemność po mojej stronie!', 'Nie ma za co!']), gesture: 'happy' },
      joke: { say: pick(JOKES), gesture: 'happy' },
      coin: { say: pick(['Wypadł orzeł.', 'Wypadła reszka.']) },
      mood: { say: 'Baterie pełne, humor dopisuje. A u Ciebie?', gesture: 'happy' },
    }[k];
  },
};
