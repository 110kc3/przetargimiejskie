import { escapeHtml } from './site-shell.mjs';
import {
  DEPOSIT_WARNING_DAYS, entryState, hasLabel, lowestValidBid, offerGroup, showsCostBlock, statutoryDepositRange,
} from './offers.mjs';
import {
  dayOfMonth, daysBetween, formatArea, formatCount, formatDate, formatPln, formatPricePerSquareMetre,
  monthLabel, relativeDay, shortMonth, shortWeekday,
} from './polish-format.mjs';

export const UNKNOWN_DEADLINE_TEXT = 'brak w naszych danych, sprawdź w ogłoszeniu';

const MISSING_PRICE_TEXT = 'brak ceny w danych';
const MAX_ROW_LABELS = 2;
const MAX_CENTERED_CHART_LABELS = 4;
const PRICE_LIMITS = [100_000, 200_000, 300_000, 500_000, 1_000_000];

const KIND_LABELS = {
  mieszkalny: 'mieszkanie',
  zabudowana: 'dom lub budynek',
  uzytkowy: 'lokal użytkowy',
  garaz: 'garaż',
  grunt: 'działka',
  unknown: 'nieruchomość',
};

export const VOIVODESHIP_LABELS = {
  dolnoslaskie: 'dolnośląskie',
  'kujawsko-pomorskie': 'kujawsko-pomorskie',
  lubelskie: 'lubelskie',
  lubuskie: 'lubuskie',
  lodzkie: 'łódzkie',
  malopolskie: 'małopolskie',
  mazowieckie: 'mazowieckie',
  opolskie: 'opolskie',
  podkarpackie: 'podkarpackie',
  podlaskie: 'podlaskie',
  pomorskie: 'pomorskie',
  slaskie: 'śląskie',
  swietokrzyskie: 'świętokrzyskie',
  'warminsko-mazurskie': 'warmińsko-mazurskie',
  wielkopolskie: 'wielkopolskie',
  zachodniopomorskie: 'zachodniopomorskie',
};

const POLISH_SORT_ORDER = 'aąbcćdeęfghijklłmnńoóprsśtuwyzźż';

const LABEL_WARNINGS = {
  share: ({ share }) => ({ lead: `Na sprzedaż jest udział ${share}, a nie cała nieruchomość.`, detail: 'Dlatego nie podajemy ceny za metr.' }),
  restricted: () => ({ lead: 'Przetarg jest ograniczony.', detail: 'Mogą w nim wziąć udział tylko osoby, które spełniają warunki z ogłoszenia.' }),
  negotiations: () => ({ lead: 'To są rokowania, a nie przetarg.', detail: 'Zasady udziału i wymagane wpłaty określa ogłoszenie.' }),
  written: () => ({ lead: 'To jest przetarg pisemny.', detail: 'Ofertę składasz na piśmie. Termin i miejsce podaje ogłoszenie.' }),
  cooperative: () => ({ lead: 'Na sprzedaż jest spółdzielcze prawo do lokalu.', detail: 'To nie to samo co własność lokalu.' }),
  package: () => ({ lead: 'Kilka działek jest sprzedawanych razem.', detail: 'Cena dotyczy całego pakietu, dlatego nie podajemy ceny za metr.' }),
  two_dates: () => ({ lead: 'W danych są dwa terminy.', detail: 'Sprawdź w ogłoszeniu, który z nich obowiązuje.' }),
  unknown_result: () => ({ lead: 'Nie znamy wyniku co najmniej jednego wcześniejszego terminu.', detail: 'Nie ma go w danych, które zebraliśmy.' }),
};

const OUTCOME_LABELS = {
  sold: 'sprzedane',
  unsold: 'bez nabywcy',
  archived: 'wynik nieznany',
  no_winner: 'bez rozstrzygnięcia',
  cancelled: 'odwołany',
  unconfirmed: 'termin niepotwierdzony',
  undated_notice: 'ogłoszenie bez terminu w danych',
};

const CLOSED_TICKET_TITLES = {
  sold: 'Sprzedane',
  unsold: 'Bez nabywcy, brak nowego terminu w danych',
  cancelled: 'Przetarg odwołany, brak nowego terminu w danych',
  no_winner: 'Bez rozstrzygnięcia, brak nowego terminu w danych',
  past_unknown: 'Termin minął, wynik nieznany',
  archived: 'Wynik nieznany',
  unconfirmed: 'Termin niepotwierdzony, sprawdź w ogłoszeniu',
  undated: 'Brak terminu w danych, sprawdź w ogłoszeniu',
};

