import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import {
  buildRecordText,
  parseAnnouncements,
  parseResultDoc,
  stripHtml,
  isSaleAuction,
  isLease,
  auctionDateFromText,
} from './parse.js';

const ORIGIN = 'https://bip.zgorzelec.eu';
const HOME_URL = `${ORIGIN}/`;
const ANNOUNCE_BOARD = {
  root: '/przetargi-21z/ogloszenia-o-przetargu-32z',
  archive: '/przetargi-21z/ogloszenia-o-przetargu-32z/archiwum-394z',
};
const RESULT_BOARD = {
  root: '/przetargi-21z/rozstrzygniecia-34z',
  archive: '/przetargi-21z/rozstrzygniecia-34z/archiwum-402z',
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const SERVER_LIST_PAGE_SIZE = 10;
const MAX_YEAR_BOARDS = 8;
const MAX_DOCUMENTS = 120;
const SUBBOARD_SLUG_RE = /^(?:archiwum-\d+z|\d{4}-\d+z|\d+z-.*-menu)$/;

export function serverRenderedContent(html) {
  const page = String(html || '');
  const start = page.indexOf('<div id="ssr-content"');
  if (start < 0) return '';
  const end = page.indexOf('<app-root', start);
  return end > start ? page.slice(start, end) : page.slice(start);
}

function links(html) {
  return [...String(html || '').matchAll(/<a\b[^>]*?href=(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)]
    .map(m => ({ href: m[2].replace(/&amp;/gi, '&'), title: stripHtml(m[3]) }));
}

function sitePath(href) {
  try {
    const url = new URL(href, HOME_URL);
    return url.origin === ORIGIN ? url.pathname.replace(/\/+$/, '') : null;
  } catch { return null; }
}

function childSlug(path, parentPath) {
  if (!path?.startsWith(`${parentPath}/`)) return null;
  const slug = path.slice(parentPath.length + 1);
  return slug && !slug.includes('/') ? slug : null;
}

export function parseBoardPage(html, boardPath) {
  const seen = new Set();
  const out = [];
  for (const link of links(serverRenderedContent(html))) {
    const path = sitePath(link.href);
    const slug = childSlug(path, boardPath);
    if (!slug || SUBBOARD_SLUG_RE.test(slug) || seen.has(path)) continue;
    seen.add(path);
    out.push({ id: path, url: `${ORIGIN}${path}`, title: link.title });
  }
  return out;
}

export function parseYearBoards(html, archivePath, year = new Date().getFullYear()) {
  const seen = new Set();
  return links(serverRenderedContent(html)).flatMap(link => {
    const path = sitePath(link.href);
    const yearMatch = /^(\d{4})-\d+z$/.exec(childSlug(path, archivePath) || '');
    if (!yearMatch || +yearMatch[1] < 2020 || +yearMatch[1] > year || seen.has(path)) return [];
    seen.add(path);
    return [{ year: +yearMatch[1], path }];
  }).sort((a, b) => b.year - a.year);
}

function isListPage(html) {
  const content = serverRenderedContent(html);
  return /<h2>/.test(content) && !/<section>/.test(content);
}

export async function fetchBoardRefs(boardPath, { fetchText = getText } = {}) {
  const refs = [];
  refs.complete = false;
  let html;
  try {
    html = await fetchText(`${ORIGIN}${boardPath}`, { userAgent: UA });
  } catch (err) {
    console.error(`  zgorzelec: board ${boardPath} failed: ${err.message}`);
    return refs;
  }
  if (!isListPage(html)) return refs;
  refs.push(...parseBoardPage(html, boardPath));
  refs.complete = refs.length < SERVER_LIST_PAGE_SIZE;
  return refs;
}

export function extractDocBody(html) {
  const section = /<section>([\s\S]*?)<\/section>/i.exec(serverRenderedContent(html))?.[1] || '';
  let txt = section
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&sup2;/g, '²')
    .replace(/&amp;/g, '&')
    .replace(/&oacute;/g, 'ó').replace(/&Oacute;/g, 'Ó')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cutAt = ['Metryka dokumentu', 'Załączniki']
    .map((s) => txt.indexOf(s))
    .filter((n) => n >= 0);
  if (cutAt.length) txt = txt.slice(0, Math.min(...cutAt)).trim();
  return txt;
}

async function fetchDoc(ref, fetchText = getText) {
  let html;
  try {
    html = await fetchText(ref.url, { userAgent: UA });
  } catch (err) {
    console.error(`  zgorzelec: doc ${ref.id} fetch failed: ${err.message}`);
    return null;
  }
  const body = extractDocBody(html);
  if (!body) return null;
  const text = buildRecordText({ title: ref.title, body });
  return { text, title: ref.title, url: ref.url };
}

let crawlPromise = null;

export async function crawlAll({ fetchText = getText, year = new Date().getFullYear(), maxDocuments = MAX_DOCUMENTS } = {}) {
  const listings = [];
  const land = [];
  const resultRefs = [];

  let homeHtml = null;
  async function yearBoards(archivePath) {
    if (homeHtml === null) {
      try { homeHtml = await fetchText(HOME_URL, { userAgent: UA }); }
      catch (err) {
        console.error(`  zgorzelec: site menu failed (${HOME_URL}): ${err.message}`);
        homeHtml = '';
      }
    }
    return parseYearBoards(homeHtml, archivePath, year);
  }

  async function discover(board) {
    const refs = [];
    const seen = new Set();
    let complete = true;
    const addBoard = async (boardPath) => {
      const boardRefs = await fetchBoardRefs(boardPath, { fetchText });
      if (!boardRefs.complete) complete = false;
      for (const ref of boardRefs) if (!seen.has(ref.id)) { seen.add(ref.id); refs.push(ref); }
    };
    await addBoard(board.root);
    await addBoard(board.archive);
    const boards = await yearBoards(board.archive);
    if (!boards.length || boards.length > MAX_YEAR_BOARDS) complete = false;
    for (const yearBoard of boards.slice(0, MAX_YEAR_BOARDS)) await addBoard(yearBoard.path);
    if (refs.length > maxDocuments) complete = false;
    const bounded = refs.slice(0, maxDocuments);
    bounded.complete = complete;
    return bounded;
  }
  const announceRefs = await discover(ANNOUNCE_BOARD);
  for (const ref of announceRefs) {
    const rec = await fetchDoc(ref, fetchText);
    if (!rec) { announceRefs.complete = false; continue; }
    const { text } = rec;
    if (!isSaleAuction(text)) continue;
    if (isLease(text)) continue;

    const parsedRecords = parseAnnouncements(text);
    if (!parsedRecords.length || parsedRecords.some(record => !record.auction_date)) announceRefs.complete = false;
    for (const parsed of parsedRecords) {
      const enriched = { ...parsed, detail_url: ref.url, source_url: ref.url };
      (parsed.kind === 'grunt' ? land : listings).push(enriched);
    }
  }

  const resultBoardRefs = await discover(RESULT_BOARD);
  resultRefs.complete = resultBoardRefs.complete === true;
  for (const ref of resultBoardRefs) {
    const rec = await fetchDoc(ref, fetchText);
    if (!rec) { resultRefs.complete = false; continue; }
    const { text } = rec;
    const parsed = parseResultDoc(text, null, ref.url);
    if (isLease(text) || !parsed.length) { resultRefs.complete = false; continue; }
    if (parsed.some(record => !record.auction_date)) resultRefs.complete = false;
    resultRefs.push({
      text,
      pdf_url: ref.url, source_url: ref.url,
      auction_date: auctionDateFromText(text),
    });
  }

  console.error(
    `  zgorzelec: ${listings.length} flat/unit listing(s), ${land.length} land plot(s), ${resultRefs.length} result record(s); announcement window complete=${announceRefs.complete}`,
  );
  return { listings, land, resultRefs, land_complete: false };
}

export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).resultRefs;
}

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { listings, land } = await crawlPromise;
  return { listings, wykaz: [], land, land_complete: false };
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
