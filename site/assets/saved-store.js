import { isCalendarDate, warsawDate } from './polish-format.js';

export const MAX_SAVED_OFFERS = 200;
export const SAVED_STORAGE_KEY = 'przetargimiejskie.zapisane.v1';

const LIST_PARAMETER = 'lista';
const MAX_ENCODED_LIST_LENGTH = 60_000;
const MAX_TEXT_LENGTH = 300;
const MAX_URL_LENGTH = 2_000;
const OFFER_ID = /^([a-z0-9-]{1,60}):([pl]):([^\u0000-\u001f\u007f]{1,200})$/;
const PAGE_URL = /^\/[a-z0-9-]{1,60}\/[a-z0-9-]{1,120}\/$/;
const PAGE_SLUG = /^[a-z0-9-]{1,120}$/;

const textOrNull = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, MAX_TEXT_LENGTH) : null);
const positiveOrNull = (value) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);
const dateOrNull = (value) => (isCalendarDate(value) ? value : null);

export function parseOfferId(id) {
  const match = typeof id === 'string' ? id.match(OFFER_ID) : null;
  return match ? { city: match[1], stream: match[2] === 'l' ? 'land' : 'property', key: match[3] } : null;
}

export function httpUrlOrNull(value) {
  return typeof value === 'string' && value.length <= MAX_URL_LENGTH && /^https?:\/\/[^\s]+$/i.test(value) ? value : null;
}

function pageUrlOrNull(value, city) {
  return typeof value === 'string' && PAGE_URL.test(value) && value.startsWith(`/${city}/`) ? value : null;
}

export function toSavedOffer(candidate) {
  const parsedId = parseOfferId(candidate?.id);
  if (!parsedId) return null;
  const legacyIds = Array.isArray(candidate.legacy_ids) ? candidate.legacy_ids : [];
  return {
    id: candidate.id,
    legacy_ids: legacyIds.filter(parseOfferId).slice(0, 20),
    city_label: textOrNull(candidate.city_label),
    type_label: textOrNull(candidate.type_label),
    title: textOrNull(candidate.title),
    area_m2: positiveOrNull(candidate.area_m2),
    price_pln: positiveOrNull(candidate.price_pln),
    price_m2: positiveOrNull(candidate.price_m2),
    date: dateOrNull(candidate.date),
    page_url: pageUrlOrNull(candidate.page_url, parsedId.city),
    notice_url: httpUrlOrNull(candidate.notice_url),
    saved_on: dateOrNull(candidate.saved_on),
  };
}

const idsOf = (offer) => [offer.id, ...(offer.legacy_ids ?? [])];
export const isSameOffer = (first, second) => idsOf(first).some((id) => idsOf(second).includes(id));

function uniqueOffers(offers) {
  return offers.reduce((unique, offer) => (unique.some((known) => known.id === offer.id) ? unique : [...unique, offer]), []);
}

function parseStoredOffers(text) {
  try {
    const items = JSON.parse(text ?? 'null')?.items;
    return Array.isArray(items) ? uniqueOffers(items.map(toSavedOffer).filter(Boolean)).slice(0, MAX_SAVED_OFFERS) : [];
  } catch {
    return [];
  }
}

export function readSaved() {
  try {
    return { available: true, offers: parseStoredOffers(window.localStorage.getItem(SAVED_STORAGE_KEY)) };
  } catch {
    return { available: false, offers: [] };
  }
}

function writeSaved(offers) {
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({ version: 1, items: offers }));
    return { ok: true };
  } catch {
    return { ok: false, reason: 'blocked' };
  }
}

export function addSaved(candidates) {
  const { available, offers } = readSaved();
  if (!available) return { ok: false, reason: 'blocked' };
  const today = warsawDate();
  const newOffers = candidates
    .map((candidate) => toSavedOffer({ ...candidate, saved_on: candidate.saved_on ?? today }))
    .filter((offer) => offer && !offers.some((known) => isSameOffer(known, offer)));
  const combined = uniqueOffers([...offers, ...newOffers]);
  if (combined.length > MAX_SAVED_OFFERS) return { ok: false, reason: 'full' };
  return writeSaved(combined);
}

export function removeSaved(offer) {
  const { available, offers } = readSaved();
  if (!available) return { ok: false, reason: 'blocked' };
  return writeSaved(offers.filter((known) => !isSameOffer(known, offer)));
}

export function replaceSaved(updateOffer) {
  const { available, offers } = readSaved();
  if (!available) return { ok: false, reason: 'blocked' };
  return writeSaved(uniqueOffers(offers.map(updateOffer)));
}

export const saveFailureText = (reason) => (reason === 'full'
  ? `Lista może mieć najwyżej ${MAX_SAVED_OFFERS} ofert. Usuń kilka i spróbuj ponownie.`
  : 'Nie udało się zapisać. Przeglądarka blokuje pamięć tej strony albo jest ona pełna.');

function encodeBase64Url(text) {
  const binary = Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeBase64Url(encoded) {
  const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (letter) => letter.charCodeAt(0)));
}

export function createListLink(offers, origin = window.location.origin) {
  const entries = offers.map(({ id, page_url: pageUrl }) => [id, pageUrl?.split('/')[2] ?? null]);
  return `${origin}/zapisane/#${LIST_PARAMETER}=${encodeBase64Url(JSON.stringify(entries))}`;
}

function toSharedOffer(entry) {
  const [id, slug] = Array.isArray(entry) ? entry : [];
  const parsedId = parseOfferId(id);
  if (!parsedId) return null;
  const pageUrl = typeof slug === 'string' && PAGE_SLUG.test(slug) ? `/${parsedId.city}/${slug}/` : null;
  return toSavedOffer({ id, page_url: pageUrl });
}

export function readListLink(hash) {
  const prefix = `#${LIST_PARAMETER}=`;
  if (!hash.startsWith(prefix)) return null;
  const encoded = hash.slice(prefix.length);
  if (encoded.length > MAX_ENCODED_LIST_LENGTH || !/^[A-Za-z0-9_-]+$/.test(encoded)) return { valid: false, offers: [], skipped: 0 };
  try {
    const entries = JSON.parse(decodeBase64Url(encoded));
    if (!Array.isArray(entries)) return { valid: false, offers: [], skipped: 0 };
    const offers = uniqueOffers(entries.slice(0, MAX_SAVED_OFFERS).map(toSharedOffer).filter(Boolean));
    return { valid: offers.length > 0, offers, skipped: entries.length - offers.length };
  } catch {
    return { valid: false, offers: [], skipped: 0 };
  }
}
