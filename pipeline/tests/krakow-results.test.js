import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crawlAll, harvestNewsIds } from '../src/cities/krakow/crawl.js';
import { parseResultDoc } from '../src/cities/krakow/parse.js';
import { annulledAuction, auctionDate, isLeaseNotice, readResultNotice } from '../src/cities/krakow/results.js';

const notice = (body, { date = '18 listopada 2025 r.', published = '' } = {}) => `<div class="news_short">Informacja dotycząca wyników przetargów
W dniu ${date} w siedzibie Urzędu Miasta Krakowa Rynek Podgórski 1, przeprowadzone zostały przetargi ustne nieograniczone
na sprzedaż nieruchomości stanowiących własność Gminy Miejskiej Kraków ${body}</div><div class="metkaBox">Data publikacji: ${published}</div>`;
const flat = (number, unit, street, price) => `${number}lokalu mieszkalnego Nr ${unit} o powierzchni użytkowej 65,06 m2, położonego w budynku ${street} wraz z udziałem
wynoszącym 53/1000 części w nieruchomości wspólnej oraz nieruchomość gruntowa oznaczona jako działka nr 44 o powierzchni 0,0384 ha położona w obrębie K-4.
Cena wywoławcza wynosiła ${price} zł`;
const NEGATIVE = 'zakończyły się wynikiem negatywnym, gdyż w wyznaczonym terminie nikt nie wpłacił wadium i nie przystąpił do przetargu.';
const sold = (price) => `. W wyniku przeprowadzonego przetargu cena nieruchomości została ustalona na kwotę ${price} zł. Nabywcą lokalu mieszkalnego ustalony został Nabywca, gdyż zaoferował najwyższą cenę. `;
const summary = ({ records }) => records.map((row) => [row.address?.key ?? `${row.obreb}|${row.dzialka_nr}`, row.starting_price_pln, row.final_price_pln, row.outcome]);

test('one closing sentence gives the negative outcome to every lot it names', () => {
  const lots = `${flat('1. ', 19, 'w os. Krakowiaków Nr 44', '529 000,00')}${sold('571 320,00')}
    ${flat('2. ', 8, 'przy ul. Urzędniczej Nr 45', '993 000,00')}, ${flat('3. ', 13, 'przy al. Juliusza Słowackiego 36/ Mazowieckiej 2', '780 000,00')}.`;
  const read = readResultNotice(notice(`${lots} Przetargi na sprzedaż nieruchomości opisanych w pkt 2 i 3 ${NEGATIVE}`), 'u');
  assert.deepEqual(summary(read), [
    ['krakowiakow|44|19', 529000, 571320, 'sold'],
    ['urzedniczej|45|8', 993000, null, 'unsold'],
    ['juliusza slowackiego|36|13', 780000, null, 'unsold'],
  ]);
  assert.equal(read.complete, true);
  const mismatch = readResultNotice(notice(`${lots} Przetargi na sprzedaż nieruchomości opisanych w pkt 3 ${NEGATIVE}`), 'u');
  assert.equal(mismatch.complete, false);
  assert.ok(!summary(mismatch).some(([key]) => key === 'urzedniczej|45|8'));
});

test('dash lists and lots after "Ponadto" are separate lots', () => {
  const read = readResultNotice(notice(`${flat('1. ', 38, 'w os. 2 Pułku Lotniczego Nr 45', '509 000,00')}${sold('722 780,00')}
    Ponadto przeprowadzono przetargi na sprzedaż: - ${flat('', 9, 'przy al. Juliusza Słowackiego Nr 44,46,48', '1 271 000,00')}.
    Przetarg zakończył się wynikiem negatywnym. - ${flat('', 25, 'przy ul. Stefana Batorego Nr 5', '1 225 700,00')}. Przetarg zakończył się wynikiem negatywnym.`), 'u');
  assert.deepEqual(summary(read), [
    ['2 pulku lotniczego|45|38', 509000, 722780, 'sold'],
    ['juliusza slowackiego|44|9', 1271000, null, 'unsold'],
    ['stefana batorego|5|25', 1225700, null, 'unsold'],
  ]);
});

