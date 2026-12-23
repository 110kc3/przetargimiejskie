import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crawlAll, fetchBoardRefs, parseBoardPage, parseYearBoards, extractDocBody } from '../src/cities/zgorzelec/crawl.js';
import { buildRecordText, parseAnnouncements, parseResultDoc } from '../src/cities/zgorzelec/parse.js';
import { buildLand } from '../src/core/build-land.js';

const fixture = name => readFileSync(new URL(`./fixtures/remediation/zgorzelec-${name}.html`, import.meta.url), 'utf8');
const blob = (name, title) => buildRecordText({ title, body: extractDocBody(fixture(name)) });

const ANNOUNCE_ROOT = '/przetargi-21z/ogloszenia-o-przetargu-32z';
const ANNOUNCE_ARCHIVE = `${ANNOUNCE_ROOT}/archiwum-394z`;
const ANNOUNCE_2026 = `${ANNOUNCE_ARCHIVE}/2026-836z`;
const RESULT_ROOT = '/przetargi-21z/rozstrzygniecia-34z';
const RESULT_ARCHIVE = `${RESULT_ROOT}/archiwum-402z`;
const RESULT_2026 = `${RESULT_ARCHIVE}/2026-837z`;

const listPage = (title, paths) =>
  `<div id="ssr-content"><h2>${title}</h2><ul>${paths.map(p => `<li><a href="${p}">Ogłoszenie ${p}</a></li>`).join('')}</ul></div>`;

const documentFixtures = {
  '18437z-': 'document18437',
  '18282z-': 'document18282',
  '18281z-': 'document18281',
  'ogloszenie-o-ii-ustnym-przetargu-nieograniczonym-na-sprzedaz-lokalu-mieszkalnego-nr-1': 'document-reymonta32',
};

function siteFixtures(overrides = {}) {
  const pages = {
    '/': 'home-menu',
    [ANNOUNCE_ROOT]: 'board32',
    [ANNOUNCE_ARCHIVE]: 'announce-archive',
    [ANNOUNCE_2026]: 'board836',
    [RESULT_ROOT]: 'board34',
    [RESULT_ARCHIVE]: 'result-archive',
    [RESULT_2026]: 'board837',
  };
  return async (url) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://bip.zgorzelec.eu');
    if (pathname in overrides) return overrides[pathname]();
    if (pages[pathname]) return fixture(pages[pathname]);
    const slug = pathname.split('/').pop();
    const doc = Object.entries(documentFixtures).find(([prefix]) => slug.startsWith(prefix));
    if (doc) return fixture(doc[1]);
    throw Error(`http 404 on ${url}`);
  };
}

test('year boards come from the site menu and stay inside their archive', () => {
  const menu = fixture('home-menu');
  assert.deepEqual(parseYearBoards(menu, ANNOUNCE_ARCHIVE, 2026), [{ year: 2026, path: ANNOUNCE_2026 }]);
  assert.deepEqual(parseYearBoards(menu, RESULT_ARCHIVE, 2026), [{ year: 2026, path: RESULT_2026 }]);
  assert.deepEqual(parseYearBoards(menu, ANNOUNCE_ARCHIVE, 2025), []);
});

test('board rows are direct children of the board, without archive, year or menu entries', () => {
  assert.equal(parseBoardPage(fixture('board836'), ANNOUNCE_2026).length, 5);
  assert.ok(parseBoardPage(fixture('board836'), ANNOUNCE_2026).some(r => r.url.includes('/18437z-')));
  const archive = parseBoardPage(fixture('announce-archive'), ANNOUNCE_ARCHIVE);
  assert.equal(archive.length, 2);
  assert.ok(archive.every(r => !r.url.endsWith('-menu')));
  assert.equal(parseBoardPage(fixture('board32'), ANNOUNCE_ROOT).length, 2);
  assert.deepEqual(parseBoardPage(fixture('board32'), RESULT_ROOT), []);
});

test('a document page, failed fetch or full server list cannot prove a board complete', async () => {
  assert.equal((await fetchBoardRefs(ANNOUNCE_ROOT, { fetchText: async () => fixture('board32') })).complete, true);
  assert.equal((await fetchBoardRefs(ANNOUNCE_ROOT, { fetchText: async () => fixture('document18282') })).complete, false);
  assert.equal((await fetchBoardRefs(ANNOUNCE_ROOT, { fetchText: async () => { throw Error('unavailable'); } })).complete, false);
  const fullPage = listPage('Ogłoszenia o przetargu', Array.from({ length: 10 }, (_, i) => `${ANNOUNCE_ROOT}/ogloszenie-${i}`));
  const refs = await fetchBoardRefs(ANNOUNCE_ROOT, { fetchText: async () => fullPage });
  assert.equal(refs.length, 10);
  assert.equal(refs.complete, false);
});

