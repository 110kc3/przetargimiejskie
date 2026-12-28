import {
  applyFactCorrections, correctionFor, displayFor, isParcelPackage, listingSourceUrl, listingsAfterCorrections, offerId,
  pagePath, pastRounds, positiveNumber, pricePerSquareMetre, shareOf,
} from './offers.mjs';
import { addDays, isCalendarDate } from './polish-format.mjs';

export const LAND_PAGES_SINCE = '2026-12-28';

const CONCLUDED_OUTCOMES = new Set(['sold', 'unsold', 'archived']);
const KNOWN_RESULTS = new Set(['sold', 'unsold', 'cancelled', 'no_winner']);

const isConcluded = (listing) => CONCLUDED_OUTCOMES.has(listing.outcome);
const byDate = (first, second) => first.date.localeCompare(second.date);
const isOver = (listing, today) => (isConcluded(listing) ? listing.date <= today : listing.date < today);

function listingRound(listing, outcome) {
  return {
    date: isCalendarDate(listing.date) ? listing.date : null,
    price_pln: positiveNumber(listing.starting_price_pln),
    final_price_pln: outcome === 'sold' ? positiveNumber(listing.final_price_pln) : null,
    outcome,
    source_url: listingSourceUrl(listing),
  };
}

function concludedRounds(datedListings, today) {
  return pastRounds(datedListings.filter((listing) => isOver(listing, today)), addDays(today, 1));
}

function unconfirmedRounds(datedListings, offer, today) {
  const byDay = new Map(datedListings
    .filter((listing) => !isOver(listing, today) && listing.date !== offer?.date)
    .map((listing) => [listing.date, listingRound(listing, 'unconfirmed')]));
  return [...byDay.values()];
}

function undatedRounds(undatedListings, datedRounds) {
  const repeatsDatedRound = (round) => datedRounds.some((dated) =>
    dated.source_url === round.source_url && dated.price_pln === round.price_pln);
  return undatedListings
    .map((listing) => listingRound(listing, isConcluded(listing) ? listing.outcome : 'undated_notice'))
    .filter((round) => !repeatsDatedRound(round));
}

const currentRound = (offer) => ({ date: offer.date, price_pln: offer.price_pln, current: true, source_url: offer.notice_url });

export function buildRounds(listings, offer, today) {
  const dated = listings.filter((listing) => isCalendarDate(listing.date));
  const undated = listings.filter((listing) => !isCalendarDate(listing.date));
  const datedRounds = [
    ...concludedRounds(dated, today),
    ...unconfirmedRounds(dated, offer, today),
    ...(offer ? [currentRound(offer)] : []),
  ].sort(byDate);
  return [...undatedRounds(undated, datedRounds), ...datedRounds];
}

function closedStateOf(rounds, listings) {
  const unconfirmed = rounds.find((round) => round.outcome === 'unconfirmed');
  if (unconfirmed) return { state: 'unconfirmed', round: unconfirmed };
  const lastRound = rounds.at(-1);
  if (!lastRound) return { state: 'undated', round: null };
  if (KNOWN_RESULTS.has(lastRound.outcome)) return { state: lastRound.outcome, round: lastRound };
  if (lastRound.outcome === 'undated_notice') return { state: 'undated', round: lastRound };
  const wasAnnouncedOnly = listings.some((listing) => listing.date === lastRound.date && !isConcluded(listing));
  return { state: wasAnnouncedOnly ? 'past_unknown' : 'archived', round: lastRound };
}

const firstKnownKind = (kinds) => kinds.find((kind) => kind && kind !== 'unknown') ?? 'unknown';

function closedRecordOf({ rounds, listings, item, share, isPackage, stream }) {
  const { state, round } = closedStateOf(rounds, listings);
  const latestFirst = [...listings].reverse();
  const area = positiveNumber(item.area_m2) ?? latestFirst.map((listing) => positiveNumber(listing.area_m2)).find(Boolean) ?? null;
  const kind = firstKnownKind([item.kind, ...latestFirst.map((listing) => listing.kind)]);
  const price = round?.price_pln ?? null;
  return {
    state,
    kind,
    area_m2: area,
    date: round?.date ?? null,
    price_pln: price,
    price_m2: pricePerSquareMetre({ price, area, kind, stream, share, isPackage, isBuiltUp: item.zoning === 'zabudowana' }),
    final_price_pln: round?.final_price_pln ?? null,
    notice_url: round?.source_url ?? rounds.findLast(({ source_url: url }) => url)?.source_url ?? null,
  };
}

const wasRecentlyListed = (item) => (item.listings || []).some((listing) =>
  isCalendarDate(listing.date) && listing.date >= LAND_PAGES_SINCE);

export const needsLandPage = (item, offer) => Boolean(offer) || wasRecentlyListed(item);

export function createRecord({ city, stream, item: sourceItem, slug, offer, correctionIndex, today }) {
  const correction = correctionFor(correctionIndex, city.id, stream, sourceItem.key);
  const item = applyFactCorrections(sourceItem, correction);
  const listings = listingsAfterCorrections(item.listings, correction);
  const rounds = buildRounds(listings, offer, today);
  const latestListing = listings.at(-1) ?? {};
  const share = offer?.share ?? shareOf(item, latestListing, correction);
  const isPackage = isParcelPackage(item, latestListing);
  const facts = offer ?? closedRecordOf({ rounds, listings, item, share, isPackage, stream });
  return {
    ...facts,
    ...displayFor({ stream, item, cityLabel: city.label, correction }),
    id: offerId(city.id, stream, item.key),
    legacy_ids: offer?.legacy_ids ?? (item.legacy_keys || []).map((key) => offerId(city.id, stream, key)),
    city: city.id,
    city_label: city.label,
    voivodeship: city.voivodeship ?? null,
    page_url: pagePath(city.id, slug),
    share,
    isPackage,
    stream,
    item,
    offer: offer ?? null,
    duplicateOf: correction.duplicateOf,
    rounds,
  };
}

export function roundRate(record, round) {
  return pricePerSquareMetre({
    price: round.price_pln, area: record.area_m2, kind: record.kind, stream: record.stream,
    share: record.share, isPackage: record.isPackage, isBuiltUp: record.item.zoning === 'zabudowana',
  });
}
