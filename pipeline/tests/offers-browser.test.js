import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { addDays, daysBetween, formatDate, formatPln, warsawDate } from '../../scripts/lib/polish-format.mjs';
import { citySlugs, pagePath } from '../../scripts/lib/offers.mjs';
import { renderOfferRowTemplate } from '../../scripts/lib/offer-html.mjs';
import { calendarEvents, buildCalendar } from '../../site/assets/calendar.js';
import { createListLink, readListLink, SAVED_STORAGE_KEY } from '../../site/assets/saved-store.js';

const enabled = process.env.RUN_BROWSER_TESTS === '1';
const repository = resolve(import.meta.dirname, '../..');
const siteDirectory = resolve(process.env.CATALOG_SITE_DIR || join(repository, '_site'));
const PHONE = { width: 390, height: 664 };
const DESKTOP = { width: 1280, height: 900 };
const CONTENT_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };

let browser;
let site;
let feed;
let openOffers;
const today = warsawDate();

async function serveSite() {
  const server = createServer(async (request, response) => {
    try {
      let path = join(siteDirectory, decodeURIComponent(new URL(request.url, 'http://local').pathname));
      if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
      response.setHeader('Content-Type', CONTENT_TYPES[extname(path)] ?? 'application/octet-stream');
      response.end(await readFile(path));
    } catch {
      response.statusCode = 404;
      response.end('not found');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) };
}

async function withPage(options, visit) {
  const context = await browser.newContext({ viewport: DESKTOP, timezoneId: 'Pacific/Kiritimati', ...options });
  await context.route('https://**', (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await visit(page, context);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const idsInOrder = (page) => page.locator('[data-offer-timetable] .offer-row').evaluateAll((rows) => rows.map((row) => row.dataset.offerId));
const sortedIds = (offers) => offers.map(({ id }) => id).sort();
const assertNoOverflow = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
const group = (offer) => ({ mieszkalny: 'mieszkania', grunt: 'dzialki' })[offer.kind] ?? 'inne';
const isUncertain = (offer) => daysBetween(today, offer.date) <= 8 && !(offer.deposit_deadline >= today);
const readSiteJson = async (path) => JSON.parse(await readFile(join(siteDirectory, path), 'utf8'));

async function findSoldProperty() {
  for (const city of new Set(openOffers.map((offer) => offer.city))) {
    const { properties } = await readSiteJson(`data/${city}/properties.json`).catch(() => ({ properties: [] }));
    const sold = properties.find(({ listings }) => listings.length === 1 && listings[0].outcome === 'sold' && listings[0].date < today);
    if (sold) return { id: `${city}:p:${sold.key}`, pageUrl: pagePath(city, citySlugs(properties).property.get(sold.key)) };
  }
  return null;
}

const savedItems = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key))?.items ?? [], SAVED_STORAGE_KEY);

async function storeItems(page, items) {
  await page.goto(`${site.url}/zapisane/`);
  await page.evaluate(([key, stored]) => localStorage.setItem(key, JSON.stringify({ version: 1, items: stored })), [SAVED_STORAGE_KEY, items]);
  await page.reload();
}

const snapshotOf = (offer, changes = {}) => ({
  id: offer.id, legacy_ids: [], city_label: offer.city_label, type_label: null, title: offer.title, area_m2: offer.area_m2,
  price_pln: offer.price_pln, price_m2: offer.price_m2, date: offer.date, page_url: offer.page_url, notice_url: offer.notice_url,
  saved_on: '2026-01-01', ...changes,
});

const sampleOffer = {
  id: 'gliwice:p:łużycka|1|2', title: 'ul. Łużycka 1/2; parter, prawo', city_label: 'Gliwice', price_pln: 165000, area_m2: 40.5,
  date: '2027-02-15', deposit_deadline: null, viewing_date: null, notice_url: 'https://example.test/a', page_url: '/gliwice/luzycka-1-2/',
};

test('browser copies match their sources', () => {
  const read = (path) => readFileSync(join(repository, path), 'utf8');
  assert.equal(read('site/assets/polish-format.js'), read('scripts/lib/polish-format.mjs'));
  assert.ok(read('site/zapisane/index.html').includes(renderOfferRowTemplate()));
});

test('calendar marks an unknown deposit date as a reminder and never as a deadline', () => {
  const typesAndDates = (offer, day) => calendarEvents(offer, day).map(({ type, date }) => [type, date]);
  assert.deepEqual(typesAndDates(sampleOffer, '2027-01-02'), [['przetarg', '2027-02-15'], ['sprawdz-wadium', '2027-02-01']]);
  assert.deepEqual(typesAndDates(sampleOffer, '2027-02-10'), [['przetarg', '2027-02-15'], ['sprawdz-wadium', '2027-02-10']]);
  const known = { ...sampleOffer, deposit_deadline: '2027-02-09', viewing_date: '2027-02-03' };
  assert.deepEqual(typesAndDates(known, '2027-01-02'), [['przetarg', '2027-02-15'], ['wadium', '2027-02-09'], ['ogledziny', '2027-02-03']]);
  assert.deepEqual(typesAndDates(known, '2027-02-10'), [['przetarg', '2027-02-15']]);
  assert.deepEqual(calendarEvents(known, '2027-02-16'), []);
});

test('calendar file has escaped text, folded lines and all-day dates', () => {
  const calendar = buildCalendar([sampleOffer], { today: '2027-01-02', now: new Date('2027-01-02T10:20:30Z') });
  assert.ok(calendar.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(!/[^\r]\n/.test(calendar));
  const unfolded = calendar.replaceAll('\r\n ', '');
  assert.match(unfolded, /DTSTART;VALUE=DATE:20270215\r\nDTEND;VALUE=DATE:20270216/);
  assert.ok(unfolded.includes('SUMMARY:Przetarg: ul. Łużycka 1/2\\; parter\\, prawo\\, Gliwice'));
  assert.ok(unfolded.includes('To przypomnienie\\, nie termin.'));
  assert.ok(unfolded.includes('DTSTAMP:20270102T102030Z'));
});

test('a list link keeps valid offers and rejects unsafe input', () => {
  const link = createListLink([sampleOffer], 'https://przetargimiejskie.pl');
  assert.equal(new URL(link).pathname, '/zapisane/');
  const { valid, offers, skipped } = readListLink(new URL(link).hash);
  assert.deepEqual([valid, offers.length, skipped, offers[0].id, offers[0].page_url], [true, 1, 0, sampleOffer.id, sampleOffer.page_url]);
  const encode = (value) => `#lista=${Buffer.from(JSON.stringify(value)).toString('base64url')}`;
  const mixed = readListLink(encode([['../x:p:a', 'b'], ['gliwice:x:a', 'b'], 7, null, ['gliwice:p:a', '../../evil'], ['gliwice:p:a', 'b']]));
  assert.deepEqual([mixed.offers.length, mixed.offers[0].page_url, mixed.skipped], [1, null, 5]);
  for (const hash of ['#lista=', '#lista=%3Cimg%3E', '#lista=AAAA', encode({ a: 1 }), encode([]), `#lista=${'A'.repeat(70_000)}`]) {
    assert.equal(readListLink(hash).valid, false, hash.slice(0, 30));
  }
  assert.equal(readListLink('#tresc'), null);
});

describe('offers in the browser', { skip: !enabled, concurrency: 3 }, () => {
  before(async () => {
    const { chromium } = await import('playwright');
    feed = JSON.parse(await readFile(join(siteDirectory, 'data/offers.json'), 'utf8'));
    openOffers = feed.offers.filter(({ date }) => date >= today);
    assert.ok(openOffers.length > 0, 'the built site needs open offers');
    [browser, site] = await Promise.all([chromium.launch({ headless: true }), serveSite()]);
  });

  after(async () => {
    await browser?.close();
    await site?.close();
  });

  for (const viewport of [PHONE, DESKTOP]) {
    test(`home lists every open offer without a data request at ${viewport.width}px`, async () => {
      await withPage({ viewport }, async (page) => {
        const requests = [];
        page.on('request', (request) => requests.push(new URL(request.url()).pathname));
        await page.goto(site.url);
        assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(openOffers));
        assert.equal(await page.locator('[data-entry-list] .offer-row').count(), openOffers.filter(isUncertain).length);
        assert.deepEqual(requests.filter((path) => path.startsWith('/data/')), []);
        await assertNoOverflow(page);
      });
    });
  }

  test('filters write the URL, a new browser restores them, and Back undoes them', async () => {
    const voivodeship = openOffers.find((offer) => group(offer) === 'mieszkania' && offer.price_pln <= 300_000).voivodeship;
    const inPlace = openOffers.filter((offer) => offer.voivodeship === voivodeship);
    const expected = inPlace.filter((offer) => group(offer) === 'mieszkania' && offer.price_pln !== null && offer.price_pln <= 300_000);
    let filteredUrl;
    let filteredIds;
    await withPage({}, async (page) => {
      await page.goto(site.url);
      await page.locator(`[name="miejsce"][value="woj-${voivodeship}"]`).check();
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(inPlace));
      await page.getByRole('radio', { name: 'Mieszkania' }).check({ force: true });
      await page.locator('[name="cena"]').selectOption('300000');
      await page.locator('[data-sort="cena"]').click();
      filteredUrl = page.url();
      filteredIds = await idsInOrder(page);
      assert.deepEqual([...filteredIds].sort(), sortedIds(expected));
      assert.deepEqual(Object.fromEntries(new URL(filteredUrl).searchParams), { typ: 'mieszkania', miejsce: `woj-${voivodeship}`, cena: '300000', sort: 'cena' });
      for (let step = 0; step < 3; step += 1) await page.goBack();
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(inPlace));
      assert.equal(await page.locator('[name="cena"]').inputValue(), '');
      await page.goBack();
      assert.equal((await idsInOrder(page)).length, openOffers.length);
    });
    await withPage({}, async (page) => {
      await page.goto(filteredUrl);
      assert.deepEqual(await idsInOrder(page), filteredIds);
      await page.goto(`${site.url}/?typ=zamki&cena=-5&pow=abc&sort=losowo&wadium=tak&miejsce=nie-ma`);
      assert.equal((await idsInOrder(page)).length, openOffers.length);
      assert.match(await page.locator('[data-result-line]').textContent(), /nie ma teraz ofert/);
    });
  });

  for (const viewport of [PHONE, DESKTOP]) {
    test(`places are found without Polish letters and combined at ${viewport.width}px`, async () => {
      const cities = [...new Set(openOffers.map(({ city }) => city))].slice(0, 2);
      const labels = cities.map((city) => openOffers.find((offer) => offer.city === city).city_label);
      const inCities = openOffers.filter(({ city }) => cities.includes(city));
      await withPage({ viewport }, async (page) => {
        await page.goto(site.url);
        if (viewport === PHONE) await page.locator('[data-open-places]').click();
        const search = page.locator('[data-place-search]');
        for (const label of labels) {
          await search.fill(label.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{Diacritic}/gu, ''));
          await search.press('Enter');
          assert.equal(await search.inputValue(), '');
        }
        assert.equal(await page.locator('.place-chip').count(), 2);
        assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(inCities));
        assert.deepEqual(new URL(page.url()).searchParams.get('miejsce').split(',').sort(), [...cities].sort());
        await search.fill('nieistniejace miasto');
        assert.equal(await page.locator('[data-place-missing]').isVisible(), true);
        await search.fill('');
        if (viewport === PHONE) await page.locator('[data-place-submit]').click();
        await page.reload();
        assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(inCities));
        if (viewport === PHONE) await page.locator('[data-open-places]').click();
        await page.locator('.place-chip').first().click();
        assert.equal(await page.locator('.place-chip').count(), 1);
        await assertNoOverflow(page);
      });
    });
  }

  test('a region replaces its cities and a city replaces its region', async () => {
    const { city, voivodeship } = openOffers[0];
    await withPage({ viewport: DESKTOP }, async (page) => {
      await page.goto(`${site.url}/?miejsce=${city}`);
      const region = page.locator(`[name="miejsce"][value="woj-${voivodeship}"]`);
      const cityBox = page.locator(`[name="miejsce"][value="${city}"]`);
      await region.check();
      assert.equal(await cityBox.isChecked(), false);
      await cityBox.check();
      assert.equal(await region.isChecked(), false);
      assert.equal(new URL(page.url()).searchParams.get('miejsce'), city);
    });
  });

  test('a city without offers leads to its results', async (context) => {
    await withPage({ viewport: DESKTOP }, async (page) => {
      await page.goto(site.url);
      const quietCity = page.locator('[data-quiet-city]').first();
      if (!await page.locator('[data-quiet-city]').count()) {
        context.skip('every city has an offer today');
        return;
      }
      await page.locator('[data-place-search]').fill(await quietCity.getAttribute('data-quiet-city'));
      assert.equal(await quietCity.isVisible(), true);
      assert.equal(await page.locator('[data-place-missing]').isVisible(), false);
    });
  });

  test('the page is dark, and the light theme is remembered', async () => {
    const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await withPage({ viewport: DESKTOP }, async (page) => {
      await page.goto(site.url);
      assert.equal(await background(page), 'rgb(27, 26, 22)');
      await page.getByRole('button', { name: 'Jasny motyw' }).click();
      assert.equal(await background(page), 'rgb(255, 255, 255)');
      await page.goto(`${site.url}/jak-kupic/`);
      assert.equal(await background(page), 'rgb(255, 255, 255)');
      await page.getByRole('button', { name: 'Ciemny motyw' }).click();
      assert.equal(await background(page), 'rgb(27, 26, 22)');
    });
  });

  test('offers without a price are announced, shown on request and kept in the URL', async (context) => {
    const cheap = openOffers.filter(({ price_pln: price }) => price !== null && price <= 200_000);
    const unknown = openOffers.filter(({ price_pln: price }) => price === null);
    if (!unknown.length) {
      context.skip('every offer has a price today');
      return;
    }
    await withPage({}, async (page) => {
      await page.goto(`${site.url}/?cena=200000`);
      assert.equal((await idsInOrder(page)).length, cheap.length);
      assert.match(await page.locator('[data-result-line]').textContent(), new RegExp(`Ukryto ${unknown.length} ofert[ęy]? bez ceny w danych`));
      await page.getByRole('button', { name: 'Pokaż', exact: true }).click();
      const shownIds = await idsInOrder(page);
      assert.deepEqual([...shownIds].sort(), sortedIds([...cheap, ...unknown]));
      await page.reload();
      assert.deepEqual(await idsInOrder(page), shownIds);
    });
  });

  test('an empty result offers to remove each active filter', async () => {
    await withPage({}, async (page) => {
      await page.goto(`${site.url}/?typ=mieszkania&pow=90000`);
      assert.equal(await page.locator('[data-empty-result]').isVisible(), true);
      assert.equal(await page.locator('[data-offer-timetable]').isVisible(), false);
      const flats = openOffers.filter((offer) => group(offer) === 'mieszkania');
      const remove = page.getByRole('button', { name: /^Usuń: powierzchnia/ });
      assert.match(await remove.textContent(), new RegExp(`\\(${flats.length} ofert`));
      await remove.click();
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(flats));
    });
  });

  test('keyboard sorts by price with missing prices last', async () => {
    await withPage({}, async (page) => {
      await page.goto(site.url);
      const button = page.locator('[data-sort="cena"]');
      await button.focus();
      for (const [key, direction, sign] of [['Enter', 'ascending', 1], ['Space', 'descending', -1]]) {
        await page.keyboard.press(key);
        assert.equal(await page.locator('[role="columnheader"][aria-sort]').getAttribute('aria-sort'), direction);
        const prices = await page.locator('[data-sorted-list] .offer-row').evaluateAll((rows) => rows.map((row) => row.dataset.price ?? null));
        const known = prices.filter((price) => price !== null).map(Number);
        assert.deepEqual(prices.slice(known.length).filter((price) => price !== null), []);
        assert.ok(known.length > 1 && known.every((price, index) => index === 0 || (price - known[index - 1]) * sign >= 0));
      }
      assert.equal(await button.evaluate((element) => element === document.activeElement), true);
    });
  });

  test('phone dialog filters, counts, closes with Back and does not overflow', async () => {
    await withPage({ viewport: PHONE }, async (page) => {
      await page.goto(site.url);
      await page.locator('[data-open-filters]').click();
      await page.locator('[name="wadium"]').check();
      await page.locator('[name="pow"]').fill('50');
      await assertNoOverflow(page);
      const expected = openOffers.filter((offer) => offer.deposit_deadline && offer.area_m2 >= 50);
      assert.ok((await page.locator('[data-apply-filters]').textContent()).startsWith(`Pokaż ${expected.length} ofert`));
      await page.locator('[data-apply-filters]').click();
      assert.equal(await page.locator('[data-filter-dialog]').isVisible(), false);
      assert.equal((await page.locator('[data-filter-count]').textContent()).trim(), '(2)');
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(expected));
      await page.goBack();
      assert.equal((await idsInOrder(page)).length, openOffers.length);
    });
  });

  test('a later clock hides past offers and warns about old data', async () => {
    const dates = [...new Set(openOffers.map(({ date }) => date))].sort();
    const laterDay = dates[Math.min(5, dates.length - 1)];
    await withPage({}, async (page) => {
      await page.clock.setFixedTime(new Date(`${laterDay}T22:30:00Z`));
      const warsawDay = warsawDate(new Date(`${laterDay}T22:30:00Z`));
      await page.goto(site.url);
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(openOffers.filter(({ date }) => date >= warsawDay)));
      const days = await page.locator('.offer-row--today').evaluateAll((rows) => rows.map((row) => [row.dataset.date, row.querySelector('[data-field="when"]').textContent]));
      assert.equal(days.length, openOffers.filter(({ date }) => date === warsawDay).length);
      assert.ok(days.every(([date, when]) => date === warsawDay && when === 'dzisiaj'));
      await page.clock.setFixedTime(new Date(`${addDays(today, 400)}T12:00:00Z`));
      await page.reload();
      assert.equal(await page.locator('.offer-row').count(), 0);
      assert.equal(await page.locator('[data-stale-warning]').isVisible(), true);
      assert.match(await page.locator('[data-empty-result]').textContent(), /Nie mamy teraz ofert/);
    });
  });

  test('without JavaScript all offers are readable and filters are hidden', async () => {
    await withPage({ javaScriptEnabled: false }, async (page) => {
      await page.goto(site.url);
      assert.equal(await page.locator('.offer-row').count(), feed.offers.length);
      assert.equal(await page.locator('[data-filter-form]').isVisible(), false);
      assert.equal(await page.locator('[data-save]').first().isVisible(), false);
    });
  });

  test('saving with the keyboard works across home, offer page and saved list', async () => {
    const offer = openOffers.find((candidate) => !isUncertain(candidate));
    await withPage({ viewport: PHONE }, async (page) => {
      await page.goto(site.url);
      await page.locator(`.offer-row[data-offer-id="${offer.id}"] [data-save]`).focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('[data-saved-count]').first().textContent(), '(1)');
      await page.goto(`${site.url}${offer.page_url}`);
      assert.equal(await page.locator('[data-ticket-actions] [data-save]').getAttribute('aria-pressed'), 'true');
      await page.goto(`${site.url}/zapisane/`);
      const row = page.locator('[data-group="upcoming"] .offer-row');
      await row.waitFor();
      assert.equal(await row.locator('[data-field="title"]').getAttribute('href'), offer.page_url);
      assert.equal(await row.locator('[data-field="change"]').textContent(), '');
      await assertNoOverflow(page);
      await row.getByRole('button', { name: /^Usuń/ }).click();
      await page.locator('[data-empty-list]').waitFor();
      assert.deepEqual(await savedItems(page), []);
      await page.getByRole('button', { name: 'Cofnij' }).click();
      await row.waitFor();
      assert.equal((await savedItems(page)).length, 1);
    });
  });

  test('saved list shows changes, results, missing offers and a legacy key', async () => {
    const [changed, renamed] = openOffers.filter(({ price_pln: price }) => price !== null);
    const oldId = `${changed.city}:p:stary klucz|1|`;
    await withPage({}, async (page) => {
      await page.route('**/data/offers.json', (route) => route.fulfill({ json: { ...feed, offers: [changed, { ...renamed, legacy_ids: [oldId] }] } }));
      await page.route('**/data/testowo/properties.json', (route) => route.fulfill({ json: { properties: [
        { key: 'polna|1|2', legacy_keys: ['stara polna|1|2'], street: 'Polna', building: '1', apt: '2', kind: 'mieszkalny', listings: [
          { date: '2026-02-10', outcome: 'sold', starting_price_pln: 100000, final_price_pln: 133000 },
          { date: '2025-10-10', outcome: 'unsold', starting_price_pln: 120000 }] },
        { key: 'lesna|3|', street: 'Leśna', building: '3', kind: 'mieszkalny', listings: [{ date: '2026-03-05', outcome: 'unsold', starting_price_pln: 90000 }] },
      ] } }));
      await storeItems(page, [
        snapshotOf(changed, { price_pln: changed.price_pln + 5000, date: '2026-03-01' }),
        snapshotOf(renamed, { id: oldId }),
        { id: 'testowo:p:stara polna|1|2' }, { id: 'testowo:p:lesna|3|' }, { id: 'testowo:p:brak|9|' }, { id: 'nieznane:l:dz|1' },
      ]);
      await page.locator('[data-group="finished"] .offer-row').waitFor();
      const change = (id) => page.locator(`.offer-row[data-offer-id="${id}"] [data-field="change"]`).textContent();
      assert.equal(await change(changed.id), `Nowy termin: ${formatDate(changed.date)} (wcześniej 1 marca 2026). Nowa cena: ${formatPln(changed.price_pln)} (wcześniej ${formatPln(changed.price_pln + 5000)}).`);
      assert.equal(await change('testowo:p:stara polna|1|2'), `Sprzedane za ${formatPln(133000)}, przetarg 10 lutego 2026.`);
      assert.equal(await change('testowo:p:lesna|3|'), 'Bez nabywcy 5 marca 2026. Brak nowego terminu w danych.');
      assert.equal(await change('testowo:p:brak|9|'), 'Nie znaleziono w aktualnych danych.');
      assert.match(await change('nieznane:l:dz|1'), /Nie udało się pobrać danych tego miasta/);
      assert.equal(await page.locator('[data-group="upcoming"] .offer-row').count(), 2);
      assert.ok((await savedItems(page)).some(({ id }) => id === renamed.id));
      assert.equal(await page.locator('[data-retry]').isVisible(), true);
      assert.doesNotMatch(await page.locator('main').innerText(), /null|undefined|NaN/);
    });
  });

  test('a sold property can be saved from its page and appears as finished', async (context) => {
    const sold = await findSoldProperty();
    if (!sold) {
      context.skip('no sold property in cities with offers');
      return;
    }
    await withPage({}, async (page) => {
      await page.goto(`${site.url}${sold.pageUrl}`);
      await page.locator('[data-ticket-actions] [data-save]').click();
      await page.goto(`${site.url}/zapisane/`);
      const row = page.locator('[data-group="finished"] .offer-row');
      await row.waitFor();
      assert.equal(await row.getAttribute('data-offer-id'), sold.id);
      assert.equal(await row.locator('[data-field="title"]').getAttribute('href'), sold.pageUrl);
      assert.match(await row.locator('[data-field="change"]').textContent(), /^Sprzedane/);
    });
  });

  test('the link back to the offers keeps the filters', async () => {
    await withPage({}, async (page) => {
      await page.goto(`${site.url}/?typ=mieszkania&sort=cena`);
      const filteredIds = await idsInOrder(page);
      await page.locator('[data-sorted-list] .offer-row__title').first().click();
      await page.waitForURL((url) => url.pathname !== '/', { waitUntil: 'load' });
      await page.locator('.crumbs a', { hasText: 'Oferty' }).click();
      await page.waitForURL((url) => url.pathname === '/', { waitUntil: 'load' });
      assert.equal(new URL(page.url()).search, '?typ=mieszkania&sort=cena');
      assert.deepEqual(await idsInOrder(page), filteredIds);
      await page.goto(`${site.url}/miasta/`);
      await page.goto(`${site.url}${openOffers[0].page_url}`);
      assert.equal(await page.locator('.crumbs a', { hasText: 'Oferty' }).getAttribute('href'), '/');
    });
  });

  test('the first screen of an offer shows a deposit date that has passed', async (context) => {
    const offer = openOffers.find(({ date, deposit_deadline: deadline }) => deadline && deadline < date && deadline >= today);
    if (!offer) {
      context.skip('no offer with a known deposit date');
      return;
    }
    await withPage({ viewport: PHONE }, async (page) => {
      const state = page.locator('[data-deposit-state]');
      await page.goto(`${site.url}${offer.page_url}`);
      assert.equal(await state.textContent(), '');
      await page.clock.setFixedTime(new Date(`${addDays(offer.deposit_deadline, 1)}T12:00:00Z`));
      await page.reload();
      assert.equal(await state.textContent(), 'Termin minął.');
      const box = await state.boundingBox();
      assert.ok(box.y + box.height <= PHONE.height);
    });
  });

  test('keyboard focus is never hidden under the sticky bars', async () => {
    for (const viewport of [PHONE, DESKTOP]) {
      await withPage({ viewport }, async (page) => {
        await page.goto(site.url);
        await page.locator('[data-month] .offer-row__title').nth(Math.min(30, openOffers.filter((offer) => !isUncertain(offer)).length - 1)).focus();
        for (let step = 0; step < 20; step += 1) {
          await page.keyboard.press('Shift+Tab');
          const isVisible = await page.evaluate(() => {
            const focused = document.activeElement;
            if (!focused.closest('.offer-row')) return true;
            const { left, top, width } = focused.getBoundingClientRect();
            return focused.contains(document.elementFromPoint(left + width / 2, top + 2));
          });
          assert.ok(isVisible, `step ${step} at ${viewport.width}px`);
        }
      });
    }
  });

  test('a page without its own script shows the saved count', async () => {
    await withPage({}, async (page) => {
      await storeItems(page, [snapshotOf(openOffers[0])]);
      await page.goto(`${site.url}/jak-kupic/`);
      assert.equal(await page.locator('[data-saved-count]').first().textContent(), '(1)');
    });
  });

  test('city page hides past offers and keeps earlier results', async () => {
    const { city } = openOffers[0];
    const cityOffers = openOffers.filter((offer) => offer.city === city);
    await withPage({ viewport: PHONE }, async (page) => {
      await page.goto(`${site.url}/${city}/`);
      assert.deepEqual((await idsInOrder(page)).sort(), sortedIds(cityOffers));
      const resultCount = await page.locator('.history-row').count();
      await page.clock.setFixedTime(new Date(`${addDays(today, 400)}T12:00:00Z`));
      await page.reload();
      assert.equal(await page.locator('.offer-row').count(), 0);
      assert.equal(await page.locator('.history-row').count(), resultCount);
      assert.match(await page.locator('main').innerText(), /Nie mamy teraz ofert z terminem w przyszłości/);
    });
  });

  test('saved list survives a failed data request', async () => {
    await withPage({}, async (page) => {
      await page.route('**/data/offers.json', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
      await storeItems(page, [snapshotOf(openOffers[0])]);
      await page.locator('.offer-row').waitFor();
      assert.match(await page.locator('[data-list-notice]').innerText(), /Nie udało się pobrać aktualnych danych/);
      await page.unroute('**/data/offers.json');
      await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
      await page.locator('[data-list-notice]').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('[data-group="upcoming"] .offer-row').count(), 1);
    });
  });

  test('blocked storage gives a clear message', async () => {
    await withPage({}, async (page, context) => {
      await context.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
      const offer = openOffers.find((candidate) => !isUncertain(candidate));
      await page.goto(site.url);
      const row = page.locator(`.offer-row[data-offer-id="${offer.id}"]`);
      await row.locator('[data-save]').click();
      assert.match(await row.getByRole('alert').textContent(), /Nie udało się zapisać/);
      assert.equal(await row.locator('[data-save]').getAttribute('aria-pressed'), 'false');
      await page.goto(`${site.url}/zapisane/`);
      assert.match(await page.locator('[data-list-notice]').innerText(), /blokuje pamięć/);
    });
  });

  test('a shared list is shown without changing the own list until it is added', async () => {
    const [own, ...shared] = openOffers.slice(0, 3);
    await withPage({}, async (page) => {
      await storeItems(page, [snapshotOf(own)]);
      await page.goto('about:blank');
      await page.goto(createListLink(shared, site.url));
      await page.locator('.offer-row').first().waitFor();
      assert.equal(await page.locator('.offer-row').count(), 2);
      assert.equal((await savedItems(page)).length, 1);
      await page.getByRole('button', { name: 'Dodaj do moich zapisanych' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.offer-row').length === 3);
      assert.equal(new URL(page.url()).hash, '');
      await page.goto('about:blank');
      await page.goto(`${site.url}/zapisane/#lista=<img src=x onerror=alert(1)>`);
      assert.match(await page.locator('[data-shared-text]').textContent(), /uszkodzony/);
      assert.equal(await page.locator('.offer-row').count(), 0);
    });
  });

  test('the skip link keeps a shared list open', async () => {
    await withPage({}, async (page) => {
      await page.goto(createListLink(openOffers.slice(0, 2), site.url));
      await page.locator('.offer-row').first().waitFor();
      await page.locator('.skip-link').focus();
      await page.keyboard.press('Enter');
      await page.waitForURL('**/zapisane/#tresc');
      assert.equal(await page.locator('.offer-row').count(), 2);
      assert.equal(await page.locator('[data-shared-notice]').isVisible(), true);
    });
  });

  test('a shared list cannot be added before the current data is known', async () => {
    await withPage({}, async (page) => {
      await page.route('**/data/offers.json', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
      await page.goto(createListLink(openOffers.slice(0, 1), site.url));
      await page.locator('.offer-row').waitFor();
      const addButton = page.getByRole('button', { name: 'Dodaj do moich zapisanych' });
      assert.equal(await addButton.isDisabled(), true);
      await page.unroute('**/data/offers.json');
      await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
      await page.waitForFunction(() => !document.querySelector('[data-save-shared]').disabled);
      await addButton.click();
      await page.waitForFunction(() => window.location.hash === '');
      await page.locator('.offer-row').waitFor();
      assert.equal(await page.locator('[data-field="change"]').first().textContent(), '');
    });
  });

  test('home recognises an offer that was saved under an earlier key', async (context) => {
    const offer = openOffers.find((candidate) => candidate.legacy_ids.length > 0);
    if (!offer) {
      context.skip('no open offer has an earlier key');
      return;
    }
    await withPage({}, async (page) => {
      await storeItems(page, [{ ...snapshotOf(offer), id: offer.legacy_ids[0] }]);
      await page.goto(`${site.url}/`);
      const row = page.locator(`.offer-row[data-offer-id="${offer.id}"]`);
      assert.equal(await row.locator('[data-save]').getAttribute('aria-pressed'), 'true');
    });
  });

  test('offer page and saved list download calendar files', async () => {
    const offer = openOffers.find((candidate) => !candidate.deposit_deadline && daysBetween(today, candidate.date) > 15);
    const download = async (page, button) => {
      const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
      return { name: file.suggestedFilename(), text: (await readFile(await file.path(), 'utf8')).replaceAll('\r\n ', '') };
    };
    await withPage({ viewport: PHONE }, async (page) => {
      await page.goto(`${site.url}${offer.page_url}`);
      const single = await download(page, page.locator('[data-calendar]'));
      assert.match(single.name, /^przetarg-[a-z0-9-]+\.ics$/);
      assert.ok(single.text.includes(`DTSTART;VALUE=DATE:${offer.date.replaceAll('-', '')}`));
      assert.ok(single.text.includes(`DTSTART;VALUE=DATE:${addDays(offer.date, -14).replaceAll('-', '')}`));
      assert.ok(single.text.includes('To przypomnienie\\, nie termin.'));
      await page.locator('[data-ticket-actions] [data-save]').click();
      await page.goto(`${site.url}/zapisane/`);
      await page.locator('.offer-row').waitFor();
      const list = await download(page, page.locator('[data-download-calendar]'));
      assert.equal(list.name, 'zapisane-przetargi.ics');
      assert.equal(list.text.match(/BEGIN:VEVENT/g).length, single.text.match(/BEGIN:VEVENT/g).length);
    });
  });

  test('offer page shows the action bar after the ticket and marks a past auction', async () => {
    const offer = openOffers[openOffers.length - 1];
    await withPage({ viewport: PHONE }, async (page) => {
      await page.goto(`${site.url}${offer.page_url}`);
      assert.equal(await page.locator('[data-action-bar]').isVisible(), false);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.locator('[data-action-bar]').waitFor();
      await assertNoOverflow(page);
      await page.clock.setFixedTime(new Date(`${addDays(offer.date, 1)}T12:00:00Z`));
      await page.reload();
      assert.match(await page.locator('[data-ticket]').textContent(), /Termin minął, wynik nieznany/);
      assert.equal(await page.locator('[data-countdown]').textContent(), 'wczoraj');
      assert.equal(await page.locator('[data-calendar]').isVisible(), false);
    });
  });
});
