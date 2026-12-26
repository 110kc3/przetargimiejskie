import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import rudaSlaska from '../src/cities/ruda-slaska/index.js';
import {
  activeFromBipInfoDocuments, crawlBipInfoDocuments, parseBipInfoBoardPage, parseBipInfoResult,
  resultRefsFromBipInfoDocuments, saleBoardsFromIndex,
} from '../src/core/bipinfo-bip.js';
import { retireMisreadLand } from '../src/core/retired-history.js';

const TODAY = '2026-12-23';
const ORIGIN = 'https://rudaslaska.bip.info.pl';
const OPTIONS = { id: 'ruda-slaska', origin: ORIGIN, boardIndex: '20', boards: ['4479', '4478'] };
const fixture = (name) => readFileSync(new URL(`./fixtures/engines/bipinfo-ruda-slaska-${name}`, import.meta.url), 'utf8');

const FLAT_RESULT_TITLE = 'Informacja o wyniku pierwszego ustnego przetargu nieograniczonego na sprzedaż przypadającego Gminie Miastu Ruda Śląska prawa własności udziału wynoszącego 1/3 część w nieruchomości lokalowej stanowiącej lokal mieszkalny nr 6 położony w budynku przy ul. Ryszarda Siekiela 23 w Rudzie Śląskiej (...)';
const LAND_RESULT_TITLE = 'Informacja o wyniku pierwszego przetargu ustnego nieograniczonego na sprzedaż niezabudowanej nieruchomości gruntowej położonej w Rudzie Śląskiej w rejonie ul. Robotniczej i Gołębi';
const LAND_LOTS_TITLE = 'Ogłoszenie o trzecim ustnym przetargu nieograniczonym na sprzedaż niezabudowanych nieruchomości gruntowych stanowiących całość gospodarczą położonych w Rudzie Śląskiej – Bykowina w rejonie ul. Szpaków (...)';
const FLAT_OFFER_TITLE = 'Ogłoszenie o drugim ustnym przetargu nieograniczonym na sprzedaż lokalu mieszkalnego nr 6 położonego w budynku przy ul. Ryszarda Siekiela 23';

const document = (title, extra = {}) => ({
  id: 'x', url: `${ORIGIN}/dokument.php?iddok=1&idmp=4478&r=r`, title, raw_text: title, property_type: 'grunt',
  type: /wynik/i.test(title) ? 'result' : 'announcement', attachments: ['https://example.pl/a.pdf'], ...extra,
});
const active = (documents, { text = '', complete = true } = {}) =>
  activeFromBipInfoDocuments({ documents, complete }, { fetchText: async () => text, today: TODAY });

test('Ruda Śląska adapter initializes with valid configuration', () => {
  assert.equal(rudaSlaska.id, 'ruda-slaska');
  assert.equal(rudaSlaska.teryt, '2472011');
  assert.equal(rudaSlaska.label, 'Ruda Śląska');
  assert.equal(rudaSlaska.voivodeship, 'slaskie');
  assert.equal(typeof rudaSlaska.crawlActive, 'function');
  assert.equal(typeof rudaSlaska.crawlResults, 'function');
});

test('sale boards of the current, next and recent years are found in the property menu', () => {
  const ids = (today) => saleBoardsFromIndex(fixture('board-index.html'), today).map(({ id }) => id).sort();
  assert.deepEqual(ids(TODAY), ['4478', '4479', '4647', '4648']);
  assert.deepEqual(ids('2027-06-01'), ['4647', '4648']);
});

test('expired notices without the row class and links outside the table keep the board complete', () => {
  const page = { origin: ORIGIN, boardId: '4478', page: 1 };
  const html = fixture('board-4478.html');
  const sidebar = '<a href="dokument.php?iddok=999&amp;idmp=4478&amp;r=r">Ostatnio dodane</a>';
  const withExpired = parseBipInfoBoardPage(html.replace('<a class="hilited" href=', '<a href=') + sidebar, page);
  assert.equal(withExpired.recognised, true);
  assert.deepEqual(withExpired.rows, parseBipInfoBoardPage(html, page).rows);
  const emptyPage = parseBipInfoBoardPage(fixture('board-4647-empty.html') + sidebar, { origin: ORIGIN, boardId: '4647', page: 1 });
  assert.equal(emptyPage.recognised, true);
  assert.equal(emptyPage.rows.length, 0);
});

test('board pages are recognised by their own number, rows and explicit empty text', () => {
  const full = parseBipInfoBoardPage(fixture('board-4478.html'), { origin: ORIGIN, boardId: '4478', page: 1 });
  assert.equal(full.rows.length, 7);
  assert.equal(full.recognised, true);
  const empty = parseBipInfoBoardPage(fixture('board-4647-empty.html'), { origin: ORIGIN, boardId: '4647', page: 1 });
  assert.equal(empty.isExplicitlyEmpty, true);
  assert.equal(empty.recognised, true);
  for (const [html, boardId] of [
    ['<h1>Service unavailable</h1>', '4478'], [fixture('board-4478.html'), '4479'],
    [fixture('board-4478.html').replace('class="hilited"', 'class="new"'), '4478'],
    [fixture('board-4647-empty.html').replace('brak dokumentów', ''), '4647'],
  ]) assert.equal(parseBipInfoBoardPage(html, { origin: ORIGIN, boardId, page: 1 }).recognised, false);
});

