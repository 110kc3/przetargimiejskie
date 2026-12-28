import { inCity } from './city-loc.mjs';
import {
  isEntryUncertain, offersText, renderHistoryRow, renderOfferTimetable, roundOutcome, VOIVODESHIP_LABELS,
} from './offer-html.mjs';
import { DEPOSIT_WARNING_DAYS } from './offers.mjs';
import { formatCount, formatDate, formatNumber, monthLabel, monthLocative } from './polish-format.mjs';
import { roundRate } from './property-record.mjs';
import { escapeHtml, renderBand, SITE_ORIGIN } from './site-shell.mjs';

const RESULTS_LIMIT = 15;
const PAGE_SCRIPTS = ['/assets/offers.js'];
const HOME_CRUMB = { href: '/', label: '‹ Oferty' };
const CITIES_CRUMB = { href: '/miasta/', label: 'Miasta' };
const SOURCE_NAMES = { property: 'mieszkań i lokali', land: 'działek' };

const polishOrder = new Intl.Collator('pl');
const byLabel = (first, second) => polishOrder.compare(first, second);
const voivodeshipLabel = (id) => VOIVODESHIP_LABELS[id] ?? 'inne';
const auctionsText = (count) => formatCount(count, 'termin', 'terminy', 'terminów');
const isResult = (round) => round.date && (round.outcome === 'sold' || round.outcome === 'unsold');

function renderLinkItem({ path, label, note = '', noteClass = '' }) {
  const className = ['link-list__count', noteClass].filter(Boolean).join(' ');
  return `<li><a href="${path}"><span class="link-list__label">${escapeHtml(label)}</span>${note ? `<span class="${className}">${escapeHtml(note)}</span>` : ''}</a></li>`;
}

const renderSection = (title, bodyHtml) => (bodyHtml ? `<section class="page-section"><h2>${escapeHtml(title)}</h2>${bodyHtml}</section>` : '');

const renderHistoryRows = (entries) => `<div class="offer-timetable"><ul class="offer-list">
${entries.map(({ record, round }) => renderHistoryRow({
    path: record.page_url, title: record.title, kind: record.kind, area_m2: record.area_m2, price_m2: roundRate(record, round), round,
  })).join('\n')}
</ul></div>`;

function renderSourceProblem({ stale, lastSuccessAt }, hasOffers) {
  const lastCheck = `Ostatnie udane sprawdzenie: ${formatDate(lastSuccessAt, 'brak daty w danych')}.`;
  const subject = hasOffers && stale.length === 1 ? `źródła ${SOURCE_NAMES[stale[0]]}` : 'źródła';
  return `<p class="notice notice--danger">Nie udało się sprawdzić ${subject}. ${lastCheck}</p>`;
}

function renderNoOffers({ city, source }, voivodeshipsWithOffers) {
  if (!source.isHealthy) return renderSourceProblem(source, false);
  const search = city.voivodeship && voivodeshipsWithOffers.has(city.voivodeship)
    ? `<a class="button" href="/?miejsce=woj-${city.voivodeship}">Oferty: województwo ${voivodeshipLabel(city.voivodeship)}</a>`
    : '<a class="button" href="/">Wszystkie oferty</a>';
  return `<div class="stack"><p>Nie mamy teraz ofert z terminem w tym mieście.</p><p>${search}</p></div>`;
}

function renderCityOffers(cityModel, { today, voivodeshipsWithOffers }) {
  const { offers, source } = cityModel;
  if (!offers.length) return renderNoOffers(cityModel, voivodeshipsWithOffers);
  const uncertainCount = offers.filter((offer) => isEntryUncertain(offer, today)).length;
  const deposit = uncertainCount
    ? `<p class="notice">Przetarg w ciągu ${DEPOSIT_WARNING_DAYS} dni: ${uncertainCount}. Wadium mogło już upłynąć.</p>` : '';
  const problem = source.stale.length ? renderSourceProblem(source, true) : '';
  return `${problem}${deposit}${renderOfferTimetable(offers, { today, withHead: false, withEntryGroup: false })}`;
}

function latestResults(records) {
  return records.filter((record) => record.stream === 'property')
    .flatMap((record) => record.rounds.filter(isResult).map((round) => ({ record, round })))
    .sort((first, second) => second.round.date.localeCompare(first.round.date))
    .slice(0, RESULTS_LIMIT);
}

