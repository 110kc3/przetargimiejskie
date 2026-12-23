import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { pdfText } from '../../core/pdf-text.js';
import { parseNotice, extractAreaM2, extractTextContent } from './parse.js';

const SITE_URL = 'https://gzmk.pl/bw/';
const BOARD_URL = 'https://gzmk.pl/bw/Przetargi_na_sprzedaz_nieruchomosci,14';

const MAX_NOTICES = 80;
const MAX_YEAR_PAGES = 10;
const HISTORY_LOOKBACK_DAYS = 180;

const SKIP_LINK_RE = /lista\s+os[óo]b\s+zakwalifikowanych|dzier[żz]aw|najem/i;

const NOTICE_LINK_RE = /href="([^"]*,14,(\d+))"[^>]*>([\s\S]*?)<\/a>/gi;

function stripLinkText(s) {
  return (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function isoDaysBefore(isoDate, days) {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
}

export function boardYears(html, todayIso) {
  const oldestYear = Number(isoDaysBefore(todayIso, HISTORY_LOOKBACK_DAYS).slice(0, 4));
  const years = [...String(html).matchAll(/<option value="(20\d{2})"/gi)].map((match) => Number(match[1]));
  return [...new Set(years)].filter((year) => year >= oldestYear).sort((a, b) => b - a);
}

export function parseBoardPage(html) {
  const list = /<ul class="ul_">([\s\S]*?)<\/ul>/i.exec(html || '')?.[1] || '';
  const notices = [...list.matchAll(NOTICE_LINK_RE)].map((match) => ({
    id: Number(match[2]),
    url: new URL(match[1], BOARD_URL).toString(),
    linkText: stripLinkText(match[3]),
  }));
  const rowCount = [...list.matchAll(/<li\b/gi)].length;
  const selectedYear = /<option value="(20\d{2})" selected/i.exec(html || '')?.[1];
  const nextPage = /href="(index\.php\?[^"]*lim=\d+)"[^>]*>\s*<img[^>]*alt="Następna strona"/i.exec(html || '')?.[1];
  return {
    notices,
    selectedYear: selectedYear ? Number(selectedYear) : null,
    allRowsRead: rowCount > 0 && rowCount === notices.length,
    nextUrl: nextPage ? new URL(nextPage.replace(/&amp;/gi, '&'), SITE_URL).toString() : null,
  };
}

async function readYear(year, fetchText) {
  const notices = [];
  let complete = true;
  let url = `${SITE_URL}index.php?id=14&ym=${year}`;
  for (let page = 0; url && page < MAX_YEAR_PAGES; page++) {
    let parsed;
    try {
      parsed = parseBoardPage(await fetchText(url));
    } catch (err) {
      console.error(`  strzelce-opolskie: board page failed (${url}): ${err.message}`);
      return { notices, complete: false };
    }
    if (parsed.selectedYear !== year || !parsed.allRowsRead) complete = false;
    notices.push(...parsed.notices);
    url = parsed.nextUrl;
  }
  return { notices, complete: complete && !url };
}

function isSkippedSale(linkText) {
  return SKIP_LINK_RE.test(linkText) && !/^lista\s/i.test(linkText) && /sprzeda/i.test(linkText);
}

async function discoverCandidates(fetchText, todayIso) {
  const years = boardYears(await fetchText(BOARD_URL), todayIso);
  const byId = new Map();
  let complete = years.length > 0;
  for (const year of years) {
    const result = await readYear(year, fetchText);
    if (!result.complete) complete = false;
    for (const notice of result.notices) byId.set(notice.id, notice);
  }
  const notices = [...byId.values()];
  if (notices.some((notice) => isSkippedSale(notice.linkText))) complete = false;
  const candidates = notices.filter((notice) => !SKIP_LINK_RE.test(notice.linkText)).sort((a, b) => b.id - a.id);
  const bounded = candidates.slice(0, MAX_NOTICES);
  if (bounded.length < candidates.length) complete = false;
  console.error(
    `  strzelce-opolskie: board ${candidates.length} sale notice(s) in ${years.join(', ')} (bounded to ${bounded.length})`,
  );
  return { candidates: bounded, complete };
}

