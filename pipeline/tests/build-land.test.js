import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLand, landKey, mergePartialLand, reconcileLandHistory, splitParcels } from '../src/core/build-land.js';

const historyPlot = (key, date, outcome = 'active') => ({ key, listings: [{ date, outcome }] });

test('past announcements and terminal results fold identically in either source order', () => {
  const announcement = { dzialka_nr: '271', auction_date: '2020-04-23', starting_price_pln: 760000, source_url: 'announcement.html' };
  for (const outcome of ['sold', 'unsold', 'no_winner']) {
    const result = { ...announcement, outcome, final_price_pln: outcome === 'sold' ? 768000 : null, source_pdf: 'result.pdf', source_url: undefined };
    for (const rows of [[announcement, result], [result, announcement]]) {
      const [plot] = buildLand(rows, 'busko-zdroj').plots;
      assert.equal(plot.listings.length, 1);
      assert.equal(plot.listings[0].outcome, outcome);
      assert.equal(plot.listings[0].source_url, 'result.pdf');
      assert.equal(plot.listings[0].final_price_pln ?? null, result.final_price_pln);
    }
  }
});

test('a complete current board retains older plots and auction attempts by default', () => {
  const previous = [historyPlot('old', '2026-01-01', 'sold'), historyPlot('same', '2026-02-01', 'unsold')];
  const current = [historyPlot('same', '2026-11-01'), historyPlot('new', '2026-12-01')];
  const { plots, preserveFile } = reconcileLandHistory(previous, current);
  assert.equal(preserveFile, false);
  assert.equal(plots.length, 3);
  assert.deepEqual(plots.find(p => p.key === 'same').listings.map(l => l.date), ['2026-02-01', '2026-11-01']);
  assert.equal(plots.find(p => p.key === 'old').listings[0].outcome, 'sold');
  assert.equal(previous[1].listings.length, 1);
});

test('explicit fresh rebuild replaces complete input but partial input retains history', () => {
  const previous = [historyPlot('old', '2026-01-01', 'sold')];
  const current = [historyPlot('new', '2026-12-01')];
  assert.equal(reconcileLandHistory(previous, current, { mergeHistory: false }).plots.length, 1);
  assert.equal(reconcileLandHistory(previous, current, { mergeHistory: false, complete: false }).plots.length, 2);
  assert.equal(reconcileLandHistory(previous, [], { mergeHistory: false }).preserveFile, true);
});

test('empty evidence archives retained active events without inventing results or changing inputs', () => {
  const previous = [historyPlot('future', '2026-12-01'), historyPlot('sold', '2026-01-01', 'sold')];
  assert.equal(reconcileLandHistory(previous, []).preserveFile, true);
  const result = reconcileLandHistory(previous, [], { verifiedEmpty: true });
  assert.equal(result.preserveFile, false);
  assert.equal(result.plots.find(p => p.key === 'future').listings[0].outcome, 'archived');
  assert.equal(result.plots.find(p => p.key === 'sold').listings[0].outcome, 'sold');
  assert.equal(previous[0].listings[0].outcome, 'active');
  assert.equal(result.plots[0].listings[0].date, '2026-12-01');
});

test('retained past announcements age without downgrading outcomes or future dates', () => {
  const previous = [historyPlot('past', '2026-01-01'), historyPlot('future', '2026-12-01'), historyPlot('unsold', '2026-01-02', 'unsold')];
  const result = reconcileLandHistory(previous, [], { today: '2026-10-19' });
  assert.equal(result.preserveFile, false);
  assert.equal(result.plots.find(p => p.key === 'past').listings[0].outcome, 'archived');
  assert.equal(result.plots.find(p => p.key === 'future').listings[0].outcome, 'active');
  assert.equal(result.plots.find(p => p.key === 'unsold').listings[0].outcome, 'unsold');
});

test('landKey prefers parcel, then obręb-qualified parcel, then address', () => {
  assert.equal(landKey({ dzialka_nr: '233/1' }), 'dz|233/1');
  assert.equal(landKey({ dzialka_nr: '233/1', obreb: 'Śródmieście' }), 'dz|śródmieście|233/1');
  assert.equal(landKey({ address: { key: 'solskiego|10|' } }), 'addr|solskiego|10|');
  assert.equal(landKey({ street: 'Solskiego', street_norm: 'solskiego', building: '10' }), 'addr|solskiego|10|');
  assert.equal(landKey({ address_raw: 'ul. Bukowa dz. 5' }), 'addr|ul. bukowa dz. 5');
  assert.equal(landKey({}), null);
});

test('one plot per parcel; two rounds fold into one entry with 2 listings', () => {
  const { plots } = buildLand([
    { dzialka_nr: '1963/59', obreb: 'Brzezinka', area_m2: 514, starting_price_pln: 100000, auction_date: '2025-09-01', round: 1, outcome: 'archived' },
    { dzialka_nr: '1963/59', obreb: 'Brzezinka', area_m2: 514, starting_price_pln: 90000, auction_date: '2026-01-15', round: 4, outcome: 'active' },
  ], 'myslowice');
  assert.equal(plots.length, 1);
  const p = plots[0];
  assert.equal(p.key, 'dz|brzezinka|1963/59');
  assert.equal(p.kind, 'grunt');
  assert.equal(p.city, 'myslowice');
  assert.equal(p.area_m2, 514);
  assert.equal(p.listings.length, 2);
  assert.deepEqual(p.listings.map((l) => l.round), [1, 4]);
  assert.equal(p.listings[0].outcome, 'archived');
});

