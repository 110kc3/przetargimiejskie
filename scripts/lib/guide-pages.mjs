import { inCity } from './city-loc.mjs';
import { offersText } from './offer-html.mjs';
import { formatCount, formatDate } from './polish-format.mjs';
import { GENERAL_GUIDES, LEGAL_CHECK_DATE } from './guide-content.mjs';
import { escapeHtml, renderBand, SITE_ORIGIN } from './site-shell.mjs';

const MIN_ROUNDS_FOR_STATISTICS = 40;
const MIN_PRICE_PAIRS = 20;
const STATISTICS_YEARS = 2;
const GUIDE_CRUMBS = [{ href: '/', label: '‹ Oferty' }, { href: '/jak-kupic/', label: 'Jak kupić' }];

const generalGuidePath = ({ slug }) => `/jak-kupic/${slug}/`;
export const cityGuidePath = (cityId) => `/${cityId}/jak-kupic/`;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');
const isWebAddress = (value) => /^https?:\/\/\S+$/.test(value ?? '');

function cityGuideProblems(cityId, guide) {
  const facts = (guide.sections ?? []).flatMap((section) => section.facts ?? []);
  return [
    !isIsoDate(guide.checked_on) && 'checked_on must be a date',
    !(guide.notices?.length >= 2) && 'at least two checked notices are needed',
    (guide.notices ?? []).some(({ url, date, title }) => !isWebAddress(url) || !isIsoDate(date) || !isText(title)) && 'a notice needs url, date and title',
    !guide.sections?.length && 'sections are missing',
    (guide.sections ?? []).some(({ title, facts: list }) => !isText(title) || !list?.length) && 'a section needs a title and facts',
    facts.some(({ text, notice }) => !isText(text) || !guide.notices?.[notice]) && 'a fact needs text and the index of its notice',
  ].filter(Boolean).map((problem) => `city guide ${cityId}: ${problem}`);
}

export function parseCityGuides(guides) {
  const problems = Object.entries(guides).flatMap(([cityId, guide]) => cityGuideProblems(cityId, guide));
  if (problems.length) throw new Error(problems.join('; '));
  return new Map(Object.entries(guides));
}

const renderIndex = (sections) => `<nav class="guide__index" aria-label="Spis treści"><ol>${sections
  .map(({ id, title }) => `<li><a href="#${id}">${escapeHtml(title)}</a></li>`).join('')}</ol></nav>`;

const renderStep = ({ id, title, html, basis }) => `<li id="${id}"><h2>${escapeHtml(title)}</h2>${html}${basis ? `<p class="guide__basis">${escapeHtml(basis)}</p>` : ''}</li>`;

const renderGuideBody = (sections, closingHtml) => `<div class="page guide">
${renderIndex(sections)}
<div><ol class="guide__steps">${sections.map(renderStep).join('\n')}</ol>
${closingHtml}
</div>
</div>`;

const breadcrumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], index) => ({ '@type': 'ListItem', position: index + 1, name, item: `${SITE_ORIGIN}${path}` })),
});

const renderGuideLink = (path, label, note) =>
  `<li><a href="${path}"><span class="link-list__label">${escapeHtml(label)}</span><span class="link-list__count">${escapeHtml(note)}</span></a></li>`;

const renderSource = ({ label, url }) => `<li><a href="${escapeHtml(url)}" rel="noopener">${escapeHtml(label)}</a></li>`;

function renderOtherGuides(currentSlug) {
  const others = GENERAL_GUIDES.filter(({ slug }) => slug !== currentSlug);
  return `<h2>Inne poradniki</h2><ul class="guide-cards"><li><a href="/jak-kupic/">Cały zakup w siedmiu krokach</a></li>${others.map((guide) => `<li><a href="${generalGuidePath(guide)}">${escapeHtml(guide.title)}</a></li>`).join('')}</ul>`;
}

export function generalGuidePage(guide) {
  const path = generalGuidePath(guide);
  return {
    path,
    title: `${guide.title} | przetargimiejskie`,
    description: guide.description,
    current: 'jak-kupic',
    jsonLd: breadcrumbs([['Oferty', '/'], ['Jak kupić', '/jak-kupic/'], [guide.title, path]]),
    mainHtml: `${renderBand({ title: guide.title, crumbs: [...GUIDE_CRUMBS, { label: 'Poradnik' }], metaHtml: `Stan prawny sprawdzono ${formatDate(LEGAL_CHECK_DATE)}.` })}
${renderGuideBody(guide.sections, `<section class="guide__sources"><p><a class="button button--primary" href="${guide.offersLink.href}">${escapeHtml(guide.offersLink.label)}</a></p>
<h2>Podstawa prawna</h2><ul class="guide-cards">${guide.sources.map(renderSource).join('')}</ul>
<p class="quiet">To skrót, a nie porada prawna. O warunkach konkretnego przetargu decyduje ogłoszenie urzędu.</p>
${renderOtherGuides(guide.slug)}</section>`)}`,
  };
}

const yearsBefore = (date, years) => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

