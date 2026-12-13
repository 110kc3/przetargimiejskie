import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  romanToInt,
  roundFromText,
  isResultNotice,
  isSaleAnnouncement,
  startingPriceAnnouncement,
  announcementAddress,
  startingPriceResult,
  achievedPriceFromText,
  outcomeFromText,
  addressFromFilename,
  parseAnnouncement,
  parseResultDoc,
} from '../src/cities/glubczyce/parse.js';


const O = 'https://bip.glubczyce.pl/download/attachment/';

const ANN_CHROBREGO = `RPiR.0050.2.12.2026.MWB\t\t\tGłubczyce, dnia 2 czerwca 2026 r.

O G Ł O S Z E N I E

Burmistrz Głubczyc, zgodnie z § 3 ust. 1 Rozporządzenia Rady Ministrów z 14 września 2004 r. oraz Zarządzeniem nr 685/25 Burmistrza Głubczyc z dnia 21 października 2025 r. w sprawie sprzedaży lokalu mieszkalnego wraz z ułamkową częścią gruntu, stanowiącego własność Gminy Głubczyce, ogłasza:

II przetarg ustny nieograniczony

w sprawie zbycia niżej wymienionej nieruchomości:

OP1G/00018779/7\tdziałka nr 274/62 udział w gruncie 2360/10000\t0,0346 ha\tul. Bolesława Chrobrego 2, Głubczyce\tLokal mieszkalny nr 4 położony jest na poddaszu budynku mieszkalnego, wielorodzinnego. Powierzchnia użytkowa lokalu to 88,87 m2. Nabywca lokalu korzystać będzie z pomieszczenia piwnicy o powierzchni16,98 m2. Lokal przeznaczony do kapitalnego remontu.\t86 838,50 zł\t8 500 zł\tsprzedaż w formie przetargu nieograniczonego

I przetarg zakończył się wynikiem negatywnym z uwagi na to, iż nikt nie przystąpił do przetargu.

Przetarg dotyczący zbycia przedmiotowej nieruchomości odbędzie się w dniu 30 czerwca 2026 r. o godzinie 10.00 w siedzibie Urzędu Miejskiego w Głubczycach ul. Niepodległości 14 (pokój nr 22 lub nr 23).

W przetargu mogą brać udział osoby prawne i osoby fizyczne, jeżeli najpóźniej w dniu 26 czerwca 2026 r. wniosą wadium w kwocie 8 500,00 zł na konto tut. Urzędu.

Burmistrz Głubczyc zastrzega sobie prawo odwołania przetargu z ważnych powodów.`;

const RES_GDANSKA = `Głubczyce, dnia 26 stycznia 2026 r.

Informacja o wyniku przetargu

Burmistrz Głubczyc stosownie do § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. podaje do publicznej wiadomości wynik przeprowadzonego w dniu 20 stycznia 2026 r. w siedzibie Urzędu Miejskiego w Głubczycach I przetargu ustnego nieograniczonego.

1.\tPrzedmiotem sprzedaży był lokal mieszkalny nr 7 położony jest na I piętrze budynku mieszkalnego, wielorodzinnego. Powierzchnia użytkowa lokalu to 42,10 m2. Do lokalu przynależą pomieszczenia gospodarcze w postaci piwnicy o powierzchni 6,50 m2 oraz jedno pomieszczenie strychowe o powierzchni użytkowej 5,60 m2. Zapisany jest w księdze wieczystej nr OP1G/00023411/8 jako współwłasność Gminy Głubczyce.

#Cena wywoławcza przedmiotowej nieruchomości do I przetargu ustnego nieograniczonego wynosiła 53 906,50 zł (słownie: pięćdziesiąt trzy tysiące dziewięćset sześć złotych pięćdziesiąt groszy) netto.

5.\tNajwyższa cena osiągnięta w przetargu wyniosła 106 000 zł (słownie: sto sześć tysięcy złotych).

6.\tNabywcą przedmiotowej nieruchomości została Anna Mstowska.`;

