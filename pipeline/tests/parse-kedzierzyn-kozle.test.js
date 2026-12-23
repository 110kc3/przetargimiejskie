import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  romanToInt,
  roundFromText,
  parsePLN,
  isResultNotice,
  auctionDateFromText,
  resultDateFromText,
  startingPriceFromText,
  achievedPriceFromText,
  parseAnnouncement,
  parseResultDoc,
} from '../src/cities/kedzierzyn-kozle/parse.js';


test('romanToInt: I, III, XIV', () => {
  assert.equal(romanToInt('I'), 1);
  assert.equal(romanToInt('III'), 3);
  assert.equal(romanToInt('XIV'), 14);
  assert.equal(romanToInt('VIII'), 8);
  assert.equal(romanToInt('bad'), null);
});

test('roundFromText: Roman ordinal qualifying "przetarg ustny", first wins', () => {
  assert.equal(roundFromText('ogłasza:\nIII przetarg ustny nieograniczony'), 3);
  assert.equal(roundFromText('przeprowadzono XIV przetarg ustny nieograniczony'), 14);
  assert.equal(roundFromText('przedmiot i datę przetargu zgodnie z ogłoszeniem'), null);
});

test('parsePLN: dot AND space thousands, comma grosze', () => {
  assert.equal(parsePLN('150.000,00'), 150000);
  assert.equal(parsePLN('80.000,00'), 80000);
  assert.equal(parsePLN('60 600,00'), 60600);
  assert.equal(parsePLN('170.000,00'), 170000);
});

test('isResultNotice: result header vs announcement', () => {
  assert.equal(isResultNotice('Informacja o wyniku przetargu\nPrezydent Miasta …'), true);
  assert.equal(isResultNotice('OGŁOSZENIE\nPrezydent Miasta … ogłasza: III przetarg'), false);
});

test('date extractors anchor correctly', () => {
  assert.equal(
    auctionDateFromText('Przetarg odbędzie się w dniu 22 stycznia 2026 r. w Wydziale'),
    '2026-01-22',
  );
  assert.equal(auctionDateFromText('W dniu 2 października 2025 r. odbył się I przetarg'), null);
  assert.equal(
    resultDateFromText('iż dnia 17 czerwca 2026 r. w Wydziale Gospodarki Nieruchomościami'),
    '2026-06-17',
  );
});

test('price extractors', () => {
  assert.equal(startingPriceFromText('Cena wywoławcza nieruchomości wynosiła 80.000,00 zł (netto).'), 80000);
  assert.equal(
    achievedPriceFromText('cena osiągnięta w przetargu wyniosła 60.600,00 zł (netto).'),
    60600,
  );
});


const LAND_ANNOUNCEMENT = `str. 1/3
GNP-SM.6840.21.2024
Kędzierzyn-Koźle, 02.12.2025 r.
OGŁOSZENIE
Prezydent Miasta Kędzierzyn-Koźle działając zgodnie z § 3 ust. 1 rozporządzenia Rady Ministrów z dnia 14 września 2004 r. w sprawie sposobu i trybu przeprowadzania przetargów oraz rokowań na zbycie nieruchomości (Dz. U. z 2021 r. poz. 2213) o g ł a s z a:
III przetarg ustny nieograniczony
na sprzedaż nieruchomości stanowiącej własność Gminy Kędzierzyn-Koźle
Przetarg odbędzie się w dniu 22 stycznia 2026 r. w Wydziale Gospodarki Nieruchomościami i Planowania Przestrzennego Urzędu Miasta Kędzierzyn-Koźle, przy ul. Piastowskiej 17, w pokoju nr 10.
1. Przedmiotem przetargu jest niżej wymieniona nieruchomość:
Kędzierzyn-Koźle obręb Kędzierzyn ul. Niezapominajek działka nr 854/44 o powierzchni 0,1120 ha, użytek: Ls V – lasy klasy V Kw nr OP1K/00058617/0 Nieruchomość niezabudowana, nieuzbrojona Cena wywoławcza nieruchomości (bez podatku VAT) 150.000,00 zł * własność 1000
3. W dniu 2 października 2025 r. odbył się I przetarg ustny nieograniczony na sprzedaż ww. nieruchomości i zakończył się wynikiem negatywnym.
4. W dniu 26 listopada 2025 r. odbył się II przetarg ustny nieograniczony na sprzedaż ww. nieruchomości i zakończył się wynikiem negatywnym.
PREZYDENT MIASTA
Sabina Nowosielska`;

