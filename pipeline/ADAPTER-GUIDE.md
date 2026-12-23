# Building a city adapter — how to extract the data (the whole flow)

> **Read this before spiking or building any city.** It describes the end-to-end
> flow, the status files that say what's already done, the CMS families + which
> existing adapter to clone, the shared utilities, and the field-extraction
> patterns. Companion: [PROJECT-OVERVIEW.md](../PROJECT-OVERVIEW.md) (architecture),
> [spikes/README.md](../spikes/README.md) (spike convention).

---

## 0. FIRST — check what's already done (never redo a city)

A dispatched agent MUST read these before touching a city:

- **`spikes/backlog.json`** — the historic 380-row powiat survey mapped to official
  city identities; it is not the complete city queue.
- **`spikes/master-cities.json`** — the authoritative `city-manifest/2` inventory
  of 1,026 official cities. Match `official.simc` first and preserve `pipeline_id`
  and aliases. Historic `status` is retained evidence; lifecycle fields drive work:

  | status | meaning | do NOT |
  |---|---|---|
  | `pending` | not yet spiked | — |
  | `build` | spiked, source profiled, ready to build | re-spike |
  | `built` | adapter shipped + registered + tested | re-spike or re-build |
  | `no-build` | spiked, no usable flat-auction stream | re-spike or build |
  | `verify` | spiked, needs a live re-check before building | build blindly |
  | `dropped` / `deferred` | prior Śląsk decisions | re-spike |
  | `unresearched` | no source survey yet | claim empty or covered |

- **`spikes/SPIKE-PROGRESS.md`** — human-readable roll-up + the BUILD-ready queue.

**Rule:** build only when `lifecycle.implementation` is `ready`; research when
`lifecycle.research` is `unresearched` or due for review. Capability claims require
dated source evidence and do not follow automatically from a build verdict.

---

## 1. The whole flow

```
pick pending city (backlog.json)
        │
        ▼
   SPIKE  ──►  write spikes/<woj>/<powiat>/<city>.md   (3 questions + verdict)
        │      set status in master-cities.json
        ▼
   verdict == BUILD?  ── no ──►  mark no-build / verify, done
        │ yes
        ▼
   BUILD  ──►  clone closest analog → fetch real fixtures →
        │      write cities/<city>/{config,crawl,parse,index}.js
        │      + tests/parse-<city>.test.js (groundtruthed)
        ▼
   VERIFY (fresh shell): test green + no null bytes + node --check
        │
        ▼
   REGISTER  ──►  one import + one array entry in cities/index.js
        │         mark status: built in master-cities.json
        ▼
   COMMIT  ──►  adapter + test + index.js + the populated pipeline/*-cache/
        │
        ▼
   CI (refresh.yml) crawls live, sanity-check + health-check guard it.
```

A spike is **knowledge** (an .md). A build is **code** (the adapter). Never build
a city that hasn't been spiked BUILD.

---

## 2. The adapter contract (`cities/<city>/index.js`)

```js
export default {
  ...config,                 // id, label, voivodeship, authority, host, source
  async crawlActive(),       // → { listings, wykaz, land, valid_empty?, valid_empty_land? }
  async crawlResultDocs(),   // → result refs (the achieved-price stream)
  parseResultDoc,            // (text/ref) → result records
};
```

`valid_empty: true` is an opt-in health signal for the narrow case where the
adapter successfully parsed the intended official board and proved that it has
no in-scope records—either from parsed out-of-scope rows or the platform's
explicit empty-state marker. It lets refresh accept zero rows without weakening
the global preserve-on-empty outage guard, and closes retained `active` rows
(including dateless ones) because the live board is authoritative. Never set it
merely because requests or parsers returned nothing.

`valid_empty_land: true` is the equivalent proof for a declared land board.
Use it only after the official land source was reached and its explicit empty
state or fully parsed out-of-scope rows were observed. Property and land source
states are recorded independently, so success on one stream cannot conceal a
failure on the other.

