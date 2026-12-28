import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  assertValidFeed, buildOffersFeed, citySlugs, entryState, feedSummaryLines, hasLabel, landDisplay, loadCorrections,
  indexCorrections, lowestValidBid, offerCountWarning, pastRounds, procedureFromUrl, propertyDisplay, showsCostBlock, statutoryDepositRange,
} from '../../scripts/lib/offers.mjs';
import {
  addMonths, daysBetween, formatArea, formatCount, formatDate, formatNumber, formatPln, formatPricePerSquareMetre,
  isCalendarDate, monthLabel, monthLocative, relativeDay, shortWeekday, warsawDate,
} from '../../scripts/lib/polish-format.mjs';

const TODAY = '2026-12-28';
const NOTICE = 'https://demo.test/przetarg-ustny-nieograniczony';
const HEALTHY_META = {
  source_checks: {
    property: { last_success_at: '2026-12-27T10:00:00.000Z' },
    land: { last_success_at: '2026-12-27T10:00:00.000Z' },
  },
};

const listing = (extra = {}) => ({
  date: '2027-02-01', round: 2, kind: 'mieszkalny', outcome: 'active',
  starting_price_pln: 165_000, area_m2: 50, detail_url: NOTICE, ...extra,
});
const property = (listings, extra = {}) => ({
  key: 'polna|1|2', street: 'Polna', street_norm: 'polna', building: '1', apt: '2', kind: 'mieszkalny', listings, ...extra,
});
const plot = (listings, extra = {}) => ({
  key: 'dz|kłodnica|744/17', kind: 'grunt', dzialka_nr: '744/17', obreb: 'Kłodnica', address_raw: 'ul. Litewska',
  parcels: [{ nr: '744/17' }], listings: listings.map((row) => ({ ...row, kind: undefined })), ...extra,
});
const build = ({ properties = [], plots = [], active = [], meta = HEALTHY_META, corrections = [] } = {}) => {
  const result = buildOffersFeed({
    cities: [{ city: { id: 'demo', label: 'Demo', voivodeship: 'slaskie' }, properties, plots, active, meta }],
    corrections, today: TODAY, generatedAt: '2026-12-27T11:00:00.000Z',
  });
  assertValidFeed(result, { today: TODAY });
  return result;
};
const onlyOffer = (input) => {
  const { feed } = build(input);
  assert.equal(feed.offers.length, 1);
  return feed.offers[0];
};
const offerFrom = (listingExtra, propertyExtra) => onlyOffer({ properties: [property([listing(listingExtra)], propertyExtra)] });
const labelCodes = (offer) => offer.labels.map((label) => label.code);
const correction = (extra) => ({
  city: 'demo', stream: 'property', key: 'polna|1|2', date: null, value: null,
  reason: 'test', source_url: NOTICE, checked_on: TODAY, ...extra,
});

test('a complete open listing becomes an offer with every contract field', () => {
  assert.deepEqual(offerFrom({ wadium_deadline: '2027-01-25', viewing_date: '2027-01-12' }), {
    id: 'demo:p:polna|1|2', legacy_ids: [], city: 'demo', city_label: 'Demo', voivodeship: 'slaskie', kind: 'mieszkalny',
    title: 'ul. Polna 1/2', place: null, area_m2: 50, land_area_m2: null, price_pln: 165_000, price_m2: 3_300,
    date: '2027-02-01', deposit_deadline: '2027-01-25', deposit_pln: null, viewing_date: '2027-01-12', published_date: null,
    round: 2, labels: [], share: null, history: [], notice_url: NOTICE, page_url: '/demo/polna-1-2/',
    source_checked_at: '2026-12-27T10:00:00.000Z',
  });
});

const exclusionCases = [
  ['not_active', { outcome: 'announced' }],
  ['undated', { date: null }],
  ['undated', { date: '2027-02-30' }],
  ['past', { date: '2026-12-27' }],
  ['too_far', { date: '2027-12-29' }],
  ['no_url', { detail_url: 'javascript:void(0)' }],
  ['no_url', { detail_url: undefined }],
  ['no_place', {}, { street: '', building: '' }],
  ['price_out_of_range', { starting_price_pln: 999 }],
  ['price_out_of_range', { starting_price_pln: 100_000_001 }],
];