function recordStatus({ rounds }) {
  const last = rounds.at(-1);
  if (!last) return 'brak terminu';
  return [last.date && formatDate(last.date), roundOutcome(last)].filter(Boolean).join(', ');
}

const renderMonthLinks = ({ path, months }) => (months.size
  ? `<ul class="link-list">${[...months].map(([month, entries]) => renderLinkItem({ path: `${path}${month}/`, label: monthLabel(month), note: formatNumber(entries.length) })).join('')}</ul>`
  : '');

const renderAddresses = (records) => (records.length
  ? `<ul class="link-list">${[...records].sort((first, second) => byLabel(first.title, second.title))
    .map((record) => renderLinkItem({ path: record.page_url, label: record.title, note: recordStatus(record) })).join('\n')}</ul>`
  : '');

function renderCitySource({ city, source }) {
  const host = city.host ? ` (${escapeHtml(city.host)})` : '';
  const withoutLand = source.monitored.length === 1 && source.monitored[0] === 'property'
    ? ' Nie sprawdzamy ogłoszeń o działkach w tym mieście.' : '';
  const checked = source.lastSuccessAt ? ` Ostatnie udane sprawdzenie: ${formatDate(source.lastSuccessAt)}.` : '';
  return `<p class="quiet">Źródło: ${escapeHtml(city.authority || 'urząd miasta')}${host}.${checked}${withoutLand}</p>`;
}

const renderCityGuideLinks = ({ city }, { cityGuides = new Map() }) => `<ul class="link-list">${cityGuides.has(city.id) ? renderLinkItem({ path: `/${city.id}/jak-kupic/`, label: `Jak kupić ${inCity(city)}` }) : ''}${renderLinkItem({ path: '/jak-kupic/', label: 'Zakup w siedmiu krokach' })}</ul>`;