test('Banacha source table preserves two separate parcel prices and areas', () => {
  const text = blob('document18437', 'Ogłoszenie na sprzedaż nieruchomości niezabudowanych przy ul. Banacha');
  const records = parseAnnouncements(text);
  assert.deepEqual(records.map(r => [r.dzialka_nr, r.area_m2, r.starting_price_pln, r.auction_date]), [
    ['15/57', 1006, 113100, '2026-10-13'], ['15/58', 978, 112100, '2026-10-13'],
  ]);
  const plots = buildLand(records, 'zgorzelec').plots;
  assert.equal(plots.length, 2);
  assert.deepEqual(parseAnnouncements(text.replace('112.100,00', '0,00')), []);
});

test('house floor areas exclude parcel, cellar and neighbouring outbuilding areas', () => {
  const a = parseAnnouncements(blob('document18282', 'Ogłoszenie o sprzedaży nieruchomości zbudowanej'))[0];
  assert.equal(a.address.key, 'armii krajowej|48|');
  assert.equal(a.area_m2, 99.3);
  assert.equal(a.land_area_m2, 792);
  const b = parseAnnouncements(blob('document18281', 'Ogłoszenie o sprzedaży nieruchomości zabudowanej'))[0];
  assert.equal(b.address.key, 'reja|4|');
  assert.equal(b.area_m2, 90.7);
  assert.equal(b.land_area_m2, 636);
});

test('the site reaches the current flat, year-archive land and houses while results stay incomplete', async () => {
  const output = await crawlAll({ year: 2026, fetchText: siteFixtures() });
  const flat = output.listings.find(r => r.address?.key === 'reymonta|32|1');
  assert.equal(flat.auction_date, '2027-01-19');
  assert.equal(flat.area_m2, 57.61);
  assert.ok(output.listings.some(r => r.address?.key === 'armii krajowej|48|'));
  assert.deepEqual(output.land.map(r => r.dzialka_nr), ['15/57', '15/58']);
  assert.equal(output.resultRefs.complete, false);
  assert.equal(output.land_complete, false);
});

test('an article validity deadline cannot replace a missing auction date', async () => {
  const output = await crawlAll({ year: 2026, fetchText: siteFixtures({
    [`${ANNOUNCE_2026}/18282z-ogloszenie-o-i-ustnym-przetargu-nieograniczonym-na-sprzedaz-nieruchomosci-zbudowanej-polozonej-w-zgorzelcu-przy-ul-armii-krajowej-48`]:
      () => fixture('document18282').replaceAll('22.09.2026', 'niepodany'),
  }) });
  assert.equal(output.listings.find(r => r.address?.key === 'armii krajowej|48|').auction_date, null);
});

test('document limits still apply when the site menu fails', async () => {
  const documents = [];
  const fetchText = siteFixtures({
    '/': () => { throw Error('menu unavailable'); },
    [ANNOUNCE_ROOT]: () => listPage('Ogłoszenia o przetargu', [`${ANNOUNCE_ROOT}/18437z-banacha`, `${ANNOUNCE_ROOT}/18282z-armii`]),
  });
  const output = await crawlAll({ maxDocuments: 1, fetchText: async (url) => {
    if (/\/18\d{3}z-/.test(url)) documents.push(new URL(url).pathname);
    return fetchText(url);
  } });
  assert.deepEqual(documents, [`${ANNOUNCE_ROOT}/18437z-banacha`]);
  assert.equal(output.land.length, 2);
  assert.equal(output.resultRefs.complete, false);
});

test('missing achieved price is not a negative result and results use canonical provenance', () => {
  const text = buildRecordText({ title: 'Informacja o wyniku przetargu', body: 'Działka Nr 1/2 o pow. 100 m2 Cena wywoławcza: 10.000,00 zł' });
  assert.deepEqual(parseResultDoc(text, null, 'https://example.test/result'), []);
  assert.deepEqual(parseResultDoc(`${text} Przetarg unieważniono.`, null, 'https://example.test/result'), []);
  const [result] = parseResultDoc(`${text} Przetarg zakończył się wynikiem negatywnym.`, '2026-10-01', 'https://example.test/result');
  assert.equal(result.outcome, 'unsold');
  assert.equal(result.source_pdf, 'https://example.test/result');
});

test('document text is decoded once and carries no script text', () => {
  const body = extractDocBody(`<div id="ssr-content"><section><script>alert(1)</script ><p>Cena&nbsp;100 000,00 z&#322; &amp;lt;b&amp;gt;</p>
    Metryka dokumentu</section></div>`);
  assert.equal(body, 'Cena 100 000,00 zł &lt;b&gt;');
});