for (const [reason, listingExtra, propertyExtra] of exclusionCases) {
  test(`${reason} excludes the listing ${JSON.stringify(listingExtra)}`, () => {
    const { feed } = build({ properties: [property([listing(listingExtra)], propertyExtra)] });
    assert.equal(feed.offers.length, 0);
    assert.equal(feed.excluded[reason], 1);
  });
}

test('today, the last day of the horizon and the price limits are included', () => {
  for (const extra of [{ date: TODAY }, { date: '2027-12-28' }, { starting_price_pln: 1_000 }, { starting_price_pln: 100_000_000 }]) {
    assert.ok(offerFrom(extra));
  }
});

test('each stream needs its own successful check from the last seven days', () => {
  const metaCheckedOn = (day) => ({ source_checks: { property: { last_success_at: `${day}T10:00:00Z` } } });
  const input = { properties: [property([listing()])] };
  assert.equal(build({ ...input, meta: metaCheckedOn('2026-12-21') }).feed.offers.length, 1);
  assert.equal(build({ ...input, meta: metaCheckedOn('2026-12-20') }).feed.excluded.stale_source, 1);
  assert.equal(build({ ...input, meta: {} }).feed.excluded.stale_source, 1);
  assert.equal(build({ plots: [plot([listing()])], meta: metaCheckedOn('2026-12-27') }).feed.excluded.stale_source, 1);
});

test('a parcel number or a raw address is enough to name a place', () => {
  assert.equal(onlyOffer({ plots: [plot([listing()], { address_raw: null })] }).title, 'Działka 744/17, Kłodnica');
  const addressOnly = { key: 'addr|ul. błonie', dzialka_nr: null, parcels: [], address_raw: 'ul. Błonie' };
  assert.equal(onlyOffer({ plots: [plot([listing()], addressOnly)] }).title, 'Działka, ul. Błonie');
});

test('unknown values are null and never zero', () => {
  const offer = offerFrom({ starting_price_pln: 0, area_m2: 0, round: null, wadium_deadline: '', viewing_date: undefined });
  for (const field of ['price_pln', 'area_m2', 'price_m2', 'round', 'deposit_deadline', 'viewing_date', 'deposit_pln', 'share']) {
    assert.equal(offer[field], null, field);
  }
  assert.equal(showsCostBlock(offer), false);
});

test('dates after the auction are not trusted as deposit or viewing dates', () => {
  const offer = offerFrom({ wadium_deadline: '2027-02-02', viewing_date: '2027-02-02' });
  assert.equal(offer.deposit_deadline, null);
  assert.equal(offer.viewing_date, null);
});

test('a share is read from fields, notes and corrections but not from the word in a URL', () => {
  const lodzUrl = 'https://bip.uml.lodz.pl/sprzedaz-lokali-mieszkalnych-wraz-z-udzialem-w-prawie-wlasnosci-gruntu';
  const wholeFlat = offerFrom({ detail_url: lodzUrl });
  assert.equal(wholeFlat.share, null);
  assert.equal(wholeFlat.price_m2, 3_300);
  const shares = [
    offerFrom({ share: '24/100' }),
    offerFrom({ notes: ['Cena dotyczy udziału 24/100 w nieruchomości.'] }),
    onlyOffer({ properties: [property([listing()])], corrections: [correction({ action: 'set_share', value: '24/100' })] }),
  ];
  for (const offer of shares) {
    assert.equal(offer.share, '24/100');
    assert.equal(offer.price_m2, null);
    assert.equal(offer.labels[0].text, 'Udział 24/100');
  }
});

test('a share that is not smaller than the whole is ignored and a correction can clear a share', () => {
  assert.equal(offerFrom({ share: '640/100' }).share, null);
  const corrections = [correction({ action: 'set_share', value: null })];
  const cleared = onlyOffer({ properties: [property([listing({ share: '24/100' })])], corrections });
  assert.deepEqual([cleared.share, cleared.price_m2, cleared.labels], [null, 3_300, []]);
});

