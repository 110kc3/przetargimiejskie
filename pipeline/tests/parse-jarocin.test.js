import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLand } from '../src/core/build-land.js';
import { crawlActive, crawlResultDocs, extractNoticeUrl, readNotices, selectNotices } from '../src/cities/jarocin/crawl.js';

import {
  parsePLN,
  parseArea,
  parseDateText,
  roundFromText,
  isCancellation,
  parseAnnouncement,
  parseAnnouncementLots,
  parseResultDoc,
  isBuiltPropertyWithoutNumber,
} from '../src/cities/jarocin/parse.js';

const STAWNA = readFileSync(new URL('./fixtures/remediation/jarocin-witaszyce-stawna.txt', import.meta.url), 'utf8');
const STAWNA_URL = 'https://bip2.wokiss.pl/jarocin/zasoby/files/przetargi-sprzedaz/og%C5%82oszenie-1-przetarg-witaszyce-ul.-stawna.pdf';

test('the bounded live crawler publishes both current land lots and signals partial history', async () => {
  const loadRecords = async () => [{ type: 'announce', text: STAWNA, title: '', pdfUrl: STAWNA_URL }];
  const result = await crawlActive({ loadRecords, todayIso: '2026-10-20' });
  assert.equal(result.listings.length, 2);
  assert.ok(result.listings.every(r => r.kind === 'grunt' && r.address === null));
  assert.equal(result.land_complete, false);
  assert.equal((await crawlActive({ loadRecords, todayIso: '2026-12-03' })).listings.length, 0);
});

test('bounded/failed discovery and unparsed result documents remain incomplete', async () => {
  for (const complete of [false, true]) {
    const records = [{ type: 'result', text: RESULT_SOLD_TEXT, title: '', pdfUrl: 'https://example.com/result.pdf' }];
    records.complete = complete;
    const refs = await crawlResultDocs({ loadRecords: async () => records });
    assert.equal(refs.complete, complete);
    assert.equal(refs.length, 1);
    assert.equal(refs[0].pdf_url, records[0].pdfUrl);
  }
  const records = [{ type: 'result', text: 'Nieobsługiwany dokument', title: '', pdfUrl: 'https://example.com/unsupported.pdf' }];
  records.complete = true;
  assert.equal((await crawlResultDocs({ loadRecords: async () => records })).complete, false);
  assert.equal((await crawlResultDocs({ loadRecords: async () => [] })).complete, false);
});

test('Witaszyce Stawna land groups keep their own parcels, area and total price', () => {
  const records = parseAnnouncementLots(STAWNA, 'Ogłoszenie pierwszego przetargu', STAWNA_URL);
  assert.equal(records.length, 2);
  assert.deepEqual(records.map(r => [r.dzialka_nr, r.area_m2, r.starting_price_pln]), [
    ['236/2, 237/3, 237/4', 2671, 372740], ['238/2, 239/1, 239/2', 1051, 146765],
  ]);
  for (const r of records) {
    assert.equal(r.kind, 'grunt');
    assert.equal(r.address, null);
    assert.equal(r.obreb, 'Witaszyce');
    assert.equal(r.auction_date, '2026-12-02');
    assert.equal(r.round, 1);
    assert.equal(r.detail_url, STAWNA_URL);
  }
  const { plots } = buildLand(records, 'jarocin');
  assert.equal(plots.length, 2);
  assert.deepEqual(plots.map(p => p.parcels.length), [3, 3]);
});

test('inconsistent parcel membership, deposits or prices cannot create a partial table sale', () => {
  for (const changed of [
    STAWNA.replace('74.548,00 zł', '74.549,00 zł'),
    STAWNA.replace('238/2, 239/1, 239/2', '238/2, 239/1, 999/2'),
    STAWNA.replace('238/2, 239/1, 239/2', '236/2, 239/1, 239/2'),
    STAWNA.replace('236/2, 237/3, 237/4', '236/2, 237/3, 237/4, 236/2'),
    STAWNA.replace('0,0256', '0,0000'),
    STAWNA.replace('372.740,00 zł', ''),
  ]) assert.deepEqual(parseAnnouncementLots(changed, '', STAWNA_URL), []);
});