test('distinct parcels stay separate; latest-date plot sorts first', () => {
  const { plots } = buildLand([
    { dzialka_nr: '10/1', auction_date: '2025-01-01', starting_price_pln: 1 },
    { dzialka_nr: '20/2', auction_date: '2026-06-01', starting_price_pln: 2 },
  ], 'bielsko');
  assert.equal(plots.length, 2);
  assert.equal(plots[0].dzialka_nr, '20/2');
});

test('plot area takes the largest seen; missing round derives from order', () => {
  const { plots } = buildLand([
    { dzialka_nr: '5/5', area_m2: 600, auction_date: '2025-03-01', starting_price_pln: 1 },
    { dzialka_nr: '5/5', area_m2: 650, auction_date: '2025-08-01', starting_price_pln: 1 },
  ], 'gliwice');
  assert.equal(plots[0].area_m2, 650);
  assert.deepEqual(plots[0].listings.map((l) => l.round), [1, 2]);
});

test('address-fallback keying when no parcel number is present', () => {
  const { plots } = buildLand([
    { street: 'Bukowa', street_norm: 'bukowa', building: '7', area_m2: 800, starting_price_pln: 670000, auction_date: '2026-05-01' },
  ], 'bielsko');
  assert.equal(plots.length, 1);
  assert.equal(plots[0].key, 'addr|bukowa|7|');
  assert.equal(plots[0].area_m2, 800);
});

test('empty input → empty plots', () => {
  assert.deepEqual(buildLand([], 'x'), { plots: [] });
  assert.deepEqual(buildLand(null, 'x'), { plots: [] });
});

test('buildLand attaches a geoportal_url to each plot', () => {
  const { plots } = buildLand([{ dzialka_nr: '5/5', obreb: 'X', auction_date: '2026-09-01', starting_price_pln: 1 }], 'demo', { label: 'Demo' });
  assert.ok(plots[0].geoportal_url, 'geoportal_url set');
});

test('splitParcels: distinct parcels, deduped, with separators', () => {
  assert.deepEqual(splitParcels('263/2, 263/6').map((p) => p.nr), ['263/2', '263/6']);
  assert.deepEqual(splitParcels('5/1; 5/2, 5/1').map((p) => p.nr), ['5/1', '5/2']);
  assert.deepEqual(splitParcels('389').map((p) => p.nr), ['389']);
  assert.deepEqual(splitParcels(null), []);
});

test('buildLand attaches a per-parcel `parcels` list for multi-parcel plots', () => {
  const { plots } = buildLand([{ dzialka_nr: '263/2, 263/6', obreb: 'Bojków', area_m2: 1626, auction_date: '2026-07-14', starting_price_pln: 543060 }], 'gliwice', { label: 'Gliwice' });
  assert.deepEqual(plots[0].parcels.map((p) => p.nr), ['263/2', '263/6']);
});

for (const today of ['2026-09-10', '2026-09-11', '2026-09-24']) {
  test(`mergePartialLand retains results and unseen history on ${today}`, (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(`${today}T12:00:00Z`) });
    const previous = buildLand([
      { dzialka_nr: '1/1', auction_date: '2025-01-10', outcome: 'unsold', starting_price_pln: 100 },
      { dzialka_nr: '1/1', auction_date: '2026-09-10', outcome: 'sold', starting_price_pln: 90 },
      { dzialka_nr: '2/2', auction_date: '2024-04-20', outcome: 'archived', starting_price_pln: 50 },
    ], 'demo').plots;
    const current = buildLand([
      { dzialka_nr: '1/1', auction_date: '2026-09-10', outcome: 'active', starting_price_pln: 85, source_url: 'https://fallback.test/1.pdf' },
      { dzialka_nr: '3/3', auction_date: '2026-10-01', outcome: 'active', starting_price_pln: 200 },
    ], 'demo').plots;

    const merged = mergePartialLand(previous, current);
    assert.deepEqual(new Set(merged.map((plot) => plot.key)), new Set(['dz|1/1', 'dz|2/2', 'dz|3/3']));
    const first = merged.find((plot) => plot.key === 'dz|1/1');
    assert.equal(first.listings.length, 2, 'same-date fallback row is folded into existing history');
    assert.equal(first.listings[1].starting_price_pln, 85, 'newly parsed fields win');
    assert.equal(first.listings[1].source_url, 'https://fallback.test/1.pdf');
    assert.equal(first.listings[1].outcome, 'sold', 'an announcement cannot overwrite a resolved result');
  });
}