const LAND_RESULT_NEGATIVE = `Kędzierzyn-Koźle, 25.06.2026 r.
Informacja o wyniku przetargu
Prezydent Miasta Kędzierzyn-Koźle działając zgodnie z § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. w sprawie sposobu i trybu przeprowadzania przetargów oraz rokowań na zbycie nieruchomości (Dz. U. z 2021 r. poz. 2213) podaje do publicznej wiadomości iż dnia 17 czerwca 2026 r. w Wydziale Gospodarki Nieruchomościami i Planowania Przestrzennego Urzędu Miasta Kędzierzyn-Koźle przy ul. Piastowskiej 17 w pokoju nr 10 przeprowadzono XIV przetarg ustny nieograniczony, wyznaczony na godz. 8:00, na sprzedaż nieruchomości gruntowej niezabudowanej, oznaczonej jako działki nr 1756/5, 1756/9 i 1756/10 o łącznej powierzchni 0,0745 ha, położonej w Kędzierzynie-Koźlu obręb Kędzierzyn przy ul. Grunwaldzkiej, księga wieczysta KW nr OP1K/00065972/8.
Cena wywoławcza nieruchomości wynosiła 80.000,00 zł (netto).
Na przetarg dotyczący wyżej opisanej nieruchomości nie odnotowano wpłat wadiów i nikt nie przystąpił do przetargu.
Przetarg zakończony został wynikiem negatywnym.`;

const LAND_RESULT_SOLD = `Kędzierzyn-Koźle, 09.10.2025 r.
Informacja o wyniku przetargu
Prezydent Miasta Kędzierzyn-Koźle działając zgodnie z § 12 Rozporządzenia Rady Ministrów z dnia 14 września 2004 r. w sprawie sposobu i trybu przeprowadzania przetargów oraz rokowań na zbycie nieruchomości (Dz. U. z 2021 r. poz. 2213) podaje do publicznej wiadomości iż dnia 1 października 2025 r. w Wydziale Gospodarki Nieruchomościami i Planowania Przestrzennego Urzędu Miasta Kędzierzyn-Koźle przy ul. Piastowskiej 17 w pokoju nr 10 przeprowadzono I przetarg ustny nieograniczony, wyznaczony na godz. 8:00, na sprzedaż nieruchomości gruntowej niezabudowanej, oznaczonej jako działka nr 450/7 o powierzchni 0,0494 ha, położonej w Kędzierzynie-Koźlu obręb Sławięcice w rejonie ul. Roberta Kocha, księga wieczysta KW nr OP1K/00031737/2.
Do przetargu dopuszczono dwóch oferentów, którzy wpłacili wadium w wymaganym terminie.
Cena wywoławcza nieruchomości wynosiła 60.000,00 zł (netto), natomiast cena osiągnięta w przetargu wyniosła 60.600,00 zł (netto).
Nabywcą nieruchomości zostali Państwo Teresa Foltys-Błach i Łukasz Błach.`;