const present = (value) => value !== null && value !== undefined && value !== '';
const joinHtml = (parts, separator = '\n') => parts.filter(Boolean).join(separator);
export const kindLabel = (kind) => KIND_LABELS[kind] ?? KIND_LABELS.unknown;
export const unsoldRoundCount = ({ history = [] }) => history.filter(({ outcome }) => outcome === 'unsold').length;
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const formatMissingPrice = (price) => formatPln(price, MISSING_PRICE_TEXT);

const renderAttributes = (attributes) => Object.entries(attributes)
  .filter(([, value]) => present(value))
  .map(([name, value]) => ` data-${name}="${escapeHtml(value)}"`)
  .join('');

const rowData = (offer) => ({
  'offer-id': offer.id,
  city: offer.city,
  voivodeship: offer.voivodeship,
  type: offerGroup(offer.kind),
  date: offer.date,
  'deposit-deadline': offer.deposit_deadline,
  price: offer.price_pln,
  'price-m2': offer.price_m2,
  area: offer.area_m2,
  unsold: unsoldRoundCount(offer) || null,
  'legacy-ids': offer.legacy_ids?.length ? JSON.stringify(offer.legacy_ids) : null,
});

const ticketData = (offer) => ({
  ...rowData(offer),
  title: offer.title,
  'city-label': offer.city_label,
  'viewing-date': offer.viewing_date,
  'deposit-pln': offer.deposit_pln,
  'notice-url': offer.notice_url,
  'page-url': offer.page_url,
});

const field = (tag, name, className, text) =>
  `<${tag} class="${className}" data-field="${name}">${escapeHtml(text)}</${tag}>`;

const renderSaveLabels = () => '<span data-label-unsaved>Zapisz</span><span data-label-saved>Zapisane</span>';

export function renderSaveButton({ title }, { variant = 'row' } = {}) {
  const className = variant === 'row' ? 'save-button' : 'button';
  return `<button type="button" class="${className}" data-save aria-pressed="false" data-needs-js>${renderSaveLabels()}<span class="visually-hidden" data-field="save-title">: ${escapeHtml(title)}</span></button>`;
}

const renderRowLabels = (labels) => labels.filter((label) => !label.page_only).slice(0, MAX_ROW_LABELS)
  .map(({ text }) => `<span>${escapeHtml(text)}</span>`).join('');

function renderRowDate(date, today) {
  const isToday = date === today;
  const when = isToday ? 'dzisiaj' : `${shortMonth(date)}, ${shortWeekday(date)}`;
  return `<time class="offer-row__date" datetime="${date}" data-field="date"><span class="offer-row__day" data-field="day">${dayOfMonth(date)}</span><span class="offer-row__when" data-field="when">${when}</span></time>`;
}

function renderRowPrice(price) {
  if (!present(price)) return field('span', 'price', 'offer-row__price offer-row__price--missing', MISSING_PRICE_TEXT);
  return field('span', 'price', 'offer-row__price', formatPln(price));
}

export function renderOfferRow(offer, { today } = {}) {
  const className = offer.date === today ? 'offer-row offer-row--today' : 'offer-row';
  return `<li class="${className}"${renderAttributes(rowData(offer))}>${renderRowDate(offer.date, today)}<div class="offer-row__body"><a class="offer-row__title" href="${escapeHtml(offer.page_url)}" data-field="title">${escapeHtml(offer.title)}</a><p class="offer-row__facts">${joinHtml([
    field('span', 'city', 'offer-row__city', offer.city_label),
    field('span', 'type', 'offer-row__type', kindLabel(offer.kind)),
    present(offer.area_m2) ? field('span', 'area', 'offer-row__area', formatArea(offer.area_m2)) : '',
  ], ' ')}</p><p class="offer-row__money">${joinHtml([
    renderRowPrice(offer.price_pln),
    present(offer.price_m2) ? field('span', 'price-m2', 'offer-row__rate', formatPricePerSquareMetre(offer.price_m2)) : '',
  ], ' ')}</p><p class="offer-row__labels" data-field="labels">${renderRowLabels(offer.labels)}</p></div>${renderSaveButton(offer)}</li>`;
}