test('mergePartialLand preserves resolved outcomes but accepts newly published results', () => {
  const plot = (outcome) => [{ key: 'dz|1/1', listings: [{ date: '2026-09-10', outcome }] }];
  for (const resolved of ['sold', 'unsold', 'cancelled']) {
    for (const announcement of ['active', 'archived']) {
      const previous = plot(resolved);
      assert.equal(mergePartialLand(previous, plot(announcement))[0].listings[0].outcome, resolved);
      assert.equal(previous[0].listings[0].outcome, resolved, 'previous data is not mutated');
      assert.equal(mergePartialLand(plot(announcement), plot(resolved))[0].listings[0].outcome, resolved);
    }
  }
  assert.equal(mergePartialLand(plot('unsold'), plot('sold'))[0].listings[0].outcome, 'sold');
});

const undatedNotice = {
  date: null, round: 1, starting_price_pln: 760000, outcome: 'active', detail_url: 'https://bip.example/notice-1',
};
const plotWith = (...listings) => [{ key: 'dz|1', listings }];

test('mergePartialLand adds an undated notice only once', () => {
  let plots = plotWith(undatedNotice);
  for (let refresh = 0; refresh < 3; refresh++) plots = mergePartialLand(plots, plotWith(undatedNotice));
  assert.deepEqual(plots[0].listings, [undatedNotice]);
});

test('mergePartialLand removes stored copies from plots that the source no longer lists', () => {
  const dated = { ...undatedNotice, date: '2022-06-28', outcome: 'unsold' };
  const stored = plotWith(undatedNotice, dated, undatedNotice, dated);
  assert.deepEqual(mergePartialLand(stored, [])[0].listings, [undatedNotice, dated]);
});

test('mergePartialLand keeps undated notices that differ in document, round or price', () => {
  const variants = [
    undatedNotice,
    { ...undatedNotice, detail_url: 'https://bip.example/notice-2' },
    { ...undatedNotice, round: 2 },
    { ...undatedNotice, starting_price_pln: 700000 },
  ];
  assert.equal(mergePartialLand(plotWith(...variants), plotWith(...variants))[0].listings.length, 4);
});

test('mergePartialLand keeps the known outcome of a repeated undated notice', () => {
  for (const outcome of ['archived', 'unsold', 'sold']) {
    const resolved = { ...undatedNotice, outcome };
    assert.deepEqual(mergePartialLand(plotWith(resolved), plotWith(undatedNotice))[0].listings, [resolved]);
    assert.deepEqual(mergePartialLand(plotWith(undatedNotice), plotWith(resolved))[0].listings, [resolved]);
  }
});

const undatedListing = (overrides = {}) => ({
  date: null, round: 1, starting_price_pln: 90000, outcome: 'unsold', source_url: 'https://example.test/result.pdf', ...overrides,
});

test('mergePartialLand does not repeat an unchanged undated listing on every refresh', () => {
  const once = mergePartialLand([], plotWith(undatedListing()));
  const twice = mergePartialLand(once, plotWith(undatedListing()));
  assert.deepEqual(twice[0].listings, [undatedListing()]);
  const repeated = plotWith(undatedListing(), undatedListing(), undatedListing({ round: 2 }));
  assert.equal(mergePartialLand(repeated, [])[0].listings.length, 2);
});

test('mergePartialLand replaces an undated or wrongly dated reading of the same document', () => {
  const sold = { outcome: 'sold', final_price_pln: 91000 };
  const current = plotWith(undatedListing({ date: '2026-07-22', ...sold }));
  assert.deepEqual(mergePartialLand(plotWith(undatedListing(sold)), current)[0].listings, current[0].listings);
  const rescheduled = plotWith(undatedListing({ date: '2027-01-13', outcome: 'active' }));
  const misdated = plotWith(undatedListing({ date: '2027-01-07', outcome: 'active' }));
  assert.deepEqual(mergePartialLand(misdated, rescheduled)[0].listings, rescheduled[0].listings);
});

test('mergePartialLand keeps undated history from other documents, prices or sales', () => {
  const current = plotWith(undatedListing({ date: '2026-07-22' }));
  for (const kept of [
    { source_url: 'https://example.test/other.pdf' },
    { starting_price_pln: 80000 },
    { outcome: 'sold', final_price_pln: 91000 },
    { date: '2025-07-22', outcome: 'archived' },
  ]) assert.equal(mergePartialLand(plotWith(undatedListing(kept)), current)[0].listings.length, 2);
});

test('mergePartialLand replaces an unpriced row once the same document is read with a price', () => {
  const unpriced = { date: '2026-11-27', starting_price_pln: null };
  const current = [{ key: 'dz|x|2', dzialka_nr: '2', listings: [undatedListing({ date: '2026-11-27' })] }];
  assert.deepEqual(mergePartialLand(plotWith(undatedListing(unpriced)), current).map((plot) => plot.key), ['dz|x|2']);
  for (const kept of [{ outcome: 'sold', final_price_pln: 91000 }, { date: '2026-10-09' }, { source_url: 'https://example.test/board' }]) {
    const sameSource = [{ ...current[0], listings: [{ ...current[0].listings[0], source_url: kept.source_url ?? current[0].listings[0].source_url }] }];
    assert.equal(mergePartialLand(plotWith(undatedListing({ ...unpriced, ...kept })), sameSource).length, 2);
  }
});
