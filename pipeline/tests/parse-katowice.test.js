import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseAnnouncement, parseAnnouncements, parseLandAnnouncement, parseResultDoc, parseResultPdf } from '../src/cities/katowice/parse.js';

const NEG_PDF = `                                     WYKAZ Z DNIA 27.05.2026 r. DOTYCZĄCY WYNIKÓW PRZETARGÓW NA SPRZEDAŻ NIERUCHOMOŚCI

                                                                                                                      Cena       Ilość osób (ofert) dopuszczonych/
                          Miejsce                                                                        Cena       osiągnięta    niedopuszczonych do przetargu      Imię i Nazwisko (nazwa firmy)
Lp.   Data przetargu                   Rodzaj przetargu              Oznaczenie nieruchomości
                         Przetargu                                                                     wywoławcza   w wyniku                          Niedop.                nowonabywcy
                                                                                                                    przetargu         Dop.
                                                          ul. Skłodowskiej-Curie 21/1
                                                          lokal mieszkalny o pow. użytkowej 64,21 m2
                       Urząd Miasta
                         Katowice          ustny                                                                                                                         Przetarg zakończony
1      19.05.2026                                         dz. nr 127/13 o pow. 673 m2,                 850 000 zł     ------            1                 0
                       ul. Młyńska 4   nieograniczony     km. 28,
                                                                                                                                                                        wynikiem negatywnym
                           s. 4-5                         obręb: Śródmieście – Załęże
                                                          wł. Miasto Katowice i inne osoby
                                                          ul. Staromiejska 15/8
                                                          lokal mieszkalny o pow. użytkowej 27,28 m2
                       Urząd Miasta
                         Katowice          ustny                                                                                                                         Przetarg zakończony
2      19.05.2026                                         dz. nr 139/2 o pow. 347 m2,                  160 000 zł     ------            2                 0
                                                                                                                                                                        wynikiem negatywnym
                       ul. Młyńska 4   nieograniczony     k.m. 40,
                           s. 4-5                         obręb: Bogucice - Zawodzie
                                                          wł. Miasto Katowice i inne osoby
`;

const POS_PDF = `                                     WYKAZ Z DNIA 20.02.2026 r. DOTYCZĄCY WYNIKÓW PRZETARGÓW NA SPRZEDAŻ NIERUCHOMOŚCI

                                                          ul. Grzyśki 1/7
                                                          lokal mieszkalny o pow. użytkowej 48,30 m2
                       Urząd Miasta
                         Katowice          ustny
1      17.02.2026                                         dz. nr 12/3 o pow. 410 m2,                   280 000 zł    286 000 zł         3                 0              Jan Kowalski
                       ul. Młyńska 4   nieograniczony     km. 11, obręb Ligota
`;

test('negative wykaz rows → outcome unsold, final price null', () => {
  const recs = parseResultDoc(NEG_PDF, null, 'https://example/neg.pdf');
  assert.equal(recs.length, 2);
  for (const r of recs) {
    assert.equal(r.outcome, 'unsold');
    assert.equal(r.unsold_reason, 'unknown');
    assert.equal(r.final_price_pln, null);
    assert.equal(r.auction_date, '2026-05-19');
    assert.equal(r.kind, 'mieszkalny');
  }
  assert.equal(recs[0].address.key, 'sklodowskiej curie|21|1');
  assert.equal(recs[0].starting_price_pln, 850000);
  assert.equal(recs[1].address.key, 'staromiejska|15|8');
  assert.equal(recs[1].starting_price_pln, 160000);
});

test('prices with grosze and dotted thousands parse (June 2026 fix)', () => {
  const pdf = `                                     WYKAZ Z DNIA 10.03.2026 r. DOTYCZĄCY WYNIKÓW PRZETARGÓW NA SPRZEDAŻ NIERUCHOMOŚCI

                                                          ul. Polna 5/3
                                                          lokal mieszkalny o pow. użytkowej 41,20 m2
                       Urząd Miasta
                         Katowice          ustny
1      03.03.2026                                         dz. nr 7/1 o pow. 300 m2,                150 000,00 zł    152.000,00 zł       2                 0              Anna Nowak
                       ul. Młyńska 4   nieograniczony     km. 9, obręb Śródmieście
`;
  const recs = parseResultPdf(pdf, null, 'https://example/grosze.pdf');
  assert.equal(recs.length, 1);
  assert.equal(recs[0].starting_price_pln, 150000);
  assert.equal(recs[0].final_price_pln, 152000);
  assert.equal(recs[0].outcome, 'sold');
});

