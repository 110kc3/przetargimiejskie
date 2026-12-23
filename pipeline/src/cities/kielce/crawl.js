import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { docText } from '../../core/doc-text.js';
import { pdfText } from '../../core/pdf-text.js';
import { classifyKind } from '../../core/classify-kind.js';
import { daysBetween } from '../../core/auction-dates.js';
import { todayWarsaw } from '../../core/build-properties.js';
import {
  attachmentUrlFromDetail,
  boardItems,
  boardPageNumber,
  hasNoticeAttachment,
  hasStatedOutcome,
  isResultNoticeTitle,
  isSaleTitle,
  landFromTitle,
  parseListPage,
  resultAttachmentUrls,
} from './parse.js';

const ORIGIN = 'https://bipum.kielce.eu';
const BOARD_BASE =
  `${ORIGIN}/urzad-miasta-kielce/ogloszenia-obwieszczenia/nieruchomosci/` +
  `przetargi-na-sprzedaz-oddanie-w-dzierzawe-nieruchomosci/`;
const BOARD_PAGED =
  `${BOARD_BASE}przetargi-na-sprzedaz-oddanie-w-dzierzawe-nieruchomosci-1.html`;

const MAX_PAGES = 12;
const NOTICE_WINDOW_DAYS = 180;

function pageUrl(n) {
  return n === 1 ? BOARD_BASE : `${BOARD_PAGED}?page=${n}`;
}

function extractAttachment(url) {
  return /\.pdf(\?|$)/i.test(url) ? pdfText(url) : docText(url);
}

export async function readBoard({ fetchText = getText } = {}) {
  const items = [];
  const flats = new Map();
  for (let page = 1; page <= MAX_PAGES; page++) {
    let html;
    try {
      html = await fetchText(pageUrl(page));
    } catch (err) {
      console.error(`  kielce board page ${page} fetch failed: ${err.message}`);
      return { items, flats, complete: false };
    }
    const shownPage = boardPageNumber(html);
    if (page > 1 && shownPage === page - 1) return { items, flats, complete: true };
    const pageItems = boardItems(html, ORIGIN);
    if (shownPage !== page || !pageItems.length) {
      console.error(`  kielce board page ${page} has an unknown layout`);
      return { items, flats, complete: false };
    }
    items.push(...pageItems);
    for (const flat of parseListPage(html, ORIGIN)) flats.set(flat.detail_url, flat);
  }
  console.error(`  kielce board exceeds ${MAX_PAGES} pages`);
  return { items, flats, complete: false };
}

function openFlat(flat) {
  return {
    kind: flat.kind,
    address_raw: flat.address_raw,
    address: flat.address,
    auction_date: null,
    published_date: flat.published_date,
    round: flat.round,
    area_m2: flat.area_m2,
    starting_price_pln: null,
    detail_url: flat.detail_url,
  };
}

function saleSubject(item, flats) {
  const flat = flats.get(item.detail_url);
  if (flat) return flat.address ? { key: flat.address.key, flat } : null;
  const plot = classifyKind(item.title) === 'grunt' ? landFromTitle(item.title) : null;
  return plot && { key: `${plot.obreb}|${plot.dzialka_nr}`, plot };
}

async function readResults(resultUrls, extractText) {
  const resolvedRefs = [];
  resolvedRefs.complete = true;
  for (const url of resultUrls) {
    let text;
    try {
      text = await extractText(url);
    } catch (err) {
      resolvedRefs.complete = false;
      console.error(`  kielce result attachment failed (${url}): ${err.message}`);
      if (/http 403/.test(err.message)) {
        console.error(`  kielce: the source refuses attachments; ${resultUrls.length} result document(s) stay unread`);
        break;
      }
      continue;
    }
    if (!hasStatedOutcome(text)) {
      resolvedRefs.complete = false;
      console.error(`  kielce result attachment states no readable outcome (${url})`);
      continue;
    }
    resolvedRefs.push({ text, pdf_url: url, auction_date: null });
  }
  return resolvedRefs;
}

export async function crawlAll({ fetchText = getText, extractText = extractAttachment, today = todayWarsaw() } = {}) {
  const board = await readBoard({ fetchText });
  const listings = new Map();
  const land = [];
  const resultUrls = [];
  const newestNotice = new Set();
  let complete = board.complete;

  const recentSales = board.items.filter((item) =>
    isSaleTitle(item.title) && daysBetween(item.published_date, today) <= NOTICE_WINDOW_DAYS)
    .sort((a, b) => b.published_date.localeCompare(a.published_date));
  const resultNotices = board.items.filter((item) => isResultNoticeTitle(item.title));

  for (const item of [...recentSales, ...resultNotices]) {
    const subject = saleSubject(item, board.flats);
    const superseded = subject && newestNotice.has(subject.key);
    if (subject) newestNotice.add(subject.key);
    let html;
    try {
      html = await fetchText(item.detail_url);
    } catch (err) {
      complete = false;
      console.error(`  kielce detail fetch failed (${item.detail_url}): ${err.message}`);
      continue;
    }
    if (isResultNoticeTitle(item.title)) {
      const url = attachmentUrlFromDetail(html, ORIGIN);
      if (url) resultUrls.push(url);
      continue;
    }
    const results = resultAttachmentUrls(html, ORIGIN);
    if (results.length) {
      resultUrls.push(...results);
      continue;
    }
    if (superseded) continue;
    if (!hasNoticeAttachment(html) || !subject) {
      complete = false;
      console.error(`  kielce sale notice is not readable (${item.detail_url})`);
      continue;
    }
    if (subject.plot) land.push({ ...subject.plot, auction_date: null, starting_price_pln: null, detail_url: item.detail_url });
    else listings.set(subject.key, openFlat(subject.flat));
  }

  const resolvedRefs = await readResults(resultUrls, extractText);
  console.error(
    `  kielce: ${board.items.length} board notice(s), ${recentSales.length} recent sale(s), ` +
    `${listings.size} open flat(s), ${land.length} open plot(s), ` +
    `${resolvedRefs.length}/${resultUrls.length} result document(s) read; complete=${complete}`,
  );
  return {
    active: {
      listings: [...listings.values()], wykaz: [], land, land_complete: complete,
      valid_empty: complete && listings.size === 0,
      valid_empty_land: complete && land.length === 0,
    },
    resolvedRefs,
  };
}

let crawlPromise = null;

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).active;
}

export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).resolvedRefs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings, land } = await crawlActive();
  process.stdout.write(JSON.stringify({ count: listings.length, listings, land }, null, 2) + '\n');
}
