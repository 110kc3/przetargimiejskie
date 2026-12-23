import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { docText } from '../../core/doc-text.js';
import { pdfText } from '../../core/pdf-text.js';
import { ocrPdf } from '../../core/ocr-pdf.js';
import { parseAnnouncementLots, parseResultDoc, isBuiltPropertyWithoutNumber, isCancellation } from './parse.js';

const ORIGIN = 'https://bip2.wokiss.pl';
const BASE = `${ORIGIN}/jarocin/`;
const INDEX_URL = `${BASE}bip/przetargi-na-sprzedaz-nieruchomosci.html`;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const FETCH_OPTS = { userAgent: BROWSER_UA };

const YEARS_BACK = 3;
const NOTICE_LIMITS = { result: 200, announce: 60 };


function stripTags(s) {
  return (s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(href) {
  try { return new URL(href, BASE).href; } catch { return null; }
}

export function parseYearIndex(html) {
  const out = [];
  const seen = new Set();
  for (const m of (html || '').matchAll(/href="([^"]*przetargi-w-roku-(\d{4})[^"]*\.html)"/gi)) {
    const url = abs(m[1]);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ year: Number(m[2]), url });
  }
  return out;
}

export function parseNoticeList(html) {
  const out = [];
  const seen = new Set();
  for (const m of (html || '').matchAll(
    /<div class="temat">\s*<a href="([^"]*?pid=(\d+))">([\s\S]*?)<\/a>/gi,
  )) {
    const pid = Number(m[2]);
    if (seen.has(pid)) continue;
    seen.add(pid);
    const url = abs(m[1]);
    if (!url) continue;
    out.push({ pid, url, title: stripTags(m[3]) });
  }
  return out;
}

export function extractNoticeUrl(html) {
  const m = /href="([^"]+\.(?:pdf|docx?)(?:[?#][^"]*)?)"/i.exec(html || '');
  return m ? abs(m[1]) : null;
}

function classifyTitle(title) {
  const t = (title || '')
    .toLowerCase()
    .replace(/ł/g, 'l').replace(/ó/g, 'o').replace(/ż/g, 'z').replace(/ś/g, 's')
    .replace(/ą/g, 'a').replace(/ę/g, 'e').replace(/ć/g, 'c').replace(/ń/g, 'n').replace(/ź/g, 'z');
  if (/informacj\w*\s+o\s+odwolan/.test(t)) return 'skip';
  if (/kwalifikacyjn|zakwalifikowan|w dzierzawe/.test(t)) return 'skip';
  if (/informacj\w*\s+o\s+wynik/.test(t)) return 'result';
  if (/og[l]oszeni\w*.*przetarg|przetarg\w*\s+ustn/.test(t)) return 'announce';
  return 'skip';
}


export function selectNotices(notices) {
  const newest = [...notices].sort((a, b) => b.pid - a.pid);
  const ofType = (type) => newest.filter((notice) => notice.type === type);
  const selected = Object.entries(NOTICE_LIMITS).flatMap(([type, limit]) => ofType(type).slice(0, limit));
  return { selected, resultsCapped: ofType('result').length > NOTICE_LIMITS.result };
}

async function noticeText(pdfUrl) {
  if (/\.docx?(?:$|[?#])/i.test(pdfUrl)) return docText(pdfUrl, FETCH_OPTS);
  const text = await pdfText(pdfUrl, FETCH_OPTS);
  return text?.trim() ? text : ocrPdf(pdfUrl, { ...FETCH_OPTS, psm: 1 });
}

export async function readNotice(notice, { fetchText = getText, extractText = noticeText } = {}) {
  const pdfUrl = extractNoticeUrl(await fetchText(notice.url, FETCH_OPTS));
  if (!pdfUrl) throw new Error('no attachment');
  const text = await extractText(pdfUrl);
  if (!text?.trim()) throw new Error(`no text in ${pdfUrl}`);
  return { ...notice, pdfUrl, text };
}

export async function readNotices(notices, readers) {
  const { selected, resultsCapped } = selectNotices(notices);
  const records = [];
  records.complete = !resultsCapped;
  for (const notice of selected) {
    try {
      records.push(await readNotice(notice, readers));
    } catch (err) {
      if (notice.type === 'result') records.complete = false;
      console.error(`  jarocin: ${notice.type} ${notice.pid} not read: ${err.message}`);
    }
  }
  return records;
}

async function discoverNotices() {
  const years = [];
  const thisYear = new Date().getFullYear();
  try {
    const index = parseYearIndex(await getText(INDEX_URL, FETCH_OPTS));
    years.push(...index.filter(({ year }) => year >= thisYear - YEARS_BACK && year <= thisYear + 1));
  } catch (err) {
    console.error(`  jarocin: index fetch failed (${INDEX_URL}): ${err.message}`);
  }
  const notices = [];
  notices.complete = years.length > 0;
  for (const { year, url } of years) {
    try {
      const listed = parseNoticeList(await getText(url, FETCH_OPTS));
      notices.push(...listed.map((notice) => ({ ...notice, type: classifyTitle(notice.title) })));
    } catch (err) {
      notices.complete = false;
      console.error(`  jarocin: year ${year} fetch failed: ${err.message}`);
    }
  }
  return notices;
}

let _cache = null;

async function discoverAll() {
  if (_cache) return _cache;
  const notices = await discoverNotices();
  const records = await readNotices(notices);
  records.complete = records.complete && notices.complete;
  console.error(`  jarocin: ${notices.length} notice(s) listed, ${records.length} PDF(s) read`);
  _cache = records;
  return records;
}


export async function crawlActive({ loadRecords = discoverAll, todayIso = new Date().toISOString().slice(0, 10) } = {}) {
  const records = await loadRecords();
  const listings = [];
  for (const r of records) {
    if (r.type !== 'announce') continue;
    if (isCancellation(r.title)) continue;
    const lots = parseAnnouncementLots(r.text, r.title, r.pdfUrl);
    if (!lots.length) console.error(`  jarocin: announce ${r.pid} unsupported or inconsistent parcel table — skipping`);
    for (const a of lots) {
      if (!a.address && !a.dzialka_nr) {
        console.error(`  jarocin: announce ${r.pid} no subject (kind=${a.kind}) — skipping`);
        continue;
      }
      if (!a.auction_date || a.auction_date < todayIso) continue;
      listings.push(a);
    }
  }
  console.error(`  jarocin active: ${listings.length} upcoming listing(s)`);
  return { listings, wykaz: [], land: [], land_complete: false };
}


export async function crawlResultDocs({ loadRecords = discoverAll } = {}) {
  const records = await loadRecords();
  const refs = [];
  refs.complete = records.complete === true;
  for (const r of records) {
    if (r.type !== 'result') continue;
    if (!parseResultDoc(r.text, null, r.pdfUrl).length && !isBuiltPropertyWithoutNumber(r.text)) {
      refs.complete = false;
      console.error(`  jarocin: result ${r.pid} not understood: ${r.pdfUrl}`);
    }
    refs.push({ text: r.text, pdf_url: r.pdfUrl, detail_url: r.url, auction_date: null });
  }
  console.error(`  jarocin crawlResultDocs: ${refs.length} result doc(s)`);
  return refs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? 'active';
  if (mode === 'results') {
    const refs = await crawlResultDocs();
    process.stdout.write(JSON.stringify(refs.map((r) => ({ ...r, text: `[${r.text.length} chars]` })), null, 2) + '\n');
  } else {
    const { listings } = await crawlActive();
    process.stdout.write(JSON.stringify({ listings }, null, 2) + '\n');
    console.error(`Total: ${listings.length} active listing(s)`);
  }
}
