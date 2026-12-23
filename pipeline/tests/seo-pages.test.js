import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/build-seo-pages.mjs', import.meta.url));
const siteRoot = fileURLToPath(new URL('../../site/', import.meta.url));
const save = (path, value) => writeFileSync(path, JSON.stringify(value));

function buildPages(properties) {
  const root = mkdtempSync(join(tmpdir(), 'seo-pages-'));
  try {
    mkdirSync(join(root, 'data', 'demo'), { recursive: true });
    const city = { id: 'demo', label: 'Demo', voivodeship: 'slaskie', authority: 'Demo', host: 'demo.test', archived_auctions: 20 };
    save(join(root, 'data', 'index.json'), { generated_at: '2026-12-23T00:00:00Z', cities: [city] });
    save(join(root, 'data', 'catalog.json'), { cities: [{ ...city, simc: '1', pipeline_id: 'demo', searchable: true, status: 'monitored' }] });
    save(join(root, 'data', 'demo', 'properties.json'), { properties });
    cpSync(siteRoot, join(root, 'out'), { recursive: true });
    cpSync(join(root, 'data'), join(root, 'out', 'data'), { recursive: true });
    execFileSync(process.execPath, [script, join(root, 'out')], { env: { ...process.env, SEO_ROOT: root }, stdio: 'pipe' });
    const read = (...parts) => readFileSync(join(root, 'out', 'demo', ...parts, 'index.html'), 'utf8');
    return { city: read(), share: read('polna-1-2'), whole: read('polna-1-3') };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('pages show no price per square metre for a share in a flat', () => {
  const listing = (extra) => ({ date: '2999-01-10', round: 1, kind: 'mieszkalny', outcome: 'active', starting_price_pln: 50000, area_m2: 50, ...extra });
  const property = (apt, extra) => ({ key: `polna|1|${apt}`, street: 'Polna', street_norm: 'polna', building: '1', apt, kind: 'mieszkalny', area_m2: 50, listings: [listing(extra)] });
  const pages = buildPages([property('2', { share: '24/100' }), property('3')]);
  const perSquareMetre = /1\s?000 zł\/m²/g;
  assert.equal((pages.city.match(perSquareMetre) || []).length, 1);
  assert.equal((pages.share.match(perSquareMetre) || []).length, 0);
  assert.equal((pages.whole.match(perSquareMetre) || []).length, 2);
});
