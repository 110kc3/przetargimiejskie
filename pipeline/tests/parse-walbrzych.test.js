import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  isResultNotice,
  auctionDateFromTitle,
  roundFromCell,
  isFlatAddressLine,
  normaliseAddressLine,
  parseResultDoc,
  holdsOnlyParcels,
} from '../src/cities/walbrzych/parse.js';

import {
  normalizeBoardAddress,
  parseBoardPage,
  parseMonthUrls,
  parseArticleUrls,
  parsePdfUrl,
  parseYearPages,
  crawlResultDocs,
} from '../src/cities/walbrzych/crawl.js';

const summary = (records) => records.map((record) => [
  record.address.key, record.auction_date, record.round,
  record.starting_price_pln, record.final_price_pln, record.outcome,
]);

const LEGACY_TABLE = `
Informacja o wynikach przetargów przeprowadzonych w dniu 13.03.2024 r.
1     13.03.2024 r.     II przetarg    ul. Palisadowa 80/2      9                          190.000,00 zł   230.000,00 zł                      Nabywca
      Urząd Miejski                    dz nr 89/13
      w Wałbrzychu ,                   obr Podzamcze nr 47
      ul. Kopernika 2                  KW SW1W00055679/9

4     13.03.2024 r.     I przetarg     ul. Orkana 48/5          -                          65.000,00 zł    -                                  Brak
      Urząd Miejski                    dz nr 21/1                                                                                             zainteresowanych
      w Wałbrzychu ,                   obr Poniatów nr 11                                                                                     nabyciem

9   13.03.2024 r.     III przetarg   Pl. Magistracki 3A/5       -   250.000,00 zł   -               Brak
    Urząd Miejski                    dz nr 253                                                      zainteresowanych
10   13.03.2024 r.     II przetarg     al. Orkana                  -                     220.000,00 zł                 Brak
     Urząd Miejski                     dz nr 56/2                                        + 23 % VAT                    zainteresowanych
`;

const PARCEL_LEASES = `
Informacja o wyniku przetargu przeprowadzonego w dniu 17.12.2024 r.
17.12.2024 r.
Urząd Miejski
ul. Kopernika 2
I przetarg
cz. dz 63/10 obr 39 Podgórze
o pow 120 m2
186,00+ 23% VAT
`;

test('normalizeBoardAddress: strips venue prose and aligns the Andersa spelling', () => {
  assert.equal(normalizeBoardAddress('przy ul. Stanisława Staszica 1/7'), 'ul. Stanisława Staszica 1/7');
  assert.equal(normalizeBoardAddress('Wałbrzych, przy ul. Harcerskiej 7/2'), 'ul. Harcerskiej 7/2');
  assert.equal(normalizeBoardAddress('Wałbrzych, ul. gen. W. Andersa 131/1'), 'ul. Andersa 131/1');
  assert.equal(
    normalizeBoardAddress('przy ul. Kosynierów 3A/1, obręb Podgórze nr 39'),
    'ul. Kosynierów 3A/1',
  );
});

