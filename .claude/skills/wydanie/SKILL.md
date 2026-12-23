---
name: wydanie
description: Przygotowuje nową wersję Mika na wszystkie platformy. Użyj, gdy pada "wydaj", "nowa wersja" albo "wypuść".
---
1. Wykonaj skill `sprawdz`.
2. Podnieś wersję w `package.json`, `desktop/package.json` oraz `versionName` i `versionCode` w `android/app/build.gradle`. `versionCode` zawsze rośnie.
3. Zaktualizuj `docs/STATUS.md`, zrób commit i wyślij na `main`. Wysyłaj tylko wtedy, gdy właściciel o to prosi.
4. Poczekaj na GitHub Actions (`gh run watch`). Zadania: `pwa`, `apk`, `komputer` (Windows i Mac).
5. Podaj link do uruchomienia z plikami do pobrania i krótko opisz, co nowego.