test('positive wykaz row still parses as sold with both prices', () => {
  const recs = parseResultPdf(POS_PDF, null, 'https://example/pos.pdf');
  assert.equal(recs.length, 1);
  assert.equal(recs[0].outcome, 'sold');
  assert.equal(recs[0].unsold_reason, null);
  assert.equal(recs[0].address.key, 'grzyski|1|7');
  assert.equal(recs[0].starting_price_pln, 280000);
  assert.equal(recs[0].final_price_pln, 286000);
});

const YEARLY_BLEED_PDF = `Wykaz nieruchomości sprzedanych w roku 2025

1   07.04.2025r.  lokal mieszkalny  ul. Oddziałów Młodzieży   II ustny nieograniczony   86 000,00 zł   95 000,00 zł
2   12.05.2025r.  lokal mieszkalny  ul. Gliwicka 12/3   28,5 m2   100 000,00 zł   120 000,00 zł
`;

test('yearly summary: column-bleed street ("… II ustny …") is rejected, clean row still parses', () => {
  const recs = parseResultDoc(YEARLY_BLEED_PDF, null, 'sample://yearly-bleed');
  assert.ok(
    !recs.some((r) => /ustny|przetarg/i.test(r.address_raw || '')),
    'no record may carry auction-type words in its address',
  );
  const ok = recs.find((r) => r.address_raw === 'Gliwicka 12/3');
  assert.ok(ok, 'clean Gliwicka 12/3 row missing');
  assert.equal(ok.outcome, 'sold');
  assert.equal(ok.starting_price_pln, 100000);
  assert.equal(ok.final_price_pln, 120000);
});

const GLUED_PRICE_PDF = `WYKAZ Z DNIA 05.02.2026 r. DOTYCZĄCY WYNIKÓW PRZETARGÓW NA SPRZEDAŻ NIERUCHOMOŚCI

                                                      ul. Widok 37/3
                   Urząd Miasta                       lokal mieszkalny o pow. 26,26 m2
                     Katowice           ustny         dz. nr 18/16 i 177/10
3     03.02.2026                                                                                         180 000      221 400 zł          7                 0                     Jan Nowak
                   ul. Młyńska 4   nieograniczony     o łącznej pow. 12 570 m2,
`;

test('glued start+achieved prices are split; terse "o pow." area parsed (Widok 37/3)', () => {
  const recs = parseResultPdf(GLUED_PRICE_PDF, null, 'sample://glued');
  assert.equal(recs.length, 1);
  const r = recs[0];
  assert.equal(r.address_raw, 'Widok 37/3');
  assert.equal(r.starting_price_pln, 180000);
  assert.equal(r.final_price_pln, 221400);
  assert.equal(r.outcome, 'sold');
  assert.equal(r.area_m2, 26.26, 'flat area, not the 12 570 m² parcel');
});

const YEARLY_ZABUDOWANA_PDF = `Wykaz nieruchomości sprzedanych w roku 2023

32   20.03.2023r.  I ustny  lokal mieszkalny  ul. Wita Stwosza 1/11   144,07   430 000,00 zł   490 200,00 zł
33   26.06.2023r.  I ustny  nieruchomość zabudowana  ul. Stanisława 7   1080,73   2 500 000,00 zł   4 000 000,00 zł
`;

test('yearly summary: zabudowana row area → land_area_m2, lokal row → area_m2', () => {
  const recs = parseResultDoc(YEARLY_ZABUDOWANA_PDF, null, 'sample://zabudowana');
  const flat = recs.find((r) => r.address_raw === 'Wita Stwosza 1/11');
  assert.ok(flat, 'lokal row missing');
  assert.equal(flat.area_m2, 144.07);
  assert.equal(flat.land_area_m2 ?? null, null);
  const bldg = recs.find((r) => r.address_raw.startsWith('Stanisława'));
  assert.ok(bldg, 'zabudowana row missing');
  assert.equal(bldg.area_m2, null, 'plot total must not be a flat area');
  assert.equal(bldg.land_area_m2, 1080.73);
});

