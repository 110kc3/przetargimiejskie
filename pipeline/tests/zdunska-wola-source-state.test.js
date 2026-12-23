import test from 'node:test';
import assert from 'node:assert/strict';
import { crawlAll } from '../src/cities/zdunska-wola/crawl.js';

const LAND = {
  id: '13283', slug: 'zdunska-wola-ul-grzybowa-nr-28', adres: 'Zduńska Wola, ul. Grzybowa nr 28',
  na: 'Drugi przetarg ustny nieograniczony na sprzedaż prawa własności nw. nieruchomości niezabudowanej - ul. Grzybowa nr 28',
  rodzaj: 'Nieruchomość niezabudowana', cena: '215 000,00 zł', data: '26 .01 .2027  godz. 08:00',
};
const BUILDING = {
  id: '13163', slug: 'zdunska-wola-ul-sportowa-1', adres: 'Zduńska Wola, ul. Sportowa 1',
  na: 'Pierwszy przetarg ustny nieograniczony na sprzedaż nieruchomości zabudowanej - ul. Sportowa 1',
  rodzaj: 'Nieruchomość zabudowana', cena: '225 000,00 zł', data: '28 .10 .2027  godz. 09:00',
};

const article = (notice) => `<artykul>
  <url>https://bip.zdunskawola.pl/przetarg-nieruchomosci/${notice.id}/${notice.slug}</url>
  <adres-nieruchomosci>${notice.adres}</adres-nieruchomosci>
  <przetarg-na>${notice.na}</przetarg-na>
  <rodzaj-nieruchomosci>${notice.rodzaj}</rodzaj-nieruchomosci>
  <cena-wywolawcza>${notice.cena}</cena-wywolawcza>
  <data-przetargu>${notice.data}</data-przetargu>
  <tresc>${notice.tresc || ''}</tresc>
</artykul>`;

const board = (notices, { pages = 1, count = notices.length } = {}) => `<bip.zdunskawola.pl><przetargi-nieruchomosci>
  <strona>1</strona><ilosc-stron>${pages}</ilosc-stron><ilosc-rekordow>${count}</ilosc-rekordow>
  <artykuly>${notices.map(article).join('')}</artykuly></przetargi-nieruchomosci></bip.zdunskawola.pl>`;

function source(notices, boardXml = board(notices)) {
  return async (url) => {
    if (url.includes('/przetargi-nieruchomosci/')) return boardXml;
    const notice = notices.find(({ id }) => url.includes(`/xml/${id}/`));
    if (!notice) throw new Error('http 500');
    return article(notice);
  };
}

test('a completely read board with only land confirms that no building or flat is offered', async () => {
  const result = await crawlAll({ fetchText: source([LAND]) });
  assert.equal(result.land.length, 1);
  assert.deepEqual(result.listings, []);
  assert.equal(result.valid_empty, true);
  assert.equal(result.valid_empty_land, false);
});

test('an offered building is a listing and not an empty stream', async () => {
  const result = await crawlAll({ fetchText: source([LAND, BUILDING]) });
  assert.equal(result.listings.length, 1);
  assert.equal(result.valid_empty, false);
});

test('errors, changed layouts and truncated boards never confirm an empty stream', async () => {
  const sources = [
    async () => { throw new Error('timeout'); },
    async () => '<h1>Service unavailable</h1>',
    source([LAND], board([LAND], { count: 2 })),
    source([LAND], board([LAND], { pages: 2 })),
    source([LAND], board([LAND]).replace('<ilosc-stron>1</ilosc-stron>', '')),
    source([], board([LAND])),
    source([{ ...LAND, adres: '', na: 'Przetarg', rodzaj: 'Inna' }]),
    source([{ ...BUILDING, tresc: 'Budynek był przedmiotem dzierżawy.' }]),
  ];
  for (const fetchText of sources) {
    assert.equal((await crawlAll({ fetchText })).valid_empty, false);
  }
});
