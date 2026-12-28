import { daysBetween, formatCount, formatDate, formatNumber, pluralForm, warsawDate } from './polish-format.js';
import { connectPlaceSearch, keepRegionOrCities, readCheckedPlaces, showPlaces } from './place-filter.js';
import { connectSaveButtons, copyLink, refreshLooseRows, showRowDate } from './page-tools.js';

const DEPOSIT_WARNING_DAYS = 8;
const STALE_DATA_DAYS = 7;
const DESKTOP_LAYOUT = '(min-width: 800px)';
const DEFAULT_SORT = 'termin';
const DIALOG_FILTERS = ['pow', 'bez-nabywcy', 'wadium'];
const FILTER_NAMES = ['typ', 'miejsce', 'cena', ...DIALOG_FILTERS];
const UNKNOWN_VALUE_FLAGS = { cena: 'bez-ceny', pow: 'bez-powierzchni' };
const URL_NAMES = [...FILTER_NAMES, 'sort', ...Object.values(UNKNOWN_VALUE_FLAGS)];

const NEXT_SORT = {
  termin: () => 'termin',
  cena: (current) => (current === 'cena' ? 'cena-malejaco' : 'cena'),
  m2: (current) => (current === 'm2' ? 'm2-malejaco' : 'm2'),
};

const SORT_FIELDS = {
  cena: ['price', 1], 'cena-malejaco': ['price', -1], m2: ['pricePerMetre', 1], 'm2-malejaco': ['pricePerMetre', -1],
};

const find = (selector, root = document) => root.querySelector(selector);
const findAll = (selector, root = document) => [...root.querySelectorAll(selector)];
const offersText = (count) => formatCount(count, 'oferta', 'oferty', 'ofert');

const timetable = find('[data-offer-timetable]');
const form = find('[data-filter-form]');
const dialog = find('[data-filter-dialog]');
const placeDialog = find('[data-place-dialog]');
const resultLine = find('[data-result-line]');
const emptyResult = find('[data-empty-result]');
const entryGroup = timetable && find('[data-entry-group]', timetable);
const sortedList = timetable && find('[data-sorted-list]', timetable);
const months = timetable ? findAll('[data-month]', timetable) : [];

const numberOrNull = (text) => (text === undefined ? null : Number(text));

function readOffer(row) {
  const { dataset } = row;
  return {
    row,
    id: dataset.offerId,
    city: dataset.city,
    voivodeship: dataset.voivodeship,
    type: dataset.type,
    date: dataset.date,
    depositDeadline: dataset.depositDeadline ?? null,
    price: numberOrNull(dataset.price),
    pricePerMetre: numberOrNull(dataset.priceM2),
    area: numberOrNull(dataset.area),
    unsoldCount: Number(dataset.unsold ?? 0),
  };
}

const byDateAndId = (first, second) => first.date.localeCompare(second.date) || (first.id < second.id ? -1 : 1);
const allOffers = timetable ? findAll('.offer-row', timetable).map(readOffer).sort(byDateAndId) : [];

let today = warsawDate();
let openOffers = [];
let shownUnknown = new Set();
let lastHistoryKey = null;
let entryGroupOpenedForUser = false;
let linkedPlaceIsMissing = false;

const placeInputs = form ? findAll('input[name="miejsce"]', form) : [];
const knownPlaces = new Set(placeInputs.map(({ value }) => value));
const splitPlaces = (value) => value.split(',').filter(Boolean);
const optionValues = (name) => [...form.elements[name].options].map((option) => option.value);
const isWholeNumberBetween = (text, minimum, maximum) => /^[1-9]\d*$/.test(text) && Number(text) >= minimum && Number(text) <= maximum;

const URL_VALUE_RULES = {
  typ: (value) => ['mieszkania', 'dzialki', 'inne'].includes(value),
  miejsce: (value) => splitPlaces(value).every((place) => knownPlaces.has(place)),
  cena: (value) => optionValues('cena').includes(value),
  pow: (value) => isWholeNumberBetween(value, Number(form.elements.pow.min), Number(form.elements.pow.max)),
  'bez-nabywcy': (value) => value === '1',
  wadium: (value) => value === '1',
  sort: (value) => optionValues('sort').includes(value),
};

const readUrlPlaces = (parameters) => splitPlaces(parameters.get('miejsce') ?? '').filter((place) => knownPlaces.has(place)).join(',');