const RES_CHROBREGO = `Głubczyce, dnia 26 stycznia 2026 r.

Informacja o wyniku przetargu

Burmistrz Głubczyc stosownie do § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. podaje do publicznej wiadomości wynik przeprowadzonego w dniu 20 stycznia 2026 r. w siedzibie Urzędu Miejskiego w Głubczycach I przetargu ustnego nieograniczonego.

1.\tPrzedmiotem sprzedaży był lokal mieszkalny nr 8 położony jest na II piętrze budynku mieszkalnego, wielorodzinnego. Powierzchnia użytkowa lokalu to 49,70 m2. Do lokalu przynależą pomieszczenia gospodarcze w postaci piwnicy o powierzchni 5,20 m2 oraz dwa pomieszczenia strychowe o powierzchni użytkowej 3,80 m2 i 8,50 m2. Zapisany jest w księdze wieczystej nr OP1G/00038071/0 jako współwłasność Gminy Głubczyce.

' złotych pięćdziesiąt groszy) netto.

5.\tNajwyższa cena osiągnięta w przetargu wyniosła 92 540,50 zł (słownie: dziewięćdziesiąt dwa tysiące pięćset czterdzieści złotych pięćdziesiąt groszy).

6.\tNabywcą przedmiotowej nieruchomości zostali małżonkowie Ewa i Radosław Wysoczańscy.`;

const RES_BRACISZOW = `Głubczyce, dnia 21 kwietnia 2026 r.

Informacja o wyniku przetargu

Burmistrz Głubczyc stosownie do § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. podaje do publicznej wiadomości wynik przeprowadzonego w dniu 21 kwietnia 2026 r. w siedzibie Urzędu Miejskiego w Głubczycach I przetargu ustnego nieograniczonego.

1.\tPrzedmiotem sprzedaży była nieruchomość zabudowana położona w Braciszowie nr 34, obejmująca działkę nr 225/1 o powierzchni 0,0291 ha. Budynek mieszkalny jednorodzinny wolnostojący, dwukondygnacyjny z poddaszem. Powierzchnia użytkowa 92,13 m2.

2.\tCena wywoławcza przedmiotowej nieruchomości do I przetargu ustnego nieograniczonego wynosiła 100 000 zł (słownie: sto tysięcy złotych).

4.\tPrzetarg zakończył się wynikiem negatywnym z uwagi na to, iż nikt nie przystąpił do przetargu.`;

const RES_DEBRZYCA = `Głubczyce, dnia 7 kwietnia 2026 r.

Informacja o wyniku przetargu

Burmistrz Głubczyc stosownie do § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. podaje do publicznej wiadomości wynik przeprowadzonego w dniu 26 marca 2026 r. w siedzibie Urzędu Miejskiego w Głubczycach II przetargu ustnego nieograniczonego.

1.\tPrzedmiotem sprzedaży była nieruchomość położona w Debrzycy przy ul. Zielonej 32, obejmująca działkę nr 320/1 o powierzchni 0,2800 ha. Nieruchomość obejmująca działkę nr 320/1 położona jest w centralnej strefie miejscowości Debrzyca.

*(słownie: pięćdziesiąt siedem tysięcy osiemset dwadzieścia pięć złotych jedenaście groszy).

5.\tNajwyższa cena osiągnięta w przetargu wyniosła 113 000 zł (słownie: sto trzynaście tysięcy złotych).

6.\tNabywcą przedmiotowej nieruchomości zostali małżonkowie Maciej i Anna Konik.`;


test('romanToInt: additive + subtractive numerals', () => {
  assert.equal(romanToInt('I'), 1);
  assert.equal(romanToInt('II'), 2);
  assert.equal(romanToInt('IV'), 4);
  assert.equal(romanToInt('VI'), 6);
  assert.equal(romanToInt('XIV'), 14);
  assert.equal(romanToInt('foo'), null);
});