const resultText = (title, body) => buildRecordText({ title: `Informacja o wyniku ${title}`, body: `Informacja o wyniku przetargu ${body}` });
const summary = (text) => parseResultDoc(text, null, 'u').map((row) => (
  [row.kind, row.address?.key ?? `${row.obreb}|${row.dzialka_nr}`, row.auction_date, row.round, row.starting_price_pln, row.final_price_pln, row.outcome]));

const BANACHA_RESULT = resultText('I ustnego przetargu nieograniczonego na sprzedaż nieruchomości niezabudowanych położonych w Zgorzelcu przy ul. Banacha',
  `Dnia 13.10.2026 roku o godz. 10:00 w budynku Urzędu Miasta został przeprowadzony I ustny przetarg nieograniczony na sprzedaż nieruchomości niezabudowanych położonych przy ul. Banacha w Zgorzelcu.
  1.Działka nr 15/57 (Obr. I, AM-3) o pow. 1006 m² Cena wywoławcza netto: 113.100,00 zł 2.Działka nr 15/58 (Obr. I, AM-3) o pow. 978 m² Cena wywoławcza netto: 112.100,00 zł
  Najwyższa cena netto osiągnięta w przetargu za działkę nr 15/57 (Obr. I, AM-3) 118.850,00 zł Firma ustalona jako nabywca nieruchomości: Nabywca
  Najwyższa cena netto osiągnięta w przetargu za działkę nr 15/58 (Obr. I, AM-3) 130.500,00 zł Osoba ustalona jako nabywca nieruchomości: Nabywca`);

test('each plot of one result keeps its own achieved price', () => {
  assert.deepEqual(summary(BANACHA_RESULT), [
    ['grunt', 'I|15/57', '2026-10-13', 1, 113100, 118850, 'sold'],
    ['grunt', 'I|15/58', '2026-10-13', 1, 112100, 130500, 'sold'],
  ]);
  assert.deepEqual(summary(BANACHA_RESULT.replace('130.500,00 zł', '')), []);
});

test('the wordings "nie znalazła nabywcy" and "brak uczestników" are negative results', () => {
  assert.deepEqual(summary(resultText('IV ustnego przetargu nieograniczonego na sprzedaż nieruchomości niezabudowanej położonej w Zgorzelcu przy ul. Francuskiej',
    `Dnia 20.10.2026 roku o godz. 10:00 został przeprowadzony IV ustny przetarg nieograniczony. 1. Działka Nr 20/4 , Obręb X, AM - 2 o pow. 3933 m 2 Cena wywoławcza: 270.850,00 zł
    Najwyższa cena netto osiągnięta w przetargu za działkę nr 20/4 (Obr. X, AM - 2): BRAK. NIERUCHOMOŚĆ NIE ZNALAZŁA NABYWCY.`)),
  [['grunt', 'X|20/4', '2026-10-20', 4, 270850, null, 'unsold']]);
  assert.deepEqual(summary(resultText('I ustnego przetargu nieograniczonego na sprzedaż lokalu mieszkalnego nr 1 położonego przy ul. Reymonta 32 w Zgorzelcu',
    `Dnia 26.08.2026 roku o godz. 10:00 został przeprowadzony I ustny przetarg nieograniczony na sprzedaż lokalu mieszkalnego nr 1 położonego w Zgorzelcu przy ul. Reymonta 32.
    Cena wywoławcza: 180.000,00 zł. Najwyższa cena osiągnięta w przetargu: BRAK POSTĄPIEŃ. Osoba ustalona jako nabywca nieruchomości: BRAK UCZESTNIKÓW PRZETARGU.`)),
  [['mieszkalny', 'reymonta|32|1', '2026-08-26', 1, 180000, null, 'unsold']]);
});

test('a lease result does not make sale results incomplete, a page of dead archive links does', async () => {
  const documents = (body) => siteFixtures({
    [RESULT_ROOT]: () => listPage('Rozstrzygnięcia', [`${RESULT_ROOT}/wynik`]),
    [RESULT_ARCHIVE]: () => listPage('Archiwum', []),
    [RESULT_2026]: () => listPage('2026', []),
    [`${RESULT_ROOT}/wynik`]: () => `<div id="ssr-content"><section>${body}</section></div>`,
  });
  const lease = await crawlAll({ year: 2026, fetchText: documents('Informacja o wyniku przetargu na dzierżawę działki, czynsz dzierżawny') });
  assert.deepEqual([lease.resultRefs.length, lease.resultRefs.complete], [0, true]);
  const archiveLinks = await crawlAll({ year: 2026, fetchText: documents('2025 2024 2023') });
  assert.equal(archiveLinks.resultRefs.complete, false);
});