function readUrlValue(parameters, name) {
  const value = name === 'miejsce' ? readUrlPlaces(parameters) : parameters.get(name) ?? '';
  return value && URL_VALUE_RULES[name](value) ? value : '';
}

function setPlaces(value) {
  const places = splitPlaces(value);
  for (const input of placeInputs) input.checked = places.includes(input.value);
}

function setFormValue(name, value) {
  if (name === 'miejsce') {
    setPlaces(value);
    return;
  }
  const control = form.elements[name];
  if (control instanceof RadioNodeList) for (const radio of control) radio.checked = radio.value === value;
  else if (control.type === 'checkbox') control.checked = value === '1';
  else control.value = value;
}

function readFormValue(name) {
  if (name === 'miejsce') return readCheckedPlaces(placeInputs).join(',');
  const control = form.elements[name];
  if (control.type === 'checkbox') return control.checked ? '1' : '';
  return control.value;
}

function applyUrlToForm() {
  const parameters = new URLSearchParams(window.location.search);
  for (const name of FILTER_NAMES) setFormValue(name, readUrlValue(parameters, name));
  setFormValue('sort', readUrlValue(parameters, 'sort') || DEFAULT_SORT);
  shownUnknown = new Set(Object.entries(UNKNOWN_VALUE_FLAGS)
    .filter(([name, flag]) => readFormValue(name) && parameters.get(flag) === '1').map(([name]) => name));
  linkedPlaceIsMissing = splitPlaces(parameters.get('miejsce') ?? '').some((place) => !knownPlaces.has(place));
}

function readFilters() {
  if (!form) return {};
  return Object.fromEntries(FILTER_NAMES
    .map((name) => [name, readFormValue(name)])
    .filter(([name, value]) => value && URL_VALUE_RULES[name](value)));
}

const currentSort = () => (form ? readFormValue('sort') : DEFAULT_SORT);

function filterParameters(parameters = new URLSearchParams()) {
  for (const name of URL_NAMES) parameters.delete(name);
  const filters = readFilters();
  for (const [name, value] of Object.entries(filters)) parameters.set(name, value);
  for (const [name, flag] of Object.entries(UNKNOWN_VALUE_FLAGS)) {
    if (filters[name] && shownUnknown.has(name)) parameters.set(flag, '1');
  }
  if (currentSort() !== DEFAULT_SORT) parameters.set('sort', currentSort());
  return parameters;
}

function addressWith(parameters) {
  const query = parameters.toString().replaceAll('%2C', ',');
  return `${window.location.pathname}${query ? `?${query}` : ''}`;
}

function saveFiltersInUrl(historyKey) {
  const address = addressWith(filterParameters(new URLSearchParams(window.location.search)));
  if (address === `${window.location.pathname}${window.location.search}`) return;
  const continuesLastChange = historyKey !== null && historyKey === lastHistoryKey;
  window.history[continuesLastChange ? 'replaceState' : 'pushState'](null, '', address);
  lastHistoryKey = historyKey;
}

const MATCHERS = {
  typ: (offer, value) => offer.type === value,
  miejsce: (offer, value) => splitPlaces(value).some((place) => place === offer.city || place === `woj-${offer.voivodeship}`),
  cena: (offer, value) => offer.price !== null && offer.price <= Number(value),
  pow: (offer, value) => offer.area !== null && offer.area >= Number(value),
  'bez-nabywcy': (offer) => offer.unsoldCount > 0,
  wadium: (offer) => offer.depositDeadline !== null,
};

const lacksValue = (offer, name) => (name === 'cena' && offer.price === null) || (name === 'pow' && offer.area === null);

function matches(offer, filters, unknownAllowed = shownUnknown) {
  return Object.entries(filters).every(([name, value]) => MATCHERS[name](offer, value)
    || (lacksValue(offer, name) && unknownAllowed.has(name)));
}

const countMatches = (filters) => openOffers.filter((offer) => matches(offer, filters)).length;

function offersLacking(name, filters) {
  const everyUnknown = new Set(Object.keys(UNKNOWN_VALUE_FLAGS));
  return openOffers.filter((offer) => lacksValue(offer, name) && matches(offer, filters, everyUnknown));
}

function sortOffers(offers, sort) {
  if (!SORT_FIELDS[sort]) return offers;
  const [field, direction] = SORT_FIELDS[sort];
  return [...offers].sort((first, second) => {
    if (first[field] === null || second[field] === null) return Number(first[field] === null) - Number(second[field] === null);
    return (first[field] - second[field]) * direction;
  });
}

