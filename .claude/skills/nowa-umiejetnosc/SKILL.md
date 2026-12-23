---
name: nowa-umiejetnosc
description: Dodaje Mikowi nową umiejętność działającą bez AI i jako narzędzie AI. Użyj przy prośbach typu "niech Miko umie...".
---
1. Utwórz `src/skills/<nazwa>.js` z polami `name`, `description`, `inputSchema`, `match(text)`, `run(input, ctx)`. Wzór: `src/skills/units.js`.
   - `match` pracuje na `norm(text)` (małe litery, bez polskich znaków) i zwraca `null`, gdy to nie to polecenie.
   - `run` zwraca `{ say, data?, links?, gesture? }`; `say` jest czytane na głos, więc krótko i bez adresów.
   - `online: true`, gdy potrzebuje sieci; `direct`, gdy polecenie ma działać od razu mimo włączonego AI; `local: true`, gdy AI nie ma go używać.
2. Dopisz ją do `src/skills/index.js`, a gdy pasuje do agenta, także do jego `skills` w `src/agents.js`.
3. Dodaj test w `test/skills.test.js`: zdania, które mają trafiać, i podobne, które nie mogą.
4. Uruchom `npm run check` i dopisz umiejętność do README.
