import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { pdfText } from '../../core/pdf-text.js';
import { loadKnownSourceUrls } from '../../core/known-urls.js';
import {
  parseAnnouncement,
  isResultNotice,
  isGenuineSaleWykazTitle,
  wykazRecordsFromText,
} from './parse.js';

const ORIGIN = 'https://bip.um.lubin.pl';
const FETCH_OPTS = { insecureTLS: true };
const ANNOUNCEMENTS_URL = `${ORIGIN}/artykuly/ogloszenia-o-przetargach`;
const ANNOUNCEMENTS_HEADING = 'Ogłoszenia o przetargach';
const RESULTS_URL = `${ORIGIN}/artykuly/informacje-o-wynikach-przetargow`;
const WYKAZ_URL = `${ORIGIN}/artykuly/wykazy-nieruchomosci`;

function mainContent(html) {
  const start = html.indexOf('<main id="main-content"');
  if (start === -1) return html;
  const end = html.indexOf('</main>', start);
  return end === -1 ? html.slice(start) : html.slice(start, end);
}

function boardArticles(html) {
  const main = mainContent(html);
  const out = [];
  const re = /<article[^>]*>[\s\S]*?<a\s+href="(\/artykul\/[^"]+)"\s*>([^<]+)<\/a>/g;
  let m;
  while ((m = re.exec(main)) !== null) {
    out.push({ url: ORIGIN + m[1], title: m[2].trim() });
  }
  return out;
}

export function isExplicitlyEmptyBoard(html, heading) {
  const main = /<main id="main-content"[\s\S]*?<\/main>/.exec(html || '')?.[0] || '';
  const title = /<h1 id="main-title"[^>]*>([^<]*)<\/h1>/.exec(main)?.[1].trim();
  const pagination = /<nav class="pagination[^>]*>([\s\S]*?)<\/nav>/.exec(main)?.[1];
  return title === heading && main.includes('<div class="contents-list">')
    && pagination?.trim() === '' && !/<article|\/artykul\//.test(main);
}

