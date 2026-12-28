export const LEGAL_CHECK_DATE = '2026-12-28';

const act = (label, url) => ({ label, url });
const PROPERTY_ACT = act('Ustawa: ustawa z dnia 21 sierpnia 1997 r. o gospodarce nieruchomościami (Dz.U. 2026 poz. 399, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/399/text.pdf');
const AUCTION_REGULATION = act('Rozporządzenie: rozporządzenie Rady Ministrów z dnia 14 września 2004 r. w sprawie sposobu i trybu przeprowadzania przetargów oraz rokowań (Dz.U. 2021 poz. 2213)', 'https://api.sejm.gov.pl/eli/acts/DU/2021/2213/text.html');
const LAND_REGISTER_ACT = act('Ustawa o księgach wieczystych i hipotece (Dz.U. 2026 poz. 1066, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/1066/text.pdf');
const PLANNING_ACT = act('Ustawa o planowaniu i zagospodarowaniu przestrzennym (Dz.U. 2026 poz. 538, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/538/text.pdf');
const PLANNING_CHANGE = act('Zmiana terminu na 1 września 2026 r. (Dz.U. 2026 poz. 781, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/781/text.pdf');
const NOTARY_FEES = act('Maksymalne stawki taksy notarialnej (Dz.U. 2024 poz. 1566, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2024/1566/text.pdf');
const NOTARY_FEES_CHANGE = act('Zmiana stawek z 13 października 2026 r. (Dz.U. 2026 poz. 1370, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/1370/text.pdf');
const COURT_FEES_ACT = act('Ustawa o kosztach sądowych w sprawach cywilnych (Dz.U. 2025 poz. 1228, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2025/1228/text.pdf');
const TRANSACTION_TAX_ACT = act('Ustawa o podatku od czynności cywilnoprawnych (Dz.U. 2026 poz. 191, PDF)', 'https://api.sejm.gov.pl/eli/acts/DU/2026/191/text.pdf');

const OWN_ADVICE = 'To nasza wskazówka, a nie wymóg z przepisów.';
const list = (...items) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