test('announcement: parcel area is skipped, the lokal area wins', () => {
  const html = `<p>Sprzedaż lokalu mieszkalnego nr 57 położonego w budynku przy
    ul. Oswobodzenia 38C, usytuowanego na nieruchomości gruntowej oznaczonej
    jako działka nr 12/3 o powierzchni 800 m². Lokal mieszkalny o powierzchni
    38,40 m² składa się z pokoju i kuchni. Cena wywoławcza: 180 000 zł.
    Przetarg odbędzie się w dniu 10.07.2026 r.</p>`;
  const a = parseAnnouncement(html, 'Pierwszy przetarg … lokalu mieszkalnego przy ul. Oswobodzenia 38C/57', 'doc://x');
  assert.ok(a);
  assert.equal(a.area_m2, 38.4, 'flat area, not the 800 m² parcel');
  assert.equal(a.land_area_m2 ?? null, null);
});

test('announcement: whole-property total → land_area_m2, never area_m2', () => {
  const html = `<p>Sprzedaż nieruchomości zabudowanej budynkiem mieszkalnym przy
    ul. Górnej 4 o powierzchni 1049,48 m². Cena wywoławcza: 2 000 000 zł.</p>`;
  const a = parseAnnouncement(html, 'Pierwszy przetarg … nieruchomości zabudowanej przy ul. Górnej 4', 'doc://y');
  assert.ok(a);
  assert.equal(a.area_m2, null);
  assert.equal(a.land_area_m2, 1049.48);
});


const LAND_HTML = `<p>Prezydent Miasta Katowice ogłasza przetarg ustny nieograniczony na sprzedaż nieruchomości gruntowej o
pow. 1772 m2, położonej przy ul. Solskiego, oznaczonej jako działka nr
1241/36, z karty mapy 19, obręb Górne Lasy Pszczyńskie, stanowiącej
własność Miasta Katowice.</p>
<p>Cena wywoławcza nieruchomości wynosi&#58;&#160; 880 000 zł</p>
<p>Wadium może być wnoszone w pieniądzu do dnia 07.09.2026 r.
Przetarg odbędzie się w dniu 15.09.2026 o godz. 09&#58;40 w sali nr 4-5
w siedzibie Urzędu Miasta Katowice, ul. Młyńska 4.</p>`;

const LAND_TITLE =
  'Przetarg ustny nieograniczony na sprzedaż nieruchomości gruntowej położonej w Katowicach przy ul. Solskiego (dz. 1241/36)';

test('parseLandAnnouncement: extracts dzialka_nr, obreb, area, price, date', () => {
  const r = parseLandAnnouncement(
    LAND_HTML,
    LAND_TITLE,
    'https://bip.katowice.eu/ogloszenia/tablicaogloszen/dokument.aspx?idr=152394&menu=679',
  );
  assert.ok(r, 'expected non-null land record');
  assert.equal(r.kind, 'grunt');
  assert.equal(r.dzialka_nr, '1241/36', 'parcel number');
  assert.ok(
    r.obreb && /G[oó]rne\s+Lasy/i.test(r.obreb),
    `obreb should contain "Górne Lasy", got: ${r.obreb}`,
  );
  assert.equal(r.area_m2, 1772, 'plot area in m²');
  assert.equal(r.starting_price_pln, 880000, 'starting price');
  assert.equal(r.auction_date, '2026-09-15', 'auction date');
  assert.equal(r.round, 1, 'first auction → round 1');
  assert.equal(r.building, null);
  assert.equal(r.address, null);
  assert.ok(r.street, 'street extracted from title');
});

test('parseLandAnnouncement: multi-parcel body, obreb present', () => {
  const html = `<p>przetarg ustny nieograniczony na sprzedaz nieruchomosci gruntowej o
pow. 80 702 m2, polozone] przy ul. Magazynowej, oznaczonej jako dzialki
nr 811/69 i 813/69, z karty mapy 1, obreb Rozdzien, stanowiacej wlasnosc
Miasta Katowice.</p>
<p>Cena wywolawcza nieruchomosci wynosi&#58; 20 000 000 zl</p>
<p>Przetarg odbedzie sie w dniu 16.06.2026 r. o godz. 09&#58;00</p>`;
  const title = 'Przetarg ustny nieograniczony na sprzedaz nieruchomosci gruntowej przy ul. Magazynowej (dz.811/69 i 813/69)';
  const r = parseLandAnnouncement(
    html,
    title,
    'https://bip.katowice.eu/ogloszenia/tablicaogloszen/dokument.aspx?idr=151403&menu=679',
  );
  assert.ok(r, 'expected non-null land record');
  assert.equal(r.kind, 'grunt');
  assert.ok(r.dzialka_nr, 'parcel number present');
  assert.match(r.dzialka_nr, /811\/69/, 'first parcel number captured');
  assert.equal(r.area_m2, 80702);
  assert.equal(r.starting_price_pln, 20000000);
  assert.equal(r.auction_date, '2026-06-16');
});