test('reviewed corrections can set the kind and the full list of parcels', () => {
  const unknownKind = property([listing({ kind: 'unknown' })], { kind: 'unknown' });
  const flat = onlyOffer({ properties: [unknownKind], corrections: [correction({ action: 'set_kind', value: 'mieszkalny' })] });
  assert.deepEqual([flat.kind, flat.price_m2], ['mieszkalny', 3_300]);
  const land = { stream: 'land', key: 'dz|kłodnica|744/17' };
  const corrections = [correction({ ...land, action: 'set_parcels', value: { numbers: ['744/17', '744/18'], area_m2: 900 } })];
  const offer = onlyOffer({ plots: [plot([listing()])], corrections });
  assert.deepEqual([offer.title, offer.area_m2, offer.price_m2, labelCodes(offer)], ['Działki 744/17 i 744/18, Kłodnica', 900, null, ['package']]);
  assert.equal(offer.page_url, '/demo/dzialka-klodnica-744-17/');
});

test('a property with only a raw address has a title and a page address', () => {
  const offer = offerFrom({}, { street: null, street_norm: null, building: null, apt: null, address_raw: 'Rynek 5' });
  assert.deepEqual([offer.title, offer.page_url], ['Rynek 5', '/demo/rynek-5/']);
});

test('the procedure is read from the notice URL', () => {
  const restricted = (url) => procedureFromUrl(url).restricted;
  assert.equal(restricted('https://demo.test/przetarg-ograniczony'), true);
  for (const word of ['nieograniczony', 'nie-ograniczony', 'nie_ograniczony', 'nie%20ograniczony']) {
    assert.equal(restricted(`https://demo.test/przetarg-${word}`), false, word);
  }
  assert.equal(restricted('https://demo.test/nieograniczone-i-ograniczone'), true);
  assert.equal(procedureFromUrl('https://demo.test/%E0%A4%A').restricted, false);
  assert.deepEqual(labelCodes(offerFrom({ detail_url: 'https://demo.test/spoldzielcze-prawo' })), ['cooperative']);
  assert.equal(procedureFromUrl('https://demo.test/sprzedaz-spoldzielczego-wlasnosciowego-prawa-do-lokalu').cooperative, true);
  for (const street of ['lokal-przy-ul-spoldzielczej-5', 'ul-spoldzielcza-5-prawo-wlasnosci']) {
    assert.equal(procedureFromUrl(`https://demo.test/${street}`).cooperative, false, street);
  }
  assert.deepEqual(labelCodes(offerFrom({ detail_url: 'https://demo.test/przetarg-pisemny-nieograniczony' })), ['written']);
  const negotiations = offerFrom({ detail_url: 'https://demo.test/zaproszenie_do_udzialu_w_rokowaniach' });
  assert.equal(hasLabel(negotiations, 'negotiations'), true);
  assert.equal(showsCostBlock(negotiations), false);
  assert.equal(showsCostBlock(offerFrom()), true);
});

test('a package of parcels has a label and no price per square metre', () => {
  const several = onlyOffer({ plots: [plot([listing()], { dzialka_nr: '1, 2', parcels: [{ nr: '1' }, { nr: '2' }] })] });
  const noted = onlyOffer({ plots: [plot([listing({ notes: ['parse: multi-parcel notice (4 działki)'] })])] });
  for (const offer of [several, noted]) {
    assert.deepEqual(labelCodes(offer), ['package']);
    assert.equal(offer.price_m2, null);
  }
});

test('price per square metre is hidden for buildings, unknown kinds and values outside the limits', () => {
  assert.equal(offerFrom({ kind: 'zabudowana' }).price_m2, null);
  assert.equal(offerFrom({ kind: 'unknown' }, { kind: 'unknown' }).price_m2, null);
  assert.equal(offerFrom({ starting_price_pln: 14_000 }).price_m2, null);
  assert.equal(offerFrom({ starting_price_pln: 1_300_000 }).price_m2, null);
  assert.equal(offerFrom({ starting_price_pln: 1_250_000 }).price_m2, 25_000);
  const landPrice = (starting_price_pln, extra) => onlyOffer({ plots: [plot([listing({ starting_price_pln })], extra)] }).price_m2;
  assert.equal(landPrice(5_000), 100);
  assert.equal(landPrice(300_000), null);
  assert.equal(landPrice(5_000, { zoning: 'zabudowana' }), null);
});

