import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { docText } from '../../core/doc-text.js';
import { classifyKind } from '../../core/classify-kind.js';
import { parsePLN } from '../../core/finn-bip.js';
import { todayWarsaw } from '../../core/build-properties.js';
import {
  parseListingBlocks,
  resultAttachmentUrl,
  attachmentUrlByLabel,
  gieldaSoldFlatToRef,
  blockToListing,
  addressRawFromLabel,
  roundFromPrzetargNa,
  areaFromAnnouncementText,
} from './parse.js';

const ORIGIN = 'https://bip.um.wroc.pl';
const SEARCH_URL = `${ORIGIN}/przetargi-nieruchomosci/szukaj`;
const GIELDA_ORIGIN = 'https://gn.um.wroc.pl';

const KIND_FLAT = 3;
const PER_PAGE = 100;
const MAX_SEARCH_PAGES = 4;
const RESULT_CANDIDATE_LIMIT = 125;
const ENRICH_AREA_LIMIT = 200;
const GIELDA_FLAT_TYPE_ID = 4;
const GIELDA_SOLD_STATUS_ID = 4;
const GIELDA_PAGE_SIZE = 1000;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const FETCH_OPTS = { userAgent: BROWSER_UA };

export function searchUrl(page) {
  const params = new URLSearchParams({
    'estates_search[kind]': String(KIND_FLAT),
    'estates_search[status]': 'valid',
    limit: String(PER_PAGE),
    page: String(page),
  });
  return `${SEARCH_URL}?${params}`;
}

async function fetchSearchPage(page) {
  try {
    return await getText(searchUrl(page), FETCH_OPTS);
  } catch (err) {
    console.error(`  wroclaw search fetch failed (page=${page}): ${err.message}`);
    return null;
  }
}

export function splitBlocksByAuctionDate(blocks, today) {
  const upcoming = [];
  const past = [];
  for (const block of blocks) {
    if (block.auctionDate && block.auctionDate < today) past.push(block);
    else upcoming.push(block);
  }
  return { upcoming, past };
}

let searchPromise = null;

async function crawlSearchPages() {
  const today = todayWarsaw();
  const upcoming = [];
  const past = [];
  let pagesRead = 0;
  for (let page = 1; page <= MAX_SEARCH_PAGES; page++) {
    const html = await fetchSearchPage(page);
    if (!html) break;
    const blocks = parseListingBlocks(html);
    if (blocks.length === 0) break;
    pagesRead++;
    const split = splitBlocksByAuctionDate(blocks, today);
    upcoming.push(...split.upcoming);
    past.push(...split.past);
    if (past.length >= RESULT_CANDIDATE_LIMIT) break;
  }
  return { upcoming, past: past.slice(0, RESULT_CANDIDATE_LIMIT), pagesRead };
}

function searchBlocks() {
  searchPromise ??= crawlSearchPages();
  return searchPromise;
}

export async function crawlActive() {
  const { upcoming } = await searchBlocks();
  const listings = upcoming.map(blockToListing).filter(Boolean);
  console.error(`  wroclaw crawlActive: ${listings.length} lokal mieszkalny listing(s)`);
  return { listings, wykaz: [], land: [] };
}

export async function enrichActive(active) {
  let recovered = 0;
  let attempted = 0;
  for (const l of active) {
    if (l.area_m2 != null) continue;
    if (attempted >= ENRICH_AREA_LIMIT) break;
    attempted++;
    try {
      const detailHtml = await getText(l.detail_url, FETCH_OPTS);
      const docUrl = attachmentUrlByLabel(detailHtml, /Og[łl]oszenie\s*\(wersja\s*tekstowa\)/i);
      if (!docUrl) continue;
      const text = await docText(docUrl, FETCH_OPTS);
      const area = areaFromAnnouncementText(text);
      if (area != null) { l.area_m2 = area; recovered++; }
    } catch (err) {
      console.error(`  wroclaw enrich: failed for ${l.address_raw}: ${err.message}`);
    }
  }
  console.error(`  wroclaw enrichActive: recovered area for ${recovered}/${attempted} attempted listing(s)`);
}


function buildRefText({ addressRaw, round, startingPricePln, auctionDate, body }) {
  const header = [
    `ADRES: ${addressRaw}`,
    `RUNDA: ${round}`,
    startingPricePln != null ? `CENA_WYWOLAWCZA: ${startingPricePln}` : null,
    auctionDate ? `DATA: ${auctionDate}` : null,
  ].filter(Boolean).join('\n');
  return `${header}\n---\n${body}`;
}

async function crawlBipResultRefs() {
  const refs = [];
  const { past } = await searchBlocks();
  for (const b of past) {
    const kind = classifyKind(`${b.rodzaj} ${b.przetargNa}`);
    if (kind !== 'mieszkalny' || !b.detailUrl) continue;
    let detailHtml;
    try {
      detailHtml = await getText(b.detailUrl, FETCH_OPTS);
    } catch (err) {
      console.error(`  wroclaw result detail fetch failed (${b.detailUrl}): ${err.message}`);
      continue;
    }
    const docUrl = resultAttachmentUrl(detailHtml);
    if (!docUrl) continue;
    let body;
    try {
      body = await docText(docUrl, FETCH_OPTS);
    } catch (err) {
      console.error(`  wroclaw doc-text failed (${docUrl}): ${err.message}`);
      continue;
    }
    const addressRaw = addressRawFromLabel(b.addressLabel);
    if (!addressRaw) continue;
    refs.push({
      text: buildRefText({
        addressRaw,
        round: roundFromPrzetargNa(b.przetargNa),
        startingPricePln: parsePLN(b.cenaText),
        auctionDate: b.auctionDate,
        body,
      }),
      pdf_url: docUrl,
      detail_url: b.detailUrl,
      auction_date: b.auctionDate,
    });
  }
  return refs;
}

export function gieldaSoldFlatsUrl() {
  const params = new URLSearchParams({
    page: '1',
    pageSize: String(GIELDA_PAGE_SIZE),
    filter: `OfferStatusesId~eq~${GIELDA_SOLD_STATUS_ID}~and~TypRealEstateId~eq~${GIELDA_FLAT_TYPE_ID}`,
  });
  return `${GIELDA_ORIGIN}/OffersList/Offers_Read_Premises?${params}`;
}

async function crawlGieldaResultRefs() {
  let rows;
  try {
    rows = JSON.parse(await getText(gieldaSoldFlatsUrl(), FETCH_OPTS)).Data || [];
  } catch (err) {
    console.error(`  wroclaw Giełda sold-flats fetch failed: ${err.message}`);
    return [];
  }
  const refs = rows.map(gieldaSoldFlatToRef).filter(Boolean);
  console.error(`  wroclaw Giełda: ${rows.length} sold flat(s), ${refs.length} with an achieved price`);
  return refs;
}

export async function crawlResultDocs() {
  const bipRefs = await crawlBipResultRefs();
  const gieldaRefs = await crawlGieldaResultRefs();
  console.error(`  wroclaw crawlResultDocs: ${bipRefs.length} BIP result doc(s), ${gieldaRefs.length} Giełda result(s)`);
  return [...bipRefs, ...gieldaRefs];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings } = await crawlActive();
  process.stdout.write(JSON.stringify({ count: listings.length, listings }, null, 2) + '\n');
}
