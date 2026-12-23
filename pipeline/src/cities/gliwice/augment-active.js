import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getText } from '../../core/fetch.js';
import { urlCacheKey } from '../../core/hash.js';

const DETAIL_CACHE_DIR = fileURLToPath(new URL('../../../detail-cache/', import.meta.url));

const WADIUM_RE =
  /wniesienie\s+do\s+(\d{1,2})\.(\d{1,2})\.(\d{4})\s*r?\.?\s*wadium/i;
const VIEWING_RE =
  /(?:Termin\s+udost[ęe]pnienia|udost[ęe]pnienia\s+lokalu)[^.]*?(\d{1,2})\.(\d{1,2})\.(\d{4})/i;

const MAX_DAYS_BEFORE_AUCTION = 60;
const DAY_MS = 864e5;

export function isPlausibleForAuction(date, auctionDate) {
  if (!date || !auctionDate) return Boolean(date);
  const daysBefore = (Date.parse(auctionDate) - Date.parse(date)) / DAY_MS;
  return daysBefore >= 0 && daysBefore <= MAX_DAYS_BEFORE_AUCTION;
}

function isoFromMatch(match) {
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : null;
}

function datesFromPage(html) {
  const flat = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return {
    wadium_deadline: isoFromMatch(WADIUM_RE.exec(flat)),
    viewing_date: isoFromMatch(VIEWING_RE.exec(flat)),
  };
}

function isCurrent(rec, auctionDate) {
  return Boolean(rec) && 'wadium_deadline' in rec && 'viewing_date' in rec
    && rec.dates_for_auction === auctionDate
    && (!rec.wadium_deadline || isPlausibleForAuction(rec.wadium_deadline, auctionDate));
}

async function readRecord(cachePath) {
  if (!existsSync(cachePath)) return null;
  try { return JSON.parse(await readFile(cachePath, 'utf8')); } catch { return null; }
}

export async function augmentActiveWithWadium(active, { fetchPage = getText, cacheDir = DETAIL_CACHE_DIR } = {}) {
  let refetched = 0;
  for (const a of active) {
    if (!a.detail_url) continue;
    const auctionDate = a.auction_date ?? null;
    const cachePath = join(cacheDir, urlCacheKey(a.detail_url) + '.json');
    let rec = await readRecord(cachePath);
    if (!isCurrent(rec, auctionDate)) {
      try {
        const dates = datesFromPage(await fetchPage(a.detail_url));
        rec = { ...(rec || {}), ...dates, dates_for_auction: auctionDate, fetched_at: new Date().toISOString() };
        await writeFile(cachePath, JSON.stringify(rec, null, 2));
        refetched++;
      } catch (err) {
        console.error('  WARN wadium/viewing fetch failed for', a.detail_url, err.message);
      }
    }
    a.wadium_deadline = isPlausibleForAuction(rec?.wadium_deadline, auctionDate) ? rec.wadium_deadline : null;
    a.viewing_date = isPlausibleForAuction(rec?.viewing_date, auctionDate) ? rec.viewing_date : null;
  }
  if (refetched) console.error(`  refetched ${refetched} detail page(s) for wadium+viewing`);
}