const renderHistoryTitle = (path, title) => (path
  ? `<a class="offer-row__title" href="${escapeHtml(path)}">${escapeHtml(title)}</a>`
  : `<span class="offer-row__title">${escapeHtml(title)}</span>`);

export function renderHistoryRow({ path, title, kind, area_m2: area, price_m2: rate, round }) {
  const { date, price_pln: price } = round;
  return `<li class="history-row"><time class="offer-row__date" datetime="${date}"><span class="offer-row__day">${dayOfMonth(date)}</span><span class="offer-row__when">${shortMonth(date)} ${date.slice(0, 4)}</span></time><div class="offer-row__body">${renderHistoryTitle(path, title)}<p class="offer-row__facts">${joinHtml([
    `<span class="offer-row__type">${kindLabel(kind)}</span>`,
    present(area) ? `<span class="offer-row__area">${formatArea(area)}</span>` : '',
  ], ' ')}</p><p class="offer-row__money">${joinHtml([
    renderHistoryPrice(price),
    present(rate) ? `<span class="offer-row__rate">${formatPricePerSquareMetre(rate)}</span>` : '',
  ], ' ')}</p><p class="offer-row__labels">${escapeHtml(roundOutcome(round))}</p></div></li>`;
}

const renderHistoryPrice = (price) => (present(price)
  ? `<span class="offer-row__price">${formatPln(price)}</span>`
  : `<span class="offer-row__price offer-row__price--missing">${MISSING_PRICE_TEXT}</span>`);

export function renderOfferRowTemplate() {
  const facts = [['city', 'offer-row__city'], ['type', 'offer-row__type'], ['area', 'offer-row__area']]
    .map(([name, className]) => field('span', name, className, '')).join(' ');
  const money = [['price', 'offer-row__price'], ['price-m2', 'offer-row__rate']]
    .map(([name, className]) => field('span', name, className, '')).join(' ');
  return `<template data-offer-row-template><li class="offer-row"><time class="offer-row__date" data-field="date"><span class="offer-row__day" data-field="day"></span><span class="offer-row__when" data-field="when"></span></time><div class="offer-row__body"><a class="offer-row__title" data-field="title"></a><p class="offer-row__facts">${facts}</p><p class="offer-row__money">${money}</p><p class="offer-row__labels" data-field="labels"></p><p class="offer-row__change" data-field="change"></p></div>${renderSaveButton({ title: '' })}</li></template>`;
}

export const offersText = (count) => formatCount(count, 'oferta', 'oferty', 'ofert');

function renderMonth(month, offers, context) {
  return `<section class="month" data-month="${month}"><h2 class="month__bar"><span>${capitalize(monthLabel(month))}</span><span class="month__count" data-month-count>${offersText(offers.length)}</span></h2><ul class="offer-list" data-offer-list>
${offers.map((offer) => renderOfferRow(offer, context)).join('\n')}
</ul></section>`;
}

const SORTABLE_COLUMNS = [
  { sort: 'termin', label: 'Data', ariaSort: 'ascending' },
  { label: 'Adres i miasto' },
  { label: 'Typ' },
  { label: 'Pow.', number: true },
  { sort: 'cena', label: 'Cena', number: true },
  { sort: 'm2', label: 'zł/m²', number: true },
];

function renderColumnHeader({ sort, label, number, ariaSort }) {
  const className = number ? ' class="offer-head__number"' : '';
  const ariaSortAttribute = ariaSort ? ` aria-sort="${ariaSort}"` : '';
  const content = sort ? `<button type="button" class="sort-button" data-sort="${sort}">${label}</button>` : label;
  return `<span role="columnheader"${className}${ariaSortAttribute}>${content}</span>`;
}

export const renderOfferHead = () =>
  `<div role="table" aria-label="Sortowanie listy ofert" data-needs-js><div class="offer-head" role="row">${SORTABLE_COLUMNS.map(renderColumnHeader).join('')}</div></div>`;

