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
