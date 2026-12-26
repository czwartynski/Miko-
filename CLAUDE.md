# Miko

Głosowy asystent po polsku z postacią androida 3D. Jeden kod w `src/`, cztery miejsca działania: PWA, APK (`android/`, Capacitor), Windows i Mac (`desktop/`, Electron) oraz artefakt claude.ai (`isClaudeHost`).

- Rozmawiaj z właścicielem po polsku, prosto, bez żargonu. Teksty w aplikacji też są po polsku.
- Bez frameworka: zwykłe moduły ES, three.js, Vite. Nie dodawaj zależności bez potrzeby.
- `@capacitor/local-notifications` musi zostać w wersji 8: dziewiątka wymaga AGP 9, a projekt ma AGP 8.13.
- Proste rzeczy działają bez AI. Niczego, co zużywa tokeny, nie uruchamiaj w aplikacji samoczynnie.
- Repozytorium jest publiczne: żadnych kluczy, haseł ani danych właściciela w kodzie i commitach.
- Notatki, nagrania i klucze użytkownika zostają w jego urządzeniu. Wyjątek: po dobrowolnym zalogowaniu kontem Google teksty notatek, listy, przypomnienia, tematy, klienci, szablony, wydatki, rachunki, zapas leków, dziennik auta, pamięć, ważne daty i czas pracy idą na jego Dysk, a skan PDF tylko po naciśnięciu „Zapisz na Dysku Google”; nagrania i miejsce parkowania nigdy, a klucze tylko po włączeniu wspólnych kluczy, w osobnym pliku zaszyfrowanym hasłem użytkownika (`src/vault.js`), nigdy jawnie. Zmiana formatu `localStorage` musi czytać stare dane.
- Nowa umiejętność to plik w `src/skills/`, wpis w `src/skills/index.js` i test. Zobacz `/nowa-umiejetnosc`.
- Nowy numer wersji na `main` sam tworzy publiczne wydanie na GitHubie, więc podnoś go tylko po pełnym sprawdzeniu i z opisem w `docs/wydania/`. Zobacz `/wydanie`.
- Ikony powstają z `brand/make.cjs`; nie poprawiaj plików PNG ręcznie.
- Przed commitem uruchom `npm run check`. Czego nie sprawdzono na prawdziwym urządzeniu, zapisz w `docs/STATUS.md`.

## Kto co robi

Właściciel chce oszczędzać droższe modele. Najdroższy planuje, rozstrzyga trudne sprawy i przegląda, a resztę oddaje agentom z `.claude/agents/`:

- `zwiadowca` (haiku) szuka miejsc w kodzie, `pomocnik` (haiku) robi zmiany na kilka wierszy, `pisarz-kodu` (sonnet) pisze funkcje według planu z listą plików i oczekiwanym zachowaniem.
- `straznik`, `kronikarz`, `publikacja` (haiku) sprawdzają, notują i pilnują wydania. `redaktor`, `recenzent-opisow`, `instruktor`, `tester` (sonnet) przygotowują wydanie. `recenzent` (opus) przegląda większe zmiany raz, przed wysłaniem.
- Zmiany, które obejmują klucze, logowanie, synchronizację albo format zapisanych danych, projektuje i sprawdza główny model.
- Nie zlecaj tego, co szybciej zrobić samemu: każdy agent zaczyna od zera i też kosztuje. Dwóch agentów nie zmienia naraz tych samych plików.
