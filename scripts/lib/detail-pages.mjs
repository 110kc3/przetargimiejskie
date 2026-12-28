import { inCity } from './city-loc.mjs';
import {
  eventName, kindLabel, offerWarnings, renderActionBar, renderClosedTicket, renderOfferRow, renderRoundList,
  renderStepChart, renderTicket, renderTicketActions, renderWarnings,
} from './offer-html.mjs';
import { hasLabel, offerGroup, parcelNumbers, sourceCheckedAt } from './offers.mjs';
import { formatArea, formatCount, formatDate, formatPln } from './polish-format.mjs';
import { replacementText } from './url-baseline.mjs';
import { escapeHtml, renderBand, SITE_ORIGIN } from './site-shell.mjs';

const OTHER_OFFERS_LIMIT = 3;
const BUILDING_STATES = new Set(['zabudowana', 'niezabudowana']);
const LAND_WARNING = { lead: 'Czego nie sprawdziliśmy: plan miejscowy, dojazd, media.', detail: 'Zapytaj o nie w urzędzie przed wpłatą wadium.' };

const joinFacts = (facts) => facts.filter(Boolean).map((fact) => escapeHtml(fact)).join(' · ');
const chartRounds = (rounds) => rounds.filter((round) => round.date && round.outcome !== 'unconfirmed');
const pluralRounds = (count) => formatCount(count, 'termin', 'terminy', 'terminów');

const isUsableUrl = (url) => /^https?:/.test(url ?? '') && URL.canParse(url);

function mapLink(url) {
  const { host } = new URL(url);
  const label = host.includes('google.') ? 'Szukaj w Google'
    : host.includes('geoportal') ? 'Zobacz w Geoportalu' : 'Zobacz na planie miasta';
  return `<a href="${escapeHtml(url)}" rel="nofollow noopener">${label}</a>`;
}

const factRow = (label, valueHtml) => (valueHtml ? `<div><dt>${label}</dt><dd>${valueHtml}</dd></div>` : '');

function parcelFacts({ item }) {
  const numbers = parcelNumbers(item);
  const listed = (item.parcels || []).filter((parcel) => numbers.includes(String(parcel.nr ?? '').trim()));
  const withLinks = listed.filter((parcel) => isUsableUrl(parcel.geoportal_url));
  if (withLinks.length) {
    const allNumbers = withLinks.length < numbers.length ? factRow('Numery działek', escapeHtml(numbers.join(', '))) : '';
    return allNumbers + withLinks.map((parcel) => factRow(`Działka ${escapeHtml(parcel.nr)}`, mapLink(parcel.geoportal_url))).join('');
  }
  return isUsableUrl(item.geoportal_url) ? factRow('Położenie', mapLink(item.geoportal_url)) : '';
}

function zoningFact({ item }) {
  if (!item.zoning) return '';
  return factRow(BUILDING_STATES.has(item.zoning) ? 'Zabudowa według danych urzędu' : 'Przeznaczenie według danych urzędu', escapeHtml(item.zoning));
}

function roundFact(offer) {
  if (!offer || offer.round <= Math.max(1, offer.history.length)) return '';
  const note = hasLabel(offer, 'inferred_round') ? '<small>Ustaliliśmy go automatycznie. Urząd mógł policzyć inaczej.</small>' : '';
  return factRow('Numer przetargu', `${offer.round}${note}`);
}

function renderDetailFacts(record) {
  const { offer, item, stream } = record;
  const landArea = stream === 'property' ? offer?.land_area_m2 ?? item.land_area_m2 : null;
  const facts = [
    roundFact(offer),
    offer?.published_date ? factRow('Data ogłoszenia', formatDate(offer.published_date)) : '',
    landArea ? factRow('Powierzchnia działki', formatArea(landArea)) : '',
    stream === 'land' ? zoningFact(record) + parcelFacts(record) : '',
  ].join('');
  return facts ? `<section class="page-section"><h2>Szczegóły</h2><dl class="detail-facts">${facts}</dl></section>` : '';
}

function closedWarnings({ state, share, stream }) {
  return [
    state === 'unconfirmed' && { lead: 'Nie potwierdziliśmy terminu, który jest w danych.', detail: 'Sprawdź w ogłoszeniu urzędu, czy przetarg się odbędzie.' },
    share && { lead: `Dane dotyczą udziału ${share}, a nie całej nieruchomości.`, detail: 'Dlatego nie podajemy ceny za metr.' },
    stream === 'land' && LAND_WARNING,
  ].filter(Boolean);
}

