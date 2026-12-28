import { offersText, VOIVODESHIP_LABELS } from './offer-html.mjs';
import { formatCount } from './polish-format.mjs';
import { EXTENSION_URL, SITE_ORIGIN as SITE } from './site-shell.mjs';

export function sitemapXml(paths) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${SITE}${path}</loc></url>`).join('\n')}
</urlset>
`;
}

const cityLine = ({ city, offers, path }) => `- ${city.label} (${VOIVODESHIP_LABELS[city.voivodeship] ?? 'inne'}): ${SITE}${path} (${offersText(offers.length)} · ${city.archived_auctions || 0} w archiwum)`;

export function llmsText(cityModels, offerCount) {
  const voivodeshipCount = new Set(cityModels.map(({ city }) => city.voivodeship)).size;
  return `# przetargimiejskie

> Miejskie mieszkania i działki na przetargu w Polsce — open municipal flat and land
> auctions in Poland, with starting prices, PLN/m², earlier rounds and results, collected
> daily from official BIP bulletins. Scope: ${cityModels.length} cities in ${voivodeshipCount} voivodeships,
> ${offerCount} open offers. This is not the whole of Poland. Page content is in Polish.

## Pages (readable without JavaScript)

- ${SITE}/ — every open offer with a confirmed future date
- ${SITE}/miasta/ — cities grouped by voivodeship
- ${SITE}/<city>/ — one city: open offers, recent results, every tracked address
- ${SITE}/<city>/<address-or-parcel-slug>/ — one property or land plot: date, price, deposit, earlier rounds, official notice
- ${SITE}/<city>/<YYYY-MM>/ — flats and premises put up for auction in one month
- ${SITE}/jak-kupic/ — how to buy at a municipal auction, with links to the law
- ${SITE}/jak-kupic/{mieszkanie,dzialka,wadium,koszty,drugi-przetarg}/ — guides: checking a flat or a plot, the deposit, costs, second auctions
- ${SITE}/<city>/jak-kupic/ — how to buy from one city, from its own notices (selected cities)
- ${SITE}/dla-samorzadow/ — fixed-scope, source-linked reporting product for municipalities
- ${SITE}/dla-samorzadow/przyklad-gliwice/ — frozen public HTML/PDF/CSV example with explicit scope and denominators

## Pages that need JavaScript

- ${SITE}/archiwum/ — searchable all-auction archive (same records as the JSON below)
- ${SITE}/raporty/ — market reports
- ${SITE}/zapisane/ — offers saved in the visitor's own browser

## Machine-readable data (JSON, updated daily)

- ${SITE}/data/offers.json — every open offer; an unknown value is null
- ${SITE}/data/index.json — every monitored city with per-city counts
- ${SITE}/data/<city>/properties.json — all properties + full listing history for one city
- ${SITE}/data/<city>/land.json — municipal land plots (where available)
- ${SITE}/data/<city>/meta.json — per-city freshness metadata
- ${SITE}/dla-samorzadow/przyklad-gliwice/analiza-zrodlowa.json — immutable analysis snapshot behind the public example
- Sitemap: ${SITE}/sitemap.xml

## Cities

${cityModels.map(cityLine).join('\n')}

## Contact

- kontakt@przetargimiejskie.pl · source: https://github.com/110kc3/przetargimiejskie
`;
}

const cityDataUrls = ({ city, dataFiles }) => dataFiles.map((file) => `${SITE}/data/${city.id}/${file}`);

export const llmsFullText = (summary, cityModels) => `${summary}
## Per-city data endpoints

${cityModels.flatMap(cityDataUrls).map((url) => `- ${url}`).join('\n')}

## Notes

- Data source: public Biuletyn Informacji Publicznej (BIP) pages of city offices and
  municipal housing authorities. Prices and dates are informational; only the office's
  source documents are binding. Unofficial tool, not affiliated with any city office.
- A free Chrome extension overlays the same history directly on BIP listing pages:
  ${EXTENSION_URL}
`;

const jsonSkill = (skill) => ({ ...skill, inputModes: ['text/plain'], outputModes: ['application/json'] });

export function agentCard(cityModels) {
  return {
    name: 'przetargimiejskie',
    description: 'Miejskie mieszkania i działki na przetargu w Polsce: terminy, ceny wywoławcze, zł/m², wcześniejsze przetargi i wyniki, zbierane z oficjalnych biuletynów BIP. '
      + `Zakres publiczny: ${formatCount(cityModels.length, 'miasto', 'miasta', 'miast')}. Treść w języku polskim.`,
    url: `${SITE}/`,
    documentationUrl: `${SITE}/llms.txt`,
    version: '1.1.0',
    protocolVersion: '0.3.0',
    provider: { organization: 'przetargimiejskie', url: `${SITE}/` },
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    defaultInputModes: ['text/plain'],
    defaultOutputModes: ['application/json'],
    skills: [
      jsonSkill({
        id: 'open_offers',
        name: 'Open offers',
        description: 'GET /data/offers.json — every open municipal offer: city, address or parcel, area, starting price, auction date, known deposit data, earlier rounds and the official notice URL. An unknown value is null.',
        tags: ['auctions', 'poland', 'municipal', 'offers'],
        examples: ['Jakie mieszkania miejskie są teraz na przetargu?', 'Which municipal land plots are up for auction in Gliwice?'],
      }),
      jsonSkill({
        id: 'city_index',
        name: 'Monitored cities and counters',
        description: `GET /data/index.json — every monitored city with live-auction, archive and unique-property counts. Currently ${cityModels.length} cities have pages.`,
        tags: ['auctions', 'poland', 'municipal', 'index'],
        examples: ['Które miasta są monitorowane?', 'How many live municipal auctions are there right now?'],
      }),
      jsonSkill({
        id: 'city_properties',
        name: 'Per-city auction history',
        description: 'GET /data/<city>/properties.json — every tracked property in one city with its full auction history: starting price, PLN/m², round number, date and outcome. /data/<city>/land.json carries municipal land plots where available.',
        tags: ['auctions', 'property', 'history', 'prices'],
        examples: ['Pokaż historię przetargów w Gliwicach', 'What did flats in Katowice sell for per square metre?'],
      }),
    ],
    interfaces: {
      llms_txt: `${SITE}/llms.txt`,
      llms_full_txt: `${SITE}/llms-full.txt`,
      offers_json: `${SITE}/data/offers.json`,
      city_index_json: `${SITE}/data/index.json`,
      sitemap: `${SITE}/sitemap.xml`,
    },
    city_endpoints: Object.fromEntries(cityModels.map((cityModel) => [cityModel.city.id, cityDataUrls(cityModel)[0]])),
    _note: "Published data source, not a callable JSON-RPC agent: the skills above name static JSON documents to fetch. Data comes from public BIP bulletins; only the issuing office's own documents are binding.",
  };
}