const MULTI_TITLE =
  'Przetargi ustne nieograniczone na sprzedaż 4 lokali mieszkalnych (ul. Rybnicka 8/8, ul. Broniewskiego 1b/13, ul. Sokolska 52/12 i ul. Grażyńskiego 42/4)';

const MULTI_HTML = `<p>PREZYDENT MIASTA KATOWICE ogłasza przetargi ustne nieograniczone na sprzedaż:</p>
<p>1. lokalu mieszkalnego nr 8 o pow. 28,52 m2, usytuowanego w Katowicach przy
ul. Rybnickiej 8 wraz ze sprzedażą ułamkowej części gruntu w wysokości 0,0484
cz. oznaczonego jako nr 160/1 o pow. 222 m2, karta mapy 58, obręb Bogucice -
Zawodzie, stanowiącej współwłasność Miasta Katowice i innych osób.</p>
<p>Cena wywoławcza wynosi:&#160;<b>380 000,00 zł</b><br>Wysokość wadium wynosi:&#160;<b>38 000,00 zł</b></p>
<p>2. lokalu mieszkalnego nr 13 o pow. 21,35 m2, usytuowanego w Katowicach przy
ul. Broniewskiego 1b wraz ze sprzedażą ułamkowej części gruntu w wysokości
0,0099 cz. oznaczonego jako działki nr 110/21 i 127/1 o łącznej pow. 349 m2,
karta mapy 24, obręb Bogucice - Zawodzie, stanowiącej współwłasność Miasta
Katowice i innych osób.</p>
<p>Cena wywoławcza wynosi:&#160;<b>170 000,00 zł</b><br>Wysokość wadium wynosi:&#160;<b>17 000,00 zł</b></p>
<p>3. lokalu mieszkalnego nr 12 o pow. 52,41 m2, usytuowanego w Katowicach przy
ul. Sokolskiej 52 wraz ze sprzedażą ułamkowej części gruntu w wysokości 0,0935
cz. oznaczonego jako działka nr 25/5 o pow. 194 m2, karta mapy 24, obręb
Bogucice - Zawodzie.</p>
<p>Cena wywoławcza wynosi:&#160;<b>330 000,00 zł</b><br>Wysokość wadium wynosi:&#160;<b>33 000,00 zł</b></p>
<p>4. lokalu mieszkalnego nr 4 o pow. 48,00 m2, usytuowanego w Katowicach przy
ul. Grażyńskiego 42 wraz ze sprzedażą ułamkowej części gruntu w wysokości
0,0100 cz. oznaczonego jako działki nr 25/35, 59/8 i 60/1 o łącznej pow. 174
m2, karta mapy 24, obręb Bogucice - Zawodzie.</p>
<p>Cena wywoławcza wynosi:&#160;<b>320 000,00 zł</b><br>Wysokość wadium wynosi:&#160;<b>32 000,00 zł</b></p>
<p>Sprzedaż lokali następuje za cenę uzyskaną w wyniku przetargów.</p>
<p>Wadium może być wnoszone w pieniądzu <b>do dnia 06.07.2026 r.</b></p>
<p>Przetargi odbędą się <b>w dniu 14.07.2026 r.</b></p>
<p>1. na sprzedaż nieruchomości z poz. 1 <b>o godz. 09:20</b></p>
<p>2. na sprzedaż nieruchomości z poz. 2 <b>o godz. 09:40</b></p>
<p>3. na sprzedaż nieruchomości z poz. 3 <b>o godz. 10:00</b></p>
<p>4. na sprzedaż nieruchomości z poz. 4 <b>o godz. 10:20</b></p>
<p>Oglądanie lokali będzie możliwe w dniach od 11.06.2026 r. do 06.07.2026 r.</p>`;

