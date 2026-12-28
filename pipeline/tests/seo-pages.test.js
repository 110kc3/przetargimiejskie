import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/build-seo-pages.mjs', import.meta.url));
const siteRoot = fileURLToPath(new URL('../../site/', import.meta.url));
const TODAY = '2027-01-02';
const AUCTION_DATE = '2027-02-01';
const MISSING_TEXT = 'brak w naszych danych, sprawdź w ogłoszeniu';
const save = (path, value) => writeFileSync(path, JSON.stringify(value));

function createProject(root, { properties = [], plots = [], archivedAuctions = 20, baselinePaths = [], corrections = [], voivodeship = 'slaskie', cityGuides }) {
  const cityData = join(root, 'data', 'demo');
  const sourceCheck = { status: 'healthy', last_success_at: `${TODAY}T05:00:00Z` };
  const city = { id: 'demo', label: 'Demo', voivodeship, authority: 'Demo', host: 'demo.test', archived_auctions: archivedAuctions };
  mkdirSync(cityData, { recursive: true });
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'scripts', 'seo-url-baseline.txt'), baselinePaths.join('\n'));
  save(join(root, 'scripts', 'offer-corrections.json'), { corrections });
  if (cityGuides) save(join(root, 'scripts', 'city-guides.json'), cityGuides);
  save(join(root, 'data', 'index.json'), { generated_at: `${TODAY}T06:00:00Z`, cities: [city] });
  save(join(root, 'data', 'catalog.json'), { cities: [{ ...city, simc: '1', pipeline_id: 'demo', searchable: true, status: 'monitored' }] });
  save(join(cityData, 'properties.json'), { properties });
  save(join(cityData, 'land.json'), { plots });
  save(join(cityData, 'meta.json'), { source_checks: { property: sourceCheck, land: sourceCheck } });
  cpSync(siteRoot, join(root, 'out'), { recursive: true });
  cpSync(join(root, 'data'), join(root, 'out', 'data'), { recursive: true });
}

