#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { injectAnalytics } from './lib/analytics.mjs';
import { citiesPage, cityPage, monthPage } from './lib/city-pages.mjs';
import { detailPage, replacementPage } from './lib/detail-pages.mjs';
import { agentCard, llmsFullText, llmsText, sitemapXml } from './lib/discovery-files.mjs';
import { cityGuidePage, generalGuidePage, guideFragments, parseCityGuides } from './lib/guide-pages.mjs';
import { GENERAL_GUIDES } from './lib/guide-content.mjs';
import { homeFragments } from './lib/home-page.mjs';
import { assertValidFeed, buildOffersFeed, feedSummaryLines, loadCorrections, loadFeedCities, offerCountWarning } from './lib/offers.mjs';
import { warsawDate } from './lib/polish-format.mjs';
import { buildCityModels, countScheduledProperties, findMovedPaths, MIN_ARCHIVED_AUCTIONS } from './lib/site-model.mjs';
import { applyShellToStaticPages, createAssetVersioner, renderPage } from './lib/site-shell.mjs';
import { baselineCityIds, loadBaselinePaths, planReplacements } from './lib/url-baseline.mjs';

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(process.env.SEO_ROOT || join(SCRIPTS_DIR, '..'));
const OUT = resolve(process.argv[2] || '_site');
const DATA_DIR = join(ROOT, 'data');
const TODAY = process.env.SITE_TODAY || warsawDate();
const STATIC_PATHS = [
  '/', '/archiwum/', '/alerty/', '/raporty/', '/jak-kupic/', '/dla-samorzadow/',
  '/dla-samorzadow/przyklad-gliwice/', '/privacy/',
];

const log = (message) => console.error(`  seo: ${message}`);
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const formatJson = (value) => `${JSON.stringify(value, null, 2)}\n`;
const pageFile = (path) => join(OUT, path, 'index.html');
const hasPage = (path) => existsSync(pageFile(path));

