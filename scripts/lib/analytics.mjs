import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escapeHtml } from './site-shell.mjs';

const TAGS = {
  umami: (id, host) => `<script defer src="${escapeHtml((host || 'https://cloud.umami.is').replace(/\/$/, ''))}/script.js" data-website-id="${escapeHtml(id)}"></script>`,
  plausible: (id) => `<script defer data-domain="${escapeHtml(id)}" src="https://plausible.io/js/script.js"></script>`,
  cloudflare: (token) => `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${escapeHtml(token)}"}'></script>`,
};
const EXISTING_TAG = /data-website-id=|plausible\.io\/js\/|data-cf-beacon/;

const htmlFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = join(directory, entry.name);
  if (entry.isDirectory()) return htmlFiles(path);
  return entry.name.endsWith('.html') ? [path] : [];
});

export function injectAnalytics(outDir, { provider = 'cloudflare', id = '', host, log }) {
  if (!id) return log('NOTE: no ANALYTICS_ID set, pages built without analytics.');
  if (!TAGS[provider]) return log(`WARNING: unknown ANALYTICS_PROVIDER "${provider}", analytics skipped (expected: ${Object.keys(TAGS).join(' | ')})`);
  const tag = TAGS[provider](id, host);
  let changedCount = 0;
  for (const file of htmlFiles(outDir)) {
    const html = readFileSync(file, 'utf8');
    if (EXISTING_TAG.test(html)) continue;
    if (!html.includes('</head>')) {
      log(`WARNING: no </head>, analytics skipped: ${file}`);
      continue;
    }
    writeFileSync(file, html.replace('</head>', () => `${tag}\n</head>`));
    changedCount += 1;
  }
  return log(`injected ${provider} analytics into ${changedCount} page(s)`);
}
