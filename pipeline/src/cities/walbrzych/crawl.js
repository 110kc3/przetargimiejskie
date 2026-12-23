import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { ocrPdf } from '../../core/ocr-pdf.js';
import { pdfText } from '../../core/pdf-text.js';
import { parseAddress } from '../../core/normalize.js';
import { holdsOnlyParcels, isResultNotice, parseResultDoc } from './parse.js';

const ORIGIN = 'https://bip.um.walbrzych.pl';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';


const PER_PAGE = 25;
const MAX_PAGES = 60;

const boardUrl = (page) => `${ORIGIN}/przetargi-nieruchomosci/${page}/${PER_PAGE}`;

export function normalizeBoardAddress(raw) {
  return String(raw || '')
    .trim()
    .replace(/^Wa[łl]brzych,?\s*/i, '')
    .replace(/^przy\s+/i, '')
    .replace(/\s*,?\s*obr[eę]b\b.*$/i, '')
    .replace(/^ul\.\s+gen\.\s+(?:W\.\s*)?Andersa\b/i, 'ul. Andersa')
    .trim();
}

export function parseBoardPage(html) {
  const results = [];


  const articleRe = /<table[\s\S]*?<\/table>/gi;
  let m;
  while ((m = articleRe.exec(html)) !== null) {
    const block = m[0];

    const hrefM = /href="(?:https?:\/\/[^"\/]+)?(\/przetarg-nieruchomosci\/[^"]+)"/.exec(block);
    if (!hrefM) continue;
    const detailUrl = ORIGIN + hrefM[1];

    const kindM = /Rodzaj nieruchomo[śs]ci<\/[^>]+>\s*<[^>]+>([^<]+)</.exec(block);
    const sourceKind = kindM ? kindM[1].trim().toLowerCase() : '';
    if (!sourceKind.includes('lokal mieszkalny')) continue;
    const kind = 'mieszkalny';

    const addrM = /Adres nieruchomo[śs]ci<\/[^>]+>\s*<[^>]+><a[^>]*>([^<]+)<\/a>/.exec(block);
    const addrRaw = addrM ? normalizeBoardAddress(addrM[1]) : '';

    const priceM = /Cena wywo[łl]awcza<\/[^>]+>\s*<[^>]+>([^<]+)</.exec(block);
    const priceStr = priceM ? priceM[1].trim() : '';
    const priceNum = priceStr ? Number(priceStr.replace(/[\s.]/g, '').replace(',', '.').replace(/[^0-9.]/g, '')) : null;
    const starting_price_pln = Number.isFinite(priceNum) && priceNum > 0 ? Math.round(priceNum) : null;

    const dateM = /Data przetargu[\s\S]{0,200}?<strong>(\d{2})\.(\d{2})\.(\d{4})<\/strong>/.exec(block);
    const auction_date = dateM ? `${dateM[3]}-${dateM[2]}-${dateM[1]}` : null;

    const address = parseAddress(addrRaw);
    results.push({ detail_url: detailUrl, address, address_raw: addrRaw, kind, starting_price_pln, auction_date });
  }

  return results;
}

async function crawlListings() {
  const listings = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    let html;
    try {
      html = await getText(boardUrl(page), { userAgent: BROWSER_UA, retries: 1 });
    } catch (err) {
      console.error(`  walbrzych board page ${page}: ${err.message}`);
      break;
    }
    const cards = parseBoardPage(html);
    if (cards.length === 0) break;
    for (const c of cards) listings.push(c);
    if (cards.length < PER_PAGE && !html.includes('następna strona')) break;
  }
  console.error(`  walbrzych: ${listings.length} active flat listing(s) found`);
  return listings;
}


const RESULTS_MENU_URL = `${ORIGIN}/artykuly/2369/informacje-o-wynikach-przetargow`;
const FIRST_HISTORY_YEAR = 2020;
const RESULT_CRAWL_BUDGET_MS = 6 * 60 * 1000;

export function parseYearPages(html) {
  const pages = new Map();
  for (const [, path, year] of String(html || '').matchAll(/href="(?:https?:\/\/[^"\/]+)?(\/artykuly\/\d+\/(\d{4})-rok)"/gi)) {
    if (Number(year) >= FIRST_HISTORY_YEAR && !pages.has(path)) pages.set(path, { year: Number(year), url: ORIGIN + path });
  }
  return [...pages.values()].sort((a, b) => b.year - a.year);
}

export function parseMonthUrls(html) {
  const urls = [];
  const re = /href="(?:https?:\/\/[^"\/]+)?(\/artykuly\/\d+\/(?:styczen|luty|marzec|kwiecien|maj|czerwiec|lipiec|sierpien|wrzesien|pazdziernik|listopad|grudzien))"/gi;
  const seen = new Set();
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = ORIGIN + m[1];
    if (!seen.has(url)) { seen.add(url); urls.push(url); }
  }
  return urls;
}

