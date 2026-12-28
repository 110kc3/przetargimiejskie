import { relativeDay, shortMonth, shortWeekday } from './polish-format.js';
import { addSaved, isSameOffer, readSaved, removeSaved, saveFailureText, SAVED_STORAGE_KEY } from './saved-store.js';

const COPIED_TEXT_DURATION = 2_000;

const numberOrNull = (text) => (text === undefined ? null : Number(text));
export const fieldOf = (root, name) => root.querySelector(`[data-field="${name}"]`);
const fieldText = (root, name) => fieldOf(root, name)?.textContent.trim() || null;

function parseLegacyIds(text) {
  try {
    return JSON.parse(text ?? '[]');
  } catch {
    return [];
  }
}

export function offerFromRow(row) {
  return {
    id: row.dataset.offerId,
    legacy_ids: parseLegacyIds(row.dataset.legacyIds),
    city_label: fieldText(row, 'city'),
    type_label: fieldText(row, 'type'),
    title: fieldText(row, 'title'),
    area_m2: numberOrNull(row.dataset.area),
    price_pln: numberOrNull(row.dataset.price),
    price_m2: numberOrNull(row.dataset.priceM2),
    date: row.dataset.date ?? null,
    page_url: fieldOf(row, 'title')?.getAttribute('href') ?? null,
  };
}

export function offerFromTicket(ticket) {
  const { dataset } = ticket;
  return {
    id: dataset.offerId,
    legacy_ids: parseLegacyIds(dataset.legacyIds),
    city_label: dataset.cityLabel ?? null,
    title: dataset.title ?? null,
    area_m2: numberOrNull(dataset.area),
    price_pln: numberOrNull(dataset.price),
    price_m2: numberOrNull(dataset.priceM2),
    date: dataset.date ?? null,
    deposit_deadline: dataset.depositDeadline ?? null,
    viewing_date: dataset.viewingDate ?? null,
    page_url: dataset.pageUrl ?? window.location.pathname,
    notice_url: dataset.noticeUrl ?? null,
  };
}

function offerOfButton(button) {
  const row = button.closest('.offer-row');
  if (row) return offerFromRow(row);
  const ticket = document.querySelector('[data-ticket]');
  return ticket ? offerFromTicket(ticket) : null;
}

export function showSavedCount() {
  const { offers } = readSaved();
  for (const counter of document.querySelectorAll('[data-saved-count]')) {
    counter.textContent = offers.length ? `(${offers.length})` : '';
  }
}

function refreshSaveButtons(buttons) {
  const { offers } = readSaved();
  for (const button of buttons) {
    const offer = offerOfButton(button);
    button.setAttribute('aria-pressed', String(Boolean(offer) && offers.some((known) => isSameOffer(known, offer))));
  }
  showSavedCount();
}

function saveFailureHost(button) {
  const row = button.closest('.offer-row');
  return row
    ? { parent: row.querySelector('.offer-row__body'), className: 'offer-row__change' }
    : { parent: button.closest('[data-ticket-actions]')?.parentElement, className: 'notice notice--danger' };
}

function showSaveFailure(button, reason) {
  const { parent, className } = saveFailureHost(button);
  if (!parent) return;
  const message = parent.querySelector('[data-save-failure]') ?? document.createElement('p');
  message.className = className;
  message.dataset.saveFailure = '';
  message.setAttribute('role', 'alert');
  if (!message.isConnected) parent.append(message);
  message.textContent = saveFailureText(reason);
}

const clearSaveFailures = () => document.querySelectorAll('[data-save-failure]').forEach((message) => message.remove());

function toggleSaved(button) {
  const offer = offerOfButton(button);
  if (!offer) return;
  const isSaved = button.getAttribute('aria-pressed') === 'true';
  const result = isSaved ? removeSaved(offer) : addSaved([offer]);
  clearSaveFailures();
  if (!result.ok) showSaveFailure(button, result.reason);
}

export function onSavedChange(listener) {
  window.addEventListener('storage', (event) => {
    if (event.key === SAVED_STORAGE_KEY || event.key === null) listener();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) listener();
  });
}

export function connectSaveButtons() {
  const buttons = [...document.querySelectorAll('[data-save]')];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      toggleSaved(button);
      refreshSaveButtons(buttons);
    });
  }
  refreshSaveButtons(buttons);
  onSavedChange(() => refreshSaveButtons(buttons));
}

export function showRowDate(row, today) {
  const { date } = row.dataset;
  const isToday = date === today;
  row.classList.toggle('offer-row--today', isToday);
  fieldOf(row, 'when').textContent = isToday ? relativeDay(date, today) : `${shortMonth(date)}, ${shortWeekday(date)}`;
}

export function refreshLooseRows(rows, today) {
  for (const row of rows) {
    row.hidden = row.dataset.date < today;
    showRowDate(row, today);
  }
}

export async function copyLink(button, link) {
  const originalText = button.dataset.originalText ?? button.textContent;
  button.dataset.originalText = originalText;
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = 'Skopiowano link';
    setTimeout(() => { button.textContent = originalText; }, COPIED_TEXT_DURATION);
  } catch {
    window.prompt('Skopiuj ten link:', link);
  }
}