const FLAT_RESULT_UNSOLD = `Kędzierzyn-Koźle, 18.12.2025 r.
Informacja o wyniku przetargu
Prezydent Miasta Kędzierzyn-Koźle działając zgodnie z § 12 rozporządzenia Rady Ministrów z dnia 14 września 2004 r. w sprawie sposobu i trybu przeprowadzania przetargów oraz rokowań na zbycie nieruchomości (Dz. U. z 2021 r. poz. 2213) podaje do publicznej wiadomości iż dnia 10 grudnia 2025 r. w Wydziale Gospodarki Nieruchomościami i Planowania Przestrzennego Urzędu Miasta Kędzierzyn-Koźle, przy ul. Piastowskiej 17 w pokoju nr 10 przeprowadzono I przetarg ustny nieograniczony wyznaczony na godz. 8:00 na sprzedaż lokalu mieszkalnego nr 1 w budynku położonym w Kędzierzynie-Koźlu przy ul. Grunwaldzkiej 51 składający się z jednego pokoju, przedpokoju oraz kuchni o powierzchni użytkowej 45,00 m2, położony na I piętrze, piwnicy nr P/3 o powierzchni 16,70 m2 oraz pomieszczenia przynależnego – wc o powierzchni 1,21 m2 wraz z udziałem we wspólnych częściach budynku w 1473/10000 cz. i sprzedażą części gruntu oznaczonego w ewidencji gruntów jako działka numer 1491/2 w obrębie Kędzierzyn, o pow. 0,0480 ha, księga wieczysta OP1K/00013444/9.
Cena wywoławcza lokalu wraz ze sprzedażą przynależnego gruntu wynosiła 170.000,00 zł.
Na wyżej opisaną nieruchomość nie zostało wpłacone wadium, w związku z czym do przetargu nie przystąpiła żadna osoba prawna lub fizyczna.`;


test('parseAnnouncement: land — parcel, area, obręb, price, future date, round', () => {
  const rec = parseAnnouncement(LAND_ANNOUNCEMENT);
  assert.ok(rec, 'a record is returned');
  assert.equal(rec.kind, 'grunt');
  assert.equal(rec.dzialka_nr, '854/44');
  assert.equal(rec.obreb, 'Kędzierzyn');
  assert.equal(rec.area_m2, 1120);
  assert.equal(rec.address_raw, 'ul. Niezapominajek');
  assert.equal(rec.starting_price_pln, 150000);
  assert.equal(rec.auction_date, '2026-01-22');
  assert.equal(rec.round, 3);
});


test('parseResultDoc: land negative — parcels list, round XIV, unsold', () => {
  const [rec] = parseResultDoc(LAND_RESULT_NEGATIVE, null, 'https://bip.kedzierzynkozle.pl/attachments/download/78414');
  assert.ok(rec);
  assert.equal(rec.kind, 'grunt');
  assert.equal(rec.dzialka_nr, '1756/5, 1756/9, 1756/10');
  assert.equal(rec.area_m2, 745);
  assert.equal(rec.obreb, 'Kędzierzyn');
  assert.equal(rec.address_raw, 'ul. Grunwaldzkiej');
  assert.equal(rec.round, 14);
  assert.equal(rec.starting_price_pln, 80000);
  assert.equal(rec.final_price_pln, null);
  assert.equal(rec.outcome, 'unsold');
  assert.equal(rec.auction_date, '2026-06-17');
});

test('parseResultDoc: land sold — achieved price + buyer', () => {
  const [rec] = parseResultDoc(LAND_RESULT_SOLD, null, 'x');
  assert.ok(rec);
  assert.equal(rec.kind, 'grunt');
  assert.equal(rec.dzialka_nr, '450/7');
  assert.equal(rec.obreb, 'Sławięcice');
  assert.equal(rec.round, 1);
  assert.equal(rec.starting_price_pln, 60000);
  assert.equal(rec.final_price_pln, 60600);
  assert.equal(rec.outcome, 'sold');
  assert.equal(rec.auction_date, '2025-10-01');
});

test('parseResultDoc: flat unsold — address key, usable area, round, no wadium', () => {
  const [rec] = parseResultDoc(FLAT_RESULT_UNSOLD, null, 'x');
  assert.ok(rec);
  assert.equal(rec.kind, 'mieszkalny');
  assert.equal(rec.address.key, 'grunwaldzkiej|51|1');
  assert.equal(rec.area_m2, 45);
  assert.equal(rec.round, 1);
  assert.equal(rec.starting_price_pln, 170000);
  assert.equal(rec.final_price_pln, null);
  assert.equal(rec.outcome, 'unsold');
  assert.equal(rec.auction_date, '2025-12-10');
});

const OFFICE_FOOTER = `
1. Wadium należy wpłacić w kasie Urzędu Miasta Kędzierzyn-Koźle, przy ul. Skarbowej 1A lub ul. Judyma 4.
2. Szczegółowe informacje można uzyskać przy ul. Ligonia 5A.`;