function extractPdfUrl(html, baseUrl) {
  const m = /href="([^"]*download\.php\?[^"]*)"/i.exec(html || '');
  if (!m) return null;
  const href = m[1].replace(/&amp;/gi, '&');
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}


let crawlPromise = null;

export async function crawlAll({ fetchText = getText, extractPdfText = pdfText, todayIso = new Date().toISOString().slice(0, 10) } = {}) {
  const discovered = await discoverCandidates(fetchText, todayIso);
  const { candidates } = discovered;
  let complete = discovered.complete;
  const records = [];
  for (const c of candidates) {
    let html;
    try {
      html = await fetchText(c.url);
    } catch (err) {
      complete = false;
      console.error(`  strzelce-opolskie fetch failed (${c.url}): ${err.message}`);
      continue;
    }
    const rec = parseNotice(html, c.url);

    if ((rec.kind === 'mieszkalny' || rec.kind === 'uzytkowy') && rec.area_m2 == null) {
      const pdfUrl = extractPdfUrl(html, c.url);
      if (pdfUrl) {
        try {
          const text = await extractPdfText(pdfUrl);
          const area = extractAreaM2(text, rec.kind);
          if (area != null) rec.area_m2 = area;
        } catch (err) {
          console.error(`  strzelce-opolskie flat-area PDF fallback failed (${pdfUrl}): ${err.message}`);
        }
      }
    }

    if (!rec.address && !rec.dzialka_nr) {
      complete = false;
      console.error(`  strzelce-opolskie no subject (kind=${rec.kind}): ${c.url}`);
      continue;
    }
    records.push({ ...rec, html });
  }
  console.error(`  strzelce-opolskie: ${records.length} notice(s) parsed from ${candidates.length} candidate(s)`);
  const { listings, undated } = upcomingListings(records, todayIso);
  if (undated) complete = false;
  const hasProperty = listings.some((listing) => listing.kind !== 'grunt');
  return { records, listings, valid_empty: complete && !hasProperty };
}

function upcomingListings(records, todayIso) {
  const listings = [];
  let undated = 0;
  for (const r of records) {
    if (!r.auction_date) undated += 1;
    if (!r.auction_date || r.auction_date < todayIso) continue;
    listings.push({
      kind: r.kind,
      address_raw: r.address_raw,
      address: r.address,
      dzialka_nr: r.dzialka_nr,
      obreb: r.obreb,
      area_m2: r.area_m2,
      starting_price_pln: r.starting_price_pln,
      auction_date: r.auction_date,
      round: r.round,
      detail_url: r.detail_url,
      published_date: r.published_date,
    });
  }
  return { listings, undated };
}


export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { listings, valid_empty } = await crawlPromise;
  console.error(`  strzelce-opolskie active: ${listings.length} upcoming listing(s)`);
  return { listings, wykaz: [], land: [], valid_empty };
}


export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  const { records } = await crawlPromise;
  const refs = [];
  for (const r of records) {
    if (r.status !== 'rozstrzygniety') continue;
    refs.push({ text: r.html, pdf_url: r.detail_url, auction_date: r.auction_date });
  }
  console.error(`  strzelce-opolskie crawlResultDocs: ${refs.length} resolved notice(s)`);
  return refs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? 'active';
  if (mode === 'results') {
    const refs = await crawlResultDocs();
    process.stdout.write(
      JSON.stringify(refs.map((r) => ({ ...r, text: `[${r.text.length} chars]` })), null, 2) + '\n',
    );
  } else {
    const { listings } = await crawlActive();
    process.stdout.write(JSON.stringify({ listings }, null, 2) + '\n');
    console.error(`Total: ${listings.length} active listing(s)`);
  }
}