export function parseArticleUrls(html) {
  const urls = [];
  const re = /href="(?:https?:\/\/[^"\/]+)?(\/artykul\/\d+\/\d+\/[^"]+)"/gi;
  const seen = new Set();
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = ORIGIN + m[1];
    if (!seen.has(url)) { seen.add(url); urls.push(url); }
  }
  return urls;
}

export function parsePdfUrl(html) {
  const tagged = /<a\b(?=[^>]*\bid="attachments-title")[^>]*\bhref="(?:https?:\/\/[^"\/]+)?(\/attachments\/download\/\d+)"/i.exec(html);
  if (tagged) return ORIGIN + tagged[1];

  const headingAt = (html || '').search(/<h2[^>]*>\s*Za[łl][ąa]czniki\s*<\/h2>/i);
  if (headingAt >= 0) {
    const section = html.slice(headingAt, headingAt + 20_000);
    const inSection = /href="(?:https?:\/\/[^"\/]+)?(\/attachments\/download\/\d+)"/i.exec(section);
    if (inSection) return ORIGIN + inSection[1];
  }

  const legacy = /href="(?:https?:\/\/[^"\/]+)?(\/attachments\/download\/\d+)"[^>]*>[^<]*<\/a>\s*pdf,/i.exec(html);
  return legacy ? ORIGIN + legacy[1] : null;
}

async function extractResultText(pdfUrl) {
  const text = await pdfText(pdfUrl, { userAgent: BROWSER_UA, retries: 1 });
  return text.trim() ? text : ocrPdf(pdfUrl, { userAgent: BROWSER_UA, psm: 1 });
}

async function crawlResultDocs({
  fetchText = getText, extractText = extractResultText,
  budget = Number(process.env.WALBRZYCH_CRAWL_BUDGET_MS) || RESULT_CRAWL_BUDGET_MS,
} = {}) {
  const refs = [];
  refs.complete = true;
  const deadline = Date.now() + budget;
  const seen = new Set();

  const markIncomplete = (reason) => {
    refs.complete = false;
    console.error(`  walbrzych: result history incomplete: ${reason}`);
  };
  const firstVisit = (url) => !seen.has(url) && Boolean(seen.add(url));
  const readPage = async (url) => {
    if (Date.now() >= deadline) return null;
    try {
      return await fetchText(url, { userAgent: BROWSER_UA, retries: 1 });
    } catch (err) {
      markIncomplete(`${url}: ${err.message}`);
      return null;
    }
  };
  const readChildren = async (url, parseChildren, emptyReason) => {
    const html = await readPage(url);
    if (html === null) return [];
    const children = parseChildren(html);
    if (!children.length && emptyReason) markIncomplete(`${emptyReason} on ${url}`);
    return children;
  };

  const readArticle = async (articleUrl) => {
    const html = await readPage(articleUrl);
    if (html === null) return;
    const pdfUrl = parsePdfUrl(html);
    if (!pdfUrl) { markIncomplete(`no PDF attachment on ${articleUrl}`); return; }
    if (!firstVisit(pdfUrl)) return;
    let text;
    try {
      text = await extractText(pdfUrl);
    } catch (err) {
      markIncomplete(`PDF extract failed ${pdfUrl}: ${err.message}`);
      return;
    }
    if (!isResultNotice(text)) { markIncomplete(`unexpected non-result PDF ${pdfUrl}`); return; }
    if (!parseResultDoc(text, null, pdfUrl).length && !holdsOnlyParcels(text)) markIncomplete(`unread result PDF ${pdfUrl}`);
    refs.push({ text, pdf_url: pdfUrl, detail_url: articleUrl, auction_date: null });
  };

  for (const { url: yearUrl } of await readChildren(RESULTS_MENU_URL, parseYearPages, 'no year pages')) {
    for (const monthUrl of await readChildren(yearUrl, parseMonthUrls, 'no month pages')) {
      if (!firstVisit(monthUrl)) continue;
      for (const articleUrl of await readChildren(monthUrl, parseArticleUrls)) {
        if (firstVisit(articleUrl)) await readArticle(articleUrl);
      }
    }
  }
  if (Date.now() >= deadline) markIncomplete(`time budget of ${budget} ms reached`);

  console.error(`  walbrzych: ${refs.length} result notice PDF(s) found; complete=${refs.complete}`);
  return refs;
}


export async function crawlActive() {
  const listings = await crawlListings();
  return { listings, wykaz: [], land: [] };
}

export { crawlResultDocs };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings } = await crawlActive();
  const results = await crawlResultDocs();
  process.stdout.write(
    JSON.stringify(
      { listings: listings.length, results: results.length, sampleListing: listings[0] },
      null,
      2,
    ) + '\n',
  );
}