function pdfAttachments(html) {
  const main = mainContent(html);
  const out = [];
  const seen = new Set();
  const re = /href="[^"]*\/attachments\/(\d+)\/download[^"]*"/g;
  let m;
  while ((m = re.exec(main)) !== null) {
    const url = `${ORIGIN}/attachments/${m[1]}/download`;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

async function fetchBoardArticles(boardUrl, { maxPages, deadline, label, heading, fetchText = getText }) {
  const out = [];
  out.complete = false;
  for (let page = 1; page <= maxPages; page++) {
    if (Date.now() > deadline) {
      console.error(`  lubin: ${label} crawl budget reached at page ${page}`);
      break;
    }
    let html;
    try {
      html = await fetchText(`${boardUrl}?page=${page}`, FETCH_OPTS);
    } catch (err) {
      console.error(`  lubin: ${label} board page ${page} fetch failed: ${err.message}`);
      break;
    }
    const articles = boardArticles(html);
    if (!articles.length) {
      out.complete = isExplicitlyEmptyBoard(html, heading);
      break;
    }
    out.push(...articles);
  }
  return out;
}

export async function crawlAnnouncements({
  fetchText = getText, extractText = pdfText, maxPages = 5, maxArticles = 100, deadline = Infinity,
} = {}) {
  const listings = [];
  const land = [];
  const articles = await fetchBoardArticles(ANNOUNCEMENTS_URL, {
    maxPages, deadline, label: 'announcements', heading: ANNOUNCEMENTS_HEADING, fetchText,
  });
  let complete = articles.complete;
  let processed = 0;
  for (const art of articles) {
    if (processed >= maxArticles || Date.now() > deadline) {
      complete = false;
      console.error(`  lubin: crawl budget reached (${processed}/${articles.length} announcements processed); remainder backfills next run`);
      break;
    }
    processed++;
    let pdfUrls;
    try {
      pdfUrls = pdfAttachments(await fetchText(art.url, FETCH_OPTS));
    } catch (err) {
      complete = false;
      console.error(`  lubin: announcement detail fetch failed ${art.url}: ${err.message}`);
      continue;
    }
    let recognised = false;
    for (const pdfUrl of pdfUrls) {
      let text;
      try {
        text = await extractText(pdfUrl, FETCH_OPTS);
      } catch (err) {
        complete = false;
        console.error(`  lubin: PDF extract failed ${pdfUrl}: ${err.message}`);
        continue;
      }
      if (isResultNotice(text)) { recognised = true; continue; }
      for (const rec of parseAnnouncement(text)) {
        recognised = true;
        const enriched = { ...rec, detail_url: art.url, source_url: pdfUrl };
        (rec.kind === 'grunt' ? land : listings).push(enriched);
      }
    }
    if (!recognised) {
      complete = false;
      console.error(`  lubin: no readable notice on ${art.url}`);
    }
  }
  return {
    listings, land,
    valid_empty: complete && listings.length === 0,
    valid_empty_land: complete && land.length === 0,
  };
}

let crawlPromise = null;

async function crawlAll() {
  const wykaz = [];
  const resultRefs = [];

  const known = await loadKnownSourceUrls('lubin');

  const deadline = Date.now() + (Number(process.env.LUBIN_CRAWL_BUDGET_MS) || 10 * 60 * 1000);
  const maxArticles = Number(process.env.LUBIN_MAX_ARTICLES) || 100;
  const maxPages = Number(process.env.LUBIN_MAX_PAGES) || 5;
  const announcements = await crawlAnnouncements({ maxPages, maxArticles, deadline });
  const { listings, land } = announcements;

  const resArticles = await fetchBoardArticles(RESULTS_URL, {
    maxPages,
    deadline,
    label: 'results',
  });
  for (const art of resArticles) {
    if (known.has(art.url)) continue;
    let html;
    try {
      html = await getText(art.url, FETCH_OPTS);
    } catch (err) {
      console.error(`  lubin: result detail fetch failed ${art.url}: ${err.message}`);
      continue;
    }
    for (const pdfUrl of pdfAttachments(html)) {
      if (known.has(pdfUrl)) continue;
      let text;
      try {
        text = await pdfText(pdfUrl, FETCH_OPTS);
      } catch (err) {
        console.error(`  lubin: result PDF extract failed ${pdfUrl}: ${err.message}`);
        continue;
      }
      resultRefs.push({ text, pdf_url: pdfUrl, detail_url: art.url, auction_date: null });
    }
  }

  const wykazArticles = await fetchBoardArticles(WYKAZ_URL, {
    maxPages,
    deadline,
    label: 'wykaz',
  });
  for (const art of wykazArticles) {
    if (!isGenuineSaleWykazTitle(art.title)) continue;
    let html;
    try {
      html = await getText(art.url, FETCH_OPTS);
    } catch (err) {
      console.error(`  lubin: wykaz detail fetch failed ${art.url}: ${err.message}`);
      continue;
    }
    for (const pdfUrl of pdfAttachments(html)) {
      let text;
      try {
        text = await pdfText(pdfUrl, FETCH_OPTS);
      } catch (err) {
        console.error(`  lubin: wykaz PDF extract failed ${pdfUrl}: ${err.message}`);
        continue;
      }
      for (const rec of wykazRecordsFromText(text, pdfUrl)) {
        wykaz.push({ ...rec, detail_url: art.url });
      }
    }
  }

  console.error(
    `  lubin: ${listings.length} flat/commercial listing(s), ${land.length} land plot(s), ${wykaz.length} wykaz item(s), ${resultRefs.length} result notice(s)`,
  );
  return { ...announcements, wykaz, resultRefs };
}

export async function crawlResultDocs() {
  crawlPromise ??= crawlAll();
  return (await crawlPromise).resultRefs;
}

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { resultRefs: _resultRefs, ...active } = await crawlPromise;
  return active;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings, land, wykaz } = await crawlActive();
  const results = await crawlResultDocs();
  process.stdout.write(
    JSON.stringify(
      {
        listings: listings.length,
        land: land.length,
        wykaz: wykaz.length,
        results: results.length,
        sampleListing: listings[0],
        sampleLand: land[0],
        sampleWykaz: wykaz[0],
      },
      null,
      2,
    ) + '\n',
  );
}