function isEntryUncertain({ date, depositDeadline }) {
  const isKnownOpen = depositDeadline !== null && depositDeadline >= today;
  return daysBetween(today, date) <= DEPOSIT_WARNING_DAYS && !isKnownOpen;
}

function placeRows(list, offers) {
  const rows = offers.map(({ row }) => row);
  const isUnchanged = rows.length === list.children.length && rows.every((row, index) => list.children[index] === row);
  if (!isUnchanged) list.replaceChildren(...rows);
}

function belongsToEntryGroup(offer) {
  if (!entryGroup) return false;
  return isEntryUncertain(offer) || !months.some((month) => month.dataset.month === offer.date.slice(0, 7));
}

function openEntryGroupWhenAlone(groupCount, otherCount) {
  const isAlone = groupCount > 0 && otherCount === 0;
  if (isAlone && !entryGroup.open) {
    entryGroup.open = true;
    entryGroupOpenedForUser = true;
  } else if (!isAlone && entryGroupOpenedForUser) {
    entryGroup.open = false;
    entryGroupOpenedForUser = false;
  }
}

function showEntryGroup(offers, otherCount) {
  if (!entryGroup) return;
  entryGroup.hidden = offers.length === 0;
  find('[data-entry-count]', entryGroup).textContent = formatNumber(offers.length);
  placeRows(find('[data-entry-list]', entryGroup), offers);
  openEntryGroupWhenAlone(offers.length, otherCount);
}

function showMonths(offers) {
  for (const month of months) {
    const monthOffers = offers.filter(({ date }) => date.startsWith(month.dataset.month));
    month.hidden = monthOffers.length === 0;
    find('[data-month-count]', month).textContent = offersText(monthOffers.length);
    placeRows(find('[data-offer-list]', month), monthOffers);
  }
}

function showTimetable(offers, sort) {
  const inEntryGroup = offers.filter(belongsToEntryGroup);
  const others = offers.filter((offer) => !inEntryGroup.includes(offer));
  const isFlat = sort !== DEFAULT_SORT && Boolean(sortedList);
  timetable.hidden = offers.length === 0;
  showEntryGroup(inEntryGroup, others.length);
  if (sortedList) {
    sortedList.hidden = !isFlat;
    placeRows(sortedList, isFlat ? others : []);
  }
  showMonths(isFlat ? [] : others);
}

function showSortDirection(sort) {
  for (const button of findAll('[data-sort]')) {
    const header = button.closest('[role="columnheader"]');
    const isActive = sort.split('-')[0] === button.dataset.sort;
    if (isActive) header.setAttribute('aria-sort', sort.endsWith('-malejaco') ? 'descending' : 'ascending');
    else header.removeAttribute('aria-sort');
  }
}

function createButton(text, onClick, className = 'button') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

function createLine(text, button) {
  const line = document.createElement('span');
  line.append(text);
  if (button) line.append(' ', button);
  return line;
}

function focusResults() {
  resultLine.tabIndex = -1;
  resultLine.focus({ preventScroll: true });
}

function toggleUnknown(name) {
  if (shownUnknown.has(name)) shownUnknown.delete(name);
  else shownUnknown.add(name);
  changeFilters(null);
  focusResults();
}

function unknownValueLine(name, filters) {
  if (!filters[name]) return null;
  const count = offersLacking(name, filters).length;
  if (!count) return null;
  const isShown = shownUnknown.has(name);
  const noun = pluralForm(count, 'ofertę', 'oferty', 'ofert');
  const missingValue = name === 'cena' ? 'bez ceny w danych' : 'bez powierzchni w danych';
  const text = `${isShown ? 'Pokazujemy też' : 'Ukryto'} ${count} ${noun} ${missingValue}.`;
  return createLine(text, createButton(isShown ? 'Ukryj' : 'Pokaż', () => toggleUnknown(name), 'button button--quiet'));
}

function showResultLine(count, filters) {
  if (!resultLine) return;
  const isFiltered = Object.keys(filters).length > 0;
  const total = openOffers.length;
  resultLine.replaceChildren(...[
    linkedPlaceIsMissing ? createLine(filters.miejsce ? 'Część miejsc z tego linku nie ma teraz ofert.' : 'Miejsce z tego linku nie ma teraz ofert. Pokazujemy całą Polskę.') : null,
    isFiltered ? createLine(`Pokazujemy ${formatNumber(count)} z ${formatNumber(total)} ${total === 1 ? 'oferty' : 'ofert'}.`) : null,
    unknownValueLine('cena', filters),
    unknownValueLine('pow', filters),
  ].filter(Boolean));
}

