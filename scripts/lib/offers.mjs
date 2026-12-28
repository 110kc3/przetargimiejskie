import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, addMonths, daysBetween, isCalendarDate, pluralForm } from './polish-format.mjs';

export const FEED_SCHEMA_VERSION = 1;
export const DEPOSIT_WARNING_DAYS = 8;
export const SOURCE_MAX_AGE_DAYS = 7;
export const FEED_HORIZON_MONTHS = 12;

const MIN_PRICE_PLN = 1_000;
const MAX_PRICE_PLN = 100_000_000;
const PREMISES_PRICE_PER_M2 = [300, 25_000];
const LAND_PRICE_PER_M2 = [1, 5_000];
const KINDS_WITHOUT_PRICE_PER_M2 = new Set(['zabudowana', 'unknown']);
const MAX_LOCATION_LENGTH = 60;
const MAX_SLUG_LENGTH = 80;
const MAX_LISTED_PARCELS = 3;
const COUNT_DROP_WARNING_RATIO = 0.4;
const STREAMS = { property: 'p', land: 'l' };
const CORRECTION_ACTIONS = new Set(['exclude', 'duplicate_of', 'set_share', 'set_display', 'set_kind', 'set_parcels']);
const EXCLUSION_REASONS = [
  'not_active', 'undated', 'past', 'too_far', 'no_url', 'no_place', 'stale_source',
  'correction', 'price_out_of_range', 'second_date', 'duplicate',
];
const ROMAN_ROUNDS = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const LOCATION_TAIL = /\s*(?:w sąsiedztwie|na której|oraz na|poprzez|tereny|niezabudowan|klasy|zapewniony|deszczowej).*$/iu;
const LOCATION_PREFIX = /^(?:rejon\s+)?(?:ul\.|al\.|pl\.|os\.|(?:aleja|aleje|plac|osiedle|rynek|bulwar|skwer)(?=\s|$))/iu;
const OUTCOME_CERTAINTY = { sold: 4, unsold: 3, no_winner: 2, cancelled: 2, archived: 1 };
const MONTH_SLUG = /^\d{4}-\d{2}$/;

export const positiveNumber = (value) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);
const trimmedText = (value) => String(value ?? '').trim();
const collapseSpaces = (value) => trimmedText(value).replace(/\s+/g, ' ');
const isHttpUrl = (value) => /^https?:\/\//i.test(trimmedText(value));
const sum = (values) => values.reduce((total, value) => total + value, 0);
const byDate = (left, right) => left.date.localeCompare(right.date);

export const offerId = (cityId, stream, key) => `${cityId}:${STREAMS[stream]}:${key}`;

