import test from 'node:test';
import assert from 'node:assert/strict';
import { isCalendarDate } from '../src/core/auction-dates.js';
import { applySourceCorrections } from '../src/core/source-corrections.js';

test('a case number is not a calendar date', () => {
  assert.equal(isCalendarDate('2026-02-40'), false);
  assert.equal(isCalendarDate('2026-02-29'), false);
  assert.equal(isCalendarDate('2028-02-29'), true);
  assert.equal(isCalendarDate('2026-03-05'), true);
});

test('the first Jeziorna 15 auction in Gniezno gets the date from its notice', () => {
  const [property] = applySourceCorrections([{ key: 'jeziorna|15|', listings: [
    { date: '2026-02-40', outcome: 'archived', detail_url: 'https://bip.gniezno.eu/wiadomosci/11287/wiadomosc/862537/sprzedaz__ul_jeziorna_15_wm684022026' },
  ] }], 'gniezno');
  assert.equal(property.listings[0].date, '2026-03-05');
});