function warningsOf({ offer, stream, ...record }, today) {
  if (!offer) return closedWarnings({ stream, ...record });
  return [...offerWarnings(offer, today), ...(stream === 'land' ? [LAND_WARNING] : [])];
}

function renderHistory({ offer, rounds }) {
  const hasEarlierRounds = rounds.some((round) => !round.current);
  const heading = offer ? 'Poprzednie przetargi' : 'Historia przetargów';
  const bodyHtml = hasEarlierRounds
    ? `${renderStepChart(chartRounds(rounds))}${renderRoundList(rounds)}<p class="quiet">Lista zawiera tylko terminy, które znaleźliśmy w dokumentach urzędu.</p>`
    : `<p class="quiet">W naszych danych nie ma ${offer ? 'wcześniejszych terminów' : 'żadnego terminu'}.</p>`;
  return `<section class="page-section"><h2>${heading}</h2>${bodyHtml}</section>`;
}

function depositStep({ deposit_deadline: deadline }, today) {
  if (!deadline) return 'Znajdź w ogłoszeniu termin i kwotę wadium. Bez wpłaty na czas zwykle nie weźmiesz udziału.';
  if (deadline < today) return 'Zapytaj urząd, czy możesz jeszcze wziąć udział, bo termin wadium z naszych danych minął.';
  return `Wpłać wadium do ${formatDate(deadline)}. Kwotę i numer konta podaje ogłoszenie.`;
}

const WRITTEN_OFFER_STEP = 'Przygotuj ofertę na piśmie. Termin i miejsce złożenia podaje ogłoszenie.';

const renderGuideLinks = (city, hasCityGuide) => `<p><a href="/jak-kupic/">Cały zakup w siedmiu krokach</a>${hasCityGuide ? `<br /><a href="/${city.id}/jak-kupic/">Jak kupić od miasta ${inCity(city)}: wadium, miejsce, dokumenty</a>` : ''}</p>`;

function renderNextSteps({ offer }, { today, cityGuides = new Map() }, city) {
  if (!offer || hasLabel(offer, 'negotiations')) return '';
  const steps = [
    'Otwórz ogłoszenie urzędu i sprawdź, czy przetarg nie został odwołany.',
    depositStep(offer, today),
    offer.viewing_date && offer.viewing_date < today ? 'Zapytaj urząd, czy możesz jeszcze obejrzeć nieruchomość.' : 'Umów oględziny i zapytaj urząd o stan prawny i techniczny.',
    hasLabel(offer, 'written') && WRITTEN_OFFER_STEP,
  ].filter(Boolean);
  return `<section class="page-section" data-next-steps><h2>Co zrobić teraz</h2><ol class="next-steps">${steps.map((step) => `<li>${step}</li>`).join('')}</ol>${renderGuideLinks(city, cityGuides.has(city.id))}</section>`;
}

function renderSource({ offer, stream }, { city, meta }) {
  const checkedAt = offer?.source_checked_at ?? sourceCheckedAt(meta, stream);
  const checked = checkedAt ? ` Ostatnie udane sprawdzenie: ${formatDate(checkedAt)}.` : '';
  const host = city.host ? ` (${escapeHtml(city.host)})` : '';
  return `<p class="quiet page-section">Źródło: ${escapeHtml(city.authority || 'urząd miasta')}${host}.${checked}</p>`;
}

function otherOffers(record, cityModel) {
  const others = cityModel.offers.filter((offer) => offer.id !== record.id);
  const isSameGroup = (offer) => offerGroup(offer.kind) === offerGroup(record.kind);
  const byDate = (first, second) => first.date.localeCompare(second.date);
  return [...others.filter(isSameGroup).sort(byDate), ...others.filter((offer) => !isSameGroup(offer)).sort(byDate)].slice(0, OTHER_OFFERS_LIMIT);
}

