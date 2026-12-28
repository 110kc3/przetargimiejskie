import { addDays, formatArea, formatDate, formatPln } from './polish-format.js';

const DEPOSIT_CHECK_DAYS = 14;
const MAX_LINE_BYTES = 75;
const SITE_ORIGIN = 'https://przetargimiejskie.pl';
const encoder = new TextEncoder();

const escapeText = (text) => text
  .replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r\n|\r|\n/g, '\\n');

function foldLine(line) {
  const parts = [''];
  let byteCount = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (byteCount + size > MAX_LINE_BYTES) {
      parts.push('');
      byteCount = 1;
    }
    parts[parts.length - 1] += character;
    byteCount += size;
  }
  return parts.join('\r\n ');
}

const compactDate = (isoDate) => isoDate.replaceAll('-', '');
const compactMoment = (moment) => moment.toISOString().replace(/[-:]|\.\d{3}/g, '');
const placeOf = ({ title, city_label: cityLabel }) => [title, cityLabel].filter(Boolean).join(', ');
const laterDate = (first, second) => (first > second ? first : second);

function depositEvent(offer, today) {
  if (offer.deposit_deadline) {
    return { type: 'wadium', date: offer.deposit_deadline, summary: `Ostatni dzień na wadium: ${placeOf(offer)}`, notes: ['Termin wadium według naszych danych. Potwierdź go w ogłoszeniu.'] };
  }
  return {
    type: 'sprawdz-wadium',
    date: laterDate(addDays(offer.date, -DEPOSIT_CHECK_DAYS), today),
    summary: `Sprawdź termin wadium w ogłoszeniu: ${placeOf(offer)}`,
    notes: ['To przypomnienie, nie termin. Nie znamy terminu wadium, a mógł już minąć.'],
  };
}

export function calendarEvents(offer, today) {
  const eventName = offer.is_negotiation ? 'Rokowania' : 'Przetarg';
  const events = [
    { type: 'przetarg', date: offer.date, summary: `${eventName}: ${placeOf(offer)}`, notes: [] },
    depositEvent(offer, today),
    offer.viewing_date ? { type: 'ogledziny', date: offer.viewing_date, summary: `Oględziny: ${placeOf(offer)}`, notes: [] } : null,
  ];
  return offer.date >= today ? events.filter((event) => event && event.date >= today) : [];
}

function describe(offer, notes) {
  return [
    ...notes,
    `Termin przetargu: ${formatDate(offer.date)}`,
    `Cena wywoławcza: ${formatPln(offer.price_pln, 'brak ceny w danych')}`,
    offer.area_m2 ? `Powierzchnia: ${formatArea(offer.area_m2)}` : '',
    offer.notice_url ? `Ogłoszenie urzędu: ${offer.notice_url}` : '',
    offer.page_url ? `Strona oferty: ${SITE_ORIGIN}${offer.page_url}` : '',
    'Decyduje ogłoszenie urzędu.',
  ].filter(Boolean).join('\n');
}

function eventLines(offer, { type, date, summary, notes }, stamp) {
  return [
    'BEGIN:VEVENT',
    `UID:${type}-${encodeURIComponent(offer.id)}@przetargimiejskie.pl`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compactDate(date)}`,
    `DTEND;VALUE=DATE:${compactDate(addDays(date, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(describe(offer, notes))}`,
    offer.page_url ? `URL:${SITE_ORIGIN}${offer.page_url}` : '',
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ].filter(Boolean);
}

export function buildCalendar(offers, { today, now = new Date() }) {
  const stamp = compactMoment(now);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//przetargimiejskie.pl//Terminy przetargow//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...offers.flatMap((offer) => calendarEvents(offer, today).flatMap((event) => eventLines(offer, event, stamp))),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export function downloadCalendar(offers, { today, fileName }) {
  const url = URL.createObjectURL(new Blob([buildCalendar(offers, { today })], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