test('a street name before a table must not consume its parcel as a flat address', () => {
  const record = parseAnnouncement('lokal mieszkalny przy ul. Stawnej\nLp. Numer Pow. Klasy Cena\n236/2 0,0256 Dr', '', STAWNA_URL);
  assert.equal(record.address, null);
});


const FLAT_ANN_TITLE =
  'Ogłoszenie trzeciego przetargu nieograniczonego na sprzedaż nieruchomości lokalowej położonej w Jarocinie Os. Konstytucji 3 Maja 20/17';

const FLAT_ANN_TEXT = `                                                 OGŁOSZENIE O PRZETARGU

Burmistrz Jarocina działając na podstawie art. 30 ust. 2 pkt 2 i 3 ustawy z dnia 8 marca 1990 r. o samorządzie gminnym
oraz w wykonaniu Uchwały Nr LVI/513/2021 Rady Miejskiej w Jarocinie z dnia 5 grudnia 2021 r. w sprawie wyrażenia
zgody na zbycie lokalu mieszkalnego nr 17 w budynku położonym w Jarocinie Os. Konstytucji 3 Maja

                                     OGŁASZA TRZECI PRZETARG USTNY NIEOGRANICZONY
                     na sprzedaż nieruchomości lokalowej położonej w Jarocinie Os. Konstytucji 3 Maja 20/17

                                                                                           Cena
                                                                                           320.800,00 zł brutto

         Położenie            Jarocin, Os. Konstytucji 3 Maja 20 lokal mieszkalny nr 17

                              Powierzchnia lokalu 68,30 m²

Przetarg odbędzie się dnia 8 maja 2025 r. o godz. 11:00 w Urzędzie Miejskim w Jarocinie`;

const RESULT_SOLD_TITLE =
  'Informacja o wyniku przetargu na sprzedaż nieruchomości położonej w Jarocinie przy ul. Stanisława Mikołajczyka';
const RESULT_SOLD_TEXT = `                                              INFORMACJA O WYNIKU PRZETARGU

                                               Burmistrz Jarocina informuje, że:

w dniu 20.03.2025 r. o godz. 11:00 w Urzędzie Miejskim w Jarocinie pok. 47 przeprowadzony
został pierwszy przetarg ustny ograniczony na sprzedaż nieruchomości położonej
w Jarocinie przy ul. Stanisława Mikołajczyka, oznaczonej w ewidencji gruntów jako działka
nr 592/42 o pow. 0,0188 ha, zapisanej w KZ1J/00025766/5 na rzecz Gminy Jarocin.

                                     Cena wywoławcza nieruchomości w przetargu
                                     wynosiła 23.000,00 zł netto + 23% podatku VAT

              W przetargu uzyskano cenę w wysokości 23.230,00 zł netto + 23% podatku VAT

          Nabywcą nieruchomości wyłonionym w przetargu zostali Państwo Michał i Milena
                  Wróbel, zam. ul. Kazimierza Jagiellończyka 10, 63-200 Jarocin.

Jarocin, dnia 28.03.2025 r.`;

const RESULT_UNSOLD_TITLE =
  'Informacja o wyniku przetargu na sprzedaż nieruchomości położonej w Witaszycach przy ul. Słonecznej';
const RESULT_UNSOLD_TEXT = `                                        INFORMACJA O WYNIKU PRZETARGU

                                        Burmistrz Jarocina informuje, że:

w dniu 29.05.2025 r. o godz. 11:00 w Urzędzie Miejskim w Jarocinie pok. 47 przeprowadzony
został pierwszy przetarg ustny nieograniczony na sprzedaż nieruchomości położonej
w Witaszycach przy ul. Słonecznej, oznaczonej w ewidencji gruntów jako działka nr 1267/7
o pow. 0,2000 ha, zapisanej w KZ1J/00034169/6.

                          Cena wywoławcza nieruchomości w przetargu wynosiła:

                             251.300,00 zł + 23 % podatku od towarów i usług VAT

w wyznaczonym terminie wpłynęło jedno wadium, jednakże w związku z niewstawieniem się
oferenta na przetargu, przetarg na w/w nieruchomość zakończył się wynikiem negatywnym.

Jarocin, dnia 06.06.2025 r.`;


