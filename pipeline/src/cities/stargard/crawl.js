import { getText } from '../../core/fetch.js';
import { pdfText } from '../../core/pdf-text.js';
import { loadKnownSourceUrls } from '../../core/known-urls.js';
import { todayWarsaw } from '../../core/build-properties.js';
import { daysBetween } from '../../core/auction-dates.js';
import {
  announcedLandLots, attachmentUrls, parseBipAnnouncementList, parseBipResultList,
  parseTbsDetail, parseTbsLandDetail, priceOpenLots, resultSubject,
} from './parse.js';

const TBS_ORIGIN = 'https://tbs.stargard.pl';
const TBS_ARCHIVE = '/rodzaj-nieruchomosci/przetargi';
const BIP_RESULTS = 'https://bip.stargard.eu/22358';
const BIP_ANNOUNCEMENTS = 'https://bip.stargard.eu/22232';
const BIP_ORIGIN = 'https://bip.stargard.eu';

const MAX_TBS_PAGES = 15;
const MAX_BIP_PAGES = 10;
const MAX_ANNOUNCEMENT_PAGES = 8;
const ANNOUNCEMENT_WINDOW_DAYS = 180;
const MAX_NEW_RESULTS = Number(process.env.STARGARD_MAX_NEW_RESULTS) || 60;


function harvestTbsPosts(html) {
  const out = new Set();
  for (const m of html.matchAll(/href="(https?:\/\/tbs\.stargard\.pl\/ogloszenia\/[^"]+)"/gi)) {
    const url = m[1].replace(/\?.*$/, '').replace(/\/$/, '') + '/';
    out.add(url);
  }
  return [...out];
}

async function crawlTbsListings() {
  const postUrls = new Set();
  let complete = true;

  for (let page = 1; page <= MAX_TBS_PAGES; page++) {
    const url = page === 1
      ? `${TBS_ORIGIN}${TBS_ARCHIVE}/`
      : `${TBS_ORIGIN}${TBS_ARCHIVE}/page/${page}/`;
    let html;
    try {
      html = await getText(url);
    } catch (err) {
      if (page > 1 && /http 404/.test(err.message)) break;
      complete = false;
      console.error(`  stargard TBS page ${page} fetch failed: ${err.message}`);
      break;
    }
    const links = harvestTbsPosts(html);
    if (links.length === 0) {
      complete = /class="fusion-nothing-found">\s*Brak ogłoszeń w tej kategorii/.test(html);
      break;
    }
    let added = 0;
    for (const u of links) { if (!postUrls.has(u)) { postUrls.add(u); added++; } }
    if (added === 0) break;
  }

  console.error(`  stargard: ${postUrls.size} TBS post(s) to inspect`);

  const land = [];
  const byKey = new Map();

  for (const url of postUrls) {
    let html;
    try {
      html = await getText(url);
    } catch (err) {
      complete = false;
      console.error(`  stargard TBS post fetch failed (${url}): ${err.message}`);
      continue;
    }
    land.push(...parseTbsLandDetail(html, url));
    const rec = parseTbsDetail(html, url);
    if (!rec || rec.kind === 'grunt') continue;

    const key = rec.address?.key;
    if (!key) continue;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, rec);
    } else {
      const newRound = rec.round ?? 0;
      const existRound = existing.round ?? 0;
      if (newRound > existRound) byKey.set(key, rec);
    }
  }

  const listings = [...byKey.values()];
  console.error(`  stargard: ${listings.length} flat listing(s) from TBS`);
  return { listings, land, complete };
}


async function crawlBipResultPages() {
  const all = [];
  const seenSymbols = new Set();
  let complete = true;

  for (let page = 1; page <= MAX_BIP_PAGES; page++) {
    const url = page === 1 ? BIP_RESULTS : `${BIP_RESULTS}/strona/${page}`;
    let html;
    try {
      html = await getText(url);
    } catch (err) {
      complete = false;
      console.error(`  stargard BIP results page ${page} fetch failed: ${err.message}`);
      break;
    }
    const items = parseBipResultList(html, BIP_ORIGIN);
    if (items.length === 0) {
      complete = page > 1;
      break;
    }

    let added = 0;
    for (const it of items) {
      if (seenSymbols.has(it.symbol)) continue;
      seenSymbols.add(it.symbol);
      all.push(it);
      added++;
    }
    if (added === 0) break;
  }

  console.error(`  stargard: ${all.length} BIP sale result notice(s)`);
  return { notices: all, complete };
}