test('with two valid dates the row with a deposit deadline wins, otherwise the earliest', () => {
  const later = listing({ date: '2027-02-15', wadium_deadline: '2027-02-09' });
  const withDeadline = build({ properties: [property([listing(), later])] });
  assert.equal(withDeadline.feed.offers[0].date, '2027-02-15');
  assert.deepEqual(labelCodes(withDeadline.feed.offers[0]), ['two_dates']);
  assert.equal(withDeadline.feed.excluded.second_date, 1);
  assert.ok(withDeadline.log.some((line) => line.startsWith('two auction dates')));
  const withoutDeadline = onlyOffer({ properties: [property([listing({ date: '2027-02-15' }), listing()])] });
  assert.equal(withoutDeadline.date, '2027-02-01');
});

test('an excluded date disappears from the offer and later from its history', () => {
  const corrections = [correction({ action: 'exclude', date: '2027-02-01' })];
  const properties = [property([listing(), listing({ date: '2027-02-15' })])];
  const { feed, log } = build({ properties, corrections });
  assert.equal(feed.offers[0].date, '2027-02-15');
  assert.deepEqual(labelCodes(feed.offers[0]), []);
  assert.equal(feed.excluded.correction, 1);
  assert.deepEqual(log, []);
  const city = { city: { id: 'demo', label: 'Demo' }, properties, meta: { source_checks: { property: { last_success_at: '2027-02-04' } } } };
  const later = buildOffersFeed({ cities: [city], corrections, today: '2027-02-05', generatedAt: '2027-02-05' });
  assert.deepEqual(later.feed.offers[0].history, []);
});

test('a reviewed duplicate is removed and its id leads to the kept offer', () => {
  const kept = property([listing()], { key: 'kept|1|2', street: 'Kept' });
  const duplicate = property([listing()], { legacy_keys: ['older|1|2'] });
  const corrections = [correction({ action: 'duplicate_of', value: 'kept|1|2' })];
  const { feed, counts } = build({ properties: [duplicate, kept], corrections });
  assert.deepEqual(feed.offers.map((offer) => offer.id), ['demo:p:kept|1|2']);
  assert.deepEqual(feed.offers[0].legacy_ids, ['demo:p:polna|1|2', 'demo:p:older|1|2']);
  assert.equal(feed.excluded.duplicate, 1);
  assert.deepEqual(counts.openProperties, { total: 2, offers: 1, excluded: { duplicate: 1 } });
});

test('a duplicate stays when the kept property has no open offer', () => {
  const kept = property([listing({ date: '2026-01-10' })], { key: 'kept|1|2' });
  const corrections = [correction({ action: 'duplicate_of', value: 'kept|1|2' })];
  assert.equal(onlyOffer({ properties: [property([listing()]), kept], corrections }).id, 'demo:p:polna|1|2');
});

test('equal date, price and area is logged and never merged', () => {
  const { feed, log } = build({ properties: [property([listing()]), property([listing()], { key: 'polna|1|3', apt: '3' })] });
  assert.equal(feed.offers.length, 2);
  assert.equal(log.filter((line) => line.startsWith('equal date, price and area')).length, 1);
});

test('a correction can replace the display name without changing the id or the address', () => {
  const corrections = [correction({ action: 'set_display', value: { title: 'ul. Nowa 1/2' } })];
  const offer = onlyOffer({ properties: [property([listing()])], corrections });
  assert.equal(offer.title, 'ul. Nowa 1/2');
  assert.equal(offer.page_url, '/demo/polna-1-2/');
});

test('a correction without a matching row is logged as stale and changes nothing', () => {
  const corrections = [
    correction({ action: 'exclude', date: '2027-03-01' }),
    correction({ action: 'exclude', key: 'missing|1|' }),
    correction({ action: 'duplicate_of', value: 'missing|1|' }),
    correction({ action: 'set_share', value: '1/2', city: 'elsewhere' }),
  ];
  const { feed, log } = build({ properties: [property([listing()])], corrections });
  assert.equal(feed.offers.length, 1);
  assert.equal(log.filter((line) => line.startsWith('stale correction')).length, 4);
});

