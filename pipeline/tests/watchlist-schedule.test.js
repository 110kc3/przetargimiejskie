import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const extension = new URL('../../extension/', import.meta.url);
const HOUR = 3600_000;
const ALARM = 'zgm-watchlist-check';

function startWorker({ storage = {}, alarms = {}, countChecks = true } = {}) {
  const handlers = {};
  const createdAlarms = [];
  const event = (name) => ({ addListener: (handler) => { handlers[name] = handler; } });
  const chrome = {
    storage: {
      local: {
        async get(key) {
          if (key === null) return structuredClone(storage);
          const names = Array.isArray(key) ? key : [key];
          return structuredClone(Object.fromEntries(names.filter((name) => name in storage).map((name) => [name, storage[name]])));
        },
        async set(values) { Object.assign(storage, structuredClone(values)); },
        async remove(keys) { for (const key of [keys].flat()) delete storage[key]; },
      },
      onChanged: event('changed'),
    },
    runtime: { onInstalled: event('installed'), onStartup: event('startup'), onMessage: event('message') },
    alarms: {
      onAlarm: event('alarm'),
      async get(name) { return alarms[name]; },
      async create(name, options) { alarms[name] = options; createdAlarms.push(options); },
    },
    notifications: { onClicked: event('clicked'), create() {}, clear() {} },
    tabs: { create() {} },
  };
  const context = vm.createContext({
    chrome, URL, AbortSignal, TextEncoder, structuredClone, setTimeout, clearTimeout,
    console: { warn() {} }, fetch: async () => { throw new Error('offline'); },
  });
  const load = (name) => vm.runInContext(readFileSync(new URL(name, extension), 'utf8'), context);
  context.importScripts = (...names) => names.forEach(load);
  load('background.js');
  if (countChecks) vm.runInContext('globalThis.checks = 0; checkWatchlist = async () => { checks++; };', context);
  return { handlers, storage, createdAlarms, checks: () => vm.runInContext('checks', context), run: (code) => vm.runInContext(code, context) };
}

test('a browser start does not reset an alarm that already counts down', async () => {
  const worker = startWorker({
    storage: { 'watchlist:last_check_at': Date.now() - HOUR },
    alarms: { [ALARM]: { periodInMinutes: 240 } },
  });
  await worker.handlers.startup();
  await worker.handlers.installed();
  assert.equal(worker.createdAlarms.length, 0);
  assert.equal(worker.checks(), 0);
});

test('a browser start runs the check when the last one is older than four hours', async () => {
  const worker = startWorker({
    storage: { 'watchlist:last_check_at': Date.now() - 5 * HOUR },
    alarms: { [ALARM]: { periodInMinutes: 240 } },
  });
  await worker.handlers.startup();
  assert.equal(worker.checks(), 1);
});

test('an update from a version without a stored check time runs the check at once', async () => {
  const worker = startWorker();
  await worker.handlers.installed();
  assert.equal(worker.checks(), 1);
  assert.equal(worker.createdAlarms.length, 1);
});

test('a lost alarm is created again for the remaining time', async () => {
  const worker = startWorker({ storage: { 'watchlist:last_check_at': Date.now() - 3 * HOUR } });
  await worker.handlers.startup();
  const [alarm] = worker.createdAlarms;
  assert.ok(alarm.delayInMinutes > 59 && alarm.delayInMinutes <= 60);
  assert.equal(alarm.periodInMinutes, 240);
});

test('an offline check does not count as done', async () => {
  const worker = startWorker({
    countChecks: false,
    storage: { watchlist: { 'gliwice|test|1|2': { city: 'gliwice' } }, 'watchlist:migrated_v2': true },
  });
  await worker.handlers.startup();
  assert.equal(worker.storage['watchlist:last_check_at'], undefined);
  assert.ok(worker.storage.watchlist['gliwice|test|1|2']);
});

test('a star on a retired office key follows only the flat from its own notice', async () => {
  const worker = startWorker({ storage: { watchlist: { 'kk|judyma|4|': { city: 'kk', detail_url: 'https://source.example.test/b' } } } });
  await worker.run(`ZGM_WATCH.migrateAliases(['a', 'b'].map((id) => ({
    key: 'kk|' + id + '|1|', legacy_keys: ['kk|judyma|4|'], street: id, building: '1', apt: null, city: 'kk',
    listings: [{ detail_url: 'https://source.example.test/' + id }] })))`);
  assert.deepEqual(Object.keys(worker.storage.watchlist), ['kk|b|1|']);
});

function workerWithWatchedAuction(listing) {
  const worker = startWorker({ countChecks: false });
  worker.run(`globalThis.property = ${JSON.stringify({ key: 'demo|polna|1|2', city: 'demo', listings: [listing] })};
    globalThis.notified = [];
    notifyNewListing = async (key, entry, auction) => { notified.push(auction); };
    getOrFetch = async () => ({ properties: { properties: [property] }, active: { listings: [] }, meta: { unavailable_cities: [] } });`);
  return {
    star: () => worker.run("ZGM_WATCH.watch(property.key, { addr: 'Polna 1/2', city: 'demo', current_auction: ZGM_WATCH.currentAuction(property) })"),
    check: () => worker.run('checkWatchlist()'),
    change: (values) => worker.run(`Object.assign(property.listings[0], ${JSON.stringify(values)})`),
    notifications: () => JSON.parse(worker.run('JSON.stringify(notified)')),
  };
}

test('the auction that is open when the user adds the star is not reported as new', async () => {
  for (const listing of [
    { outcome: 'active', date: '2999-01-10', starting_price_pln: 100000 },
    { outcome: 'active', date: '2999-01-10' },
  ]) {
    const worker = workerWithWatchedAuction(listing);
    await worker.star();
    await worker.check();
    assert.deepEqual(worker.notifications(), []);
    worker.change({ date: '2999-03-10', starting_price_pln: 80000 });
    await worker.check();
    await worker.check();
    assert.deepEqual(worker.notifications(), [{ auction_date: '2999-03-10', starting_price_pln: 80000 }]);
  }
});

test('the first auction after a star on a closed property is reported', async () => {
  const worker = workerWithWatchedAuction({ outcome: 'unsold', date: '2026-01-10', starting_price_pln: 100000 });
  await worker.star();
  worker.change({ outcome: 'active', date: '2999-01-10' });
  await worker.check();
  assert.equal(worker.notifications().length, 1);
});