const cityDataset = ({ city, path, meta }, description) => ({
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  name: `Przetargi miejskie: ${city.label}`,
  description,
  url: `${SITE_ORIGIN}${path}`,
  inLanguage: 'pl',
  ...(meta.generated_at ? { dateModified: meta.generated_at.slice(0, 10) } : {}),
  creator: { '@type': 'Organization', name: 'przetargimiejskie', url: `${SITE_ORIGIN}/` },
  distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE_ORIGIN}/data/${city.id}/${meta.source_checks?.property?.status === 'not_monitored' ? 'land' : 'properties'}.json` }],
});

export function cityPage(cityModel, context) {
  const { city, path, offers, records } = cityModel;
  const offerCount = offers.length ? `${offersText(offers.length)} z terminem, ` : '';
  const description = `Przetargi na mieszkania i działki ${inCity(city)}: ${offerCount}ceny wywoławcze, zł/m² i wyniki. Dane z ogłoszeń: ${city.authority || 'urząd miasta'}.`;
  const results = latestResults(records);
  return {
    path,
    title: `Przetargi na mieszkania i działki ${city.label}: terminy, ceny, wyniki | przetargimiejskie`,
    description,
    current: 'miasta',
    jsonLd: cityDataset(cityModel, description),
    scripts: PAGE_SCRIPTS,
    mainHtml: `${renderBand({
      title: `Przetargi na mieszkania i działki: ${city.label}`,
      crumbs: [HOME_CRUMB, CITIES_CRUMB, { label: city.label }],
      metaHtml: offers.length ? offersText(offers.length) : 'Brak ofert z terminem',
      tone: offers.length ? 'open' : 'history',
    })}
<div class="page with-side">
<div class="with-side__main">
${renderSection('Oferty z terminem', renderCityOffers(cityModel, context))}
${renderSection('Ostatnie wyniki: mieszkania i lokale', results.length ? renderHistoryRows(results) : '')}
</div>
<div class="with-side__aside">
${renderSection('Zanim kupisz', renderCityGuideLinks(cityModel, context))}
${renderSection('Miesiące', renderMonthLinks(cityModel))}
<div class="page-section">${renderCitySource(cityModel)}</div>
</div>
<div class="with-side__main">
${renderSection(`Wszystkie adresy (${formatNumber(records.length)})`, renderAddresses(records))}
</div>
</div>`,
  };
}

function renderMonthPager(path, months, month) {
  const index = months.indexOf(month);
  const [newer, older] = [months[index - 1], months[index + 1]];
  if (!newer && !older) return '';
  const link = (target, label) => (target ? `<a href="${path}${target}/">${label}</a>` : '<span></span>');
  return `<nav class="month-pager" aria-label="Miesiące">${link(older, `‹ ${older && monthLabel(older)}`)}${link(newer, `${newer && monthLabel(newer)} ›`)}</nav>`;
}

export function monthPage(cityModel, month) {
  const { city, path, months } = cityModel;
  const entries = months.get(month);
  return {
    path: `${path}${month}/`,
    title: `Przetargi ${city.label}, ${monthLabel(month)}: mieszkania i lokale | przetargimiejskie`,
    description: `Przetargi na mieszkania i lokale ${inCity(city)} w ${monthLocative(month)}: ${auctionsText(entries.length)}. Adresy, ceny wywoławcze i wyniki.`,
    current: 'miasta',
    scripts: PAGE_SCRIPTS,
    mainHtml: `${renderBand({
      title: `${city.label}: przetargi, ${monthLabel(month)}`,
      crumbs: [HOME_CRUMB, { href: path, label: city.label }, { label: monthLabel(month) }],
      metaHtml: `${auctionsText(entries.length)} w danych. Mieszkania i lokale, bez działek.`,
      tone: 'history',
    })}
<div class="page page-section stack">
${renderHistoryRows(entries)}
${renderMonthPager(path, [...months.keys()], month)}
</div>`,
  };
}

const archiveText = ({ months, records }) => (records.length || months.size
  ? `tylko archiwum (${formatCount(records.length, 'adres', 'adresy', 'adresów')})` : 'brak danych');

const renderCityLink = (cityModel) => renderLinkItem({
  path: cityModel.path,
  label: cityModel.city.label,
  note: cityModel.offers.length ? offersText(cityModel.offers.length) : archiveText(cityModel),
  noteClass: cityModel.offers.length ? 'place-group__offers' : '',
});

const compareCities = (first, second) => Number(!first.offers.length) - Number(!second.offers.length)
  || byLabel(first.city.label, second.city.label);

function groupByVoivodeship(cityModels) {
  const groups = new Map();
  for (const cityModel of cityModels) {
    const id = cityModel.city.voivodeship ?? 'inne';
    groups.set(id, [...(groups.get(id) ?? []), cityModel]);
  }
  return [...groups].sort(([first], [second]) => byLabel(voivodeshipLabel(first), voivodeshipLabel(second)));
}

const countOffers = (cityModels) => cityModels.reduce((total, { offers }) => total + offers.length, 0);

export function citiesPage(cityModels) {
  const groups = groupByVoivodeship(cityModels);
  const cityCount = formatCount(cityModels.length, 'miasto', 'miasta', 'miast');
  return {
    path: '/miasta/',
    title: 'Miasta: przetargi na mieszkania i działki | przetargimiejskie',
    description: `Miejskie przetargi na mieszkania i działki według województw: ${cityCount}, ${offersText(countOffers(cityModels))} z terminem oraz archiwum wyników.`,
    current: 'miasta',
    scripts: PAGE_SCRIPTS,
    mainHtml: `${renderBand({
      title: 'Miasta',
      crumbs: [HOME_CRUMB, { label: 'Miasta' }],
      metaHtml: `${cityCount}. Nie obejmujemy całej Polski.`,
    })}
<div class="page with-side">
<div class="with-side__aside">
${renderSection('Województwa', `<ul class="link-list">${groups.map(([id, models]) => renderLinkItem({ path: `#${id}`, label: voivodeshipLabel(id), note: countOffers(models) ? offersText(countOffers(models)) : 'tylko archiwum' })).join('')}</ul>`)}
</div>
<div class="with-side__main page-section">
${groups.map(([id, models]) => `<section class="place-group" id="${id}"><h2>${voivodeshipLabel(id)}</h2><ul class="link-list">${[...models].sort(compareCities).map(renderCityLink).join('\n')}</ul></section>`).join('\n')}
</div>
</div>`,
  };
}