test('multi-unit announcement (idr=152360): emits one listing per flat', () => {
  const recs = parseAnnouncements(
    MULTI_HTML,
    MULTI_TITLE,
    'https://bip.katowice.eu/ogloszenia/tablicaogloszen/dokument.aspx?idr=152360&menu=679',
  );
  assert.equal(recs.length, 4, 'four flats → four listings');
  const expected = [
    { key: 'rybnicka|8|8', area: 28.52, price: 380000 },
    { key: 'broniewskiego|1B|13', area: 21.35, price: 170000 },
    { key: 'sokolska|52|12', area: 52.41, price: 330000 },
    { key: 'grazynskiego|42|4', area: 48, price: 320000 },
  ];
  expected.forEach((e, i) => {
    assert.equal(recs[i].address.key, e.key, `unit ${i + 1} address key`);
    assert.equal(recs[i].area_m2, e.area, `unit ${i + 1} flat area (not the parcel)`);
    assert.equal(recs[i].land_area_m2 ?? null, null, `unit ${i + 1} has no land_area_m2`);
    assert.equal(recs[i].starting_price_pln, e.price, `unit ${i + 1} starting price`);
    assert.equal(recs[i].kind, 'mieszkalny', `unit ${i + 1} kind`);
    assert.equal(recs[i].auction_date, '2026-07-14', `unit ${i + 1} auction date`);
    assert.equal(recs[i].wadium_deadline, '2026-07-06', `unit ${i + 1} wadium deadline`);
    assert.equal(recs[i].viewing_date, '2026-07-06', `unit ${i + 1} viewing date`);
  });
});

test('single-unit announcement still yields exactly one listing', () => {
  const html = `<p>Sprzedaż lokalu mieszkalnego nr 57 położonego w budynku przy
    ul. Oswobodzenia 38C, usytuowanego na nieruchomości gruntowej oznaczonej
    jako działka nr 12/3 o powierzchni 800 m². Lokal mieszkalny o powierzchni
    38,40 m² składa się z pokoju i kuchni. Cena wywoławcza: 180 000 zł.
    Przetarg odbędzie się w dniu 10.07.2026 r.</p>`;
  const recs = parseAnnouncements(
    html,
    'Pierwszy przetarg … lokalu mieszkalnego przy ul. Oswobodzenia 38C/57',
    'doc://single',
  );
  assert.equal(recs.length, 1, 'single-unit → one listing');
  assert.equal(recs[0].area_m2, 38.4, 'flat area, not the 800 m² parcel');
  assert.equal(recs[0].land_area_m2 ?? null, null);
  assert.equal(recs[0].starting_price_pln, 180000);
  assert.equal(recs[0].address.key, 'oswobodzenia|38C|57');
});

test('single-unit announcement extracts auction_date from singular "odbędzie się"', () => {
  const flatHtml = `<p>Sprzedaż lokalu mieszkalnego nr 5 przy ul. Solskiego 10
    o pow. użytkowej 42,10 m². Cena wywoławcza: 250 000 zł.
    Wadium może być wnoszone w pieniądzu do dnia 07.09.2026 r.
    Przetarg odbędzie się w dniu 15.09.2026 o godz. 09:40 w sali nr 4-5
    w siedzibie Urzędu Miasta Katowice, ul. Młyńska 4.</p>`;
  const flat = parseAnnouncement(
    flatHtml,
    'Pierwszy przetarg … lokalu mieszkalnego przy ul. Solskiego 10/5',
    'doc://singular-flat',
  );
  assert.ok(flat, 'expected a listing');
  assert.equal(flat.auction_date, '2026-09-15', 'singular "odbędzie się" must set auction_date');
  assert.equal(flat.wadium_deadline, '2026-09-07');
  assert.equal(flat.area_m2, 42.1, 'flat usable area');

  const zabHtml = `<p>Sprzedaż nieruchomości zabudowanej budynkiem mieszkalnym
    przy ul. Górnej 4 o powierzchni 1049,48 m². Cena wywoławcza: 2 000 000 zł.
    Przetarg odbędzie się w dniu 12.08.2026 o godz. 10:00.</p>`;
  const zab = parseAnnouncement(
    zabHtml,
    'Pierwszy przetarg … nieruchomości zabudowanej przy ul. Górnej 4',
    'doc://singular-zab',
  );
  assert.ok(zab, 'expected a listing');
  assert.equal(zab.auction_date, '2026-08-12', 'singular form on a zabudowana announcement');
  assert.equal(zab.area_m2, null, 'plot total is not a flat area');
  assert.equal(zab.land_area_m2, 1049.48, 'whole-property total → land_area_m2 (by design)');
});

const UNIT_DIGIT_PDF = `WYKAZ Z DNIA 22.07.2026 r. DOTYCZĄCY WYNIKÓW PRZETARGÓW NA SPRZEDAŻ NIERUCHOMOŚCI

                                                      ul. Broniewskiego 1b/13
                                                      lokal mieszkalny o pow. 21,35 m2
                   Urząd Miasta
                     Katowice           ustny
2     14.07.2026                                      dz. nr 110/21 i 127/1 o łącznej pow. 349 m2   170 000 zł   171 700 zł        2                 0                   Artur Zjawiony
                   ul. Młyńska 4   nieograniczony
                                                      obręb: Bogucice - Zawodzie
`;