function renderEntryGroup(offers, context) {
  return `<details class="entry-group" data-entry-group${offers.length ? '' : ' hidden'}><summary><span>Przetarg w ciągu ${DEPOSIT_WARNING_DAYS} dni: <b data-entry-count>${offers.length}</b>. Wadium mogło już upłynąć.</span></summary><ul class="offer-list" data-entry-list>
${offers.map((offer) => renderOfferRow(offer, context)).join('\n')}
</ul></details>`;
}

const groupBy = (items, keyOf) => items.reduce((groups, item) => {
  const key = keyOf(item);
  return groups.set(key, [...(groups.get(key) ?? []), item]);
}, new Map());

export const isEntryUncertain = (offer, today) =>
  daysBetween(today, offer.date) <= DEPOSIT_WARNING_DAYS && entryState(offer, today) !== 'open_known';

export function renderOfferTimetable(offers, { today, withHead = true, withEntryGroup = true } = {}) {
  const context = { today };
  const byDate = [...offers].sort((first, second) => first.date.localeCompare(second.date) || first.id.localeCompare(second.id));
  const uncertain = withEntryGroup ? byDate.filter((offer) => isEntryUncertain(offer, today)) : [];
  const upcoming = byDate.filter((offer) => !uncertain.includes(offer));
  const months = [...groupBy(upcoming, (offer) => offer.date.slice(0, 7))];
  return `<div class="offer-timetable" data-offer-timetable>
${withEntryGroup ? renderEntryGroup(uncertain, context) : ''}
${withHead ? renderOfferHead() : ''}
${months.map(([month, monthOffers]) => renderMonth(month, monthOffers, context)).join('\n')}
<ul class="offer-list" data-sorted-list hidden></ul>
</div>`;
}

export const renderResultMessages = () => `<div class="result-line" data-result-line role="status"></div>
<div class="empty-result" data-empty-result hidden><p><strong>Brak ofert dla wybranych filtrów.</strong> Usuń jeden z nich:</p><div class="button-row" data-empty-actions></div></div>
<p class="notice notice--danger" data-stale-warning hidden></p>`;

const TYPE_OPTIONS = [['', 'Wszystkie'], ['mieszkania', 'Mieszkania'], ['dzialki', 'Działki'], ['inne', 'Inne']];

const SORT_OPTIONS = [
  ['termin', 'Najbliższy termin'], ['cena', 'Cena od najniższej'], ['cena-malejaco', 'Cena od najwyższej'],
  ['m2', 'Cena za m² od najniższej'], ['m2-malejaco', 'Cena za m² od najwyższej'],
];

const UNKNOWN_VOIVODESHIP = 'inne';
const polishSortKey = (text) => [...text.toLowerCase()]
  .map((letter) => String.fromCharCode(POLISH_SORT_ORDER.indexOf(letter) + 65)).join('');
const comparePolish = (first, second) => {
  const [firstKey, secondKey] = [polishSortKey(first), polishSortKey(second)];
  return firstKey < secondKey ? -1 : Number(firstKey > secondKey);
};

const renderOption = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;

const renderPlaceCheck = (value, label, count, className = '') =>
  `<label class="check place-check${className}" data-place-option="${escapeHtml(label)}"><input type="checkbox" name="miejsce" value="${escapeHtml(value)}" /><span>${escapeHtml(label)}</span><span class="check__count">${count}</span></label>`;

function renderVoivodeshipPlaces([voivodeship, offers]) {
  const label = VOIVODESHIP_LABELS[voivodeship] ?? voivodeship;
  const wholeOption = voivodeship === UNKNOWN_VOIVODESHIP ? '' : renderPlaceCheck(`woj-${voivodeship}`, label, offers.length, ' place-check--region');
  const cities = [...groupBy(offers, (offer) => offer.city)]
    .map(([city, cityOffers]) => ({ city, label: cityOffers[0].city_label, count: cityOffers.length }))
    .sort((first, second) => comparePolish(first.label, second.label));
  return `<div class="place-group" role="group" aria-label="${escapeHtml(label)}" data-place-group>${wholeOption}${cities.map(({ city, label: cityLabel, count }) => renderPlaceCheck(city, cityLabel, count)).join('')}</div>`;
}

function renderPlaceGroups(offers) {
  const labelOf = (voivodeship) => VOIVODESHIP_LABELS[voivodeship] ?? voivodeship;
  return [...groupBy(offers, (offer) => offer.voivodeship ?? UNKNOWN_VOIVODESHIP)]
    .sort(([first, firstOffers], [second, secondOffers]) => secondOffers.length - firstOffers.length || comparePolish(labelOf(first), labelOf(second)))
    .map(renderVoivodeshipPlaces).join('');
}

