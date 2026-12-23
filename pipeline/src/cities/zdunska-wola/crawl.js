import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import {
  buildRecordText,
  parseAnnouncement,
  hasResolution,
  isSkippable,
  auctionDateFromText,
} from './parse.js';

const ORIGIN = 'https://bip.zdunskawola.pl';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) przetargimiejskie-bot/0.1';

const MAX_PAGES = 30;

const STALE_DATE_CUTOFF = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);

const boardXml = (page) => `${ORIGIN}/przetargi-nieruchomosci/xml/${page}/1`;
const recordXml = (id) => `${ORIGIN}/przetarg-nieruchomosci/xml/${id}/1`;

function tag(xml, name) {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i').exec(xml || '');
  return m ? m[1] : '';
}

export function parseBoardPage(xml) {
  if (!xml) return [];
  const out = [];
  const seen = new Set();
  const re = /<url>\s*(https:\/\/bip\.zdunskawola\.pl\/przetarg-nieruchomosci\/(\d+)\/[^<\s]+)\s*<\/url>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const [, url, id] = m;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, url });
  }
  return out;
}

function numberIn(xml, name) {
  const value = tag(xml, name).trim();
  return /^\d+$/.test(value) ? Number(value) : null;
}

function isWholeBoardPage(xml, page, pageRefs) {
  const articleCount = [...String(xml).matchAll(/<artykul>/gi)].length;
  return /<przetargi-nieruchomosci>/i.test(xml)
    && numberIn(xml, 'strona') === page
    && numberIn(xml, 'ilosc-stron') !== null
    && numberIn(xml, 'ilosc-rekordow') === articleCount
    && articleCount === pageRefs.length;
}

async function fetchBoard(fetchText) {
  const refs = new Map();
  let complete = true;
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    let xml;
    try {
      xml = await fetchText(boardXml(page), { userAgent: UA });
    } catch (err) {
      console.error(`  zdunska-wola: board page ${page} failed: ${err.message}`);
      complete = false;
      if (page === 1) break;
      continue;
    }
    if (page === 1) pages = Math.min(numberIn(xml, 'ilosc-stron') ?? MAX_PAGES, MAX_PAGES);
    const pageRefs = parseBoardPage(xml);
    const repeated = pageRefs.some((ref) => refs.has(ref.id));
    if (!isWholeBoardPage(xml, page, pageRefs) || repeated || numberIn(xml, 'ilosc-stron') > MAX_PAGES) complete = false;
    for (const ref of pageRefs) if (!refs.has(ref.id)) refs.set(ref.id, ref);
    if (pageRefs.length === 0) break;
  }
  return { refs: [...refs.values()], complete };
}

function isSkippedSale(text) {
  return /^PRZETARGNA:.*sprzeda/im.test(text);
}

async function fetchRecord(ref, fetchText) {
  let xml;
  try {
    xml = await fetchText(recordXml(ref.id), { userAgent: UA });
  } catch (err) {
    console.error(`  zdunska-wola: record ${ref.id} fetch failed: ${err.message}`);
    return null;
  }
  const art = tag(xml, 'artykul') || xml;
  const fields = {
    adres: tag(art, 'adres-nieruchomosci'),
    rodzaj: tag(art, 'rodzaj-nieruchomosci'),
    cena: tag(art, 'cena-wywolawcza'),
    data: tag(art, 'data-przetargu'),
    rozstrzygniecie: tag(art, 'rozstrzygniecie'),
    przetargNa: tag(art, 'przetarg-na'),
    tresc: tag(art, 'tresc'),
  };
  return { text: buildRecordText(fields) };
}

let crawlPromise = null;

export async function crawlAll({ fetchText = getText } = {}) {
  const listings = [];
  const land = [];
  const resultRefs = [];

  const board = await fetchBoard(fetchText);
  let complete = board.complete;

  for (const ref of board.refs) {
    const rec = await fetchRecord(ref, fetchText);
    if (!rec) { complete = false; continue; }
    const { text } = rec;

    if (isSkippable(text)) {
      if (isSkippedSale(text)) complete = false;
      continue;
    }

    if (hasResolution(text)) {
      resultRefs.push({ text, pdf_url: ref.url, auction_date: auctionDateFromText(text) });
      continue;
    }

    const parsed = parseAnnouncement(text);
    if (!parsed) { complete = false; continue; }

    if (!parsed.auction_date) {
      const d = auctionDateFromText(text);
      if (d && d < STALE_DATE_CUTOFF) {
        parsed.auction_date = d;
        parsed.auction_date_estimated = true;
      }
    }

    const enriched = { ...parsed, detail_url: ref.url, source_url: ref.url };
    (parsed.kind === 'grunt' ? land : listings).push(enriched);
  }

  console.error(
    `  zdunska-wola: ${listings.length} flat listing(s), ${land.length} land plot(s), ${resultRefs.length} result record(s)`,
  );
  return {
    listings, land, resultRefs,
    valid_empty: complete && listings.length === 0,
    valid_empty_land: complete && land.length === 0,
  };
}

export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).resultRefs;
}

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { listings, land, valid_empty, valid_empty_land } = await crawlPromise;
  return { listings, wykaz: [], land, valid_empty, valid_empty_land };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings, land } = await crawlActive();
  const results = await crawlResultDocs();
  process.stdout.write(
    JSON.stringify(
      { listings: listings.length, land: land.length, results: results.length, sampleListing: listings[0], sampleLand: land[0], sampleResult: results[0] },
      null,
      2,
    ) + '\n',
  );
}