test('a preceding "m2" does not donate its digit to the price (Broniewskiego 1b/13)', () => {
  const recs = parseResultPdf(UNIT_DIGIT_PDF, null, 'sample://unit-digit');
  assert.equal(recs.length, 1);
  const r = recs[0];
  assert.equal(r.address_raw, 'Broniewskiego 1b/13');
  assert.equal(r.starting_price_pln, 170000, 'must be 170 000, not 2 170 000 from "m2"');
  assert.equal(r.final_price_pln, 171700);
  assert.equal(r.area_m2, 21.35, 'flat area, not the 349 m² parcel');
  assert.ok(r.starting_price_pln / r.area_m2 < 40000, 'zł/m² must stay inside the sanity band');
});

const flat = (position, number, area, price) => `<p>${position}. lokalu mieszkalnego nr ${number}&#160; o pow. ${area} m2, usytuowanego w Katowicach
  przy ul. Warszawskiej 28 wraz ze sprzedażą ułamkowej części gruntu oznaczonego jako działka nr 194 o pow. 659 m2.
  Cena wywoławcza wynosi: ${price} zł</p>`;
const keysOf = (recs) => recs.map((rec) => [rec.address.key, rec.area_m2, rec.starting_price_pln]);

test('one shared building number in the title: each flat keeps its own number', () => {
  const html = `<p>ogłasza drugie przetargi na sprzedaż:</p>${flat(1, 1, '241,44', '770 000,00')}${flat(2, 2, '125,65', '420 000,00')}${flat(3, 7, '250,72', '700 000,00')}`;
  const title = 'Drugie przetargi ustne nieograniczone na sprzedaż lokali mieszkalnych nr 1,2 i 7 usytuowanych w Katowicach przy ul. Warszawskiej 28';
  assert.deepEqual(keysOf(parseAnnouncements(html, title, 'doc://shared')), [
    ['warszawskiej|28|1', 241.44, 770000], ['warszawskiej|28|2', 125.65, 420000], ['warszawskiej|28|7', 250.72, 700000],
  ]);
});

test('the flat number is read when it stands before the street', () => {
  const keyFor = (title, body = 'o pow. 85,06 m2. Cena wywoławcza wynosi: 200 000,00 zł') =>
    parseAnnouncements(body, title, 'doc://unit')[0].address.key;
  assert.equal(keyFor('Trzeci przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr 9 usytuowanego w Katowicach przy ul. Warszawskiej 28'), 'warszawskiej|28|9');
  assert.equal(keyFor('Przetarg ustny nieograniczony na sprzedaż lokalu niemieszkalnego - użytkowego nr 3 przy ul. Kościuszki 45'), 'kosciuszki|45|3');
  assert.equal(keyFor('Przetarg ustny nieograniczony na sprzedaż lokalu niemieszkalnego położonego w Katowicach przy ul. Mariackiej 26/V.'), 'mariackiej|26|V');
  assert.equal(keyFor('Przetarg na sprzedaż lokalu mieszkalnego przy ul. Widok 37', 'lokalu mieszkalnego nr 3 o pow. 26,26 m2'), 'widok|37|3');
  assert.equal(keyFor('Przetarg na sprzedaż nieruchomości zabudowanej przy ul. Prusa 46', 'budynek, w nim lokal nr 2'), 'prusa|46|');
});

test('two flats joined by "oraz" keep their own streets', () => {
  const html = `<p>1. lokalu mieszkalnego nr 3 o pow. 83,69 m2 przy ul. Panewnickiej 31. Cena wywoławcza wynosi: 520 000,00 zł</p>
    <p>2. lokalu niemieszkalnego nr I o pow. 47,10 m2 przy ul. Jordana 10. Cena wywoławcza wynosi: 440 000,00 zł</p>`;
  const title = 'Przetargi ustne nieograniczone na sprzedaż lokalu mieszkalnego przy ul. Panewnickiej 31/3 oraz lokalu niemieszkalnego przy ul. Jordana 10/I';
  assert.deepEqual(keysOf(parseAnnouncements(html, title, 'doc://oraz')), [['panewnickiej|31|3', 83.69, 520000], ['jordana|10|I', 47.1, 440000]]);
});
