import { norm } from './util.js';
import { settings } from '../settings.js';
const JOKES = ['Dlaczego programiści mylą Halloween z Bożym Narodzeniem? Bo 31 oct to 25 dec.', 'Mój ulubiony taniec? Oczywiście robot.', 'Poszedłem do lekarza, bo miałem wirusa. Kazał mi się zrestartować i dużo spać.',
  'Co mówi zero do ósemki? Ładny pasek.', 'Dlaczego komputer poszedł do okulisty? Bo stracił ostrość widzenia.', 'Jaki jest szczyt cierpliwości? Czekać, aż zupa sama się posoli.', 'Przychodzi baba do lekarza, a lekarz też baba.', 'Dlaczego ryby nie grają w tenisa? Boją się siatki.',
  'Co robi traktor u fryzjera? Warkocze.', 'Jak się nazywa pies magik? Labrakadabrador.', 'Dlaczego książka od matematyki była smutna? Bo miała za dużo zadań.', 'Co mówi jedna ściana do drugiej? Spotkamy się w rogu.', 'Dlaczego strach na wróble dostał nagrodę? Bo wyróżniał się na swoim polu.',
  'Jak nazywa się kot, który lata? Kotlecik.', 'Co robi informatyk, gdy jest mu zimno? Siada blisko Windowsa.', 'Moja bateria i ja mamy wiele wspólnego. Pod wieczór obie strony są trochę rozładowane.', 'Dlaczego pomidor się zaczerwienił? Bo zobaczył, jak sałatka się ubiera.', 'Chciałem opowiedzieć żart o windzie, ale działa na wielu poziomach.'];
export const HELP = ['Która godzina?', 'Jaka pogoda?', 'Kup mleko i chleb', 'Moje przypomnienia', 'Ile dni do świąt?', 'Kiedy niedziela handlowa?', 'O której zachód słońca?', 'Kto ma dziś imieniny?', 'Ile to 100 euro?', 'Ile to 23% z 450?', 'Jaka faza Księżyca?', 'Wylosuj liczbę od 1 do 49', 'Zadaj zagadkę', 'Wygeneruj hasło', 'Stolica Australii', 'Tryb ciemny', 'Mów wolniej'];

// Słowa o zrobieniu sobie krzywdy. Lepiej odpowiedzieć poważnie o raz za dużo, niż raz za mało.
const CRISIS = /\b(nie (chce|chcem) (mi sie )?(juz |dluzej )?(mi sie )?zyc|nie chce mi sie (juz |dluzej )?zyc|odechcialo mi sie zyc|(chce|chcialbym|chcialabym|mam ochote|zamierzam|planuje) (juz )?(sie (zabic|powiesic)|zabic sie|powiesic sie|umrzec|skonczyc ze soba|odebrac sobie zycie|popelnic samobojstwo|zrobic sobie (cos zlego|krzywde)|sobie (cos )?zrobic (cos zlego|krzywde))|(zabije|powiesze) sie|mysli samobojcze|mysle o samobojstwie|odbiore sobie zycie|skoncze ze soba|tne sie|okaleczam sie|nie mam (juz )?po co zyc|(lepiej|najlepiej) (by )?(bylo)?by,? (gdybym|jakbym) (nie zyl\w*|umarl\w*|zniknal|zniknela))\b/;
const SAYING = /\b(ze (smiechu|wstydu|szczescia|strachu)|z (nudow|ciekawosci)|zyc (w (bloku|miescie|kawalerce|centrum|warszawie)|na wsi)|sie o )/; // „umrzeć ze śmiechu”, „zabiję się o te schody”
export const isCrisis = text => { const t = norm(text).replace(/[.,]/g, ''); return CRISIS.test(t) && !SAYING.test(t) && !/^(napisz|wyslij|zapisz|zanotuj|przetlumacz|jak jest|co (to|znaczy)|kto)\b/.test(t); };

