# Polityka prywatności aplikacji Miko

Miko to osobisty asystent działający na urządzeniu użytkownika. Autor nie prowadzi serwera i nie otrzymuje danych użytkowników. W aplikacji nie ma reklam ani śledzenia.

## Co zostaje w urządzeniu
Notatki, listy, przypomnienia, kartoteka klientów, wydatki, rachunki do zapłaty, zapas leków, dziennik auta, ważne daty, czas pracy, pamięć (osoby z numerami, fakty i własne polecenia), miejsce parkowania, szablony dokumentów, rozmowy, nagrania, ustawienia i klucze do usług.

Kopię zapasową użytkownik tworzy sam i sam wybiera, gdzie zapisać plik. Nie ma w nim kluczy ani haseł, ale nie jest zaszyfrowany.

## Kontakty i telefon
Na Androidzie, po zgodzie użytkownika, Miko odczytuje kontakty dopiero na polecenie „zadzwoń do…” albo „wyślij do…”, żeby znaleźć numer, oraz po dotknięciu „Urodziny z kontaktów”. Wtedy zapisuje w ważnych datach tylko imię i dzień urodzin. Poza tym nie zapisuje kontaktów i nigdzie nie wysyła, także do modułu AI. Połączenie rusza tylko na polecenie użytkownika. Do kartoteki trafia tylko kontakt wskazany w systemowym oknie wyboru.

Listę zakupów można wysłać osobie wskazanej w systemowym oknie kontaktów. Miko nie czyta SMS-ów, a schowek odczytuje tylko po dotknięciu „Wklej listę” albo na polecenie użytkownika.

SMS Miko tylko przygotowuje. Wysyła go użytkownik w swojej aplikacji do wiadomości.

## Lokalizacja
Miko odczytuje położenie dopiero na polecenie, na przykład „Wyślij moją lokalizację”, „Zaparkowałem tutaj” albo przy pytaniu o pogodę w okolicy. Nie śledzi go w tle. Na Androidzie adres podaje usługa systemowa telefonu, a pogodę Open-Meteo. Miejsce parkowania zostaje w urządzeniu.

## Konto Google (opcjonalne)
- Gdy użytkownik korzysta z modułu AI, do pytania dołączane są zapamiętane imiona bliskich i fakty, bez numerów telefonów i bez własnych poleceń. Pamięć powstaje tylko na wyraźną prośbę i można ją skasować w menu, w „Pamięć”.
- Po dobrowolnym zalogowaniu Miko zapisuje na Dysku Google użytkownika jeden plik „Miko - wspólne dane.json”. Są w nim teksty notatek, listy, przypomnienia, śledzone tematy, kartoteka klientów, własne szablony tekstowe, wydatki, rachunki do zapłaty, dziennik auta, ważne daty, czas pracy, pamięć Mika (także numery bliskich, które użytkownik z nią połączył) oraz nazwy leków z ich zapasem i porami. Miejsca parkowania w nim nie ma. Służy tylko do przenoszenia ich między urządzeniami tego użytkownika.
- Klucze do AI i VirusTotal trafiają na Dysk tylko wtedy, gdy użytkownik włączy „Wspólne klucze”. Leżą w osobnym pliku „Miko - klucze.json”, zaszyfrowanym hasłem użytkownika. Miko nie zapisuje tego hasła, ale na urządzeniu trzyma utworzony z niego klucz szyfrujący, do czasu wyłączenia tej opcji lub wylogowania. Plik można usunąć przyciskiem w ustawieniach.
- Skan PDF trafia na Dysk, do folderu „Miko - skany”, tylko po naciśnięciu „Zapisz na Dysku Google”.
- Miko używa zakresu `drive.file`, więc widzi tylko pliki, które sam utworzył. Adres e-mail pokazuje w ustawieniach, żeby było wiadomo, które konto jest połączone.
- Po zalogowaniu telefon po każdym przypomnieniu kilka razy odczytuje w tle wspólny plik Mika z Dysku, żeby zgasić to, co potwierdzono na innym urządzeniu. Nic wtedy nie wysyła.
- Na komputerze i w przeglądarce można osobno połączyć Kalendarz Google. Miko czyta wtedy widoczne kalendarze użytkownika, także te, które inni mu udostępnili. Przy tym sposobie logowania Google nie oferuje węższej zgody na zapis, więc zgoda obejmuje cały kalendarz. Miko dodaje, zmienia i usuwa tylko te spotkania, które użytkownik wskaże i zatwierdzi. O zmianie spotkania z gośćmi Google wysyła im wiadomość, a Miko uprzedza o tym wcześniej. Wydarzenia nie trafiają do wspólnego pliku na Dysku.
- Dane z konta Google nie są sprzedawane ani używane do reklam lub trenowania modeli przez autora.
- Dostęp można cofnąć na https://myaccount.google.com/connections, a plik usunąć z Dysku.

## Kalendarz
Na Androidzie, po zgodzie użytkownika, Miko odczytuje kalendarz telefonu i dodaje do niego spotkania, o które użytkownik poprosi. W innych wersjach robi to samo po połączeniu Kalendarza Google, a bez niego otwiera gotowe wydarzenie, które użytkownik sam zapisuje.

## Skany dokumentów
Zdjęcia kartek są prostowane i składane w PDF w urządzeniu, bez wysyłania. Miko trzyma je tylko w pamięci, do zamknięcia aplikacji. Gotowy plik użytkownik sam zapisuje, wysyła albo umieszcza na swoim Dysku Google.

## Usługi, z których korzysta użytkownik
Gdy użytkownik zada pytanie lub włączy daną funkcję, potrzebne do tego dane trafiają bezpośrednio do wybranej usługi:
- moduł AI: Claude (Anthropic) lub Gemini (Google), z własnym kluczem użytkownika; treść pytania, ostatnia część rozmowy, a na żądanie zdjęcie, nagranie, tekst do tłumaczenia lub wynik użytej umiejętności, np. wydarzenia z kalendarza, pozycje list albo notatki o kliencie; po naciśnięciu odpowiedniego przycisku także treść maila, zdjęcie rachunku lub notatki do podsumowania
- rozpoznawanie mowy: usługa systemu lub przeglądarki, a na komputerze Gemini
- pogoda, godzina w innym mieście, kursy walut, encyklopedia, imieniny i wiadomości: nazwa miejscowości lub szukane hasło
- GitHub: raz dziennie pytanie o numer najnowszej wersji, bez danych użytkownika; można to wyłączyć w ustawieniach
- VirusTotal: odcisk pliku, a cały plik dopiero po potwierdzeniu

Te usługi mają własne zasady prywatności.

## Poczta
Na komputerze Miko czyta zaznaczoną wiadomość z Apple Mail lub Outlooka tylko na polecenie użytkownika. Wtyczka do przeglądarki czyta otwartą wiadomość dopiero po naciśnięciu przycisku i przekazuje ją do Mika przez schowek. Miko nie zna haseł do poczty, nie wysyła wiadomości i nie przechowuje ich, chyba że użytkownik zapisze wynik w notatniku.

## Nagrywanie ekranu
Nagranie zaczyna się tylko na polecenie użytkownika i po wybraniu ekranu lub okna. Film zostaje na jego komputerze, w folderze filmów.

## Usuwanie danych
Odinstalowanie aplikacji lub wyczyszczenie jej danych usuwa wszystko z urządzenia.

## Kontakt
Zgłoszenia: https://github.com/czwartynski/Miko-/issues

Ostatnia zmiana: 24 grudnia 2026