const renderQuietCity = ({ path, label }) =>
  `<li data-quiet-city="${escapeHtml(label)}" hidden><a href="${escapeHtml(path)}">${escapeHtml(label)}</a> <span class="quiet">teraz bez ofert, zobacz wyniki</span></li>`;

function renderPlaceFilter(offers, quietCities) {
  return `<div class="place-filter">
      <span class="field__label field__label--quick" id="miejsce-nazwa">Miasto lub województwo</span>
      <button type="button" class="control place-filter__open" data-open-places aria-haspopup="dialog"><span class="visually-hidden">Miejsce: </span><span data-place-summary>Cała Polska</span></button>
      <dialog class="filter-dialog place-dialog" data-place-dialog aria-labelledby="miejsce-nazwa">
        <div class="filter-dialog__head"><h2>Miejsce</h2><button type="button" class="button button--quiet" data-close-places>Zamknij</button></div>
        <div class="place-dialog__search"><input class="control" type="search" data-place-search aria-label="Szukaj miasta lub województwa" placeholder="Wpisz miasto" autocomplete="off" spellcheck="false" enterkeyhint="done" /><div class="place-chips" data-place-chips></div></div>
        <div class="place-list" data-place-list tabindex="-1">${renderPlaceGroups(offers)}<ul class="place-list__quiet">${quietCities.map(renderQuietCity).join('')}</ul><p class="quiet" data-place-missing role="status" hidden>Nie znaleźliśmy takiego miasta. Nie obejmujemy całej Polski.</p></div>
        <div class="filter-dialog__submit"><button type="button" class="button button--primary" data-close-places data-place-submit>Pokaż ${offersText(offers.length)}</button></div>
      </dialog>
    </div>`;
}

const renderPriceOptions = () => renderOption('', 'Każda cena')
  + PRICE_LIMITS.map((limit) => renderOption(limit, `do ${formatPln(limit)}`)).join('');

function renderTypeOption([value, label]) {
  return `<label><input type="radio" name="typ" value="${value}"${value ? '' : ' checked'} /><span>${label}</span></label>`;
}

const renderSelect = (name, label, optionsHtml, labelClass = '') =>
  `<label class="field"><span class="field__label${labelClass}">${label}</span><select class="control" name="${name}">${optionsHtml}</select></label>`;

const renderCheck = (name, label, count) =>
  `<label class="check"><input type="checkbox" name="${name}" value="1" /><span>${label}</span><span class="check__count">${count}</span></label>`;

function renderFilterDialog(offers) {
  const unsoldBefore = offers.filter((offer) => unsoldRoundCount(offer) > 0).length;
  const knownDeadline = offers.filter((offer) => offer.deposit_deadline).length;
  return `<dialog class="filter-dialog" data-filter-dialog aria-label="Więcej filtrów">
    <div class="filter-dialog__head"><h2>Filtry</h2><button type="button" class="button button--quiet" data-close-filters>Zamknij</button></div>
    <div class="filter-dialog__fields">
      <label class="field"><span class="field__label">Powierzchnia od (m²)</span><input class="control" type="number" name="pow" min="1" max="100000" step="1" inputmode="numeric" /></label>
      <div>${renderCheck('bez-nabywcy', 'Wcześniej bez nabywcy', unsoldBefore)}${renderCheck('wadium', 'Znany termin wadium', knownDeadline)}</div>
      ${renderSelect('sort', 'Kolejność', SORT_OPTIONS.map(([value, label]) => renderOption(value, label)).join(''))}
      <div class="button-row"><button type="button" class="button" data-copy-link>Kopiuj link</button><button type="button" class="button button--quiet" data-reset-filters>Wyczyść filtry</button></div>
    </div>
    <div class="filter-dialog__submit"><button type="button" class="button button--primary" data-apply-filters>Pokaż ${offersText(offers.length)}</button></div>
  </dialog>`;
}