test('roundFromText: Roman qualifier of "przetarg … ustn…" in both notice styles', () => {
  assert.equal(roundFromText('ogłasza:\nII przetarg ustny nieograniczony'), 2);
  assert.equal(roundFromText('wynik … I przetargu ustnego nieograniczonego.'), 1);
  assert.equal(roundFromText('sprzedaży i oddania w … III przetarg ustny'), 3);
});

test('isResultNotice: header decides — an announcement reciting "wynikiem negatywnym" is NOT a result', () => {
  assert.equal(isResultNotice(RES_GDANSKA), true);
  assert.equal(isResultNotice(ANN_CHROBREGO), false);
});

test('isSaleAnnouncement: keeps the sale notice; the standing "prawo odwołania" clause is not a cancellation', () => {
  assert.equal(isSaleAnnouncement(ANN_CHROBREGO), true);
  assert.equal(isSaleAnnouncement('Ogłoszenie o odwołaniu przetargu na sprzedaż nieruchomości'), false);
  assert.equal(isSaleAnnouncement('Wykaz nieruchomości przeznaczonych do oddania w dzierżawę'), false);
});

test('prices: NBSP + space thousands, grosze dropped to integer PLN', () => {
  assert.equal(startingPriceAnnouncement(ANN_CHROBREGO), 86838);
  assert.equal(startingPriceResult(RES_GDANSKA), 53906);
  assert.equal(startingPriceResult(RES_BRACISZOW), 100000);
  assert.equal(achievedPriceFromText(RES_GDANSKA), 106000);
  assert.equal(startingPriceResult(RES_CHROBREGO), null);
  assert.equal(startingPriceResult(RES_DEBRZYCA), null);
});

test('outcomeFromText: sold when achieved present; "nikt nie przystąpił" → unsold', () => {
  assert.deepEqual(outcomeFromText(RES_GDANSKA, 106000), { outcome: 'sold', unsold_reason: null });
  assert.deepEqual(outcomeFromText(RES_BRACISZOW, null), { outcome: 'unsold', unsold_reason: 'no_participants' });
});

test('addressFromFilename: recovers street+building from the result slug, apt from the body', () => {
  const a = addressFromFilename(`${O}27990/gdanska-24_7-1p-2026-01-28.doc`, '7');
  assert.equal(a.address.street, 'Gdanska');
  assert.equal(a.address.building, '24');
  assert.equal(a.address.apt, '7');
  assert.equal(a.address.key, 'gdanska|24|7');
});


test('parseAnnouncement: Chrobrego 2/4 flat — address/area/price/date/round from the body table; recap + wadium-date traps ignored', () => {
  const r = parseAnnouncement(ANN_CHROBREGO, `${O}28744/12-bchrobrego-2_4.doc`);
  assert.equal(r.kind, 'mieszkalny');
  assert.equal(r.address.street, 'Bolesława Chrobrego');
  assert.equal(r.address.building, '2');
  assert.equal(r.address.apt, '4');
  assert.equal(r.address.key, 'boleslawa chrobrego|2|4');
  assert.equal(r.area_m2, 88.87);
  assert.equal(r.starting_price_pln, 86838);
  assert.equal(r.auction_date, '2026-06-30');
  assert.equal(r.round, 2);
});

test('parseAnnouncement: a result notice is not parsed as an announcement (header gate)', () => {
  assert.equal(parseAnnouncement(RES_GDANSKA, `${O}27990/x.doc`), null);
});


test('parseResultDoc: Gdańska 24/7 SOLD flat — street from filename, apt/area/prices from body', () => {
  const [r] = parseResultDoc(RES_GDANSKA, null, `${O}27990/gdanska-24_7-1p-2026-01-28.doc`);
  assert.equal(r.kind, 'mieszkalny');
  assert.equal(r.address.key, 'gdanska|24|7');
  assert.equal(r.area_m2, 42.1);
  assert.equal(r.round, 1);
  assert.equal(r.starting_price_pln, 53906);
  assert.equal(r.final_price_pln, 106000);
  assert.equal(r.outcome, 'sold');
  assert.equal(r.auction_date, '2026-01-20');
  assert.equal(r.source_pdf, `${O}27990/gdanska-24_7-1p-2026-01-28.doc`);
});