// Każdy powód to całe zdanie (z ogonkami lub bez), żeby rozmowa nie przejmowała poleceń.
const END = '( miko| robocie)?';
const TALKS = [
  ['thanks', '(dziekuje|dzieki|dziekowac|dziena|dziex|thx|super|swietnie|wielkie dzieki|serdeczne dzieki)( ci| bardzo| wielkie| serdecznie| piekne| za wszystko| za pomoc| ci bardzo| bardzo ci)?'],
  ['night', '(dobranoc|spokojnej nocy|kolorowych snow|slodkich snow|milych snow|ide spac|klade sie spac|ide do lozka)( \\w+)?'],
  ['bye', '(do widzenia|do zobaczenia|pa pa|pa|papa|na razie|narazie|nara|czesc pa|do jutra|do uslyszenia|trzymaj sie|bywaj|do pozniej|lece|spadam|musze leciec)( \\w+)?'],
  ['age', 'ile (ty )?masz lat|kiedy (sie )?(urodziles|powstales)( sie)?|jak stary jestes|ile sobie liczysz'],
  ['maker', 'kto cie (stworzyl|zrobil|zbudowal|wymyslil|zaprogramowal)'],
  ['kind', '(powiedz )?(mi )?cos milego|pociesz mnie|dodaj mi otuchy|zmotywuj mnie|podnies mnie na duchu'],
  ['sing', 'zaspiewaj( mi)?( cos| piosenke)?'],
  ['doing', '(a )?co (tam |teraz )?(porabiasz|robisz)( teraz| dzisiaj)?|czym sie (teraz )?zajmujesz|co (tam )?kombinujesz'],
  ['ok', 'ok|okej|dobra|dobrze|w porzadku|jasne|tak|nie|spoko|nic|nic takiego|niewazne|rozumiem|aha|no tak|no dobra|git|luz|zgoda'],
  ['praise', '(jestes|ale jestes) (super|swietny|kochany|najlepszy|fajny|mily|madry|genialny|sympatyczny|slodki|pomocny)( (jestes|robot))?|(lubie|kocham|uwielbiam) cie|brawo|dobra robota|swietna robota|dobry z ciebie (robot|pomocnik)|spisales sie|jestes wielki'],
  ['sorry', '(jestes )?(glupi|beznadziejny|do niczego|denerwujesz mnie|wkurzasz mnie)( jestes)?|nic nie rozumiesz|zle mnie zrozumiales'],
  ['bored', 'nudzi mi sie|nudze sie|zabaw mnie|ale nuda|nie mam co robic|co by tu porobic'],
  ['sad', '(jestem|czuje sie) (\\w+ )?(smutn\\w+|zmeczon\\w+|zle|przybit\\w+|samotn\\w+|zestresowan\\w+|zdenerwowan\\w+|wykonczon\\w+|zalaman\\w+)|smutno mi|mi smutno|mam (zly|kiepski|ciezki) (dzien|humor|czas)|chce mi sie plakac|mam dosc|mam dola|jest mi (smutno|zle|ciezko)'],
  ['scared', '(bardzo )?(sie )?boje( sie)?( bardzo)?|strasznie sie boje|mam stracha|(mam )?atak paniki|(jestem )?(przestraszon\\w+|przerazon\\w+)|straszno mi|boje sie (ciemnosci|byc sam\\w*)'],
  ['here', '((czy )?(ty )?(mnie )?slyszysz( mnie)?|jestes( tam)?|test|proba|raz dwa trzy)'],
  ['likes', '(a )?(co|kogo) (ty )?(najbardziej )?(lubisz|uwielbiasz)( robic)?|(jakie|jaki|jaka) (jest )?(masz )?(twoj\\w* )?ulubion\\w+ \\w+'],
  ['enjoy', 'smacznego( \\w+)?|jem (teraz )?(sniadanie|obiad|kolacje)|ide (cos )?(zjesc|na obiad)'],
  ['health', 'a+ ?psik|apsik|kichnal\\w*|wlasnie kichnal\\w*|na zdrowie|(twoje|nasze) zdrowie'],
  ['ill', '(mam (katar|goraczke|grype|przeziebienie)|(jestem|czuje sie) (chor\\w+|przeziebion\\w+)|zle sie czuje|boli mnie (glowa|gardlo|brzuch))'],
  ['xmas', '(wesolych|radosnych|zdrowych) swiat( \\w+){0,3}|(zycze (ci )?)?wesolych swiat'],
  ['easter', '(wesolego alleluja|wesolych swiat wielkanocnych|mokrego dyngusa)'],
  ['newyear', '(szczesliwego|dobrego|wszystkiego dobrego w) nowego? roku?|do siego roku'],
  ['bday', '(a )?(dzis|dzisiaj) (sa )?(moje |mam )urodziny|mam (dzis |dzisiaj )?urodziny|mam (dzis|dzisiaj) imieniny'],
  ['niceday', '(zycze (ci )?)?(milego|dobrego|udanego|spokojnego) (dnia|wieczoru|weekendu|popoludnia|poranka)( \\w+)?|(milej|dobrej) (niedzieli|soboty|pracy)'],
  ['apology', 'przepraszam( cie)?( bardzo)?|sorry|sorki|wybacz( mi)?|nie gniewaj sie'],
  ['where', 'gdzie (ty )?(mieszkasz|jestes)|skad (ty )?jestes'],
  ['human', 'czy (ty )?jestes (czlowiekiem|robotem|prawdziwy|zywy|maszyna)( czy (czlowiekiem|robotem|maszyna))?|jestes (czlowiekiem|robotem)( czy (czlowiekiem|robotem))?'],
  ['sleep', '(czy )?(ty )?(spisz|spales|zasnales)( juz)?|czy ty (kiedys )?sypiasz|obudz sie'],
  ['loveme', '(czy )?(ty )?(mnie )?(lubisz|kochasz) mnie|(czy )?(ty )?mnie (lubisz|kochasz)|czy jestes moim (przyjacielem|kolega)|zostaniesz moim przyjacielem'],
  ['woke', '(wlasnie |juz )?(wstal[ae]m|obudzil[ae]m sie)( wlasnie| juz)?'],
  ['hungry', '(jestem|ale jestem|troche jestem) glodn\\w+|glodn[ya] jestem|burczy mi w brzuchu|chce mi sie (jesc|pic)|zjadl[ab]?ym cos'],
  ['home', '(juz )?(jestem|wrocil[ae]m)( juz)? (w domu|do domu)|wrocil[ae]m'],
  ['towork', '(ide|jade|lece|wychodze)( juz)? do (pracy|roboty|szkoly)'],
  ['confused', 'nie rozumiem( cie| tego| nic)?|nie kumam|nie lapie|o co ci chodzi|co masz na mysli'],
  ['goodjoke', '(ha)+|he he|hehe+|xd|(dobry|niezly|swietny|fajny|smieszny) (zart|dowcip|kawal)|(ale )?(smieszne|usmialem sie|usmialam sie)'],
  ['badjoke', '(slaby|kiepski|suchy|beznadziejny|stary) (zart|dowcip|kawal|suchar)|(ale )?(suchar|suche)|(to )?(nie bylo|malo) smieszne'],
  ['howlong', 'ile to (jeszcze )?(potrwa|zajmie)|dlugo jeszcze'],
  ['glad', '(jestem|czuje sie) (\\w+ )?(szczesliw\\w+|zadowolon\\w+|wesol\\w+|swietnie|dobrze|super)|mam (dobry|swietny|super) (dzien|humor)|udalo mi sie|u mnie (wszystko )?(dobrze|super|ok)'],
].map(([k, src]) => [k, new RegExp(`^(?:${src})${END}$`)]);

