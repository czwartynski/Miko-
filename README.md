# Miko, osobisty asystent w postaci androida

Mówisz po polsku, a Miko odpowiada głosem, rusza ustami i gestykuluje. Jeden kod daje trzy wersje.

| | PWA (iPhone, komputer, Android) | APK (Android) | claude.ai |
|---|---|---|---|
| Rozmowa z AI | własny klucz API | własny klucz API | konto Claude, bez klucza |
| Mikrofon | przeglądarka | system Android | przeglądarka Chrome na komputerze, w innych klawiatura |
| Budzik i minutnik | tylko przy otwartej aplikacji | systemowy Zegar, działa przy zablokowanym ekranie | tylko przy otwartej stronie |
| Kalendarz Google | logowanie Google (konfiguracja niżej) | kalendarz telefonu, bez konfiguracji | konektor Google Calendar |
| Pogoda, waluty, Wikipedia, wiadomości | bez AI | bez AI | przez AI |

## Uruchomienie

```bash
npm install
npm run dev
```

Mikrofon i instalacja na telefonie wymagają HTTPS. Najprościej: repozytorium na GitHubie, Settings → Pages → Source: GitHub Actions. Plik `.github/workflows/deploy.yml` opublikuje PWA i zbuduje APK.

APK lokalnie (potrzebne Android SDK i Java 21):

```bash
npm run build && npx cap sync android && cd android && ./gradlew assembleDebug
```

To wersja testowa (debug), do instalacji na własnym telefonie. Do sklepu Google Play trzeba ją podpisać własnym kluczem.

## Moduł AI

Ustawienia → Moduł AI. Bez niego działają wszystkie umiejętności z tabeli. Z nim Claude rozmawia swobodnie, sam wybiera umiejętności i szuka w internecie. Do wyboru są dwaj dostawcy: Claude (klucz z platform.claude.com) i Google Gemini (klucz z aistudio.google.com). Klucz jest zapisany tylko w urządzeniu; ustaw u dostawcy limit wydatków. Nie wpisuj klucza w wersji udostępnianej innym: każdy użytkownik powinien mieć własny.

### Aparat

Ikona aparatu włącza podgląd na żywo. Miko dostaje jedną klatkę dopiero wtedy, gdy zadasz pytanie; zdjęć nie zapisuje. Potrzebny jest moduł AI.

### Agenci

Miko dobiera specjalistę do pytania, a kolor oczu pokazuje, kto odpowiada. Możesz też przypiąć jednego na stałe (ikona osób u góry): Kompan, Planista, Reporter, Badacz, Pisarz, Nauczyciel, Kucharz. Nowy agent to jeden wpis w `src/agents.js`: instrukcja, dozwolone umiejętności, szukanie w sieci i słowa, po których się włącza.

## Kalendarz Google w PWA

1. W console.cloud.google.com utwórz projekt i włącz Google Calendar API.
2. Skonfiguruj ekran zgody i dodaj siebie jako użytkownika testowego.
3. Utwórz identyfikator klienta OAuth typu „Aplikacja internetowa”. Jako adres przekierowania wpisz ten z ustawień Mika.
4. Wklej identyfikator w ustawieniach i wybierz „Połącz Kalendarz Google”.

Dostęp jest tylko do odczytu, a logowanie wygasa po około godzinie.

## Rozbudowa

Nowa umiejętność to jeden plik w `src/skills/` i wpis w `src/skills/index.js`:

```js
export default {
  name: 'nazwa', description: 'kiedy użyć (czyta to Claude)',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match: text => /słowo/.test(text) ? {} : null, // działa bez AI
  run: async input => ({ say: 'Odpowiedź na głos' }),
};
```

- `src/android.js` wygląd i animacja postaci
- `src/notebook.js`, `src/notes-store.js`, `src/offer.js` notatnik z dyktowaniem i nagraniami (`src/recorder.js`) i agent Handlowiec, który z luźnego tekstu robi ofertę
- `src/reminders.js`, `src/skills/reminder.js` przypomnienia: w APK jako powiadomienia telefonu, w PWA przy otwartej aplikacji
- `src/moves.js` ruchy na życzenie („pomachaj”, „podnieś lewą nogę”, „zatańcz”, „ukłoń się”, „pokaż się cały”)
- `src/lipsync.js` ruch ust z tekstu
- `src/voice-in.js`, `src/voice-out.js` słuch i głos
- `src/brain.js` moduł AI
- `android/.../AssistantPlugin.java` funkcje natywne

Źródła danych: Open-Meteo, NBP, Wikipedia, GDELT (wiadomości w PWA), RSS Polsat News, TVN24, RMF24 i Google News (wiadomości ogólne i lokalne w APK). W PWA z włączonym AI prasówkę robi Reporter, szukając w sieci.
