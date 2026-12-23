import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardYears, crawlAll, parseBoardPage } from '../src/cities/strzelce-opolskie/crawl.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/remediation/strzelce-opolskie-board-${name}-20261223.html`, import.meta.url), 'utf8');
const TODAY = '2026-12-23';

const notice = ({ title, status, address, date }) => `<div id="text_content">${title} Status: ${status} Adres: ${address}
 Nr działki: 294/7 Powierzchnia: 0,1660 ha Cena wywoławcza: 100 000,00 zł Data przetargu: ${date} Pliki do pobrania <div id="div_up"></div>`;
const LAND_NOTICE = notice({
  title: 'Rokowania na sprzedaż działki nr 294/7', status: 'ogłoszony', address: '47-100 Kalinowice', date: '19 styczeń 2027',
});
const BUILDING_NOTICE = notice({
  title: 'Rokowania na sprzedaż nieruchomości zabudowanej przy ul. Strzeleckiej 33', status: 'rozstrzygnięty',
  address: 'ul. Strzelecka 33, 47-100 Rozmierka', date: '3 listopad 2026',
});

function source(overrides = {}) {
  const requested = [];
  const fetchText = async (url) => {
    requested.push(url);
    const reply = Object.entries({
      'ym=2026&lim=1': fixture('2026-2'), 'ym=2026': fixture('2026-1'), 'ym=2027': fixture('default'),
      'nieruchomosci,14': fixture('default'), ',14,1011': BUILDING_NOTICE, ...overrides,
    }).find(([part]) => url.endsWith(part))?.[1] ?? LAND_NOTICE;
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { fetchText, requested };
}

test('the default board shows one year only, so every recent year is read', () => {
  const html = fixture('default');
  assert.equal(parseBoardPage(html).selectedYear, 2027);
  assert.equal(parseBoardPage(html).notices.length, 1);
  assert.deepEqual(boardYears(html, TODAY), [2027, 2026]);
  assert.deepEqual(boardYears(html, '2027-08-01'), [2027]);
});

test('the pager of a year is followed to its last page', () => {
  const first = parseBoardPage(fixture('2026-1'));
  assert.equal(first.notices.length, 10);
  assert.equal(first.nextUrl, 'https://gzmk.pl/bw/index.php?id=14&ym=2026&lim=1');
  const second = parseBoardPage(fixture('2026-2'));
  assert.equal(second.notices.length, 9);
  assert.equal(second.nextUrl, null);
});

test('resolved notices of the previous year stay visible after the first notice of the next year', async () => {
  const { fetchText, requested } = source();
  const { records, valid_empty } = await crawlAll({ fetchText, todayIso: TODAY });
  assert.equal(records.length, 18);
  assert.equal(requested.filter((url) => /,14,\d+$/.test(url)).length, 18);
  const building = records.find((record) => record.detail_url.endsWith(',14,1011'));
  assert.equal(building.kind, 'zabudowana');
  assert.equal(building.status, 'rozstrzygniety');
  assert.equal(valid_empty, true);
});

test('a failed page, a failed notice or a changed list withholds the empty proof', async () => {
  const failures = [
    { 'ym=2026&lim=1': new Error('timeout') },
    { 'ym=2026': fixture('default') },
    { 'ym=2027': fixture('default').replace('<ul class="ul_">', '<ul class="new">') },
    { 'nieruchomosci,14': '<h1>Service unavailable</h1>' },
    { ',14,1020': new Error('timeout') },
    { ',14,1020': '<h1>Service unavailable</h1>' },
    { ',14,1020': notice({ title: 'Przetarg na sprzedaż działki nr 294/7', status: 'ogłoszony', address: '47-100 Kalinowice', date: 'wkrótce' }) },
  ];
  for (const overrides of failures) {
    const { fetchText } = source(overrides);
    assert.equal((await crawlAll({ fetchText, todayIso: TODAY })).valid_empty, false, Object.keys(overrides)[0]);
  }
});