`config`: `id` (slug), `label`, `voivodeship` (slug e.g. `malopolskie`),
`authority`, `host`, `source` (`'html'` if the adapter extracts attachments
itself; `'pdf'` only for the legacy OCR-dispatch path). Add `teryt` with a
"confirm on first geoportal run" comment. **If the adapter uses `core/render.js`
(JS-SPA source), set `needsRender: true`** — the CI matrix installs Playwright
Chromium only for flagged cities (see `refresh.yml`/`backfill.yml` setup
outputs); forgetting the flag fails the city's refresh job on a missing browser.

`refresh.js` loops the registry: `crawl → (OCR/extract) → parse →
build-properties → merge-history → write data/<city>/*.json`.

---

## 3. Pick your CMS family → clone the analog (the fast path)

Most Polish BIPs run one of a handful of CMS platforms. Identify the host's
platform, then **clone the closest existing adapter** instead of starting cold.

| CMS / platform | host shape | analog adapters / core engine | how data comes |
|---|---|---|---|
| **MADKOM eBIP** | `/api/contexts/...`, `/api/menu/...` | `core/madkom-bip.js` (`makeMadkomCity`) | JSON REST API + Angular SPA contexts |
| **Logonet eUrząd** | `/artykul/<board>/<id>`, `/api/menu/<id>/articles` | `core/logonet-bip.js` (`makeLogonetCity`), `tarnowskie-gory` | born-digital text PDFs (some scanned); result notices inline |
| **BIP Lubelskie** | `/bip/`, DataTables ajax | `core/biplubelskie-bip.js` (`makeBipLubelskieCity`) | regional DataTables JSON endpoints |
| **SystemDoBIP** | `/przetargi/<id>/status/{0,1}/` | `core/systemdobip.js` (`makeSystemDoBipCity`) | clean HTML feeds with category tabs |
| **FINN BIP** | `/artykul/przetargi` | `core/finn-bip.js` (`makeFinnCity`) | Net-BIP v3 articles with attachments |
| **WOKISS BIP** | `bip.<city>...` WOKISS engine | `core/wokiss-bip.js` (`makeWokissCity`) | Wielkopolska regional municipal engine |
| **Biuletyn.net** | `*.biuletyn.net` | `core/biuletynnet-bip.js` (`makeBiuletynNetCity`) | standardized BIP notices & results |
| **CONCEPT Intermedia** | SAM 3 CMS | `core/conceptintermedia-bip.js` (`makeConceptCity`) | structured estate notice tables |
| **SmartSite** | `bipum.<city>…` / `bip.um.<city>…` | `core/smartsite-bip.js` (`makeSmartSiteCity`), `kielce`, `augustow` | HTML; results in DOCX or PDF |
| **REKORD SI** | `bip.<city>…` / `…rekord.com.pl` | `core/rekordsi-bip.js` (`makeRekordSiCity`), `oswiecim`, `bielsko` | `/<board>/dokument/<id>`, `/api/download/file?id=` |
| **Nefeni BIP2** | `bip.net.pl`, `/kategorie/` | `core/nefeni-bip.js` (`makeNefeniCity`) | structured multi-category municipal boards |
| **BIP.INFO.PL** | `bip.info.pl` | `core/bipinfo-bip.js` (`makeBipInfoCity`) | standardized Silesian/national board format |
| **IDcom** | `bip.<city>…/wiadomosci/<cat>/<id>` | `tczew`, `gniezno`, `gizycko` | HTML + text/scanned PDF attachments |
| **BIP-E.PL** | `um.bip.<city>…` boards | `legnica`, `gliwice`, `zabrze`, `bytom` | HTML boards + `.doc`/`.docx` results |
| **WordPress / custom HTML** | `<city>.pl/…`, `bip.<city>.pl` | `brzeg`, `nowa-sol`, `bochnia`, `olkusz`, `trzebinia` | HTML tables/articles, PDF attachments |
| **Bespoke server-rendered** | varies | `krakow`, `lodz`, `slupsk` | in-band HTML + born-digital PDFs |
| **JS SPA** (no server HTML) | `bip.malopolska.pl/...`, Liferay, Next.js | `chrzanow` (render.js); `warszawa` (ETO aggregator) | needs `core/render.js` (Playwright) |

