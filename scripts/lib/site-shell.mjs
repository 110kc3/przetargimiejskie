import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { stringifyJsonForHtml } from './safe-json.mjs';

export const SITE_ORIGIN = 'https://przetargimiejskie.pl';
export const EXTENSION_URL = 'https://chromewebstore.google.com/detail/przetargi-miejskie/jcbkaleamaoknicmilbjibgebmdloken';

const CONTACT_EMAIL = 'kontakt@przetargimiejskie.pl';
const REPOSITORY_URL = 'https://github.com/110kc3/przetargimiejskie';
const SHARE_IMAGE_URL = `${SITE_ORIGIN}/og-image.png`;
const PRELOADED_FONTS = ['barlow-condensed-latin-600-normal', 'barlow-latin-400-normal'];

const EARLY_PAGE_SCRIPT = "document.documentElement.classList.add('js');try{if(localStorage.getItem('motyw')==='jasny')document.documentElement.dataset.theme='light'}catch{}";

const MAIN_LINKS = [
  { id: 'oferty', href: '/', label: 'Oferty' },
  { id: 'zapisane', href: '/zapisane/', label: 'Zapisane' },
  { id: 'archiwum', href: '/archiwum/', label: 'Archiwum' },
  { id: 'jak-kupic', href: '/jak-kupic/', label: 'Jak kupić' },
];

const SECONDARY_LINKS = [
  { id: 'miasta', href: '/miasta/', label: 'Miasta' },
  { id: 'raporty', href: '/raporty/', label: 'Raporty' },
  { id: 'dla-samorzadow', href: '/dla-samorzadow/', label: 'Dla samorządów' },
  { id: 'alerty', href: '/alerty/', label: 'Alerty' },
  { id: 'prywatnosc', href: '/privacy/', label: 'Prywatność' },
];

const EXTERNAL_LINKS = [
  { href: EXTENSION_URL, label: 'Rozszerzenie do Chrome' },
  { href: REPOSITORY_URL, label: 'Kod źródłowy' },
];

export const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const keepUrl = (url) => url;

export function createAssetVersioner(outDir) {
  const versionedUrls = new Map();
  return (url) => {
    if (!versionedUrls.has(url)) versionedUrls.set(url, versionUrl(outDir, url));
    return versionedUrls.get(url);
  };
}

function versionUrl(outDir, url) {
  const filePath = join(outDir, url);
  if (!existsSync(filePath)) throw new Error(`missing site asset: ${url}`);
  if (url.endsWith('.js')) versionModuleImports(outDir, url);
  const hash = createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 10);
  return `${url}?v=${hash}`;
}

