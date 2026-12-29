# Website

The website helps a private buyer to find a flat or plot that a city sells at auction. It is static. There are no accounts, no e-mail and no server code.

## Pages

| Address | Purpose |
| --- | --- |
| `/` | All open offers, filters in the URL, no city choice needed |
| `/{city}/{slug}/` | One property or plot: dates, deposit, price, earlier rounds, official notice |
| `/{city}/`, `/miasta/`, `/{city}/{YYYY-MM}/` | City offers and results, city list, month results |
| `/zapisane/` | Offers saved in the browser, changes since saving, calendar export |
| `/jak-kupic/` | Buying in seven steps, list of guides |
| `/jak-kupic/{topic}/` | Guides: flat, plot, deposit, costs, second auction |
| `/{city}/jak-kupic/` | Local rules of one city, with a source notice for each fact |
| `/archiwum/`, `/raporty/` | Archive and reports |

## Build

`bash build-site.sh _site` copies the static files, runs `scripts/build-seo-pages.mjs` and then `scripts/audit-seo-build.mjs`. The build prints how many rows it excluded, by reason. Bad source data excludes a row and does not stop the build. A duplicate offer, a past date or an offer without a page stops it.

`data/offers.json` exists only in the built site.

## Offer rules

The rules are in `scripts/lib/offers.mjs`.

- An offer needs the outcome `active`, a date from today to 12 months ahead, a notice link, a place, and a successful source check in the last 7 days.
- An unknown value is `null` and the page says that it is unknown. It is never zero.
- The deposit deadline is never calculated. When it is unknown and the auction is in 8 days or less, the page says that the deadline may have passed. The limit comes from 23 known deadlines, which are 6 to 8 days before the auction.
- A share, a package of plots or a building has no price per m².
- The lowest valid bid is the starting price plus 1%, rounded up to full tens of zł.

## Corrections

`scripts/offer-corrections.json` holds facts that a person or agent checked in the notice. Each entry needs `city`, `stream`, `key`, `date`, `action`, `value`, `reason`, `source_url` and `checked_on`. An entry whose row no longer exists is logged as stale and can be removed.

| Action | Effect |
| --- | --- |
| `exclude` | Removes one date, for example a cancelled auction |
| `duplicate_of` | Joins the offer to another key |
| `set_share` | Sets a share; `null` clears a false one |
| `set_display` | Corrects the visible name; the address of the page stays |
| `set_kind` | Corrects the property type |
| `set_parcels` | Sets `{ numbers, area_m2 }` for a package of plots |

## Guides

- The general guides are in `scripts/lib/guide-content.mjs`. Each section names its legal basis. After you check the law again, change `LEGAL_CHECK_DATE`.
- The city guides are in `scripts/city-guides.json`. Each fact points to one of the listed notices, counted from 0. A fact without a notice stops the build.
- A city gets a guide only when a person or agent read at least two of its current notices. Never copy a rule from another city. Do not add phone numbers, because they differ between notices.
- Bytom has no guide: its site blocks automated reading of the current notices.
- Result statistics for flats appear when a city has at least 40 known results in two years and at least 20 sales with both prices.

## Appearance

The site is dark by default. The header button switches to the light theme and `localStorage` keeps the choice under `motyw`. Print always uses the light colours. All colours are variables at the top of `site/assets/site.css`.

## Place filter

`miejsce` in the URL holds one or more places, separated by commas: `?miejsce=gliwice,woj-lodzkie`. A voivodeship and its own cities exclude each other. The search ignores Polish letters. Cities without offers appear only in the search and link to their results.

## Page addresses

`scripts/seo-url-baseline.txt` lists the addresses that must always return a page. When a parser repair changes an address, the build writes a replacement page that is not indexed and links to the new address or the city.

## Deployment

`scripts/compact-site.mjs` removes indentation from the built HTML and JSON. The visible pages do not change. The build log shows the total size.

`ovh-deploy.yml` runs `scripts/mirror-to-ovh.sh`, which mirrors the site up to four times:

- Each file goes to a temporary name (`.in.*`) and then replaces the live file. A rejected upload leaves the old page in place.
- After a failed pass, the script overwrites the JSON files in the city directories of `data/` directly. This releases storage space for the next pass. If the storage stays full, these JSON files can be incomplete until the next successful deployment.
- After four failed passes, the log shows the remote usage in KiB. Compare it with the storage limit in the OVH panel.

On 28 December 2026 the uploads failed when the site grew from 45.9 MB to 57.3 MB, and 71 pages became empty. The probable cause is the OVH storage limit. A test with a full disk gives the same error (`Access failed: Failure`).

## Tests

```bash
node --test pipeline/tests/offers-feed.test.js pipeline/tests/seo-pages.test.js
bash build-site.sh /tmp/site
RUN_BROWSER_TESTS=1 CATALOG_SITE_DIR=/tmp/site node --test pipeline/tests/offers-browser.test.js pipeline/tests/catalog-browser.test.js
```