const flatNotice = ({ date = '14 stycznia 2027 r.', street = 'ul. Targowa', number = '7/5' } = {}) => `
                                                        Kędzierzyn-Koźle, 01.12.2026 r.
      Prezydent Miasta Kędzierzyn-Koźle ogłasza:
                 IX przetarg ustny nieograniczony
                 na zbycie lokalu stanowiącego własność Gminy Kędzierzyn-Koźle.
      Przetarg odbędzie się w dniu ${date} w Wydziale Gospodarki Nieruchomościami
      Urzędu Miasta Kędzierzyn-Koźle, przy ul. Piastowskiej 17, w pokoju nr 10.
      Przedmiotem przetargu będzie niżej wymieniony lokal:
   Położenie             Oznaczenie                                                     Cena
                     nieruchomości wg          Opis, przeznaczenie                                Forma
nieruchomości      księgi wieczystej oraz                                           wywoławcza    Godz.
  obręb/ulica      katastru nieruchomości                                          nieruchomości*)
                                              - lokal mieszkalny o powierzchni użytkowej 65,20 m2
 Kędzierzyn-       Kw nieruchomości             położony na I piętrze
    Koźle          gruntowej:
obręb Koźle        OP1K/00050163/6                                                 165.000,00 zł
${street}        i 1955/4
${number}
*) do ceny nieruchomości doliczony zostanie podatek VAT.
${OFFICE_FOOTER}`;

test('the flat address comes from the location column, not from an office address', () => {
  const record = parseAnnouncement(flatNotice());
  assert.equal(record.address.key, 'targowa|7|5');
  assert.equal(record.auction_date, '2027-01-14');
  assert.equal(record.starting_price_pln, 165000);
});

test('a notice without a readable building number is not published at an office address', () => {
  assert.equal(parseAnnouncement(flatNotice({ number: '' })), null);
});

test('a flat number written as building/flat keeps the flat number', () => {
  const record = parseAnnouncement(`ogłasza: II przetarg ustny nieograniczony na sprzedaż
    lokalu mieszkalnego nr 7/5 położonego w budynku przy ul. Targowej 7 w Kędzierzynie-Koźlu.
    ${OFFICE_FOOTER}`);
  assert.equal(record.address.apt, '5');
});

test('auction dates are read from numeric and misspelled notices', () => {
  assert.equal(auctionDateFromText('Przetarg odbędzie się w dniu 14.01.2027 r.'), '2027-01-14');
  assert.equal(auctionDateFromText('Przetarg odbędzie się w dniu 13 pażdziernika 2026 r.'), '2026-10-13');
});

test('an unbuilt plot is published by its parcel and street, not by an office address', () => {
  const record = parseAnnouncement(`ogłasza: V przetarg ustny nieograniczony na sprzedaż nieruchomości${' '.repeat(1200)}
Przetarg odbędzie się w dniu 22 stycznia 2025 r. przy ul. Piastowskiej 17, w pokoju nr 10.
1. Przedmiotem przetargu jest niżej wymieniona nieruchomość:
      Położenie          Oznaczenie nieruchomości      Opis, przeznaczenie i sposób     Cena wywoławcza
   nieruchomości         wg księgi wieczystej oraz     zagospodarowania                 nieruchomości
     obręb/ulica          katastru nieruchomości
                          działka nr 1564/2 k.m. 9     Nieruchomość gruntowa
  Kędzierzyn-Koźle        o powierzchni 0,1397 ha      niezabudowana, nieuzbrojona
  obręb Kłodnica                                                                        120.000,00 zł
  ul. Ustronie
 * do ceny nieruchomości doliczony zostanie podatek VAT.
${OFFICE_FOOTER}`);
  assert.equal(record.kind, 'grunt');
  assert.equal(record.dzialka_nr, '1564/2');
  assert.equal(record.address_raw, 'ul. Ustronie');
  assert.equal(record.starting_price_pln, 120000);
});

test('tender attachments and disposal lists are not auctions', () => {
  assert.equal(parseAnnouncement(`Załącznik nr 4 do Specyfikacji Istotnych Warunków Przetargu na sprzedaż
    zabudowanej nieruchomości przy ul. Pocztowej 7 OŚWIADCZENIE kara umowna 3.000.000,00 zł`), null);
});
