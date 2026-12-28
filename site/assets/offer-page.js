import { daysBetween, formatDate, relativeDay, warsawDate } from './polish-format.js';
import { downloadCalendar } from './calendar.js';
import { connectSaveButtons, offerFromTicket, refreshLooseRows } from './page-tools.js';

const DEPOSIT_WARNING_DAYS = 8;

const ticket = document.querySelector('[data-ticket]');
const actions = document.querySelector('[data-ticket-actions]');
const actionBar = document.querySelector('[data-action-bar]');
const calendarButton = document.querySelector('[data-calendar]');
const depositState = document.querySelector('[data-deposit-state]');
const offersLink = document.querySelector('.crumbs a[href="/"]');
const isOpenOffer = Boolean(ticket) && !ticket.dataset.state;

function depositWarning({ date, depositDeadline }, today) {
  if (depositDeadline && depositDeadline < today) {
    return { lead: 'Termin wpłaty wadium minął.', detail: `W naszych danych był to ${formatDate(depositDeadline)}.` };
  }
  if (!depositDeadline && daysBetween(today, date) <= DEPOSIT_WARNING_DAYS) {
    return { lead: 'Termin wpłaty wadium mógł już minąć.', detail: 'Sprawdź go w ogłoszeniu, zanim pojedziesz na przetarg.' };
  }
  return null;
}

function depositStateText({ date, depositDeadline }, today) {
  if (date < today || (depositDeadline && depositDeadline < today)) return 'Termin minął.';
  return !depositDeadline && daysBetween(today, date) <= DEPOSIT_WARNING_DAYS ? 'Termin mógł już minąć.' : '';
}

function findWarningList() {
  const existing = document.querySelector('[data-warnings]');
  if (existing) return existing;
  const list = document.createElement('ul');
  list.className = 'warnings';
  list.dataset.warnings = '';
  document.querySelector('.decision__main')?.prepend(list);
  return list;
}

function showWarning({ lead, detail }) {
  const list = findWarningList();
  if ([...list.querySelectorAll('strong')].some((strong) => strong.textContent === lead)) return;
  const item = document.createElement('li');
  const strong = document.createElement('strong');
  strong.textContent = lead;
  item.append(strong, ` ${detail}`);
  list.prepend(item);
}

function showPastAuction() {
  ticket.classList.add('ticket--closed');
  ticket.querySelector('.ticket__lead p').textContent = 'Termin minął, wynik nieznany';
  if (calendarButton) calendarButton.hidden = true;
  document.querySelector('[data-next-steps]')?.remove();
}

function refreshDates() {
  const today = warsawDate();
  refreshLooseRows(document.querySelectorAll('.offer-row'), today);
  if (!isOpenOffer) return;
  ticket.querySelector('[data-countdown]').textContent = relativeDay(ticket.dataset.date, today);
  depositState.textContent = depositStateText(ticket.dataset, today);
  if (ticket.dataset.date < today) {
    showPastAuction();
    return;
  }
  const warning = depositWarning(ticket.dataset, today);
  if (warning) showWarning(warning);
}

function keepFiltersInOffersLink() {
  if (!offersLink || !URL.canParse(document.referrer)) return;
  const { origin, pathname, search } = new URL(document.referrer);
  if (origin === window.location.origin && pathname === '/') offersLink.setAttribute('href', `/${search}`);
}

function connectCalendar() {
  calendarButton?.addEventListener('click', () => {
    const offer = {
      ...offerFromTicket(ticket),
      is_negotiation: ticket.querySelector('.ticket__lead p').textContent === 'Rokowania',
    };
    const pageName = window.location.pathname.split('/').filter(Boolean).at(-1) ?? 'oferta';
    downloadCalendar([offer], { today: warsawDate(), fileName: `przetarg-${pageName}.ics` });
  });
}

function showActionBar(isShown) {
  actionBar.hidden = !isShown;
  document.body.style.paddingBottom = isShown ? `${actionBar.offsetHeight}px` : '';
}

function connectActionBar() {
  if (!actionBar || !ticket || !('IntersectionObserver' in window)) return;
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    }
    showActionBar(visible.size === 0);
  });
  for (const element of [ticket, actions].filter(Boolean)) observer.observe(element);
}

refreshDates();
keepFiltersInOffersLink();
connectSaveButtons();
connectCalendar();
connectActionBar();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshDates();
});
