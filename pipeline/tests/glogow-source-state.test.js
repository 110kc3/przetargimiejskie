import test from 'node:test';
import assert from 'node:assert/strict';
import { crawlAll } from '../src/cities/glogow/crawl.js';

const TODAY = '2026-12-23';
const RESULT = {
  slug: 'wynik-28-16', title: 'Informacja o wyniku przeprowadzonego pierwszego przetargu ustnego nieograniczonego na sprzedaż lokalu użytkowego położonego w Głogowie przy ul. Obrońców Pokoju 28/16.',
  publishedFrom: '2026-12-23T11:06:13+01:00', attachment: 'RES-1', text: 'Informacja o wyniku przetargu',
};
const PAST_FLAT = {
  slug: 'okrezna-5-4', title: 'PREZYDENT MIASTA GŁOGOWA ogłasza trzeci przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr 4 przy ulicy Okrężnej 5',
  publishedFrom: '2025-10-01T10:00:00+02:00', attachment: 'OLD-1', text: null,
};
const flatText = (date) => `PREZYDENT MIASTA GŁOGOWA ogłasza pierwszy przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr 19
 przy ulicy Sikorskiego 6 w Głogowie o powierzchni użytkowej 48,20 m2. Cena wywoławcza wynosi 220 000,00 zł. Przetarg odbędzie się w dniu ${date}.`;
const NEW_FLAT = {
  slug: 'sikorskiego-6-19', title: 'PREZYDENT MIASTA GŁOGOWA ogłasza pierwszy przetarg ustny nieograniczony na sprzedaż lokalu mieszkalnego nr 19',
  publishedFrom: '2026-12-20T10:00:00+01:00', attachment: 'NEW-1', text: flatText('2 lutego 2027 r.'),
};
const RESULT_URL = 'https://glogow.bip.info.pl/api/fo/files/RES-1/download';

function crawl(items, { amount = items.length, list } = {}) {
  const fetchText = async (url) => {
    if (url.includes('/articles?')) {
      return list ?? JSON.stringify({
        meta: { pages: 1, amount },
        data: items.map(({ slug, title, publishedFrom }) => ({ attributes: { slug, title, publishedFrom } })),
      });
    }
    const item = items.find(({ slug }) => url.endsWith(`/${slug}`));
    const attachments = item.attachment ? [{ id: item.attachment, attributes: { extension: 'pdf' } }] : [];
    return JSON.stringify({ data: { attributes: { title: item.title, attachments } } });
  };
  const extractText = async (url) => {
    const { text } = items.find(({ attachment }) => url.includes(attachment));
    if (text === null) throw new Error('timeout');
    return text;
  };
  return crawlAll({ fetchText, extractText, knownUrls: new Set([RESULT_URL]), todayIso: TODAY });
}

test('a complete board with only results and year-old notices has no current flat', async () => {
  const result = await crawl([RESULT, PAST_FLAT]);
  assert.deepEqual(result.listings, []);
  assert.equal(result.valid_empty, true);
});

test('an upcoming flat is a listing and not an empty stream', async () => {
  const result = await crawl([RESULT, NEW_FLAT]);
  assert.equal(result.listings.length, 1);
  assert.equal(result.listings[0].auction_date, '2027-02-02');
  assert.equal(result.valid_empty, false);
});

test('a recent notice with a past auction keeps the empty proof', async () => {
  assert.equal((await crawl([{ ...NEW_FLAT, text: flatText('15 grudnia 2026 r.') }])).valid_empty, true);
});

test('a truncated board or an unread recent notice withholds the empty proof', async () => {
  const unread = [
    crawl([RESULT], { amount: 2 }),
    crawl([RESULT], { list: JSON.stringify({ data: [{ attributes: { slug: RESULT.slug, title: RESULT.title } }] }) }),
    crawl([{ ...NEW_FLAT, text: null }]),
    crawl([{ ...NEW_FLAT, attachment: null }]),
    crawl([{ ...NEW_FLAT, text: 'Załącznik graficzny' }]),
    crawl([{ ...NEW_FLAT, text: flatText('wkrótce') }]),
  ];
  for (const result of await Promise.all(unread)) assert.equal(result.valid_empty, false);
});
