import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  archiveAllActive,
  archiveConcludedUndated,
  archivePastActive,
  listingFingerprint,
  mergeProperties,
} from '../src/core/merge-history.js';

const prop = (key, listings, extra = {}) => ({
  key, street: key.split('|')[0], street_norm: key.split('|')[0],
  building: key.split('|')[1], apt: key.split('|')[2] || null,
  kind: 'mieszkalny', listings, ...extra,
});
const L = (date, outcome, o = {}) => ({ date, round: o.round ?? 1, kind: 'mieszkalny', outcome, starting_price_pln: o.price ?? 100000, area_m2: o.area ?? null, ...o });

test('retains a property that disappeared from the fresh crawl', () => {
  const prev = [prop('a|1|2', [L('2024-01-01', 'sold')])];
  const fresh = [prop('b|3|4', [L('2026-01-01', 'active')])];
  const { properties, stats } = mergeProperties(prev, fresh);
  const keys = properties.map((p) => p.key).sort();
  assert.deepEqual(keys, ['a|1|2', 'b|3|4'], 'old property a kept, new b added');
  assert.equal(stats.kept_properties, 1);
});

test('retains an old listing absent from the fresh crawl, within a re-seen property', () => {
  const prev = [prop('a|1|2', [L('2024-01-01', 'unsold'), L('2024-06-01', 'sold')])];
  const fresh = [prop('a|1|2', [L('2026-01-01', 'active')])];
  const { properties } = mergeProperties(prev, fresh);
  const dates = properties[0].listings.map((l) => l.date).sort();
  assert.deepEqual(dates, ['2024-01-01', '2024-06-01', '2026-01-01'], 'all three retained');
});

test('fresh replaces same event in place (active→sold, area/price corrected, no dup)', () => {
  const prev = [prop('a|1|2', [L('2026-01-01', 'active', { area: null, price: null })])];
  const fresh = [prop('a|1|2', [L('2026-01-01', 'sold', { area: 52.4, price: 95000 })])];
  const { properties } = mergeProperties(prev, fresh);
  assert.equal(properties[0].listings.length, 1, 'same date+round+kind → single row, not duplicated');
  assert.equal(properties[0].listings[0].outcome, 'sold', 'fresh outcome wins');
  assert.equal(properties[0].listings[0].area_m2, 52.4, 'fresh area wins');
  assert.equal(properties[0].listings[0].starting_price_pln, 95000, 'fresh price wins');
});

test('fresh replacement retains secondary BIP provenance and owner scope', () => {
  const prev = [prop('a|1|2', [L('2026-01-01', 'archived', {
    bip_url: 'https://bip.example.test/auction', owner_type: 'state_treasury',
  })])];
  const fresh = [prop('a|1|2', [L('2026-01-01', 'sold', {
    source_pdf: 'https://results.example.test/result.pdf', price: 95000,
  })])];
  const { properties } = mergeProperties(prev, fresh);
  const [event] = properties[0].listings;
  assert.equal(event.outcome, 'sold', 'fresh result remains authoritative');
  assert.equal(event.bip_url, 'https://bip.example.test/auction');
  assert.equal(event.owner_type, 'state_treasury');
});

test('cached terminal result survives a lingering announcement-board row', () => {
  const prev = [prop('stanislawa staszica|1|7', [L('2026-08-19', 'unsold', {
    round: 3,
    source_pdf: 'https://results.example.test/walbrzych-2026-08-19.pdf',
    final_price_pln: null,
    unsold_reason: 'unknown',
  })])];
  const fresh = [prop('stanislawa staszica|1|7', [L('2026-08-19', 'archived', {
    round: 1,
    round_source: 'inferred',
    detail_url: 'https://board.example.test/staszica-1-7',
  })])];
  const { properties } = mergeProperties(prev, fresh);
  const [event] = properties[0].listings;
  assert.equal(event.outcome, 'unsold', 'result-backed outcome remains authoritative');
  assert.equal(event.round, 3, 'result-backed round is not downgraded by the board');
  assert.equal(event.source_pdf, 'https://results.example.test/walbrzych-2026-08-19.pdf');
  assert.equal(event.detail_url, 'https://board.example.test/staszica-1-7', 'board URL is still back-filled');
});

test('property-level area prefers fresh, propagates to listings', () => {
  const prev = [prop('a|1|2', [L('2024-01-01', 'sold')], { area_m2: null })];
  const fresh = [prop('a|1|2', [L('2026-01-01', 'active')], { area_m2: 40 })];
  const { properties } = mergeProperties(prev, fresh);
  assert.equal(properties[0].area_m2, 40);
  assert.ok(properties[0].listings.every((l) => l.area_m2 === 40));
});

test('empty previous → fresh passes through', () => {
  const fresh = [prop('a|1|2', [L('2026-01-01', 'active')])];
  const { properties, stats } = mergeProperties([], fresh);
  assert.equal(properties.length, 1);
  assert.equal(stats.kept_properties, 0);
});