const selectedOptionText = (name) => form.elements[name].selectedOptions[0].textContent.replace(/\s*\([^)]*\)$/, '');

const FILTER_DESCRIPTIONS = {
  typ: () => find('input[name="typ"]:checked + span', form).textContent,
  miejsce: () => find('[data-place-summary]', form).textContent,
  cena: () => `cena ${selectedOptionText('cena')}`,
  pow: (value) => `powierzchnia od ${formatNumber(Number(value))} m²`,
  'bez-nabywcy': () => 'wcześniej bez nabywcy',
  wadium: () => 'znany termin wadium',
};

function clearFilters(names) {
  for (const name of names) setFormValue(name, '');
  changeFilters(null);
  focusResults();
}

function createRemovalButton([name, value], filters) {
  const { [name]: _removed, ...remaining } = filters;
  const count = countMatches(remaining);
  return createButton(`Usuń: ${FILTER_DESCRIPTIONS[name](value)} (${offersText(count)})`, () => clearFilters([name]));
}

function createEmptyActions(filters) {
  const active = Object.entries(filters);
  const buttons = active.map((entry) => createRemovalButton(entry, filters));
  if (active.length > 1) buttons.push(createButton('Wyczyść wszystkie filtry', () => clearFilters(FILTER_NAMES), 'button button--quiet'));
  return buttons;
}

function showNoOffersText() {
  const text = document.createElement('p');
  text.textContent = 'Nie mamy teraz ofert z terminem w przyszłości.';
  if (emptyResult) emptyResult.replaceChildren(text);
  else if (!timetable.previousElementSibling?.matches('[data-no-offers]')) {
    text.dataset.noOffers = '';
    timetable.before(text);
  }
}

function showEmptyResult(count, filters) {
  if (emptyResult) emptyResult.hidden = count > 0;
  if (count > 0) return;
  if (!openOffers.length) showNoOffersText();
  else find('[data-empty-actions]', emptyResult).replaceChildren(...createEmptyActions(filters));
}

function showFilterCounts(count, filters) {
  if (!form) return;
  const dialogFilterCount = DIALOG_FILTERS.filter((name) => filters[name]).length;
  find('[data-filter-count]', form).textContent = dialogFilterCount ? `\u00a0(${dialogFilterCount})` : '';
  for (const button of findAll('[data-apply-filters], [data-place-submit]', form)) {
    button.textContent = `Pokaż ${formatCount(count, 'ofertę', 'oferty', 'ofert')}`;
  }
}

function countPlaces({ miejsce: _place, ...otherFilters }) {
  const counts = new Map();
  const add = (place) => counts.set(place, (counts.get(place) ?? 0) + 1);
  for (const offer of openOffers) {
    if (!matches(offer, otherFilters)) continue;
    add(offer.city);
    add(`woj-${offer.voivodeship}`);
  }
  return counts;
}

function removePlace(place) {
  placeInputs.find(({ value }) => value === place).checked = false;
  changeFilters(historyKeyOf({ name: 'miejsce' }));
}

function render() {
  const filters = readFilters();
  if (form) showPlaces(form, { inputs: placeInputs, counts: countPlaces(filters), onRemove: removePlace });
  const sort = currentSort();
  const offers = sortOffers(openOffers.filter((offer) => matches(offer, filters)), sort);
  showTimetable(offers, sort);
  showSortDirection(sort);
  showResultLine(offers.length, filters);
  showEmptyResult(offers.length, filters);
  showFilterCounts(offers.length, filters);
}

function returnToFirstResult() {
  const finder = form.closest('.finder') ?? timetable;
  if (finder.getBoundingClientRect().top < 0) finder.scrollIntoView({ block: 'start' });
}

function changeFilters(historyKey) {
  linkedPlaceIsMissing = false;
  for (const name of [...shownUnknown]) if (!readFormValue(name)) shownUnknown.delete(name);
  saveFiltersInUrl(historyKey);
  render();
  returnToFirstResult();
}

