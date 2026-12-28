const find = (selector, root) => root.querySelector(selector);
const findAll = (selector, root) => [...root.querySelectorAll(selector)];

export const foldPolish = (text) => text.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const matchesQuery = (label, query) => ` ${foldPolish(label)}`.includes(` ${query}`);
const labelOf = (input) => input.closest('[data-place-option]').dataset.placeOption;
const isRegion = (input) => input.value.startsWith('woj-');

export const readCheckedPlaces = (inputs) => inputs.filter((input) => input.checked).map(({ value }) => value);

export function keepRegionOrCities(changed) {
  if (!changed.checked) return;
  for (const input of findAll('input', changed.closest('[data-place-group]'))) {
    if (isRegion(input) !== isRegion(changed)) input.checked = false;
  }
}

function placeSummary(chosen) {
  if (!chosen.length) return 'Cała Polska';
  const [first, ...others] = chosen.map(labelOf);
  return others.length ? `${first} +${others.length}` : first;
}

function createChip(input, onRemove) {
  const label = labelOf(input);
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'place-chip';
  chip.textContent = label;
  chip.setAttribute('aria-label', `Usuń miejsce: ${label}`);
  chip.addEventListener('click', () => {
    onRemove(input.value);
    input.focus({ preventScroll: true });
  });
  return chip;
}

export function showPlaces(form, { inputs, counts, onRemove }) {
  const chosen = inputs.filter((input) => input.checked);
  find('[data-place-summary]', form).textContent = placeSummary(chosen);
  find('[data-place-chips]', form).replaceChildren(...chosen.map((input) => createChip(input, onRemove)));
  for (const input of inputs) {
    const count = counts.get(input.value) ?? 0;
    const option = input.closest('[data-place-option]');
    find('.check__count', option).textContent = count;
    option.classList.toggle('place-check--empty', count === 0 && !input.checked);
  }
}

function filterGroup(group, query) {
  const options = findAll('[data-place-option]', group);
  const region = options.find((option) => option.classList.contains('place-check--region'));
  const showsWholeGroup = !query || (region && matchesQuery(region.dataset.placeOption, query));
  for (const option of options) option.hidden = !showsWholeGroup && !matchesQuery(option.dataset.placeOption, query);
  group.hidden = options.every((option) => option.hidden);
}

function filterPlaces(form, text) {
  const query = foldPolish(text);
  for (const group of findAll('[data-place-group]', form)) filterGroup(group, query);
  const quietCities = findAll('[data-quiet-city]', form);
  for (const item of quietCities) item.hidden = !query || !matchesQuery(item.dataset.quietCity, query);
  const hasResult = findAll('[data-place-group]:not([hidden]), [data-quiet-city]:not([hidden])', form).length > 0;
  find('[data-place-missing]', form).hidden = hasResult;
}

function bestResult(form, query) {
  const results = findAll('[data-place-option]:not([hidden]) input:not(:checked)', form)
    .filter((input) => matchesQuery(labelOf(input), query));
  return results.find((input) => foldPolish(labelOf(input)) === query)
    ?? results.find((input) => !isRegion(input)) ?? results[0];
}

export function connectPlaceSearch(form) {
  const search = find('[data-place-search]', form);
  const clear = () => {
    search.value = '';
    filterPlaces(form, '');
  };
  search.addEventListener('input', () => {
    filterPlaces(form, search.value);
    find('[data-place-list]', form).scrollTop = 0;
  });
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !search.value.trim()) return;
    event.preventDefault();
    const firstResult = bestResult(form, foldPolish(search.value));
    if (!firstResult) return;
    clear();
    firstResult.click();
  });
  return { clear };
}