test('the reviewed corrections file has complete and valid entries', () => {
  const corrections = loadCorrections(fileURLToPath(new URL('../../scripts/offer-corrections.json', import.meta.url)));
  assert.ok(indexCorrections(corrections).size > 0);
  for (const entry of corrections) {
    assert.deepEqual(Object.keys(entry), ['city', 'stream', 'key', 'date', 'action', 'value', 'reason', 'source_url', 'checked_on']);
    assert.match(entry.source_url, /^https?:\/\//);
    assert.ok(isCalendarDate(entry.checked_on) && entry.reason);
  }
  assert.throws(() => indexCorrections([correction({ action: 'merge' })]), /unknown correction action/);
});

test('the deposit state changes between eight and nine days before the auction', () => {
  const state = (extra) => entryState(offerFrom(extra), TODAY);
  assert.equal(state({ date: '2027-01-05' }), 'deposit_maybe_passed');
  assert.equal(state({ date: '2027-01-06' }), 'deposit_unknown');
  assert.equal(state({ date: '2027-01-05', wadium_deadline: TODAY }), 'open_known');
  assert.equal(state({ date: '2027-01-05', wadium_deadline: '2026-12-27' }), 'deposit_passed');
});

test('unsold rounds and rounds with an unknown result have different labels', () => {
  const earlier = (outcome, date = '2026-06-01') => listing({ outcome, date, round: 1 });
  const offerAfter = (...rows) => onlyOffer({ properties: [property([...rows, listing()])] });
  assert.deepEqual(offerAfter(earlier('unsold'), earlier('unsold', '2026-08-01')).labels.map((label) => label.text), ['Wcześniej bez nabywcy (2)']);
  assert.deepEqual(labelCodes(offerAfter(earlier('archived'))), ['unknown_result']);
  assert.deepEqual(labelCodes(offerAfter(earlier('active'))), ['unknown_result']);
  assert.deepEqual(labelCodes(offerAfter(earlier('announced'))), ['unknown_result']);
  const cancelled = offerAfter(earlier('cancelled'));
  assert.deepEqual([labelCodes(cancelled), cancelled.history[0].outcome], [[], 'cancelled']);
});

test('history keeps one row per day and prefers the published result', () => {
  const rounds = pastRounds([
    listing({ date: '2026-08-01', outcome: 'archived' }),
    listing({ date: '2026-08-01', outcome: 'sold', starting_price_pln: null, final_price_pln: 170_000, source_pdf: 'https://demo.test/wynik.pdf' }),
    listing({ date: '2026-06-01', outcome: 'unsold', starting_price_pln: 0 }),
    listing(),
  ], TODAY);
  assert.deepEqual(rounds, [
    { date: '2026-06-01', price_pln: null, final_price_pln: null, outcome: 'unsold', source_url: NOTICE },
    { date: '2026-08-01', price_pln: 165_000, final_price_pln: 170_000, outcome: 'sold', source_url: 'https://demo.test/wynik.pdf' },
  ]);
});

test('round one is hidden after an earlier date and inferred rounds are marked for the property page', () => {
  const earlier = listing({ date: '2026-06-01', outcome: 'unsold' });
  const contradictory = onlyOffer({ properties: [property([earlier, listing({ round: 1, round_source: 'inferred' })])] });
  assert.equal(contradictory.round, null);
  assert.equal(hasLabel(contradictory, 'inferred_round'), false);
  assert.equal(offerFrom({ round: 1 }).round, 1);
  assert.equal(offerFrom({ round: 'II' }).round, 2);
  assert.deepEqual(offerFrom({ round_source: 'inferred' }).labels, [{ code: 'inferred_round', text: 'Runda ustalona automatycznie', page_only: true }]);
});

test('active.json adds the deposit, the area and the publication date by key and date', () => {
  const activeRow = (extra) => ({ address: { key: 'polna|1|2' }, auction_date: '2027-02-01', wadium_pln: 16_500, area_m2: 51, published_date: '2026-12-01', starting_price_pln: 1, wadium_deadline: '2027-01-20', ...extra });
  const offerWith = (rowExtra, listingExtra) => onlyOffer({ properties: [property([listing({ area_m2: null, ...listingExtra })])], active: [activeRow(rowExtra)] });
  const joined = offerWith({});
  assert.deepEqual([joined.deposit_pln, joined.area_m2, joined.published_date], [16_500, 51, '2026-12-01']);
  assert.deepEqual([joined.price_pln, joined.deposit_deadline], [165_000, null]);
  assert.equal(offerWith({}, { area_m2: 50 }).area_m2, 50);
  assert.equal(offerWith({ wadium_pln: 0 }).deposit_pln, null);
  assert.equal(offerWith({ wadium_pln: 165_000 }).deposit_pln, null);
  const landArea = offerWith({}, { land_area_m2: 51 });
  assert.deepEqual([landArea.area_m2, landArea.land_area_m2], [null, 51]);
  const otherDate = build({ properties: [property([listing()])], active: [activeRow({ auction_date: '2027-02-02' })] });
  assert.equal(otherDate.feed.offers[0].deposit_pln, null);
  assert.equal(otherDate.feed.excluded.unmatched_active, 1);
});

test('the lowest valid bid adds one percent rounded up to full tens', () => {
  assert.equal(lowestValidBid(165_000), 166_650);
  assert.equal(lowestValidBid(165_001), 166_661);
  assert.equal(lowestValidBid(100_100), 101_110);
  assert.equal(lowestValidBid(null), null);
  assert.deepEqual(statutoryDepositRange(165_000), { minimum: 8_250, maximum: 33_000 });
  assert.equal(statutoryDepositRange(null), null);
});

test('display names are cleaned and grammatical endings are not touched', () => {
  const titleOf = (street, building, apt) => propertyDisplay({ street, building, apt }).title;
  assert.equal(titleOf('ul.Wołodyjowskiego', '8', '6'), 'ul. Wołodyjowskiego 8/6');
  assert.equal(titleOf('ul. ul. Polna', '8', null), 'ul. Polna 8');
  assert.equal(titleOf('Mikołaja Reja nr', '19', '8'), 'ul. Mikołaja Reja 19/8');
  assert.equal(titleOf('Plac Nowy Targ', '14', '2'), 'Plac Nowy Targ 14/2');
  assert.equal(titleOf('Armii Krajowej', '4', '11'), 'ul. Armii Krajowej 4/11');
});

test('land names lose description fragments and keep parcel, precinct and street', () => {
  const display = (extra) => landDisplay({ key: 'x', parcels: [], dzialka_nr: null, obreb: null, address_raw: null, ...extra }, 'Demo');
  const placeOf = (address_raw) => display({ dzialka_nr: '1', obreb: 'Kłodnica', address_raw }).place;
  for (const tail of ['w sąsiedztwie sieci', 'na której stoi schron', 'oraz na której', 'poprzez drogę', 'tereny zielone', 'niezabudowana', 'klasy VI', 'zapewniony dojazd', 'deszczowej oraz sanitarnej']) {
    assert.equal(placeOf(`ul. Szantowa ${tail}`), 'ul. Szantowa', tail);
  }
  assert.equal(placeOf(`ul. ${'Długa '.repeat(12)}`), null);
  assert.equal(display({ dzialka_nr: '162/3', obreb: '0004 Kazimierz', address_raw: 'dz. nr 162/3, obręb 0004 Kazimierz' }).title, 'Działka 162/3, Kazimierz');
  assert.deepEqual(display({ dzialka_nr: '40/11', obreb: 'nr 10', address_raw: 'ul. Leśna' }), { title: 'Działka 40/11, ul. Leśna', place: 'obręb 10' });
  assert.equal(display({ dzialka_nr: '5', obreb: 'Demo' }).title, 'Działka 5');
  assert.equal(display({ dzialka_nr: '1, 2, 3, 4, 0' }).title, 'Działki 1, 2 i 2 inne');
  assert.equal(display({ street: 'Żołnierska 57', address_raw: 'Żołnierska 57' }).title, 'ul. Żołnierska 57');
});

test('colliding addresses get a key hash that does not depend on the order', () => {
  const first = property([], { key: 'polna|1|2' });
  const second = property([], { key: 'polna|1/2|', building: '1/2', apt: null });
  const slugsOf = (items) => Object.fromEntries(citySlugs(items).property);
  assert.deepEqual(slugsOf([first, second]), slugsOf([second, first]));
  assert.equal(new Set(Object.values(slugsOf([first, second]))).size, 2);
  assert.ok(Object.values(slugsOf([first, second])).some((slug) => /^polna-1-2-[0-9a-f]{8}$/.test(slug)));
  assert.equal(citySlugs([], [plot([])]).land.get('dz|kłodnica|744/17'), 'dzialka-klodnica-744-17');
});

test('a property address never takes the address of a month page', () => {
  assert.match(citySlugs([property([], { street: '2026', street_norm: '2026', building: '12', apt: null })]).property.get('polna|1|2'), /^2026-12-[0-9a-f]{8}$/);
});

test('legacy keys become legacy ids unless a current property uses the key', () => {
  const properties = [property([listing()], { legacy_keys: ['old|1|2', 'polna|1|3'] }), property([], { key: 'polna|1|3' })];
  assert.deepEqual(onlyOffer({ properties }).legacy_ids, ['demo:p:old|1|2']);
});

test('counts add up and code errors fail validation', () => {
  const result = build({ properties: [property([listing(), listing({ outcome: 'sold', date: '2026-01-01' })])], plots: [plot([listing({ date: '2028-01-01' })])] });
  assert.equal(result.counts.rows, 3);
  assert.match(feedSummaryLines(result)[1], /^open properties: 2 = 1 offers \+ excluded \(too_far 1\)$/);
  const [offer] = result.feed.offers;
  const withOffers = (offers) => ({ ...result, feed: { ...result.feed, offers } });
  assert.throws(() => assertValidFeed(withOffers([offer, offer]), { today: TODAY }), /duplicate id/);
  assert.throws(() => assertValidFeed(withOffers([{ ...offer, price_pln: 0 }]), { today: TODAY }), /empty or zero value/);
  assert.throws(() => assertValidFeed(withOffers([{ ...offer, share: undefined }]), { today: TODAY }), /empty or zero value/);
  assert.throws(() => assertValidFeed(result, { today: '2027-02-02' }), /past date/);
  assert.throws(() => assertValidFeed(result, { today: TODAY, hasPage: () => false }), /no built page/);
});

test('a drop of more than forty percent is only a warning', () => {
  assert.equal(offerCountWarning(100, 60), null);
  assert.equal(offerCountWarning(null, 60), null);
  assert.equal(offerCountWarning(100, 59), 'offer count fell from 100 to 59');
});

test('Polish formatting does not depend on locale data', () => {
  assert.equal(formatNumber(1_234_567.5, 2), '1\u00a0234\u00a0567,5');
  assert.equal(formatNumber(0.001, 2), '0');
  assert.equal(formatPln(165_000), '165\u00a0000 zł');
  assert.equal(formatPln(1_250.5), '1\u00a0250,50 zł');
  assert.equal(formatPln(null), 'brak danych');
  assert.equal(formatArea(43.33), '43,33 m²');
  assert.equal(formatPricePerSquareMetre(5_031), '5\u00a0031 zł/m²');
  const offersText = (count) => formatCount(count, 'oferta', 'oferty', 'ofert');
  assert.deepEqual([1, 2, 5, 12, 22, 112].map(offersText), ['1 oferta', '2 oferty', '5 ofert', '12 ofert', '22 oferty', '112 ofert']);
  assert.equal(formatDate(TODAY), '28 grudnia 2026');
  assert.equal(monthLabel('2027-01'), 'styczeń 2027');
  assert.equal(monthLocative('2027-01'), 'styczniu 2027');
  assert.equal(shortWeekday(TODAY), 'pon.');
  assert.deepEqual(['2026-12-28', '2026-12-29', '2027-01-25'].map((date) => relativeDay(date, TODAY)), ['dzisiaj', 'jutro', 'za 28 dni']);
});

test('calendar helpers handle month ends and the Warsaw time zone', () => {
  assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
  assert.equal(addMonths('2026-12-31', 2), '2027-02-28');
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
  assert.equal(isCalendarDate('2027-02-29'), false);
  assert.equal(warsawDate(new Date('2026-12-28T23:30:00Z')), '2026-12-29');
  assert.equal(warsawDate(new Date('2027-07-01T22:30:00Z')), '2027-07-02');
});