test('fingerprint = date: stable across outcome/price/round changes', () => {
  assert.equal(listingFingerprint(L('2026-01-01', 'active', { round: 1, price: null })),
               listingFingerprint(L('2026-01-01', 'sold', { round: 1, price: 95000 })));
  assert.equal(listingFingerprint(L('2026-01-01', 'active', { round: 1 })),
               listingFingerprint(L('2026-01-01', 'active', { round: 2 })));
});

test('archivePastActive ages out retained past-dated actives, keeps future + dateless', () => {
  const prev = [prop('a|1|2', [L('2026-01-15', 'active')])];
  const fresh = [prop('b|3|4', [L('2026-12-01', 'active'), L(null, 'active')])];
  const { properties } = mergeProperties(prev, fresh);
  const n = archivePastActive(properties, '2026-06-09');
  assert.equal(n, 1);
  const a = properties.find((p) => p.key === 'a|1|2');
  assert.equal(a.listings[0].outcome, 'archived', 'past-dated retained row aged out');
  const b = properties.find((p) => p.key === 'b|3|4');
  assert.deepEqual(b.listings.map((l) => l.outcome), ['active', 'active'],
    'future-dated and dateless rows stay active');
});

test('archiveAllActive closes dated and dateless rows after a verified-empty live crawl', () => {
  const properties = [prop('a|1|2', [
    L('2026-12-01', 'active'),
    L(null, 'active'),
    L('2025-01-01', 'sold'),
  ])];
  assert.equal(archiveAllActive(properties), 2);
  assert.deepEqual(properties[0].listings.map((l) => l.outcome), [
    'archived', 'archived', 'sold',
  ]);
});

test('round derivation does not duplicate: null-round old + derived-round fresh → one row', () => {
  const prev = [prop('zwyciestwa|45|7', [
    L('2025-12-08', 'unsold', { round: null }),
    L('2026-01-26', 'unsold', { round: null }),
  ])];
  const fresh = [prop('zwyciestwa|45|7', [
    L('2025-12-08', 'unsold', { round: 1 }),
    L('2026-01-26', 'unsold', { round: 2 }),
  ])];
  const { properties } = mergeProperties(prev, fresh);
  assert.equal(properties[0].listings.length, 2, 'no duplication: 2 distinct dates, not 4');
  const byDate = Object.fromEntries(properties[0].listings.map((l) => [l.date, l.round]));
  assert.equal(byDate['2025-12-08'], 1, 'fresh derived round wins');
  assert.equal(byDate['2026-01-26'], 2);
});

test('null-twin: dateless row superseded by a dated row from the same source is dropped', () => {
  const url = 'https://eto.um.warszawa.pl/announcement/attachment/154506/256690';
  const prev = [prop('smocza|4|13', [L(null, 'active', { detail_url: url, price: null, area: 19.6 })])];
  const fresh = [prop('smocza|4|13', [L('2026-07-24', 'active', { detail_url: url, price: 340000, area: 19.6 })])];
  const { properties } = mergeProperties(prev, fresh);
  assert.equal(properties[0].listings.length, 1, 'null-twin collapsed to one row');
  assert.equal(properties[0].listings[0].date, '2026-07-24', 'the dated row survives');
  assert.equal(properties[0].listings[0].starting_price_pln, 340000);
});

test('null-twin guard: a dateless row with no dated twin from the same source is kept', () => {
  const prev = [prop('a|1|2', [L(null, 'active', { detail_url: 'u1' })])];
  const fresh = [prop('a|1|2', [L('2026-01-01', 'active', { detail_url: 'u2' })])];
  const { properties } = mergeProperties(prev, fresh);
  assert.equal(properties[0].listings.length, 2, 'distinct sources both kept');
});

const TODAY = '2026-12-23';
const undated = (extra = {}) => L(null, 'active', { detail_url: 'https://board.example.test/1', ...extra });
const boardRow = (key, url = 'https://board.example.test/1') => ({ address: { key }, auction_date: null, detail_url: url });
const otherBoardRow = boardRow('z|9|9', 'https://board.example.test/other');

test('an undated row closes when its deposit deadline is long past', () => {
  const properties = [prop('a|1|2', [undated({ wadium_deadline: '2026-06-08' })])];
  assert.equal(archiveConcludedUndated(properties, { todayIso: TODAY }).archived, 1);
  assert.equal(properties[0].listings[0].outcome, 'archived');
});

test('an undated row closes when the same price was already sold, also on the live board', () => {
  const sale = L('2025-02-11', 'sold', { price: 564000, final_price_pln: 778320 });
  const properties = [prop('a|1|2', [sale, undated({ price: 564000 })])];
  const result = archiveConcludedUndated(properties, { currentListings: [boardRow('a|1|2'), otherBoardRow], todayIso: TODAY });
  assert.equal(result.archived, 1);
  assert.deepEqual(result.openListings, [otherBoardRow]);
  assert.deepEqual(properties[0].listings[0], sale, 'the sale is untouched');
});

