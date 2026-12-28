import {
  dayOfMonth, daysBetween, formatArea, formatCount, formatDate, formatPln, formatPricePerSquareMetre,
  isCalendarDate, shortMonth, warsawDate,
} from './polish-format.js';
import { downloadCalendar } from './calendar.js';
import { copyLink, fieldOf, onSavedChange, showRowDate, showSavedCount } from './page-tools.js';
import {
  addSaved, createListLink, httpUrlOrNull, isSameOffer, parseOfferId, readListLink, readSaved, removeSaved,
  replaceSaved, saveFailureText, toSavedOffer,
} from './saved-store.js';

const STALE_DATA_DAYS = 7;
const MAX_ROW_LABELS = 2;
const MISSING_PRICE_TEXT = 'brak ceny w danych';
const CITY_FILES = { property: ['properties.json', 'properties'], land: ['land.json', 'plots'] };
const OUTCOME_CERTAINTY = { sold: 3, unsold: 2 };
const GROUPS = ['upcoming', 'waiting', 'finished'];

const KIND_LABELS = {
  mieszkalny: 'mieszkanie',
  zabudowana: 'dom lub budynek',
  uzytkowy: 'lokal użytkowy',
  garaz: 'garaż',
  grunt: 'działka',
  unknown: 'nieruchomość',
};

const find = (selector, root = document) => root.querySelector(selector);
const elements = {
  notice: find('[data-list-notice]'),
  noticeText: find('[data-list-notice-text]'),
  retry: find('[data-retry]'),
  sharedNotice: find('[data-shared-notice]'),
  sharedText: find('[data-shared-text]'),
  saveShared: find('[data-save-shared]'),
  status: find('[data-list-status]'),
  loading: find('[data-loading]'),
  empty: find('[data-empty-list]'),
  actions: find('[data-list-actions]'),
  download: find('[data-download-calendar]'),
  copy: find('[data-copy-list]'),
  template: find('[data-offer-row-template]'),
};

const dataRequests = new Map();
let sharedList = readListLink(window.location.hash);
let shownItems = [];
let latestRender = 0;

const kindLabel = (kind) => KIND_LABELS[kind] ?? KIND_LABELS.unknown;
const positiveOrNull = (value) => (typeof value === 'number' && value > 0 ? value : null);
const trimmed = (value) => String(value ?? '').trim();

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

function loadJson(url) {
  if (!dataRequests.has(url)) {
    dataRequests.set(url, requestJson(url).catch((error) => {
      dataRequests.delete(url);
      throw error;
    }));
  }
  return dataRequests.get(url);
}

const loadOrNull = (url) => loadJson(url).catch(() => null);

async function loadFeed() {
  const feed = await loadOrNull('/data/offers.json');
  return Array.isArray(feed?.offers) ? feed : null;
}

async function findCityRecord(savedOffer) {
  const candidates = [savedOffer.id, ...savedOffer.legacy_ids].map(parseOfferId);
  const { city, stream } = candidates[0];
  const [fileName, listName] = CITY_FILES[stream];
  const records = (await loadOrNull(`/data/${city}/${fileName}`))?.[listName];
  if (!Array.isArray(records)) return { status: 'unavailable' };
  const keys = candidates.filter((candidate) => candidate.stream === stream).map(({ key }) => key);
  const record = records.find(({ key }) => keys.includes(key))
    ?? records.find(({ legacy_keys: legacyKeys }) => legacyKeys?.some((key) => keys.includes(key)));
  return record ? { status: 'found', record } : { status: 'missing' };
}

const certaintyOf = ({ outcome }) => OUTCOME_CERTAINTY[outcome] ?? 1;
const byLatestAndCertain = (first, second) => second.date.localeCompare(first.date) || certaintyOf(second) - certaintyOf(first);

function latestPastListing(listings, today) {
  const hasHappened = ({ date, outcome }) => date < today || (date === today && outcome !== 'active');
  return listings.filter((listing) => isCalendarDate(listing.date) && hasHappened(listing)).sort(byLatestAndCertain)[0] ?? null;
}

function recordTitle(record, stream) {
  if (stream === 'land') {
    const numbers = trimmed(record.dzialka_nr);
    const place = trimmed(record.obreb) || trimmed(record.street) || trimmed(record.address_raw);
    return [numbers ? `Działka ${numbers}` : 'Działka', place].filter(Boolean).join(', ');
  }
  const number = [record.building, record.apt].map(trimmed).filter(Boolean).join('/');
  return `${trimmed(record.street)} ${number}`.trim() || null;
}

