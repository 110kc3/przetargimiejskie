import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { htmlToFlatText } from '../../core/html-text.js';
import {
  buildRecordText,
  stripHtml,
  parseAnnouncement,
  isSaleAuction,
  isLease,
  auctionDateFromText,
} from './parse.js';

const ORIGIN = 'https://bip.lubliniec.pl';
const ANNOUNCE_PATH = '/nieruchomosci-19uml/ogloszenia-o-przetargach-93uml';
const RESULT_PATH = '/nieruchomosci-19uml/wyniki-przetargow-94uml';

const CRAWL_BUDGET_MS = Number(process.env.LUBLINIEC_CRAWL_BUDGET_MS) || 6 * 60 * 1000;
const MAX_DETAILS = Number(process.env.LUBLINIEC_MAX_DETAILS) || 120;

function serverRenderedContent(html) {
  const page = String(html || '');
  const start = page.indexOf('<div id="ssr-content"');
  if (start < 0) return '';
  const end = page.indexOf('<app-root', start);
  return end > start ? page.slice(start, end) : page.slice(start);
}

export function parseBoardPage(html, boardPath) {
  const seen = new Set();
  const refs = [];
  for (const [, href, label] of serverRenderedContent(html).matchAll(/<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const slug = href.startsWith(`${boardPath}/`) ? href.slice(boardPath.length + 1) : '';
    if (!slug || slug.includes('/') || seen.has(slug)) continue;
    seen.add(slug);
    refs.push({ id: slug, url: `${ORIGIN}${boardPath}/${slug}`, title: stripHtml(label) });
  }
  return refs;
}

function isLeaseTitle(title) {
  return isLease(buildRecordText({ title }));
}

async function fetchBoardRefs(boardPath, fetchText) {
  let html;
  try {
    html = await fetchText(`${ORIGIN}${boardPath}`, { insecureTLS: true });
  } catch (err) {
    console.error(`  lubliniec: board ${boardPath} failed: ${err.message}`);
    return [];
  }
  const refs = parseBoardPage(html, boardPath);
  if (!refs.length) console.error(`  lubliniec: board ${boardPath} has no readable document list`);
  return refs.filter((ref) => !isLeaseTitle(ref.title));
}

export function extractDocBody(html) {
  const section = /<section>([\s\S]*?)<\/section>/i.exec(serverRenderedContent(html))?.[1] || '';
  return htmlToFlatText(section);
}

async function fetchDoc(ref, fetchText) {
  let html;
  try {
    html = await fetchText(ref.url, { insecureTLS: true });
  } catch (err) {
    console.error(`  lubliniec: doc ${ref.id} fetch failed: ${err.message}`);
    return null;
  }
  const body = extractDocBody(html);
  if (!body) return null;
  return { text: buildRecordText({ title: ref.title, body }) };
}

async function fetchDetailsBounded(refs, label, fetchText) {
  const deadline = Date.now() + CRAWL_BUDGET_MS;
  const out = [];
  let processed = 0;
  for (const ref of refs) {
    if (processed >= MAX_DETAILS || Date.now() > deadline) {
      console.error(
        `  lubliniec: ${label} crawl budget reached (processed ${processed}/${refs.length}); remainder backfills next run`,
      );
      break;
    }
    processed++;
    const rec = await fetchDoc(ref, fetchText);
    if (!rec) continue;
    out.push({ ref, text: rec.text });
  }
  return out;
}

let crawlPromise = null;

export async function crawlAll({ fetchText = getText } = {}) {
  const listings = [];
  const land = [];
  const resultRefs = [];

  const announceRefs = await fetchBoardRefs(ANNOUNCE_PATH, fetchText);
  const announceDetails = await fetchDetailsBounded(announceRefs, 'announcements', fetchText);
  for (const { ref, text } of announceDetails) {
    if (!isSaleAuction(text)) continue;
    if (isLease(text)) continue;

    const parsed = parseAnnouncement(text);
    if (!parsed) continue;

    const enriched = { ...parsed, detail_url: ref.url, source_url: ref.url };
    (parsed.kind === 'grunt' ? land : listings).push(enriched);
  }

  const resultBoardRefs = await fetchBoardRefs(RESULT_PATH, fetchText);
  const resultDetails = await fetchDetailsBounded(resultBoardRefs, 'results', fetchText);
  for (const { ref, text } of resultDetails) {
    resultRefs.push({
      text,
      source_url: ref.url,
      auction_date: auctionDateFromText(text) || null,
    });
  }

  console.error(
    `  lubliniec: ${listings.length} flat/unit/garage listing(s), ${land.length} land plot(s), ${resultRefs.length} result record(s)`,
  );
  return { listings, land, resultRefs };
}

export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).resultRefs;
}

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { listings, land } = await crawlPromise;
  return { listings, wykaz: [], land };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings, land } = await crawlActive();
  const results = await crawlResultDocs();
  process.stdout.write(
    JSON.stringify(
      {
        listings: listings.length,
        land: land.length,
        results: results.length,
        sampleListing: listings[0],
        sampleLand: land[0],
        sampleResult: results[0],
      },
      null,
      2,
    ) + '\n',
  );
}