export function renderFilterBar(offers, quietCities = []) {
  return `<form class="filter-bar" data-filter-form data-needs-js role="search" aria-label="Filtry ofert">
  <div class="filter-bar__quick">
    <fieldset class="type-switch"><legend class="visually-hidden">Typ nieruchomości</legend>${TYPE_OPTIONS.map(renderTypeOption).join('')}</fieldset>
    ${renderPlaceFilter(offers, quietCities)}
    ${renderSelect('cena', 'Cena do', renderPriceOptions(), ' field__label--quick')}
    <button type="button" class="button" data-open-filters aria-haspopup="dialog">Filtry <span data-filter-count></span></button>
  </div>
  ${renderFilterDialog(offers)}
</form>`;
}

const renderFact = (label, valueHtml, { className = '', valueClass = '', name = '' } = {}) =>
  `<div${className ? ` class="${className}"` : ''}${name ? ` data-field="${name}"` : ''}><dt>${label}</dt><dd${valueClass ? ` class="${valueClass}"` : ''}>${valueHtml}</dd></div>`;

const renderDateFact = (label, date, name) => (date
  ? renderFact(label, escapeHtml(formatDate(date)), { name })
  : renderFact(label, UNKNOWN_DEADLINE_TEXT, { valueClass: 'ticket__unknown', name }));

function renderPriceFact({ price_pln: price, price_m2: rate }, label = 'Cena wywoławcza') {
  if (!present(price)) return renderFact(label, MISSING_PRICE_TEXT, { valueClass: 'ticket__unknown' });
  const rateHtml = present(rate) ? `<small>${formatPricePerSquareMetre(rate)}</small>` : '';
  return renderFact(label, `${formatPln(price)}${rateHtml}`, { className: 'ticket__price' });
}

function renderLowestBidFact(offer) {
  if (hasLabel(offer, 'written')) {
    return renderFact('Najniższa ważna oferta', `więcej niż ${formatPln(offer.price_pln)}<small>w przetargu pisemnym oferta musi być wyższa od ceny wywoławczej. <a href="/jak-kupic/#postapienie">Dowiedz się więcej</a></small>`);
  }
  return renderFact('Najniższa ważna oferta', `${formatPln(lowestValidBid(offer.price_pln))}<small>cena wywoławcza i jedno minimalne postąpienie. <a href="/jak-kupic/#postapienie">Jak to liczymy</a></small>`);
}

function renderCostFacts(offer) {
  if (!showsCostBlock(offer)) return '';
  const range = statutoryDepositRange(offer.price_pln);
  const deposit = present(offer.deposit_pln)
    ? formatPln(offer.deposit_pln)
    : `ustawowo 5-20% ceny: <span class="nowrap">od ${formatPln(range.minimum)}</span> <span class="nowrap">do ${formatPln(range.maximum)}</span>`;
  return joinHtml([
    renderFact('Wadium', deposit, { valueClass: present(offer.deposit_pln) ? '' : 'ticket__unknown' }),
    renderLowestBidFact(offer),
  ]);
}

const DEPOSIT_STATE_TEXTS = { deposit_passed: 'Termin minął.', deposit_maybe_passed: 'Termin mógł już minąć.' };

function renderDepositFact(offer, today) {
  const { deposit_deadline: deadline } = offer;
  const state = `<strong class="ticket__alert" data-deposit-state>${DEPOSIT_STATE_TEXTS[entryState(offer, today)] ?? ''}</strong>`;
  return renderFact('Wadium do', `${deadline ? formatDate(deadline) : UNKNOWN_DEADLINE_TEXT}${state}`, {
    valueClass: deadline ? '' : 'ticket__unknown', name: 'deposit-deadline',
  });
}

export function eventName(offer) {
  if (hasLabel(offer, 'negotiations')) return 'Rokowania';
  return hasLabel(offer, 'restricted') ? 'Przetarg ograniczony' : 'Przetarg';
}

const opensGeneralList = (url) => /\/katalog-nieruchomosci[^/]*$/i.test(url);

export function renderTicket(offer, { today }) {
  return `<section class="ticket" aria-label="Najważniejsze dane" data-ticket${renderAttributes(ticketData(offer))}>
  <div class="ticket__lead"><p>${eventName(offer)}</p><p class="ticket__date"><time datetime="${offer.date}">${formatDate(offer.date)}</time></p><p class="ticket__countdown" data-countdown>${relativeDay(offer.date, today)}</p></div>
  <dl class="ticket__facts">
    ${joinHtml([
    renderDepositFact(offer, today),
    renderDateFact('Oględziny', offer.viewing_date, 'viewing-date'),
    renderPriceFact(offer),
    renderCostFacts(offer),
  ], '\n    ')}
  </dl>
</section>`;
}