test('a crawl is complete only when the menu, all boards and all documents are read', async () => {
  const emptyBoard = (id, page) => fixture('board-4647-empty.html').replace('value=4647', `value=${id}`).replace("name='istr' type=hidden value=1", `name='istr' type=hidden value=${page}`);
  const reply = (overrides = {}) => async (url) => {
    const query = new URL(url).searchParams;
    const key = url.includes('dokument.php') ? 'document' : `${query.get('idmp')}:${query.get('istr') || 1}`;
    if (overrides[key] instanceof Error) throw overrides[key];
    if (overrides[key]) return overrides[key];
    if (key === 'document') return fixture('91442-wykaz.html');
    if (key === '20:1') return fixture('board-index.html');
    return key === '4478:1' ? fixture('board-4478.html') : emptyBoard(...key.split(':'));
  };
  const read = (overrides) => crawlBipInfoDocuments(OPTIONS, { fetchText: reply(overrides), today: TODAY });
  const whole = await read();
  assert.equal(whole.documents.length, 7);
  assert.equal(whole.complete, true);
  for (const key of ['20:1', '4478:1', '4478:2', '4648:1', 'document']) {
    assert.equal((await read({ [key]: new Error('timeout') })).complete, false, key);
  }
});

test('the published result closes the 8 December flat auction as unsold', async () => {
  const [ref] = await resultRefsFromBipInfoDocuments({ documents: [document(FLAT_RESULT_TITLE)] }, {
    fetchText: async () => fixture('91867-result-ocr.txt'),
  });
  const [record] = parseBipInfoResult(ref.text, null, ref.pdf_url);
  assert.equal(record.address.key, 'ryszarda siekiela|23|6');
  assert.equal(record.kind, 'mieszkalny');
  assert.equal(record.auction_date, '2026-12-08');
  assert.equal(record.round, 1);
  assert.equal(record.starting_price_pln, 58000);
  assert.equal(record.outcome, 'unsold');
  assert.equal(record.final_price_pln, null);
  assert.equal(record.share, '1/3');
});

test('a land result yields its parcel, area and achieved price', () => {
  const [record] = parseBipInfoResult(`${LAND_RESULT_TITLE}\n${fixture('91866-result-land-ocr.txt')}`, null, 'u');
  assert.equal(record.kind, 'grunt');
  assert.equal(record.dzialka_nr, '1916/115');
  assert.equal(record.obreb, 'Nowa Wieś');
  assert.equal(record.area_m2, 284);
  assert.equal(record.auction_date, '2026-12-07');
  assert.equal(record.starting_price_pln, 51000);
  assert.equal(record.final_price_pln, 51510);
  assert.equal(record.outcome, 'sold');
});

test('a result without a readable outcome is not guessed', () => {
  assert.deepEqual(parseBipInfoResult(`${FLAT_RESULT_TITLE}\nw dniu 8.12.2026 r. odbył się przetarg.`, null, 'u'), []);
});

test('a land notice is keyed by the parcels it sells and not by an office address', async () => {
  const { land } = await active([document(LAND_LOTS_TITLE)], { text: fixture('91797-land-lots-ocr.txt') });
  assert.equal(land.length, 1);
  assert.equal(land[0].dzialka_nr, '288/61, 561/509, 865/110');
  assert.equal(land[0].obreb, 'Bykowina');
  assert.equal(land[0].area_m2, 331);
  assert.equal(land[0].starting_price_pln, 53000);
  assert.equal(land[0].auction_date, '2027-01-11');
  assert.equal(land[0].address_raw, null);
});

test('the plot misread from the grid operator address leaves the land history', () => {
  const plots = retireMisreadLand([{ key: 'addr|f plaskowickiej|8|' }, { key: 'dz|bykowina|288/61' }], 'ruda-slaska');
  assert.deepEqual(plots.map(({ key }) => key), ['dz|bykowina|288/61']);
});

test('empty streams need a complete read and no unread offer', async () => {
  const wykaz = document('Wykaz lokalu mieszkalnego przy ul. Podlas 1/31, który zostanie sprzedany w drodze bezprzetargowej');
  assert.equal((await active([wykaz])).valid_empty, true);
  assert.equal((await active([wykaz])).valid_empty_land, true);
  assert.equal((await active([wykaz], { complete: false })).valid_empty, false);
  assert.equal((await active([wykaz, document(FLAT_OFFER_TITLE)])).listings.length, 1);
  assert.equal((await active([wykaz, document('Ogłoszenie o przetargu na sprzedaż lokalu mieszkalnego')])).valid_empty, false);
  assert.equal((await active([wykaz, document('Komunikat')])).valid_empty, false);
  const unreadLand = await active([document(LAND_LOTS_TITLE)]);
  assert.equal(unreadLand.valid_empty, true);
  assert.equal(unreadLand.valid_empty_land, false);
});
