const MONTHS_NOMINATIVE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MONTHS_GENITIVE = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MONTHS_LOCATIVE = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const MONTHS_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const WEEKDAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const WEEKDAYS_SHORT = ['nd.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'];
const DAY_IN_MILLISECONDS = 86_400_000;
const GROUP_SEPARATOR = '\u00a0';

export const MISSING_TEXT = 'brak danych';

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const utcDate = (isoDate) => new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
const toIsoDate = (date) => date.toISOString().slice(0, 10);
const dateParts = (isoDate) => isoDate.slice(0, 10).split('-').map(Number);

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = utcDate(value);
  return !Number.isNaN(parsed.valueOf()) && toIsoDate(parsed) === value;
}

export function addDays(isoDate, days) {
  return toIsoDate(new Date(utcDate(isoDate).valueOf() + days * DAY_IN_MILLISECONDS));
}

export function addMonths(isoDate, months) {
  const [year, month, day] = dateParts(isoDate);
  const lastDayOfTargetMonth = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return toIsoDate(new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDayOfTargetMonth))));
}

export function daysBetween(fromDate, toDate) {
  return Math.round((utcDate(toDate) - utcDate(fromDate)) / DAY_IN_MILLISECONDS);
}

export function warsawDate(moment = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(moment);
  const valueOf = (type) => parts.find((part) => part.type === type).value;
  return `${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`;
}

export function pluralForm(count, one, few, many) {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  const isFew = lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14);
  return isFew ? few : many;
}

export function formatNumber(value, maximumFractionDigits = 0) {
  if (!isFiniteNumber(value)) return MISSING_TEXT;
  const [whole, fraction = ''] = Math.abs(value).toFixed(maximumFractionDigits).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, GROUP_SEPARATOR);
  const trimmedFraction = fraction.replace(/0+$/, '');
  const magnitude = trimmedFraction ? `${grouped},${trimmedFraction}` : grouped;
  return value < 0 && magnitude !== '0' ? `-${magnitude}` : magnitude;
}

export const formatCount = (count, one, few, many) => `${formatNumber(count)} ${pluralForm(count, one, few, many)}`;

function formatMeasure(value, unit, maximumFractionDigits, missingText) {
  return isFiniteNumber(value) ? `${formatNumber(value, maximumFractionDigits)} ${unit}` : missingText;
}

export function formatPln(value, missingText = MISSING_TEXT) {
  if (!isFiniteNumber(value)) return missingText;
  if (Number.isInteger(value)) return `${formatNumber(value)} zł`;
  const [whole, grosze] = value.toFixed(2).split('.');
  return grosze === '00' ? `${formatNumber(Number(whole))} zł` : `${formatNumber(Number(whole))},${grosze} zł`;
}

export const formatArea = (value, missingText = MISSING_TEXT) => formatMeasure(value, 'm²', 2, missingText);
export const formatPricePerSquareMetre = (value, missingText = MISSING_TEXT) => formatMeasure(value, 'zł/m²', 0, missingText);

export function formatDate(isoDate, missingText = MISSING_TEXT) {
  if (!isoDate) return missingText;
  const [year, month, day] = dateParts(isoDate);
  return `${day} ${MONTHS_GENITIVE[month - 1]} ${year}`;
}

export function formatNumericDate(isoDate, missingText = MISSING_TEXT) {
  if (!isoDate) return missingText;
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}.${month}.${year}`;
}

export const dayOfMonth = (isoDate) => dateParts(isoDate)[2];
export const shortMonth = (isoDate) => MONTHS_SHORT[dateParts(isoDate)[1] - 1];
export const weekday = (isoDate) => WEEKDAYS[utcDate(isoDate).getUTCDay()];
export const shortWeekday = (isoDate) => WEEKDAYS_SHORT[utcDate(isoDate).getUTCDay()];

function formatMonth(yearMonth, monthNames) {
  const [year, month] = yearMonth.split('-').map(Number);
  return `${monthNames[month - 1]} ${year}`;
}

export const monthLabel = (yearMonth) => formatMonth(yearMonth, MONTHS_NOMINATIVE);
export const monthLocative = (yearMonth) => formatMonth(yearMonth, MONTHS_LOCATIVE);

export function relativeDay(isoDate, today) {
  const days = daysBetween(today, isoDate);
  if (days === 0) return 'dzisiaj';
  if (days === 1) return 'jutro';
  if (days === -1) return 'wczoraj';
  return days > 0 ? `za ${days} dni` : `${-days} dni temu`;
}