function showOptionCounts() {
  if (!form) return;
  for (const name of ['bez-nabywcy', 'wadium']) {
    const counter = find('.check__count', form.elements[name].closest('label'));
    counter.textContent = openOffers.filter((offer) => MATCHERS[name](offer)).length;
  }
}

function showDataAge() {
  const warning = find('[data-stale-warning]');
  const generatedAt = find('[data-generated-at]')?.dataset.generatedAt ?? find('.band__meta time')?.dateTime;
  if (!warning || !generatedAt || Number.isNaN(Date.parse(generatedAt))) return;
  const generatedOn = warsawDate(new Date(generatedAt));
  warning.hidden = daysBetween(generatedOn, today) <= STALE_DATA_DAYS;
  warning.textContent = warning.hidden ? '' : `Dane nie były odświeżane od ${formatDate(generatedOn)}. Terminy i ceny mogły się zmienić. Sprawdź je w ogłoszeniu urzędu.`;
}

function recalculateDates() {
  today = warsawDate();
  openOffers = allOffers.filter(({ date }) => date >= today);
  for (const { row } of openOffers) showRowDate(row, today);
  refreshLooseRows(findAll('.offer-row').filter((row) => !timetable?.contains(row) && row.isConnected), today);
  showOptionCounts();
  showDataAge();
}

function recalculateOnNewDay() {
  if (document.visibilityState !== 'visible' || warsawDate() === today) return;
  recalculateDates();
  if (timetable) render();
}

function isDialogModal() {
  return Boolean(dialog?.open || placeDialog?.open) && !window.matchMedia(DESKTOP_LAYOUT).matches;
}

function historyKeyOf(control) {
  if (isDialogModal()) return 'dialog';
  return control.name === 'pow' ? 'pow' : null;
}

function connectDialog() {
  find('[data-open-filters]', form).addEventListener('click', () => {
    lastHistoryKey = null;
    dialog.showModal();
  });
  for (const button of findAll('[data-close-filters], [data-apply-filters]', form)) {
    button.addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('close', () => {
    lastHistoryKey = null;
    returnToFirstResult();
  });
  window.matchMedia(DESKTOP_LAYOUT).addEventListener('change', ({ matches: isDesktop }) => {
    if (isDesktop) closeDialogs();
  });
}

function closeDialogs() {
  for (const openDialog of [dialog, placeDialog]) if (openDialog.open) openDialog.close();
}

function connectPlaceDialog() {
  const search = connectPlaceSearch(form);
  find('[data-open-places]', form).addEventListener('click', () => {
    lastHistoryKey = null;
    placeDialog.showModal();
    find('[data-place-list]', form).scrollTop = 0;
  });
  for (const button of findAll('[data-close-places]', form)) button.addEventListener('click', () => placeDialog.close());
  placeDialog.addEventListener('close', () => {
    lastHistoryKey = null;
    search.clear();
    returnToFirstResult();
  });
}

function connectForm() {
  form.addEventListener('input', ({ target }) => {
    if (!target.name) return;
    if (target.name === 'miejsce') keepRegionOrCities(target);
    changeFilters(historyKeyOf(target));
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    closeDialogs();
  });
  find('[data-reset-filters]', form).addEventListener('click', () => {
    for (const name of FILTER_NAMES) setFormValue(name, '');
    changeFilters(isDialogModal() ? 'dialog' : null);
  });
  find('[data-copy-link]', form).addEventListener('click', (event) => {
    copyLink(event.currentTarget, `${window.location.origin}${addressWith(filterParameters())}`);
  });
  for (const button of findAll('[data-sort]')) {
    button.addEventListener('click', () => {
      setFormValue('sort', NEXT_SORT[button.dataset.sort](currentSort()));
      changeFilters(null);
    });
  }
}

function restoreFromUrl() {
  lastHistoryKey = null;
  applyUrlToForm();
  render();
}

function connectHistory() {
  window.addEventListener('popstate', () => {
    closeDialogs();
    restoreFromUrl();
  });
  window.addEventListener('pageshow', restoreFromUrl);
}

function start() {
  recalculateDates();
  connectSaveButtons();
  if (form && timetable) {
    connectForm();
    connectDialog();
    connectPlaceDialog();
    connectHistory();
    restoreFromUrl();
  } else if (timetable) {
    render();
  }
  document.addEventListener('visibilitychange', recalculateOnNewDay);
  window.addEventListener('pageshow', recalculateOnNewDay);
}

start();
