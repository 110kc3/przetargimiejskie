import { test } from 'node:test';
import assert from 'node:assert/strict';

import { retireMisreadHistory, retireMisreadLand } from '../src/core/retired-history.js';
import { applyDurablePropertyHeals } from '../src/core/verified-heals.js';

const NOTICE = 'https://bip.kedzierzynkozle.pl/artykul/127/1/ogloszenie';
const property = (key, listings) => {
  const [street_norm, building, apt] = key.split('|');
  return { key, street: street_norm, street_norm, building, apt: apt || null, kind: 'mieszkalny', listings };
};
const row = (date, extra = {}) => ({ date, round: 1, kind: 'mieszkalny', outcome: 'archived', starting_price_pln: 1000, detail_url: NOTICE, ...extra });

test('office rows are removed and their stars point to the property from the same notice', () => {
  const healed = retireMisreadHistory([
    property('judyma|4|', [row('2026-06-16')]),
    property('targowa|7|5', [row('2026-06-16')]),
    property('anny|7|4', [row('2026-06-16', { detail_url: 'https://bip.kedzierzynkozle.pl/other' })]),
  ], 'kedzierzyn-kozle');
  assert.deepEqual(healed.map((p) => p.key), ['targowa|7|5', 'anny|7|4']);
  assert.deepEqual(healed[0].legacy_keys, ['judyma|4|']);
  assert.equal(healed[1].legacy_keys, undefined);
});

test('the repair is stable and leaves other cities alone', () => {
  const once = retireMisreadHistory([property('judyma|4|', [row('2026-06-16')]), property('targowa|7|5', [row('2026-06-16')])], 'kedzierzyn-kozle');
  assert.deepEqual(retireMisreadHistory(structuredClone(once), 'kedzierzyn-kozle'), once);
  const elsewhere = [property('judyma|4|', [row('2026-06-16')])];
  assert.deepEqual(retireMisreadHistory(elsewhere, 'gliwice'), elsewhere);
});

test('a false Chełm date is removed but a sale and a true date stay', () => {
  const url = 'https://umchelm.bip.lubelskie.pl/index.php?id=55&action=details&document_id=2339390';
  const healed = applyDurablePropertyHeals([property('wolynskiej|65A|5', [
    row('1997-08-21', { detail_url: url }),
    row('2026-09-08', { detail_url: url }),
    row('2021-06-21', { outcome: 'sold', detail_url: null }),
  ])], 'chelm', new Map());
  assert.deepEqual(healed[0].listings.map((l) => l.date), ['2021-06-21', '2026-09-08']);
});

test('office streets leave the land history', () => {
  const plots = retireMisreadLand([
    { key: 'addr|ul. judyma', address_raw: 'ul. Judyma', listings: [] },
    { key: 'dz|koźle|2104', address_raw: 'ul. Judyma', listings: [] },
    { key: 'dz|koźle|1', address_raw: 'ul. Targowa', listings: [] },
  ], 'kedzierzyn-kozle');
  assert.deepEqual(plots.map((p) => [p.key, p.address_raw]), [['dz|koźle|2104', null], ['dz|koźle|1', 'ul. Targowa']]);
});

test('misread plots leave the land history and the correct plot of the same sale stays', () => {
  const cases = {
    zgorzelec: ['dz|15/57, 15/58', 'dz|i|15/57'],
    krakow: ['addr|ul. chmielnej', 'dz|p-48|501/1, 501/2'],
    kwidzyn: ['dz|106/3', 'dz|0004|106/3, 107/4'],
    jarocin: ['dz|jarocin|1146/17', 'dz|jarocin|1146/17, 1070'],
    lubliniec: ['dz|240701', 'dz|1389'],
  };
  for (const [city, keys] of Object.entries(cases)) {
    const kept = retireMisreadLand(keys.map((key) => ({ key, address_raw: null, listings: [] })), city);
    assert.deepEqual(kept.map((plot) => plot.key), [keys[1]], city);
  }
});

test('a regulation number read as a house number leaves the Jarocin history', () => {
  const kept = retireMisreadHistory([
    property('malopolskiej oraz zarzadzenia nr|160|', [row('2026-11-04')]),
    property('malopolskiej|16|', [row('2026-11-04')]),
  ], 'jarocin');
  assert.deepEqual(kept.map((entry) => entry.key), ['malopolskiej|16|']);
});

test('a plot number read as an address leaves the Chojnice history', () => {
  const kept = retireMisreadHistory([
    property('nr|49|11', [row('2026-06-01')]),
    property('mlodziezowa|7|', [row('2026-06-02')]),
  ], 'chojnice');
  assert.deepEqual(kept.map((entry) => entry.key), ['mlodziezowa|7|']);
});