test('an undated row that is still on the board stays active', () => {
  const properties = [prop('a|1|2', [
    L('2024-01-01', 'sold', { price: 50000 }), L('2025-01-01', 'unsold'), undated({ missing_since: '2026-12-01' }),
  ])];
  const result = archiveConcludedUndated(properties, { currentListings: [boardRow('a|1|2')], todayIso: TODAY });
  assert.equal(result.archived, 0);
  assert.equal(result.openListings.length, 1);
  assert.equal(properties[0].listings[2].outcome, 'active');
  assert.ok(!('missing_since' in properties[0].listings[2]));
});

test('an undated row missing from the board closes only after the grace period', () => {
  const properties = [prop('a|1|2', [undated()])];
  const crawl = (todayIso) => archiveConcludedUndated(properties, { currentListings: [otherBoardRow], todayIso }).archived;
  assert.equal(crawl('2026-12-23'), 0);
  assert.equal(properties[0].listings[0].missing_since, '2026-12-23');
  assert.equal(crawl('2026-12-24'), 0);
  assert.equal(crawl('2026-12-26'), 1);
});

test('an empty board is no proof that an undated row is gone', () => {
  const properties = [prop('a|1|2', [undated()])];
  assert.equal(archiveConcludedUndated(properties, { currentListings: [], todayIso: TODAY }).archived, 0);
  assert.ok(!('missing_since' in properties[0].listings[0]));
});

test('dated rows are never touched', () => {
  const properties = [prop('a|1|2', [L('2027-01-10', 'active', { wadium_deadline: '2026-01-01' })])];
  assert.equal(archiveConcludedUndated(properties, { currentListings: [otherBoardRow], todayIso: TODAY }).archived, 0);
});

test('an archived undated row reopens when the board lists it again', () => {
  const { properties } = mergeProperties(
    [prop('a|1|2', [undated({ outcome: 'archived' })])],
    [prop('a|1|2', [undated()])],
  );
  assert.deepEqual(properties[0].listings.map((l) => l.outcome), ['active']);
});

test('an undated notice published more than six months ago leaves the open list', () => {
  const properties = [prop('a|1|2', [undated()]), prop('b|3|4', [undated({ detail_url: 'https://board.example.test/2' })])];
  const old = { ...boardRow('a|1|2'), published_date: '2018-03-23' };
  const recent = { ...boardRow('b|3|4', 'https://board.example.test/2'), published_date: '2026-09-11' };
  const oldWithoutAddress = { address: null, auction_date: null, published_date: '2023-01-25', detail_url: 'https://board.example.test/3' };
  const oldWithDate = { ...boardRow('c|5|6'), auction_date: '2027-01-10', published_date: '2026-01-01' };
  const result = archiveConcludedUndated(properties, { currentListings: [old, recent, oldWithoutAddress, oldWithDate], todayIso: TODAY });
  assert.deepEqual(result.openListings, [recent, oldWithDate]);
  assert.deepEqual(properties.map((property) => property.listings[0].outcome), ['archived', 'active']);
});

const mergeRow = (previousRow, freshRow, extra = {}) => mergeProperties(
  [prop('a|1|2', [previousRow])], [prop('a|1|2', [freshRow], extra)],
).properties[0];

test('a crawl that reads less of a notice keeps the known values', () => {
  const known = L('2027-01-20', 'active', { round: 3, price: 120000, wadium_deadline: '2027-01-12', viewing_date: '2027-01-10', share: '1/2' });
  const poor = { date: '2027-01-20', round: null, kind: 'unknown', outcome: 'active', starting_price_pln: null, area_m2: null, wadium_deadline: null, viewing_date: null };
  const merged = mergeRow(known, poor, { kind: 'unknown' });
  assert.equal(merged.kind, 'mieszkalny');
  const [row] = merged.listings;
  assert.deepEqual(
    [row.kind, row.round, row.starting_price_pln, row.wadium_deadline, row.viewing_date, row.share],
    ['mieszkalny', 3, 120000, '2027-01-12', '2027-01-10', '1/2'],
  );
});

test('a round counted from history does not replace the round in the notice', () => {
  const merged = mergeRow(L('2027-01-20', 'active', { round: 3 }), L('2027-01-20', 'active', { round: 1, round_source: 'inferred' }));
  assert.equal(merged.listings[0].round, 3);
  assert.equal(merged.listings[0].round_source, undefined);
});

test('a deposit deadline of an earlier auction is not restored', () => {
  const merged = mergeRow(L('2027-01-25', 'active', { wadium_deadline: '2026-10-13' }), L('2027-01-25', 'active', { wadium_deadline: null }));
  assert.equal(merged.listings[0].wadium_deadline, null);
});