export function renderTicketActions(offer) {
  return `<div class="ticket__actions" data-ticket-actions><a class="button button--primary" href="${escapeHtml(offer.notice_url)}" rel="nofollow noopener">${opensGeneralList(offer.notice_url) ? 'Otwórz wykaz urzędu' : 'Otwórz ogłoszenie urzędu'}</a>${renderSaveButton(offer, { variant: 'button' })}<button type="button" class="button" data-calendar data-needs-js>Dodaj do kalendarza</button></div>`;
}

export function renderActionBar(offer) {
  return `<div class="action-bar" data-action-bar hidden><span class="action-bar__price">${formatMissingPrice(offer.price_pln)}</span><a class="button button--primary" href="${escapeHtml(offer.notice_url)}" rel="nofollow noopener">${opensGeneralList(offer.notice_url) ? 'Wykaz' : 'Ogłoszenie'}</a></div>`;
}

export function renderClosedTicket(property) {
  const { state, date, final_price_pln: finalPrice, notice_url: noticeUrl } = property;
  const title = CLOSED_TICKET_TITLES[state];
  if (!title) throw new Error(`unknown closed ticket state: ${state}`);
  return `<section class="ticket ticket--closed" aria-label="Najważniejsze dane" data-ticket data-state="${state}"${renderAttributes(ticketData(property))}>
  <div class="ticket__lead"><p>Stan</p><p class="ticket__date">${title}</p></div>
  <dl class="ticket__facts">
    ${joinHtml([
    date ? renderFact(state === 'unconfirmed' ? 'Termin w danych' : 'Ostatni termin', formatDate(date)) : '',
    state === 'sold' && present(finalPrice) ? renderFact('Cena sprzedaży', formatPln(finalPrice), { className: 'ticket__price' }) : '',
    renderPriceFact(property),
  ], '\n    ')}
  </dl>
</section>
<div class="ticket__actions" data-ticket-actions>${noticeUrl ? `<a class="button button--primary" href="${escapeHtml(noticeUrl)}" rel="nofollow noopener">Otwórz dokument urzędu</a>` : ''}${renderSaveButton(property, { variant: 'button' })}</div>`;
}

function depositWarning(offer, today) {
  const state = entryState(offer, today);
  if (state === 'deposit_passed') return { lead: 'Termin wpłaty wadium minął.', detail: `W naszych danych był to ${formatDate(offer.deposit_deadline)}.` };
  if (state === 'deposit_maybe_passed') return { lead: 'Termin wpłaty wadium mógł już minąć.', detail: 'Sprawdź go w ogłoszeniu, zanim pojedziesz na przetarg.' };
  return null;
}

export const offerWarnings = (offer, today) => [
  depositWarning(offer, today),
  ...offer.labels.map(({ code }) => LABEL_WARNINGS[code]?.(offer)),
].filter(Boolean);

export function renderWarnings(warnings) {
  if (!warnings.length) return '';
  return `<ul class="warnings" data-warnings>${warnings.map(({ lead, detail }) => `<li><strong>${escapeHtml(lead)}</strong> ${escapeHtml(detail ?? '')}</li>`).join('')}</ul>`;
}

const roundState = (round) => {
  if (round.current) return 'current';
  return round.outcome === 'unsold' || round.outcome === 'sold' ? round.outcome : 'unknown';
};

function renderTread(round, index, highestPrice) {
  if (!present(round.price_pln)) return '';
  const y = 100 - (round.price_pln / highestPrice) * 100;
  const state = roundState(round);
  return `<rect class="steps-chart__area--${state}" x="${index * 100}" y="${y.toFixed(2)}" width="100" height="${(100 - y).toFixed(2)}" /><line class="steps-chart__tread--${state}" x1="${index * 100}" x2="${(index + 1) * 100}" y1="${y.toFixed(2)}" y2="${y.toFixed(2)}" />`;
}