let resultBoard;
function readResultBoard() {
  resultBoard ??= crawlBipResultPages();
  return resultBoard;
}

async function firstDocumentText(noticeUrl) {
  const [documentUrl] = attachmentUrls(await getText(noticeUrl), BIP_ORIGIN);
  if (!documentUrl) return '';
  return pdfText(documentUrl);
}

async function recentAnnouncements() {
  const announcements = [];
  const today = todayWarsaw();
  for (let page = 1; page <= MAX_ANNOUNCEMENT_PAGES; page++) {
    const url = page === 1 ? BIP_ANNOUNCEMENTS : `${BIP_ANNOUNCEMENTS}/strona/${page}`;
    const items = parseBipAnnouncementList(await getText(url), BIP_ORIGIN);
    if (!items.length) throw new Error(`announcement page ${page} has no notices`);
    const recent = items.filter((item) => daysBetween(item.date, today) <= ANNOUNCEMENT_WINDOW_DAYS);
    announcements.push(...recent);
    if (recent.length < items.length) return announcements;
  }
  throw new Error(`announcement window exceeds ${MAX_ANNOUNCEMENT_PAGES} pages`);
}

export function openLandLots(announcement, resultNotices) {
  const concluded = resultNotices.filter((notice) => notice.kind === 'grunt' && notice.date >= announcement.date)
    .map((notice) => resultSubject(notice.text)?.dzialka_nr);
  return announcedLandLots(announcement.text).filter((lot) => !concluded.includes(lot.dzialka_nr));
}

async function crawlBipLand() {
  const land = [];
  let announcements;
  const results = await readResultBoard();
  try {
    announcements = await recentAnnouncements();
  } catch (err) {
    console.error(`  stargard BIP announcements failed: ${err.message}`);
    return { land, complete: false };
  }
  let complete = results.complete;
  for (const announcement of announcements) {
    try {
      const open = openLandLots(announcement, results.notices);
      if (!open.length) continue;
      const priced = priceOpenLots(open, await firstDocumentText(announcement.href));
      land.push(...priced.map((lot) => ({ ...lot, detail_url: announcement.href })));
    } catch (err) {
      complete = false;
      console.error(`  stargard BIP land notice failed (${announcement.href}): ${err.message}`);
    }
  }
  console.error(`  stargard: ${announcements.length} recent BIP announcement(s), ${land.length} open land lot(s); complete=${complete}`);
  return { land, complete };
}

export async function crawlActive() {
  const tbs = await crawlTbsListings();
  const bip = await crawlBipLand();
  const land = [...tbs.land, ...bip.land];
  const complete = tbs.complete && bip.complete;
  return {
    listings: tbs.listings, wykaz: [], land,
    land_complete: complete,
    valid_empty_land: complete && land.length === 0,
  };
}

export async function crawlResultDocs() {
  const { notices } = await readResultBoard();
  const known = await loadKnownSourceUrls('stargard', { includeLand: true });
  const readable = notices.filter((notice) => resultSubject(notice.text, notice.kind));
  const pending = readable.filter((notice) => !known.has(notice.href));
  const batch = pending.slice(0, MAX_NEW_RESULTS);
  console.error(`  stargard: reading ${batch.length} of ${pending.length} new result notice(s); ${notices.length - readable.length} without a readable address or parcel`);
  const refs = [];
  for (const notice of batch) {
    try {
      const documentText = await firstDocumentText(notice.href);
      refs.push({ text: `${notice.text}\f${documentText}`, auction_date: notice.date, pdf_url: notice.href });
    } catch (err) {
      console.error(`  stargard result document failed, retry on the next run (${notice.href}): ${err.message}`);
    }
  }
  return refs;
}
