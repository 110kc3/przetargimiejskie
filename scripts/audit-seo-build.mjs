#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { warsawDate } from './lib/polish-format.mjs';
import { loadBaselinePaths } from './lib/url-baseline.mjs';

const OUT = resolve(process.argv[2] || '_site');
const SITE = 'https://przetargimiejskie.pl';
const SITEMAP = join(OUT, 'sitemap.xml');

const fail = (message) => {
  console.error(`  seo audit: FAIL — ${message}`);
  process.exitCode = 1;
};

if (!existsSync(SITEMAP)) {
  fail(`missing ${SITEMAP}`);
  process.exit();
}

const xml = readFileSync(SITEMAP, 'utf8');
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());

if (!locs.length) fail('sitemap contains no URLs');

const uniqueLocs = new Set();
const duplicateLocs = new Set();
for (const loc of locs) {
  if (uniqueLocs.has(loc)) duplicateLocs.add(loc);
  else uniqueLocs.add(loc);
}
if (duplicateLocs.size) fail(`duplicate sitemap URL(s), e.g. ${duplicateLocs.values().next().value}`);

const today = process.env.SITE_TODAY || warsawDate();
for (const match of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
  const value = match[1].trim();
  const datePart = value.slice(0, 10);
  const parsedDate = new Date(`${datePart}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)
      || Number.isNaN(parsedDate.valueOf())
      || parsedDate.toISOString().slice(0, 10) !== datePart) {
    fail(`invalid <lastmod> value ${JSON.stringify(value)}`);
  } else if (datePart > today) {
    fail(`future <lastmod> ${value} (today is ${today})`);
  }
}

const seenCanonicals = new Map();
let checked = 0;

for (const loc of locs) {
  let url;
  try {
    url = new URL(loc);
  } catch {
    fail(`invalid sitemap URL ${JSON.stringify(loc)}`);
    continue;
  }

  if (url.origin !== SITE) {
    fail(`off-origin sitemap URL ${loc}`);
    continue;
  }
  if (url.search || url.hash) fail(`non-canonical query/hash in sitemap URL ${loc}`);
  if (!url.pathname.endsWith('/')) fail(`sitemap URL lacks the canonical trailing slash: ${loc}`);

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    fail(`invalid percent-encoding in sitemap URL ${loc}`);
    continue;
  }

  const htmlPath = resolve(join(OUT, pathname.replace(/^\/+/, ''), 'index.html'));
  if (htmlPath !== OUT && !htmlPath.startsWith(`${OUT}${sep}`)) {
    fail(`sitemap path escapes the build directory: ${loc}`);
    continue;
  }
  if (!existsSync(htmlPath)) {
    fail(`sitemap URL has no built index.html: ${loc}`);
    continue;
  }

  const html = readFileSync(htmlPath, 'utf8');
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
  if (!canonical) fail(`missing canonical in ${loc}`);
  else if (canonical !== loc) fail(`canonical mismatch in ${loc}: ${canonical}`);

  const robotsContent = [...html.matchAll(/<meta\s+[^>]*name=["'](?:robots|googlebot)["'][^>]*>/gi)]
    .map((match) => match[0])
    .join(' ');
  if (/noindex/i.test(robotsContent)) fail(`sitemap URL is noindex: ${loc}`);

  if (canonical) {
    const previous = seenCanonicals.get(canonical);
    if (previous && previous !== loc) fail(`canonical ${canonical} is shared by ${previous} and ${loc}`);
    else seenCanonicals.set(canonical, loc);
  }
  checked += 1;
}

const hasPage = (path) => existsSync(join(OUT, path, 'index.html'));
const reportMissingPages = (description, paths) => {
  const missing = paths.filter((path) => !hasPage(path));
  if (missing.length) fail(`${missing.length} ${description} without a built page, e.g. ${missing.slice(0, 3).join(', ')}`);
};

const baselinePaths = loadBaselinePaths(fileURLToPath(new URL('./seo-url-baseline.txt', import.meta.url)));
const { offers } = JSON.parse(readFileSync(join(OUT, 'data', 'offers.json'), 'utf8'));
const homeRowCount = [...readFileSync(join(OUT, 'index.html'), 'utf8').matchAll(/<li class="offer-row[^>]* data-offer-id=/g)].length;

reportMissingPages('baseline path(s)', baselinePaths);
reportMissingPages('offer(s)', offers.map((offer) => offer.page_url));
if (homeRowCount !== offers.length) fail(`the home page has ${homeRowCount} rows for ${offers.length} offers`);
if (offers.some((offer) => !/^https?:\/\//.test(offer.notice_url ?? ''))) fail('an offer has no official link');

if (process.exitCode) process.exit();
console.error(`  seo audit: OK — ${baselinePaths.length} baseline paths and ${offers.length} offers have a page`);
console.error(`  seo audit: OK — ${checked} sitemap URLs have a built page, self-canonical and no noindex`);
