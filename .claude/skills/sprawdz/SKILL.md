---
name: sprawdz
description: Pełne sprawdzenie Mika po zmianach. Użyj, gdy pada "sprawdź", "czy działa" albo przed wysłaniem zmian.
---
1. Uruchom `npm run check` i popraw to, co nie przechodzi.
2. Przy zmianie wyglądu zrób zrzuty w Playwright dla 390x844, 360x640 i 1280x800 i obejrzyj je.
3. Przejrzyj `git diff` według punktów z `.claude/agents/recenzent.md`.
4. Dopisz do `docs/STATUS.md`, czego nie sprawdzono na prawdziwym urządzeniu.
5. Powiedz właścicielowi po polsku, co przeszło, a co nie.
