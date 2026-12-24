---
name: wydanie
description: Przygotowuje nową wersję Mika na wszystkie platformy. Użyj, gdy pada "wydaj", "nowa wersja" albo "wypuść".
---
1. Wykonaj skill `sprawdz`, a potem raz uruchom agenta `tester`. Agentów uruchamiaj przy wydaniu, nie po każdej drobnej zmianie.
2. Podnieś wersję w `package.json`, `desktop/package.json`, `wtyczka/manifest.json` oraz `versionName` i `versionCode` w `android/app/build.gradle`. `versionCode` zawsze rośnie.
   Zmień też numer w `package-lock.json` (dwa miejsca).
3. Opis do `docs/wydania/<wersja>.md` pisze agent `redaktor`, a sprawdza `recenzent-opisow`. Nanieś jego poprawki.
   Potem agent `instruktor` aktualizuje instrukcję PDF, żeby była gotowa razem z wersją.
4. Zaktualizuj `docs/STATUS.md`, zrób commit i wyślij na `main`. Właściciel zgodził się, żeby gotowe i sprawdzone wersje trafiały na GitHuba automatycznie.
5. Agent `publikacja` pilnuje budowania i wydania, aż będzie publiczne i kompletne.
6. Podaj link do wydania i krótko opisz, co nowego.