test('parseResultDoc: B. Chrobrego 10/8 SOLD flat — garbled wywoławcza → starting null (never the achieved price), key joins its announcement', () => {
  const [r] = parseResultDoc(RES_CHROBREGO, null, `${O}27989/boleslawa-chrobrego-10_8-1p-2026-01-28.doc`);
  assert.equal(r.kind, 'mieszkalny');
  assert.equal(r.address.key, 'boleslawa chrobrego|10|8');
  assert.equal(r.area_m2, 49.7);
  assert.equal(r.starting_price_pln, null);
  assert.equal(r.final_price_pln, 92540);
  assert.equal(r.outcome, 'sold');
  assert.equal(r.round, 1);
  assert.equal(r.auction_date, '2026-01-20');
  assert.ok(r.notes.includes('parse: missing/garbled starting price'));
});

test('parseResultDoc: Braciszów 34 NEGATIVE house (zabudowana) — body location + area, no achieved price, "nikt nie przystąpił"', () => {
  const [r] = parseResultDoc(RES_BRACISZOW, null, `${O}28452/braciszow-225_1-1p-2026-04-21.doc`);
  assert.equal(r.kind, 'zabudowana');
  assert.equal(r.address.building, '34');
  assert.equal(r.area_m2, 92.13);
  assert.equal(r.starting_price_pln, 100000);
  assert.equal(r.final_price_pln, null);
  assert.equal(r.outcome, 'unsold');
  assert.equal(r.unsold_reason, 'no_participants');
  assert.equal(r.round, 1);
  assert.equal(r.auction_date, '2026-04-21');
});

test('parseResultDoc: Dębrzyca dz. 320/1 SOLD land (grunt) — parcel-keyed, achieved price, garbled starting', () => {
  const [r] = parseResultDoc(RES_DEBRZYCA, null, `${O}28361/debrzyca-320_1-2p.doc`);
  assert.equal(r.kind, 'grunt');
  assert.equal(r.dzialka_nr, '320/1');
  assert.equal(r.area_m2, 2800);
  assert.equal(r.starting_price_pln, null);
  assert.equal(r.final_price_pln, 113000);
  assert.equal(r.outcome, 'sold');
  assert.equal(r.round, 2);
  assert.equal(r.auction_date, '2026-03-26');
});

test('parseResultDoc: empty / non-result input returns []', () => {
  assert.deepEqual(parseResultDoc('', null, 'x'), []);
  assert.deepEqual(parseResultDoc(ANN_CHROBREGO, null, `${O}28744/x.doc`), []);
});

test('startingPriceAnnouncement: a table price is not glued to the "m2." that ends the previous line', () => {
  const tableRow =
    'Lokal mieszkalny nr 3 o powierzchni użytkowej 52,07 m2,\nskładający się z jednego pokoju. Do lokalu przynależy piwnica o powierzchni 3,63 m2.\t\n\n114 076,50 zł\t\n\n12 000 zł\t\n\nSprzedaż w formie przetargu nieograniczonego';
  assert.equal(startingPriceAnnouncement(tableRow), 114076);
});

test('announcementAddress: table layout with a tab before the unit description', () => {
  assert.equal(
    announcementAddress('Głubczyce \n\nul. Gdańska 24\tLokal mieszkalny nr 3 o powierzchni użytkowej 52,07 m2').address.key,
    'gdanska|24|3',
  );
  assert.equal(
    announcementAddress('Głubczyce \n\nul. Emilii Plater nr 3\tLokal mieszkalny nr 1 o powierzchni użytkowej\n26,98 m2').address.key,
    'emilii plater|3|1',
  );
});