function changesBetween(savedOffer, offer) {
  if (!savedOffer.saved_on || !savedOffer.date) return [];
  const changes = [];
  if (offer.date !== savedOffer.date) {
    changes.push(`Nowy termin: ${formatDate(offer.date)}${savedOffer.date ? ` (wcześniej ${formatDate(savedOffer.date)})` : ''}.`);
  }
  if (offer.price_pln !== savedOffer.price_pln) {
    const previous = formatPln(savedOffer.price_pln, MISSING_PRICE_TEXT);
    changes.push(offer.price_pln === null ? `W danych nie ma już ceny (wcześniej ${previous}).` : `Nowa cena: ${formatPln(offer.price_pln)} (wcześniej ${previous}).`);
  }
  return changes;
}

function itemFromFeed(savedOffer, offer, today) {
  const isPast = offer.date < today;
  return {
    savedOffer,
    group: isPast ? 'waiting' : 'upcoming',
    offer: {
      ...offer,
      type_label: kindLabel(offer.kind),
      notice_url: httpUrlOrNull(offer.notice_url),
      is_negotiation: offer.labels.some(({ code }) => code === 'negotiations'),
      label_texts: offer.labels.filter((label) => !label.page_only).map(({ text }) => text),
    },
    changes: isPast ? [`Termin minął ${formatDate(offer.date)}, wynik nieznany.`] : changesBetween(savedOffer, offer),
  };
}

function describePastListing(listing) {
  const date = formatDate(listing.date);
  if (listing.outcome === 'sold') {
    const price = positiveOrNull(listing.final_price_pln);
    return `Sprzedane${price ? ` za ${formatPln(price)}` : ''}, przetarg ${date}.`;
  }
  if (listing.outcome === 'unsold') return `Bez nabywcy ${date}. Brak nowego terminu w danych.`;
  if (listing.outcome === 'no_winner') return `Bez rozstrzygnięcia ${date}. Brak nowego terminu w danych.`;
  if (listing.outcome === 'cancelled') return `Przetarg ${date} odwołany. Brak nowego terminu w danych.`;
  return `Termin minął ${date}, wynik nieznany. Brak nowego terminu w danych.`;
}

function describeUnconfirmed(listing) {
  return `W danych jest termin ${formatDate(listing.date)}, ale nie ma go na liście aktualnych ofert. Sprawdź go w ogłoszeniu.`;
}

function itemFromRecord(savedOffer, record, today) {
  const { stream } = parseOfferId(savedOffer.id);
  const listings = Array.isArray(record.listings) ? record.listings : [];
  const past = latestPastListing(listings, today);
  const unconfirmed = listings.find(({ date, outcome }) => outcome === 'active' && isCalendarDate(date) && date >= today);
  const isSold = past?.outcome === 'sold' && !unconfirmed;
  const line = unconfirmed ? describeUnconfirmed(unconfirmed) : past && describePastListing(past);
  return {
    savedOffer,
    group: isSold ? 'finished' : 'waiting',
    offer: {
      ...savedOffer,
      title: savedOffer.title ?? recordTitle(record, stream),
      type_label: savedOffer.type_label ?? kindLabel(past?.kind ?? record.kind),
      area_m2: savedOffer.area_m2 ?? positiveOrNull(record.area_m2),
      price_pln: positiveOrNull(past?.starting_price_pln) ?? savedOffer.price_pln,
      price_m2: past && positiveOrNull(past.starting_price_pln) !== savedOffer.price_pln ? null : savedOffer.price_m2,
      date: past?.date ?? null,
    },
    changes: [line || 'Brak terminu w danych.'],
  };
}

function itemFromSnapshot(savedOffer, text, today) {
  const isUpcoming = savedOffer.date !== null && savedOffer.date >= today;
  return { savedOffer, group: isUpcoming ? 'upcoming' : 'waiting', offer: { ...savedOffer }, changes: [text], isUnverified: true };
}

const missingItem = (savedOffer) => ({
  savedOffer, group: 'waiting', offer: { ...savedOffer, date: null }, changes: ['Nie znaleziono w aktualnych danych.'],
});

async function resolveItem(savedOffer, feed, today) {
  if (!feed) return itemFromSnapshot(savedOffer, 'Dane z chwili zapisania, nie sprawdzono zmian.', today);
  const offer = feed.offers.find((candidate) => candidate.id === savedOffer.id)
    ?? feed.offers.find((candidate) => isSameOffer(candidate, savedOffer));
  if (offer) return itemFromFeed(savedOffer, offer, today);
  const { status, record } = await findCityRecord(savedOffer);
  if (status === 'found') return itemFromRecord(savedOffer, record, today);
  if (status === 'missing') return missingItem(savedOffer);
  return itemFromSnapshot(savedOffer, 'Nie udało się pobrać danych tego miasta. Pokazujemy dane z chwili zapisania.', today);
}