export function slugify(value) {
  const full = String(value ?? '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (full.length <= MAX_SLUG_LENGTH) return full;
  const cut = full.slice(0, MAX_SLUG_LENGTH);
  return (cut.slice(0, cut.lastIndexOf('-')) || cut).replace(/-+$/, '');
}

const propertyBaseSlug = ({ street_norm: normalizedStreet, street, building, apt, address_raw: rawAddress }) =>
  slugify([normalizedStreet || street, building, apt].filter(Boolean).join(' ')) || slugify(rawAddress) || 'nieruchomosc';
export const landBaseSlug = (plot) => slugify(plot.key.replace(/^dz\|/, 'dzialka ').replace(/^addr\|/, 'grunt ')) || 'dzialka';
const keyHash = (key) => createHash('sha256').update(key).digest('hex').slice(0, 8);

function assignSlugs(items, baseSlugOf, takenSlugs) {
  const slugByKey = new Map();
  for (const item of [...items].sort((left, right) => (left.key < right.key ? -1 : 1))) {
    const base = baseSlugOf(item);
    const slug = takenSlugs.has(base) || MONTH_SLUG.test(base) ? `${base}-${keyHash(item.key)}` : base;
    takenSlugs.add(slug);
    slugByKey.set(item.key, slug);
  }
  return slugByKey;
}

export function citySlugs(properties = [], plots = []) {
  const takenSlugs = new Set();
  return {
    property: assignSlugs(properties, propertyBaseSlug, takenSlugs),
    land: assignSlugs(plots, landBaseSlug, takenSlugs),
  };
}

export const pagePath = (cityId, slug) => `/${cityId}/${slug}/`;

export function streetName(street) {
  const cleaned = collapseSpaces(street).replace(/^(?:ul\.\s*)+/iu, '').replace(/\s+nr$/iu, '');
  if (!cleaned) return '';
  return LOCATION_PREFIX.test(cleaned) ? cleaned : `ul. ${cleaned}`;
}

export function propertyDisplay(property) {
  const street = streetName(property.street);
  const number = [property.building, property.apt].map(trimmedText).filter(Boolean).join('/');
  const address = collapseSpaces(`${street} ${number}`);
  const rawAddress = collapseSpaces(property.address_raw);
  return { title: (street && address) || rawAddress || address || 'Nieruchomość bez adresu', place: null };
}

export function parcelNumbers(plot) {
  const listed = (plot.parcels || []).map((parcel) => trimmedText(parcel.nr));
  const numbers = listed.length ? listed : trimmedText(plot.dzialka_nr).split(/[,;]/).map(trimmedText);
  return [...new Set(numbers.filter((number) => number && number !== '0'))];
}

function parcelTitle(numbers) {
  if (numbers.length === 1) return `Działka ${numbers[0]}`;
  if (numbers.length <= MAX_LISTED_PARCELS) return `Działki ${numbers.slice(0, -1).join(', ')} i ${numbers.at(-1)}`;
  const hiddenCount = numbers.length - 2;
  return `Działki ${numbers.slice(0, 2).join(', ')} i ${hiddenCount} ${pluralForm(hiddenCount, 'inna', 'inne', 'innych')}`;
}

function precinctDisplay(rawPrecinct, cityLabel) {
  const cleaned = collapseSpaces(rawPrecinct)
    .replace(/\s+o łącznej powierzchni.*$/iu, '')
    .replace(/,?\s*AM\s*\d+.*$/iu, '')
    .replace(/^\d{4}[,\s]+/, '');
  const numbered = cleaned.match(/^(?:nr\s*)?(\d+)(?:\s+miasta\b.*)?$/iu);
  if (numbered) return { name: null, code: `obręb ${numbered[1]}` };
  if (/^[A-Z]{1,3}-\d+$/.test(cleaned)) return { name: null, code: `obręb ${cleaned}` };
  const repeatsCity = cleaned.toLowerCase() === trimmedText(cityLabel).toLowerCase();
  return { name: repeatsCity ? null : cleaned || null, code: null };
}

function cleanLocationText(rawAddress, cityLabel) {
  const cleaned = collapseSpaces(rawAddress)
    .replace(LOCATION_TAIL, '')
    .replace(/^\d{2}-\d{3}\s+/, '')
    .replace(/,?\s*\bobręb\s.*$/iu, '')
    .replace(/,?\s*\bdz\.\s*(?:nr\s*)?\d+(?:\/\d+)?/giu, '')
    .replace(/,?\s*\bAm\s*\d+\s*$/iu, '')
    .replace(/^(?:ul\.\s*)+/iu, 'ul. ')
    .replace(/\s+nr$/iu, '')
    .replace(/^[\s,;]+|[\s,;]+$/g, '');
  const withoutCity = cleaned.startsWith(`${cityLabel} `) ? cleaned.slice(cityLabel.length).trim() : cleaned;
  const isUseful = /\p{L}/u.test(withoutCity) && withoutCity !== cityLabel && withoutCity !== 'ul.' && withoutCity.length <= MAX_LOCATION_LENGTH;
  return isUseful ? withoutCity.replace(/;\s*/g, ', ') : null;
}

function landLocation(plot, cityLabel) {
  const location = cleanLocationText(plot.address_raw, cityLabel);
  if (location && LOCATION_PREFIX.test(location)) return location;
  const street = cleanLocationText(plot.street, cityLabel);
  return street ? streetName(street) : location;
}

export function landDisplay(plot, cityLabel = '') {
  const numbers = parcelNumbers(plot);
  const precinct = precinctDisplay(plot.obreb, cityLabel);
  const location = landLocation(plot, cityLabel);
  if (!numbers.length) {
    const title = !location ? 'Działka' : /\d+\s?[a-z]?$/iu.test(location) ? location : `Działka, ${location}`;
    return { title, place: precinct.name || precinct.code };
  }
  const places = [...new Set([precinct.name, location, precinct.code].filter(Boolean))];
  return { title: [parcelTitle(numbers), places[0]].filter(Boolean).join(', '), place: places[1] ?? null };
}

export function displayFor({ stream, item, cityLabel, correction }) {
  const display = stream === 'land' ? landDisplay(item, cityLabel) : propertyDisplay(item);
  return { ...display, ...correction?.display };
}

export function loadCorrections(path) {
  return JSON.parse(readFileSync(path, 'utf8')).corrections;
}

const correctionScope = (cityId, stream, key) => JSON.stringify([cityId, stream, key]);

export function indexCorrections(corrections = []) {
  const byScope = new Map();
  for (const entry of corrections) {
    if (!CORRECTION_ACTIONS.has(entry.action)) throw new Error(`unknown correction action: ${entry.action}`);
    if (!STREAMS[entry.stream]) throw new Error(`unknown correction stream: ${entry.stream}`);
    const scope = correctionScope(entry.city, entry.stream, entry.key);
    if (!byScope.has(scope)) byScope.set(scope, []);
    byScope.get(scope).push(entry);
  }
  return byScope;
}

export function correctionFor(correctionIndex, cityId, stream, key) {
  const entries = correctionIndex.get(correctionScope(cityId, stream, key)) || [];
  const valueOf = (action) => entries.find((entry) => entry.action === action)?.value ?? null;
  const exclusions = entries.filter((entry) => entry.action === 'exclude');
  return {
    duplicateOf: valueOf('duplicate_of'),
    share: entries.find((entry) => entry.action === 'set_share')?.value,
    kind: valueOf('set_kind'),
    parcels: valueOf('set_parcels'),
    display: valueOf('set_display'),
    excludesListing: (listing) => exclusions.some((entry) => entry.date == null || entry.date === listing.date),
  };
}

function correctedParcels(item, numbers) {
  const known = item.parcels || [];
  return numbers.map((number) => known.find((parcel) => trimmedText(parcel.nr) === number) ?? { nr: number });
}

export function applyFactCorrections(item, { kind, parcels }) {
  if (!kind && !parcels) return item;
  const facts = { ...(kind && { kind }), ...(parcels && { area_m2: parcels.area_m2 }) };
  return {
    ...item,
    ...facts,
    ...(parcels && { parcels: correctedParcels(item, parcels.numbers) }),
    listings: (item.listings || []).map((listing) => ({ ...listing, ...facts })),
  };
}

export const listingsAfterCorrections = (listings, correction) => (listings || []).filter((listing) => !correction.excludesListing(listing));

function staleCorrectionMessages(corrections, cities) {
  const cityById = new Map(cities.map((entry) => [entry.city.id, entry]));
  const itemsOf = (entry) => {
    const loadedCity = cityById.get(entry.city);
    return (entry.stream === 'land' ? loadedCity?.plots : loadedCity?.properties) || [];
  };
  const stillApplies = (entry) => {
    const items = itemsOf(entry);
    const item = items.find((candidate) => candidate.key === entry.key);
    if (!item) return false;
    if (entry.date && !(item.listings || []).some((listing) => listing.date === entry.date)) return false;
    return entry.action !== 'duplicate_of' || items.some((candidate) => candidate.key === entry.value);
  };
  return corrections.filter((entry) => !stillApplies(entry))
    .map((entry) => `stale correction: ${entry.action} ${entry.city} ${entry.stream} ${entry.key}${entry.date ? ` ${entry.date}` : ''}`);
}

function decodedUrl(url) {
  try {
    return decodeURIComponent(url || '');
  } catch {
    return url || '';
  }
}

const notesText = (item, listing) => [item.notes, listing.notes].flat().filter(Boolean).join(' ');

function isWholeOrMore(share) {
  const [numerator, denominator] = String(share).split('/').map(Number);
  return numerator >= denominator;
}

export function shareOf(item, listing, correction) {
  if (correction?.share !== undefined) return correction.share;
  const noted = notesText(item, listing).match(/udziału?\s+(\d+\/\d+)/iu)?.[1];
  return [listing.share, item.share, noted].find((share) => share && !isWholeOrMore(share)) ?? null;
}

export function isParcelPackage(item, listing) {
  return parcelNumbers(item).length > 1 || /pakiet|zesp[oó]ł\S*\s+działek|multi-parcel/iu.test(notesText(item, listing));
}

const COOPERATIVE_RIGHT = /sp[oó][lł]dzielcze(?:go)?[\W_]+(?:w[lł]asno[sś]ciowe(?:go)?[\W_]+)?praw|praw[ao]?[\W_]+(?:w[lł]asno[sś]ciowe(?:go)?[\W_]+)?sp[oó][lł]dzielcze/;

export function procedureFromUrl(url) {
  const text = decodedUrl(url).toLowerCase();
  return {
    restricted: text.replace(/nie[\s_%-]*ograniczon/g, '').includes('ograniczon'),
    negotiations: text.includes('rokowa'),
    cooperative: COOPERATIVE_RIGHT.test(text),
    written: text.includes('pisemn'),
  };
}

export const listingSourceUrl = (listing) =>
  [listing.source_pdf, listing.detail_url, listing.source_url, listing.bip_url].find(isHttpUrl) ?? null;

export function pastRounds(listings, today) {
  const roundByDate = new Map();
  for (const listing of listings || []) {
    const outcome = OUTCOME_CERTAINTY[listing.outcome] ? listing.outcome : 'archived';
    if (!isCalendarDate(listing.date) || listing.date >= today) continue;
    const candidate = {
      date: listing.date,
      price_pln: positiveNumber(listing.starting_price_pln),
      final_price_pln: outcome === 'sold' ? positiveNumber(listing.final_price_pln) : null,
      outcome,
      source_url: listingSourceUrl(listing),
    };
    const known = roundByDate.get(listing.date);
    if (!known) roundByDate.set(listing.date, candidate);
    else roundByDate.set(listing.date, mergeSameDayRounds(known, candidate));
  }
  return [...roundByDate.values()].sort(byDate);
}

function mergeSameDayRounds(first, second) {
  const [certain, other] = OUTCOME_CERTAINTY[second.outcome] > OUTCOME_CERTAINTY[first.outcome] ? [second, first] : [first, second];
  return { ...certain, price_pln: certain.price_pln ?? other.price_pln, source_url: certain.source_url ?? other.source_url };
}

export function roundNumber(round) {
  if (Number.isInteger(round) && round > 0) return round;
  const text = trimmedText(round).toUpperCase();
  return /^[1-9]\d*$/.test(text) ? Number(text) : ROMAN_ROUNDS[text] ?? null;
}

function buildLabels({ share, procedure, isPackage, hasSecondDate, history, showsInferredRound }) {
  const unsoldCount = history.filter((round) => round.outcome === 'unsold').length;
  const hasUnknownResult = history.some((round) => round.outcome === 'archived');
  return [
    share && { code: 'share', text: `Udział ${share}` },
    procedure.restricted && { code: 'restricted', text: 'Przetarg ograniczony' },
    procedure.negotiations && { code: 'negotiations', text: 'Rokowania' },
    procedure.written && { code: 'written', text: 'Przetarg pisemny' },
    procedure.cooperative && { code: 'cooperative', text: 'Spółdzielcze prawo' },
    isPackage && { code: 'package', text: 'Pakiet działek' },
    hasSecondDate && { code: 'two_dates', text: 'W danych są dwa terminy, sprawdź w ogłoszeniu' },
    unsoldCount > 0 && { code: 'previously_unsold', text: `Wcześniej bez nabywcy (${unsoldCount})` },
    hasUnknownResult && { code: 'unknown_result', text: 'Wcześniejszy termin, wynik nieznany' },
    showsInferredRound && { code: 'inferred_round', text: 'Runda ustalona automatycznie', page_only: true },
  ].filter(Boolean);
}

export const hasLabel = (offer, code) => offer.labels.some((label) => label.code === code);

export function pricePerSquareMetre({ price, area, kind, stream, share, isPackage, isBuiltUp }) {
  if (!price || !area || share || isPackage || isBuiltUp || KINDS_WITHOUT_PRICE_PER_M2.has(kind)) return null;
  const value = Math.round(price / area);
  const [minimum, maximum] = stream === 'land' ? LAND_PRICE_PER_M2 : PREMISES_PRICE_PER_M2;
  return value >= minimum && value <= maximum ? value : null;
}

export const lowestValidBid = (pricePln) => (positiveNumber(pricePln) ? pricePln + Math.ceil(pricePln / 1_000) * 10 : null);

export function statutoryDepositRange(pricePln) {
  return positiveNumber(pricePln) ? { minimum: Math.round(pricePln * 5) / 100, maximum: Math.round(pricePln * 20) / 100 } : null;
}

export const showsCostBlock = (offer) => offer.price_pln != null && !hasLabel(offer, 'negotiations');

export function entryState(offer, today) {
  if (offer.deposit_deadline) return offer.deposit_deadline >= today ? 'open_known' : 'deposit_passed';
  return daysBetween(today, offer.date) <= DEPOSIT_WARNING_DAYS ? 'deposit_maybe_passed' : 'deposit_unknown';
}

export function offerGroup(kind) {
  if (kind === 'mieszkalny') return 'mieszkania';
  return kind === 'grunt' ? 'dzialki' : 'inne';
}

export const sourceCheckedAt = (meta, stream) => meta?.source_checks?.[stream]?.last_success_at ?? null;

export function hasFreshSource(meta, stream, today) {
  const checkedOn = trimmedText(sourceCheckedAt(meta, stream)).slice(0, 10);
  return isCalendarDate(checkedOn) && checkedOn >= addDays(today, -SOURCE_MAX_AGE_DAYS);
}

function hasPlace(item) {
  return Boolean((trimmedText(item.street) && trimmedText(item.building)) || parcelNumbers(item).length || trimmedText(item.address_raw));
}

export function exclusionReason({ listing, item, stream, meta, correction, today }) {
  if (listing.outcome !== 'active') return 'not_active';
  if (!isCalendarDate(listing.date)) return 'undated';
  if (listing.date < today) return 'past';
  if (listing.date > addMonths(today, FEED_HORIZON_MONTHS)) return 'too_far';
  if (!isHttpUrl(listing.detail_url)) return 'no_url';
  if (!hasPlace(item)) return 'no_place';
  if (!hasFreshSource(meta, stream, today)) return 'stale_source';
  if (correction.excludesListing(listing)) return 'correction';
  const price = positiveNumber(listing.starting_price_pln);
  if (price && (price < MIN_PRICE_PLN || price > MAX_PRICE_PLN)) return 'price_out_of_range';
  return null;
}

function chooseListing(listings) {
  const chronological = [...listings].sort(byDate);
  return chronological.find((listing) => isCalendarDate(listing.wadium_deadline)) ?? chronological[0];
}

const findActiveRow = (activeRows, key, date) => activeRows.find((row) => row.address?.key === key && row.auction_date === date);
const dateUpTo = (value, auctionDate) => (isCalendarDate(value) && value <= auctionDate ? value : null);

function knownDeposit(activeRow, price) {
  const deposit = positiveNumber(activeRow?.wadium_pln);
  return deposit && (!price || deposit < price) ? deposit : null;
}

function premisesAreaFromActiveRow(activeRow, landArea) {
  const area = positiveNumber(activeRow?.area_m2);
  return area === landArea ? null : area;
}

function legacyIds(cityId, stream, item, currentKeys) {
  return (item.legacy_keys || []).filter((key) => !currentKeys.has(key)).map((key) => offerId(cityId, stream, key));
}

function createOffer({ loadedCity, stream, item, correction, validListings, slug, currentKeys, today }) {
  const { city, active = [], meta } = loadedCity;
  const listing = chooseListing(validListings);
  const activeRow = stream === 'property' ? findActiveRow(active, item.key, listing.date) : null;
  const history = pastRounds(listingsAfterCorrections(item.listings, correction), today);
  const kind = [listing.kind, item.kind].find((candidate) => candidate && candidate !== 'unknown') ?? 'unknown';
  const price = positiveNumber(listing.starting_price_pln);
  const landArea = positiveNumber(listing.land_area_m2) ?? positiveNumber(item.land_area_m2);
  const area = positiveNumber(listing.area_m2) ?? positiveNumber(item.area_m2) ?? premisesAreaFromActiveRow(activeRow, landArea);
  const share = shareOf(item, listing, correction);
  const isPackage = isParcelPackage(item, listing);
  const parsedRound = roundNumber(listing.round);
  const round = parsedRound === 1 && history.length ? null : parsedRound;
  return {
    id: offerId(city.id, stream, item.key),
    legacy_ids: legacyIds(city.id, stream, item, currentKeys),
    city: city.id,
    city_label: city.label,
    voivodeship: city.voivodeship ?? null,
    kind,
    ...displayFor({ stream, item, cityLabel: city.label, correction }),
    area_m2: area,
    land_area_m2: landArea,
    price_pln: price,
    price_m2: pricePerSquareMetre({ price, area, kind, stream, share, isPackage, isBuiltUp: item.zoning === 'zabudowana' }),
    date: listing.date,
    deposit_deadline: dateUpTo(listing.wadium_deadline, listing.date),
    deposit_pln: knownDeposit(activeRow, price),
    viewing_date: dateUpTo(listing.viewing_date, listing.date),
    published_date: dateUpTo(listing.published_date ?? activeRow?.published_date, listing.date),
    round,
    labels: buildLabels({
      share, procedure: procedureFromUrl(listing.detail_url), isPackage, history,
      hasSecondDate: new Set(validListings.map((candidate) => candidate.date)).size > 1,
      showsInferredRound: round !== null && listing.round_source === 'inferred',
    }),
    share,
    history: history.map(({ date, price_pln, outcome }) => ({ date, price_pln, outcome })),
    notice_url: trimmedText(listing.detail_url),
    page_url: pagePath(city.id, slug),
    source_checked_at: sourceCheckedAt(meta, stream),
  };
}

function classifyItem({ loadedCity, stream, item, correction, today }) {
  const rows = (item.listings || []).map((listing) => ({
    listing,
    reason: exclusionReason({ listing, item, stream, meta: loadedCity.meta, correction, today }),
  }));
  const openRows = rows.filter(({ listing }) => listing.outcome === 'active' && isCalendarDate(listing.date) && listing.date >= today);
  return {
    validListings: rows.filter(({ reason }) => !reason).map(({ listing }) => listing),
    rowReasons: rows.map(({ reason }) => reason).filter(Boolean),
    isOpen: openRows.length > 0,
    openReason: openRows.find(({ reason }) => reason)?.reason ?? null,
  };
}

function collectCityEntries(loadedCity, correctionIndex, today) {
  const { city, properties = [], plots = [] } = loadedCity;
  const slugs = citySlugs(properties, plots);
  return Object.entries({ property: properties, land: plots }).flatMap(([stream, items]) => {
    const currentKeys = new Set(items.map((item) => item.key));
    return items.map((sourceItem) => {
      const correction = correctionFor(correctionIndex, city.id, stream, sourceItem.key);
      const item = applyFactCorrections(sourceItem, correction);
      const classified = classifyItem({ loadedCity, stream, item, correction, today });
      const offer = classified.validListings.length
        ? createOffer({ loadedCity, stream, item, correction, validListings: classified.validListings, slug: slugs[stream].get(item.key), currentKeys, today })
        : null;
      const duplicateOfId = correction.duplicateOf ? offerId(city.id, stream, correction.duplicateOf) : null;
      return { ...classified, offer, duplicateOfId };
    });
  });
}

function mergeReviewedDuplicates(entries) {
  const offerById = new Map(entries.filter(({ offer, duplicateOfId }) => offer && !duplicateOfId).map(({ offer }) => [offer.id, offer]));
  for (const entry of entries) {
    const target = entry.offer && offerById.get(entry.duplicateOfId);
    if (!target) continue;
    target.legacy_ids = [...new Set([...target.legacy_ids, entry.offer.id, ...entry.offer.legacy_ids])];
    entry.isDuplicate = true;
  }
}

function countRowReasons(entries) {
  const counts = Object.fromEntries(EXCLUSION_REASONS.map((reason) => [reason, 0]));
  for (const { rowReasons, validListings, isDuplicate } of entries) {
    for (const reason of rowReasons) counts[reason] += 1;
    if (isDuplicate) counts.duplicate += validListings.length;
    else counts.second_date += Math.max(0, validListings.length - 1);
  }
  return counts;
}

function countOpenProperties(entries) {
  const open = entries.filter(({ isOpen }) => isOpen);
  const excluded = {};
  for (const { offer, isDuplicate, openReason } of open) {
    if (offer && !isDuplicate) continue;
    const reason = isDuplicate ? 'duplicate' : openReason;
    excluded[reason] = (excluded[reason] || 0) + 1;
  }
  return { total: open.length, offers: open.length - sum(Object.values(excluded)), excluded };
}

function unmatchedActiveRows(loadedCity, today) {
  const { city, properties = [], plots = [], active = [] } = loadedCity;
  const knownDates = new Set([...properties, ...plots]
    .flatMap((item) => (item.listings || []).map((listing) => JSON.stringify([item.key, listing.date]))));
  return active
    .filter((row) => isCalendarDate(row.auction_date) && row.auction_date >= today)
    .filter((row) => !knownDates.has(JSON.stringify([row.address?.key, row.auction_date])))
    .map((row) => `unmatched active row: ${city.id} ${row.address?.key ?? row.dzialka_nr ?? row.address_raw ?? 'no key'} ${row.auction_date}`);
}

function possibleDuplicateMessages(offers) {
  const groups = new Map();
  for (const offer of offers) {
    if (offer.price_pln === null || offer.area_m2 === null) continue;
    const signature = JSON.stringify([offer.city, offer.date, offer.price_pln, offer.area_m2]);
    groups.set(signature, [...(groups.get(signature) || []), offer.id]);
  }
  return [...groups.values()].filter((ids) => ids.length > 1).map((ids) => `equal date, price and area: ${ids.join(' = ')}`);
}

export function buildOffersFeed({ cities, corrections = [], today, generatedAt }) {
  if (!isCalendarDate(today)) throw new Error(`invalid feed date: ${today}`);
  const correctionIndex = indexCorrections(corrections);
  const entries = cities.flatMap((loadedCity) => collectCityEntries(loadedCity, correctionIndex, today));
  mergeReviewedDuplicates(entries);
  const offers = entries.filter(({ offer, isDuplicate }) => offer && !isDuplicate).map(({ offer }) => offer)
    .sort((left, right) => byDate(left, right) || (left.id < right.id ? -1 : 1));
  const unmatched = cities.flatMap((loadedCity) => unmatchedActiveRows(loadedCity, today));
  const feed = {
    schema_version: FEED_SCHEMA_VERSION,
    generated_at: generatedAt,
    excluded: { ...countRowReasons(entries), unmatched_active: unmatched.length },
    offers,
  };
  return {
    feed,
    counts: { rows: sum(entries.map(({ rowReasons, validListings }) => rowReasons.length + validListings.length)), openProperties: countOpenProperties(entries) },
    log: [
      ...cities.flatMap(({ skippedRows = [] }) => skippedRows),
      ...staleCorrectionMessages(corrections, cities),
      ...unmatched,
      ...offers.filter((offer) => hasLabel(offer, 'two_dates')).map((offer) => `two auction dates: ${offer.id}`),
      ...possibleDuplicateMessages(offers),
    ],
  };
}

const formatReasons = (counts) => Object.entries(counts).filter(([, count]) => count > 0).map(([reason, count]) => `${reason} ${count}`).join(', ') || 'none';

export function feedSummaryLines({ feed, counts }) {
  const { unmatched_active: unmatchedCount, ...rowReasons } = feed.excluded;
  const { openProperties } = counts;
  return [
    `offers: ${feed.offers.length} from ${new Set(feed.offers.map((offer) => offer.city)).size} cities`,
    `open properties: ${openProperties.total} = ${openProperties.offers} offers + excluded (${formatReasons(openProperties.excluded)})`,
    `data rows: ${counts.rows} = ${feed.offers.length} offers + ${sum(Object.values(rowReasons))} excluded (${formatReasons(rowReasons)})`,
    `active.json rows without a property: ${unmatchedCount}`,
  ];
}

export function offerCountWarning(previousCount, currentCount) {
  if (!previousCount || currentCount >= previousCount * (1 - COUNT_DROP_WARNING_RATIO)) return null;
  return `offer count fell from ${previousCount} to ${currentCount}`;
}

function invalidValuePaths(value, path) {
  if (value === undefined || value === 0 || value === '' || Number.isNaN(value)) return [path];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, nested]) => invalidValuePaths(nested, `${path}.${name}`));
}

