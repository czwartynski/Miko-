// Potoczne zdania zamieniane na takie, które rozumieją umiejętności. Bez AI. Nowe powiedzenie = jedna linijka tutaj i jedno zdanie w test/dane/zdania.txt.
// Litery w regułach można pisać bez ogonków w obie strony: „zaswiec” pasuje do „zaświeć”.
import { norm } from './util.js';
import { isCrisis } from './smalltalk.js';
const LET = { a: 'aą', c: 'cć', e: 'eę', l: 'lł', n: 'nń', o: 'oó', s: 'sś', z: 'zźż' };
// zamienia zwykłe litery na zestawy z ogonkami, omijając klasy [], \p{…} i znaki po ukośniku
const any = src => src.replace(/\\p\{\w+\}|\\.|\[[^\]]*\]|\(\?[:=!<]+|[acelnosz]/g, m => LET[m] ? `[${LET[m]}]` : /^\[[a-z]+\]$/.test(m) ? m.replace(/[acelnosz]/g, c => LET[c]) : m);
const re = src => new RegExp(any(`^(?:${src})$`), 'iu');
const DAY = 'dzisiaj|dzis|jutro|pojutrze|wczoraj', WHEN = `(?:${DAY}|(?:we? |na )?(?:poniedzialek|wtorek|srode|czwartek|piatek|sobote|niedziele))`, H = '(?:o |na )?(?:godzin\\p{L}* )?\\d{1,2}(?:[:. ]\\d{2})?';
const PAL = '(domu|pracy)', NOBUY = '(?!.*(?<!\\p{L})(?:w|we|o|na|z|ze|czegos|tego|nic|cos|kogo)(?!\\p{L}))(?!(?:mi |sie )*(?:czasu?|sil|energii|ciebie|cie|mnie|slow|pieniedzy|kogos|gwarancj|umow|prac|bateri|przeglad|ubezpieczen|termin|spotkani|film|mecz|rok|dzien|lato|zim[ae]|wojn|motywac|cierpliw|odwag|zdrow|milosc|przyjaci|pomysl|zasieg|internet|miejsc|slow|szczesc|swiet|wakac|urlop|lekcj|szkol|lek(?:i|ow)?(?:$| )|tablet))';
const NOADD = '(?!.*(?<!\\p{L})(?:wiecej|troche|mniej|szczegol\\p{L}*|kolor\\p{L}*|emoji|zdani\\p{L}*|tytul\\p{L}*|do|na|o|w|we|ze|ze|od|za|spotkani\\p{L}*|zadani\\p{L}*|kontakt\\p{L}*|rachun\\p{L}*|notat\\p{L}*|przypomn\\p{L}*|wydat\\p{L}*|klient\\p{L}*|nawyk\\p{L}*|lek\\p{L}*|dat[aey]|gwarancj\\p{L}*|budzik\\p{L}*|temat\\p{L}*|adres\\p{L}*|urodzin\\p{L}*|poleceni\\p{L}*|skan\\p{L}*|zdjeci\\p{L}*|ofert\\p{L}*|paragon\\p{L}*|muzyk\\p{L}*|glos\\p{L}*|wag[ie]|otuchy|humoru|cos|to|wszystko|\\d+)(?:\\s|$))';
// Bez słowa „kupić” dopisuję tylko to, co naprawdę się kupuje. Inaczej „Brakuje mi argumentów” trafiałoby na listę.
const FOOD = 'mlek chleb bulk bulek masl maslo ser serek serk jajk jaj jogurt smietan kefir twarog szynk kielbas mies kurczak ryb losos tunczyk wedlin parowk boczek ziemniak pomidor ogork cebul czosnek marchew marchwi papryk salat kapust brokul pieczark jablk jablek banan cytryn pomarancz winogron truskawk owoc warzyw ryz makaron kasz mak cukier cukru sol soli pieprz przypraw olej oliw ocet musztard ketchup majonez dzem miod nutell platk musli kaw herbat sok wod napoj piw win cola pepsi czekolad ciast cukierk chips lody lodow orzech drozdz proszk plyn mydl szampon past papier recznik chusteczk worki workow foli gabk zarowk bateri karm zwirek pieluch dezodorant krem krople sod domestos zmywak zapalk swieczk konserw fasol groszek kukurydz zup pizz pierog tost awokado imbir bazyli pietruszk koper szczypiorek'.split(' ');
const isFood = w => FOOD.some(f => w.startsWith(f) && w.length - f.length <= (f.length < 5 ? 2 : 6)); // „ser”, „sera”, ale nie „serial”
const food = x => { const w = norm(x).replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean); return w.length <= 6 && (isFood(w[0] ?? '') || (w.length > 1 && isFood(w[1]) && !/^(o|w|z|na|do)$/.test(w[0]))); };
// „wyślij mamie…” to to samo co „wyślij … do mamy”
const KIN = [['mamie', 'mamy'], ['tacie', 'taty'], ['żonie', 'żony'], ['mężowi', 'męża'], ['bratu', 'brata'], ['siostrze', 'siostry'], ['babci', 'babci'], ['dziadkowi', 'dziadka'], ['córce', 'córki'], ['synowi', 'syna']];
const SUM = '(\\d[\\d ]*(?:[.,]\\d{1,2})?)', APPT = '(?:dentyst|fryzjer|lekarz|mechanik|wizyt|spotkani|zebrani)\\p{L}*';
const NOMONEY = '(?!.*(?:zł|pieni|stów|kas[ęy](?!\\p{L})))';
const OTHERLIST = '(?!(?:mnie|mi|ciebie|zadań|zadan|gości|życzeń|obecności|płac|kontaktów|leków|rzeczy|spraw|prezentów|odtwarzania)(?!\\p{L}))';
const TIMED = `(?:(?:za |o |od |jutro|dzisiaj|dzis|pojutrze|wieczorem|rano|codziennie|co |we? |kazdego |po ).{0,45}?)`;
// Najpierw te, które trzeba zamienić, zanim źle zrozumie je inna umiejętność.
const FIRST = [
  ['co (?:ja )?(?:mam |powinienem |powinnam )?(?:na siebie )?(dzisiaj|dzis|jutro)? ?(?:zalozyc|na siebie wlozyc|ubrac)(?: na siebie)?(?: (dzisiaj|dzis|jutro))?', 'jak się $1$2 ubrać'],
  [`co (?:mam |ja mam )?(?:dzis|dzisiaj) (?:mam )?(?:do roboty|w planach?|na glowie|do ogarniecia)|co mam (?:do roboty|w planach|na glowie) (?:dzis|dzisiaj)|(?:opowiedz|powiedz)(?: mi)? o moim dniu|(?:podsumuj|omow|przedstaw)(?: mi)?(?: moj)? (?:dzien|dzisiaj|dzisiejszy dzien)|(?:jak wyglada|jaki jest) (?:moj )?(?:dzisiejszy )?(?:dzien|plan dnia)|(?:moj )?plan dnia`, 'co mnie dziś czeka'],
  ['(?:zrob|stworz|dodaj|dopisz|zapisz|nowa) (?:mi )?(?:nowa |szybka )?notatk[ea](?: glosowa)?(?::| ze| o tresci)? (?!(?:o|dla|do|glosow\\p{L}*|wideo|video|filmow\\p{L}*)$|(?:w|do|pod) kategori|(?:sluzbow\\p{L}*|dla|do|z) )(.+)', 'zapisz notatkę: $1'],
  ['(?:nastaw|ustaw|wlacz|zrob|daj)?(?: mi)? ?(?:minutnik|odliczanie|timer)(?: na)? kwadrans', 'ustaw minutnik na 15 minut'],
  // godzina, listy i notatki, które inaczej brałaby wikipedia albo kalendarz
  ['daj (?:godzine|godzinke)|(?:sprawdz|pokaz|podaj)(?: mi)? (?:godzine|godzinke)', 'która godzina'], ['co to za dzien (?:dzisiaj|dzis)', 'jaki dziś dzień'],
  ['(?:daj|sprawdz|przeczytaj)(?: mi)? liste(?: zakupow)?|co (?:ja )?(?:mam|jest) w koszyku', 'pokaż listę zakupów'], ['co (?:ja )?mam w notat\\p{L}+', 'pokaż notatki'],
  ['umow mnie na (.+)', 'umów mnie $1'], [`(?:zapisz|ustaw|dodaj|zrob|nowe)(?: mi)? spotkanie (?:na )?(${WHEN}) na (\\d.*)`, 'dodaj spotkanie $1 o $2'], [`wpisz(?: mi)? (${APPT}) na (${WHEN} .*\\d.*)`, 'dodaj do kalendarza $1 $2'],
  // spotkania powiedziane inaczej (zawsze z godziną)
  ['(?:dopisz|wrzuc|daj)(?: mi)? (?:do|w) kalendarz(?:a|u) (.*\\d.*)', 'dodaj do kalendarza $1'], [`(?:zapisz|ustaw|zrob|wrzuc|nowe)(?: mi)? (?:nowe )?spotkanie ((?:(?:na )?${WHEN} )?(?:o|na) \\d{1,2}(?::\\d{2})?(?: (?:rano|wieczorem))?(?: (?:z|ze|u) .+)?)`, 'dodaj spotkanie $1'],
  [`mam (${WHEN} (?:o|na) \\d{1,2}(?::\\d{2})? ${APPT}(?: (?:z|ze|u|w|do|na) .+)?)`, 'dodaj do kalendarza $1'],
  ['(?:wezwij|sprowadz|potrzebna)(?: mi| szybko)? (?:pomoc|karetk[ea]|pogotowie|policj[ea]|straz(?: pozarna)?)', 'numer alarmowy'],
  // inne
  ['daj(?: mi)? (?!mi )(.+?) na liste(?: zakupow)?', 'dodaj $1 do listy zakupów'],
  ['zanotuj sobie,? (?:ze )?(.+)', 'zapisz notatkę: $1'], ['(?:wyszukaj|poszukaj|znajdz)(?: mi)? w (?:necie|sieci) (.+)', 'wyszukaj w internecie $1'],
  ['(?:zapisz|dopisz|dodaj),? (?:ze )?(wydal[ae]m .*\\d.*)', '$1'], ['znajdz(?: mi)? (?:moje |moj )?(?:auto|samochod)', 'gdzie jest samochód'],
  ['znajdz(?: mi)? (restaurac\\p{L}+|aptek\\p{L}|bankomat\\p{L}*|sklep\\p{L}*|paczkomat\\p{L}*|stacj\\p{L}+(?: benzynow\\p{L})?) (?:w poblizu|niedaleko|w okolicy)', 'znajdź najbliższy $1'],
  ['przestan (?:mowic|gadac)|nie odzywaj sie(?: juz)?', 'cicho'],
  ['ile (?:to )?(?:jest )?(\\d[\\d.,]* funt\\p{L}* (?:w|na) (?:kilo\\p{L}*|kg|gram\\p{L}*))', '$1'],
  ['(?:ustaw|wlacz)(?: mi)? (poranny (?:skrot|raport)(?: dnia)?) na (\\d.*)', 'ustaw $1 o $2'],
  ['koniec trybu (?:nie przeszkadza\\p{L}*|ciszy|cichego)', 'koniec ciszy'], ['((?:przez|do) .+?) nie przeszkadzaj(?: mi)?', 'nie przeszkadzaj $1'],
  ['(?:pamietaj|nie zapomnij),? (?:zeby )?mi przypomniec (.+)', 'przypomnij mi $1'],
];
const RULES = [
  // czas i pogoda
  ['(?:a )?(?:ktora to(?: juz)?(?: godzina| godzinka)?|(?:ktora|ktora to) (?:mamy )?(?:godzine|godzinke)|co (?:tam )?na zegarku)', 'która godzina'],
  ['(?:jaka )?(?:(?:dzis|dzisiaj) )?aura(?: (dzis|dzisiaj|jutro))?', 'jaka pogoda $1'], [`(?:czy )?bedzie(?: (${DAY}))? (?:lalo|lac|burza|wialo)(?: (${DAY}))?`, 'jaka pogoda $1$2'],
  [`(?:czy )?(?:mam )?(?:wziac|ubrac|zalozyc) (kurtke|czapke)((?: (?:${DAY}))?)`, 'czy wziąć $1$2'], ['ile (?:jest )?(?:teraz )?(?:na dworze|na termometrze)', 'ile jest stopni'],
  // plan dnia i kalendarz
  ['co (?:dzis|dzisiaj) robie|co (?:mam )?na (?:dzis|dzisiaj)|co (?:dzis|dzisiaj) w planie|stresc(?: mi)?(?: moj)? dzien', 'co mnie dziś czeka'],
  [`(?:czy )?(${WHEN}) cos mam|co mnie (?:czeka )?(jutro|pojutrze)|(?:daj|pokaz)(?: mi)? terminy na (${DAY})`, 'co mam w kalendarzu $1$2$3'],
  // listy powiedziane od końca
  [`(?:(?:dorzuc|wrzuc|dopisz|dodaj|wpisz|zapisz)(?: mi)?(?: jeszcze| tez)? (?:na liste|do listy|do zakupow|na zakupy)|(?:daj)(?: mi)?(?: jeszcze| tez)? na liste)(?: zakupow)?(?: jeszcze| tez)? ${OTHERLIST}${NOMONEY}(.+)`, 'dodaj $1 do listy zakupów'],
  [`(?:na liste|do listy|do zakupow)(?: zakupow)? (?:dorzuc|wrzuc|dopisz|dodaj|wpisz)(?: jeszcze| tez)? ${OTHERLIST}(.+)`, 'dodaj $1 do listy zakupów'],
  [`(?:na liste|do listy|do zakupow|na zakupy)(?: zakupow)?(?: jeszcze| tez)? ${OTHERLIST}(?!.*(?<!\\p{L})nie(?!\\p{L}))(.+)`, 'dodaj $1 do listy zakupów', food], ['(?:jeszcze |i )?(.+?) na liste(?: zakupow)?', 'dodaj $1 do listy zakupów', food],
  ['(\\p{L}+(?: (?!mi |nam |sie |juz |to )\\p{L}+)?)(?: (?:mi|nam))? (?:juz )?(?:sie (?:juz )?(?:skonczyl[aoy]?|skonczyly|konczy|koncza)|(?:skonczyl[aoy]?|skonczyly) sie)', 'kup $1', x => isFood(norm(x).split(' ')[0])],
  // przypomnienia, budzik, minutnik, notatki
  ['co (?:ja )?mam (?:przypomniane|do przypomnienia)', 'pokaż przypomnienia'],
  ['(?:chce|chcialbym|chcialabym) (?:jutro )?wstac (?:jutro )?((?:o|na) \\d{1,2}(?::\\d{2})?)(?: rano)?', 'ustaw budzik $1'],
  ['(?:nastaw|ustaw|wlacz)(?: mi)? (?:czasomierz|czas) na (\\d+ (?:min|sek|godz)\\p{L}*)', 'ustaw minutnik na $1'], ['za (\\d+ (?:min|sek)\\p{L}*) (?:daj(?: mi)? znac|zawolaj mnie)', 'ustaw minutnik na $1'],
  ['notatka ?: ?(.+)', 'zapisz notatkę: $1'], ['(?:jakie|ktore) (?:sa |mam )?kategorie (?:w )?(?:notat\\p{L}+|notesie)|(?:pokaz|wymien) (?:mi )?(?:moje )?kategorie(?: notatek)?', 'jakie mam kategorie'], ['(?:pokaz|otworz)(?: mi)?(?: moj)? notes', 'otwórz notatnik'], ['co (?:ja )?mam zapisane w kategorii (.+)', 'pokaż notatki z kategorii $1'],
  // spotkania
  [`wpisz(?: mi)? (${APPT} .*\\d.*)`, 'dodaj do kalendarza $1'], [`(${WHEN} (?:o|na) \\d{1,2}(?::\\d{2})?) (?:mam|mamy) ((?:${APPT}|urodzin\\p{L}*)(?: (?:z|ze|u|w|do|na) .+)?)`, 'dodaj do kalendarza $2 $1'],
  // telefon i sms
  ['(?:dryndnij|zadzwonisz|zatelefonuj|wykrec(?: numer)?|pusc sygnal) (?:do )(.+)', 'zadzwoń do $1'], ['polacz (?:mnie )?z (mam[ąa]|tat[ąa]|żon[ąa]|mężem|córk[ąa]|synem|bratem|siostr[ąa]|babci[ąa]|dziadkiem)', 'połącz mnie z $1'],
  ['(?:chce|chcialbym|chcialabym) (?:pogadac|porozmawiac) z (.+) przez telefon', 'połącz mnie z $1'],
  ['(?:napisz|wyslij|pusc|skrobnij) do (\\p{L}+) (?:sms-?a?|esemesa|wiadomosc),? (.+)', 'napisz sms do $1 $2'], ['(?:sms-?a?|esemesa?) do (\\p{L}+(?:,? ze .+)?)', 'napisz sms do $1'],
  ...KIN.flatMap(([to, of]) => [[`(?:napisz|wyslij|pusc|skrobnij) ${to} (?:sms-?a?|esemesa|wiadomosc),? (ze .+)`, `napisz sms do ${of} $1`], [`(?:wyslij|przeslij) ${to} (?:moja )?(?:lokalizacje|pozycje)`, `wyślij lokalizację do ${of}`]]),
  // liczby, kursy i miary
  ['(?:policz|oblicz) mi (.*\\d.*)', 'policz $1'], ['((?:ile (?:to |jest )?|policz |oblicz )\\d[\\d.,]*) przez (\\d[\\d.,]*)', '$1 podzielić przez $2'],
  ['(?:co (?:tam )?z|wartosc|cena) (euro|dolar(?:a|em)?|funt(?:a|em)?|frank(?:a|iem)?)', 'kurs $1'],
  ['(\\d[\\d.,]*) ((?:kilo)?metr\\p{L}*|km|mil\\p{L}*|cm|centymetr\\p{L}*|cal\\p{L}*|stop\\p{L}*|kilo\\p{L}*|kg|funt\\p{L}*|gram\\p{L}*|litr\\p{L}*|galon\\p{L}*) to ile (\\p{L}+)', '$1 $2 w $3'],
  // wydatki
  [`wydatek ${SUM} ?(zl\\p{L}*|pln|euro)(?: na| za)? (?!(?:to|dla|jest|w|u)(?!\\p{L}))(\\p{L}+(?: \\p{L}+)?)`, 'wydałem $1 $2 na $3'], ['na co (?:mi )?(?:poszly|poszlo) (?:pieniadze|kasa|wyplata)', 'moje wydatki'], ['ile mnie kosztowal ten miesiac', 'ile wydałem w tym miesiącu'],
  // praca
  ['(?:zaczynam|rozpoczynam) (?:zmiane|dniowke)|start (?:roboty|zmiany)|przyszlam na zmiane|przyszedlem na zmiane', 'zaczynam pracę'],
  ['koncze zmiane|koniec zmiany|(?:wychodze|wyszedlem|wyszlam|wracam) z roboty|skonczyl[ae]m (?:na (?:dzisiaj|dzis)|robote|zmiane)|fajrant na (?:dzisiaj|dzis)', 'kończę pracę'],
  // miejsca
  ['(?:tu|tutaj) (zaparkowal[ae]m)', '$1 tutaj'], ['gdzie (?:jest )?(?:tu )?najblizsz\\p{L}+ (stacja(?: benzynowa| paliw)?|apteka|sklep(?: spozywczy)?|bankomat|paczkomat|toaleta|parking|szpital|poczta|restauracja)', 'znajdź najbliższy $1'],
  ['gdzie (?:tu |tutaj )(bankomat|apteka|sklep|paczkomat|toaleta|parking|szpital|poczta)', 'znajdź najbliższy $1'], ['gdzie (?:tu |tutaj )?(?:mozna|moge) zatankowac', 'znajdź najbliższą stację benzynową'],
  // sterowanie i otwieranie
  ['scisz (?:to )?troche|(?:jest )?za glosno', 'ciszej'], ['(?:jest )?za cicho|nie slysze cie,? (?:mow )?glosniej|podglosnij troche', 'głośniej'],
  ['(?:otworz|pokaz|wejdz w) opcje|wejdz w ustawienia', 'otwórz ustawienia'], ['(?:cyknij|pstryknij|strzel)(?: mi)? (?:fotke|zdjecie|fote)', 'zrób zdjęcie'],
  ['(?:otworz|wlacz|odpal|uruchom|pusc)(?: mi)? (?:youtub\\p{L}*|jutub\\p{L}*|yt)', 'otwórz youtube'], ['(?:otworz|wlacz|odpal|uruchom)(?: mi)? (?:insta|insta?grama?)', 'otwórz instagram'],
  ['(?:otworz|wlacz|odpal|uruchom)(?: mi)? fejs\\p{L}*', 'otwórz facebook'], ['(?:otworz|wlacz|odpal|uruchom)(?: mi)? (?:poczte )?gmail\\p{L}*', 'otwórz gmail'],
  ['(?:otworz|wlacz|odpal|uruchom|pusc)(?: mi)?(?: cos na)? spotify', 'otwórz spotify'], ['(?:zapodaj|daj)(?: mi)? (?:jakas |troche )?(?:muzyke|muze|muzyczke)', 'puść muzykę'],
  // tłumaczenie i wiadomości
  ['jak po (?!polsku)(\\p{L}+(?:sku|cku)) (?:jest |bedzie |sie mowi )(.+)', 'jak jest $2 po $1'], ['co po \\p{L}+sku znaczy ([a-z][a-z \']+)', 'przetłumacz $1 na polski'],
  ['co (?:tam )?(?:nowego )?w swiecie|co (?:tam )?w polityce(?: slychac| nowego)?', 'jakie są wiadomości'],
  // klienci, rachunki, leki, urodziny
  ['nowy klient:? (.+\\d{3}.*)', 'dodaj klienta $1'], ['jakie mam oplaty|co mam oplacic|ktore rachunki czekaja', 'moje rachunki'], ['(?:czy )?(?:starczy|wystarczy) mi lekow', 'moje leki'],
  ['kto ma urodziny w tym (?:tygodniu|miesiacu)', 'pokaż urodziny'],
  ['(?:ile (?:jest )?(?:teraz )?na zegar\\p{L}*|(?:a )?ktora|godzina|ktora to(?: godzina)?|co jest na zegarze|(?:a )?ktora jest(?: teraz)?|ile po \\p{L}+)', 'która godzina'],
  [`co (?:my )?(?:(?:dzisiaj|dzis) )?mamy (?:(?:dzisiaj|dzis) )?za dzien|co (?:dzisiaj|dzis) (?:jest )?za dzien|jaki to dzien|(?:dzisiaj|dzis) jest jaki dzien`, 'jaki dziś dzień'],
  ['(?:pokaz |podaj |jaka jest )?prognoz[ae](?: pogody)?(.*)', 'jaka pogoda $1'], ['(?:jest |bedzie )?(?:goraco|chlodno|slonecznie|pochmurno|mroz|mrozno|upal)(.*)', 'jaka pogoda $1'],
  // zakupy
  [`(?:skonczyl[aoy]?|skonczyly|konczy|koncza)(?: (?:mi|nam))? sie(?: (?:mi|nam|juz))* ${NOBUY}(\\S+(?: \\S+){0,3})`, 'kup $1', food], [`(?:brakuje|zabraklo|nie mamy|nie mam|nie ma)(?: (?:mi|nam))? (?:juz |w domu )${NOBUY}(\\S+(?: \\S+){0,3})`, 'kup $1', food], [`(?:brakuje|zabraklo)(?: (?:mi|nam))? ${NOBUY}(\\S+(?: \\S+){0,3})`, 'kup $1', food],
  ['(?:potrzebuj\\p{L}+|trzeba(?: by)?|musz\\p{L}+|musimy|mam|chce|chcialbym|chcialabym|pamietaj|przydaloby sie|nalezy) (?:jeszcze |tez |dzisiaj |jutro )?(?:kupic|dokupic) (.+)', 'kup $1'], ['dokup (.+)', 'kup $1'],
  ['(?:dorzuc|wrzuc|doloz|wloz|umiesc|daj|dopisz|dodaj|wpisz|zapisz)(?: mi)?(?: jeszcze| tez)? (.+?) (?:na|do|w) (?:list\\p{L}+(?: zakup\\p{L}*)?|zakup\\p{L}*|koszyk\\p{L}*)', 'dodaj $1 do listy zakupów'],
  ['(?:dorzuc|wrzuc|dopisz|dodaj|wpisz)(?: mi)?(?: jeszcze| tez)? (.+?) (?:na|do) (?:list\\p{L}* )?(?:zadan|rzeczy do zrobienia|do zrobienia)', 'dodaj zadanie $1'],
  [`(?:dopisz|dodaj|dorzuc|wrzuc)(?: mi)?(?: jeszcze| tez)? ${NOADD}(\\p{L}[\\p{L} ,-]{1,40})`, 'dodaj $1 do listy zakupów', food],
  ['(kupil[ae]m|zrobil[ae]m) (?:juz|wlasnie) (.+)', '$1 $2'], ['(?:mam|jest) (?:juz )?(?:kupione|odhaczone) (.+)', 'kupiłem $1'], ['(?:jakie|co) (?:sa |jest |mamy )?(?:zakupy|do kupienia)', 'co mam kupić'], ['musze (?:jeszcze |dzisiaj |dzis )?zrobic (.+)', 'dodaj zadanie $1'],
  // wydatki
  ['kupil[ae]m (.+?) za (\\d[\\d ]*(?:[.,]\\d{1,2})?) ?(zl\\p{L}*|pln|euro|dol\\p{L}*)', 'wydałem $2 $3 na $1'], ['(?:poszlo|dal[ae]m|kosztowal\\p{L}* mnie(?: to)?|wyszlo|stracil[ae]m|puscil[ae]m)(?: mi| mnie)? (\\d[\\d ]*(?:[.,]\\d{1,2})?) ?(zl\\p{L}*|pln|euro|dol\\p{L}*) (?:na|za) (.+)', 'wydałem $1 $2 na $3'], ['(?:poszlo|dal[ae]m|kosztowal\\p{L}* mnie(?: to)?|wyszlo|stracil[ae]m|puscil[ae]m)(?: mi| mnie)? (\\d[\\d ]*(?:[.,]\\d{1,2})?) ?(zl\\p{L}*|pln|euro|dol\\p{L}*)', 'wydałem $1 $2'],
  [`ile (?:ja )?(?:juz )?(${DAY}|w (?:tym|zeszlym|ubieglym) (?:tygodniu|miesiacu|roku)) (?:juz )?(?:wydal\\p{L}+|poszlo)(?: pieniedzy| kasy)?`, 'ile wydałem $1'], ['ile (?:pieniedzy|kasy) (?:juz )?wydal\\p{L}+(.*)', 'ile wydałem$1'], ['(?:jakie (?:mam|sa|byly)|podsumuj|zestaw) (?:moje )?(?:wydatki|koszty)(.*)', 'moje wydatki$1'],
  // przypomnienia: pora na początku zdania i inne wstępy
  [`(${TIMED}),?(?: mi)? (przypomnij|przypominaj|przypomnisz)(?: mi| nam)?(?: prosze)?,? (.+)`, '$2 mi $1 $3'], [`(${TIMED}),? (?:masz )?(?:mi )?(?:powiedz|powiedziec|daj znac|zawolaj)(?: mi)?,? (?:ze|zebym|o) (.+)`, 'przypomnij mi $1 $2'],
  ['nie (?:pozwol|daj)(?: mi)? (?:o tym )?zapomniec,? (.+)', 'przypomnij mi $1'], ['(?:zebym|obym) (?:tylko )?nie zapomnial[ae]?m?,? (.+)', 'przypomnij mi $1'], [`(?:musze|mam) (?:pamietac|nie zapomniec),? (.*\\d.*)`, 'przypomnij mi $1'], ['(?:wrzuc|zrob|daj|nastaw|zapisz)(?: mi)? (?:przypomnienie|przypominajke|przypominacz)(.+)', 'ustaw przypomnienie$1'], ['przypomnij(.*\\d.*) (?:kup|kupic) (.+)', 'przypomnij$1 kupić $2'],
  ['(?:co|o czym) (?:mi )?(?:przypominasz|masz mi przypomniec|mam zapisane w przypomnieniach)', 'pokaż przypomnienia'],
  // budzik i minutnik
  [`(?:budzenie|pobudka|wstaje|wstajemy|musze wstac|mam wstac)(?: (${DAY}|rano))? ?((?:o|na) .+)`, 'ustaw budzik $1 $2'], [`(?:${H}) (?:budzik|pobudka)`, 'ustaw budzik na $0'], ['(?:zmierz|odmierz|odliczaj|odlicz|licz|mierz|stoper na)(?: mi)? (.*\\d.*)', 'ustaw minutnik na $1'], ['(?:zmierz|odmierz|odliczaj|odlicz)(?: mi)? kwadrans', 'ustaw minutnik na 15 minut'],
  // kalendarz
  [`(?:mam|mamy|ide|idziemy|jade|jedziemy) (?!(?:czas|wolne|pytani\\p{L}*|problem\\p{L}*|pomysl\\p{L}*|prosb\\p{L}*)(?: |$))(${WHEN} (?:o |na )\\d.*|.+ ${WHEN} (?:o |na )\\d.*)`, 'dodaj do kalendarza $1'], [`(?:zarezerwuj|zablokuj)(?: mi)? (?!.*(?:osob|osoby|kart[ae]|numer|telefon))(?=.*(?:${WHEN}|(?<!\\p{L})(?:o|od) \\d))(.*\\d.*)`, 'dodaj do kalendarza $1'],
  [`(?:czy )?(?:mam|jestem) (?:cos |zajety |zajeta |jakies plany )?(?:na )?(${WHEN})(?: jakies plany| cos)?`, 'co mam w kalendarzu $1'], [`(?:jakie sa |jakie mam )?(?:moje )?plany (?:na )?(${WHEN})`, 'co mam w kalendarzu $1'],
  // telefon
  ['(?:wykonaj|zrob|nawiaz)(?: mi)? polaczenie (?:do|z|ze) (.+)', 'zadzwoń do $1'], ['wybierz numer (?:do )?(.+)', 'zadzwoń do $1'], ['(?:przedzwon|przekrec|zadryndaj|oddzwon|skontaktuj mnie|zadzwon|dzwon|chce zadzwonic|chcialbym zadzwonic|chcialabym zadzwonic|musze zadzwonic)(?: teraz| mnie| mi)? (?:do|z|ze) (.+)', 'zadzwoń do $1'],
  ['(?:wyslij|napisz|puść|pusc|skrobnij)(?: mi)? (?:wiadomosc|sms-?a?|esemesa|wiadomosc sms) (?:do|dla) (.+)', 'napisz sms do $1'], ['przekaz (?!mi |do |nam |prawde |cos )(\\p{L}+),? (ze .+)', 'napisz sms do $1 $2'], ['(?:napisz) (?:do) (\\p{L}+),? (ze .+)', 'napisz sms do $1 $2'], ['(?:jaki|podaj|pokaz)(?: mi| jest)? (?:numer|numer telefonu) (?:ma|do) (\\p{L}+(?: \\p{L}+)?)', 'zadzwoń do $1'],
  // przeliczanie i liczenie
  ['ile (?:to )?(?:zlotych|zlotowek|zl) (?:to|jest|to jest|za|dostane za) (\\d.+)', 'ile to $1 w złotówkach'], ['(\\d+ (?:euro|dolar\\p{L}*|funt\\p{L}*|frank\\p{L}*|koron\\p{L}*)) (?:na|w) (?:zlot\\p{L}*|zl|pln)', 'ile to $1'], ['(?:po czym|jak stoi|ile stoi|co tam|ile teraz)(?: jest)? (euro|dolar|frank|funt)', 'kurs $1'],
  // czas pracy
  ['(?:zacznij|wlacz|uruchom|rozpocznij) (?:mi )?(?:liczyc|mierzyc|liczenie|licznik|pomiar)(?: moj)?(?: czas\\p{L}*)?(?: pracy)?|(?:juz )?(?:jestem|wchodze) (?:juz )?(?:w pracy|do pracy)|(?:przyszedlem|przyszlam|dotarlem|dotarlam) do pracy|zaczynam (?:robote|prace)', 'zaczynam pracę'], ['(?:wychodze|wyszedlem|wyszlam|wracam) z pracy|fajrant|(?:koniec|koncze) (?:roboty|robote|na dzisiaj|na dzis)|(?:wylacz|zatrzymaj|przestan) (?:liczyc|licznik|pomiar)(?: czas\\p{L}*)?(?: pracy)?', 'kończę pracę'],
  // miejsca i droga
  ['(?:szukam|potrzebuje|gdzie (?:tu |tutaj )?(?:jest |sa |znajde |moge znalezc )?(?:tu )?(?:jakas|jakis|jakies)|znajdz(?: mi)? (?:jakas|jakis|jakies)|najbliz\\p{L}+|jest tu (?:gdzies )?(?:jakas|jakis|jakies)?) ?(?:najblizsz\\p{L}+ )?(\\p{L}[\\p{L} ]{2,25}?)(?: w poblizu| niedaleko| w okolicy| obok| blisko)?', 'znajdź najbliższy $1'], ['(\\p{L}[\\p{L} ]{2,25}?) (?:w poblizu|niedaleko|w okolicy|najblizej)', 'znajdź najbliższy $1'],
  [`(?:zabierz|wiez|podwiez|poprowadz|pokieruj)(?: mnie)?(?: teraz)? do ${PAL}|(?:chce|musze|pora|czas) (?:juz )?(?:wracac|wrocic|jechac|isc)(?: juz)? do ${PAL}|(?:ustaw|wlacz)(?: mi)? (?:nawigacje|trase|droge) do ${PAL}|kierunek ${PAL}`, 'nawiguj do $1$2$3$4'], [`(?:daleko|jak daleko|ile)(?: mam| jest| jeszcze)? do ${PAL}(?: daleko)?`, 'jak daleko do $1'],
  ['(?:zawiez|wiez|poprowadz|pokieruj|zabierz|jedzmy|ustaw nawigacje|wlacz nawigacje|ustaw trase|wyznacz trase|pokaz droge)(?: mnie)? (?:do|na) (.+)', 'nawiguj do $1'], ['(?:gdzie|kto wie gdzie)(?: ja)? (?:postawilem|postawilam|mam) (?:auto|samochod|woz|fure)', 'gdzie jest samochód'],
  // sterowanie
  ['(?:zrob|ustaw|daj|mozesz)(?: sie| to)? (glosniej|ciszej|wolniej|szybciej)', '$1'], ['(?:zaswiec|wlacz|zapal|odpal|daj)(?: mi)? (?:latarke|swiatlo|latarka|lampke)', 'włącz latarkę'], ['(?:zgas|wylacz)(?: mi)? (?:latarke|swiatlo|latarka|lampke)', 'wyłącz latarkę'], ['nic (?:juz )?nie mow|ucisz sie|ucisz|przestan (?:mowic|gadac)|zamknij sie|badz juz cicho|spokoj', 'cicho'], ['(?:mozesz (?:juz )?)?mow (?:juz )?(?:dalej|normalnie na glos)|wlacz sie|mozesz (?:juz )?mowic', 'odezwij się'],
  ['(?:wlacz|zrob|ustaw|przelacz na)(?: mi)? (?:ciemne|czarne) (?:tlo|kolory)', 'tryb ciemny'], ['(?:wlacz|zrob|ustaw|przelacz na)(?: mi)? (?:jasne|biale) (?:tlo|kolory)', 'tryb jasny'], ['(?:przejdz|wejdz) (?:do|w) ustawien\\p{L}*', 'otwórz ustawienia'],
  // otwieranie i muzyka
  ['(?:zagraj|pusc|wlacz|odpal)(?: mi)? (?:cos|jakas muzyke|muzyczke|nutke|jakas piosenke)(?: do sluchania)?', 'puść muzykę'], ['(?:zagraj|pusc|wlacz)(?: mi)? (?:piosenke|utwor|zespol|kawalek|muzyke) (.+)', 'puść $1 na youtube'], ['(?:uruchom|otworz|wlacz|odpal|wejdz na|idz na|pokaz)(?: mi)? (?:strone |aplikacje )?face?booka?', 'otwórz facebook'], ['(?:wejdz na|idz na|przejdz na|przejdz do) (.+)', 'otwórz $1'],
  // tłumaczenie i wiedza
  ['co (?:to )?(?:znaczy|oznacza) (?:slowo |po polsku )?([a-z][a-z \']+)(?: po polsku)?', 'przetłumacz $1 na polski'], ['po (\\p{L}+(?:sku|cku)) (.+)', 'jak jest $2 po $1'], ['jak (?:sie )?(?:pisze|mowi|napisac) (.+) po (\\p{L}+)', 'jak jest $1 po $2'], ['(?!(?:jak|czy|kto|gdzie|co|ja|to|umie\\p{L}*|zna\\p{L}*|mow\\p{L}*|mowi\\p{L}*|pisz\\p{L}*|napisz\\p{L}*|odpowiedz\\p{L}*|odpowiadaj|powiedz|pracuj\\p{L}*|rozmawia\\p{L}*|czyta\\p{L}*|uczy\\p{L}*|ucze|film\\p{L}*|zrob|dodaj) )(\\p{L}+(?: \\p{L}+){0,2}) po (angielsku|niemiecku|hiszpansku|francusku|wlosku|ukrainsku|czesku)', 'jak jest $1 po $2'],
  ['(?:co wiesz|powiedz(?: mi)?|opowiedz(?: mi)?)(?: cos| wiecej)? (?:o|na temat) (?!(?:mnie|mnie\\?|sobie|tobie|mojej|moim|moich|tym|pogodzie)(?: |$))(.+)', 'opowiedz mi o $1'],
  ['(?:daj|pokaz|podaj|przeczytaj|jakie sa)(?: mi)? (?:newsy|naglowki|informacje ze swiata|swieze wiadomosci)', 'jakie są wiadomości'],
  // rachunki i leki
  ['(?:kiedy|do kiedy|ile) (?:mam |musze )?(?:place|zaplacic|zaplace|jest platny|sa platne) (?:rachun\\p{L}+ )?(?:za )?(.+)', 'jakie mam rachunki'], ['(?:jakie|pokaz|co) (?:mam |sa |biore )?(?:moje )?(?:leki|lekarstwa|tabletki)(?: biore| mam)?|(?:koncza|skonczyly|skoncza)(?: mi)? sie (?:juz )?(?:leki|lekarstwa|tabletki)|(?:ile|na ile)(?: (?:mi|dni|jeszcze|starcza|starczy|wystarczy|zostalo|mam|zostaly))+ (?:lekow|leki|lekarstw|tabletek|tabletki)', 'moje leki'],
  // rozmowa
  ['(?:naucz mnie|jak (?:cie )?(?:uzywac|obslugiwac))(?: ciebie| cie)?|co (?:mozesz|da sie)(?: dla mnie)? zrobic|(?:pokaz )?(?:liste |spis )?(?:polecen|polecenia|funkcje|funkcji)', 'co potrafisz'], ['(?:rozsmiesz|rozbaw) mnie|(?:powiedz|opowiedz)(?: mi)? (?:cos|jakis) (?:smiesznego|smieszne)', 'opowiedz żart'],
];
const compile = list => list.map(([src, to, ok]) => [re(src), to, ok]);
let first = null, rules = null; // układam dopiero przy pierwszym użyciu
const START = re('(?:(?:hej|ej|no|dobra|dobrze|okej|ok|to|a|sluchaj|miko|prosze|teraz|wiec|czy|moze|moglbys|moglabys|mozesz|mozesz mi|wez mi(?= przypom)|mam prosbe|prosba|chce zebys|chcialbym zebys|chcialabym zebys|chcialbym|chcialabym|badz tak mily i|wez|szybko|tak wiec)[, ]+)+(.{3,})'), END = re('(.{3,}?)(?:[, ]+(?:poprosze|prosze(?: cie)?|dobra|dobrze|okej|ok|dzieki|miko|szybko|jak mozesz|jesli mozesz|co))+');
const INF = [['kupic', 'kup'], ['dodac', 'dodaj'], ['dopisac', 'dopisz'], ['zapisac', 'zapisz'], ['przypomniec', 'przypomnij'], ['ustawic', 'ustaw'], ['nastawic', 'ustaw'], ['wlaczyc', 'włącz'], ['wylaczyc', 'wyłącz'], ['otworzyc', 'otwórz'], ['zadzwonic', 'zadzwoń'], ['napisac', 'napisz'], ['wyslac', 'wyślij'], ['pokazac', 'pokaż'], ['sprawdzic', 'sprawdź'], ['policzyc', 'policz'], ['przetlumaczyc', 'przetłumacz'], ['znalezc', 'znajdź'], ['obudzic', 'obudź'], ['zanotowac', 'zanotuj'], ['usunac', 'usuń'], ['przeczytac', 'przeczytaj'], ['opowiedziec', 'opowiedz'], ['powiedziec', 'powiedz'], ['przeliczyc', 'przelicz']];
const tidy = s => s.replace(/\s+/g, ' ').replace(/ (?=[,.?!])/g, '').trim();
const swap = (list, s) => { for (const [r, to, fits] of list) { const m = s.match(r); if (m && (!fits || fits(m[1]))) return tidy(to.replace(/\$(\d)/g, (_, i) => m[i] ?? '')); } return null; };
const bare = text => text.normalize('NFC').trim().replace(/[.!?…]+$/, '').replace(/[„”"]/g, '').replace(/\s+/g, ' ');
const NO = re('(zadzwoń|sprawdź|przypomnij|dopisz|dodaj|włącz|wyłącz|pokaż|daj|napisz|powiedz|zapisz|obudź) no( .+)'); // „zadzwoń no do taty”
function polite(s) { let x = s, m; if (m = x.match(START)) x = m[1]; if (m = x.match(NO)) x = m[1] + m[2]; if (m = x.match(END)) x = m[1]; for (const [i, v] of INF) { const r = re(`${i}( .+)`), k = x.match(r); if (k) return v + k[1]; } return x; }
const CHANGES = /^(kup|musze|musimy|trzeba|mam kupic|skonczyl|brak|dodaj|wydal|zapisz|zaczynam|koncze|napisz|ustaw|zadzwon)/;
// Luźne zdania podobne do poleceń. Niczego w nich nie poprawiam, zostają rozmową albo pytaniem do AI.
const TALK = new RegExp(['ide spac', 'mam \\d+ (?!spotka|wizyt)', '(?:wstaje|pobudka) .*\\b(?:i jestem|mnie)\\b', '(?:od rana|dzisiaj|dzis) powiedz mi (?:ze|o)\\b', 'musze pamietac o \\d+ rzecz', 'zrob polaczenie z', 'wybierz numer \\d{1,2}$', 'przekrec z',
  '(?:jedzmy|zabierz mnie|poprowadz mnie|zawiez mnie) (?:na|do) (?:wakacj|randk|krain|sukces|kina?\\b|taniec|tance|spacer|nieb|raj)', 'co oznacza', 'powiedz o co', 'ile mam zaplacic za \\d', 'ile (?:jest|sa) platn', 'stracilem|stracilam', 'prognoza (?:wyborcz|gospodarcz|na przyszly rok)', 'podaj prognoze na przyszly', '(?:jest )?(?:goraco|zimno) w tej', '(?:oj |no )?daj spokoj$', 'zrob to ', 'przypomniec ci',
  '(?:chce|chcialbym|chcialabym|potrzebuje|trzeba by|dokup)(?: kupic)? .*(?:samochod|auto\\b|mieszkani|dom\\b|dzialk|gigabajt|firme|prezent)'].map(x => `^(?:${x})`).join('|'));
const talk = text => TALK.test(norm(bare(text)));
const asks = text => (/\?\s*$/.test(text) || /^(?:miko[, ]+)?czy\s/iu.test(text.trim())) && !/^(?:miko[, ]+)?(?:czy )?(?:mo[żz]esz|m[óo]g[łl])/iu.test(text.trim());
const guard = (text, x) => x && asks(text) && CHANGES.test(norm(x)) ? null : x;
export const correct = text => isCrisis(text) ? 'nie chcę żyć' : talk(text) ? null : guard(text, swap(first ??= compile(FIRST), polite(bare(text))) ?? (NO.test(bare(text)) ? polite(bare(text)) : null));
// Kolejne próby, gdy żadna umiejętność nie zrozumiała zdania dosłownie.
export function variants(text) {
  if (talk(text)) return [];
  const s = bare(text), p = polite(s), out = [], add = x => { if (x && x !== s && !out.includes(x)) out.push(x); }; rules ??= compile(RULES);
  const ok = x => guard(text, x); // „Brakuje mleka?” to pytanie, więc niczego nie zapisuję
  add(ok(p)); const a = ok(swap(rules, p)); add(a); if (a) add(ok(swap(rules, a))); return out;
}

// ---- kilka poleceń w jednym zdaniu
const JOIN = /\s*(?:,\s*(?:i|oraz|a|potem|a potem|następnie|a także)?|\s(?:i|oraz|a potem|potem|a także|i jeszcze|a następnie|następnie|plus))\s+(?:potem |jeszcze |też |także |również )?/giu;
const FREE = new Set(['notatki', 'pamiec', 'z_pamieci', 'rozmowa', 'wikipedia', 'tlumacz', 'prezenty', 'szukaj_u_mnie', 'biuro']); // te biorą całe zdanie
const OWN = /^(?:dodaj|dopisz|przypomnij|przypominaj|ustaw|nastaw|obudz|wlacz|wylacz|pokaz|sprawdz|powiedz|zapisz|jaka|ile|ktora|otworz|nawiguj|zadzwon|kup|wydalem|wydalam)(?= |$)/; // po przypomnieniu tylko wyraźny rozkaz: „kupić chleb i włączyć pralkę” to jedna treść
// find(text) -> [{ skill, input }]. Zwraca części albo null, gdy to jedno polecenie.
export function splitCommands(text, find) {
  const s = bare(text), cuts = [...s.matchAll(JOIN)]; if (!cuts.length || cuts.length > 8) return null;
  const hit = x => { const m = x.length > 3 ? find(x)[0] : null; return m && !FREE.has(m.skill.name) && (typeof m.skill.direct === 'function' ? m.skill.direct(m.input) : m.skill.direct || ['pogoda', 'data_i_godzina', 'kalkulator', 'kurs_waluty', 'budzik', 'minutnik', 'jednostki'].includes(m.skill.name)) ? m : null; };
  const parts = []; let from = 0; for (const c of [...cuts, null]) { parts.push({ t: s.slice(from, c?.index ?? s.length), sep: c?.[0] ?? '' }); if (c) from = c.index + c[0].length; }
  const all = find(s)[0]; if (all && FREE.has(all.skill.name)) return null; const start = hit(parts[0].t); if (!start || start.input.sms) return null; // treści SMS nigdy nie dzielę
  const out = [{ ...parts[0] }];
  for (const p of parts.slice(1)) {
    const last = out.at(-1), before = hit(last.t), m = hit(p.t), loose = before?.skill.name === 'przypomnienia' || before?.skill.name === 'dodaj_spotkanie' || before?.skill.name === 'listy' && before.input.list === 'zadania';
    if (m && (!loose || OWN.test(norm(p.t)))) out.push({ ...p }); else { last.t += last.sep + p.t; last.sep = p.sep; }
  }
  return out.length > 1 && out.length <= 5 && out.every(p => hit(p.t)) ? out.map(p => p.t) : null;
}

// ---- „Czy chodziło Ci o…?”: przykłady najbliższe temu, co padło. true oznacza stałe polecenie, którego Miko może się nauczyć pod nową nazwą.
const EXAMPLES = [['Która godzina?', 1], ['Jaki dziś dzień?', 1], ['Jaka pogoda?', 1], ['Jaka pogoda jutro?', 1], ['Co mnie dziś czeka?', 1], ['Co mam jutro w kalendarzu?', 1], ['Moje przypomnienia', 1], ['Pokaż listę zakupów', 1], ['Pokaż zadania', 1], ['Moje notatki', 1], ['Moje rachunki', 1], ['Moje leki', 1], ['Pokaż ważne daty', 1], ['Pokaż nawyki', 1], ['Pokaż gwarancje', 1], ['Moje wydatki', 1], ['Ile wydałem w tym miesiącu?', 1], ['Zaczynam pracę', 1], ['Kończę pracę', 1], ['Ile dziś pracowałem?', 1], ['Zaparkowałem tutaj', 1], ['Gdzie jest samochód?', 1], ['Nawiguj do domu', 1], ['Nawiguj do pracy', 1], ['Gdzie jestem?', 1], ['Wyślij moją lokalizację', 1], ['Podsumowanie tygodnia', 1], ['Jakie są wiadomości?', 1], ['Kurs euro', 1], ['Włącz latarkę', 1], ['Wyłącz latarkę', 1], ['Głośniej', 1], ['Ciszej', 1], ['Tryb ciemny', 1], ['Otwórz ustawienia', 1], ['Puść muzykę', 1], ['Opowiedz żart', 1], ['Co o mnie wiesz?', 1], ['Co potrafisz?', 1], ['Zeskanuj dokument do PDF', 1], ['Nie przeszkadzaj', 1], ['Dziennik auta', 1], ['Kup mleko', 0], ['Dodaj zadanie umyć auto', 0], ['Przypomnij mi o 17 o lekarzu', 0], ['Ustaw budzik na 7', 0], ['Ustaw minutnik na 10 minut', 0], ['Zadzwoń do mamy', 0], ['Napisz sms do Anny', 0], ['Dodaj spotkanie jutro o 10', 0], ['Zapisz notatkę: kod do bramy', 0], ['Wydałem 50 zł na paliwo', 0], ['Znajdź najbliższą aptekę', 0], ['Przetłumacz dzień dobry na angielski', 0], ['Anna ma urodziny 12 marca', 0], ['Prąd 180 zł do 15 stycznia', 0]];
const STOP = new Set('i a o w z na do mi mnie sie jest to ze czy co jak jaki jaka jakie ile moje moj moja dla po za ten ta te miko prosze moze mozna teraz mam'.split(' '));
const stems = s => norm(s).replace(/[^\p{L}\d ]/gu, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => w.slice(0, 5));
const near = (a, b) => a === b ? 1 : a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4) ? .8 : 0;
export function guess(text, max = 3) {
  const q = stems(text); if (!q.length) return [];
  return EXAMPLES.map(([say, fixed]) => { const e = stems(say), hit = q.reduce((n, w) => n + Math.max(0, ...e.map(x => near(w, x))), 0); return { say, fixed: Boolean(fixed), score: hit / Math.max(1, Math.sqrt(q.length * e.length)) }; }).filter(g => g.score >= .4).sort((a, b) => b.score - a.score).slice(0, max);
}