function setField(row, name, text) {
  const target = fieldOf(row, name);
  if (text) target.textContent = text;
  else target.remove();
}

function showPastDate(row, date) {
  fieldOf(row, 'day').textContent = date ? dayOfMonth(date) : '–';
  fieldOf(row, 'when').textContent = date ? `${shortMonth(date)} ${date.slice(0, 4)}` : 'brak';
}

function showDate(row, date, today) {
  if (date) {
    row.dataset.date = date;
    fieldOf(row, 'date').dateTime = date;
  }
  if (!date || date < today) {
    showPastDate(row, date);
    return;
  }
  fieldOf(row, 'day').textContent = dayOfMonth(date);
  showRowDate(row, today);
}

function showLabels(row, labels) {
  fieldOf(row, 'labels').append(...labels.slice(0, MAX_ROW_LABELS).map((text) => {
    const label = document.createElement('span');
    label.textContent = text;
    return label;
  }));
}

function showPrice(row, price) {
  const target = fieldOf(row, 'price');
  target.textContent = formatPln(price, MISSING_PRICE_TEXT);
  target.classList.toggle('offer-row__price--missing', price === null);
}

function connectRemoval(row, savedOffer) {
  const button = find('[data-save]', row);
  const title = document.createElement('span');
  title.className = 'visually-hidden';
  title.textContent = `: ${savedOffer.title ?? savedOffer.id}`;
  button.replaceChildren('Usuń', title);
  button.removeAttribute('aria-pressed');
  button.removeAttribute('data-save');
  button.dataset.remove = '';
  button.addEventListener('click', () => removeItem(savedOffer));
}

function createRow({ savedOffer, offer, changes }, today) {
  const row = elements.template.content.firstElementChild.cloneNode(true);
  const { city } = parseOfferId(savedOffer.id);
  const title = fieldOf(row, 'title');
  row.dataset.offerId = savedOffer.id;
  title.textContent = offer.title ?? 'Oferta bez nazwy w danych';
  title.href = toSavedOffer({ ...offer, id: savedOffer.id }).page_url ?? `/${city}/`;
  setField(row, 'city', offer.city_label);
  setField(row, 'type', offer.type_label);
  setField(row, 'area', offer.area_m2 ? formatArea(offer.area_m2) : null);
  setField(row, 'price-m2', offer.price_m2 ? formatPricePerSquareMetre(offer.price_m2) : null);
  showPrice(row, offer.price_pln);
  showLabels(row, offer.label_texts ?? []);
  showDate(row, offer.date, today);
  fieldOf(row, 'change').textContent = changes.join(' ');
  if (sharedList) find('[data-save]', row).remove();
  else connectRemoval(row, { ...savedOffer, title: offer.title });
  return row;
}

function compareItems(first, second) {
  const [firstDate, secondDate] = [first.offer.date ?? '', second.offer.date ?? ''];
  return first.group === 'upcoming' ? firstDate.localeCompare(secondDate) : secondDate.localeCompare(firstDate);
}

function showGroups(items, today) {
  for (const group of GROUPS) {
    const section = find(`[data-group="${group}"]`);
    const groupItems = items.filter((item) => item.group === group).sort(compareItems);
    section.hidden = groupItems.length === 0;
    find('[data-group-count]', section).textContent = formatCount(groupItems.length, 'oferta', 'oferty', 'ofert');
    find('[data-group-list]', section).replaceChildren(...groupItems.map((item) => createRow(item, today)));
  }
}

function showNotice(text, canRetry = false) {
  elements.notice.hidden = !text;
  elements.noticeText.textContent = text;
  elements.retry.hidden = !canRetry;
}

function dataNotice(feed, items, today) {
  if (!feed) return ['Nie udało się pobrać aktualnych danych. Pokazujemy dane z chwili zapisania.', true];
  if (items.some(({ isUnverified }) => isUnverified)) return ['Nie udało się sprawdzić części ofert.', true];
  const generatedOn = Number.isNaN(Date.parse(feed.generated_at)) ? null : warsawDate(new Date(feed.generated_at));
  if (generatedOn && daysBetween(generatedOn, today) > STALE_DATA_DAYS) {
    return [`Dane nie były odświeżane od ${formatDate(generatedOn)}. Sprawdź terminy w ogłoszeniach urzędów.`];
  }
  return [''];
}