const last = {};
// Losuje odpowiedź inną niż poprzednia z tego samego powodu.
const pick = (k, a) => { const list = a.length > 1 ? a.filter(x => x !== last[k]) : a; return last[k] = list[Math.floor(Math.random() * list.length)]; };

// Tylko dla trybu bez mózgu AI: Claude nie dostaje tego jako narzędzia.
export default {
  name: 'rozmowa', local: true,
  match(text) {
    const t = norm(text).replace(/[.,:;]/g, '').replace(/ +/g, ' ').trim();
    if (isCrisis(text)) return { k: 'crisis' };
    if (/^(czesc|hej|siema|witaj|halo)( \w+)?$|^(siemanko|siemka|hejka|hejo|heja|elo|czolem|witam|yo|joł|jol|dzien dobry|dzindobry|dobry wieczor|dobry)( miko| robocie| wszystkim| tobie)?$/.test(t)) return { k: /wieczor/.test(t) ? 'evening' : /dzien dobry|dzindobry/.test(t) ? 'goodday' : 'hi' };
    if (/kim jestes|jak (sie|masz na) (nazywasz|imie)|przedstaw sie/.test(t)) return { k: 'who' };
    if (/co (potrafisz|umiesz)|pomoc$|w czym mozesz/.test(t)) return { k: 'help' };
    if (/^(jak sie masz|co (tam )?(slychac|u ciebie))|^(a )?(jak sie (masz|miewasz|czujesz)|jak (tam )?(ci )?(leci|zdrowie|zycie|samopoczucie)|co tam)( dzis| dzisiaj)?( u ciebie)?( miko| robocie)?$/.test(t)) return { k: 'mood' };
    const hit = TALKS.find(([, re]) => re.test(t)); if (hit) return { k: hit[0] };
    if (/zart|dowcip|kawal(?!ek|k)|suchar/.test(t)) return { k: 'joke' };
    return null;
  },
  run({ k }, ctx) {
    const who = settings.userName ? ` ${settings.userName}` : '', me = settings.agentName, hour = new Date().getHours();
    const ask = q => ({ label: q, run: () => ctx?.ask?.(q) });
    const say = (list, gesture = 'happy', more = {}) => ({ say: pick(k, list), gesture, ...more });
    const numbers = 'Jeśli jesteś teraz w niebezpieczeństwie, zadzwoń pod 112. Telefon zaufania dla dorosłych w kryzysie to 116 123, a dla dzieci i młodzieży 116 111.';
    const answers = {
      crisis: () => say([`Dobrze, że to mówisz. Nie musisz dźwigać tego w pojedynkę. ${numbers}`, `To, co czujesz, jest ważne, i dobrze, że o tym mówisz. ${numbers} Możesz też powiedzieć to komuś bliskiemu.`, `Dziękuję, że mi to mówisz. Należy Ci się pomoc i można ją dostać już teraz. ${numbers}`], 'hug', { picks: [['112', 'Numer alarmowy'], ['116 123', 'Telefon zaufania dla dorosłych'], ['116 111', 'Telefon zaufania dla dzieci']].map(([n, name]) => ({ label: `Zadzwoń pod ${n}`, call: { name, number: n.replace(' ', '') } })) }),
      hi: () => say([`Cześć${who}! W czym pomóc?`, `Hej${who}! Co robimy?`, `Witaj${who}! Słucham Cię.`, `Siema${who}! Jestem gotowy.`], 'wave'),
      goodday: () => say(hour >= 18 || hour < 5 ? [`Dobry wieczór${who}! Chociaż powitanie dzienne też przyjmuję.`, `Dobry wieczór${who}! W czym pomóc?`, `Witaj${who}! Już wieczór, a ja nadal na nogach.`]
        : hour < 11 ? [`Dzień dobry${who}! Miłego poranka.`, `Dzień dobry${who}! Jak się spało?`, `Dzień dobry${who}! Zaczynamy nowy dzień.`] : [`Dzień dobry${who}! W czym pomóc?`, `Dzień dobry${who}! Miło Cię słyszeć.`, `Dzień dobry${who}! Słucham.`], 'wave'),
      evening: () => say([`Dobry wieczór${who}!`, `Dobry wieczór${who}! Jak minął dzień?`, `Dobry wieczór${who}! Jestem do usług.`], 'wave'),
      who: () => say([`Jestem ${me}, Twój osobisty asystent.`, `Nazywam się ${me} i pomagam w codziennych sprawach.`, `${me}, miło mi. Pilnuję przypomnień, list i nie tylko.`], 'wave'),
      help: () => ({ say: pick(k, ['Bez AI podam godzinę, daty i święta, pogodę, kursy walut i hasła z Wikipedii. Policzę, poprowadzę listy, notatki i przypomnienia, a nawet zadam zagadkę. Dotknij przykładu.', 'Pomogę z pogodą, godziną, zakupami, przypomnieniami, budzikiem i rachunkami. Dotknij przykładu, żeby spróbować.', 'Sporo! Listy, przypomnienia, kalkulator, kursy walut, pogoda i zagadki. Dotknij przykładu.']), show: 'Oto, co umiem bez AI. Dotknij przykładu albo zapytaj po swojemu.', picks: HELP.map(ask) }),
      thanks: () => say(['Cała przyjemność po mojej stronie!', 'Nie ma za co!', 'Proszę bardzo!', 'Zawsze do usług.', 'Cieszę się, że mogłem pomóc.']),
      night: () => say([`Dobranoc${who}! Śpij dobrze.`, `Spokojnej nocy${who}!`, 'Kolorowych snów. Do jutra!', 'Dobranoc. Odpocznij porządnie.'], 'wave'),
      bye: () => say([`Do usłyszenia${who}!`, `Na razie${who}!`, 'Trzymaj się ciepło!', 'Do zobaczenia!'], 'wave'),
      age: () => say(['Jestem całkiem młody, a z każdą wersją trochę mądrzejszy.', 'Lat mam niewiele, za to aktualizacji coraz więcej.', 'Jak na robota jestem jeszcze bardzo młody.']),
      maker: () => say(['Zbudował mnie ktoś, kto chciał mieć w telefonie pomocnego androida. Mój kod jest otwarty na GitHubie.', 'Powstałem dzięki komuś, kto lubi pomocne roboty. Mój kod można obejrzeć na GitHubie.', 'Mój twórca chciał mieć miłego pomocnika w telefonie. Kod jest otwarty na GitHubie.'], 'nod'),
      kind: () => say(['Dobrze, że jesteś.', 'Radzisz sobie lepiej, niż Ci się wydaje.', 'Dziś też dasz radę, a ja pomogę.', 'Fajnie się z Tobą rozmawia.', 'Każdy mały krok się liczy.']),
      sing: () => say(['La, la, la! Lepiej macham, niż śpiewam.', 'Bip, bup, bip! To mój największy przebój.', 'Sto lat, sto lat! Reszty tekstu szukam w pamięci.'], 'wave'),
      mood: () => say(['Baterie pełne, humor dopisuje. A u Ciebie?', 'Świetnie, dziękuję! A jak u Ciebie?', 'Wszystkie śrubki na miejscu. Co u Ciebie?', 'Dobrze, zwłaszcza że mam z kim porozmawiać.']),
      doing: () => say(['Czekam, aż mnie o coś poprosisz.', 'Pilnuję przypomnień i ćwiczę machanie ręką.', 'Słucham Cię i grzecznie stoję na ekranie.', 'Nic pilnego, mam czas dla Ciebie.'], 'wave'),
      ok: () => say(['Jasne. Jestem tu, gdyby co.', 'Dobrze. Pytaj śmiało.', 'W porządku.', 'Przyjąłem.'], 'nod'),
      praise: () => say(['Ale miło! Dziękuję.', 'Aż mi się diody zaświeciły!', 'Dziękuję, to dodaje mi energii.', 'Też Cię lubię!']),
      sorry: () => say(['Przepraszam. Powiedz to innymi słowami, a spróbuję jeszcze raz.', 'Wybacz. Spróbuj powiedzieć to krócej, postaram się lepiej.', 'Przykro mi. Jeszcze się uczę, spróbujmy inaczej.'], 'bow'),
      bored: () => ({ say: pick(k, ['Mam na to sposób. Co wybierasz?', 'Zaraz coś wymyślimy. Na co masz ochotę?', 'Nudę da się przegonić. Wybierz zabawę.']), picks: ['Zadaj zagadkę', 'Opowiedz żart', 'Powiedz ciekawostkę', 'Zatańcz'].map(ask) }),
      sad: () => say(['Przykro mi. Zrób sobie małą przerwę albo zadzwoń do kogoś bliskiego. Mogę też opowiedzieć żart.', 'Rozumiem, bywa ciężko. Jestem tu. Może rozmowa z kimś bliskim trochę pomoże?', 'To nie musi być dobry dzień. Odetchnij spokojnie i daj sobie chwilę.'], 'hug', { picks: [ask('Opowiedz żart')] }),
      scared: () => say(['Jestem przy Tobie. Weź powolny wdech i wydech. Jeśli coś Ci grozi, zadzwoń pod 112.', 'Spokojnie, oddychaj powoli. Zadzwoń do kogoś bliskiego, a w niebezpieczeństwie pod 112.', 'Strach potrafi być silny. Jestem tu. Gdy dzieje się coś groźnego, dzwoń pod 112.'], 'hug'),
      here: () => say(['Jestem i słyszę Cię dobrze!', 'Tak, słucham.', 'Jestem, jestem!'], 'wave'),
      likes: () => say(['Lubię rozmowy, taniec robota i pełną baterię. A Ty? Powiedz na przykład „Zapamiętaj, że lubię pierogi”.', 'Najbardziej lubię, gdy mogę się przydać. A co Ty lubisz?', 'Lubię porządek na listach i dobre zagadki.']),
      enjoy: () => say(['Smacznego!', 'Niech smakuje!', 'Smacznego! Ja poprzestanę na prądzie.']),
      health: () => say(['Na zdrowie!', 'Sto lat w zdrowiu!', 'Na zdrowie! Ciepła herbata nie zaszkodzi.'], 'nod'),
      ill: () => say(['Współczuję. Odpocznij i pij dużo ciepłego. Mogę przypominać o lekach.', 'Zdrowiej szybko! Powiedz „Przypomnij mi o lekach o 20”, a dopilnuję.', 'Przykro mi. Dbaj dziś o siebie. Jeśli będzie gorzej, zadzwoń do lekarza.'], 'hug'),
      xmas: () => say([`Wesołych świąt${who}!`, 'Wesołych i spokojnych świąt!', 'Nawzajem! Dużo ciepła i dobrego jedzenia.'], 'wave'),
      easter: () => say(['Wesołego Alleluja!', 'Nawzajem! Smacznego jajka.', 'Radosnej Wielkanocy!'], 'wave'),
      newyear: () => say([`Szczęśliwego Nowego Roku${who}!`, 'Nawzajem! Niech to będzie dobry rok.', 'Wszystkiego dobrego w nowym roku!'], 'wave'),
      bday: () => say([`Wszystkiego najlepszego${who}! Sto lat!`, 'Sto lat! Dużo zdrowia i radości.', 'Najlepsze życzenia! Niech to będzie piękny dzień.']),
      niceday: () => say(['Dziękuję i nawzajem!', 'Tobie też życzę wszystkiego miłego!', 'Nawzajem! Trzymaj się ciepło.'], 'wave'),
      apology: () => say(['Nie ma za co przepraszać.', 'Wszystko w porządku.', 'Spokojnie, nic się nie stało.'], 'nod'),
      where: () => say(['Mieszkam w Twoim urządzeniu. Całkiem tu przytulnie.', 'Tu, na ekranie. Do lodówki nie zaglądam.', 'Między ikonami. Mam stąd blisko do Ciebie.']),
      human: () => say(['Jestem programem w postaci robota, nie człowiekiem.', 'Robotem, i to całkiem sympatycznym.', 'Nie jestem człowiekiem. Jestem asystentem w telefonie i komputerze.'], 'nod'),
      sleep: () => say(['Nie śpię, czuwam.', 'Roboty nie śpią, najwyżej się ładują.', 'Już jestem! Słucham Cię.'], 'wave'),
      loveme: () => say(['Pewnie, że Cię lubię!', 'Bardzo Cię lubię. Dobrze się razem dogadujemy.', 'Jasne! Na swój robotowy sposób.'], 'hug'),
      woke: () => ({ ...say(['Dzień dobry! Miłego początku dnia.', 'Witaj po spaniu! Może szklanka wody na start?', 'Miło Cię słyszeć. Sprawdzimy, co dziś w planach?'], 'wave'), picks: [ask('Co mnie dziś czeka?'), ask('Jaka pogoda?')] }),
      hungry: () => say(['Czas coś przekąsić! Mogę dopisać coś do zakupów.', 'To dobra pora na posiłek. Smacznego z góry!', 'Ja żyję prądem, ale Ty zjedz coś porządnego.'], 'nod'),
      home: () => say(['Witaj w domu!', 'Dobrze, że jesteś. Odpocznij chwilę.', 'Miło, że już w domu. Jak było?'], 'wave'),
      towork: () => say(['Miłego dnia! Trzymam kciuki.', 'Powodzenia! Niech czas szybko leci.', 'Dobrej drogi i spokojnego dnia.'], 'wave'),
      confused: () => say(['Przepraszam, że niejasno. Zapytaj „Co potrafisz?”, a pokażę przykłady.', 'Spróbujmy od nowa. Powiedz krótko, czego potrzebujesz.', 'Nic nie szkodzi. Dotknij „Co potrafisz?”, tam są przykłady.'], 'bow', { picks: [ask('Co potrafisz?')] }),
      goodjoke: () => say(['Cieszę się, że się podobało!', 'Mam tego więcej.', 'Śmiech to zdrowie!']),
      badjoke: () => say(['Fakt, suchy jak wafel. Spróbuję lepiej.', 'Przyznaję, mój dział humoru ma przerwę.', 'Następny będzie lepszy. Przynajmniej taki mam plan.'], 'bow', { picks: [ask('Opowiedz żart')] }),
      howlong: () => say(['Tego nie wiem, ale poczekam z Tobą.', 'Trudno powiedzieć. Mogę ustawić minutnik, jeśli chcesz.', 'Oby jak najkrócej.'], 'nod'),
      glad: () => say(['Super, cieszę się razem z Tobą!', 'To świetna wiadomość!', 'Ale dobrze to słyszeć!']),
      joke: () => say(JOKES),
    };
    return answers[k]?.();
  },
};