Tip: view-source the BIP. Logonet shows "Wersja systemu" in the footer; IDcom/
SmartSite/REKORD have telltale URL shapes; a body that's empty without JS = SPA.

---

## 4. Core utilities — REUSE, never reimplement (`pipeline/src/core/`)

| util | call | use for |
|---|---|---|
| `fetch.js` | `getText(url, {userAgent})`, `getBytes(url)` | polite HTTP. Pass a **browser UA** for hosts that gate the bot UA (e.g. bytom.pl, wejherowo) |
| `pdf-text.js` | `pdfText(url)` | **born-digital** PDFs (pdftotext). Content-addressed cache. |
| `ocr-pdf.js` | `ocrPdf(url)` | **scanned** PDFs (tesseract -l pol). Use when `pdfText` returns empty/garbage. Cache. |
| `doc-text.js` | `docText(url)` | `.doc` (catdoc) / `.docx` (unzip). Cache. |
| `render.js` | `renderHtml(url)` | JS-SPA pages only (headless Chromium, lazy-loaded). |
| `classify-kind.js` | `classifyKind(text)` | → `mieszkalny` / `zabudowana` / `uzytkowy` / `garaz` / `grunt` |
| `normalize.js` | `parseAddress('ul. Street 12/3')` | → `{street, street_norm, building, apt, key}`. **Never store a raw title as the address.** Note: `-skiej/-ckiej` genitive street names are kept as-is (surname ambiguity — see the file). |
| `build-properties.js` | — | merges listings + results into `properties[]` |
| `known-urls.js` | `loadKnownSourceUrls(city)` | incremental crawl: **skip result pages already in committed data**. Safe for concluded results only — never skip active listings. |
| `merge-history.js` | — | accumulates history across runs; drops null-twin duplicates |

**Do NOT modify any `core/` file** when building a city — they're shared.

---

## 5. How to actually extract the fields

1. **Discover.** Fetch the board/listing page(s). Paginate, but **bound it** (page
   cap + wall-clock budget) for big archives so the 25-min CI job can't time out —
   see `kedzierzyn-kozle` / `bialystok`. Harvest detail URLs; skip rentals
   (`dzierżawa`/`najem`) and pre-announcement `wykaz` where appropriate.
2. **Get the text per detail.** Fetch the detail HTML, find the document link, then:
   - born-digital PDF → `pdfText` · scanned PDF (pdftotext empty) → `ocrPdf` ·
     `.doc`/`.docx` → `docText` · plain HTML body → parse it directly.
3. **Route announcement vs result:**
   - **Announcement** — `ustny przetarg … na sprzedaż lokalu mieszkalnego`, a
     future date, `cena wywoławcza`. → `crawlActive` listings.
   - **Result** — `informacja o wyniku przetargu`, `cena osiągnięta` + `nabywca`
     (sold) or `wynikiem negatywnym` / `nie odnotowano wpłaty wadium` (unsold). →
     `crawlResultDocs`.
4. **Parse the fields:** `address` (parseAddress), `area_m2` (`powierzchnia
   użytkowa X,XX m²`), `starting_price_pln` (`cena wywoławcza`, spaced thousands),
   `final_price_pln` (`cena osiągnięta`), `auction_date`, `round` (I/II/III ustny
   przetarg — ≥II signals a property that keeps failing to sell).