function rememberCurrentIds(items) {
  const renamed = new Map(items.filter(({ savedOffer, offer }) => offer.id !== savedOffer.id).map(({ savedOffer, offer }) => [savedOffer.id, offer]));
  if (!renamed.size || sharedList) return;
  replaceSaved((savedOffer) => {
    const offer = renamed.get(savedOffer.id);
    if (!offer) return savedOffer;
    return toSavedOffer({ ...savedOffer, id: offer.id, legacy_ids: [savedOffer.id, ...offer.legacy_ids], page_url: offer.page_url }) ?? savedOffer;
  });
}

function showSharedNotice() {
  elements.sharedNotice.hidden = !sharedList;
  if (!sharedList) return;
  const { offers, skipped, valid } = sharedList;
  const skippedText = skipped ? ` Pominęliśmy błędne wpisy: ${skipped}.` : '';
  elements.saveShared.hidden = !valid;
  elements.sharedText.textContent = valid
    ? `To lista z linku: ${formatCount(offers.length, 'oferta', 'oferty', 'ofert')}.${skippedText} Nie zmieniła Twojej zapisanej listy.`
    : 'Link do listy jest uszkodzony. Poproś o nowy link.';
}

function showEmptyState(available) {
  elements.empty.hidden = Boolean(sharedList) || !available;
  elements.actions.hidden = true;
  elements.loading.hidden = true;
  showGroups([], warsawDate());
  showNotice(available || sharedList ? '' : 'Przeglądarka blokuje pamięć tej strony, dlatego nie możemy pokazać ani zapisać listy. Zmień ustawienia prywatności dla tej witryny.');
}

async function render() {
  latestRender += 1;
  const currentRender = latestRender;
  const { available, offers: savedOffers } = readSaved();
  const offers = sharedList ? sharedList.offers : savedOffers;
  showSavedCount();
  showSharedNotice();
  shownItems = [];
  elements.saveShared.disabled = true;
  if (!offers.length) {
    showEmptyState(available);
    return;
  }
  elements.empty.hidden = true;
  elements.loading.hidden = !GROUPS.every((group) => find(`[data-group="${group}"]`).hidden);
  const today = warsawDate();
  const feed = await loadFeed();
  const items = await Promise.all(offers.map((offer) => resolveItem(offer, feed, today)));
  if (currentRender !== latestRender) return;
  shownItems = items;
  elements.saveShared.disabled = !feed;
  elements.loading.hidden = true;
  elements.actions.hidden = false;
  elements.download.disabled = !items.some(({ group }) => group === 'upcoming');
  showNotice(...dataNotice(feed, items, today));
  showGroups(items, today);
  rememberCurrentIds(items);
}

function showStatus(text, button) {
  elements.status.replaceChildren(text, ...(button ? [button] : []));
}

function restoreItem(savedOffer) {
  const result = addSaved([savedOffer]);
  showStatus(result.ok ? 'Przywrócono ofertę.' : saveFailureText(result.reason));
  render();
}

function removeItem({ title, ...offer }) {
  const savedOffer = readSaved().offers.find((known) => isSameOffer(known, offer));
  const result = removeSaved(offer);
  if (!result.ok || !savedOffer) {
    showStatus('Nie udało się usunąć oferty. Odśwież stronę i spróbuj ponownie.');
    return;
  }
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'button button--quiet';
  undo.textContent = 'Cofnij';
  undo.addEventListener('click', () => restoreItem(savedOffer));
  showStatus(`Usunięto: ${title ?? 'oferta'}.`, undo);
  undo.focus();
  render();
}

function saveSharedOffers() {
  const items = shownItems.map(({ savedOffer, offer }) => ({ ...savedOffer, ...offer, id: offer.id ?? savedOffer.id }));
  const result = addSaved(items);
  if (!result.ok) {
    showStatus(saveFailureText(result.reason));
    return;
  }
  showOwnList();
  showStatus('Dodano oferty do Twojej listy.');
}

function showOwnList() {
  sharedList = null;
  window.history.replaceState(null, '', window.location.pathname);
  render();
}

function connectControls() {
  elements.saveShared.addEventListener('click', saveSharedOffers);
  find('[data-show-own]').addEventListener('click', showOwnList);
  elements.retry.addEventListener('click', render);
  elements.copy.addEventListener('click', () => copyLink(elements.copy, createListLink(shownItems.map(({ offer }) => offer))));
  elements.download.addEventListener('click', () => {
    const upcoming = shownItems.filter(({ group }) => group === 'upcoming').map(({ offer }) => offer);
    downloadCalendar(upcoming, { today: warsawDate(), fileName: 'zapisane-przetargi.ics' });
  });
  window.addEventListener('hashchange', () => {
    const { hash } = window.location;
    const linkedList = readListLink(hash);
    if (hash && !linkedList) return;
    sharedList = linkedList;
    render();
  });
  onSavedChange(render);
}

connectControls();
render();
