import { test } from 'node:test';
import assert from 'node:assert/strict';

import { alignActiveIdentities, healStreetVariants } from '../src/core/build-properties.js';
import { mergeProperties } from '../src/core/merge-history.js';

const URL_ONE = 'https://source.example.test/1';
const property = (key, extra = {}) => {
  const [street_norm, building, apt] = key.split('|');
  return {
    key, street: street_norm, street_norm, building, apt: apt || null, kind: 'mieszkalny',
    listings: [{ date: '2027-01-14', round: 1, kind: 'mieszkalny', outcome: 'active', detail_url: URL_ONE }],
    ...extra,
  };
};
const listing = (key) => {
  const [street_norm, building, apt] = key.split('|');
  return {
    address: { street: street_norm, street_norm, building, apt: apt || null, key, warning: null },
    auction_date: '2027-01-14', detail_url: URL_ONE,
  };
};

test('a folded street keeps its old key for saved stars', () => {
  const [folded] = healStreetVariants([property('targowa|7|5'), property('targowej|7|5')]);
  assert.equal(folded.key, 'targowa|7|5');
  assert.deepEqual(folded.legacy_keys, ['targowej|7|5']);
});

test('an active listing takes the healed key of its property', () => {
  const active = [listing('targowej|7|5')];
  assert.equal(alignActiveIdentities(active, [property('targowa|7|5', { legacy_keys: ['targowej|7|5'] })]), 1);
  assert.equal(active[0].address.key, 'targowa|7|5');
  assert.equal(active[0].address.street_norm, 'targowa');
});

test('a listing is left alone when its key is live or the target is ambiguous', () => {
  const live = [listing('targowa|7|5')];
  assert.equal(alignActiveIdentities(live, [property('targowa|7|5')]), 0);
  const ambiguous = [listing('office|1|')];
  const targets = [property('a|1|1', { legacy_keys: ['office|1|'] }), property('b|2|2', { legacy_keys: ['office|1|'] })];
  assert.equal(alignActiveIdentities(ambiguous, targets), 0);
  assert.equal(ambiguous[0].address.key, 'office|1|');
});

test('legacy keys survive a merge with a later crawl', () => {
  const { properties } = mergeProperties(
    [property('targowa|7|5', { legacy_keys: ['old|7|5'] })],
    [property('targowa|7|5', { legacy_keys: ['targowej|7|5'] })],
  );
  assert.deepEqual(properties[0].legacy_keys, ['old|7|5', 'targowej|7|5']);
});

test('an active listing finds its healed property by notice, date and unit when no old key is stored', () => {
  const active = [listing('mikolowskiej|20|2')];
  const properties = [property('mikolowska|20|2'), property('mikolowska|20|14')];
  assert.equal(alignActiveIdentities(active, properties), 1);
  assert.equal(active[0].address.key, 'mikolowska|20|2');
  assert.deepEqual(properties[0].legacy_keys, ['mikolowskiej|20|2']);
  assert.equal(properties[1].legacy_keys, undefined);
});
