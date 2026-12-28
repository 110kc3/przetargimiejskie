import {
  citySlugs, FEED_HORIZON_MONTHS, hasFreshSource, indexCorrections, landBaseSlug, offerId, pagePath, slugify, sourceCheckedAt,
} from './offers.mjs';
import { addMonths, isCalendarDate } from './polish-format.mjs';
import { createRecord, LAND_PAGES_SINCE, needsLandPage } from './property-record.mjs';

export const FIRST_MONTH = '2025-01';
export const MIN_ARCHIVED_AUCTIONS = 10;

const SOURCE_STREAMS = ['property', 'land'];
const isScheduled = (listing, today) =>
  (listing.outcome === 'active' || listing.outcome === 'announced') && isCalendarDate(listing.date) && listing.date >= today;

export const countScheduledProperties = (properties, today) =>
  properties.filter((property) => (property.listings || []).some((listing) => isScheduled(listing, today))).length;

function hasListingSinceLaunch({ properties, plots }, today) {
  const horizon = addMonths(today, FEED_HORIZON_MONTHS);
  return [...properties, ...plots].some((item) => (item.listings || []).some(({ date }) =>
    isCalendarDate(date) && date >= LAND_PAGES_SINCE && date <= horizon));
}

export function sourceStatus(meta, city, today) {
  const checks = meta.source_checks || {};
  const monitored = SOURCE_STREAMS.filter((stream) => checks[stream] && checks[stream].status !== 'not_monitored');
  const stale = monitored.filter((stream) => !hasFreshSource(meta, stream, today));
  const successDates = (streams) => streams.map((stream) => sourceCheckedAt(meta, stream)).filter(Boolean).sort();
  const cityCheck = meta.last_successful_source_check_at ?? city.last_successful_source_check_at ?? null;
  return {
    monitored,
    stale,
    isHealthy: monitored.length > 0 && stale.length === 0,
    lastSuccessAt: successDates(stale)[0] ?? successDates(monitored).at(-1) ?? cityCheck,
  };
}

function groupByMonth(records, today) {
  const entriesByMonth = new Map();
  for (const record of records) {
    for (const round of record.rounds) {
      const month = round.date?.slice(0, 7);
      if (!month || month < FIRST_MONTH || month > today.slice(0, 7)) continue;
      entriesByMonth.set(month, [...(entriesByMonth.get(month) ?? []), { record, round }]);
    }
  }
  for (const entries of entriesByMonth.values()) entries.sort((first, second) => first.round.date.localeCompare(second.round.date));
  return new Map([...entriesByMonth].sort(([first], [second]) => second.localeCompare(first)));
}

function buildCityModel(loadedCity, { offerById, correctionIndex, today }) {
  const { city, properties, plots, meta } = loadedCity;
  const slugs = citySlugs(properties, plots);
  const recordsOf = (stream, items) => items.map((item) => createRecord({
    city, stream, item, slug: slugs[stream].get(item.key),
    offer: offerById.get(offerId(city.id, stream, item.key)), correctionIndex, today,
  }));
  const allRecords = [...recordsOf('property', properties), ...recordsOf('land', plots)];
  const recordByKey = new Map(allRecords.map((record) => [`${record.stream}:${record.item.key}`, record]));
  const keptRecordOf = (record) => (record.offer ? undefined : recordByKey.get(`${record.stream}:${record.duplicateOf}`));
  const isPublished = (record) => record.stream === 'property' || needsLandPage(record.item, record.offer);
  const records = allRecords.filter((record) => !keptRecordOf(record) && isPublished(record));
  const duplicates = allRecords.filter((record) => keptRecordOf(record) && isPublished(keptRecordOf(record)));
  return {
    city,
    path: `/${city.id}/`,
    records,
    duplicates: duplicates.map((record) => ({ record, kept: keptRecordOf(record) })),
    offers: records.map((record) => record.offer).filter(Boolean),
    months: groupByMonth(records.filter((record) => record.stream === 'property'), today),
    source: sourceStatus(meta, city, today),
    meta,
  };
}

export function buildCityModels({ loadedCities, offers, corrections, baselineCities, today }) {
  const offerById = new Map(offers.map((offer) => [offer.id, offer]));
  const citiesWithOffer = new Set(offers.map((offer) => offer.city));
  const correctionIndex = indexCorrections(corrections);
  const isPublished = (loadedCity) => {
    const { city, properties } = loadedCity;
    const auctionCount = countScheduledProperties(properties, today) + (city.archived_auctions || 0);
    return (properties.length > 0 && auctionCount >= MIN_ARCHIVED_AUCTIONS)
      || baselineCities.has(city.id) || citiesWithOffer.has(city.id) || hasListingSinceLaunch(loadedCity, today);
  };
  return loadedCities.filter(isPublished).map((loadedCity) => buildCityModel(loadedCity, { offerById, correctionIndex, today }));
}

const slugFromKey = (stream, key) => (stream === 'land' ? landBaseSlug({ key }) : slugify(key));

export function findMovedPaths(cityModels) {
  const moved = new Map();
  for (const { city, records, duplicates } of cityModels) {
    const targets = [
      ...duplicates.map(({ record, kept }) => ({ path: record.page_url, kept })),
      ...records.flatMap((record) => (record.item.legacy_keys || [])
        .map((key) => ({ path: pagePath(city.id, slugFromKey(record.stream, key)), kept: record }))),
    ];
    for (const { path, kept } of targets) moved.set(path, { path: kept.page_url, label: `${kept.title}, ${city.label}` });
  }
  return moved;
}
