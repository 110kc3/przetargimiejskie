import test from 'node:test';
import assert from 'node:assert/strict';
import { crawlAll } from '../src/cities/swidnica/crawl.js';
import { parseResultDoc } from '../src/cities/swidnica/parse.js';

const FLAT_TITLE = 'I przetarg ustny nieograniczony P-88/XII/26 na sprzedaż wolnego lokalu mieszkalnego nr 7 przy ulicy Ofiar Oświęcimskich 13A w Świdnicy wraz ze sprzedażą ułamkowych części gruntu.';
const LEASE_TITLE = 'Prezydent Miasta Świdnicy informuje o wywieszeniu wykazu nieruchomości gruntowych przeznaczonych do wydzierżawienia w trybie bezprzetargowym';
const FLAT_LINK = 'swidnica,a,131875,i-przetarg-ustny-nieograniczony-p-88xii26-na-sprzedaz-wolnego-lokalu-mieszkalnego-nr-7-przy-ulicy-of.html';
const RESULT_HTML = `<p>Prezydent Miasta Świdnicy podaje do publicznej wiadomości informację o wyniku I przetargu ustnego nieograniczonego nr P-88/XII/26
 na sprzedaż wolnego lokalu mieszkalnego nr 7 przy ulicy Ofiar Oświęcimskich nr 13A w Świdnicy.</p>
 <p>Wolny lokal mieszkalny nr 7 o łącznej powierzchni użytkowej 33,40 m&sup2;. Przetarg odbył się dnia 14-12-2026 r.</p>
 <p>Cena wywoławcza do przetargu wynosi - 125 000,00 zł. Wadium w kwocie 13 000,00 zł wpłaciło 0 osób.
 Najwyższa cena osiągnięta w przetargu: …---…zł. Osoba ustalona jako nabywca nieruchomości: …----…..</p>`;

const board = (articles, { menuId = '11962', total = articles.length } = {}) => JSON.stringify({
  total, menuPath: [{ id: menuId }],
  articles: articles.map(({ id, title, published = '2026-12-14 11:00:00' }) => ({
    id, columnFields: [{ fieldId: 42, value: title }, { fieldId: 46, value: published }],
  })),
});

function source({ current = board([]), archived = board([{ id: '131198', title: LEASE_TITLE }]), content = RESULT_HTML } = {}) {
  return async (url) => {
    if (url.includes('archived=0')) return current;
    if (url.includes('archived=1')) return archived;
    return JSON.stringify({ link: FLAT_LINK, content });
  };
}

test('a result that replaces its own announcement at the same address is still read', async () => {
  const { resultRefs } = await crawlAll({ fetchText: source({ current: board([{ id: '131875', title: FLAT_TITLE }]) }) });
  assert.equal(resultRefs.length, 1);
  assert.equal(resultRefs[0].pdf_url, `https://bip.swidnica.nv.pl/${FLAT_LINK}`);
  const [record] = parseResultDoc(resultRefs[0].text, null, resultRefs[0].pdf_url);
  assert.equal(record.address.key, 'ofiar oswiecimskich|13A|7');
  assert.equal(record.outcome, 'unsold');
  assert.equal(record.auction_date, '2026-12-14');
  assert.equal(record.starting_price_pln, 125000);
});

test('a complete board without sale notices is a verified empty source', async () => {
  const result = await crawlAll({ fetchText: source() });
  assert.deepEqual(result.listings, []);
  assert.equal(result.valid_empty, true);
});

test('failures, a different board, missing items and unread sales withhold the empty proof', async () => {
  const flat = [{ id: '131875', title: FLAT_TITLE }];
  const sources = [
    async () => { throw new Error('timeout'); },
    async () => '{}',
    source({ current: board([], { menuId: '1' }) }),
    source({ current: board([], { total: 3 }) }),
    source({ current: board(flat), content: '<p>krótka treść</p>' }),
    source({ current: board(flat), content: `<p>${'Treść bez ceny. '.repeat(20)}</p>` }),
    source({ current: board([{ id: '5', title: 'Przetarg na sprzedaż mienia' }]) }),
  ];
  for (const fetchText of sources) {
    assert.equal((await crawlAll({ fetchText })).valid_empty, false);
  }
});