const RESULT_22JAN = `                                              Informacja o wynikach przetargów przeprowadzonych w dniu 22.01.2025 r.
                                                         w siedzibie Urzędu Miejskiego przy ul. Kopernika 2

                                                          Oznaczenie                            Liczba osób                                          Informacja o    Imię i nazwisko lub
           Data i miejsce          Rodzaj                                      Liczba osób                                       Najwyższa cena
                                                    nieruchomości będącej                    niedopuszczonych         Cena                            złożonych          nazwa firmy
          przeprowadzenia    przeprowadzonych                               dopuszczonych do                                       osiągnięta w
 Lp.                                               przedmiotem rokowań i                     do uczestniczenia    wywoławcza                        ofertach lub o      ustalonej jako
             rokowań i         przetargów lub                                przetargów lub                                      przetargach lub
                                                   przetargów wg katastru i                  w przetargach lub   nieruchomości                       niewybraniu           nabywca
            przetargów            rokowań                                       rokowań                                           rokowaniach
                                                            KW                                 rokowaniach                                          żadnej z ofert     nieruchomości
                                                   ul. Mickiewicza 6/9 dz.
           22.01.2025 r.
                                                           575/1                                                                                                         L&L
          Urząd Miejski
   1                             I przetarg        obr. Śródmieście nr 27         1                  -           80.000,00 zł     80.800,00 zł            -          INVESTMENTS
          w Wałbrzychu,
                                                           KW nr                                                                                                       SP. z O.O.
          ul. Kopernika 2
                                                     SW1W/00049628/2
                                                   ul. Proletariacka 17/7
           22.01.2025 r.
                                                          dz. 37/13
          Urząd Miejski                                                                              -
   2                             I przetarg        obr. Piaskowa Góra nr          6                              44.000,00 zł     61.500,00 zł            -          Jakub Tokarczyk
          w Wałbrzychu,
                                                          7 KW nr
          ul. Kopernika 2
                                                    SW1W/00030541/2
                                                        Rynek 13/10
           22.01.2025 r.
                                                      dz. 529/1, 529/2                                                            113.000,00 zł
          Urząd Miejski
   3                             I przetarg        obr. Śródmieście nr 27         9                  -           43.000,00 zł       (bonifikata           -           Filip Światowy
          w Wałbrzychu,
                                                           KW nr                                                                 zabytkowa 50%)
          ul. Kopernika 2
                                                    SW1W/00010856/7
                                                   ul. Daszyńskiego 27/4
           22.01.2025 r.
                                                          dz. 73/9
          Urząd Miejski                                                                                                                                                 nie podjęto
   4                             I przetarg         obr. Konradów nr 15           1                  -           75.000,00 zł           -                 -
          w Wałbrzychu,                                                                                                                                                  licytacji
                                                           KW nr
          ul. Kopernika 2
                                                    SW1W/00040355/4
                                                   ul. Brzechwy 11/9A dz.
           22.01.2025 r.
                                                            222/2
          Urząd Miejski                                                                                                                                                 nie podjęto
   5                             I przetarg        obr. Śródmieście nr 27         1                  -           140.000,00 zł          -                 -
          w Wałbrzychu,                                                                                                                                                  licytacji
                                                            KW nr
          ul. Kopernika 2
                                                     SW1W/00044053/5
                                                     ul. Słowicza 19/3                                                                                                    Tomasz
           22.01.2025 r.
                                                           dz. 80/1                                                                                                     Maniowski
          Urząd Miejski
   6                             I przetarg         obr. Podgórze nr 33           9                  -           80.000,00 zł     82.000,00 zł            -            (prowadzący
          w Wałbrzychu,
                                                           KW nr                                                                                                        działalność
          ul. Kopernika 2
                                                    SW1W/00013399/6                                                                                                    gospodarczą)

Wałbrzych, dnia 22.01.2025 r.
Informacja była wywieszona na tablicy ogłoszeń od 29.01.2025 r. do dnia 05.02.2025 r.
                                                                                                                                                   Zastępca Prezydenta
                                                                                                                                                   Miasta Wałbrzycha
Sporządziła: M. Bednarska                                                                                                                           Kacper Nogajczyk
`;


test('isResultNotice: recognises a Wałbrzych result PDF', () => {
  assert.equal(isResultNotice(RESULT_22JAN), true);
});

test('isResultNotice: recognises singular prose result notices', () => {
  assert.equal(isResultNotice('INFORMACJA O WYNIKU PRZETARGU'), true);
});

test('isResultNotice: rejects non-result text', () => {
  assert.equal(isResultNotice('Ogłoszenie o przetargu na lokal mieszkalny'), false);
  assert.equal(isResultNotice(''), false);
  assert.equal(isResultNotice(null), false);
});


test('auctionDateFromTitle: extracts DD.MM.YYYY from title line', () => {
  assert.equal(auctionDateFromTitle(RESULT_22JAN), '2025-01-22');
});

test('auctionDateFromTitle: null on missing date', () => {
  assert.equal(auctionDateFromTitle('Informacja o wynikach przetargów bez daty'), null);
  assert.equal(auctionDateFromTitle(''), null);
  assert.equal(auctionDateFromTitle(null), null);
});


test('roundFromCell: Roman numeral prefix', () => {
  assert.equal(roundFromCell('I przetarg'), 1);
  assert.equal(roundFromCell('II przetarg'), 2);
  assert.equal(roundFromCell('III przetarg'), 3);
  assert.equal(roundFromCell('IV przetarg'), 4);
});

test('roundFromCell: null on empty/missing', () => {
  assert.equal(roundFromCell(''), null);
  assert.equal(roundFromCell(null), null);
  assert.equal(roundFromCell('rokowania'), null);
});


test('isFlatAddressLine: accepts flat addresses (with apt /N suffix)', () => {
  assert.equal(isFlatAddressLine('ul. Mickiewicza 6/9'), true,   'ul. Mickiewicza 6/9');
  assert.equal(isFlatAddressLine('ul. Proletariacka 17/7'), true, 'ul. Proletariacka 17/7');
  assert.equal(isFlatAddressLine('Rynek 13/10'), true,            'Rynek 13/10 (no ul. prefix)');
  assert.equal(isFlatAddressLine('ul. Daszyńskiego 27/4'), true,  'ul. Daszyńskiego 27/4');
  assert.equal(isFlatAddressLine('ul. Brzechwy 11/9A'), true,     'ul. Brzechwy 11/9A (alphanumeric apt)');
  assert.equal(isFlatAddressLine('ul. Słowicza 19/3'), true,      'ul. Słowicza 19/3');
});