test('parsePLN: dot-thousands + comma-grosze, space-thousands, million, junk', () => {
  assert.equal(parsePLN('320.800,00'), 320800);
  assert.equal(parsePLN('23.000,00'), 23000);
  assert.equal(parsePLN('2.323.300,00'), 2323300);
  assert.equal(parsePLN('251 300,00'), 251300);
  assert.equal(parsePLN('brak'), null);
});

test('parseArea: comma/dot decimals', () => {
  assert.equal(parseArea('68,30'), 68.3);
  assert.equal(parseArea('0,0188'), 0.0188);
  assert.equal(parseArea('0.2000'), 0.2);
});

test('parseDateText: Polish word-month AND numeric forms', () => {
  assert.equal(parseDateText('8 maja 2025 r.'), '2025-05-08');
  assert.equal(parseDateText('27 sierpnia 2025 r.'), '2025-08-27');
  assert.equal(parseDateText('w dniu 20.03.2025 r.'), '2025-03-20');
  assert.equal(parseDateText('29.05.2025'), '2025-05-29');
  assert.equal(parseDateText('brak daty'), null);
});

test('roundFromText: Polish ORDINAL words (dominant) and Roman fallback', () => {
  assert.equal(roundFromText('OGŁASZA TRZECI PRZETARG USTNY NIEOGRANICZONY'), 3);
  assert.equal(roundFromText('przeprowadzony został pierwszy przetarg ustny'), 1);
  assert.equal(roundFromText('Ogłoszenie o drugim przetargu ustnym'), 2);
  assert.equal(roundFromText('o wyniku czwartego przetargu'), 4);
  assert.equal(roundFromText('Informacja o wyniku I przetargu ustnego'), 1);
  assert.equal(roundFromText('Informacja o wyniku III przetargu'), 3);
  assert.equal(roundFromText('sprzedaż gruntów i nieruchomości gminnych'), null);
});

test('isCancellation: only an "odwołanie" notice is a cancellation', () => {
  assert.equal(isCancellation('Informacja o odwołaniu trzeciego przetargu ustnego nieograniczonego'), true);
  assert.equal(isCancellation(FLAT_ANN_TITLE), false);
  assert.equal(isCancellation(RESULT_SOLD_TITLE), false);
});


test('parseAnnouncement: flat Os. Konstytucji 3 Maja 20/17 — mieszkalny from BODY, round III (word), bare "zł brutto" price, "Powierzchnia lokalu" area, word-month date', () => {
  const r = parseAnnouncement(FLAT_ANN_TEXT, FLAT_ANN_TITLE, 'https://bip2.wokiss.pl/jarocin/zasoby/przetargi/ogloszenie-przetarg-lokal-konstytucji-17.03.2025.pdf');
  assert.equal(r.kind, 'mieszkalny');
  assert.equal(r.address.street, 'Konstytucji 3 Maja');
  assert.equal(r.address.building, '20');
  assert.equal(r.address.apt, '17');
  assert.equal(r.address.key, 'konstytucji 3 maja|20|17');
  assert.equal(r.area_m2, 68.3);
  assert.equal(r.starting_price_pln, 320800);
  assert.equal(r.auction_date, '2025-05-08');
  assert.equal(r.round, 3);
  assert.equal(r.dzialka_nr, null);
});