export function assertValidFeed({ feed, counts }, { today, hasPage }) {
  const problems = [];
  const seenIds = new Set();
  for (const offer of feed.offers) {
    if (seenIds.has(offer.id)) problems.push(`duplicate id ${offer.id}`);
    seenIds.add(offer.id);
    if (offer.date < today) problems.push(`past date ${offer.id}`);
    problems.push(...invalidValuePaths(offer, offer.id).map((path) => `empty or zero value ${path}`));
    if (hasPage && !hasPage(offer.page_url)) problems.push(`no built page ${offer.page_url}`);
  }
  const { unmatched_active: _unmatched, ...rowReasons } = feed.excluded;
  if (counts.rows !== feed.offers.length + sum(Object.values(rowReasons))) problems.push('row counts do not add up');
  if (counts.openProperties.offers !== feed.offers.length) problems.push('open property counts do not add up');
  if (problems.length) throw new Error(`invalid offers feed: ${problems.slice(0, 10).join('; ')}`);
}

const readJsonIfExists = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);

function separateUnusableRows(rows, source) {
  const rowByKey = new Map();
  const skipped = [];
  for (const row of rows) {
    if (!trimmedText(row?.key)) skipped.push(`skipped row without a key: ${source}`);
    else if (rowByKey.has(row.key)) skipped.push(`skipped row with a repeated key: ${source} ${row.key}`);
    else rowByKey.set(row.key, row);
  }
  return { usable: [...rowByKey.values()], skipped };
}

export function loadFeedCities(dataDirectory, cities) {
  return cities.map((city) => {
    const read = (fileName) => readJsonIfExists(join(dataDirectory, city.id, fileName));
    const properties = separateUnusableRows(read('properties.json')?.properties || [], `${city.id} property`);
    const plots = separateUnusableRows(read('land.json')?.plots || [], `${city.id} land`);
    return {
      city,
      properties: properties.usable,
      plots: plots.usable,
      skippedRows: [...properties.skipped, ...plots.skipped],
      active: read('active.json')?.listings || [],
      meta: read('meta.json') || {},
    };
  });
}