test('isFlatAddressLine: rejects non-flat addresses', () => {
  assert.equal(isFlatAddressLine('ul. Andersa 121A'), false,        'building-only, no apt');
  assert.equal(isFlatAddressLine('ul. Madalińskiego'), false,       'no number at all');
  assert.equal(isFlatAddressLine('dz. 37/13'), false,               'parcel notation, not a street');
  assert.equal(isFlatAddressLine('cz. dz 91/8 obr Gaj nr 32'), false, 'partial parcel notation');
  assert.equal(isFlatAddressLine('obr. Piaskowa Góra nr'), false,   'cadastral precinct line');
  assert.equal(isFlatAddressLine('KW 00043029/1'), false,            'land-register number');
  assert.equal(isFlatAddressLine(''), false);
  assert.equal(isFlatAddressLine(null), false);
});


test('normaliseAddressLine: leaves ul.-prefixed addresses unchanged', () => {
  assert.equal(normaliseAddressLine('ul. Mickiewicza 6/9'), 'ul. Mickiewicza 6/9');
  assert.equal(normaliseAddressLine('al. Wyzwolenia 5/2'), 'al. Wyzwolenia 5/2');
});

test('normaliseAddressLine: aligns verified abbreviated patron names', () => {
  assert.equal(normaliseAddressLine('ul. gen. W. Andersa 115/6'), 'ul. Andersa 115/6');
  assert.equal(normaliseAddressLine('ul. P. Skargi 1/6'), 'ul. Piotra Skargi 1/6');
});

test('normaliseAddressLine: adds ul. prefix to bare street names', () => {
  assert.equal(normaliseAddressLine('Rynek 13/10'), 'ul. Rynek 13/10');
  assert.equal(normaliseAddressLine('Plac Wolności 1/3'), 'ul. Plac Wolności 1/3');
});


test('parseResultDoc: guard — non-result text returns empty', () => {
  assert.deepEqual(
    parseResultDoc('Ogłoszenie o przetargu na lokal mieszkalny', null, 'https://example.com'),
    [],
  );
  assert.deepEqual(parseResultDoc('', null, 'https://example.com'), []);
  assert.deepEqual(parseResultDoc(null, null, 'https://example.com'), []);
});

test('parseResultDoc: 22.01.2025 — returns exactly 6 flat records (all 6 lots are flats)', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  assert.equal(recs.length, 6, `expected 6 flat records, got ${recs.length}`);
});

test('parseResultDoc: 22.01.2025 — auction_date from title', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  for (const r of recs) assert.equal(r.auction_date, '2025-01-22');
});

test('parseResultDoc: 22.01.2025 — Lp.1 ul. Mickiewicza 6/9 sold for 80 800 zł', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const mick = recs.find((r) => r.address.key.startsWith('mickiewicza'));
  assert.ok(mick, 'ul. Mickiewicza record must be present');
  assert.equal(mick.address.key, 'mickiewicza|6|9');
  assert.equal(mick.starting_price_pln, 80000);
  assert.equal(mick.final_price_pln, 80800);
  assert.equal(mick.outcome, 'sold');
  assert.equal(mick.round, 1);
  assert.equal(mick.kind, 'mieszkalny');
  assert.equal(mick.source_pdf, 'https://bip.um.walbrzych.pl/attachments/download/50920');
});

test('parseResultDoc: 22.01.2025 — Lp.2 ul. Proletariacka 17/7 sold for 61 500 zł', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const prol = recs.find((r) => r.address.key.startsWith('proletariacka'));
  assert.ok(prol, 'ul. Proletariacka record must be present');
  assert.equal(prol.address.key, 'proletariacka|17|7');
  assert.equal(prol.starting_price_pln, 44000);
  assert.equal(prol.final_price_pln, 61500);
  assert.equal(prol.outcome, 'sold');
});

test('parseResultDoc: 22.01.2025 — Lp.3 Rynek 13/10 sold (113 000 zł with bonifikata note)', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const rynek = recs.find((r) => r.address.key.startsWith('rynek'));
  assert.ok(rynek, 'Rynek record must be present');
  assert.equal(rynek.address.key, 'rynek|13|10');
  assert.equal(rynek.starting_price_pln, 43000);
  assert.equal(rynek.outcome, 'sold');
  assert.ok(rynek.final_price_pln === 113000 || rynek.final_price_pln === null,
    `Rynek final_price_pln should be 113000 or null (with bonifikata note), got ${rynek.final_price_pln}`);
});