function writeOutput(relativePath, content) {
  const file = join(OUT, relativePath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function readProjectFile(relativePath, load) {
  const path = join(ROOT, relativePath);
  return existsSync(path) ? load(path) : [];
}

function readProjectObject(relativePath) {
  const path = join(ROOT, relativePath);
  return existsSync(path) ? readJson(path) : {};
}

function readPreviousOfferCount() {
  const path = process.env.PREVIOUS_OFFERS_FILE;
  if (!path || !existsSync(path)) return null;
  try {
    return readJson(path).offers.length;
  } catch (error) {
    log(`cannot read the previous offers: ${error.message}`);
    return null;
  }
}

function buildFeed(loadedCities, corrections, generatedAt) {
  const result = buildOffersFeed({ cities: loadedCities, corrections, today: TODAY, generatedAt });
  const dropWarning = offerCountWarning(readPreviousOfferCount(), result.feed.offers.length);
  for (const line of [...feedSummaryLines(result), ...result.log, dropWarning].filter(Boolean)) log(line);
  return result;
}

function writePages(pages, assetUrl) {
  const writtenPaths = new Set();
  for (const page of pages) {
    if (writtenPaths.has(page.path)) throw new Error(`two pages share the path ${page.path}`);
    writtenPaths.add(page.path);
    writeOutput(join(page.path, 'index.html'), renderPage({ ...page, assetUrl }));
  }
}

function cityModelPages(cityModel, context) {
  const guide = context.cityGuides.get(cityModel.city.id);
  return [
    cityPage(cityModel, context),
    ...(guide ? [cityGuidePage(cityModel, guide, context)] : []),
    ...cityModel.records.map((record) => detailPage(record, cityModel, context)),
    ...[...cityModel.months.keys()].map((month) => monthPage(cityModel, month)),
  ];
}

function writeContentPages(cityModels, context, assetUrl) {
  const pages = [citiesPage(cityModels), ...GENERAL_GUIDES.map(generalGuidePage), ...cityModels.flatMap((cityModel) => cityModelPages(cityModel, context))];
  writePages(pages, assetUrl);
  return pages.map((page) => page.path);
}

function writeReplacementPages(cityModels, baselinePaths, assetUrl) {
  const cityLabels = new Map(cityModels.map(({ city }) => [city.id, city.label]));
  const replacements = planReplacements({ baselinePaths, movedPaths: findMovedPaths(cityModels), hasPage, cityLabels });
  writePages(replacements.map(replacementPage), assetUrl);
  const movedCount = replacements.filter(({ isMoved }) => isMoved).length;
  log(`replacement pages: ${replacements.length} (${movedCount} with a new address)`);
}

function writeDiscoveryFiles(cityModels, offerCount, sitemapPaths) {
  const withDataFiles = cityModels.map((cityModel) => ({
    ...cityModel,
    dataFiles: ['properties.json', 'land.json'].filter((file) => existsSync(join(DATA_DIR, cityModel.city.id, file))),
  }));
  const summary = llmsText(withDataFiles, offerCount);
  const card = formatJson(agentCard(withDataFiles));
  writeOutput('sitemap.xml', sitemapXml(sitemapPaths));
  writeOutput('llms.txt', summary);
  writeOutput('llms-full.txt', llmsFullText(summary, withDataFiles));
  for (const path of ['.well-known/agent.json', '.well-known/agent-card.json', 'agents.json']) writeOutput(path, card);
  log(`sitemap: ${sitemapPaths.length} URLs, ${cityModels.length} cities`);
}

function countLiveAuctions({ city, properties }) {
  return existsSync(join(DATA_DIR, city.id, 'properties.json')) ? countScheduledProperties(properties, TODAY) : null;
}

function writePublicIndex(index, loadedCities) {
  const liveById = new Map(loadedCities.map((loadedCity) => [loadedCity.city.id, countLiveAuctions(loadedCity)]));
  const isPublic = (city) => liveById.get(city.id) !== null
    && liveById.get(city.id) + (city.archived_auctions || 0) >= MIN_ARCHIVED_AUCTIONS;
  const cities = index.cities.map((city) => ({ ...city, live_auctions: liveById.get(city.id), public: isPublic(city) }));
  const publicIds = cities.filter((city) => city.public).map((city) => city.id).sort();
  writeOutput('data/index.json', JSON.stringify({ ...index, monitored_cities: cities.length, public_city_ids: publicIds, cities }, null, 2));
}

function writePublicCatalog(cityModels) {
  const catalog = readJson(join(DATA_DIR, 'catalog.json'));
  const citiesWithPage = new Set(cityModels.map(({ city }) => city.id));
  const cities = catalog.cities.filter((city) => city.pipeline_id && city.searchable)
    .map((city) => ({ ...city, seo_indexable: citiesWithPage.has(city.pipeline_id) }));
  writeOutput('data/catalog.json', `${JSON.stringify({ ...catalog, cities })}\n`);
}

function buildSite() {
  const index = readJson(join(DATA_DIR, 'index.json'));
  const loadedCities = loadFeedCities(DATA_DIR, index.cities);
  const corrections = readProjectFile('scripts/offer-corrections.json', loadCorrections);
  const baselinePaths = readProjectFile('scripts/seo-url-baseline.txt', loadBaselinePaths);
  const result = buildFeed(loadedCities, corrections, index.generated_at);
  const { offers } = result.feed;
  const cityModels = buildCityModels({
    loadedCities, offers, corrections, today: TODAY,
    baselineCities: baselineCityIds(baselinePaths, index.cities.map((city) => city.id)),
  });
  if (!cityModels.length) throw new Error('no city qualifies for a page, refusing to build an empty site');

  const assetUrl = createAssetVersioner(OUT);
  const cityGuides = parseCityGuides(readProjectObject('scripts/city-guides.json'));
  const context = { today: TODAY, cityGuides, voivodeshipsWithOffers: new Set(offers.map((offer) => offer.voivodeship)) };
  const contentPaths = writeContentPages(cityModels, context, assetUrl);
  writeReplacementPages(cityModels, baselinePaths, assetUrl);
  applyShellToStaticPages(OUT, { assetUrl, fragments: { ...homeFragments(result.feed, TODAY, cityModels), ...guideFragments(cityModels, cityGuides) } });

  assertValidFeed(result, { today: TODAY, hasPage });
  writeOutput('data/offers.json', `${JSON.stringify(result.feed)}\n`);
  writeDiscoveryFiles(cityModels, offers.length, [...STATIC_PATHS, ...contentPaths]);
  writePublicIndex(index, loadedCities);
  writePublicCatalog(cityModels);
  injectAnalytics(OUT, {
    provider: process.env.ANALYTICS_PROVIDER || undefined, id: process.env.ANALYTICS_ID, host: process.env.ANALYTICS_HOST, log,
  });
}

buildSite();