export const GENERAL_GUIDES = [
  {
    slug: 'mieszkanie',
    title: 'Jak sprawdzić mieszkanie od miasta przed przetargiem',
    summary: 'Księga wieczysta, udział, oględziny, opłaty i pytania do urzędu.',
    description: 'Co sprawdzić przed zakupem mieszkania od miasta na przetargu: przedmiot sprzedaży, księga wieczysta, oględziny, opłaty, lokatorzy i pieniądze na czas.',
    offersLink: { href: '/?typ=mieszkania', label: 'Zobacz mieszkania' },
    sections: [
      {
        id: 'przedmiot', title: 'Sprawdź, co dokładnie kupujesz',
        html: `<p>Miasto może sprzedawać całe mieszkanie, udział w nim albo spółdzielcze prawo do lokalu. To trzy różne rzeczy.</p>${list(
    '<strong>Odrębna własność lokalu:</strong> cena obejmuje lokal, pomieszczenia przynależne i udział w częściach wspólnych budynku.',
    '<strong>Udział:</strong> stajesz się współwłaścicielem. Nie kupujesz całego mieszkania.',
    '<strong>Spółdzielcze prawo do lokalu:</strong> to nie to samo co własność. Zapytaj też spółdzielnię o opłaty i zadłużenie.',
  )}<p>Gdy widzimy udział lub prawo spółdzielcze w danych, ostrzegamy o tym na stronie oferty.</p>`,
        basis: 'Ustawa, art. 67 ust. 1a.',
      },
      {
        id: 'ksiega', title: 'Przeczytaj księgę wieczystą',
        html: `<p>Numer księgi znajdziesz zwykle w ogłoszeniu. Księgi są jawne i możesz je przeczytać w <a href="https://ekw.ms.gov.pl/" rel="noopener">przeglądarce ksiąg wieczystych Ministerstwa Sprawiedliwości</a>.</p>${list(
    'Dział II: kto jest właścicielem.',
    'Dział III: prawa innych osób, roszczenia i ograniczenia.',
    'Dział IV: hipoteki.',
  )}<p>Jeśli w księdze jest wzmianka, ktoś złożył wniosek o zmianę wpisu. Zapytaj urząd, czego dotyczy.</p>`,
        basis: 'Ustawa o księgach wieczystych, art. 2.',
      },
      {
        id: 'ogledziny', title: 'Idź na oględziny z listą',
        html: `<p>Mieszkania miejskie często wymagają remontu. Weź latarkę, zrób zdjęcia i sprawdź:</p>${list(
    'ogrzewanie: miejskie, gazowe, elektryczne czy piec,',
    'instalację elektryczną, gazową i wodną oraz to, czy są liczniki,',
    'czy łazienka i toaleta są w mieszkaniu, czy na korytarzu,',
    'wilgoć, okna, stropy i dach,',
    'piwnicę i inne pomieszczenia z ogłoszenia.',
  )}`,
        basis: OWN_ADVICE,
      },
      {
        id: 'pytania', title: 'Zadaj urzędowi te pytania',
        html: list(
          'Czy mieszkanie jest puste i kiedy dostanę klucze?',
          'Jaka jest miesięczna zaliczka na koszty i fundusz remontowy?',
          'Czy wspólnota planuje duży remont albo spłaca kredyt?',
          'Czy budynek jest w rejestrze zabytków lub w gminnej ewidencji?',
          'Czy ktoś zgłosił roszczenia do budynku lub gruntu?',
          'Czy grunt jest własnością, czy użytkowaniem wieczystym?',
        ),
        basis: OWN_ADVICE,
      },
      {
        id: 'pieniadze', title: 'Ustal, skąd weźmiesz całą cenę',
        html: '<p>Całą cenę trzeba zapłacić najpóźniej w dniu umowy przenoszącej własność. Urząd zawiadomi Cię o terminie w ciągu 21 dni od rozstrzygnięcia, a termin może wypaść już 7 dni po doręczeniu zawiadomienia.</p><p>Jeśli potrzebujesz kredytu, zapytaj bank <strong>przed wpłatą wadium</strong>, czy zdąży. Jeśli bez usprawiedliwienia nie podpiszesz umowy, możesz stracić wadium.</p>',
        basis: 'Ustawa, art. 41 i art. 70 ust. 1.',
      },
    ],
    sources: [PROPERTY_ACT, LAND_REGISTER_ACT],
  },
  {
    slug: 'dzialka',
    title: 'Jak sprawdzić działkę od miasta przed przetargiem',
    summary: 'Plan miejscowy, warunki zabudowy, dojazd, media i VAT.',
    description: 'Co sprawdzić przed zakupem działki od gminy na przetargu: plan miejscowy, decyzja o warunkach zabudowy po 1 września 2026 r., dojazd, media, grunt i VAT.',
    offersLink: { href: '/?typ=dzialki', label: 'Zobacz działki' },
    sections: [
      {
        id: 'plan', title: 'Sprawdź, czy możesz tu budować',
        html: '<p>Najpierw znajdź miejscowy plan zagospodarowania. Określa on przeznaczenie działki i zasady zabudowy. Każdy może poprosić gminę o wypis i wyrys z planu.</p><p>Ogłoszenie zwykle podaje przeznaczenie z planu. Porównaj je z tym, co chcesz zbudować.</p>',
        basis: 'Ustawa o planowaniu, art. 30 ust. 1.',
      },
      {
        id: 'warunki', title: 'Nie ma planu? Uważaj na nowe zasady',
        html: `<p>Bez planu miejscowego do budowy zwykle potrzebujesz decyzji o warunkach zabudowy. Dla wniosków złożonych <strong>od 1 września 2026 r.</strong> gmina może ją wydać tylko wtedy, gdy obowiązuje już jej plan ogólny.</p><p>Zapytaj urząd:</p>${list(
    'Czy plan ogólny gminy już obowiązuje?',
    'Czy działka leży w obszarze uzupełnienia zabudowy?',
    'Czy dla działki wydano już decyzję o warunkach zabudowy i czy można ją przenieść na kupującego?',
  )}`,
        basis: 'Ustawa o planowaniu, art. 59 ust. 1 i art. 61 ust. 1. Przepis przejściowy o planie ogólnym w brzmieniu z Dz.U. 2026 poz. 781.',
      },
      {
        id: 'dojazd', title: 'Sprawdź dojazd',
        html: `<p>Dostęp do drogi publicznej to jeden z warunków decyzji o warunkach zabudowy. Sprawdź na mapie i w ogłoszeniu:</p>${list(
    'czy działka dotyka drogi publicznej,',
    'czy dojazd prowadzi przez cudzy grunt i czy jest na to służebność,',
    'czy trzeba dokupić udział w drodze,',
    'kto zapłaci za zjazd z drogi.',
  )}<p>Mapę działek znajdziesz na <a href="https://mapy.geoportal.gov.pl/" rel="noopener">geoportal.gov.pl</a>.</p>`,
        basis: 'Ustawa o planowaniu, art. 61 ust. 1 pkt 2.',
      },
      {
        id: 'media', title: 'Zapytaj o media i grunt',
        html: list(
          'Prąd, woda, kanalizacja, gaz: zapytaj dostawców, a nie tylko urząd.',
          'Sieci na działce mogą ograniczyć miejsce pod dom. Szukaj ich w ogłoszeniu i na mapie.',
          'Zapytaj o wysokie wody gruntowe, zalewanie, nasypy i stare fundamenty.',
          'Zapytaj, czy trzeba wyciąć drzewa i kto za to odpowiada.',
        ),
        basis: OWN_ADVICE,
      },
      {
        id: 'cena', title: 'Policz cenę z VAT',
        html: '<p>Przy działkach sprawdź w ogłoszeniu, czy cena zawiera VAT, czy urząd doliczy go do ceny z przetargu. Na przykład 23% VAT od 100&nbsp;000&nbsp;zł to dodatkowe 23&nbsp;000&nbsp;zł.</p><p>Cenę w naszej liście podajemy tak, jak jest w danych urzędu. Nie doliczamy VAT.</p>',
        basis: OWN_ADVICE,
      },
      {
        id: 'ograniczony', title: 'Sprawdź, czy przetarg nie jest ograniczony',
        html: '<p>Małe działki bez dojazdu miasta czasem sprzedają tylko właścicielom sąsiednich działek. Taki przetarg jest ograniczony i ma osobny termin zgłoszenia. Listę dopuszczonych osób urząd publikuje najpóźniej dzień przed przetargiem.</p>',
        basis: 'Ustawa, art. 40 ust. 2a. Rozporządzenie, § 15.',
      },
    ],
    sources: [PROPERTY_ACT, AUCTION_REGULATION, PLANNING_ACT, PLANNING_CHANGE],
  },
  {
    slug: 'wadium',
    title: 'Wadium w przetargu miejskim: ile, kiedy i jak wpłacić',
    summary: 'Kwota, termin, tytuł przelewu, zwrot i utrata wadium.',
    description: 'Ile wynosi wadium w przetargu na nieruchomość od gminy, kiedy pieniądze muszą być na koncie, co wpisać w tytule przelewu, kiedy urząd zwraca wadium i kiedy przepada.',
    offersLink: { href: '/', label: 'Zobacz oferty' },
    sections: [
      {
        id: 'kwota', title: 'Ile wynosi wadium',
        html: '<p>Od 5% do 20% ceny wywoławczej. Dokładną kwotę ustala urząd i podaje w ogłoszeniu.</p><p class="guide__example">Przykład: cena wywoławcza 200&nbsp;000&nbsp;zł. Wadium wynosi od 10&nbsp;000&nbsp;zł do 40&nbsp;000&nbsp;zł.</p>',
        basis: 'Rozporządzenie, § 4 ust. 2.',
      },
      {
        id: 'termin', title: 'Kiedy pieniądze muszą być na koncie',
        html: `<p>Termin wypada kilka dni przed przetargiem, bo komisja musi potwierdzić wpłatę najpóźniej 3 dni przed nim. W ogłoszeniach często liczy się dzień <strong>wpływu na konto urzędu</strong>, a nie dzień przelewu.</p>${list(
    'Zrób przelew co najmniej dwa dni robocze przed terminem.',
    'Pamiętaj o weekendach i świętach.',
    'Zachowaj potwierdzenie i weź je na przetarg.',
  )}`,
        basis: 'Rozporządzenie, § 4 ust. 6. Lista to nasze wskazówki.',
      },
      {
        id: 'przelew', title: 'Jak opisać przelew',
        html: `<p>Użyj dokładnie takiego tytułu, jaki podaje ogłoszenie. Jeśli go nie podaje, wpisz adres lub numer działki, datę przetargu oraz imię i nazwisko osoby, która weźmie udział.</p>${list(
    'Numer konta przepisz z aktualnego ogłoszenia. Konto na wadium bywa inne niż konto na cenę.',
    'Startujesz w dwóch przetargach? Zapytaj, czy potrzebujesz dwóch osobnych wpłat.',
    'Kupujesz z małżonkiem lub inną osobą? Zapytaj, czyje dane mają być w tytule.',
  )}`,
        basis: OWN_ADVICE,
      },
      {
        id: 'zwrot', title: 'Kiedy urząd zwraca wadium',
        html: '<p>Jeśli nie wygrasz, urząd zwraca wadium niezwłocznie, najpóźniej przed upływem 3 dni od zamknięcia, odwołania lub unieważnienia przetargu. Jeśli wygrasz, wadium w pieniądzu zalicza się na poczet ceny.</p>',
        basis: 'Rozporządzenie, § 4 ust. 7 i 8.',
      },
      {
        id: 'utrata', title: 'Kiedy możesz stracić wadium',
        html: '<p>Gdy wygrasz i bez usprawiedliwienia nie przyjdziesz podpisać umowy w wyznaczonym terminie. Urząd może wtedy odstąpić od umowy i zatrzymać wadium. Dlatego upewnij się przed wpłatą, że masz pieniądze na całą cenę.</p>',
        basis: 'Ustawa, art. 41 ust. 2.',
      },
    ],
    sources: [PROPERTY_ACT, AUCTION_REGULATION],
  },
  {
    slug: 'koszty',
    title: 'Ile naprawdę kosztuje zakup od miasta',
    summary: 'Cena, notariusz, sąd, PCC i VAT z przykładem.',
    description: 'Koszty zakupu mieszkania lub działki od gminy na przetargu: cena z postąpieniem, taksa notarialna po zmianie z 2026 r., opłaty sądowe, PCC i VAT. Z przykładem.',
    offersLink: { href: '/', label: 'Zobacz oferty' },
    sections: [
      {
        id: 'cena', title: 'Cena z przetargu',
        html: '<p>Zapłacisz co najmniej cenę wywoławczą i jedno postąpienie, czyli 1% tej ceny zaokrąglony w górę do pełnych dziesiątek złotych. Gdy jest więcej chętnych, cena rośnie. Ustal swój limit przed licytacją i nie przekraczaj go.</p>',
        basis: 'Rozporządzenie, § 14 ust. 3 i 5.',
      },
      {
        id: 'notariusz', title: 'Notariusz',
        html: `<p>Przepisy określają najwyższą stawkę. Zależy ona od ceny:</p>${list(
    'od 30&nbsp;000 do 60&nbsp;000&nbsp;zł: 710&nbsp;zł i 1% od kwoty ponad 30&nbsp;000&nbsp;zł,',
    'od 60&nbsp;000&nbsp;zł do 1&nbsp;000&nbsp;000&nbsp;zł: 1010&nbsp;zł i 0,4% od kwoty ponad 60&nbsp;000&nbsp;zł,',
    'od 1&nbsp;000&nbsp;000 do 2&nbsp;000&nbsp;000&nbsp;zł: 4770&nbsp;zł i 0,2% od kwoty ponad 1&nbsp;000&nbsp;000&nbsp;zł.',
  )}<p>Do tego dochodzi VAT i wypisy aktu, najwyżej 12&nbsp;zł za każdą z pierwszych 10 stron. Koszty umowy zwykle płaci kupujący. Sprawdź to w ogłoszeniu.</p>`,
        basis: 'Rozporządzenie o taksie notarialnej, § 3, § 5 i § 12.',
      },
      {
        id: 'sad', title: 'Opłaty sądowe',
        html: list(
          'Wpis własności do księgi wieczystej: 200&nbsp;zł.',
          'Założenie nowej księgi, jeśli jest potrzebna: 100&nbsp;zł.',
          'Wpis hipoteki, jeśli bierzesz kredyt: 200&nbsp;zł.',
        ),
        basis: 'Ustawa o kosztach sądowych, art. 42 ust. 1 i art. 44 ust. 1 pkt 1.',
      },
      {
        id: 'podatki', title: 'PCC i VAT',
        html: '<p>Ustawa wyłącza z podatku od czynności cywilnoprawnych (PCC) czynności w sprawach, które podlegają przepisom o gospodarce nieruchomościami. Sprzedaż przez gminę na przetargu odbywa się na podstawie tych przepisów. Zapytaj notariusza, czy zastosuje to wyłączenie do Twojej umowy.</p><p>VAT zależy od nieruchomości. Ogłoszenie podaje, czy cena go zawiera, czy sprzedaż jest zwolniona.</p>',
        basis: 'Ustawa o PCC, art. 2 pkt 1 lit. g.',
      },
      {
        id: 'przyklad', title: 'Przykład dla mieszkania za 166 650 zł',
        html: `<p>Cena wywoławcza to 165&nbsp;000&nbsp;zł. Jedna osoba zaoferowała jedno postąpienie.</p>${list(
    'Cena: 166&nbsp;650&nbsp;zł.',
    'Najwyższa taksa notarialna: 1010&nbsp;zł + 0,4% z 106&nbsp;650&nbsp;zł = 1436,60&nbsp;zł, plus VAT i wypisy.',
    'Wpis własności: 200&nbsp;zł.',
    'Nowa księga wieczysta, jeśli jest potrzebna: 100&nbsp;zł.',
  )}<p>Dolicz remont, ubezpieczenie i pierwsze opłaty dla wspólnoty.</p>`,
        basis: 'Obliczenie według stawek powyżej.',
      },
    ],
    sources: [AUCTION_REGULATION, NOTARY_FEES, NOTARY_FEES_CHANGE, COURT_FEES_ACT, TRANSACTION_TAX_ACT],
  },
  {
    slug: 'drugi-przetarg',
    title: 'Drugi przetarg i rokowania: kiedy cena może spaść',
    summary: 'Terminy, najniższe możliwe ceny i raty w rokowaniach.',
    description: 'Co się dzieje, gdy nikt nie kupi nieruchomości od miasta: drugi przetarg z ceną od 50% wartości, kolejne przetargi, rokowania od 40% wartości i możliwość rat.',
    offersLink: { href: '/?bez-nabywcy=1', label: 'Zobacz oferty wcześniej bez nabywcy' },
    sections: [
      {
        id: 'pierwszy', title: 'Pierwszy przetarg: cena od wartości',
        html: '<p>W pierwszym przetargu cena wywoławcza nie może być niższa niż wartość nieruchomości. Przetarg kończy się bez nabywcy, gdy nikt nie zaoferuje choć jednego postąpienia.</p>',
        basis: 'Ustawa, art. 67 ust. 2 pkt 1 i art. 40 ust. 4.',
      },
      {
        id: 'drugi', title: 'Drugi przetarg: cena może spaść do połowy wartości',
        html: '<p>Urząd organizuje drugi przetarg po co najmniej 30 dniach i najpóźniej 6 miesięcy od zamknięcia pierwszego. Może obniżyć cenę, ale nie poniżej 50% wartości nieruchomości. Nie musi jej obniżać.</p>',
        basis: 'Ustawa, art. 39 ust. 1 i art. 67 ust. 2 pkt 2.',
      },
      {
        id: 'kolejne', title: 'Potem kolejne przetargi albo rokowania',
        html: '<p>Po drugim nieudanym przetargu urząd wybiera: ogłasza kolejny przetarg na zasadach drugiego albo zaprasza do rokowań. W rokowaniach cena nie może być niższa niż 40% wartości nieruchomości.</p>',
        basis: 'Ustawa, art. 39 ust. 2 i art. 67 ust. 2 pkt 4.',
      },
      {
        id: 'rokowania', title: 'Jak zgłosić się do rokowań',
        html: `<p>Rokowania to rozmowa o cenie i warunkach, a nie licytacja. Zgłoszenie składasz na piśmie, w zamkniętej kopercie, najpóźniej 3 dni przed terminem rokowań. Podaj w nim:</p>${list(
    'swoje dane i datę,',
    'oświadczenie, że znasz i przyjmujesz warunki rokowań,',
    'proponowaną cenę i sposób zapłaty,',
    'jak spełnisz dodatkowe warunki, jeśli są.',
  )}<p>Dołącz dowód wpłaty zaliczki. Urząd może zamknąć rokowania bez wyboru nabywcy.</p>`,
        basis: 'Rozporządzenie, § 25 i § 26.',
      },
      {
        id: 'raty', title: 'W rokowaniach zapytaj o raty',
        html: '<p>Cenę z przetargu płacisz w całości przed umową. Cenę z rokowań urząd <strong>może</strong> rozłożyć na oprocentowane raty, najdłużej na 10 lat. Pierwszą ratę płacisz najpóźniej w dniu umowy, a reszta jest zabezpieczona, na przykład hipoteką.</p>',
        basis: 'Ustawa, art. 70.',
      },
      {
        id: 'czekac', title: 'Czekać na niższą cenę?',
        html: '<p>To ryzyko. Ktoś może kupić wcześniej, a urząd może nie obniżyć ceny albo wycofać ofertę. Na stronie każdej oferty pokazujemy wcześniejsze terminy i ceny, które znaleźliśmy. Sprawdź na oględzinach, dlaczego nikt jej dotąd nie kupił.</p>',
        basis: OWN_ADVICE,
      },
    ],
    sources: [PROPERTY_ACT, AUCTION_REGULATION],
  },
];