5. **Edge cases:** a single notice can list **several flats** (one record each);
   **wykaz** entries are pre-auction designations (no date/price yet — keep the
   clean address, don't treat as a scheduled auction); **shares** (`udział`) can
   produce odd zł/m² (sanity-check may flag — that's expected).

---

## 6. Verify-before-register (mandatory — the mount truncates writes)

The dev sandbox's mount **intermittently truncates or null-pads large writes**.
So after writing an adapter, in a FRESH shell:

```
cd pipeline
node --test tests/parse-<city>.test.js 2>&1 | grep -iE "fail|not ok|# pass|# fail"
grep -qP '\x00' src/cities/<city>/*.js && echo "NULL BYTES — re-write" || echo "clean"
for f in config crawl parse index; do node --check src/cities/<city>/$f.js; done
```

Only register a city after this passes. If a file shows null bytes or a syntax
truncation, re-write it (prefer the file Write tool). Two earlier builds
(Bydgoszcz, Gorzów) shipped corrupted because this step was skipped — don't.

---

## 7. Register + conventions

- **Register:** one `import <name> from './<city>/index.js';` + one array entry in
  `pipeline/src/cities/index.js`. Then set `status: built` in `master-cities.json`.
- **Commit the caches.** `data/<city>/` **and** the populated `pipeline/*-cache/`
  (pdf-text/doc-text/ocr/detail). They're content-addressed → committing means CI
  never re-extracts. This is the "skip what's already in the repo" mechanism.
- **Validation:** every new registry entry is strict by default. The dated
  `validation-policy.js` remediation cohort is the only non-blocking exception;
  it is exposed as `validation_status: quarantined`/`coverage_status: degraded`
  until its recorded findings are fixed. Geography does not weaken validation.
- **No version bump** for pipeline/site/doc changes — only `extension/` changes
  bump `manifest.json` + `popup.html` (per [CLAUDE.md](../CLAUDE.md)).
- **CI publication** is a single municipal commit from validated per-city
  artifacts (`-X theirs` + rebase retry); the first live `refresh.yml` run
  validates the crawler, and capability-aware `health.yml` guards it after.

---

## 7b. First publication: the refresh cohort

Registering an adapter in `cities/index.js` does not put it in the daily hosted
refresh. The matrix (`scripts/refresh-matrix.js`) covers the **refresh cohort**:
cities that already have `data/<id>/meta.json`, plus ids listed in
`src/cities/onboarding-cohort.js`. This keeps never-published adapters from
blocking national publication and from turning the health run permanently red.

To bring an adapter live:

1. Verify the adapter end to end locally (section 6).
2. Add its id to `onboarding-cohort.js` in small cohorts (about 25 cities).
3. After the first hosted publication creates `data/<id>/meta.json` the city is
   in the cohort by itself; remove it from the onboarding list in the same change
   as the next cohort.
4. A cohort city that fails to publish fails health as `meta-missing`, so a
   broken first run stays visible.

Cities built on a shared platform engine (`core/*-bip.js`) carry an `engine` id.
`core/engine-status.js` records each engine's conformance: `unverified` (no real
auction fixture), `headline-only` (identity, address or parcel, but price and date
sit in attachments we do not read yet) or `priced`. Only `priced` engines may enter
the onboarding cohort; `tests/engine-conformance.test.js` enforces it. Today BIP.INFO
and MADKOM are `priced`; Nefeni and REKORD SI are `headline-only`; the rest are
`unverified`.

Priced engines read the notice's PDF/DOC attachment (`core/engine-attachments.js`):
text layer first, OCR fallback, at most 30 attachments per crawl and 3 per notice.
Price is taken only when exactly one distinct starting price appears (an ambiguous
notice stays unpriced); the auction date is the announced date, never the
publication date; multi-lot land tables expand into one plot per parcel row.
To promote an engine, add real captured pages and attachment text under
`tests/fixtures/engines/`, prove a priced, dated, addressed record through
`enrichFromAttachments`, `canonicalizeEngineRecords`, `buildCityData` and
`buildLand` (see `tests/engine-attachments.test.js`), run an isolated end-to-end
refresh of one city with strict `sanity-check.js`, and change its status in the
same commit.

HTML-to-text conversion goes through `core/html-text.js`; do not write a new
`.replace()` chain for tags or entities. `htmlToFlatText` removes script and style
blocks, strips tags and decodes entities into one whitespace-collapsed line;
`removeScriptsAndStyles`, `stripTags` and `decodeEntities` are the building blocks
for parsers that keep line breaks. Tag and block removal repeats until the text stops
changing, and entities are decoded once, after markup is gone, so nested tags cannot
reassemble and `&amp;lt;` stays literal. These are the patterns the Security workflow's
CodeQL gate enforces (incomplete multi-character sanitization, bad tag filter,
double escaping); hand-written chains reintroduce those alerts and fail the gate.

Engine feeds often list years of archived notices, so `canonicalizeEngineRecords`
publishes only current ones: a notice whose auction date has passed is dropped, and
an undated notice is dropped when its title's issue date (`z dnia …`) is over 365
days old. When a feed returns sale notices and every one is stale, the result carries
`valid_empty` and `valid_empty_land`, so refresh archives previously published rows
instead of preserving them as a source outage. A feed with no sale notice at all is
never reported as verified empty. Street candidates that swallow a locality or
cadastral phrase (`w Limanowej.`, `w obrębie ewid.`) are rejected rather than
published as addresses. Tests pass a fixed `today` so fixtures do not age out.

The compact catalogue (`city-catalog.js`) labels a registered adapter that has never
published as `not_monitored` with `pending_first_publish: true`, no `pipeline_id`
and `searchable: false`, so the extension, archive and SEO pages neither fetch nor
list it until its first publication.

`ONLY_CITY` workflow dispatch bypasses the cohort and can refresh any
registered city for diagnosis. Shards hold at most 10 cities; a host with more
registered cities is split across shards.

## 8. When dispatching a build/spike agent

Point every agent at this flow so it can't redo work or reinvent extraction:

> Read `spikes/backlog.json` + `spikes/master-cities.json` (skip any city not
> `pending`/`build`), then `pipeline/ADAPTER-GUIDE.md` (CMS family → analog →
> core utils → extraction → verify-before-register). Clone the closest analog;
> reuse `core/`; groundtruth the parser on real fixtures; verify in a fresh shell
> before reporting.

## Repairing published history

`mergeProperties` keeps every row that was ever published. A parser fix alone does
not remove a row that an older parser misread. Use these steps:

1. Fix the parser and add a test that fails on the old code.
2. Add the misread rows to `src/core/retired-history-data.js`. Use `keys` only when
   the whole property key is false (for example, the address of the auction office).
   Use `rows` (key, date and notice URL) when only some rows are false. Use
   `land_keys` and `land_addresses` for plots.
3. Run `CITY=<id> npm run refresh`. The refresh reads the notices again with the
   fixed parser. The retired rows stay out on each later refresh.

A retired key goes to `legacy_keys` of the properties that came from the same notice.
The extension uses `legacy_keys` to move saved stars. Never retire a sale that the
source confirms.

`alignActiveIdentities` gives each row of `active.json` the key of its property in
`properties.json` and stores the old key in `legacy_keys`.

`archiveConcludedUndated` closes an active row without an auction date when one of
these conditions is true:

- The deposit deadline passed more than 30 days ago.
- The notice was published more than 180 days ago (`published_date`). The notice
  also leaves `active.json`, even when the board still lists it.
- A sale with the same starting price is recorded for the property.
- The notice is not on the board and a sale is recorded for the property.
- The notice has not been on the board for three days (`missing_since`). An empty
  crawl never counts.

A closed row opens again when the board lists the notice again, except when the
notice is too old by the first two conditions.

`mergeProperties` keeps a known price, round, share or kind when a later crawl does
not read it. It keeps a deposit or viewing date only when the date is 0 to 60 days
before the auction. `applySourceCorrections` can correct a wrong date or move one row
to another flat; each rule needs a saved source and its SHA-256. `sanity-check.js`
blocks an auction date that does not exist in the calendar.

To apply all these repairs to the committed data without a crawl, run `node scripts/heal-properties.js`, then
`node scripts/recount-auctions.js` and `npm run build-index`.