function withBuiltSite(project, inspect) {
  const root = mkdtempSync(join(tmpdir(), 'seo-pages-'));
  const out = join(root, 'out');
  try {
    createProject(root, project);
    const previousOffersFile = join(root, 'previous-offers.json');
    if (project.previousOffersText) writeFileSync(previousOffersFile, project.previousOffersText);
    execFileSync(process.execPath, [script, out], {
      env: { ...process.env, SEO_ROOT: root, SITE_TODAY: TODAY, PREVIOUS_OFFERS_FILE: previousOffersFile }, stdio: 'pipe',
    });
    inspect({
      page: (path) => readFileSync(join(out, path, 'index.html'), 'utf8'),
      hasPage: (path) => existsSync(join(out, path, 'index.html')),
      asset: (name) => readFileSync(join(out, 'assets', `${name}.js`), 'utf8'),
      json: (name) => JSON.parse(readFileSync(join(out, 'data', name), 'utf8')),
      sitemap: readFileSync(join(out, 'sitemap.xml'), 'utf8'),
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const listing = (extra) => ({ date: AUCTION_DATE, round: 1, kind: 'mieszkalny', outcome: 'active', starting_price_pln: 50000, area_m2: 50, detail_url: 'https://demo.test/ogloszenie', ...extra });
const property = (apt, extra, listings = [listing(extra)]) => ({ key: `polna|1|${apt}`, street: 'Polna', street_norm: 'polna', building: '1', apt, kind: 'mieszkalny', area_m2: 50, listings });
const plot = () => ({
  key: 'dz|kłodnica|744/17', kind: 'grunt', dzialka_nr: '744/17', obreb: 'Kłodnica', address_raw: 'ul. Polna', area_m2: 500, zoning: null,
  geoportal_url: 'https://www.google.com/search?q=744', parcels: [{ nr: '744/17', geoportal_url: 'https://www.google.com/search?q=744' }],
  listings: [listing({ kind: undefined, area_m2: 500 })],
});

test('pages show no price per square metre for a share in a flat', () => {
  withBuiltSite({ properties: [property('2', { share: '24/100' }), property('3')] }, ({ page }) => {
    const countRates = (html) => (html.match(/1\s?000 zł\/m²/g) || []).length;
    const ownContent = (path) => page(path).split('Inne oferty:')[0];
    assert.equal(countRates(page('demo')), 1);
    assert.equal(countRates(ownContent('demo/polna-1-2')), 0);
    assert.equal(countRates(ownContent('demo/polna-1-3')), 1);
    assert.match(page('demo/polna-1-2'), /Na sprzedaż jest udział 24\/100/);
  });
});

test('the home page has one row, one built page and one official link for each offer', () => {
  withBuiltSite({ properties: [property('2'), property('3')], plots: [plot()] }, ({ page, hasPage, json }) => {
    const { offers } = json('offers.json');
    assert.equal(offers.length, 3);
    assert.equal((page('').match(/<li class="offer-row[^>]* data-offer-id=/g) || []).length, 3);
    for (const offer of offers) {
      assert.ok(hasPage(offer.page_url));
      assert.ok(page(offer.page_url).includes(offer.notice_url));
    }
    assert.doesNotMatch(page(''), /<shell-/);
  });
});

test('a land page says what was not checked and labels a Google link truthfully', () => {
  withBuiltSite({ plots: [plot()] }, ({ page, sitemap }) => {
    const html = page('demo/dzialka-klodnica-744-17');
    assert.match(html, /<h1>Działka 744\/17, Kłodnica<\/h1>/);
    assert.match(html, /Czego nie sprawdziliśmy: plan miejscowy, dojazd, media/);
    assert.match(html, />Szukaj w Google</);
    assert.doesNotMatch(html, /Przeznaczenie/);
    assert.ok(html.includes(MISSING_TEXT));
    assert.ok(sitemap.includes('/demo/dzialka-klodnica-744-17/'));
  });
});

test('a small city with an offer has a page but stays out of the public report list', () => {
  withBuiltSite({ properties: [property('2')], archivedAuctions: 1 }, ({ page, json }) => {
    assert.match(page('demo'), /ul\. Polna 1\/2/);
    assert.deepEqual(json('index.json').public_city_ids, []);
    assert.equal(json('catalog.json').cities[0].seo_indexable, true);
  });
});

test('missing baseline addresses get replacement pages outside the sitemap', () => {
  const moved = { ...property('2'), legacy_keys: ['polnej|1|2'] };
  const baselinePaths = ['/demo/', '/demo/polnej-1-2/', '/demo/usunieta-5/', '/demo/2025-03/'];
  withBuiltSite({ properties: [moved], baselinePaths }, ({ page, sitemap }) => {
    assert.match(page('demo/polnej-1-2'), /http-equiv="refresh" content="0; url=\/demo\/polna-1-2\/"/);
    for (const path of ['demo/usunieta-5', 'demo/2025-03']) {
      assert.match(page(path), /Ten adres został poprawiony lub usunięty z danych/);
      assert.match(page(path), /class="button button--primary" href="\/demo\/"/);
      assert.doesNotMatch(page(path), /http-equiv="refresh"/);
    }
    for (const path of baselinePaths.slice(1)) {
      assert.match(page(path), /name="robots" content="noindex/);
      assert.ok(!sitemap.includes(path));
    }
  });
});

test('damaged source rows do not stop the build', () => {
  const damagedPlot = { ...plot(), geoportal_url: 'https://', parcels: [{ nr: '744/17', geoportal_url: 'http://[' }] };
  const properties = [property('2'), property('2', { starting_price_pln: 90000 }), { ...property('3'), key: undefined }];
  withBuiltSite({ properties, plots: [damagedPlot], previousOffersText: '{' }, ({ page, json }) => {
    assert.deepEqual(json('offers.json').offers.map((offer) => offer.price_pln).sort(), [50000, 50000]);
    assert.doesNotMatch(page('demo/dzialka-klodnica-744-17'), /Położenie|Szukaj w Google/);
  });
});

test('an unknown voivodeship is grouped without a whole-voivodeship filter', () => {
  withBuiltSite({ properties: [property('2')], voivodeship: null }, ({ page }) => {
    assert.match(page(''), /aria-label="inne" data-place-group><label class="check place-check" data-place-option="Demo"><input type="checkbox" name="miejsce" value="demo" \/><span>Demo<\/span><span class="check__count">1<\/span><\/label><\/div>/);
    assert.doesNotMatch(page(''), /woj-(?:inne|null)/);
  });
});

test('the ticket shows the deposit state, a restricted auction and a general list of notices', () => {
  const restricted = { date: '2027-01-08', detail_url: 'https://demo.test/przetarg-ograniczony' };
  const passed = { wadium_deadline: '2027-01-01', detail_url: 'https://demo.test/katalog-nieruchomosci-do-zbycia.html' };
  withBuiltSite({ properties: [property('2', restricted), property('3', passed), property('4')] }, ({ page }) => {
    const ticket = (path) => page(path).match(/<section class="ticket"[\s\S]*?<\/section>/)[0];
    assert.match(ticket('demo/polna-1-2'), /<p>Przetarg ograniczony<\/p>/);
    assert.match(ticket('demo/polna-1-2'), /sprawdź w ogłoszeniu<strong[^>]*>Termin mógł już minąć\.</);
    assert.match(ticket('demo/polna-1-3'), /1 stycznia 2027<strong[^>]*>Termin minął\.</);
    assert.match(page('demo/polna-1-3'), /Otwórz wykaz urzędu/);
    assert.match(ticket('demo/polna-1-4'), /data-deposit-state><\/strong>/);
    assert.match(page('demo/polna-1-4'), /Otwórz ogłoszenie urzędu/);
  });
});

test('an inferred auction number is explained only beside the number', () => {
  const properties = [property('2', { round_source: 'inferred' }), property('3', { round: 3, round_source: 'inferred' })];
  withBuiltSite({ properties }, ({ page }) => {
    assert.doesNotMatch(page('demo/polna-1-2'), /automatycznie/);
    assert.match(page('demo/polna-1-3'), /<dt>Numer przetargu<\/dt><dd>3<small>Ustaliliśmy go automatycznie/);
  });
});

test('month pages start in January 2025 whatever the build date is', () => {
  const past = (date, outcome) => listing({ date, outcome });
  withBuiltSite({ properties: [property('2', {}, [past('2024-12-10', 'unsold'), past('2025-01-10', 'unsold')])] }, ({ page, hasPage }) => {
    assert.match(page('demo/2025-01'), /Demo: przetargi, styczeń 2025/);
    assert.ok(!hasPage('demo/2024-12'));
    assert.match(page('demo/polna-1-2'), /Bez nabywcy, brak nowego terminu w danych/);
    assert.match(page('demo'), /Nie mamy teraz ofert z terminem w tym mieście/);
  });
});

test('a corrected duplicate leads to the kept property', () => {
  const properties = [property('2'), { ...property('3'), key: 'polnej|1|2', street: 'Polnej', street_norm: 'polnej', apt: '2' }];
  const corrections = [{ city: 'demo', stream: 'property', key: 'polnej|1|2', date: null, action: 'duplicate_of', value: 'polna|1|2', reason: 'test', source_url: null, checked_on: TODAY }];
  withBuiltSite({ properties, corrections }, ({ page, json }) => {
    assert.equal(json('offers.json').offers.length, 1);
    assert.match(page('demo/polnej-1-2'), /url=\/demo\/polna-1-2\//);
  });
});

test('an open duplicate of a closed property keeps its own page', () => {
  const closed = property('2', {}, [listing({ date: '2026-11-10', outcome: 'unsold' })]);
  const open = { ...property('3'), key: 'polnej|1|2', street: 'Polnej', street_norm: 'polnej', apt: '2' };
  const corrections = [{ city: 'demo', stream: 'property', key: 'polnej|1|2', date: null, action: 'duplicate_of', value: 'polna|1|2', reason: 'test', source_url: null, checked_on: TODAY }];
  withBuiltSite({ properties: [closed, open], corrections }, ({ page, json }) => {
    assert.deepEqual(json('offers.json').offers.map((offer) => offer.page_url), ['/demo/polnej-1-2/']);
    assert.doesNotMatch(page('demo/polnej-1-2'), /http-equiv="refresh"/);
    assert.match(page('demo'), /href="\/demo\/polnej-1-2\/"/);
  });
});

test('a written tender has no oral bidding step in its lowest offer', () => {
  withBuiltSite({ properties: [property('2', { detail_url: 'https://demo.test/przetarg-pisemny' }), property('3')] }, ({ page }) => {
    assert.match(page('demo/polna-1-2'), /Najniższa ważna oferta<\/dt><dd>więcej niż/);
    assert.match(page('demo/polna-1-2'), /Przygotuj ofertę na piśmie/);
    assert.match(page('demo/polna-1-3'), /jedno minimalne postąpienie/);
  });
});

test('scripts and the modules they import have the same content version everywhere', () => {
  withBuiltSite({ properties: [property('2')] }, ({ page, asset }) => {
    const versionOf = (text, name) => text.match(new RegExp(`${name}\\.js\\?v=(\\w+)`))?.[1];
    const sources = ['offers', 'saved', 'saved-count', 'offer-page', 'page-tools', 'calendar', 'saved-store'].map(asset);
    for (const source of sources) assert.doesNotMatch(source, /from '\.\/[\w-]+\.js'/);
    const versions = new Set(sources.map((source) => versionOf(source, 'polish-format')).filter(Boolean));
    assert.equal(versions.size, 1);
    assert.ok(versionOf(page('.'), 'offers'));
  });
});

const cityGuide = (extra = {}) => ({
  checked_on: '2026-12-28',
  list_url: 'https://demo.test/przetargi',
  notices: [{ url: 'https://demo.test/1', date: '2027-01-10', title: 'ul. Polna 1/2' }, { url: 'https://demo.test/2', date: '2027-01-11', title: 'Działka 7' }],
  sections: [{ title: 'Wadium', facts: [{ text: 'Wpłać <10%> ceny.', notice: 1 }] }],
  ...extra,
});

test('a city guide is linked from the hub, the city and its offers, and cites its notice', () => {
  withBuiltSite({ properties: [property('2')], cityGuides: { demo: cityGuide() } }, ({ page, sitemap }) => {
    const guide = page('demo/jak-kupic');
    assert.match(guide, /Wpłać &lt;10%&gt; ceny\. <a class="guide__note" href="#ogloszenia" aria-label="Źródło: ogłoszenie 2">\[2\]/);
    assert.match(guide, /href="https:\/\/demo\.test\/2" rel="nofollow noopener">Działka 7/);
    assert.doesNotMatch(guide, /Jak kończyły się przetargi/);
    for (const path of ['jak-kupic', 'demo', 'demo/polna-1-2']) assert.match(page(path), /href="\/demo\/jak-kupic\/"/, path);
    assert.match(sitemap, /\/demo\/jak-kupic\//);
  });
});

test('a city without a guide has no link to one', () => {
  withBuiltSite({ properties: [property('2')] }, ({ page, hasPage }) => {
    assert.equal(hasPage('demo/jak-kupic'), false);
    for (const path of ['jak-kupic', 'demo', 'demo/polna-1-2']) assert.doesNotMatch(page(path), /demo\/jak-kupic/, path);
  });
});

test('a city guide without its source notice stops the build', () => {
  const broken = cityGuide({ sections: [{ title: 'Wadium', facts: [{ text: 'Wpłać wadium.', notice: 5 }] }] });
  assert.throws(() => withBuiltSite({ properties: [property('2')], cityGuides: { demo: broken } }, () => {}), /city guide demo: a fact needs text and the index of its notice/);
});

test('general guides are built, link to the law and are in the sitemap', () => {
  withBuiltSite({ properties: [property('2')] }, ({ page, sitemap }) => {
    for (const slug of ['mieszkanie', 'dzialka', 'wadium', 'koszty', 'drugi-przetarg']) {
      assert.match(page(`jak-kupic/${slug}`), /href="https:\/\/api\.sejm\.gov\.pl\//, slug);
      assert.match(page('jak-kupic'), new RegExp(`href="/jak-kupic/${slug}/"`));
      assert.match(sitemap, new RegExp(`/jak-kupic/${slug}/`));
    }
  });
});

test('flat statistics count known results of whole flats in the last two years', async () => {
  const { flatResults } = await import('../../scripts/lib/guide-pages.mjs');
  const record = (extra, rounds) => ({ stream: 'property', kind: 'mieszkalny', share: null, rounds, ...extra });
  const sold = { date: '2026-05-01', outcome: 'sold', price_pln: 100, final_price_pln: 110 };
  const records = [
    record({}, [sold, { date: '2026-04-01', outcome: 'unsold', price_pln: 120 }, { date: '2024-05-01', outcome: 'sold' }, { date: '2026-06-01', outcome: 'archived' }]),
    record({ share: '1/2' }, [sold]), record({ kind: 'garaz' }, [sold]), record({ stream: 'land' }, [sold]),
  ];
  const { total, sold: soldCount, increases } = flatResults(records, TODAY);
  assert.deepEqual([total, soldCount, increases.map(Math.round)], [2, 1, [10]]);
});