test('a named buyer without a printed price is a sale with an unknown price', () => {
  const [row] = readResultNotice(notice(`${flat('1. ', 33, 'w os. Na Skarpie Nr 63', '601 000,00')}. Nabywcą lokalu ustalono Nabywcę, gdyż zaoferował najwyższą cenę.`), 'u').records;
  assert.deepEqual([row.outcome, row.final_price_pln], ['sold', null]);
});

test('land keeps every parcel, its district letter and the co-owned road note', () => {
  const read = readResultNotice(notice(`1. nieruchomości gruntowej składającej się z działki ewidencyjnej nr 101/9 o powierzchni 0,0945 ha oraz udziału wynoszącego 1/2 części
    we współwłasności działek nr 101/5 o powierzchni 0,0335 ha, położonych w obrębie 38, jednostka ewidencyjna Podgórze przy ul. Podole. Cena wywoławcza nieruchomości wynosiła 723 000,00 zł${sold('1 000 000,00')}
    2. nieruchomości składającej się z działek oznaczonych nr 88/1 o powierzchni 0,0337 ha, objętej KW i 88/3 o powierzchni 0,0132 ha, położonej w obrębie NH47, jednostka ewidencyjna Nowa Huta przy ul. Ptaszyckiego,
    której cena wywoławcza wynosiła 146 370,00 zł brutto. Przetarg zakończył się wynikiem negatywnym.`), 'u');
  assert.deepEqual(summary(read), [['P-38|101/9', 723000, 1000000, 'sold'], ['NH-47|88/1, 88/3', 146370, null, 'unsold']]);
  assert.deepEqual(read.records.map((row) => row.area_m2), [945, 469]);
  assert.ok(read.records[0].notes.some((note) => note.includes('działkach drogowych')));
});

test('cellar units of one building keep separate identities', () => {
  const unit = (label, price, final) => `pierwszy przetarg ustny nieograniczony na sprzedaż lokalu o przeznaczeniu innym niż mieszkalne położonego w budynku w os. Handlowym 8 w Krakowie
    oznaczonego Nr ${label} o powierzchni użytkowej 3,39 m2. Cena wywoławcza nieruchomości wynosiła ${price} zł${sold(final)}`;
  assert.deepEqual(summary(readResultNotice(notice(unit('B-1', '4 827,00', '12 050,00') + unit('B-2', '4 785,00', '12 450,00')), 'u')), [
    ['handlowym|8|B-1', 4827, 12050, 'sold'], ['handlowym|8|B-2', 4785, 12450, 'sold'],
  ]);
});

test('an obviously mistyped start price is not published', () => {
  const [row] = readResultNotice(notice(`${flat('1. ', 3, 'przy ul. Brzozowej Nr 14', '323,00')}${sold('355 300,00')}`), 'u').records;
  assert.deepEqual([row.starting_price_pln, row.final_price_pln], [null, 355300]);
});

test('a January notice with last year typed in its date uses the publication year', () => {
  assert.equal(auctionDate(notice('', { date: '19 stycznia 2020 r.', published: '2021-02-01' })), '2021-01-19');
  assert.equal(auctionDate(notice('', { date: '21 stycznia 2020 r.', published: '2020-01-24' })), '2020-01-21');
  assert.equal(auctionDate(notice('', { date: '17 listopada 2020 r.', published: '2020-12-10' })), '2020-11-17');
});