test('parseResultDoc: SOLD land result (ul. St. Mikołajczyka dz. 592/42) — grunt/parcel-keyed, round I (word), cena wywoławcza + achieved price, numeric date, obręb de-inflected Jarocinie→Jarocin', () => {
  const [r] = parseResultDoc(RESULT_SOLD_TEXT, null, 'https://bip2.wokiss.pl/jarocin/zasoby/przetargi/wynik-przetargu-dz.-592-42-jarocin.pdf');
  assert.equal(r.kind, 'grunt');
  assert.equal(r.address, null);
  assert.equal(r.dzialka_nr, '592/42');
  assert.equal(r.obreb, 'Jarocin');
  assert.equal(r.area_m2, 188);
  assert.equal(r.starting_price_pln, 23000);
  assert.equal(r.final_price_pln, 23230);
  assert.equal(r.outcome, 'sold');
  assert.equal(r.unsold_reason, null);
  assert.equal(r.round, 1);
  assert.equal(r.auction_date, '2025-03-20');
  assert.equal(r.source_pdf, 'https://bip2.wokiss.pl/jarocin/zasoby/przetargi/wynik-przetargu-dz.-592-42-jarocin.pdf');
});

test('parseResultDoc: UNSOLD land result (Witaszyce dz. 1267/7) — "wynikiem negatywnym" → unsold, NO fabricated hammer price, obręb Witaszycach→Witaszyce', () => {
  const [r] = parseResultDoc(RESULT_UNSOLD_TEXT, null, 'https://x/unsold.pdf');
  assert.equal(r.kind, 'grunt');
  assert.equal(r.dzialka_nr, '1267/7');
  assert.equal(r.obreb, 'Witaszyce');
  assert.equal(r.area_m2, 2000);
  assert.equal(r.starting_price_pln, 251300);
  assert.equal(r.final_price_pln, null);
  assert.equal(r.outcome, 'unsold');
  assert.equal(r.unsold_reason, 'brak uczestników');
  assert.equal(r.round, 1);
  assert.equal(r.auction_date, '2025-05-29');
});

test('parseResultDoc: fallbackDate is used only when the body states no auction date', () => {
  const noDate = RESULT_SOLD_TEXT.replace(/w dniu 20\.03\.2025 r\./, 'w wyznaczonym dniu');
  const [r] = parseResultDoc(noDate, '2025-03-20', 'https://x/x.pdf');
  assert.equal(r.auction_date, '2025-03-20');
});

test('parseResultDoc: defensive gates — empty/null input, a non-result document, and a cancellation notice all return []', () => {
  assert.deepEqual(parseResultDoc('', null, 'x'), []);
  assert.deepEqual(parseResultDoc(null, null, 'x'), []);
  assert.deepEqual(parseResultDoc('Ogłoszenie o pierwszym przetargu ustnym nieograniczonym na sprzedaż', null, 'x'), []);
  assert.deepEqual(
    parseResultDoc('Informacja o odwołaniu przetargu. Burmistrz Jarocina odwołuje przetarg ogłoszony na sprzedaż nieruchomości. wynikiem negatywnym', null, 'x'),
    [],
  );
});

const LOTS_RESULT = `INFORMACJA O WYNIKU PRZETARGU
w dniu 18.04.2024 r. o godz. 11:00 w Urzędzie Miejskim przeprowadzony został trzeci przetarg ustny nieograniczony
na sprzedaż nieruchomości niezabudowanej położonej w Golinie przy ul. Stefanowskiej, oznaczonej w ewidencji gruntów jako działki:
- 141/3 o pow. 0,0649 ha,
- 141/4 o pow. 0,0799 ha,
- 141/5 o pow. 0,0166 ha,
zapisane w księdze wieczystej.
Cena wywoławcza nieruchomości w przetargu wynosiła:
- działka nr 141/3 wraz z ½ udziału w działce nr 141/5 – 59.000,00 zł + 23% podatku VAT,
- działka nr 141/4 – 64.000,00 zł + 23% podatku VAT,
1. Do przetargu działki nr 141/3 wraz z ½ udziału w działce 141/5 został dopuszczony 1 oferent.
W przetargu uzyskano cenę w wysokości 59.590,00 zł + 23% podatku VAT
2. Do przetargu działki nr 141/4 został dopuszczony 1 oferent.
W przetargu uzyskano cenę w wysokości 64.640,00 zł + 23% podatku VAT`;

