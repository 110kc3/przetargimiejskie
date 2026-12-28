import { offersText, renderFilterBar, renderOfferRowTemplate, renderOfferTimetable, renderResultMessages } from './offer-html.mjs';
import { formatCount, formatDate, warsawDate } from './polish-format.mjs';
import { escapeHtml, renderBand } from './site-shell.mjs';

export const HOME_TITLE = 'Miejskie mieszkania i działki na przetargu';

const NO_SCRIPT_NOTICE = '<noscript><p class="notice">Filtry wymagają JavaScriptu. Pełna lista jest poniżej. <a href="/miasta/">Zobacz oferty według miast</a>.</p></noscript>';

function renderNoOffers(checkedOn) {
  return `<div class="page page-section stack"><p class="notice notice--danger">Nie mamy teraz ofert z potwierdzonym terminem. Ostatnie sprawdzenie źródeł: ${checkedOn}.</p><p><a class="button" href="/miasta/">Zobacz miasta</a> <a class="button" href="/archiwum/">Zobacz archiwum</a></p></div>`;
}

const quietCitiesOf = (cityModels) => cityModels.filter(({ offers }) => !offers.length)
  .map(({ path, city }) => ({ path, label: city.label }));

function renderFinder(feed, today, cityModels) {
  return `<div class="page"><div class="finder" data-generated-at="${escapeHtml(feed.generated_at)}">
${renderFilterBar(feed.offers, quietCitiesOf(cityModels))}
<div>
${NO_SCRIPT_NOTICE}
${renderResultMessages()}
${renderOfferTimetable(feed.offers, { today })}
</div>
</div></div>`;
}

export function homeFragments(feed, today, cityModels = []) {
  const { offers } = feed;
  const checkedOn = formatDate(warsawDate(new Date(feed.generated_at)));
  const cityCount = new Set(offers.map((offer) => offer.city)).size;
  const summary = offers.length ? `${offersText(offers.length)} · ${formatCount(cityCount, 'miasto', 'miasta', 'miast')} · ` : '';
  return {
    'home-band': renderBand({ title: HOME_TITLE, metaHtml: `${summary}sprawdzono ${checkedOn}. Nie obejmujemy całej Polski.` }),
    'home-offers': offers.length ? renderFinder(feed, today, cityModels) : renderNoOffers(checkedOn),
    'offer-row-template': renderOfferRowTemplate(),
  };
}