function renderRiser(rounds, index, highestPrice) {
  const [previous, next] = [rounds[index - 1], rounds[index]];
  if (!previous || !present(previous.price_pln) || !present(next.price_pln)) return '';
  const heights = [previous, next].map(({ price_pln: price }) => (100 - (price / highestPrice) * 100).toFixed(2));
  return `<line class="steps-chart__riser" x1="${index * 100}" x2="${index * 100}" y1="${heights[0]}" y2="${heights[1]}" />`;
}

const isChartLabelVisible = (index, count) => count <= MAX_CENTERED_CHART_LABELS || index === 0 || index === count - 1;

function chartLabelPlacement(index, count) {
  if (count > MAX_CENTERED_CHART_LABELS && index === 0) return { left: 0, modifier: ' steps-chart__label--start' };
  if (count > MAX_CENTERED_CHART_LABELS && index === count - 1) return { left: 100, modifier: ' steps-chart__label--end' };
  return { left: ((index + 0.5) / count) * 100, modifier: '' };
}

function renderChartLabel(round, index, { count, highestPrice }) {
  const center = `left:${(((index + 0.5) / count) * 100).toFixed(2)}%`;
  if (!present(round.price_pln)) return `<span class="steps-chart__label" style="${center};bottom:0">?</span>`;
  const bottom = `bottom:${((round.price_pln / highestPrice) * 100).toFixed(2)}%`;
  const marker = round.current ? `<span class="steps-chart__marker" style="${center};${bottom}"></span>` : '';
  if (!isChartLabelVisible(index, count)) return marker;
  const { left, modifier } = chartLabelPlacement(index, count);
  const className = `steps-chart__label${round.current ? ' steps-chart__label--current' : ''}${modifier}`;
  return `${marker}<span class="${className}" style="left:${left.toFixed(2)}%;${bottom}">${formatPln(round.price_pln)}</span>`;
}

const chartDate = (date) => `${date.slice(5, 7)}.${date.slice(0, 4)}`;

function renderChartDates(rounds) {
  const isWide = rounds.length > MAX_CENTERED_CHART_LABELS;
  const shownRounds = isWide ? [rounds[0], rounds.at(-1)] : rounds;
  const className = isWide ? 'steps-chart__dates steps-chart__dates--wide' : 'steps-chart__dates';
  return `<div class="${className}">${shownRounds.map(({ date }) => `<span>${date ? chartDate(date) : ''}</span>`).join('')}</div>`;
}

export function renderStepChart(rounds) {
  const prices = rounds.map(({ price_pln: price }) => price).filter(present);
  if (prices.length < 2) return '';
  const count = rounds.length;
  const highestPrice = Math.max(...prices);
  return `<div class="steps-chart" data-step-chart aria-hidden="true"><div class="steps-chart__plot"><svg viewBox="0 0 ${count * 100} 100" preserveAspectRatio="none">${rounds.map((round, index) => renderRiser(rounds, index, highestPrice) + renderTread(round, index, highestPrice)).join('')}</svg>${rounds.map((round, index) => renderChartLabel(round, index, { count, highestPrice })).join('')}</div>${renderChartDates(rounds)}</div>`;
}

export function roundOutcome(round) {
  if (round.current) return 'zaplanowany';
  if (round.outcome === 'sold' && present(round.final_price_pln)) return `sprzedane za ${formatPln(round.final_price_pln)}`;
  return OUTCOME_LABELS[round.outcome] ?? OUTCOME_LABELS.archived;
}

function renderRound(round) {
  const priceClass = present(round.price_pln) ? 'round-list__price' : 'round-list__price round-list__price--missing';
  const source = round.source_url
    ? `<a href="${escapeHtml(round.source_url)}" rel="nofollow noopener">dokument<span class="visually-hidden"> z terminu ${round.date ? formatDate(round.date) : 'bez daty'}</span></a>`
    : '';
  return `<li><span class="round-list__date">${round.date ? formatDate(round.date) : 'bez daty'}</span><span class="${priceClass}">${formatMissingPrice(round.price_pln)}</span><span class="round-list__outcome round-list__outcome--${roundState(round)}">${escapeHtml(roundOutcome(round))}</span><span class="round-list__source">${source}</span></li>`;
}

export const renderRoundList = (rounds) => `<ol class="round-list" data-round-list>${rounds.map(renderRound).join('')}</ol>`;