function versionModuleImports(outDir, url) {
  const filePath = join(outDir, url);
  const source = readFileSync(filePath, 'utf8');
  const versioned = source.replace(/(\bfrom\s*')\.\/([\w-]+\.js)(?:\?v=\w+)?'/g, (_, prefix, name) => {
    const importedUrl = versionUrl(outDir, posix.join(posix.dirname(url), name));
    return `${prefix}./${posix.basename(importedUrl)}'`;
  });
  if (versioned !== source) writeFileSync(filePath, versioned);
}

const versionAssetLinks = (html, assetUrl) => html.replace(
  /\b(href|src)="(\/assets\/[^"?#]+\.(?:css|js))"/g,
  (_, attribute, url) => `${attribute}="${assetUrl(url)}"`,
);

const renderFontPreload = (name) =>
  `<link rel="preload" href="/assets/fonts/${name}.woff2" as="font" type="font/woff2" crossorigin />`;

export function renderSharedHead({ assetUrl = keepUrl } = {}) {
  return `<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="color-scheme" content="dark light" />
<meta name="theme-color" content="#12110E" />
<script>${EARLY_PAGE_SCRIPT}</script>
${PRELOADED_FONTS.map(renderFontPreload).join('\n')}
<link rel="stylesheet" href="${assetUrl('/assets/site.css')}" />
<script type="module" src="${assetUrl('/assets/saved-count.js')}"></script>
<script type="module" src="${assetUrl('/assets/theme.js')}"></script>`;
}

function renderSocialMeta({ title, description, canonical }) {
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  return `<meta property="og:title" content="${safeTitle}" />
<meta property="og:description" content="${safeDescription}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${canonical}" />
<meta property="og:site_name" content="przetargimiejskie" />
<meta property="og:locale" content="pl_PL" />
<meta property="og:image" content="${SHARE_IMAGE_URL}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${safeTitle}" />
<meta name="twitter:description" content="${safeDescription}" />
<meta name="twitter:image" content="${SHARE_IMAGE_URL}" />`;
}

export function renderHead({ path, title, description, noindex = false, redirectPath, jsonLd, scripts = [], assetUrl = keepUrl }) {
  const canonical = `${SITE_ORIGIN}${path}`;
  return [
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    noindex ? '<meta name="robots" content="noindex,follow" />' : '',
    redirectPath ? `<meta http-equiv="refresh" content="0; url=${escapeHtml(redirectPath)}" />` : '',
    `<link rel="canonical" href="${canonical}" />`,
    renderSocialMeta({ title, description, canonical }),
    renderSharedHead({ assetUrl }),
    jsonLd ? `<script type="application/ld+json">${stringifyJsonForHtml(jsonLd)}</script>` : '',
    ...scripts.map((url) => `<script type="module" src="${assetUrl(url)}"></script>`),
  ].filter(Boolean).join('\n');
}

const currentAttribute = (link, current) => (link.id === current ? ' aria-current="page"' : '');

function renderNavLink(link, current) {
  if (link.id !== 'zapisane') return `<a href="${link.href}"${currentAttribute(link, current)}>${link.label}</a>`;
  return `<a href="${link.href}" data-saved-link${currentAttribute(link, current)}>${link.label} <span data-saved-count></span></a>`;
}

const renderMenuItem = (link, current) =>
  `<li><a href="${link.href}"${currentAttribute(link, current)}>${link.label}</a></li>`;

const THEME_BUTTON = '<button type="button" class="theme-button" data-theme-button data-needs-js>Jasny motyw</button>';

export function renderHeader({ current = '' } = {}) {
  const menuLinks = [...MAIN_LINKS, ...SECONDARY_LINKS];
  return `<a class="skip-link" href="#tresc">Przejdź do treści</a>
<header class="masthead">
  <div class="masthead__row">
    <a class="wordmark" href="/">przetargi<b>miejskie</b></a>
    <nav class="masthead__nav" aria-label="Główna nawigacja">
      ${MAIN_LINKS.map((link) => renderNavLink(link, current)).join('\n      ')}
      ${THEME_BUTTON}
    </nav>
    <details class="menu">
      <summary>Menu</summary>
      <nav aria-label="Menu">
        <ul>${menuLinks.map((link) => renderMenuItem(link, current)).join('')}<li data-needs-js>${THEME_BUTTON}</li></ul>
      </nav>
    </details>
  </div>
</header>`;
}

const renderExternalLink = ({ href, label }) => `<li><a href="${href}" rel="noopener">${label}</a></li>`;

export function renderFooter() {
  return `<footer class="colophon">
  <div class="colophon__row">
    <p class="colophon__statement">Decyduje ogłoszenie urzędu. Serwis nieoficjalny.</p>
    <nav aria-label="Pozostałe strony">
      <ul>${SECONDARY_LINKS.map((link) => renderMenuItem(link, '')).join('')}${EXTERNAL_LINKS.map(renderExternalLink).join('')}<li><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></li></ul>
    </nav>
  </div>
</footer>`;
}

const renderCrumb = ({ href, label }) =>
  (href ? `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>` : `<span aria-current="page">${escapeHtml(label)}</span>`);

export function renderCrumbs(crumbs) {
  return `<nav class="crumbs" aria-label="Ścieżka"><ol>${crumbs.map((crumb) => `<li>${renderCrumb(crumb)}</li>`).join('')}</ol></nav>`;
}

export function renderBand({ title, metaHtml = '', crumbs = [], tone = 'open' }) {
  return `<div class="band band--${tone}">
  <div class="band__row">
    ${crumbs.length ? renderCrumbs(crumbs) : ''}
    <h1>${escapeHtml(title)}</h1>
    ${metaHtml ? `<p class="band__meta">${metaHtml}</p>` : ''}
  </div>
</div>`;
}

export function renderPage({ current, bodyClass = '', mainHtml, ...headOptions }) {
  return `<!doctype html>
<html lang="pl">
<head>
${renderHead(headOptions)}
</head>
<body${bodyClass ? ` class="${escapeHtml(bodyClass)}"` : ''}>
${renderHeader({ current })}
<main id="tresc" tabindex="-1">
${mainHtml}
</main>
${renderFooter()}
</body>
</html>
`;
}

const readCurrentPage = (attributes) => attributes.match(/\bcurrent="([^"]*)"/)?.[1] ?? '';

function fillFragments(html, fragments) {
  return html.replace(/<shell-fragment name="([^"]+)"><\/shell-fragment>/g, (_, name) => {
    if (fragments[name] === undefined) throw new Error(`missing shell fragment: ${name}`);
    return fragments[name];
  });
}

export function applyShell(html, { assetUrl = keepUrl, fragments = {} } = {}) {
  const withShell = html
    .replace(/<shell-head><\/shell-head>/g, () => renderSharedHead())
    .replace(/<shell-header([^>]*)><\/shell-header>/g, (_, attributes) => renderHeader({ current: readCurrentPage(attributes) }))
    .replace(/<shell-footer><\/shell-footer>/g, () => renderFooter());
  return versionAssetLinks(fillFragments(withShell, fragments), assetUrl);
}

const listHtmlFiles = (directory) => readdirSync(directory, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
  .map((entry) => join(entry.parentPath ?? entry.path, entry.name));

export function applyShellToStaticPages(outDir, { assetUrl = createAssetVersioner(outDir), fragments = {} } = {}) {
  const changedFiles = [];
  for (const file of listHtmlFiles(outDir)) {
    const source = readFileSync(file, 'utf8');
    if (!source.includes('<shell-')) continue;
    writeFileSync(file, applyShell(source, { assetUrl, fragments }));
    changedFiles.push(file);
  }
  return changedFiles;
}