test('an annulled auction is not a sale', () => {
  const sale = notice(`${flat('1. ', 15, 'przy ul. Augustiańskiej Nr 18', '543 000,00')}${sold('758 600,00')}`, { date: '19 października 2021 r.' });
  const decision = (verdict) => `<div class="news_short">Informacja o sposobie rozstrzygnięcia skargi uczestnika przetargu na czynności związane z przeprowadzeniem
    w dniu 19 października 2021 r. przetargu ustnego nieograniczonego na sprzedaż lokalu mieszkalnego oznaczonego Nr 15 o powierzchni użytkowej 63,99 m2,
    położonego w budynku mieszkalnym przy ul. Augustiańskiej Nr 18. Prezydent ${verdict}</div>`;
  const annulled = [annulledAuction(decision('uznał za zasadną skargę i unieważnił przetarg.'))];
  assert.deepEqual(annulled, [{ key: 'augustianskiej|18|15', auction_date: '2021-10-19' }]);
  assert.equal(annulledAuction(decision('uznał za niezasadną skargę.')), null);
  assert.equal(readResultNotice(decision('uznał za niezasadną skargę.')).complete, true);
  const [voided] = parseResultDoc({ html: sale, annulled }, null, 'u');
  assert.deepEqual([voided.outcome, voided.final_price_pln, voided.unsold_reason], ['unsold', null, 'przetarg unieważniony']);
  assert.equal(parseResultDoc({ html: sale, annulled: [] }, null, 'u')[0].final_price_pln, 758600);
});

test('a lease is read without a record, an unreadable sale is not', () => {
  const lease = '<div class="news_short">INFORMACJA dotycząca wyniku przetargu na oddanie w dzierżawę na czas oznaczony 5 lat części działki nr 173/10</div>';
  assert.equal(isLeaseNotice(lease), true);
  assert.deepEqual([readResultNotice(lease).records.length, readResultNotice(lease).complete], [0, true]);
  assert.equal(readResultNotice(notice(`${flat('1. ', 8, 'przy ul. Urzędniczej Nr 45', '993 000,00')}.`)).complete, false);
  assert.equal(readResultNotice(notice('nieruchomości, cena została ustalona na kwotę 10 000,00 zł')).complete, false);
});

const board = (id, page, rows, next) => `<form action="/?dok_id=${id}&amp;strona=${page}"></form>
  ${rows.map(([news, date]) => `<a href="/?news_id=${news}">x</a><div class="date">${date}</div>`).join('')}
  ${next ? `<a href="/?dok_id=${id}&amp;strona=${next}">dalej</a>` : ''}`;

test('the result archive is read back to its start date, not to a page count', async () => {
  const pages = { 1: board('102899', 1, [[9, '2020-03-01'], [8, '2020-01-24']], 2), 2: board('102899', 2, [[7, '2020-01-03'], [6, '2019-12-20']], 3) };
  const read = (options) => harvestNewsIds(['?dok_id=102899'], { fetchText: async (url) => pages[new URL(url).searchParams.get('strona')], publishedSince: '2020-01-01', ...options });
  const ids = await read();
  assert.deepEqual([[...ids], ids.complete], [['9', '8', '7'], true]);
  assert.equal((await read({ maxPages: 1 })).complete, false);
});

test('an empty current board is complete only when the page says so', async () => {
  const empty = `${board('30630', 1, [])}<div class="kom_row"><h3>Brak aktualnych komunikatów.</h3></div>`;
  assert.equal((await harvestNewsIds(['?dok_id=30630'], { fetchText: async () => empty })).complete, true);
  assert.equal((await harvestNewsIds(['?dok_id=30630'], { fetchText: async () => board('30630', 1, []) })).complete, false);
});

test('the crawl passes annulments to the notice they void', async () => {
  const lease = '<div class="news_short">oddanie w dzierżawę części działki</div>';
  const crawl = await crawlAll({ fetchText: async (url) => {
    const { searchParams } = new URL(url);
    return searchParams.get('news_id') ? lease : board(searchParams.get('dok_id'), 1, [[5, '2026-01-02']]);
  } });
  assert.equal(crawl.resultRefs.complete, true);
  assert.deepEqual(crawl.resultRefs[0].text, { html: lease, annulled: [] });
});