function median(values) {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function flatResults(records, today) {
  const since = yearsBefore(today, STATISTICS_YEARS);
  const rounds = records.filter((record) => record.stream === 'property' && record.kind === 'mieszkalny' && !record.share)
    .flatMap((record) => record.rounds)
    .filter(({ date, outcome }) => date >= since && date < today && (outcome === 'sold' || outcome === 'unsold'));
  const sold = rounds.filter(({ outcome }) => outcome === 'sold');
  const increases = sold.filter((round) => round.price_pln > 0 && round.final_price_pln > 0)
    .map((round) => (round.final_price_pln / round.price_pln - 1) * 100);
  return { total: rounds.length, sold: sold.length, increases };
}

const formatPercent = (value) => `${value.toFixed(1).replace('.', ',')}%`;

function statisticsSection({ records, city }, today) {
  const { total, sold, increases } = flatResults(records, today);
  if (total < MIN_ROUNDS_FOR_STATISTICS || sold === total || increases.length < MIN_PRICE_PAIRS) return null;
  return {
    id: 'wyniki',
    title: `Jak kończyły się przetargi na mieszkania ${inCity(city)}`,
    html: `<p>W ostatnich dwóch latach mamy ${formatCount(total, 'znany wynik', 'znane wyniki', 'znanych wyników')}. Sprzedażą zakończyło się ${sold}, a ${total - sold} bez nabywcy.</p><p>W ${increases.length} sprzedażach znamy obie ceny. Połowa z nich zakończyła się ceną wyższą od wywoławczej o co najmniej <strong>${formatPercent(median(increases))}</strong>.</p>`,
    basis: 'Liczymy tylko wyniki, które znaleźliśmy w dokumentach urzędu. To nie jest prognoza.',
  };
}

const renderFact = ({ text, notice }) => `<li>${escapeHtml(text)} <a class="guide__note" href="#ogloszenia" aria-label="Źródło: ogłoszenie ${notice + 1}">[${notice + 1}]</a></li>`;

const factSection = ({ title, facts }, index) => ({
  id: `krok-${index + 1}`, title, html: `<ul>${facts.map(renderFact).join('')}</ul>`,
});

function renderNotices({ notices, checked_on: checkedOn }) {
  return `<h2 id="ogloszenia">Sprawdzone ogłoszenia</h2><ol class="guide__notices">${notices.map(({ url, date, title }) => `<li><a href="${escapeHtml(url)}" rel="nofollow noopener">${escapeHtml(title)}</a>, przetarg ${formatDate(date)}</li>`).join('')}</ol>
<p class="quiet">Przeczytaliśmy te ogłoszenia ${formatDate(checkedOn)}. Inne ogłoszenie tego samego urzędu może mieć inne warunki. Zawsze decyduje ogłoszenie, które dotyczy Twojej nieruchomości.</p>`;
}

export function cityGuidePage(cityModel, guide, { today }) {
  const { city, path: cityPath, offers } = cityModel;
  const path = cityGuidePath(city.id);
  const sections = [...guide.sections.map(factSection), statisticsSection(cityModel, today)].filter(Boolean);
  const title = `Jak kupić od miasta ${inCity(city)}`;
  const listLink = guide.list_url ? `<a class="button" href="${escapeHtml(guide.list_url)}" rel="noopener">Strona urzędu z przetargami</a>` : '';
  return {
    path,
    title: `${title}: wadium, miejsce przetargu, dokumenty | przetargimiejskie`,
    description: `Przetargi na mieszkania i działki ${inCity(city)} krok po kroku: wadium, termin wpłaty, miejsce, dokumenty i oględziny. Na podstawie ogłoszeń urzędu.`,
    current: 'jak-kupic',
    jsonLd: breadcrumbs([['Oferty', '/'], [city.label, cityPath], [title, path]]),
    mainHtml: `${renderBand({ title, crumbs: [GUIDE_CRUMBS[0], { href: cityPath, label: city.label }, { label: 'Jak kupić' }], metaHtml: `Na podstawie ${guide.notices.length} ogłoszeń urzędu. Sprawdzono ${formatDate(guide.checked_on)}.` })}
${renderGuideBody(sections, `<section class="guide__sources"><p class="button-row"><a class="button button--primary" href="${cityPath}">${offers.length ? `Zobacz ${offersText(offers.length)}` : 'Zobacz wyniki'}: ${escapeHtml(city.label)}</a>${listLink}</p>
${renderNotices(guide)}
${renderOtherGuides('')}</section>`)}`,
  };
}

const compareLabels = new Intl.Collator('pl').compare;

export function guideFragments(cityModels, cityGuides) {
  const withGuide = cityModels.filter(({ city }) => cityGuides.has(city.id))
    .sort((first, second) => compareLabels(first.city.label, second.city.label));
  const cities = withGuide.map(({ city, offers }) => renderGuideLink(cityGuidePath(city.id), city.label, offers.length ? offersText(offers.length) : 'teraz bez ofert')).join('');
  return {
    'general-guides': `<ul class="guide-cards">${GENERAL_GUIDES.map((guide) => `<li><a href="${generalGuidePath(guide)}">${escapeHtml(guide.title)}</a><span class="quiet">${escapeHtml(guide.summary)}</span></li>`).join('')}</ul>`,
    'city-guides': cities ? `<ul class="link-list">${cities}</ul>` : '<p class="quiet">Nie mamy jeszcze poradników dla miast.</p>',
  };
}
