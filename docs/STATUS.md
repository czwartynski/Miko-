# Stan prac

## Zrobione
- Rozmowa, postać z ruchami na prośbę, pogoda, waluty, wiadomości, budzik, minutnik, listy, 9 agentów AI, aparat
- Notatnik: dyktowanie, nagrania z odsłuchem, oferty z luźnej rozmowy
- Przypomnienia, także do notatek i ofert
- Moje tematy: wiadomości na żądanie, bez AI
- Dziennik błędów w ustawieniach
- Ekran list zakupów i zadań, równania, rabaty, VAT, średnia bez AI
- Nowy wygląd, 6 motywów (4 kolorowe, ciemny, jasny)
- Przypomnienia cykliczne: leki, rachunki, „Zrobione” i „Za 10 minut”
- Bezpieczeństwo: ocena wiadomości i linków, CERT Polska, pliki w VirusTotal
- Tłumacz tekstów, dyktowania i nagrań
- Opcjonalne konto Google: wspólne notatki, listy, przypomnienia, tematy
- Przypomnienia: odkładanie na dowolny termin, pilnowanie do potwierdzenia, spotkania z dnia i powiadomienie pół godziny wcześniej (APK)
- Widżet: Android (plan dnia, mikrofon), Windows i Mac (okienko na pulpicie, bez kalendarza)
- Kalendarz w APK: zajętość, wolne terminy, tydzień i miesiąc, kalendarze udostępnione, spotkania cykliczne, przypomnienia jako wpisy
- Dodawanie spotkań: APK wprost do kalendarza telefonu, gdzie indziej gotowy link do Kalendarza Google
- Windows i Mac: okno, zasobnik, autostart
- Kartoteka klientów: notatki, oferty, nagrania, przypomnienia i spotkania pod jednym nazwiskiem
- Zapis nagranej rozmowy jako tekst, podsumowanie z ustaleniami, zadaniami i terminami do zatwierdzenia
- Rachunek ze zdjęcia z przypomnieniem o płatności
- „Zadzwoń do…” z kontaktów telefonu (APK) albo z kartoteki
- Dokumenty Word z szablonów wbudowanych, własnych i z pliku .docx
- Poczta i teksty: tłumaczenie, streszczenie, poprawa, ocena, odpowiedź; schowek + Ctrl+Alt+K na komputerze, udostępnianie i zaznaczenie na Androidzie
- Poczta z programów: Apple Mail i klasyczny Outlook (`desktop/mail.cjs`), wtyczka Chrome i Edge do Gmaila i Outlooka w przeglądarce (`wtyczka/`)
- Nagrywanie ekranu na Windowsie i Macu (`desktop/capture.cjs`, `src/screen.js`), przegląd uprawnień Maca; brak zgody sam otwiera właściwe ustawienia
- Rozmowa wprost z widżetu: `TalkActivity` na Androidzie, `desktop/talk.js` i dymek przy ikonce na komputerze (`src/talk.js`)
- Lżejszy wygląd, okno bez paska tytułu na komputerze, dźwięk po dotknięciu Mika (`src/chirp.js`), aktualizacje sprawdzane co 6 godzin także przy stałej pracy w tle
- Nowa ikona z postaci 3D, grafiki do sklepu Play (`brand/sklep-play`), widżet-ikonka na Androida, Windows i Maca
- Automatyczne wydania na GitHubie oraz agenci: publikacja, redaktor, recenzent-opisow
- Kilkadziesiąt nowych pytań bez AI: godzina i data w wielu wersjach, święta, dni wolne, niedziele handlowe, Księżyc, słońce, imieniny, drobiazgi
- Polecenia do aplikacji bez AI: głos, kolory, okna, latarka; listy i notatki mówione potocznie
- Dźwięk przypomnień: własny dzwonek, dwa kanały powiadomień, próba i podpowiedź, co wycisza telefon
- Pytanie i przypomnienia prosto z widżetu (telefon i komputer)
- Rozumienie mowy na komputerze bez klucza i internetu (`desktop/ear.cjs`) i „Hej Miko”, domyślnie wyłączone
- Poranny skrót o wybranej godzinie (`src/morning.js`) i wydatki, także z paragonu (`src/expenses.js`), bez AI
- Agent `tester` i próby `npm run proby`; agenci mają osobne modele i poziomy, żeby zużywać mniej
- Kopia zapasowa w jednym pliku, sprawdzanie nowej wersji

## Do zrobienia
- Ważne daty z przypomnieniem, wyszukiwanie we wszystkim, pytania o treść PDF i Worda, urodziny z życzeniami, generator haseł we wtyczce
- „Hej Miko” na telefonie (Android nie pozwala łatwo słuchać w tle i szybko zużywa to baterię)
- Nagrania w synchronizacji (na razie tylko tekst notatek)
- Sklep Play: konto dewelopera, własny klucz wydania, plik AAB, zrzuty ekranu, formularz o danych
- Oferta jako PDF z danymi i logo
- Kalendarz Google w wersji na komputer

## Nie sprawdzone na prawdziwym sprzęcie
- APK na telefonie: głos, mikrofon, nagrywanie, powiadomienia, kalendarz
- Instalator Windows i aplikacja na Macu
- Prawdziwe klucze Claude, Gemini i VirusTotal
- Logowanie i synchronizacja z prawdziwym kontem Google (sprawdzone na udawanym serwerze i w losowych próbach łączenia)
- Kontakty, dzwonienie, zapis i udostępnianie plików oraz „Pomóż z tekstem” na prawdziwym telefonie
- Odczyt rachunków i podsumowania rozmów z prawdziwym modelem AI
- Własny dźwięk przypomnień, dzwonienie jak budzik i próba dźwięku na prawdziwym telefonie; latarka, głośność i klawiatura po dotknięciu „Zadaj pytanie” w widżecie
- Pobieranie maila i okno odpowiedzi w prawdziwym Apple Mail i Outlooku; wtyczka na prawdziwym Gmailu i Outlooku (sprawdzona na stronach próbnych)
- Skrót Ctrl+Alt+K naciśnięty na prawdziwej klawiaturze
- Małe okno rozmowy z widżetu na prawdziwym telefonie (sprawdzona sama strona i budowanie APK)
- Przezroczystość okna na Macu i przyciski okna na Windowsie po zmianie paska tytułu
- Nagrywanie ekranu i zgody systemu na prawdziwym Macu i Windowsie (sprawdzone na Linuksie)
- Rozumienie mowy i „Hej Miko” z prawdziwym głosem i mikrofonem, na Windowsie i Macu (sprawdzone na Linuksie z głosem syntetycznym)
- Powiadomienie porannego skrótu na prawdziwym telefonie
- Imieniny z Wikipedii (z chmury blokował je limit zapytań)
- Widżety Androida (plan dnia i ikonka) na prawdziwym telefonie; przeciąganie ikonki na Windows i Macu
- Zapis spotkania w prawdziwym kalendarzu telefonu
- Systemowe logowanie Google w APK (skompilowane, sprawdzone tylko z udawanym mostem Androida)
- Wysyłka pliku do VirusTotal z APK, głosy obcych języków w tłumaczu
- Pogoda i Wikipedia na żywo (z chmury blokował je limit zapytań)
- Wiadomości w PWA (GDELT)
