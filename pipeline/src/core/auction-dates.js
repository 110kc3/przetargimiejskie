const DAY_MS = 864e5;
const MAX_DAYS_BEFORE_AUCTION = 60;

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS);
}

export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isPlausibleForAuction(date, auctionDate) {
  if (!date || !auctionDate) return Boolean(date);
  const daysBefore = daysBetween(date, auctionDate);
  return daysBefore >= 0 && daysBefore <= MAX_DAYS_BEFORE_AUCTION;
}
