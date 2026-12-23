import { rememberLegacyKeys } from './build-properties.js';
import { RETIRED_HISTORY } from './retired-history-data.js';

function sourcesOf(listing) {
  return [listing.detail_url, listing.source_pdf, listing.source_url].filter(Boolean);
}

function isRetired(rules, key, listing) {
  if (rules.keys?.includes(key)) return true;
  const sources = sourcesOf(listing);
  return Boolean(rules.rows?.some((row) =>
    row.key === key && row.date === (listing.date ?? null) && sources.includes(row.url)));
}

export function retireMisreadHistory(properties, cityId) {
  const rules = RETIRED_HISTORY[cityId];
  if (!rules) return properties;
  const kept = [];
  const retired = [];
  for (const property of properties) {
    const listings = [];
    for (const listing of property.listings) {
      if (isRetired(rules, property.key, listing)) retired.push({ property, listing });
      else listings.push(listing);
    }
    if (listings.length) kept.push(listings.length === property.listings.length ? property : { ...property, listings });
  }
  for (const { property, listing } of retired) {
    const sources = sourcesOf(listing);
    const reread = kept.filter((candidate) => candidate.key !== property.key
      && candidate.listings.some((row) => sourcesOf(row).some((url) => sources.includes(url))));
    for (const target of reread) rememberLegacyKeys(target, property);
  }
  if (retired.length) console.error(`${cityId}: retired ${retired.length} misread history row(s).`);
  return kept;
}

export function retireMisreadLand(plots, cityId) {
  const rules = RETIRED_HISTORY[cityId];
  if (!rules?.land_keys) return plots;
  return plots
    .filter((plot) => !rules.land_keys.includes(plot.key))
    .map((plot) => (rules.land_addresses?.includes(plot.address_raw) ? { ...plot, address_raw: null } : plot));
}
