import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { augmentActiveWithWadium } from '../src/cities/gliwice/augment-active.js';
import { urlCacheKey } from '../src/core/hash.js';

const DETAIL_URL = 'https://zgm-gliwice.pl/zwyciestwa-34-9a/';
const page = (deadline, viewing) => `<p>wniesienie do ${deadline} r. wadium</p><p>Termin udostępnienia lokalu ${viewing} r.</p>`;

async function withCache(record, run) {
  const cacheDir = await mkdtemp(join(tmpdir(), 'gliwice-dates-'));
  const path = join(cacheDir, `${urlCacheKey(DETAIL_URL)}.json`);
  if (record) await writeFile(path, JSON.stringify(record));
  try { await run(cacheDir, async () => JSON.parse(await readFile(path, 'utf8'))); }
  finally { await rm(cacheDir, { recursive: true }); }
}

test('a relisted flat gets the dates of its new auction, not of the cached one', async () => {
  const cached = { area_m2: 18.06, wadium_deadline: '2026-11-24', viewing_date: '2026-11-18' };
  await withCache(cached, async (cacheDir, stored) => {
    let requests = 0;
    const fetchPage = async () => { requests++; return page('19.01.2027', '12.01.2027'); };
    const listing = () => [{ detail_url: DETAIL_URL, auction_date: '2027-01-25' }];
    const active = listing();
    await augmentActiveWithWadium(active, { fetchPage, cacheDir });
    assert.equal(active[0].wadium_deadline, '2027-01-19');
    assert.equal(active[0].viewing_date, '2027-01-12');
    assert.equal((await stored()).area_m2, 18.06, 'old cache fields are kept');
    await augmentActiveWithWadium(listing(), { fetchPage, cacheDir });
    assert.equal(requests, 1, 'an unchanged auction is served from the cache');
  });
});

test('an outdated deadline is withheld when the page cannot be read or was not updated', async () => {
  const cached = { wadium_deadline: '2026-10-13', viewing_date: '2026-10-05' };
  const pages = [async () => { throw new Error('offline'); }, async () => page('13.10.2026', '05.10.2026')];
  for (const fetchPage of pages) {
    await withCache(cached, async (cacheDir) => {
      const active = [{ detail_url: DETAIL_URL, auction_date: '2027-01-25' }];
      await augmentActiveWithWadium(active, { fetchPage, cacheDir });
      assert.equal(active[0].wadium_deadline, null);
      assert.equal(active[0].viewing_date, null);
    });
  }
});