function renderOtherOffers(record, cityModel, today) {
  const offers = otherOffers(record, cityModel);
  const cityLink = `<ul class="link-list"><li><a href="${cityModel.path}">Wszystkie oferty i wyniki: ${escapeHtml(cityModel.city.label)}</a></li></ul>`;
  if (!offers.length) return `<section class="page-section">${cityLink}</section>`;
  return `<section class="page-section"><h2>Inne oferty: ${escapeHtml(cityModel.city.label)}</h2><div class="offer-timetable"><ul class="offer-list">
${offers.map((offer) => renderOfferRow(offer, { today })).join('\n')}
</ul></div>${cityLink}</section>`;
}

const renderTicketBlock = (record, today) => (record.offer
  ? `${renderTicket(record.offer, { today })}${renderTicketActions(record.offer)}`
  : renderClosedTicket(record));

function describeRecord({ offer, title, kind, area_m2: area, rounds, share }, city) {
  const subject = `${title}, ${city.label}: ${[share && `udział ${share}`, kindLabel(kind), area && formatArea(area)].filter(Boolean).join(', ')}`;
  if (!offer) return `${subject}. ${rounds.length ? `${pluralRounds(rounds.length)} w danych` : 'Brak terminu w danych'}, ceny wywoławcze, wyniki przetargów i dokumenty urzędu.`;
  return `${subject}. ${eventName(offer)} ${formatDate(offer.date)}${offer.price_pln ? `, cena wywoławcza ${formatPln(offer.price_pln)}` : ''}. Wadium, wcześniejsze terminy i ogłoszenie urzędu.`;
}

const breadcrumbData = (record, cityModel) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [['Oferty', '/'], [cityModel.city.label, cityModel.path], [record.title, record.page_url]]
    .map(([name, path], index) => ({ '@type': 'ListItem', position: index + 1, name, item: `${SITE_ORIGIN}${path}` })),
});

function productData({ offer, title, kind, page_url: path }, city, description) {
  if (!offer?.price_pln) return null;
  const url = `${SITE_ORIGIN}${path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${title}, ${city.label}`,
    category: kindLabel(kind),
    description,
    url,
    offers: { '@type': 'Offer', price: offer.price_pln, priceCurrency: 'PLN', availability: 'https://schema.org/InStock', url, validThrough: offer.date },
  };
}

export function detailPage(record, cityModel, context) {
  const { today } = context;
  const { city } = cityModel;
  const { offer, title, place, share } = record;
  const description = describeRecord(record, city);
  const area = record.area_m2 ? formatArea(record.area_m2) : '';
  return {
    path: record.page_url,
    title: `${title}, ${city.label}: ${offer ? 'przetarg, termin i cena' : 'historia przetargów'} | przetargimiejskie`,
    description,
    current: offer ? 'oferty' : '',
    jsonLd: [breadcrumbData(record, cityModel), productData(record, city, description)].filter(Boolean),
    scripts: ['/assets/offer-page.js'],
    mainHtml: `${renderBand({
      title,
      crumbs: [{ href: '/', label: '‹ Oferty' }, { href: cityModel.path, label: city.label }],
      metaHtml: joinFacts([city.label, place, share && `udział ${share}`, kindLabel(record.kind), area]),
      tone: offer ? 'open' : 'history',
    })}
<div class="page page-section">
<div class="decision">
<div class="decision__ticket">${renderTicketBlock(record, today)}</div>
<div class="decision__main">
${renderWarnings(warningsOf(record, today))}
${renderHistory(record)}
${renderNextSteps(record, context, city)}
${renderDetailFacts(record)}
${renderSource(record, cityModel)}
</div>
</div>
${renderOtherOffers(record, cityModel, today)}
</div>
${offer ? renderActionBar(offer) : ''}`,
  };
}

export function replacementPage(replacement) {
  const { path, targetPath, targetLabel, isMoved } = replacement;
  return {
    path,
    title: 'Adres poprawiony lub usunięty | przetargimiejskie',
    description: 'Ten adres został poprawiony lub usunięty z danych.',
    noindex: true,
    redirectPath: isMoved ? targetPath : undefined,
    mainHtml: `${renderBand({ title: isMoved ? 'Strona ma nowy adres' : 'Nie ma już tej strony', crumbs: [{ href: '/', label: '‹ Oferty' }], tone: 'history' })}
<div class="page page-section stack"><p>${replacementText(replacement)}</p><p><a class="button button--primary" href="${targetPath}">${escapeHtml(targetLabel)}</a></p></div>`,
  };
}
