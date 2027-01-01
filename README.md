# Miko, osobisty asystent w postaci androida

**[Instrukcja w PDF, ze zrzutami ekranu](docs/Instrukcja-Miko.pdf)** · **[Pobierz najnowszą wersję](https://github.com/czwartynski/Miko-/releases/latest)**

Mówisz po polsku, a Miko odpowiada głosem, rusza ustami i gestykuluje.

## Instalacja

| Urządzenie | Plik z [wydania](https://github.com/czwartynski/Miko-/releases/latest) |
|---|---|
| Android | `Miko-<wersja>.apk` |
| Windows | `Miko-Windows.exe` |
| Mac z procesorem Apple (M1 i nowsze) | `Miko-Mac.dmg` |
| Linux: Ubuntu, Mint, Debian | `Miko-Linux.deb` |
| Inny Linux | `Miko-Linux.AppImage` |
| Wtyczka do przeglądarki | `Miko-Wtyczka.zip` |
| Instrukcja ze zrzutami | `Instrukcja-Miko.pdf` |

Na Maca z Intelem ostatnią wersją jest [1.23.0](https://github.com/czwartynski/Miko-/releases/tag/v1.23.0). Nowszego pliku `Miko-Mac.dmg` nie pobieraj. Wersja na Linuksa jest nowa i mało sprawdzona. Nie czyta programu pocztowego i nie uruchamia się razem z komputerem.

## Wersje w przeglądarce i na telefonie

Ten sam kod działa też jako PWA i na claude.ai.

| | PWA (iPhone, komputer, Android) | APK (Android) | claude.ai |
|---|---|---|---|
| Rozmowa z AI | własny klucz API | własny klucz API | konto Claude, bez klucza |
| Mikrofon | przeglądarka | system Android | przeglądarka Chrome na komputerze, w innych klawiatura |
| Budzik i minutnik | tylko przy otwartej aplikacji | systemowy Zegar, działa przy zablokowanym ekranie | tylko przy otwartej stronie |
| Kalendarz Google | logowanie Google (konfiguracja niżej) | kalendarz telefonu, bez konfiguracji | konektor Google Calendar |
| Pogoda, waluty, Wikipedia, wiadomości | bez AI | bez AI | przez AI |

Menu ma trzy zakładki: „Na co dzień”, „AI” i „Ustawienia”. W ostatniej każdą część ustawień otwiera się osobno, a „Wszystkie ustawienia” pokazują całą listę. Na górze menu możesz przypiąć ulubione: „Na co dzień” → „Przypnij ulubione”, do 6 kafelków z zakładek „Na co dzień” i „AI”, potem „Gotowe”. Ulubione są osobne na każdym urządzeniu.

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

Ustawienia → Moduł AI. Bez niego działają wszystkie umiejętności z tabeli. Z nim Miko rozmawia swobodnie, sam wybiera umiejętności i szuka w internecie. Do wyboru są: Claude (klucz z platform.claude.com), Google Gemini (klucz z aistudio.google.com), DeepSeek (klucz z platform.deepseek.com) i OpenRouter (jeden klucz do Qwen, Mistral i innych, także darmowych modeli). Klucz jest zapisany tylko w urządzeniu; ustaw u dostawcy limit wydatków. Nie wpisuj klucza w wersji udostępnianej innym: każdy użytkownik powinien mieć własny.

Gdy podłączone są co najmniej dwie AI, ich kolejność ustawia się w „Agenci AI” przyciskami „Wyżej” i „Niżej” albo głosem: „Najpierw pytaj Gemini, potem DeepSeek”. Jeśli pierwsza jest zajęta, ma skończone środki lub zły klucz, Miko pyta następną i pisze, kto odpowiedział. Można to wyłączyć. Płatna AI policzy sobie za takie pytanie.

### Aparat

Ikona aparatu włącza podgląd na żywo. Miko dostaje jedną klatkę dopiero wtedy, gdy zadasz pytanie; zdjęć nie zapisuje. Potrzebny jest moduł AI.

### Agenci

Miko dobiera specjalistę do pytania, a kolor oczu pokazuje, kto odpowiada. Możesz też przypiąć jednego na stałe (Menu → AI → Agenci AI): Kompan, Planista, Reporter, Badacz, Handlowiec, Pisarz, Strażnik, Nauczyciel, Kucharz. Nowy agent to jeden wpis w `src/agents.js`: instrukcja, dozwolone umiejętności, szukanie w sieci i słowa, po których się włącza.

## Konto Google: wspólne dane na telefonie i komputerze

Logowanie jest opcjonalne. Bez niego Miko działa w całości na jednym urządzeniu. Po zalogowaniu notatki, listy, przypomnienia, tematy, klienci, wydatki, rachunki, zapas leków, dziennik auta, pamięć, ważne daty, czas pracy, gwarancje ze zdjęciami paragonów oraz adresy domu i pracy są wspólne. Po aktualizacji do 1.22.0 zaktualizuj Mika na wszystkich urządzeniach: starsza wersja przestanie się synchronizować (danych nie straci). Skany PDF trafiają na Dysk tylko po naciśnięciu „Zapisz na Dysku Google”. Klucze do AI i VirusTotal można dołączyć osobno: trafiają do pliku „Miko - klucze.json” zaszyfrowanego hasłem użytkownika (`src/vault.js`). Miejsce parkowania, ustawienia, rozmowy i pliki nagrań nie są wysyłane. Dane leżą w jednym pliku „Miko - wspólne dane.json” na Twoim Dysku Google, a Miko nie widzi innych plików (zakres `drive.file`).

Konfiguracja, raz:

1. W console.cloud.google.com utwórz projekt i włącz **Google Drive API**.
2. Skonfiguruj ekran zgody dla użytkowników zewnętrznych i opublikuj aplikację. W trybie testowym logowanie wygasa po 7 dniach.
3. Utwórz identyfikator klienta OAuth typu „TV i urządzenia z ograniczoną możliwością wpisywania”.
4. W Miku: Ustawienia → Konto Google → Jednorazowa konfiguracja. Wklej identyfikator i hasło klienta, na każdym urządzeniu te same.
5. Wybierz „Zaloguj kontem Google” i wpisz pokazany kod na google.com/device.

W APK jest zwykły wybór konta Google, bez kodu i wklejania. W tym samym projekcie utwórz klienta OAuth typu „Android” i wpisz nazwę pakietu oraz odcisk SHA-1, które Miko pokazuje w Ustawienia → Konto Google → Jednorazowa konfiguracja. Odcisk zależy od podpisu, więc APK z GitHuba ma inny.

Synchronizacja rusza po zmianie, po otwarciu Mika i co 3 minuty, gdy działa. Przypomnienie dodane na komputerze trafi do telefonu dopiero, gdy otworzysz tam Mika. Gdy zmienisz tę samą notatkę w dwóch miejscach, zostaną obie wersje.

## Co Miko wie bez AI

Godzina i data na wiele sposobów (także w innych miastach), święta, odliczanie dni, dni wolne, niedziele handlowe, zmiana czasu, faza Księżyca, wschód i zachód słońca, imieniny, losowanie, hasła, literowanie, stan baterii, numery alarmowe, zagadki. Listę przykładów pokaże po pytaniu „Co umiesz?”. Kod: `src/skills/time.js`, `dates.js`, `bits.js`.

Zwykłe zdania też działają bez AI: „Skończyło się mleko”, „O 17 przypomnij mi o lekarzu”, „Kupiłem buty za 200 zł”, „Zabierz mnie do domu” (`src/skills/phrases.js`). W jednym zdaniu można wydać kilka poleceń, a jedno „Cofnij” cofa wszystkie. Gdy Miko nie rozumie, podsuwa najbliższe polecenia i wybrane umie zapamiętać pod słowami użytkownika.

## Budziki

„Budź mnie od poniedziałku do piątku o 6:30”, „Budzik na 5:00, samolot”, „Budzik na 5 stycznia o 4:30” albo okno „Budziki” w menu. Na telefonie budzik trafia do systemowego Zegara. Zegar nie przyjmuje daty od innych aplikacji, więc przy dalszym dniu Miko proponuje budzik co tydzień albo jednorazowe przypomnienie. Na komputerze dzwoni włączony Miko, z drzemką (`src/skills/alarm.js`).

## Nie przeszkadzaj

„Nie przeszkadzaj do 14” (albo „przez godzinę”, „do rana”), „Koniec ciszy”, „Co mnie ominęło?”. Przypomnienia czekają do końca ciszy, a leki, budzik i minutnik dzwonią normalnie. O spotkaniach, które minęły, Miko mówi po ciszy. Telefon pilnuje tego także przy zamkniętej aplikacji, na komputerze Miko musi działać. Cisza dotyczy tylko urządzenia, na którym ją włączono (`src/quiet.js`, `src/skills/quiet.js`, `QuietEnd.java`).

## Klienci, dokumenty i poczta

- **Klienci**: „Dodaj klienta Jan Kowalski, telefon…”, „Co ustaliłem z Kowalskim?”. Karta zbiera wpisy przypisane oraz te, w których pada nazwisko.
- **Rozmowy**: nagranie w notatniku → „Zamień na tekst” (Gemini) → „Podsumuj rozmowę”. Nic nie zapisuje się bez zatwierdzenia.
- **Skan paragonu**: „Zeskanuj fakturę”. Potrzebny moduł AI.
- **Wydatki**: „Wydałem 50 zł na paliwo”, „Ile wydałem w tym miesiącu?”. Działa bez AI, a zeskanowany paragon dolicza się po zatwierdzeniu. Po zalogowaniu kontem Google wydatki są wspólne na urządzeniach.
- **Rachunki**: „Prąd 180 zł do 15 stycznia”, także co miesiąc. Miko przypomina przed terminem, a „Zapłacone” dopisuje kwotę do wydatków (`src/bills.js`).
- **Apteczka**: leki na stałe i doraźne, data ważności z przypomnieniem, zakupy z ceną i sumą. „Mam 30 tabletek Euthyroxu”, „Wziąłem ibuprofen”. Każde „Zrobione” odejmuje dawkę, a na tydzień przed końcem lek trafia na listę zakupów (`src/meds.js`).
- **Dziennik auta**: tankowania, spalanie, wymiana oleju i naprawy, na razie dla jednego auta (`src/car.js`).
- **Skan do PDF**: prostuje zdjęcia kartek i składa je w jeden plik, bez AI i internetu (`src/scan.js`, `src/scan-image.js`).
- **Poranny skrót**: „Poranny skrót codziennie o 7:30” albo godzina w ustawieniach. Komputer mówi sam, telefon wysyła powiadomienie. Bez AI.
- **Dokumenty**: szablony z polami `{{nazwa}}`, także z własnego pliku Word. Wynik to edytowalny plik .docx.
- **Poczta i teksty**: na komputerze skopiuj mail i naciśnij Ctrl+Alt+K (Mac: Control+Option+K), na Androidzie zaznacz tekst i wybierz „Pomóż z tekstem”. Z Apple Mail i klasycznego Outlooka Miko sam pobiera zaznaczoną wiadomość (`desktop/mail.cjs`), a do Gmaila i Outlooka w przeglądarce jest [wtyczka](wtyczka/README.md).
- **Zadzwoń do…**: APK dzwoni z kontaktów po trzech sekundach na rozmyślenie się. Moduł AI nie może dzwonić sam.
- **Kopia zapasowa**: Menu → Ustawienia → Kopia zapasowa.
- **Nowa wersja**: APK i aplikacje na komputer raz dziennie porównują swoją wersję z najnowszym wydaniem (Releases) w tym repozytorium, bez wysyłania danych użytkownika. Dają jedno powiadomienie na wersję (Android także przy zamkniętym Miku, komputer gdy Miko działa), kropkę przy przycisku menu i pasek w menu. Na Androidzie „Pobierz i zaktualizuj” pobiera APK z tego repozytorium i przekazuje go instalatorowi systemu (`Updater.java`), na komputerze jest link. Bez dotknięcia nic się nie instaluje. Wyłącznik: Ustawienia → Pomoc. PWA aktualizuje się sama (`src/update.js`, `UpdateWatch.java`).

## Widżety i ikona

Ustawienia → Pomoc albo menu w zasobniku: plan dnia lub sama ikonka Miko, której dotknięcie włącza rozmowę bez otwierania całego Mika: na telefonie w małym oknie, na komputerze w widżecie lub dymku. W planie dnia na komputerze jest pole na pytanie, na telefonie przyciski „Zadaj pytanie” i „Przypomnienia”. Ikony i grafiki do sklepu Play robi `node brand/render.cjs && node brand/make.cjs` z postaci 3D.

## Nagrywanie ekranu

Na komputerze powiedz „Nagraj ekran”, wybierz ekran lub okno i ewentualnie swój głos. Film trafia do folderu Miko w Twoich filmach i nigdzie nie jest wysyłany. Mac poprosi o zgodę przy pierwszym użyciu; wszystkie zgody są w Ustawieniach, „Uprawnienia na Macu”.

## Bezpieczeństwo

- Podejrzany SMS, mail lub link: ocena w urządzeniu, bez AI (`src/scam.js`). W APK i na komputerze także lista ostrzeżeń CERT Polska, pobierana dopiero przy sprawdzaniu linku. Sprawdzany adres nie jest nigdzie wysyłany.
- Pliki w VirusTotal (APK i komputer, własny darmowy klucz): najpierw sam odcisk SHA-256, cały plik dopiero po potwierdzeniu i bez prawdziwej nazwy.
- Miko nie jest antywirusem, a brak ostrzeżenia nie jest gwarancją.

## Kalendarz Google na komputerze

Potrzebne jest to samo konto i ten sam klient OAuth co do wspólnych danych („TV i urządzenia z ograniczoną możliwością wpisywania”).

1. W console.cloud.google.com, w tym samym projekcie, włącz Google Calendar API.
2. W Miku otwórz Ustawienia, Konto Google i wybierz „Połącz Kalendarz Google”. Wpisz kod na stronie Google i zaznacz zgodę na kalendarz.

Miko widzi kalendarze zaznaczone na liście w Kalendarzu Google, także udostępnione (`src/google.js`). Po zgodzie na zapis dodaje, przesuwa i odwołuje spotkania po potwierdzeniu (`src/events.js`, `src/skills/meeting.js`). Przy logowaniu kodem Google przyjmuje tylko pełną zgodę `auth/calendar`. Kto połączył kalendarz przed 1.17.0, ma sam odczyt i w ustawieniach zobaczy „Pozwól zmieniać spotkania”. Tak samo działa to w PWA.

## Kalendarz Google w PWA, tylko główny kalendarz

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

- `src/clients.js`, `src/names.js` kartoteka i polska odmiana nazwisk, `src/docs.js`, `src/docx.js` dokumenty Word, `src/mail.js` poczta, `src/summary.js` podsumowania i rachunki, `src/backup.js`, `src/update.js`
- `src/themes.js` motywy, `src/reminders-view.js` okno przypomnień, `src/translate.js` tłumacz tekstów i nagrań
- `src/account.js`, `src/sync.js`, `src/merge.js` konto Google i łączenie danych z kilku urządzeń
- `src/android.js` wygląd i animacja postaci
- `src/notebook.js`, `src/notes-store.js`, `src/offer.js` notatnik z kategoriami, dyktowaniem, nagraniami głosu i wideo (`src/recorder.js`) i agent Handlowiec, który z luźnego tekstu robi ofertę
- `src/reminders.js`, `src/skills/reminder.js` przypomnienia: w APK jako powiadomienia telefonu, w PWA przy otwartej aplikacji
- `src/moves.js` ruchy na życzenie („pomachaj”, „podnieś lewą nogę”, „zatańcz”, „ukłoń się”, „pokaż się cały”)
- `src/lipsync.js` ruch ust z tekstu
- `src/voice-in.js`, `src/voice-out.js` słuch i głos
- `src/brain.js` moduł AI
- `android/.../AssistantPlugin.java` funkcje natywne

Źródła danych: Open-Meteo, NBP, Wikipedia, GDELT (wiadomości w PWA), RSS Polsat News, TVN24, RMF24 i Google News (wiadomości ogólne i lokalne w APK). W PWA z włączonym AI prasówkę robi Reporter, szukając w sieci.

## Windows, Mac i Linux

Folder `desktop/` to ta sama aplikacja w oknie Electrona. Zamknięcie okna chowa Mika do zasobnika (Windows, Linux) albo na pasek menu (Mac), a przypomnienia działają dalej. Mac wymaga procesora Apple. Na Linuksie nie ma czytania programu pocztowego ani uruchamiania razem z komputerem. Pliki `Miko-Windows.exe`, `Miko-Mac.dmg`, `Miko-Linux.deb` i `Miko-Linux.AppImage` buduje GitHub: zakładka Actions, ostatnie uruchomienie, sekcja Artifacts. Aplikacje nie są podpisane, więc system ostrzeże przy pierwszym uruchomieniu. Mowę na tekst zamienia tam model pobierany raz w Ustawieniach (patrz niżej), a bez niego Gemini. Kalendarza Google w tej wersji nie ma.

Lokalnie: `npm run build && cd desktop && npm ci && npm start`.

## Daty, nawyki, szukanie i pomoc w drodze

- **Ważne daty i urodziny**: „Ubezpieczenie auta kończy się 15 maja”, „Anna ma urodziny 12 marca”, „Napisz życzenia urodzinowe”. Miko przypomina przed terminem. W APK urodziny można wczytać z kontaktów. Daty i przypomnienia o nich synchronizują się po zalogowaniu. Kod: `src/important.js`.
- **Nawyki**: „Dodaj nawyk szklanka wody o 10”. To codzienne przypomnienie z odhaczaniem i serią dni (`src/habits.js`).
- **Szukaj**: „Gdzie zapisałem numer polisy?” przeszukuje notatki, listy, przypomnienia, klientów, daty i wydatki (`src/find.js`).
- **Zapytaj o plik**: PDF, Word i tekst do 14 MB. Wymaga AI; plik trafia do wybranego dostawcy (`src/ask-file.js`).
- **Oferty**: stan „wysłana” ustawia przypomnienie po czterech dniach. „Wysłałem ofertę Kowalskiemu”, „Które oferty czekają?” (`src/offers.js`).
- **Lokalizacja**: „Miałem wypadek”, „Wyślij moją lokalizację do Anny”, „Znajdź najbliższą stację i nawiguj”. SMS zawsze wysyła użytkownik, a adres podaje system Android (`src/skills/place.js`).
- **Parking**: „Zaparkowałem tutaj”, „Zaparkowałem na poziomie -2, miejsce 14”, „Zaprowadź mnie do auta”. Pamięta jedno, ostatnie miejsce (`src/skills/place.js`).
- **Czas pracy**: przycisk Start i Stop, stawka godzinowa osobno dla każdego klienta, poprawianie wpisów, sumy miesięczne i zestawienie w Wordzie (`src/work.js`). Na Androidzie Start i Stop są też na widżecie: naciśnięcia czekają w telefonie, aż aplikacja je zapisze (`MikoWidget.java`, `src/widget.js`).
- **Zakupy dla kogoś i od kogoś**: „Wyślij listę zakupów do Anny”, „Udostępnij osobie” albo komunikator. Otrzymaną wiadomość udostępnia się do Mika lub wkleja, a on dopisuje brakujące produkty (`src/share-list.js`).

## Stop, wstrzymaj, anuluj, ponów

Główny przycisk pokazuje, co zrobi: mikrofon zaczyna słuchać, kwadrat kończy słuchanie albo mówienie, krzyżyk anuluje zadanie. Obok jest „Wstrzymaj” i „Wznów”, a podczas słuchania krzyżyk, który porzuca wypowiedź. Wstrzymane zadanie nie wykonuje kolejnych kroków. Gdy AI jest zajęta albo nie ma internetu, pojawia się „Ponów” (działa też słowo „Ponów”).

## Dom, tydzień, prezenty, styl i gwarancje

Wszystko działa bez AI.

- **Dom i praca**: „Adres domu to Długa 5, Kraków”, „Zapisz to miejsce jako dom”, „Nawiguj do domu”, „Ile mam do pracy?”. Adresy są też w Ustawienia → Asystent. Odległość jest w linii prostej, a trasę z korkami pokazują Mapy Google (`src/places.js`, `src/skills/home.js`).
- **Podsumowanie tygodnia**: „Podsumowanie tygodnia” albo o stałej porze: „Podsumowanie tygodnia w niedzielę o 18:00”. Domyślnie wyłączone. Telefon wysyła powiadomienie, którego trzeba dotknąć, a na komputerze Miko musi działać (`src/skills/weekly.js`).
- **Podpowiedzi prezentów**: „Anna lubi ceramikę”, „Pomysł na prezent dla Anny: kubek”, „Co kupić Annie?”. Podpowiedź trafia do przypomnienia tydzień przed urodzinami (`src/gifts.js`).
- **Styl odpowiedzi**: „Mów krótko”, „Odpowiadaj dokładniej” (odpowiedzi AI), „Mów normalnie”, „Zwracaj się do mnie po imieniu”; także w Ustawienia → Asystent.
- **Gwarancje i paragony**: „Kupiłem pralkę, gwarancja 2 lata”, „Gdzie mam paragon za pralkę?”, „Do kiedy mam gwarancję na pralkę?”. Przypomnienia miesiąc i tydzień przed końcem; zdjęcie zostaje w urządzeniu, a po zalogowaniu trafia też na Dysk (`src/warranty.js`).

## Mowa na komputerze i „Hej Miko”

Ustawienia → Głos → „Rozumienie mowy bez klucza”. Miko pobiera raz około 490 MB i sprawdza sumę kontrolną, a potem rozumie mowę bez internetu. Silnik: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0), model: [Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) firmy NVIDIA (CC BY 4.0), wykrywanie mowy: [Silero VAD](https://github.com/snakers4/silero-vad) (MIT). Kod: `desktop/ear.cjs`, `desktop/ear-host.cjs`, `src/ear.js`. „Hej Miko” jest domyślnie wyłączone. Nasłuch włącza się w ustawieniach, głosem albo w menu przy zegarze: na 15 minut, na godzinę lub na stałe. Po wyłączeniu mikrofon jest zamykany.

## Bateria i pamięć

Postać w spoczynku rysuje się rzadziej, po minucie bezczynności zasypia, a dotknięcie ją budzi. Schowany Miko nic nie rysuje i oddaje pamięć grafiki. Gdy Android z braku pamięci zamknie stronę Mika, aplikacja odświeża się sama (`src/android.js`, `MainActivity.java`).

## Próby

`npm run proby` klika po Miku jak użytkownik, w widoku telefonu i na komputerze (`scripts/proby/`).

## Moje tematy

`src/topics.js` zbiera nagłówki na wybrane hasła bez AI, więc nie zużywa tokenów. Szuka po „wyszukaj” lub dotknięciu, a raz dziennie sam tylko po włączeniu tej opcji.

## Listy i proste zadania

`src/lists.js` to ekran zakupów i zadań, wspólny z poleceniami głosowymi. `src/skills/solve.js` rozwiązuje równania z x, liczy rabaty, VAT i średnią bez AI.

## Dziennik błędów

Ustawienia, Pomoc, „Dziennik błędów”: ostatnie 100 wpisów (`src/log.js`), do podejrzenia, skopiowania i wyczyszczenia. Klucze, parametry adresów, e-maile i długie cytaty są usuwane przed zapisem.

## Praca z Claude Code

`CLAUDE.md` opisuje zasady projektu, `docs/STATUS.md` stan prac. W `.claude/` są skille `/sprawdz`, `/wydanie`, `/nowa-umiejetnosc` oraz agenci `straznik`, `recenzent` i `kronikarz`.