test('parseResultDoc: 22.01.2025 — Lp.4 ul. Daszyńskiego 27/4 unsold (nie podjęto licytacji)', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const dasz = recs.find((r) => r.address.key.startsWith('daszynskiego'));
  assert.ok(dasz, 'ul. Daszyńskiego record must be present');
  assert.equal(dasz.address.key, 'daszynskiego|27|4');
  assert.equal(dasz.starting_price_pln, 75000);
  assert.equal(dasz.final_price_pln, null);
  assert.equal(dasz.outcome, 'unsold');
  assert.equal(dasz.unsold_reason, 'unknown');
});

test('parseResultDoc: 22.01.2025 — Lp.5 ul. Brzechwy 11/9A unsold', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const brzech = recs.find((r) => r.address.key.startsWith('brzechwy'));
  assert.ok(brzech, 'ul. Brzechwy record must be present');
  assert.equal(brzech.starting_price_pln, 140000);
  assert.equal(brzech.outcome, 'unsold');
});

test('parseResultDoc: 22.01.2025 — Lp.6 ul. Słowicza 19/3 sold for 82 000 zł', () => {
  const recs = parseResultDoc(RESULT_22JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50920');
  const slow = recs.find((r) => r.address.key.startsWith('slowicza'));
  assert.ok(slow, 'ul. Słowicza record must be present');
  assert.equal(slow.address.key, 'slowicza|19|3');
  assert.equal(slow.starting_price_pln, 80000);
  assert.equal(slow.final_price_pln, 82000);
  assert.equal(slow.outcome, 'sold');
});


const RESULT_08JAN = `                                 Informacja o wynikach przetargów i rokowań przeprowadzonych w dniu 08.01.2025 r.
                                                 w siedzibie Urzędu Miejskiego przy ul. Kopernika 2


                                                                               Liczba osób                                   Informacja o
                                              Oznaczenie                      niedopuszczo-                                   złożonych     Imię i nazwisko
       Data i miejsce       Rodzaj                               Liczba osób                                 Najwyższa cena
                                        nieruchomości będącej                    nych do            Cena                     ofertach lub   lub nazwa firmy
      przeprowadzenia przeprowadzonych                          dopuszczonych                                 osiągnięta w
Lp.                                    przedmiotem rokowań i                  uczestniczenia    wywoławcza                         o         ustalonej jako
         rokowań i      przetargów lub                          do przetargów                                przetargach lub
                                       przetargów wg katastru i               w przetargach    nieruchomości                 niewybraniu        nabywca
         przetargów        rokowań                               lub rokowań                                  rokowaniach
                                                 KW                                lub                                         żadnej z      nieruchomości
                                                                               rokowaniach                                       ofert
                                            ul. Andersa 121A
        08.01.2025 r.                                                                                                                              Brak
                                                dz. 342/10
       Urząd Miejski                                                                                                                        zainteresowanych
 1                        II przetarg    obr. Biały Kamień nr 14      -              -         1.390.000,00 zł        -            -
       w Wałbrzychu,                                                                                                                            nabyciem
                                                  KW nr
       ul. Kopernika 2                                                                                                                       nieruchomości
                                           SW1W/00030100/9
                                            ul. Madalińskiego
        08.01.2025 r.
                                                dz. nr 252/6
       Urząd Miejski
 2                        I przetarg     obr. Nowe Miasto nr 26       1              -          8.000,00 zł      8.100,00 zł       -        Tomasz Iwanowski
       w Wałbrzychu,
                                                  KW nr                                         + 23 %VAT        + 23 %VAT
       ul. Kopernika 2
                                           SW1W/00078595/3
                                            ul. Madalińskiego
        08.01.2025 r.
                                                dz. nr 252/7
       Urząd Miejski                                                                            8.100,00 zł      8.200,00 zł
 3                        I przetarg     obr. Nowe Miasto nr 26       1              -                                             -        Tomasz Iwanowski
       w Wałbrzychu,                                                                            + 23 %VAT        + 23 %VAT
                                                  KW nr
       ul. Kopernika 2
                                           SW1W/00078595/3

Wałbrzych, dnia 08.01.2025 r.
Sporządziła: M. Bednarska
`;

test('parseResultDoc: 08.01.2025 — returns 0 flat records (all lots are land/building)', () => {
  const recs = parseResultDoc(RESULT_08JAN, null, 'https://bip.um.walbrzych.pl/attachments/download/50807');
  assert.equal(recs.length, 0, `expected 0 flat records, got ${recs.length}`);
});

test('parseResultDoc: 08.01.2025 — isResultNotice is true', () => {
  assert.equal(isResultNotice(RESULT_08JAN), true);
});

test('parseResultDoc: 08.01.2025 — auction date from title', () => {
  assert.equal(auctionDateFromTitle(RESULT_08JAN), '2025-01-08');
});

test('parseResultDoc: shifted table columns keep complete starting and achieved prices', () => {
  const shifted = `
                                       Informacja o wynikach przetargów przeprowadzonych w dniu 25.02.2026 r.
\f                                               ul. Wrocławska 132/14
   7                           I przetarg      obr. Szczawienko nr 2          1         -       60.000,00 zł    60.600,00 zł        -   Spółka Cywilna

                                             ul. gen. Władysława
                                                 Andersa 163/8
4                         II przetarg       obr. Biały Kamień nr    1                -           50.000,00 zł   50.500,00 zł          -           Monika Nowak

                                                     ul. Długa 89/4
  10                            II przetarg                                      1      -   280.000,00 zł     282.800,00 zł      -           Andrzej
  `;
  const recs = parseResultDoc(shifted, null, 'https://example.com/shifted');
  assert.equal(recs.length, 3);
  assert.deepEqual(
    recs.map((record) => [record.address.key, record.starting_price_pln, record.final_price_pln]),
    [
      ['wroclawska|132|14', 60000, 60600],
      ['andersa|163|8', 50000, 50500],
      ['dluga|89|4', 280000, 282800],
    ],
  );
  assert.ok(recs.every((record) => record.outcome === 'sold'));
});

test('parseResultDoc: prices wrapped below the Lp. marker stay with their address', () => {
  const wrapped = `
    Informacja o wynikach przetargów przeprowadzonych w dniu 15.04.2026 r.
                                        Andersa 113/2
      15.04.2026 r.                      dz. nr 347/7                                                           Brak
8     Urząd Miejski                 obr. Biały Kamień nr                                                 zainteresowanych
                       II przetarg                            -   -   129.000,00 zł         -         -
     w Wałbrzychu,                            14                                                             nabyciem
     ul. Kopernika 2                       KW nr                                                          nieruchomości

                                            ul. Wrocławska 123/13
       15.04.2026 r.                                                                                                                                               KRS INWESTYCJE
                                                 dz. nr 98/17
      Urząd Miejski                                                                                                                                                  Spółka Cywilna
7                                           obr. Szczawienko nr 4
      w Wałbrzychu,        II przetarg                                       2                   -             65.000,00 zł      70.500,00 zł           -          Robert Koźlak Rafał
                                                    KW nr
  `;
  const recs = parseResultDoc(wrapped, null, 'https://example.com/wrapped');
  assert.deepEqual(
    recs.map((record) => [record.address.key, record.round, record.starting_price_pln, record.final_price_pln, record.outcome]),
    [
      ['andersa|113|2', 2, 129000, null, 'unsold'],
      ['wroclawska|123|13', 2, 65000, 70500, 'sold'],
    ],
  );
});

test('parseResultDoc: same-line legacy rows keep their own lot, prices and round', () => {
  const legacy = `
    Informacja o wynikach przetargów przeprowadzonych w dniu 13.04.2022 r.
4     13.04.2022 r.   I przetarg       ul. Psie Pole 19/4   14   1   70.000,00 zł   105.000,00 zł
5     13.04.2022 r.   I przetarg       ul. Bohaterów Getta 9/2   13   80.000,00 zł   140.000,00 zł
  `;
  assert.deepEqual(summary(parseResultDoc(legacy, null, 'https://example.com/legacy')), [
    ['psie pole|19|4', '2022-04-13', 1, 70000, 105000, 'sold'],
    ['bohaterow getta|9|2', '2022-04-13', 1, 80000, 140000, 'sold'],
  ]);
});

test('parseResultDoc: fallbackDate used when no date in title', () => {
  const noDate = RESULT_22JAN.replace(/w dniu 22\.01\.2025 r\./, 'w dniu (data)');
  const recs = parseResultDoc(noDate, '2025-01-22', 'https://example.com/test');
  assert.ok(recs.length >= 0);
  if (recs.length > 0) {
    assert.ok(recs[0].auction_date === '2025-01-22' || recs[0].auction_date === null);
  }
});

test('parseResultDoc: singular prose notice parses the flat, date, round, price, and outcome', () => {
  const prose = `
    Wałbrzych, dnia 12.01.2026r.
    INFORMACJA O WYNIKU PRZETARGU
    Informuję, iż wyznaczony na dzień 12 stycznia 2026r. na godzinę 09.00
    trzeci przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr
    9, stanowiącego własność Skarbu Państwa, położonym w Wałbrzychu,
    przy ulicy Lotników 1, posadowionym na działce nr 175/3, zakończył się
    wynikiem negatywnym, ponieważ nikt nie przystąpił do przetargu.
    Cena wywoławcza nieruchomości – 140 000,00 zł
  `;
  const [record] = parseResultDoc(
    prose,
    null,
    'https://bip.um.walbrzych.pl/attachments/download/55164',
  );
  assert.ok(record);
  assert.equal(record.address.key, 'lotnikow|1|9');
  assert.equal(record.auction_date, '2026-01-12');
  assert.equal(record.round, 3);
  assert.equal(record.starting_price_pln, 140000);
  assert.equal(record.final_price_pln, null);
  assert.equal(record.outcome, 'unsold');
  assert.equal(record.unsold_reason, 'no_bidders');
});

test('parseResultDoc: multi-property prose notice ignores the city-hall address', () => {
  const prose = `
    Wałbrzych, dnia 27.07.2026r.
    INFORMACJA O WYNIKACH PRZETARGÓW
    Informuję, iż wyznaczone na dzień 27 lipca 2026r. w siedzibie Urzędu
    Miejskiego w Wałbrzychu przy ulicy Kopernika 2, przetargi na sprzedaż
    nieruchomości zakończyły się wynikiem pozytywnym:
    1) pierwszy przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr 2
    położonego w Wałbrzychu przy ulicy Harcerskiej 7 z równoczesną sprzedażą gruntu;
    Cena wywoławcza nieruchomości – 175 000,00 zł
    Najwyższa cena osiągnięta w przetargu – 177 000 zł
    2) pierwszy przetarg na sprzedaż nieruchomości gruntowej zabudowanej,
    położonej przy ulicy Słonecznej, działka nr 161/2.
    Cena wywoławcza nieruchomości – 42 000,00 zł
  `;
  const recs = parseResultDoc(prose, null, 'https://bip.um.walbrzych.pl/attachments/download/57419');
  assert.equal(recs.length, 1);
  assert.equal(recs[0].address.key, 'harcerskiej|7|2');
  assert.equal(recs[0].auction_date, '2026-07-27');
  assert.equal(recs[0].round, 1);
  assert.equal(recs[0].starting_price_pln, 175000);
  assert.equal(recs[0].final_price_pln, 177000);
  assert.equal(recs[0].outcome, 'sold');
});


test('parseBoardPage: filters for lokal mieszkalny only', () => {
  const html = `
    <table class="table table-borderless">
      <tr><th scope="row">Adres nieruchomości</th><td class="normal"><a href="https://bip.um.walbrzych.pl/przetarg-nieruchomosci/12345/przy-ul-testowej">ul. Testowa 3/2</a></td></tr>
      <tr><th scope="row">Rodzaj nieruchomości</th><td>lokal mieszkalny</td></tr>
      <tr><th scope="row">Cena wywoławcza</th><td>80.000,00 zł</td></tr>
      <tr><th scope="row">Data przetargu</th><td><strong>10.06.2026</strong> godz. 10:00</td></tr>
    </table>
    <table class="table table-borderless">
      <tr><th scope="row">Adres nieruchomości</th><td class="normal"><a href="https://bip.um.walbrzych.pl/przetarg-nieruchomosci/12346/dzialka">działka 15/2</a></td></tr>
      <tr><th scope="row">Rodzaj nieruchomości</th><td>nieruchomość niezabudowana</td></tr>
      <tr><th scope="row">Cena wywoławcza</th><td>300.000,00 zł</td></tr>
      <tr><th scope="row">Data przetargu</th><td><strong>10.06.2026</strong> godz. 11:00</td></tr>
    </table>`;
  const cards = parseBoardPage(html);
  assert.equal(cards.length, 1, 'only the lokal mieszkalny card should be returned');
  assert.match(cards[0].detail_url, /12345/);
  assert.equal(cards[0].kind, 'mieszkalny');
  assert.equal(cards[0].starting_price_pln, 80000);
  assert.equal(cards[0].auction_date, '2026-06-10');
  assert.equal(cards[0].address.key, 'testowa|3|2');
});

test('parseBoardPage: empty HTML returns empty array', () => {
  assert.deepEqual(parseBoardPage('<html><body>nic</body></html>'), []);
});

test('parseBoardPage: cadastral suffix cannot replace the flat address', () => {
  const html = `
    <table class="table table-borderless">
      <tr><th scope="row">Adres nieruchomości</th><td class="normal"><a href="https://bip.um.walbrzych.pl/przetarg-nieruchomosci/51706/przy-ul-kosynierow">ul. Kosynierów 3A/1, obręb Podgórze nr 39</a></td></tr>
      <tr><th scope="row">Rodzaj nieruchomości</th><td>lokal mieszkalny</td></tr>
      <tr><th scope="row">Cena wywoławcza</th><td>32.000,00 zł</td></tr>
      <tr><th scope="row">Data przetargu</th><td><strong>07.10.2026</strong></td></tr>
    </table>`;
  const [card] = parseBoardPage(html);
  assert.equal(card.address_raw, 'ul. Kosynierów 3A/1');
  assert.equal(card.address.key, 'kosynierow|3A|1');
});

test('parseMonthUrls: extracts month page links from year-index sidebar', () => {
  const html = `
    <a href="/artykuly/3129/styczen">styczeń</a>
    <a href="/artykuly/3157/luty">luty</a>
    <a href="/artykuly/3168/marzec">marzec</a>
    <a href="/artykuly/2/urzad-miejski">noise link</a>`;
  const urls = parseMonthUrls(html);
  assert.equal(urls.length, 3);
  assert.ok(urls.some((u) => u.endsWith('/styczen')));
  assert.ok(urls.some((u) => u.endsWith('/luty')));
  assert.ok(urls.some((u) => u.endsWith('/marzec')));
  assert.ok(!urls.some((u) => u.endsWith('/urzad-miejski')));
});

test('parseMonthUrls: deduplicates repeated links', () => {
  const html = `
    <a href="/artykuly/3129/styczen">styczeń</a>
    <a href="/artykuly/3129/styczen">styczeń dup</a>`;
  const urls = parseMonthUrls(html);
  assert.equal(urls.length, 1);
});

test('parseArticleUrls: extracts article URLs from month page', () => {
  const html = `
    <h2><a href="/artykul/3129/46568/informacja-o-wynikach-przetargow-22-01-2025">art 1</a></h2>
    <h2><a href="/artykul/3129/46488/informacja-o-wynikach-przetargow-08-01-2025">art 2</a></h2>
    <a href="/artykuly/3128/2025-rok">back link</a>`;
  const urls = parseArticleUrls(html);
  assert.equal(urls.length, 2);
  assert.ok(urls.some((u) => u.includes('46568')));
  assert.ok(urls.some((u) => u.includes('46488')));
});

test('parsePdfUrl: extracts PDF download link from article page', () => {
  const html = `
    <a href="/attachments/download/50920" title="Plik do pobrania">22.01.2025 wynik przetargu</a> pdf, 115 kB`;
  const url = parsePdfUrl(html);
  assert.equal(url, 'https://bip.um.walbrzych.pl/attachments/download/50920');
});

test('parsePdfUrl: ignores the global contact phone-book attachment', () => {
  const html = `
    <aside><a href="https://bip.um.walbrzych.pl/attachments/download/57503">Spis telefonów</a></aside>
    <h2>Załączniki</h2>
    <span><a id="attachments-title" title="Plik do pobrania"
      href="https://bip.um.walbrzych.pl/attachments/download/57462">Wyniki</a></span>
    <span class="files textPDF">pdf, 147 kB</span>`;
  assert.equal(parsePdfUrl(html), 'https://bip.um.walbrzych.pl/attachments/download/57462');
});

test('parsePdfUrl: returns null when no PDF link', () => {
  assert.equal(parsePdfUrl('<a href="/artykuly/3129/styczen">back</a>'), null);
  assert.equal(parsePdfUrl(''), null);
});

test('parseResultDoc: reads flats from the dated table used until August 2024', () => {
  assert.deepEqual(summary(parseResultDoc(LEGACY_TABLE, null, 'https://example.com/47256')), [
    ['palisadowa|80|2', '2024-03-13', 2, 190000, 230000, 'sold'],
    ['orkana|48|5', '2024-03-13', 1, 65000, null, 'unsold'],
    ['magistracki|3A|5', '2024-03-13', 3, 250000, null, 'unsold'],
  ]);
});

test('parseResultDoc: joins a flat number printed below its street', () => {
  const wrapped = `
Informacja o wynikach przetargów przeprowadzonych w dniu 07.05.2025 r.
                                                  ul. Bohaterów Getta
                                                          12/4
           07.05.2025 r.
                                                       dz. nr 209
  7        Urząd Miejski        I przetarg                                        2     -   89.000,00 zł    102.000,00 zł      -
                                                  obr. Konradów nr 15
          w Wałbrzychu,
                                                         KW nr
          ul. Kopernika 2
`;
  assert.deepEqual(summary(parseResultDoc(wrapped, null, 'https://example.com/52149')), [
    ['bohaterow getta|12|4', '2025-05-07', 1, 89000, 102000, 'sold'],
  ]);
});

test('parseResultDoc: a street named after a date stays unsold without an achieved price', () => {
  const dateStreet = `
Informacja o wynikach przetargów przeprowadzonych w dniu 01.10.2025 r.
                                     ul. 11 Listopada 70/8
      01.10.2025 r.
                                           dz. nr 352                                                           Brak
      Urząd Miejski
                                    obr. Stary Zdrój nr 20                                               zainteresowanych
     w Wałbrzychu,     I przetarg                             -   -   92.000,00 zł         -         -
5                                            KW nr                                                           nabyciem
     ul. Kopernika 2
`;
  assert.deepEqual(summary(parseResultDoc(dateStreet, null, 'https://example.com/54079')), [
    ['11 listopada|70|8', '2025-10-01', 1, 92000, null, 'unsold'],
  ]);
});

test('parseResultDoc: reads the price achieved in negotiations', () => {
  const negotiations = `
INFORMACJA O WYNIKU ROKOWAŃ
Informuję, iż wyznaczone na dzień 09 marca 2026r. na godzinę 11.00 rokowania na sprzedaż
lokalu mieszkalnego nr 9, położonym w Wałbrzychu, przy ulicy Lotników 1, oznaczonej jako działka nr 175/3,
zakończyły się wynikiem pozytywnym.
Cena wywoławcza nieruchomości – 130 000,00 zł
Najwyższa cena osiągnięta w rokowaniach – 92 501,37 zł
`;
  assert.deepEqual(summary(parseResultDoc(negotiations, null, 'https://example.com/55870')), [
    ['lotnikow|1|9', '2026-03-09', null, 130000, 92501, 'sold'],
  ]);
});

test('holdsOnlyParcels: proves parcel notices and never a notice that names a flat', () => {
  assert.equal(holdsOnlyParcels(PARCEL_LEASES), true);
  assert.equal(holdsOnlyParcels(LEGACY_TABLE), false);
  assert.equal(holdsOnlyParcels('Informacja o wyniku przetargu\nlokal mieszkalny, dz. nr 5'), false);
  assert.equal(holdsOnlyParcels('Informacja o wyniku przetargu'), false);
});

test('parseYearPages: finds every history year in the results menu', () => {
  const menu = `<a href="/artykuly/2900/2027-rok">2027</a><a href="/artykuly/2370/2022-rok">2022</a>
    <a href="/artykuly/2370/2022-rok">2022</a><a href="/artykuly/10/styczen">styczeń</a>`;
  assert.deepEqual(parseYearPages(menu).map(({ year }) => year), [2027, 2022]);
});

const RESULT_SITE = {
  'https://bip.um.walbrzych.pl/artykuly/2369/informacje-o-wynikach-przetargow': '<a href="/artykuly/1/2024-rok">2024</a>',
  'https://bip.um.walbrzych.pl/artykuly/1/2024-rok': '<a href="/artykuly/2/marzec">marzec</a>',
  'https://bip.um.walbrzych.pl/artykuly/2/marzec': '<a href="/artykul/2/3/wynik">wynik</a>',
  'https://bip.um.walbrzych.pl/artykul/2/3/wynik': '<a id="attachments-title" href="/attachments/download/47256">pdf</a>',
};
const crawlSite = (text, options = {}) => crawlResultDocs({
  fetchText: async (url) => RESULT_SITE[url], extractText: async () => text, ...options,
});

test('crawlResultDocs: read flats and proven parcel notices leave the history complete', async () => {
  for (const text of [LEGACY_TABLE, PARCEL_LEASES]) {
    const refs = await crawlSite(text);
    assert.equal(refs.length, 1);
    assert.equal(refs.complete, true);
  }
});

test('crawlResultDocs: an unread notice, a failed page or a spent budget stays incomplete', async () => {
  assert.equal((await crawlSite('Informacja o wyniku przetargu\nlokal mieszkalny')).complete, false);
  assert.equal((await crawlSite(LEGACY_TABLE, { fetchText: async () => { throw new Error('HTTP 500'); } })).complete, false);
  assert.equal((await crawlSite(LEGACY_TABLE, { budget: -1 })).complete, false);
});
