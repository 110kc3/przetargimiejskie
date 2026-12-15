import { pathToFileURL } from 'node:url';
import { getText } from '../../core/fetch.js';
import { parseAnnouncement } from './parse.js';
import { parsePlDate } from '../../core/bipinfo-bip.js';

const ORIGIN = 'https://luban.pl';
const HUB_URL = `${ORIGIN}/1333`;
const PAGE_URL = (p) => (p === 1 ? HUB_URL : `${HUB_URL}?article_page=${p}`);
const MAX_PAGES = 12;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const FETCH_OPTS = { userAgent: BROWSER_UA };

const EXCLUDE_RE = /najem|dzier[żz]aw|bezprzetargow|rezerwacj|deklaracja-dostepnosci/i;

const CARD_RE = /<div class="[^"]*\blu-article-card\b[^"]*">([\s\S]*?)<\/li>/g;

function decodeEntities(text) {
  return text.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
}

export function harvestIndexItems(html) {
  const items = [];
  for (const [, card] of String(html || '').matchAll(CARD_RE)) {
    const linkM = /<a\b[^>]*href="(\/artykul\/\d+\/[^"]+)"[^>]*>/i.exec(card);
    if (!linkM) continue;
    const label = /aria-label="([^"]*)"/i.exec(linkM[0])?.[1];
    const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(card)?.[1]?.replace(/<span[\s\S]*?<\/span>/gi, '').replace(/<[^>]+>/g, '');
    const date = /<span class="date">([^<]+)<\/span>/i.exec(card)?.[1];
    items.push({
      href: linkM[1],
      title: decodeEntities(label ?? heading ?? '').replace(/\s+/g, ' ').trim(),
      published_date: date ? parsePlDate(decodeEntities(date)) : null,
    });
  }
  return items;
}

let crawlPromise = null;

async function crawlAll() {
  const listings = [];
  const land = [];
  const seenHrefs = new Set();
  const candidates = [];

  for (let p = 1; p <= MAX_PAGES; p++) {
    const pageUrl = PAGE_URL(p);
    let html;
    try {
      html = await getText(pageUrl, p === 1 ? FETCH_OPTS : { ...FETCH_OPTS, referer: PAGE_URL(p - 1) });
    } catch (err) {
      console.error(`  luban page ${p} fetch failed (${pageUrl}): ${err.message}`);
      break;
    }

    const items = harvestIndexItems(html);
    if (items.length === 0) break;

    let addedOnPage = 0;
    for (const it of items) {
      if (seenHrefs.has(it.href)) continue;
      seenHrefs.add(it.href);

      if (EXCLUDE_RE.test(it.title) || EXCLUDE_RE.test(it.href)) continue;
      if (/komunikat.*o\s+wykazie|wykaz.*najem/i.test(it.title)) continue;

      candidates.push(it);
      addedOnPage++;
    }

    if (addedOnPage === 0 && items.length > 0) {
      if (p > 3) break;
    }
  }

  console.error(`  luban: ${candidates.length} candidate announcement(s) to inspect`);

  for (const it of candidates) {
    const url = `${ORIGIN}${it.href}`;
    let html;
    try {
      html = await getText(url, FETCH_OPTS);
    } catch (err) {
      console.error(`  luban article fetch failed (${url}): ${err.message}`);
      continue;
    }

    const rec = parseAnnouncement(it.title, html, url, it.published_date);
    if (!rec) continue;

    if (rec.kind === 'grunt') {
      land.push(rec);
    } else {
      listings.push(rec);
    }
  }

  console.error(`  luban: ${listings.length} flat/building listing(s), ${land.length} land plot(s)`);
  return { listings, land };
}

export async function crawlActive() {
  crawlPromise ??= crawlAll();
  const { listings, land } = await crawlPromise;
  return { listings, wykaz: [], land };
}

export async function crawlResultDocs() {
  return [];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { listings, land } = await crawlActive();
  process.stdout.write(JSON.stringify({ listings, land }, null, 2) + '\n');
  console.error(`Total: ${listings.length} listing(s), ${land.length} land plot(s)`);
}