test('every plot of a multi-lot result keeps its own area, start and achieved price', () => {
  assert.deepEqual(parseResultDoc(LOTS_RESULT, null, 'u').map((row) => (
    [row.dzialka_nr, row.obreb, row.area_m2, row.round, row.starting_price_pln, row.final_price_pln, row.outcome])), [
    ['141/3', 'Golina', 649, 3, 59000, 59590, 'sold'],
    ['141/4', 'Golina', 799, 3, 64000, 64640, 'sold'],
  ]);
});

test('the auction date is the date of the auction, not the deposit deadline', () => {
  const announcement = `OGŁASZA DRUGI PRZETARG USTNY NIEOGRANICZONY na sprzedaż nieruchomości położonej w Jarocinie
obręb Jarocin, oznaczona w ewidencji gruntów jako działka 314/2 (użytek RIVa – 0,0362 ha, identyfikator:
300602_4.0003.AR_40.314/2) POWIERZCHNIA NIERUCHOMOŚCI: 2,4921 ha
Cena nieruchomości wynosi: 5.700.000,00 zł + 23 % podatku
Wpłata wadium najpóźniej w terminie do 22 października 2026 r.
Przetarg odbędzie się w siedzibie Urzędu Miejskiego w Jarocinie, Al. Niepodległości 10, 63-200 Jarocin, pokój 47
28 października 2026 r. o godzinie 12:00`;
  const [lot] = parseAnnouncementLots(announcement, '', 'u');
  assert.deepEqual([lot.auction_date, lot.dzialka_nr, lot.area_m2, lot.starting_price_pln, lot.round], ['2026-10-28', '314/2', 24921, 5700000, 2]);
});

test('a built property without a house number is read but is not published as a flat', () => {
  const house = `INFORMACJA O WYNIKU PRZETARGU w dniu 24.08.2023 r. przeprowadzony został drugi przetarg ustny nieograniczony
na sprzedaż nieruchomości zabudowanej położonej w Siedleminie przy ul. Głównej, oznaczonej jako działka nr 264/12 o pow. 0,1131 ha.
Cena wywoławcza nieruchomości w przetargu wynosiła: 215.000,00 zł. Przetarg zakończył się wynikiem negatywnym.`;
  assert.deepEqual(parseResultDoc(house, null, 'u'), []);
  assert.equal(isBuiltPropertyWithoutNumber(house), true);
  assert.equal(isBuiltPropertyWithoutNumber('INFORMACJA O WYNIKU PRZETARGU nieczytelny skan'), false);
});

test('Word attachments are notices too and every result is kept beside many announcements', () => {
  assert.equal(extractNoticeUrl('<a href="zasoby/636-19-wynik.docx">'), 'https://bip2.wokiss.pl/jarocin/zasoby/636-19-wynik.docx');
  const notices = [...Array(250)].map((_, index) => ({ pid: index + 100, type: index < 150 ? 'result' : 'announce' }));
  const { selected, resultsCapped } = selectNotices(notices);
  assert.equal(selected.filter((notice) => notice.type === 'result').length, 150);
  assert.equal(selected.filter((notice) => notice.type === 'announce').length, 60);
  assert.equal(resultsCapped, false);
  assert.equal(selectNotices([...Array(201)].map((_, pid) => ({ pid, type: 'result' }))).resultsCapped, true);
});

test('only an unread result notice makes the result history incomplete', async () => {
  const read = (failingPid) => readNotices([{ pid: 1, type: 'result', url: '1' }, { pid: 2, type: 'announce', url: '2' }], {
    fetchText: async (url) => (url === String(failingPid) ? '' : '<a href="notice.pdf">'), extractText: async () => 'text',
  });
  assert.deepEqual([(await read(0)).length, (await read(0)).complete], [2, true]);
  assert.deepEqual([(await read(2)).length, (await read(2)).complete], [1, true]);
  assert.deepEqual([(await read(1)).length, (await read(1)).complete], [1, false]);
});
