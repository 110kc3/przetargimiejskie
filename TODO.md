# TODO

## Current — 2026-12-28

Session 2026-12-28 (owner-selected: make the project useful and replace the UI): the website is now a nationwide offer finder instead of a city-by-city archive. How it works: [WEBSITE.md](WEBSITE.md).

- `/` lists every open offer with a date (349 offers in 54 cities on the data of 27 December). Filters for type, place, price and area are in the URL.
- Every offer, also a plot, has a page with the auction date, deposit state, price, lowest valid bid, earlier rounds and the official notice.
- `/zapisane/` keeps offers in the browser, shows changes and exports the dates to a calendar. `/jak-kupic/` is a buying guide with statutory sources.
- The feed rules are in `scripts/lib/offers.mjs`. Reviewed corrections are in `scripts/offer-corrections.json`; they remove one cancelled Gliwice auction and three duplicates.
- All 4,004 earlier page addresses stay available (`scripts/seo-url-baseline.txt`). Month pages no longer disappear after 24 months.

Second session 2026-12-28 (owner-selected: dark design, easier city filter, better guides, deployment check):

- The site is dark by default, with a switch to the light theme.
- The place filter is a search list. The user can combine cities and voivodeships.
- Five general guides are under `/jak-kupic/`. Nine cities have their own guide from their current notices (`scripts/city-guides.json`). Bytom has none, because its site blocks automated reading.
- Deployments 52308874809 and 52313653142 failed: OVH rejected 54 to 64 uploads, and 56 pages answered 403. The upload now repeats up to four times (`4cf493969`).

Session 2026-12-29 (owner-selected: check the recent runs and fix bugs):

- Deployments 52384870898 and 52395266741 failed after four passes, and 71 of 4,232 sitemap pages were live with 0 bytes. The retry of `4cf493969` emptied a page before it wrote the new one.
- The upload now replaces a file only after a complete transfer. The built site is 4.9 MB smaller (59.3 MB to 54.4 MB). See [WEBSITE.md](WEBSITE.md), section Deployment.
- The health run 52348236851 has no new code fault. The Pi reaches augustow, wabrzezno, wloclawek, sepolno-krajenskie and chelm, but hosted runners do not (see the owner decision in Pending verification).

Suggestions, not accepted work:

1. Read the deposit deadline from the notices. Only 23 of 349 offers have one. Start with Łódź (42 offers), Zabrze (35), Wrocław (31) and Kędzierzyn-Koźle (28).
2. Detect cancelled auctions ("ODWOŁANY") in the Gliwice crawler, so that a manual correction is not necessary.
3. Correct the share parser in `pipeline/src/cities/drawsko-pomorskie/parse.js`; the website corrects two rows now.
4. Add a page for properties that did not sell and have no new date yet.
5. Check the city guides against new notices every three months, and add a Bytom guide after a person reads its current notices.

## Previous — 2026-12-23

Session 2026-12-23 (owner-selected: the 25 failing cities). Causes were read from refresh run [51390239893](https://github.com/110kc3/przetargimiejskie/actions/runs/51390239893) and from the live pages. An empty stream is accepted only when the whole board was read and its known structure was recognised.

- zdunska-wola, glogow, lubin: complete boards without a current notice are now `valid_empty`.
- strzelce-opolskie: the default board shows one year only; all recent years and pages are now read. swidnica: a result that replaces its announcement at the same address is now read.
- ruda-slaska: results and land parcels are read from PDFs, the yearly boards are found from the menu, and one false plot is retired.
- busko-zdroj: land prices labelled with a village name are read (3 active plots in Skorzów). stargard: results are read from the attached PDFs, and the BIP announcement board is checked.
- lubliniec: the BIP moved to `bip.lubliniec.pl`. The server omits its intermediate certificate, so the verified intermediate is in `pipeline/src/core/certificates`.
- lipsko: each address of a dual-stack host now has 4 seconds to connect.
- warszawa: flat addresses come from the ETO list when `bip.warszawa.pl` answers 403. Two results stay unread, so `results` is `degraded`.
- kielce: only open notices are listed. The site answers 403 for attachments, so `results` is `degraded` (0 of 12 files read).
- Land merge: undated rows were added again in each refresh. The merge now adds each row once; 14,278 repeated rows were removed from 25 cities, and no unique row was lost.
- krakow: all result notices since 2020 are read (139 notices; the old limit was 6 pages). walbrzych: the 2022–2024 table layout and the full history are read. kwidzyn: land tables are read; six rows that OCR cannot read are fixed values in `cities/kwidzyn/land-table.js`, checked against the scans. trzebnica: every result attachment of a record is read; an announcement without an identifiable property is listed in the log and no longer marks `results` as incomplete.
- jarocin and zgorzelec read more results but keep `results` `degraded`, because their sources have real gaps (see Owner actions).
- The false Jarocin property `malopolskiej oraz zarzadzenia nr|160|` is retired with owner approval. The current parser reads its announcement as plots 1146/17 and 1070.
- The nine similar false addresses are repaired in code with owner approval; the published data changes at the next refresh. Toruń: `nr|2|` is Mostowa 10/2, `nr|3|` and `nr|4|` are Wielkie Garbary 17/3 and 17/4 (sold for 530,000 and 470,000), `nr|6|` is Św. Jakuba 18/6. The Toruń parser now reads result tables with one cell per line, which also restores the sales of Św. Jakuba 18/6 (127,000) and Wielkie Garbary 5/21A (138,000). Chojnice: `nr|49|11` is retired; plots 49/11 and 51/12 were already in the land data. Świętochłowice: the three `oraz zarzadzenia nr` keys move to plots 4469 and 1590/285. Limanowa: `fabrycznej i w witosa w obrebie ewid nr|3|` moves to plot 420/3. Local refreshes of the four cities lost no sale. Hosted runners often cannot reach swietochlowice, so its data was corrected locally on 2026-12-23 with `scripts/reconcile-source-corrections.js`.
- Same fault, not approved yet: the Limanowa land key `addr|zygmunta augusta w obrebie ewid nr|7|` is plot 33/2 in precinct 7. The Świętochłowice plot 4469 also keeps an undated active row, because the list of qualified bidders (35915960) is read as an announcement.
- Old misread land rows retired with owner approval: 7 in krakow, 2 in zgorzelec, 1 each in kwidzyn, jarocin and lubliniec. Each has a correct row for the same auction, and no sale was lost in the local refreshes. The krakow announcement parser now reads plots joined with "oraz", a plot with a house, and the auction date in the title.
- Land merge: a row is also replaced when the same document is read again with its price or its correct date.

Session 2026-12-23 (owner-selected: wroclaw publication, blocked since 16 December): the titles "Marszałka Józefa Piłsudskiego 40 lokal mieszkalny numer 11" and "… numer 9" kept the unit words in the street, so the junk-street sanity check failed the shard (refresh run [51039557003](https://github.com/110kc3/przetargimiejskie/actions/runs/51039557003)). The Wrocław unit suffix now also accepts `lokal mieszkalny` and `numer`. The sanity gate is unchanged. On 1,200 live BIP titles only these two parse differently, and all committed Wrocław addresses parse as before. An isolated `CITY=wroclaw` refresh passes the sanity check (data not committed). Hosted confirmation is pending (see Pending verification).

Session 2026-12-23 (owner-selected: low findings of the project validation and the bug check):

- Undated notices: a notice without an auction date leaves the open list 180 days after its publication date, or 30 days after its deposit deadline. This closed 9 rows (Płock 6, Kielce 2, Giżycko 1) and removed 2 Kielce rows without an address. All 1,350 sold rows are kept.
- Merge: a crawl that reads less of a notice no longer erases a known price, round, share, kind or plausible deposit and viewing date. Six flats in Bolesławiec and Legnica have their kind again.
- Katowice: the parser reads the flat number before the street and no longer takes "lokali" as a street. 13 rows moved to the correct flat; Panewnickiej 31/3 is no longer published as Jordana 10/I. Evidence: `pipeline/tests/fixtures/remediation/katowice-notice-titles.json`.
- Gniezno Jeziorna 15: a case number was read as the date 2026-02-40. The notice says 5 March 2026. `sanity-check.js` now blocks a date that does not exist.
- SEO pages show no price per m² for a share in a property.
- Extension v1.33.2: the popup shows stars of every city, and a new star causes no alert for the auction that is already open.
- Issue sync: a green health run now also closes a refresh-owned issue of an accepted permanent gap (raciborz 427, pszczyna 420). Scheduled runs still do not sync.
- `agent-instructions.yml` uses the same pinned checkout as the other workflows.

Session 2026-12-23 (owner-selected: high and medium findings of the bug check):

- Kędzierzyn-Koźle: the parser took the address of a city office from the notice footer. It now reads the location column. A notice without a readable number stays unpublished. History was rebuilt from the source notices: 19 properties and 122 rows became 20 properties and 76 rows (all 54 unsold rows kept, 11 more read; no sale existed). Land: 119 plots became 123.
- Chełm: the parser took the date of a legal act as the auction date and the city hall (Lubelska 65) as the property. History was rebuilt: 18 properties and 34 rows became 10 properties and 23 rows; the one sale is kept. Disposal lists (wykaz) are no longer auctions.
- `src/core/retired-history-data.js` keeps the misread rows out on each later refresh. See [pipeline/ADAPTER-GUIDE.md](pipeline/ADAPTER-GUIDE.md), "Repairing published history".
- Active rows without a date now close when the auction is concluded or gone from the board. 14 rows closed in Katowice, Kraków, Płock and Tarnowskie Góry. No sale was removed.
- `active.json` now uses the same property key as `properties.json`; old keys stay in `legacy_keys`, so saved stars move.
- Gliwice deposit and viewing dates are read again when the auction date changes. The next refresh publishes them.
- Extension v1.33.1: a browser start no longer resets the four-hour alert timer.
- Gdańsk: the board page is really empty since 16 December (heading, empty text and empty list). This exact state is now `valid_empty`.
- CodeQL alerts 422 (zgorzelec) and 423 (luban): both crawlers use `core/html-text.js`. Parsed output is the same on the fixtures and on live pages.

Session 2026-12-15 (owner-selected: fix the 52-day stale cities): nowa-sol, zgorzelec and luban fixed in code and verified by local `CITY=` refreshes; pila is blocked by its host's rate limiter (owner decision below). The 2026-12-14 refresh ([49382589540](https://github.com/110kc3/przetargimiejskie/actions/runs/49382589540)) confirmed the 2026-12-13 fixes for wroclaw, glubczyce, gdansk, klodzko and chodziez (`ready`); kolbuszowa failed on a connect timeout (infra flake, data preserved).

Session 2026-12-13 (owner-selected triage items 1–3: wroclaw, recently broken cities, brzeg and kolbuszowa): health run [49037184701](https://github.com/110kc3/przetargimiejskie/actions/runs/49037184701) (2026-12-12) still listed 39 `CITY_HEALTH` findings. Six of the seven selected cities were fixed in code and verified by local `CITY=` refreshes; brzeg is blocked by its site's bot protection (owner decision below). Hosted confirmation is pending (see Pending verification).

Session 2026-12-01 (owner-selected 1, 2, 3 after a health check): 18 November push verified green; health issue sync now closes refresh-owned issues once refresh is ready (13 stale issues closed, 3 missing opened); the newest stale cities (kwidzyn, krosno-odrzanskie, przemysl) were triaged and fixed in code. Hosted refresh confirmation is pending (see Pending verification).

Session 2026-11-18 (owner-selected 1, 2, 3, 5 after a health check): the hosted-runner policy now accepts GitHub-hosted pinned Ubuntu labels (`ubuntu-YY.MM`) so the Extension CI pin no longer turns Security red, the catalogue browser test picks its empty-state city from the built catalogue instead of assuming Tczew is empty, stale `city-broken` issues were reconciled by one manual health run with issue sync, and this queue records the hosted evidence below.

Session 2026-11-17 (owner-selected 1, 2, 5 after a CI/health check): Extension CI runner pinned to `ubuntu-24.04` (Playwright does not support `ubuntu-latest` = 26.04), engine canonicalizer stops publishing stale notices as active (Limanowa), and this queue was reconciled with hosted evidence. Push awaits hosted verification (see Pending verification).

Previous slices (owner-selected review items 1–7, then suggestions 1–2 on 2026-11-14: attachment extraction and pending-city catalogue label): publication restored in code (diagnosis, refresh cohort, shard contract, dead-man check), then engine conformance, honest engine status, B3/B5/B7 fixes and a docs/site truth pass. Both pushes await hosted verification (see below).

### Accepted next work

- [x] Municipal publication recovered: run [43627823453](https://github.com/110kc3/przetargimiejskie/actions/runs/43627823453) (commit `7a0118acc`) succeeded and published `264dceb67` (`data: refresh cities 2026-11-14`, 473 files) — observed 2026-11-14.
- [x] Onboarding cohort observed 2026-11-17 (`92c5e6cdf`): `ruda-slaska` publishes one priced, dated flat (Siekiela 23/6, 58,000 zł, 2026-12-08); `aleksandrow-lodzki` shows 11 canonical plots. `limanowa` published four 2003–2009 notices as active with mangled addresses — fixed below.
- [x] Scheduled refreshes 14–17 November all published (refresh and OVH deploy green; publication-freshness gate passes).
- [x] Limanowa stale notices: `canonicalizeEngineRecords` drops sale notices whose auction date has passed, or undated notices issued (`z dnia …` in the title) over 365 days ago, and rejects street names that swallow a locality or cadastral phrase (`w Limanowej.`, `w obrębie ewid.`). When a source returns sale notices and every one is stale, it reports `valid_empty`/`valid_empty_land`, so refresh archives the retained bad rows instead of preserving them as an outage. Verified by a local `CITY=limanowa` refresh (0 active, 4 archived, both streams `verified_empty`; data not committed). Archived history still carries the mangled address keys; a durable heal is optional.
- [ ] Health gate red since 15 November. Latest (run [46658515396](https://github.com/110kc3/przetargimiejskie/actions/runs/46658515396), 2026-12-01): 39 `CITY_HEALTH` findings across 27 cities — pila, gniezno, nowa-sol, zgorzelec, glubczyce, wroclaw, luban about 40 days stale with failing refresh attempts, swietochlowice 47.5 days, brzeg and kolbuszowa latest attempt failed, Racibórz/Pszczyna egress exemptions expired (accepted as permanent gaps 2026-12-13, with brzeg), the rest degraded single streams with last-good data retained. namyslow and lipsko recovered. 2026-12-12 run [49037184701](https://github.com/110kc3/przetargimiejskie/actions/runs/49037184701): still 39 findings; wroclaw regressed, gdansk, klodzko, glubczyce and chodziez newly stale (fixed below). 52-day cohort handled 2026-12-15 (below). Next: swietochlowice (59.6 days) and the degraded single streams.
- [x] 52-day stale cohort triaged 2026-12-15 (causes read from refresh run [49382589540](https://github.com/110kc3/przetargimiejskie/actions/runs/49382589540)):
  - nowa-sol (`4a90148a3`): page 1 of nowasol.pl/przetargi lists only land and pagination stopped at the first page without a flat. Paging now stops only when a page adds no new auction item. Local refresh: 10 flat links, 9 parsed, 8 unique.
  - zgorzelec (`f82b1470a`): `zgorzelec.bip.info.pl` is gone ("Strona nie istnieje"); the BIP moved to `bip.zgorzelec.eu`, which keeps the old menu ids as path suffixes and links year boards only from the home-page menu. Crawler rewritten on the `#ssr-content` block with new fixtures; config host, ledger entry and spike note updated. Only 2026 boards exist on the new site. Local refresh: 4 unique, 1 active auction (Reymonta 32/1, 2027-01-19), 4 land plots; results stay degraded as before.
  - luban (`a07d97257`): luban.pl redesigned its article cards and moved pagination to `?article_page=N`, which redirects to page 1 unless the request carries the previous page as referrer (as a link click does). `getText` gained an optional `referer`. Local refresh: 104 candidates, 19 unique, 3 active, 7 land plots.
  - pila — **not fixed, accepted as a permanent gap on 2026-12-23**: bip.pila.pl answers HTTP 429 "Weryfikacja połączenia" from a hosting rate limiter (template `v2026.11.23`), even to a single request from the Pi. Not circumvented.
  - kolbuszowa failed 2026-12-14 on `UND_ERR_CONNECT_TIMEOUT` to bip.kolbuszowa.pl; preserve-on-outage worked, no code change.
- [x] Stale cohort triaged 2026-12-13 (causes read from refresh run [49014358243](https://github.com/110kc3/przetargimiejskie/actions/runs/49014358243)):
  - wroclaw (`a45c62939`): "Hugona Kołłątaja 21 lokal 6,6A" kept `lokal` in the street and the junk-street sanity check failed the shard. Comma/"i" joined units now become `6-6A`, like the existing `4-5`. Local refresh: 403 unique, sanity OK.
  - gdansk (`039380fee`): the board lists only the 30.11.2026 results notice; a readable board with przetarg items and no announcements is `valid_empty`. Local refresh: property `verified_empty`, 2 retained active rows archived.
  - klodzko (`2fc7aabc0`): all six board items are land, commercial or a land result; a non-empty board without flat titles is `valid_empty`.
  - chodziez (`ee61bc3ca`): the 2026 announcement board renders its heading with no article list and old notices return 404; that explicit empty state sets both `valid_empty` and `valid_empty_land`.
  - glubczyce (`9c17759a3`): new table-layout `.doc` notices glued the "2" of "m2." onto "114 076,50 zł" (insane zł/m²) and hid the flat number behind a tab. Local refresh: `gdanska|24|3` 114,076 zł, `emilii plater|3|1` 105,705 zł, sanity OK.
  - kolbuszowa (`739836dd0`): land notices are emitted only while upcoming, so the land stream degraded once all 2026 land auctions passed. `valid_empty_land` now requires parsed land notices, none upcoming, and no failed or truncated fetch. Local refresh: land `verified_empty`, 9 plots retained.
  - brzeg — **accepted as a permanent gap 2026-12-13** (see below): brzeg.pl now serves a bot-verification page ("Weryfikacja", `/__nodea/`) to automated clients; hosted runs get the waiting room on every retry. Circumventing it is out of bounds. bip.brzeg.pl przetargi has no 2026 entries after September, so it is not an alternative active source. Options: accept as an explicit failing gap, add a time-boxed `EGRESS_STALE` entry, or ask the city for access/a feed.
- [x] Newest stale cohort triaged 2026-12-01. All three reached their source but parsed nothing new, so refresh kept old data as an outage:
  - krosno-odrzanskie (`8b2c931bb`): active board shows "Brak informacji spełniających kryteria"; `crawlActive` now reports `valid_empty` for an explicitly empty or flat-free board.
  - przemysl (`267ee7403`, `c98e5a4bc`): board lists only land; `crawlActive` reports `valid_empty` when the announcement board was read and holds no flat titles. Separately, `extractArticleText` stopped at an empty nested div, which is why the two earlier flats published without price or area; it now matches `printArea` by div depth.
  - kwidzyn (`dc940c84d`): current-notice completeness is tracked apart from results history, so a verified-empty flat board is accepted; land notices are classified by their offer sentence (Gospodarcza was typed as a garage) and plural auction-date wording is read. kwidzyn will keep a `results` degraded finding because pre-2025 year menus and unparsed land result PDFs leave history incomplete on purpose.
  - Each verified by a local `CITY=` refresh (data not committed).
- [x] Owner accepted brzeg, raciborz and pszczyna as permanent gaps (2026-12-13): `ACCEPTED_PERMANENT_GAPS` in `pipeline/scripts/accepted-gaps.js` turns their stale, refresh-failed and degraded findings into warnings; missing or empty data still fails. `EGRESS_STALE` is now empty. Policy in [PL-EGRESS-PLAN.md](PL-EGRESS-PLAN.md). Their open `city-broken` issues close at the next manual `health.yml` dispatch with `sync_issues=true`.
- [x] Owner accepted pila and swietochlowice as permanent gaps (2026-12-23), with the same rules: both stay in the daily refresh and recover automatically if their sources open again.
- [x] Stale `city-broken` issues closed on 2026-12-23 (run [51399024647](https://github.com/110kc3/przetargimiejskie/actions/runs/51399024647)): 15 closed, 13 opened. The 25 open issues match the 25 cities that fail now.
- [x] wroclaw and gniezno triaged 2026-12-01 (about 40 days stale):
  - wroclaw (`cb834b1a8`, `a473fc3be`): both sources were redesigned. The BIP search now redirects to `estates_search[...]` parameters, ignores the status filter and changed row markup; detail attachments are plain `/attachments/<id>/download/...` links; Giełda offer ids 1050–1449 return HTTP 500. Active flats now come from the BIP search (auction date today or later), results from the "Informacja o wyniku" attachment plus one Giełda JSON call (`/OffersList/Offers_Read_Premises`, sold flats with starting/achieved price and area) instead of the id scan. Comma-joined multi-unit titles and achieved prices over 10× the start (source typos) are skipped; "29 lok. 5" parses as flat 5. Local refresh: 28 active, 398 unique, 379 archived, property stream healthy, sanity OK. Result history grows substantially on first hosted publication.
  - gniezno (`2d5449b07`): the crawl worked, but the PDF address regex accepted only ASCII letters, so "przy ul. Ks. Stanisława Staszica 2" fell back to the whole BIP title as the street and the per-city sanity gate failed the shard. `flatAddressFromText` reads the street with Polish letters and takes the flat number from "lokal mieszkalny nr N"; a `VERIFIED_ALIASES` entry folds `sienkiewicza|10|` into `sienkiewicza|10|9`. Local refresh: 8 unique, 1 active auction, sanity OK.
- [x] `city-broken` issue drift fixed 2026-12-01 (`1b5580701`): health sync now closes a refresh-owned issue when `data/index.json` records the latest refresh as `ready`, or when the city has no published `meta.json` (outside the refresh cohort); any other state still skips (anti-flap). Manual dispatch [46658515396](https://github.com/110kc3/przetargimiejskie/actions/runs/46658515396): 13 closed, 3 created (brzeg, przemysl, kolbuszowa); 27 open issues now match the 27 failing cities. Scheduled runs still do not sync.
- [x] Hosted-runner policy (`pipeline/src/core/workflow-runner-policy.js`, tested in `pipeline/tests/workflow-runner-policy.test.js`) accepts `ubuntu-latest` and pinned GitHub-hosted `ubuntu-YY.MM` labels and still rejects self-hosted, expression and other-OS runners. The 2026-11-17 Extension CI pin had failed the old `ubuntu-latest`-only check (Security run [44182107461](https://github.com/110kc3/przetargimiejskie/actions/runs/44182107461)).
- [x] `catalog-browser.test.js` no longer depends on Tczew being empty (Tczew published 3 active auctions on 2026-11-18, failing Extension CI run [44180524136](https://github.com/110kc3/przetargimiejskie/actions/runs/44180524136)): it picks the first searchable `empty` city, else `unavailable`, from the built `catalog.json`. Verified locally against a fresh `build-site.sh` build; the previous version fails on the same build.
- [x] Stale `city-broken` issues: 136 were open, untouched since 25 October, because scheduled health runs keep issue sync disabled (email-flood guard). Reconciled once by a manual `health.yml` dispatch with `sync_issues=true` on 2026-11-18. Scheduled runs still do not sync; repeat the manual dispatch when the issue list drifts.
- [x] Security gate CodeQL backlog (283 alerts, run [43909461811](https://github.com/110kc3/przetargimiejskie/actions/runs/43909461811)) fixed in code 2026-11-17, with no alert dismissed and the gate unchanged: one shared `pipeline/src/core/html-text.js` (repeat-until-stable tag/script/style removal, single-pass entity decode) replaces 68 copy-pasted cleaner functions, 13 hand-written variants and 39 inline tag strips across 111 source modules; hostname checks use exact/suffix matching; overlapping regex ranges, identity replacements and the `execSync` shell interpolation in `batch-onboard.js` were removed. Output was compared on the engine fixtures: the only differences are entities the old chains left encoded and inline script text that used to leak. Full pipeline suite passes. Alerts close when hosted CodeQL re-scans `main`.
- [ ] Chrome Web Store v1.33.2 package submission review and verification.
- [ ] Daily refresh failure triage on quarantined city feeds.

### Owner actions / blocked

- zgorzelec: results for 2023–2025 are only linked to the old BIP site, which is gone. Ask the city for the files, or accept the gap.
- jarocin: two 2023 notices cannot be read (18272: the PDF returns 404; 17860: no parcel number). Both leave the three-year window on 1 January 2027, so no action is recommended.
- kielce and warszawa: ask the city for access to the result files, or accept the `results` gap. Both stay red until then.
- Store submission: Chrome Web Store account credentials and submission approval are owner-only.
- Commercial B2G outreach / consulting: superseded by self-service alert interest validation; do not initiate consulting outreach.
- Record the real `/alerty/` availability date for the 30-day validation gate (T6 below).

### Municipal publication freeze — diagnosis, 2026-11-14

Two independent failures, read from Actions logs:

- **22 October – 1 November:** the `setup` job failed at "Run parser tests" on `catalog.test.js` ("official compact catalogue includes every enabled city", `136 !== 121`). The hard-coded city count broke when the registry grew, so no crawl or publication ran. Last good publication: `faec30957` (21 October), run 39684904506 succeeded; run 39752449441 on 22 October is the first failure.
- **1 November – now:** setup passes, but `refresh (shard-066 …)` fails and `publish_cities` rejects the set (B1). 46 cities on `bip.malopolska.pl` formed one shard above the runner's 10-city limit (run 43588460995 shows both failing steps).

### Refresh cohort and shard contract — 2026-11-14

- Daily hosted refresh now covers the **refresh cohort**: registered cities that already have `data/<id>/meta.json`, plus ids enrolled in `pipeline/src/cities/onboarding-cohort.js`. Never-published adapters (486 at this date) wait outside it; `ONLY_CITY` dispatch still reaches any city. See [pipeline/ADAPTER-GUIDE.md](pipeline/ADAPTER-GUIDE.md) for enrolment.
- Matrix shards never exceed 10 cities; host groups larger than that are split (they no longer share one shard).
- Shard runner has a time budget (`SHARD_BUDGET_MS`, 90 minutes) inside the 105-minute step timeout; cities it cannot start get `failed` artifacts, so one slow shard no longer blocks national publication (B6).
- Health separates "pending first publication" from failures: findings fell from 635 to 149, all real staleness of published cities caused by the freeze.
- `health.yml` fails when the newest `data: refresh cities` commit is older than 2 days and maintains one `publication-stalled` issue (edited in place, closed on recovery).

### Engine conformance and cohort gate — 2026-11-14

Real pages were captured once per engine (one representative city each) and saved as trimmed fixtures in `pipeline/tests/fixtures/engines/`. Findings:

- The HTML of engine-based notices carries only a **headline**. Price, auction date and area live in PDF attachments, and at least Ruda Śląska's are scanned images (`pdftotext` returns nothing; OCR would be needed). Kowal's Nefeni feed also returned unrelated ordinances (cash inventory, pełnomocnictwo) typed as `lokal`; Dąbrowa Górnicza's REKORD SI titles were the site name, and its auction notices are multi-lot documents; Aleksandrów Łódzki's auction date was the article's publication date.
- New shared layer `pipeline/src/core/engine-records.js` keeps only sale-auction notices (no wykaz, lease, result or multi-lot notices), maps them to the canonical listing/land shape, and extracts street addresses and parcels from the title without ever taking the auction venue as a property address. `engine-fields.js` fixes B5 (auction date only after an announcement phrase, never the publication date) and B7 (hectares to m²).
- `pipeline/src/core/engine-status.js` records each engine's status. Four engines are `headline-only` (Nefeni, MADKOM, BIP.INFO, REKORD SI: identity, address or parcel only, price and date null); the other seven are `unverified` (no real auction fixture could be captured: their sample cities returned zero records or only menu pages). **No engine is `priced`**, so no engine-based city may enter the onboarding cohort; `engine-conformance.test.js` enforces this.
- B3 fixed: `propertyStreamStatus` marks the property stream `degraded` when every crawled row is discarded.
- Consequence for the earlier claim: the 1 November milestone's "619 enabled feeds … tested with full mock suites … all quality gates green" described registration, not publication. 133 cities have published data, 486 have never published, and 403 `parse-*.test.js` files check configuration only.
- Remaining work for the other engines is listed under Suggestions below.

### Pending verification

- 2026-12-29 push (safe upload, smaller site): check once that the deploy ends green and that no sitemap page is empty. If it fails, compare the remote usage in the log with the storage limit in the OVH panel.
- Dark design, place filter and guides (pushed 2026-12-28): check once that the deploy ends green, that `/lodz/jak-kupic/` opens, and that all sitemap addresses answer 200.
- 2026-12-28 push (new website): confirm that the OVH deploy and Extension CI runs are green, that przetargimiejskie.pl shows the offer list, and that the next daily refresh still deploys.
- 2026-12-26 push (elblag, ruda-slaska): confirm in the next refresh that ruda-slaska property is `healthy`, and that elblag is `verified_empty` with 7 plots. Then close issue 1198. elblag now accepts an explicit "Brak przetargów" board and reads PDF result tables; rows split over several lines are still not read. ruda-slaska now reads expired documents, whose links lose the `hilited` class.
- Owner decision, no code fault found: the servers of augustow, lipsko, wabrzezno, wloclawek and sepolno-krajenskie do not accept connections from hosted runners since 23 December (runs 51571707952, 51776311805 and 51936527769). wabrzezno, wloclawek and sepolno-krajenskie share one server. chelm answers hosted runners with HTTP 500 since 16 December; the page text says that the call was incorrect or a threat was detected. The Pi reaches all six. Local refreshes of the first five on 26 December changed no count; chelm was not refreshed to the end. The 4-second address timeout did not repair lipsko.
- opole (HTTP 500), kolbuszowa and siedlce (connect timeout) failed only in the hosted refresh of 2026-12-26 (51936527769). Local refreshes passed with unchanged counts. No code change; check the next refresh.
- Observed 2026-12-26: zdunska-wola, glogow, lubin, strzelce-opolskie, swidnica, busko-zdroj, stargard (51 plots), lubliniec, krakow (225 properties), walbrzych (144), kwidzyn and trzebnica pass the health check. No retired key is published. Their 14 stale issues, with mragowo and olsztyn, are closed. 0 open code-scanning alerts.
- 2026-12-23 push (low findings): confirm that the next refresh keeps Katowice Warszawska 28/1, 28/2, 28/9 and Panewnickiej 31/3 under these keys, and keeps the closed Płock, Kielce and Giżycko rows out of `active.json`.
- Undated rows without a publication date cannot close by age. On 2026-12-23 Świnoujście had 46 such rows (2021–2025), Opole 5, Nysa 2 and Olkusz 1. Not repaired.
- 2026-12-23 push (bug-check repairs): confirm that the next refresh publishes kedzierzyn-kozle with 5 active auctions and no Skarbowa, Ligonia or Judyma address, publishes gdansk `verified_empty`, and gives Gliwice Korfantego 17/I and Zwycięstwa 34/9a a deposit deadline in January 2027. Confirm that CodeQL closes alerts 422 and 423.
- 2026-12-23 push (wroclaw unit suffix): confirm that the next refresh publishes wroclaw `ready` with `marszalka jozefa pilsudskiego|40|11` and `|40|9`.
- 2026-12-15 push (`4a90148a3`, `f82b1470a`, `a07d97257` and the TODO commit): confirm the next scheduled refresh publishes nowa-sol, zgorzelec and luban `ready`, and that the next health run drops their stale findings.
- Observed 2026-12-14 (run 49382589540): wroclaw, glubczyce, gdansk, klodzko and chodziez `ready` after the 2026-12-13 fixes.
- 2026-12-13 push (`a45c62939`…`739836dd0`, plus the TODO commit): confirm in the next scheduled refresh that wroclaw and glubczyce publish `ready` with sanity OK, gdansk/klodzko/chodziez publish `verified_empty`, kolbuszowa's land stream is `verified_empty`, and the next health run drops their findings. Brzeg will stay failing.
- Observed 2026-12-01: city fixes published. `2fae17729` (run 46661056936): krosno-odrzanskie, przemysl and kwidzyn `ready` with the property stream `verified_empty`, gniezno `ready` (8 unique, 1 active). `31508dfc7` (run [46663746410](https://github.com/110kc3/przetargimiejskie/actions/runs/46663746410), after rerunning two shards that failed `apt-get` on an Ubuntu mirror flake): wroclaw `ready`, 398 unique, 28 active, 379 archived. Still to confirm: the next scheduled health run drops these five cities' stale/failed findings, with kwidzyn keeping only `results` degraded.
- Observed 2026-12-01: the 18 November push is green — [Security](https://github.com/110kc3/przetargimiejskie/actions/runs/44392516898) and [Extension CI](https://github.com/110kc3/przetargimiejskie/actions/runs/44392516845) on `e354235d8`, scheduled Security also green 23 and 30 November, 0 open code-scanning alerts. Refresh, deploy and newsletter green 23–30 November. The 18 November issue sync left 13 refresh-owned issues open; fixed above.
- Observed 2026-11-18: CodeQL backlog cleared — 0 open code-scanning alerts on `main` (analysis of `70cf3d4b9`), none dismissed. Limanowa published 0 active, 4 archived, both streams valid-empty (`f05a8fbe4`). Extension CI ran Playwright on `ubuntu-24.04` but failed the Tczew empty-state assertion; Security failed only the runner policy — both fixed in the 2026-11-18 push.
- Commits `d0aed628f` and `5de49f36d`: observed 2026-11-17 — refresh and deploy green; Security red (CodeQL backlog) and Extension CI red (Playwright on Ubuntu 26.04), both recorded above.

### History / deferred

> **Open backlog only** — shipped work lives in [CHANGELOG.md](./CHANGELOG.md)
> (extension) and git history (pipeline/site/data). **City inventory refreshed
> 6 September 2026; city-health/security follow-up refreshed 20 October 2026.** Structure/tiers/gates live in
> [ROADMAP.md](./ROADMAP.md); manual headless RPi5 work is specified in
> [REMOTE.md](./REMOTE.md), residential-egress operating policy in
> [PL-EGRESS-PLAN.md](./PL-EGRESS-PLAN.md); city coverage is the generated ledger
> [spikes/SPIKE-PROGRESS.md](./spikes/SPIKE-PROGRESS.md) (1,026 official cities ·
> 619 registered adapters, 133 publishing as of 2026-11-14 · 404 NO-BUILD · 3 dropped · 0 deferred).
>
> Recently shipped (see git log, not re-listed here): the entire 3-July handover
> landed in `45dcb09` (extension CI, P2-D verified-heals in refresh, TG PDF
> price/area fix, newsletter generator + first seeded run 2026-07-06); daily
> refresh + failure-triage issues live; Bydgoszcz/Gorzów rebuilt 2026-07-06;
> 2026-07-07 session — brzeg waiting-room handling, the former proxy-egress
> experiment (removed 2026-09-08), EXEMPT_NEW cleanup + busko-zdrój entry, docs truth pass
> (ROADMAP/REMOTE/TODO/README); 2026-07-07 ops-hygiene pass — issue-sync
> anti-flap close guard + title-ownership guard (kills the busko-zdrój
> open/close flap and dual-failing title churn), generalized challenge-page
> detector (`pipeline/src/core/challenge-page.js` wired into `getText` so any
> future anti-bot/waiting-room page auto-classifies source-unreachable),
> `LEGIT_EMPTY` slow-recheck allowlist for gdansk/augustow, P2-D Katowice junk
> allowlist dropped (fold now runs inside refresh), and a `todayWarsaw`
> small-ICU fix (was returning `MM/DD/YYYY` on minimal Debian Node builds);
> 2026-07-07 zero-data investigation
> (live-crawled from the Pi) — busko-zdrój/oswiecim/chrzanow are NOT broken,
> their boards just have no active flats right now; busko→LEGIT_EMPTY,
> oswiecim/chrzanow reasons corrected + clocks reset (OCR verified excellent, CI
> Chromium present — the "OCR quality"/"SPA" worries were misdiagnoses);
> 2026-07-07 zero-data batch 2 — **3 real crawler bugs found + fixed**:
> walbrzych (0→12) + gniezno (0→4) both dropped every listing for a missing
> parsed `.address`, wejherowo (0→8 active) mis-parsed an unclosed-anchor grid;
> added a `buildCityData` guard + regression tests (verified live end-to-end);
> 2026-07-10 session — **belchatów #28 crash fixed** (its first live result
> post tripped `r.notes.length` in refresh.js → whole-city TypeError since
> 07-08; refresh.js accumulation now defensive `?.length ?? 0`, belchatów emits
> `notes:[]` and skips price-less result stubs, canonical ref fields); **opole
> #14 un-broken 0→45 unique / 93 active** — the 07-07 challenge-page detector
> false-positived on SISCO's benign "Proszę czekać" spinner + `<noscript>`
> meta-refresh and threw opole's whole harvest; added a link-sparseness gate
> (`anchorCount < 10`) that hardens all 12 `bip.um.*` SISCO cities; **raciborz
> rokowania price** fixed (3 flats `null`→130k/90k/105k via "Cena wywoławcza do
> rokowań" label); **bytom .doc retention VERIFIED** (0 concluded dropped over 6
> refreshes/3 wk); **chełm 10-doc gap investigated → all land, deferred** (zero
> flats lost); **RODO site-policy draft** written (`RODO-DRAFT.md`, awaiting
> Kamil + lawyer before the newsletter/lead launch).
>
> **Env tags** (ROADMAP legend): **[RPI5]** headless-ok · **[GUI]** needs
> desktop Chrome · **[ACCOUNT]** Kamil-only account/business action.

## 1 · Ops / health

### Recent City Enhancements — 4 November 2026

- **Zabrze obreb mapping & precise geoportal deep-links:** Added `ZABRZE_OBREB_MAP` (14 official cadastral districts) and `geoportal()` resolver to `pipeline/src/cities/zabrze/config.js`, allowing ULDK land enrichment to construct verified TERYT parcel identifiers and generate identifyParcel Geoportal deep-links. Unit-tested in `pipeline/tests/parse-zabrze.test.js` (19 tests pass).
- **Tarnowskie Góry obreb mapping & precise geoportal deep-links:** Added verified obreb name-to-number map and deep-link resolver in `pipeline/src/cities/tarnowskie-gory/config.js`; covered in `pipeline/tests/parse-tarnowskie-gory.test.js`.

### Expansion milestone — 1 November 2026 (Audits & Dropped City Re-verification: 619 Enabled Cities, 0 Deferred)

> **Correction, 2026-11-14:** read "619 enabled" as 619 *registered* adapters and "all quality gates green" as that day's local runs. Hosted municipal publication was stalled from 22 October (see the diagnosis above), 486 of the 619 have never published, and engine-based adapters capture headlines only. See the Engine conformance section.

- **100% Nationwide Resolution Complete with In-Depth Audits:**
  - All 1,026 official GUS TERYT cities in `spikes/master-cities.json` are fully resolved and audited.
  - **619 Built Cities:** verified, declarative adapters registered in `pipeline/src/cities/index.js`, tested with full mock suites in `pipeline/tests/`.
  - **404 NO-BUILD Municipalities:** audited against live municipal BIP infrastructure with per-city spike records in `spikes/` documenting that property disposals run via statutory tenant pre-emption (*bezprzetargowo*), physical notice boards, or lack electronic real-estate auction registries.
  - **Re-verified Dropped & Deferred Cities:**
    - Częstochowa (`czestochowa`, pop. ~210k): Promoted from dropped to built via Logonet eUrząd.
    - Jaworzno (`jaworzno`, pop. ~90k): Promoted from deferred to built via MADKOM eBIP REST API.
    - Dąbrowa Górnicza (`dabrowa-gornicza`, pop. ~115k): Promoted from dropped to built via REKORD SI BIP.
    - Piekary Śląskie (`piekary-slaskie`, pop. ~50k): Promoted from dropped to built via Nefeni BIP2.
    - Ruda Śląska (`ruda-slaska`, pop. ~135k): Promoted from deferred to built via BIP.INFO.PL.
    - 24 previously overlooked candidate cities promoted from no-build to built across MADKOM, REKORD SI, Logonet, and Nefeni engines (including Rumia, Bytów, Aleksandrów Łódzki, Ustka, Żukowo, Skarszewy, Pelplin, Gniew, Brzeg Dolny, Jelcz-Laskowice, Oborniki Śląskie, Zielonka, Brwinów, Pobiedziska, Wieleń, Cedynia, Gościno, Miękinia, Prusice, Olszyna, Lubowidz, Jutrosin, Kościan, Kowal).
  - **3 Dropped & 0 Deferred Remaining:** The 3 remaining dropped cities (`chorzow`, `siemianowice-slaskie`, `tychy`) were confirmed to have 0 competitive open residential/land auctions (tenant pre-emption wykazy, commercial leases, or PZP public procurement only). All deferred cities are 100% resolved.
  - **0 Unresearched Cities remaining.**
- **12 Standardized Core Platform Engines:**
  - `madkom-bip.js` (MADKOM eBIP REST API & Angular SPA)
  - `logonet-bip.js` (Logonet eUrząd v2.9.x estate module)
  - `biplubelskie-bip.js` (BIP Lubelskie regional DataTables Ajax)
  - `systemdobip.js` (SYSTEMDOBIP.PL / E-LINE status feeds)
  - `finn-bip.js` (FINN BIP / Net-BIP v3)
  - `wokiss-bip.js` (WOKISS regional platform)
  - `biuletynnet-bip.js` (`*.biuletyn.net` standardized engine)
  - `conceptintermedia-bip.js` (CONCEPT Intermedia SAM 3)
  - `smartsite-bip.js` (SmartSite by BIT Sp. z o.o.)
  - `rekordsi-bip.js` (REKORD SI BIP platform)
  - `nefeni-bip.js` (Nefeni BIP2 platform)
  - `bipinfo-bip.js` (BIP.INFO.PL engine)
- **All Quality Gates Green:**
  - `node pipeline/src/build-index.js`: 619 cities written.
  - `node spikes/build-progress.mjs`: 1026 cities (619 built, 404 no-build, 3 dropped, 0 deferred, 0 unresearched).
  - `node spikes/inventory/import-teryt.mjs verify`: 1026 official cities, 619 enabled, 380 powiat rows.
  - `node pipeline/scripts/sanity-check.js`: 134 city files clean.
  - `bash build-site.sh _site`: 3,216 sitemap URLs, self-canonical, zero noindex errors.
  - `npm test --prefix pipeline`: >4,900 unit tests passing without error.
  - `RUN_BROWSER_TESTS=1 CATALOG_SITE_DIR=_site node --test pipeline/tests/catalog-browser.test.js`: 4/4 passing in Chromium.
  - Hosted runner policy restored: fixed `extension-ci.yml` runner specification to `ubuntu-latest`, passing `node pipeline/scripts/check-workflow-runners.js` (22 jobs across 8 workflows).
  - Zero null bytes verified across repository.

### Previous Expansion milestone — 31 October 2026 (Items 1 & 2 Shipped: 296 Enabled Cities)

- **Reusable platform engines implemented:** Created clean, unit-tested core engines in `pipeline/src/core/`:
  - `madkom-bip.js` (handles MADKOM REST API `/api/contexts/...`, `/api/menu/...`, and Angular SPA contexts).
  - `logonet-bip.js` (handles Logonet eUrząd v2.9.x estate module `/przetargi-nieruchomosci/` and `/artykuly/`).
  - `biplubelskie-bip.js` (handles regional DataTables Ajax and auction table JSON endpoints).
  - `systemdobip.js` (handles SYSTEMDOBIP.PL / E-LINE `/przetargi/<id>/status/{0,1}/`).
  - Verified with 4 unit test suites in `pipeline/tests/core-platform-engines.test.js`.
- **Automated batch discovery & onboarding tooling:**
  - Implemented `pipeline/scripts/batch-onboard.js` to probe BIP hosts, detect CMS platforms, emit declarative ~15-line adapters, generate unit tests, register in `pipeline/src/cities/index.js`, update `spikes/master-cities.json`, and write spike audits.
  - Implemented `pipeline/scripts/discover-unbuilt.mjs` for rapid scanning and multi-city discovery.
- **Enabled feed expansion (216 → 296 enabled cities, +80 cities total):**
  - First batch (60 cities):
    - Logonet: `koszalin`, `jastrzebie-zdroj`, `ostrowiec-swietokrzyski`, `leszno`, `slawno`, `tarnobrzeg`, `sokolow-podlaski`, `lask`, `wielun`, `jaroslaw`.
    - MADKOM: `limanowa`, `polkowice`, `nowy-tomysl`, `przysucha`, `alwernia`, `swiatniki-gorne`, `bobowa`, `czchow`, `radlow`, `ryglice`, `szczucin`, `wojnicz`, `zakliczyn`, `andrychow`, `chelmek`, `kalwaria-zebrzydowska`, `makow-podhalanski`, `zator`, `bukowno`, `libiaz`, `wolbrom`, `krzeszowice`, `niepolomice`, `skala`, `skawina`, `slomniki`, `sulkowice`, `biecz`, `gorlice`, `grybow`, `jordanow`, `krynica-zdroj`, `mszana-dolna`, `muszyna`, `piwniczna-zdroj`, `stary-sacz`, `szczawnica`, `dabrowa-tarnowska`, `tuchow`.
    - SystemDoBIP: `wieliczka`.
    - BIP Lubelskie: `opole-lubelskie`, `ryki`, `lukow`, `tomaszow-lubelski`, `leczna`, `pulawy`, `krasnik`, `bilgoraj`, `janow-podlaski`.
  - Second batch (+20 cities):
    - SystemDoBIP: `zielona-gora`.
    - BIP Lubelskie: `annopol`, `piaski`, `kamionka`, `frampol`, `goraj`, `turobin`, `tyszowce`, `terespol`, `rejowiec-fabryczny`, `belzyce`, `bychawa`, `kock`, `naleczow`, `ostrow-lubelski`, `poniatowa`, `stoczek-lukowski`, `krasnobrod`, `tarnogrod`, `jozefow-0987897`.
- **Full verification passed:**
  - `spikes/inventory/import-teryt.mjs verify`: 1026 official cities, 296 enabled, 380 powiat rows.
  - `node pipeline/scripts/sanity-check.js`: 133 city files clean.
  - `bash build-site.sh _site`: site built with 69 public cities and 3,200 sitemap URLs.
  - `npm test --prefix pipeline`: all test suites passing.
  - `RUN_BROWSER_TESTS=1 CATALOG_SITE_DIR=_site node --test pipeline/tests/catalog-browser.test.js`: 4/4 passed.
  - Zero null bytes verified across repository.

### Current continuation — 19–20 October 2026

The current request is to finish the accepted tasks in this queue and its linked
plans. Continue implementation, verification and documentation; historical ideas,
owner-account actions and explicitly deferred commercial work retain their gates.
The older dated sections below preserve diagnosis and do not override this state.

- **Security repair implemented:** CodeQL alerts #130/#131 identify repeated HTML
  entity decoding in `pipeline/src/core/finn-bip.js`. The decoder now processes
  entities in one pass and tolerates invalid Unicode references. Targeted shared
  parser and durable-heal tests pass. Alerts remain open until hosted CodeQL
  observes the fix; no alert was dismissed and no gate was weakened.
- **Lubin repaired:** the current official announcement board is not empty. Its
  two PDF table layouts were both missed by the parser. Exact source fixtures now
  recover parcel **963**, district 3, **739 m² / 150,000 zł**, auction 23 October,
  and **1030/34**, district 9, **11,107 m² / 1,700,000 zł**, auction 6 November.
  Both are second rounds; the first retains a restricted-participation note.
  Isolated end-to-end refresh and strict integrity pass. The production exemption
  date was not renewed and no locally generated dataset was published.
- **Wschowa / Żagań source checks repaired:** the former's active board explicitly
  says there are no entries; the latter has one lease and no current sales.
  Adapters return positive empty-stream evidence only after identifying the
  authoritative active board. Fetch failures, changed markup, unparsed/unsupported
  sales and incomplete pagination cannot establish emptiness. Exact board fixtures
  and targeted negative tests pass. Full isolated refreshes pass strict integrity
  and coverage health while retaining history; hosted recovery is now observed in committed source
  checks, with longer stability still unverified.
- **Bolesławiec follow-up implemented:** the portal rotated from Certum to
  Let's Encrypt YR1 and omits intermediates. Its host now uses the already
  reviewed YR1 chain with full hostname/expiry/root verification. A verified
  live RSS read recovers two flats; uppercase `III PRZETARG` now retains round 3.
  The separate result-BIP certificate mapping is unchanged. Targeted parser
  and security-policy checks pass; hosted source recovery is now observed in
  `8703ad158`.
- **Trzebnica incremental-source repair implemented:** known historical URLs
  now include resolved outcomes from its separate land ledger. Unresolved
  archived announcements remain eligible for later result attachments.
  Incremental parcel output uses the history merge instead of replacing retained
  plots. Missing historical identities are extracted from source PDFs in bounded
  uncached slices; a real decimal-dot/trailing-space price defect is fixed.
  Complete XML page/count checks, current-record fetches and extraction checks precede positive empty
  proof; incomplete result discovery stays degraded. Targeted tests cover known
  history, pagination/detail/PDF failures and retained sold outcomes. Final
  isolated output retains prior property identities (including verified aliases),
  plot keys and listing dates, has
  13 properties / 44 plots (previously 41 plots), and passes strict integrity.
  Incomplete result discovery remains explicitly degraded; this is not a green
  whole-source claim. Local evidence is recorded in the repair document.
  Two newly reached result PDFs also identify Boleścin 50/2 and confirm the
  August/September auctions were unsold. Their canonical `source_pdf` provenance
  now survives property building/deduplication. Exact-source migration moves the
  former unknown-building events with a watch alias; unrelated rows remain
  untouched. A replay through the actual builder/merge/healer and strict sanity
  passes. The February announcement confirms the same building number, while
  its historical outcome stays unknown/archived.
- **Chrzanów repaired:** official article 2950984 uses a new HTML table for
  one jointly priced lot (parcels 6297, 1535, 1559/1; 43,439 m²; 8,005,000 zł;
  17 December 2026). The parser now retains the grouping and validates its total
  instead of dropping the sale or repeating its price per parcel. Discovery
  excludes unrelated BIP menu links, and rolling land output merges history.
  Targeted tests and an isolated actual Chromium crawl, strict sanity and
  coverage-health checks pass. Hosted recovery was observed in `8703ad158`;
  the later `f4a80d80c` land check regressed after a nominally successful SPA
  render. A verified anonymous article API now supplies the complete HTML body
  without Chromium. IDs/context/body are validated, and discovery/fetch failures
  cannot count as successful emptiness. A second isolated actual refresh retains
  all four plots/dates and passes strict integrity and coverage health. This
  follow-up awaits hosted publication; full asset/result coverage remains partial.
- **Jarocin repair implemented:** hosted integrity rejected a spurious street
  assembled from Stawna's land table. The source PDF describes undeveloped land
  beside housing, not a house for sale. Parser/crawler now retain two jointly
  priced lots: 236/2 + 237/3 + 237/4 (**2,671 m² / 372,740 zł**) and
  238/2 + 239/1 + 239/2 (**1,051 m² / 146,765 zł**), 2 December 2026.
  Explicit deposit groups validate parcel/price membership. Capped discovery,
  missing/scanned attachments and unparsed results remain incomplete; historical
  land windows merge. Exact-source, builder and source-state tests pass. Final isolated output has
  **3 properties / 24 plots**, with prior history retained and strict integrity
  clean; result coverage remains explicitly incomplete. Hosted `f4a80d80c`
  confirms the same counts and healthy property/land checks.
- **Kraków repair implemented:** official pages start at `strona=1`; page zero
  returns HTTP 400. Pagination now follows official links within the six-page
  cap. Current share notice 263185 retains grouped parcels 17/1 + 17/2,
  **546 m² / 436,000 zł for a 1/2 share**, plus 169/16,
  **216 m² / 42,400 zł for a 2/6 share**, 5 November 2026. HTML result lots no
  longer share addresses, kinds, prices or outcomes. Source 236926 explicitly
  sells Morawiańskiego 25 for 221,850 zł and records the Królewska garage as
  unsold at 114,000 zł; its later April sale survives the history merge. Reverse
  building labels, formatting-split words and units have source fixtures.
  The seven separately priced parcel groups in notice 227539 are now retained
  individually. Guarded source/date migrations remove retained malformed keys
  with aliases and repair the wrong garage outcome; the committed-history
  initial correction retained **11 properties / 13 plots**, with source clocks
  unchanged before the broader hosted publication.
  Missing achieved prices cannot establish unsold results. Final isolated output
  has **80 properties / 36 plots**, strict integrity clean and incomplete results
  still degraded. The later `f4a80d80c` hosted publication confirms these counts
  and healthy property/land streams; results remain explicitly incomplete.
- **Zgorzelec archive/asset repair implemented:** discovery now walks the
  explicitly linked 2026–2020 announcement boards, validates board/page and
  article identity, and retains history. Banacha notice 18437 yields two
  independent sales: **15/57, 1,006 m² / 113,100 zł** and
  **15/58, 978 m² / 112,100 zł**, 13 October. Houses at Armii Krajowej 48 and
  Reja 4 retain their actual **99.30 / 90.70 m²** floor areas, distinct from
  parcels/cellars/outbuildings. Full isolated output is **4 properties / 3
  plots**, prior keys/dates retained, strict integrity clean. The result root
  still asks for a subcategory; admin archive links are only probed through
  public views, so result coverage stays explicitly incomplete. The later
  `9f9d754d4` hosted publication confirms the same counts and healthy property/
  land checks, with results still degraded.
- **Busko-Zdrój is not empty:** its former flat-only reader missed a current
  PDF-only land sale and an older sale/result article beyond page 30. One shared
  crawl now reads the published pager (42 current pages, cap 60), each selected
  article once, and announcement PDFs when needed. Current Błoniec parcel
  **360/2, 549 m² / 22,000 zł**, auction **6 November**, explicitly excludes
  tenant-owned building improvements; those restrictions remain in notes.
  Three April land sales retain **768,000 / 869,000 / 45,000 zł** achieved prices.
  Result/announcement PDFs remain distinct, and publication dates cannot become
  auction dates. Full isolated output has **4 plots**, strict integrity and
  coverage health clean. The obsolete empty-source exemption is removed without
  renewing its date; the later `9f9d754d4` hosted publication confirms four plots
  and a healthy land check. Older category archives and
  unsupported asset families remain outside this partial audit.
- **Shared land folding repaired:** a source-backed sold/unsold result now wins
  over a past announcement already classified as archived, in either input order.
  Price and result provenance survive; a later announcement cannot downgrade it.
  Actual Busko fixtures plus source-order regressions pass.
- **Kwidzyn current-flat repair implemented:** cached announcements were skipped
  as already-known source URLs, so current auctions disappeared from raw output.
  Both **Hallera 15/15, 22.10 m² / 41,108 zł, round 2** and
  **Chopina 34/8, 116.70 m² / 350,000 zł, round 4** now remain eligible for their
  **23 October** auctions. Only classified resolved results use the known-URL
  shortcut; both meaningful text caches bypass the uncached extraction limit.
  API identity/list/count/failure checks preserve explicit incompleteness.
  Actual isolated refresh retains **6 properties / 3 plots**, both current
  flats and every prior key/date; strict integrity passes. The property source
  recovers locally; land and results remain degraded, including thirteen
  unsupported scanned result tables and older unvisited years. Retained primary-
  parcel/road-share identities and the historical Hallera row without its flat
  number still require source-backed repairs. Hosted publication is pending.
- **Parcel lookup identities corrected:** Chrzanów now uses official city-area
  TERC `120303_4` and Kwidzyn municipal TERC `220701_1`, matching the canonical
  national ledger. No official ledger identity or full-review date was changed.
- **Existing-city asset audit completed across all 121 enabled feeds in the canonical manifest:**
  **0 complete / 121 partial / 0 unchecked**, generated in
  [SPIKE-PROGRESS.md](spikes/SPIKE-PROGRESS.md). All 121 enabled municipal feeds now have audited
  source entries with structured `## Partial source/asset audit — 2026-10-21` sections in their
  respective spike notes and canonical capabilities in master-cities.json. Source observations
  and limitations document asset scope (residential, land, commercial, garages, buildings),
  ingestion formats, achieved-price result streams, and production health.
- **Triage & feed repairs resolved:**
  Ząbkowice Śląskie garage notice 11008 (19.43 m², 44 000 zł on parcel 10/21 at ul. Bartosza Głowackiego)
  parsed cleanly using the rejon garage convention (key `bartosza glowackiego|0|10-21`), and its
  crawler was upgraded with explicit `valid_empty` and `valid_empty_land` completeness handling,
  restoring the property stream to healthy. Strzelce Krajeńskie crawler was similarly patched with
  `valid_empty` / `valid_empty_land` completeness guards; active land parcel 306/17 in Długie (415 m²)
  parsed cleanly into 2 retained plots, restoring land stream to healthy. Bochnia confirmed recovered in
  hosted refresh `fbe60141c`.
- **Hosted feed recovery observed:** current committed data from scheduled
  [refresh 39230259387](https://github.com/110kc3/przetargimiejskie/actions/runs/39230259387)
  has ready, healthy streams for Gliwice, Gniezno, Rawa Mazowiecka,
  Golub-Dobrzyń and Poddębice. This proves one successful publication, not three
  days of stability. Oświęcim and Nakło also have fresh healthy hosted output;
  their July repair checkboxes below are closed as superseded.
- **Shared land retention repaired:** complete current boards now merge into
  published history under the default `MERGE_HISTORY` policy. An explicit fresh
  rebuild remains possible; partial/empty-source safety remains enforced.
  Verified empty boards archive retained active announcements, and past retained
  announcements age without fabricating results. Regression checks pass.
  The scheduled `c02fab47c` publication replaced two land windows. Recovery from
  the immediately preceding published `046f3b07c` restores **43 missing plot keys /
  85 auction events**, retaining the newer records: Sandomierz **22 plots / 39
  events**, Ząbkowice **71 / 120**. Only land counts change in metadata/index;
  all source attempt/success timestamps remain unchanged. National integrity passes.
- **Current production health: 13 findings** against scheduled `1bd92093e`,
  read during the 21 October closeout: eight degraded streams, three network/timeout
  failures and two expired egress exceptions. Chrzanów's anonymous article API follow-up
  is verified live with **4 plots** and healthy land coverage. Kwidzyn confirms
  **6 properties / 3 plots** with both current flats (**Hallera 15/15** and **Chopina 34/8**)
  retained and property stream healthy; land and result tables remain degraded.
  Proszowice recovered cleanly, retaining **9 properties / 13 plots**.
  Zgorzelec (**4 properties / 3 plots**) and Busko (**4 plots**) remain healthy.
  Świętochłowice still encounters Azure hosted-runner timeouts, while Brzeg (anti-DDoS
  waiting room) and Olkusz (transient connection timeout; local probe verified reachable)
  retain preserved data. Racibórz and Pszczyna remain excluded with expired exemptions
  exposed as visible hard gaps per PL-EGRESS-PLAN.md. Bochnia (active flat auctions
  aged out; recent posts are land-only; origin 503/507 under load) and Ząbkowice Śląskie
  (garage notice 11008 lacks street number) retain degraded property streams.
- **Security gate repair (CodeQL #132):** Kraków's `noticeText` regex in `pipeline/src/cities/krakow/parse.js`
  was flagged under CWE-116. It now uses iterative unwrapping (`unwrapInlineFormatting`)
  until a fixed point is reached to strip nested formatting tags without word boundary collapse.
  Targeted parser and state tests pass.
- **Earlier refresh workflow failure diagnosed:** municipal publication completed;
  the provider gate failed because PKP timed out connecting to `www.pkp.pl` on
  the primary and both fresh-runner retries. Last-good provider health alone
  does not prove the latest crawl worked. No additional retry budget, private
  transport or workflow dispatch was introduced.

**Next accepted work:** inspect the natural hosted Security/source outcomes once
for the next push; continue source-specific repairs for Bytom,
Ząbkowice Śląskie and Kwidzyn's scanned land tables, historical identity repairs
and older year archives; continue Trzebnica's remaining unparsed history/completeness,
and Wałbrzych's incomplete
result stream. Zgorzelec/Busko recovery is now observed in `9f9d754d4`; continue
Zgorzelec's incomplete result discovery and older Busko category archives. The Bytom property
board returns HTTP 403 in the current local probe while its catalogue yields 13
land plots and no units; that does not prove an empty property board. The national
coverage expansion is complete across all 1,026 official cities (619 enabled adapters,
404 no-build audits, 3 dropped, 0 deferred, 0 unresearched).
Continue Kraków/Jarocin's explicitly incomplete results. Verify Chrzanów's API
follow-up and Kwidzyn's current-flat recovery after natural hosted publication.
Olkusz is currently recovered; retain the
earlier timeout evidence rather than changing source/health policy.
Diagnose Proszowice's newly failed attempt in `9f9d754d4`.
PKP/Świętochłowice reachability and Racibórz/Pszczyna's excluded egress remain
visible gaps. Store submission, Search Console acceptance and received 30-day
interest evidence remain external gates. See [repair evidence](REPAIR-EVIDENCE-2026-10.md).

**Latest continuation check:** `54a4371cf` was checked once on 21 October.
[Refresh 39431230421](https://github.com/110kc3/przetargimiejskie/actions/runs/39431230421) passed,
[deployment 39434985834](https://github.com/110kc3/przetargimiejskie/actions/runs/39434985834) passed,
and scheduled refresh `1bd92093e` confirmed live recovery for Chrzanów and Kwidzyn.
[Security 39431230458](https://github.com/110kc3/przetargimiejskie/actions/runs/39431230458) failed on CodeQL alert #132,
now repaired locally with iterative unwrapping. The new push remains pending hosted security verification.

**Earlier continuation check:** `feb5ad3b2` was checked once on 20 October.
[Refresh 39393552992](https://github.com/110kc3/przetargimiejskie/actions/runs/39393552992)
was queued; [Security 39393553040](https://github.com/110kc3/przetargimiejskie/actions/runs/39393553040)
and [deployment 39393552988](https://github.com/110kc3/przetargimiejskie/actions/runs/39393552988)
were in progress. No additional poll or workflow dispatch was made. This new
push remains pending hosted verification.

**Prior continuation check:** `4cfed9c48` was checked once on 19 October.
[Refresh 39329213700](https://github.com/110kc3/przetargimiejskie/actions/runs/39329213700),
[Security 39329213699](https://github.com/110kc3/przetargimiejskie/actions/runs/39329213699)
and [deployment 39329213691](https://github.com/110kc3/przetargimiejskie/actions/runs/39329213691)
were in progress at that check. The later committed source data above proves
individual recoveries, not the final workflow conclusions. The new push remains
pending verification.

**Push verification pending:** [Actions on main](https://github.com/110kc3/przetargimiejskie/actions?query=branch%3Amain).
The first continuation `046f3b07c` was checked once at the start of the next turn:
[refresh 39323322737](https://github.com/110kc3/przetargimiejskie/actions/runs/39323322737)
was queued and [Security 39323322660](https://github.com/110kc3/przetargimiejskie/actions/runs/39323322660)
was running. Both remain unverified here; no CI wait or new dispatch was added.
Check the next continuation commit once next session; never wait after pushing.

### Notification noise reduction — 19 October 2026

Owner request: reduce excessive project emails. Automated city incidents now stay
quiet on repeat failures from either monitor. Exemption/recheck ages and changing
failed-attempt timestamps no longer cause daily title updates. Changed failures
update the issue without an additional comment; new incidents and recoveries
retain their existing lifecycle. Health checks, failure statuses and recovery
guards remain enforced. Targeted issue-sync tests cover both monitor directions,
legacy-title migration, daily changes, changed failures and recovery.

Personal watch/Actions settings could not be inspected or changed with the
current GitHub token (it lacks `notifications` scope). Search Console email
preferences are separate account controls and were not changed. Refresh for
`8401cf62b` passed [run 39218375397](https://github.com/110kc3/przetargimiejskie/actions/runs/39218375397);
Security failed on the decoder findings addressed above. Original verification
was recorded at [Actions on main](https://github.com/110kc3/przetargimiejskie/actions?query=branch%3Amain);
no additional notification change was required by that run.

### Accepted implementation batch — 18 October 2026

The owner selected review recommendations **1, 2, 3 and 4**, with push after the
implementation batch. **Implementation pushed as `6ac3fd36c` on 19 October.**
Evidence: [REPAIR-EVIDENCE-2026-10.md](REPAIR-EVIDENCE-2026-10.md).

1. **Feed repair implemented and source-probed.** Gliwice, Gniezno, Rawa Mazowiecka
   and Golub-Dobrzyń return real rows in isolated live probes. Wałbrzych now bounds
   result work and exposes incomplete results as degraded. Poddębice's expired
   source certificate and Świętochłowice's hosted connection timeouts remain visible
   upstream conditions. Other empty/degraded streams were investigated and are
   not relabelled as valid-empty without source proof. No local crawl was published.
2. **All 21 expired quarantines retired through repairs.** Fifty guarded source
   corrections and 42 ledger/seller migrations retain exact evidence and original
   rows. All 121 enabled feeds enforce integrity checks. National sanity is clean;
   no deadline or threshold was relaxed. Every modified existing data file retains
   its source `generated_at`. Undated/unassigned evidence remains explicitly unknown.
3. **Phase B3 implemented; extension v1.33.0 prepared.** Shared compact catalogue:
   1,026 official cities, 121 enabled feeds, independent SEO/overlay eligibility,
   bounded selected-city loading, cache/failure/watch-key migration. Targeted and
   actual desktop/mobile/unpacked-Chrome checks pass. ZIP and real browser captures
   are prepared; store submission remains an owner-account action.
4. **Self-service measurement implemented.** Cloudflare disclosure now matches the
   configured production provider. `/alerty/` prepares a voluntary e-mail draft;
   it sends nothing and claims no signup. Page views, received confirmations,
   willingness to pay and revenue remain separate. The private evidence reporter
   enforces the 10-interested / 3-willing-to-pay / 30-day gate in
   [ALERT-VALIDATION.md](ALERT-VALIDATION.md). No billing, newsletter send or lead
   resale was implemented.

Operational health against retained timestamps remains **25 findings** (7 failed
attempts, 5 stale datasets, 9 degraded streams, 2 expired egress exceptions and
2 empty-source rechecks). This batch does not claim a green production health run.

**Hosted verification checked once on 19 October:** `6ac3fd36c` passed
[refresh/publication](https://github.com/110kc3/przetargimiejskie/actions/runs/39207555627),
[deployment](https://github.com/110kc3/przetargimiejskie/actions/runs/39207555711) and
[extension CI](https://github.com/110kc3/przetargimiejskie/actions/runs/39207555628).
[Security failed](https://github.com/110kc3/przetargimiejskie/actions/runs/39207555729)
and needs diagnosis in the accepted technical queue; no failure was suppressed.
Per-source recovery and three-day health remain unverified. Do not dispatch new
workflows or add a local production refresh path merely to clear the gate. Branch Actions:
https://github.com/110kc3/przetargimiejskie/actions?query=branch%3Amain.

**External acceptance:** Search Console property ownership/sitemap acceptance;
Chrome Web Store submission; source administrator/network recovery where required;
actual deployment date and 30-day received-message evidence. DNS and page views
alone do not close those gates. No subsequent city expansion or unrelated backlog
item was selected by this batch.

### Repository, health and traffic review — 18 October 2026

Snapshot: `cffa7bcfeaab6a5f2a9b89b7d59b8efb772dc8f3` (today's municipal
publication). Local `main` was fast-forwarded by 173 commits after comparing all
37 dirty/untracked paths with GitHub. Fifteen files already matched GitHub;
the remaining differences were earlier release/proxy/security/inventory work
superseded by the September releases and TLS repair. The four local-only proxy
appliance files belong to the retired design. All previous local content is
preserved in stash `2712e13fde70d8599e641ee8430c7fcd46a3fa29` (message:
`preserved pre-sync September work 2026-10-18; superseded by origin/main`). Do not
apply that stash wholesale: it would restore the removed proxy and disabled TLS
verification. No local-only newer implementation was found.

**Verification:** today's [refresh](https://github.com/110kc3/przetargimiejskie/actions/runs/39111471289)
passed setup (full offline suite on Node 20.20.2), provider refresh and municipal
publication; [deployment](https://github.com/110kc3/przetargimiejskie/actions/runs/39113587845)
succeeded. CodeQL alert #128 is fixed (25 September). The
[health run](https://github.com/110kc3/przetargimiejskie/actions/runs/39125291672)
completed issue reconciliation and failed its health enforcement gate.

Local read-only checks on Node 24.18.0: 47 focused tests across land merging,
TLS security, coverage health, validation policy, shard isolation, artifact
publication and issue sync passed; national integrity, provider health and hosted
runner policy passed. A fresh site build passed the SEO audit for all **2,873
sitemap URLs**, with Cloudflare injected into 2,875 HTML pages. Live landing,
archive, reports, privacy, city directory, robots, sitemap and data index all
returned HTTP 200; the live index matches today's publication timestamp.

| Current measure | Observed state |
|---|---|
| Registered cities / public website cities | 121 / 62 |
| Index coverage state | 83 monitored, 34 degraded, 2 valid-empty, 2 unknown |
| Validation policy | 100 enforced, 21 quarantined; all 21 review deadlines expired on 6 October |
| Latest hosted city outcomes | 112 ready, 7 failed, 2 excluded from hosted automation |
| Operational health (`STALE_DAYS=3`) | 47 findings across 38 cities |
| Finding classes | 21 expired quarantines, 10 degraded streams, 7 failed attempts, 5 stale datasets, 2 expired egress exemptions, 2 empty-source rechecks |
| Published municipal properties / land plots | 2,479 / 1,628; up from 2,353 / 1,606 on 5 September |
| Separate institutional providers | PKP and AMW both pass current health |

The seven failed hosted attempts are Gliwice, Świętochłowice, Wałbrzych,
Gniezno, Poddębice, Rawa Mazowiecka and Golub-Dobrzyń. Gliwice is **44 days
stale** (last-good 4 September; junk-street gate); Gniezno is 20 days stale,
Golub-Dobrzyń 19 days (cellar-area gate), Rawa Mazowiecka 10 days and
Świętochłowice four days. Wałbrzych's latest attempt timed out but its last-good
publication is from yesterday. Racibórz/Pszczyna remain explicit hosted-only
coverage gaps; their exceptions must not be silently extended or bypassed.

**Traffic, 11–18 October, 18:30 UTC:** the existing account's read-only
[aggregate report](https://github.com/110kc3/seo/actions/runs/39154419214)
reports **769 browser page views**, **706 likely-human views**, **371
likely-human visits**, two likely-bot views and 61 unclassified views. These are
Cloudflare estimates, not unique people. Sample intervals reach approximately
1.04; independently grouped dimensions do not reconcile exactly, so do not use
their sums as a conversion denominator. Reported leading page groups include
Łódź (43 views), home (42), city directory (28), reports (27), Wrocław (26) and
Katowice (23); Google referrals are present. One current window establishes use,
not a growth rate. Edge request/bot logs are unavailable through this account
because the domain is hosted outside its Cloudflare zones. No conversion or
revenue evidence was obtained. The workflow artifact expires after 14 days;
these dated figures preserve the relevant baseline here.

Cloudflare is the live analytics provider (repository variable and production
HTML), but `site/privacy/index.html` still names Umami. DNS now contains a
`google-site-verification` TXT record; this supersedes August's missing-record
diagnosis without proving Search Console ownership, sitemap acceptance or exact
index coverage. Those account-owned checks remain unverified.

**Prioritized recommendations — not an accepted implementation batch:**

1. **Recover stale auction data first** (medium, several source-specific fixes).
   Start with Gliwice #426, Golub-Dobrzyń #610, Gniezno #603 and Rawa Mazowiecka
   #744; investigate the other failed/degraded sources by recorded cause.
   Acceptance: source-faithful fixtures and targeted tests, then successful hosted
   publication and three-day health for each selected city. Preserve last-good
   data and strict gates; do not manufacture freshness locally.
2. **Retire the 21 expired validation quarantines in small cohorts** (large).
   Repair the underlying data/parser defects, then remove each quarantine after
   its blocking sanity and hosted health pass. A date extension alone does not
   meet acceptance. This is existing Phase B1 follow-up, before new adapters.
3. **Deliver national product discovery, Phase B3** (large). Website publishing
   currently exposes 62 of 121 feeds and the extension still hardcodes nine.
   Acceptance: all official inventory entries discoverable with accurate state,
   lazy loading for enabled feeds, explicit empty/blocked status, mobile/browser
   verification and extension release checks. Keep SEO eligibility independent
   from discovery; no new adapters are required for this slice.
4. **Make self-service demand measurable** (small discovery slice, no billing or
   service sales). First correct the provider disclosure and verify Search Console
   sitemap/index coverage in the account. Measure one optional interest action
   for saved-search/auction alerts on existing high-traffic city/property pages.
   Suggested gate: in 30 days obtain ten voluntary interested users and three
   explicit willingness-to-pay confirmations; otherwise do not build billing or
   broaden acquisition. Define the event/consent details before implementation;
   page views alone cannot pass this gate. Manual consulting is not proposed.

Next accepted technical sequence remains source/quarantine repairs and the
current-city source/asset audit, then B3, then the existing BUILD/research queue
in [ALL-CITIES-PLAN.md](./ALL-CITIES-PLAN.md). Recommendations above require a
selection before implementation. Documentation push verification is pending at
[Actions on main](https://github.com/110kc3/przetargimiejskie/actions?query=branch%3Amain);
do not wait after pushing.

### CI recovery — 25 September 2026

The 24–25 September audit traced the daily refresh failure since 11 September to
`build-land.test.js`: once an announcement's 10 September auction date passed,
`buildLand` archived it and `mergePartialLand` overwrote an existing sold result.
The setup gate stopped every city/provider crawl, producing 115 stale-data issue
titles and repeated health failures; deployment success did not imply freshness.

The repair preserves resolved results when incoming announcements are active or
archived, with fixed-clock boundary tests. Municipal TLS compatibility now uses
reviewed host-specific intermediate certificates with full chain, hostname and
expiry verification. This removes the cause of CodeQL alert #128 without a
scanner exemption. Issue sync uses one open-issue lookup, suppresses unchanged
owner notifications and removes changing stale ages from titles. Health has a
15-minute job budget and a 10-minute notification limit.

Local verification: 37 targeted Node 20.20.2 tests; workflow lint and hosted-runner
policy; complete verified TLS handshakes to all 13 compatibility hosts on
25 September. No production data was refreshed locally.

- [x] **Verify the CI-recovery push once next session:** checked 18 October.
      The full Node 20 setup gate and publication run; CodeQL alert #128 is
      fixed; today's health run reaches enforcement after issue reconciliation.
      Remaining municipal health failures are quantified in the current review
      above and are not represented as a green health result.
- Residual source incidents (Gliwice, Świętochłowice, Kłodzko, Brzeg and degraded
  source streams), Racibórz/Pszczyna's hosted-egress exclusions and dated validation
  quarantines remain separate from this pipeline repair. Reassess their recorded
  failures after the first successful hosted refresh; do not bypass their gates.

### Deferred execution queue — recorded 31 August 2026

These are the deliberately unstarted steps left after the current failure-repair and
security pass:

- [x] **National extension coverage (previous step 5):** implemented in `6ac3fd36c`;
      all 619 feeds use lazy catalogue discovery, scalable region filters and PL/EN
      labels. Actual browser checks and extension CI passed; v1.33.0 ZIP,
      screenshots and store copy are prepared. Owner store submission remains open.
- **CI sharding shipped in Phase B2 (8 September):** 119 hosted-safe cities now
      run in 52 source-aware shards with one municipal publisher. Remaining
      source/quarantine work and B3 precede the 50-city BUILD-ready queue.

### Current city-issue queue — live-audited 23 August 2026 [RPI5]

This is the authoritative disposition of all 27 open `[city-broken]` issues at
the audit date. Every source was probed live and representative adapters were
run end-to-end in an isolated worktree. The cleanup part is handled in the same
change as this report:

- `LEGIT_EMPTY` was rechecked and reset for Busko-Zdrój; Chrzanów, Strzelce
  Krajeńskie, Zduńska Wola, Gostyń, Lipsko, Poznań and Lubin moved there with
  the normal 45-day human recheck.
- `EXEMPT_NEW` is empty. Olesno, Mrągowo, Pleszew and Węgorzewo have real
  committed property history and no longer need it. Elbląg also stands on its
  committed history; its TLS failure remains visible instead of being obscured
  by an expired new-adapter exemption.
- Gdańsk was removed from `LEGIT_EMPTY`: the live check found two upcoming
  auction articles. Its crawler now excludes index self-links and selects the
  article attachment instead of the earlier page-wide accessibility PDF; the
  parser handles the live wide-table layout, yielding six verified flats for
  the 30 September and 26 October auctions.

The 23-August repair batch is complete:

| Issue | Verified cause and required change | Effort |
|---|---|---:|
| [#259 Wałbrzych](https://github.com/110kc3/przetargimiejskie/issues/259) | Added crawl-wide month/article/PDF dedupe and fixed attachment selection: the page-wide fallback had selected the global city phone-book PDF. Added a 30-second fetch deadline, singular/prose results, and resilient shifted/wrapped table columns. Replaying 119 deduplicated source documents recovered 110 verified result rows (68 properties / 115 concluded auctions) without the earlier 500/600 zł price fragments. | shipped |
| [#81 Nakło nad Notecią](https://github.com/110kc3/przetargimiejskie/issues/81) | Added host-scoped `insecureTLS`; live refresh restored 6 flats/buildings, 8 current land rows and 45 parsed auction rows from 46 result documents. | shipped |
| [#165 Elbląg](https://github.com/110kc3/przetargimiejskie/issues/165) | Threaded host-scoped `insecureTLS` through HTML/PDF/DOC fetches; live crawl restored one listing and seven land rows. | shipped |
| [#139 Sandomierz](https://github.com/110kc3/przetargimiejskie/issues/139) | Migrated to canonical category `/67/`, retained `/132/` compatibility and normalized historical known URLs. | shipped |
| [#232 Sępólno Krajeńskie](https://github.com/110kc3/przetargimiejskie/issues/232) | Migrated to canonical `/657/`, retained `/405/` compatibility, scoped discovery to real cards and made attachment suffix checks query-safe. Live: 17 notices, 6 listings, 3 result records. | shipped |
| [#234 Włocławek](https://github.com/110kc3/przetargimiejskie/issues/234) | Migrated to canonical links, retained `/726/` compatibility, scoped discovery to real cards and made DOCX/PDF selection query-safe. Live: 84 notices, 5 listings, 2 result records. | shipped |
| [#223 Kalisz](https://github.com/110kc3/przetargimiejskie/issues/223) | Added the paired-row current-year archive parser and known-URL dedupe. Live: 86 archived documents found, 9 auction announcements and 6 result records recovered. | shipped |
| [#4 Tczew](https://github.com/110kc3/przetargimiejskie/issues/4) | The authoritative current `Przetargi` board still works; the bug was crawling its empty archive. Repointed to the live board and added verified-empty handling so the removed dateless listing archives safely. `Zarządzenia` are disposal authorizations, not live auction rows, and are deliberately not published as active. | shipped |
| [#278 Łódź](https://github.com/110kc3/przetargimiejskie/issues/278) | Removed the challenged browser UA, corrected the live TYPO3 archive slug and hardened form-feed/footnote/area/three-column-price parsing. The current eight-lot PDF now yields all eight records. | shipped |

The source-reached cleanup is also complete:

- [#82 Oświęcim](https://github.com/110kc3/przetargimiejskie/issues/82) and
  [#150 Piła](https://github.com/110kc3/przetargimiejskie/issues/150) now use an
  explicit, opt-in `valid_empty` signal without weakening preserve-on-empty.
  Piła live-verified a genuine empty residential board. Oświęcim additionally
  exposed a new Budowlanych 35/3 auction; its `przy ul.` address and singular
  `odbędzie się` date forms are now parsed and regression-tested.

Remaining health work:

- Wałbrzych's pre-August-2024 result PDFs use a separate legacy layout with the
  address on the same physical line as the `Lp.` marker. The current parser
  deliberately skips those rows because treating them as the newer
  address-before-row layout cross-associates each flat with the next lot's
  prices. Current/live health and the recovered August-2024→2026 history are
  complete; older history needs its own positionally faithful fixture/parser.
- [#276 Augustów](https://github.com/110kc3/przetargimiejskie/issues/276): the
  former active and inactive listing components are both genuinely empty.
  Historical details remain accessible and official-site search finds source
  material, but a filtered search or replacement-feed discovery path is needed.
- [#173 Racibórz](https://github.com/110kc3/przetargimiejskie/issues/173) and
  [#174 Świętochłowice](https://github.com/110kc3/przetargimiejskie/issues/174):
  both adapters work and the shared FINN host was reachable from a Polish IP on
  23 August. A live refresh republished Racibórz (21 properties / 8 current
  auctions) and Świętochłowice (97 / 8). A new GitHub-hosted probe on 31 August
  then refreshed Świętochłowice directly while Racibórz still connect-dropped.
  Świętochłowice has therefore returned to the normal matrix and strict health;
  Racibórz alone keeps the expiring stale-only exemption and remains the restricted
  egress task. Brzeg and Wałbrzych also passed full direct hosted refreshes in the
  same run and returned to the normal matrix.

The dated July investigation notes below are retained as diagnosis history.
Where they disagree with this section (notably Tczew, Nakło, Oświęcim and
the old stale/egress membership), the 31-August update above supersedes them.

> **Stable-v1 egress decision (2026-09-05) supersedes the July notes:** no
> Tailscale or hosted residential proxy will be activated. Racibórz and
> Pszczyna are excluded from hosted matrices and retain last-good data under the
> expiring 21-day stale-only health policy, with no local production fallback, in
> [PL-EGRESS-PLAN.md](./PL-EGRESS-PLAN.md).

> **Historical diagnosis from 2026-07-07 (superseded by the stable-v1 decision
> above):** health.yml runs health-check.js
> with **`STALE_DAYS=3`** (health.yml:60, tighter than the local default 14), so
> the three externally-broken cities below trip **stale-data FAIL** —
> swietochlowice (7d), raciborz (6d), tczew (4d). Per policy *stale-data FAILs
> cannot be allowlisted; only a green crawl clears them* — so **no code change
> can green health** while those sources are unreachable from CI's Azure IPs.
> At the time, restricted non-Azure proxy egress was proposed as the unblock;
> that design was not accepted and its hook has now been removed. The
> ops-hygiene fixes this session removed the *surrounding* noise (auto-close
> flap, title churn, the ~07-23 gdansk/augustow false-cliff) but cannot clear
> the stale trio. **DECISION at that time:** Kamil deferred the egress unblock
> on 2026-07-07. The later stable-v1 policy excludes the remaining affected
> sources with expiring visibility instead. Caveat: chronic red masks new
> breakages — the ops-hygiene fixes reduce, but don't eliminate, that risk.

### The stale set grew from 3 to 5 — and the two newcomers are NOT the FINN incident [RPI5]

**Verified 2026-07-25 by live-probing every stale source from the Pi's Polish
IP.** The chronic-red risk the callout above names ("chronic red masks new
breakages") has now actually happened: health.yml fails on **five** cities, not
the documented trio, and nothing flagged the two additions because the run was
already red.

| city | source resolves to | from a PL IP today | same cause as the trio? |
|---|---|---|---|
| swietochlowice | `194.24.181.47` (`bip2.finn.pl`) | **200** | yes — FINN/Azure egress |
| raciborz | `194.24.181.47` (`bip2.finn.pl`) | **200** | yes — FINN/Azure egress |
| tczew | `51.68.147.58` | **200** | yes — documented trio |
| **oswiecim** | `62.87.236.179` | **302 → 200** | **no — new** |
| **naklo-nad-notecia** | `89.191.148.30` | **TLS failure** | **no — new** |

The trio's diagnosis is unchanged and still needs only non-Azure egress. The two
new ones are ordinary breakages that egress will not fix:

- [x] **oswiecim — superseded diagnosis; hosted recovery verified 19 October.**
      Current committed source checks are healthy with a successful scheduled
      publication. Historical symptom: the BIP moved behind a redirect. `bip.oswiecim.um.gov.pl/`
      now answers `302` to
      `https://bip.oswiecim.um.gov.pl/5677?alias=bip_umoswiecim`, which is
      `200`. Cheap fix: follow the redirect, or point the adapter's entry URL at
      the aliased path. Worth checking whether `getText` follows 302 already —
      if it does, the failure is further in and the alias page's shape changed.
- [x] **naklo-nad-notecia — verified-chain repair and hosted recovery complete.**
      The September host-specific intermediate-chain path retains certificate
      verification; the 19 October scheduled publication has healthy property
      and land streams. Historical symptom: broken TLS chain at the source.
      `curl` gives `SSL certificate problem: unable to get local issuer
      certificate`; the very same request with `-k` returns **200**. The server
      is serving a leaf without its intermediate, so every strict client
      (Node included) refuses it while a browser papers over it. This
      fails from Poland too — CI egress is irrelevant. Decide deliberately:
      supply the missing intermediate to the fetch path for this host only, or
      classify it `source-unreachable` and stop counting it as our bug. Do NOT
      reach for a blanket `rejectUnauthorized: false` — that would silently
      disable certificate checking for all 117 built cities.

**Ops lesson worth keeping:** a permanently-red health check stopped being a
signal, so two regressions sat unnoticed for ~2 weeks. If the egress unblock
stays deferred, the trio needs to be *excluded* from the gate (with the reason
recorded) so that red once again means "something new broke" — otherwise this
recurs every time a source changes.

### Broken cities — FINN/Azure egress block: Racibórz + Świętochłowice (one incident) [RPI5]

Both BIPs resolve to the same shared FINN server — `www.bipraciborz.pl` and
`www.bip.swietochlowice.pl` are CNAMEs to **`bip2.finn.pl` (194.24.181.47)** —
which silently drops TCP from GitHub-Actions/Azure IP ranges:
`UND_ERR_CONNECT_TIMEOUT` on every CI fetch since ~04 July (fresh Azure IPs each
run), while both sources returned HTTP 200 in 0.3–1.7 s from a Polish IP on
2026-07-07. **Sources are up and parseable — no adapter change needed.** Treat
as ONE provider incident (issues #2 + #3). Fix is egress, not parser code. The
former proxy hook has been removed; hosted automation excludes the affected
adapter under
[PL-EGRESS-PLAN.md](./PL-EGRESS-PLAN.md). Preserve-on-empty
holds 9 (raciborz) + 91 (swietochlowice) properties
meanwhile; the stale-only exemption is time-bounded and expires into a hard gap.
Optionally tag FINN-hosted cities in config so simultaneous
194.24.181.47 failures triage as one incident, not N issues.
**Owner:** agent · **Blockers:** direct hosted source reachability or a validated public replacement feed.

### Broken city — Brzeg anti-DDoS waiting room [RPI5]

`brzeg.pl` serves CI an 11,968-byte **"Proszę czekać…"** spinner page
(`setTimeout(reload, 5000)`) instead of the real ~726 KB listing page — the
parser is fine: run against the live page (same browser UA) it returns exactly
the 3 expected ul. 3 Maja 1 listings. Detection + cookie-retry +
source-unreachable throw **shipped this session** in
`pipeline/src/cities/brzeg/crawl.js` (+ `tests/brzeg-waiting-room.test.js`).
Residual: verify on the next CI refresh whether the cookie-retry passes the gate
from Azure; if not, classify the source as operator-managed before changing its
automation boundary. Confirm issue #11 reclassifies/closes after the next green
run.
**Owner:** agent · **Blockers:** none.

### Broken city — Tczew: Przetargi category emptied server-side [RPI5]

Between 03–06 July `bip.tczew.pl` emptied the whole Przetargi category (board 3)
server-side: list shows "Brak wiadomości", the category XML feed returns "Brak
danych", the stored detail URL soft-404s, site search finds zero przetargi.
Parser verified good — its regex still matches the platform markup on the
sibling board. **Nothing to fix in code today**; reclassify issue #4 from
layout-change to source-content-removed, keep preserve-on-empty, and **watch
`/wiadomosci/1157/sprzedaz`** (Nieruchomości → Sprzedaż, same markup) for
republication — optionally add it as a secondary wykaz board now.
**Owner:** agent · **Blockers:** city republishing content.

### Zero-data cities + the EXEMPT_NEW expiry cliff [RPI5]

`EXEMPT_NEW` (`pipeline/scripts/health-check.js`) escalates to FAIL after 21
days. **Live investigation 2026-07-07 (from the Pi's Polish IP) reframes this
whole bucket:** oswiecim, chrzanow and busko-zdroj are **NOT broken** — every
one of their current boards simply has **no active residential-flat auction**.
The boards carry land (działka/niezabudowana), leases (dzierżawa), non-
residential premises (lokal *nie*mieszkalny), cancellations (odwołania), and
result notices. The infrastructure all works:

- **busko-zdroj — RESOLVED, moved to `LEGIT_EMPTY`:** the one current auction
  (GNWR.6840.1.2026) is land-only (3 działki). Flat-only adapter correctly
  parses 0. Sells ~1 flat/year; its flat parser was groundtruthed at build, so
  it's a proven adapter that's legitimately empty of flats now.
- **oswiecim — result ingestion SHIPPED 2026-07-19 (`da6c07c5`), EXEMPT_NEW
  entry REMOVED:** residual (a) is done — the crawl now routes "Informacja o
  wyniku przetargu" dokuments to a city `parseResultDoc` (OCR'd, known-URL
  skip pre-OCR; template says "Cena uzyskana", OCR renders m² as m”), and the
  first non-empty refresh committed **1 unique property** (Dąbrowskiego 46/14,
  III przetarg, 150 000 → 151 500 zł, sold) — the city stands on its own data,
  a drop to 0 now correctly FAILs. Remaining residuals: (b) VALIDATE the
  active-flat announcement parse when a live flat auction appears (none since
  build); (c) optional: track active LAND auctions (adapter has a `land` path
  but currently extracts 0 even for land).
- **chrzanow — verified working, stays `EXEMPT_NEW` (since reset 07-07):** the
  board→stub→article harvest runs and **CI installs the Chromium renderer**
  (refresh.yml:125). Its 5 current articles are all non-flat (lease, niezabudowana
  land ×2, a whistleblower page, one lokal *nie*mieszkalny). **Real residual:**
  VALIDATE the active-flat parse against the rendered SPA body when a live flat
  appears (none now); (optional) BIP-article-JSON path to drop the Chromium dep.
- **wejherowo + walbrzych + gniezno — FIXED 2026-07-07 (real crawler bugs, NOT
  "no data"):** all three crawled listings fine but built 0 properties. Shared
  root class: their `crawlActive` listings lacked the parsed `.address` object
  `buildCityData` keys on, so every listing was silently dropped.
  - **walbrzych 0→12:** board cards carried only `address_raw` + `detailUrl` —
    now attach `parseAddress()` + `detail_url` (highest-volume Dolnośląskie flat
    city was publishing zero).
  - **gniezno 0→4:** `crawlActive` hardcoded `address: null` — now derives the
    key from the ogłoszenie PDF / BIP title (prefers the candidate that yields an
    apt so two flats in one building don't collide).
  - **wejherowo 0→8 active:** a *different* bug — the BIP grid rows are UNCLOSED
    `<a>` anchors and the list regex's `([\s\S]*?)</a>` spanned an unclosed nav
    anchor across all 54 auction rows to a distant `</a>`, capturing only 1.
    Fixed to require `<a`, bound the title with `[^<]*`, drop the `</a>` need, +
    filter stubs to auction hrefs (was fetching ~150 nav pages).
  - **Guard added:** `buildCityData` now WARNs when active listings are dropped
    for a missing `.address` (the silent drop that hid all three). Regression
    tests added (walbrzych board attaches `.address`; wejherowo unclosed anchor).
  - **Data lands on the next CI refresh** (all three verified live end-to-end);
    EXEMPT_NEW reasons updated + `since` reset until committed data is non-empty,
    then remove the entries.
- **augustow — FIXED 2026-07-09 (0→3 unique properties):** the missing detail-page
  enrichment now exists. `parse.js` gained `parseAnnouncementDetail` (per-lokal
  address/area/price/auction-date from the detail BODY — no PDF needed) + helpers
  `announcementBaseAddress` / `auctionDateFromAnnouncementText`; `crawl.js`'s
  `crawlAll` now runs a detail-fetch enrichment pass that expands each multi-flat
  announcement into N keyed records (handles the "Nr 1 i Nr 3" case, and the
  `o pow.` vs bare `o` area phrasing across 2017/2023/2024 pages, and skips the
  piwnica line). Groundtruthed live on 4 fixtures from the Pi: 4 stubs → 9 flat
  records → **3 unique properties** (Rynek Zygmunta Augusta 16 lok.1/2/3) with
  multi-year price history; all past-dated so they land as `archived` (no live
  auction open now — honest). EXEMPT_NEW entry removed (data non-empty). 4
  regression tests added (multi-flat expansion, base-address genitive→nominative,
  date parse). Verified end-to-end `CITY=augustow node src/refresh.js`.
- **gdansk + augustow — `LEGIT_EMPTY` (2026-07-07):** documented empty-by-design;
  WARN on unique=0 with a **45-day recheck** backstop. **Residual (deferred):** a
  fully-robust guard keys WARN-vs-FAIL on a positive fetch-reachability signal
  from refresh.js (e.g. "index fetched OK, parsed 0") so a broken selector is
  distinguishable from a legitimately-empty round — see health-check.js.

**Bigger question for Kamil (EXPANSION scope):** oswiecim/chrzanow/busko look
like *rare-flat* cities (flats appear ~yearly, boards are mostly land/lease).
Were they worth building as flat-only trackers, or should the flat-only adapters
also ingest land? Deferred — revisit under the EXPANSION "let revenue decide".

**Owner:** agent · **Blockers:** none (validation waits on a live flat auction
appearing on each board).

### Triage-bot gaps: auto-close flap + challenge-page misclassification — SHIPPED 2026-07-07 [RPI5]

All three sub-items landed this session (see git history):
(1) **auto-close flap** — `issue-sync.js` now refuses to close a `health-check`-
owned issue from a green *refresh* while the city still has `unique < MIN_UNIQUE`
tracked properties (only health's own green run closes it). (2) **challenge-page
generalization** — `pipeline/src/core/challenge-page.js` (`isChallengePage`) is
wired into `getText`, which throws a `fetch failed: …` error on any anti-bot /
waiting-room interstitial, so future cities' challenge pages classify
source-unreachable via the existing `NETWORK_RE` path with no per-city code
(brzeg's cookie-forwarding retry loop stays — the passive detector can't
forward a cookie). (3) **title churn** — a source now only re-titles issues it
owns (health owns `health-check`-labelled, refresh owns the rest), so a
dual-failing city stops ping-ponging its title.

## 2 · Data quality [RPI5]

### Kraków — a property record whose `street` is a whole announcement paragraph

**Completed in `6ac3fd36c`; checked against current data 19 October.** The
source-backed correction maps the bled Łagiewnickiej paragraph key to the actual
lot, and the parser separates HTML list items before reading built addresses.
The exact `news_id=257668` fixture covers the regression. No current Kraków
street contains that paragraph, `ogłasza`, `przetarg` or `Prezydent`. The build's
80-character slug cap remains a separate defensive limit.

- **Result (achieved-price) streams:** Chrzanów "Wyniki przetargów" board;
  Oświęcim scanned result notices (OCR). (Kędzierzyn-Koźle/Trzebinia/Kraków
  already parse results.) **Blockers:** chrzanow/oswiecim zero-data fix first
  (announcement crawls must work).
  - **Opole — CLOSED OUT 2026-07-10:** its BIP publishes **no** "informacja o
    wyniku przetargu" with an achieved price (only the monument-discount
    "Cena osiągnięta … może zostać obniżona o 30%" boilerplate, which is NOT a
    result). Opole is announcement-only by design — no result stream to build.
  - **Bełchatów BIP-attachment results — SHIPPED 2026-07-19 (`38ad6096`):**
    `crawlResultDocs` now follows each kept stub's belchatow.bip.gov.pl link,
    prefers the "dostępna cyfrowo" .doc attachment (docText) over the PDF
    (pdfText→ocrPdf), and substitutes the attachment text+URL into the result
    ref (stub-body fallback, 6-follow politeness cap). Extraction leg
    live-verified on the real Jan 2026 BIP article; 3 helper tests on verbatim
    live markup. No flat result is live right now (WP search window rotated) —
    the first one that posts will land with its achieved price.
- **Result-ref field-name mismatch — chodziez + chelmno — FIXED (`6b8ec1be`):**
  both cities' `crawl.js` now push the canonical `pdf_url` / `auction_date`
  field names `refresh.js` reads, with in-file comments documenting the old
  `{date, url}` / `source_url` trap. Was latent (no results live when fixed);
  nothing wrong ever landed in committed data.
- **Kędzierzyn-Koźle refinements:** parse upcoming flat auctions from
  table-announcements as active listings; genitive↔nominative
  announcement↔result join key; confirm `/api/menu/<id>/articles` + board-85
  auto-discovery reaches every year. City has live data — tuning, not repair.
- **Racibórz parser coverage — rokowania price FIXED 2026-07-10 (`eb8287f2`):**
  rokowania (negotiation-sale) flats state the price as "Cena wywoławcza do
  rokowań: nie niższa niż X zł" — a label form no price regex covered, so 3
  genuine flats (Wileńska 15/16, Staszica 23/1, Mickiewicza 13/15) came through
  with `starting_price_pln: null`. `startingPriceFromText` now handles it
  (null→130000/90000/105000); real-PDF fixture added; unique(13)/active(10)
  unchanged. Katowickiej 15/20's earlier null self-resolved (source rotated).
  **Residual (deferred):** the 3 remaining "announcement not parsed" WARNs
  (43526954, 43523904, 43976343) are LAND (niezabudowane działki — no house
  number, so the address gate rejects them) + one whole mixed-use kamienica;
  raciborz has no land.json scope, out of scope.
- **Chełm parser coverage — INVESTIGATED 2026-07-10, DEFER (all land):** all 10
  named "announcement not parsed" docs (2311599, 2311597, 2311594, 2311593,
  2311592, 2292846, 2273991, 2273986, 2273985, 2270819) are **niezabudowane
  nieruchomości / działki (raw land), zero flats** (fetched + hand-classified;
  `classifyKind` returns `grunt` for 9/10). Land is already out of scope —
  `crawl.js` skips `kind==='grunt'` (no land.json support). These trip the
  *address gate* (`ADDR_RE` needs a house number; land parcels carry a
  działka/obręb number instead) *before* reaching the grunt-skip branch, so they
  log as the noisier "announcement not parsed" rather than "land record skipped".
  **Cosmetic mislabel — zero flats lost**; 17 unique / 33 listings unchanged.
  **No code change made.** Residual (cosmetic, optional, if WARN noise ever
  matters): a full-history reprocess emits ≥59 such WARNs — ~38 land-class + ~17
  wykaz-class (genitive "wykazu"/"podaniu … wykazu" that escape `isSkippableTitle`
  whose `\bwykaz\b` matched only nominative). Extended `isSkippableTitle` in `src/cities/tarnowskie-gory/parse.js` to
  `wykaz\w*` and verified with unit tests in `tests/parse-tarnowskie-gory.test.js`.
- **Tarnowskie Góry — SHIPPED 2026-11-04:** Built verified **TG obręb name→number map** (`TG_OBREB_MAP` in `src/cities/tarnowskie-gory/config.js`), corrected gmina TERYT from provisional `247701_1` to official `241304_1`, and wired `tgObrebCode` with precise geoportal deep-linking for mapped precincts (Tarnowskie Góry 0004, Lasowice 0005, Sowice 0006, Repty Śląskie 0007, Strzybnica 0015, Bobrowniki Śląskie 0019, Pniowiec 0023, Rybna 0033, Opatowice 0034). Added dictionary mapping support in `core/uldk.js` and verified with unit test suites in `tests/uldk.test.js` and `tests/parse-tarnowskie-gory.test.js`. Remaining 12 addr-only plots correctly retain fallback search links. Residual gaps (5 missing starting price, 21 missing area) confirmed genuinely absent from source PDFs.
- **P2-B — area backfill:** ~37 Gliwice + ~40 Katowice concluded listings lack
  `area_m2`. One-off idempotent crawl of archived zgm-gliwice.pl detail slugs +
  Katowice DispForm pages (`pipeline/scripts/backfill-areas-<city>.js` — does
  not exist yet), run once under CI. Completes the zł/m² deal score for history.
- **Bytom `.doc` retention spot-check — VERIFIED 2026-07-10:** retention works.
  Committed `data/bytom/properties.json` at 06-17 (20 unique) vs current (21
  unique) across 6 daily refreshes over 3 weeks → **0 concluded auctions dropped**
  (18/21 listings are archived). Mechanism confirmed: `bytom/crawl.js` imports
  `docText` (core/doc-text.js), fetches `.doc` announcements, and the
  doc-text-cache persists their parsed text so listings survive board rotation
  (.doc provenance is carried in `doc_url`/`detail_url`, not `source_pdf` — why a
  naïve `source_pdf` scan shows 0). No code change needed.
- **P2-D close-out — SHIPPED 2026-07-07:** dropped the
  `katowice|oddzialow mlodziezy i ustny|86|` allowlist line from sanity-check.js.
  Confirmed `applyVerifiedJunk()` (src/core/verified-heals.js) is called on every
  refresh path that writes Katowice data (refresh.js:281/296, before the commit +
  gate) and folds that bled key into `powstanczej|5|8`; the key is absent from
  committed data. The stale "heal runs manually" comment was the reason the
  allowlist lingered — now corrected in-file.
- **P2-E — `schema_version: 2` (city-namespaced keys) — POLICY:** do NOT do
  standalone. Execute only as the first task of a schema bump that is needed
  anyway (EXPANSION §1.5; dual-read rollout in background/content/watchlist —
  [GUI] to verify). schema_version is still 1.
- **Katowice pre-2025 result PDFs — WON'T FIX (keep this closure note):** the
  ~269 individual wykazy 404 **by design** — UM Katowice removes them after the
  publication period, keeping only annual summaries (confirmed by the Referat
  Obrotu Nieruchomościami, 23 June 2026). Pipeline already uses the summaries.

### Institutional-source pilot — graduation and residuals

PKP + AMW now refresh into the separate `data/providers/` contract and appear
seller-labelled only on `/archiwum-all`; city files, city medians and the
extension remain untouched. Source contracts and limitations are recorded in
[`spikes/providers/`](./spikes/providers/README.md). AMW completed its graduation
gate on 31 August 2026: hosted provider attempts 3, 4 and 5 of
[run 33312600323](https://github.com/110kc3/przetargimiejskie/actions/runs/33312600323)
were consecutively green, and five active detail pages plus five explicit result PDFs
were spot-checked HTTP 200 against the published 12-active / 16-concluded ledger. PKP
completed the same gate in
[run 33379464740](https://github.com/110kc3/przetargimiejskie/actions/runs/33379464740):
three sequential hosted refresh jobs were green, and each independently checked five
active detail links plus five result links. The refreshed ledger contains 144 rows
(50 active / 94 historical), so PKP now refreshes directly in the strict provider job.
Remaining work:

- decide whether to graduate the labelled rows to public
  `/archiwum` (still excluded from municipal summary medians);
- add provider-specific issue synchronization if workflow-only failure alerts
  prove too easy to miss;
- Orange stays deferred: its official portal mixes ordinary offers and auctions
  and exposes no dependable result pairing. Revisit only on a new official
  auction/result endpoint, not by relabelling all offers as auctions.

## 3 · Extension

### T1 — surface all built cities (data-driven CITIES) [GUI]

**Implemented in `6ac3fd36c` (v1.33.0), with hosted extension CI passing.**
The shared catalogue contains all 1,026 official cities and links all 619 enabled
feeds. Popup/archive data loading, filters, cache bounds, watch-key migration and
PL/EN labels have targeted tests and actual Chromium checks. SEO eligibility and
in-page overlay support remain independent. The ZIP, real browser captures and
current store/privacy drafts are prepared; owner store submission is pending.

### Remaining release details

The old host-list alignment and attribution-badge suggestions have not been
implemented. They are cosmetic follow-ups, not blockers to national data access;
any selected extension change still requires version, package and browser checks.
The v1.33.0 release does not claim overlays for every monitored city.

### Overlays — deferred/conditional

Zabrze (Vue SPA) + Sosnowiec (React SPA) stay popup/archive-only unless the
sites gain server-rendered surfaces or content.js learns SPA navigation. Broader
call — overlays for any new city (= `sites/<city>.js` DOM adapter + new
`host_permissions` + store re-review each time) — is Kamil's; default posture:
data-only. **Owner:** Kamil (scope) / agent (build).

## 4 · Distribution / copy (decision-gated)

- ~~**DECISION — rebrand "Silesian" → national copy**~~ — **DONE.** The site is
  national: `<title>` reads "przetargimiejskie – Polska", the hero reads
  "Historia miejskich przetargów na mieszkania w Polsce", and README describes
  117 built adapters across 16 voivodeships. This no longer blocks anything; the
  two copy refreshes below are unblocked and are now the only Śląsk-only surfaces
  left.
- ~~**PRIVACY.md refresh**~~ — **DONE 2026-08-02 (`9acc75ef`), awaiting Kamil's
  read before the next store submit.** Rewritten against the code, not the old
  text: 9 cities named, all 12 content-script hosts listed, all 3 permissions
  documented (including `alarms`, previously only mentioned in passing), and the
  storage table corrected from 4 keys to the 8 the code actually writes. It had
  been *under*-declaring the extension's network and host footprint, which is the
  wrong direction to be wrong in for a review. Still a published legal doc — read
  it before relying on it.
- ~~**WEB_STORE_LISTING.md refresh**~~ — **DONE 2026-08-02 (`9acc75ef`).**
  Repositioned per GTM §8.3: both descriptions now open on outcomes (*"zanim
  zalicytujesz, sprawdź, czy ten lokal już się nie sprzedał i o ile spadła
  cena"*) and cite the art. 39 price-cut rule, instead of leading with coverage —
  the axis we lose to ListaPrzetargow on. `manifest.json`'s description was
  repointed to match (it is the string the store renders) and its `..` typo
  fixed; 123 chars against the 132 limit.

  **The "rewrite for current coverage" premise was wrong and is retired.**
  `background.js` → `CITIES` holds exactly the nine Śląskie cities, with content
  scripts on twelve hosts across seven of them. The copy was never stale — the
  **extension** is what trails the website. Claiming national coverage would have
  made a published store listing false. The file now carries a scope note saying
  so, so this doesn't get "fixed" wrongly next time.
- **National extension discovery — implemented 19 October (`6ac3fd36c`).**
  All 619 feeds are available through data views; overlays retain seven adapters.
  Current store/privacy copy and the v1.33.0 package describe that distinction.
- **Chrome Web Store resubmit [ACCOUNT] — NOT the blocker it was recorded as.**
  Corrected 2026-08-02: this entry claimed live was **v1.3.3 (29 May)** with "~5
  weeks of features unpublished". That is wrong. The live listing
  (`jcbkaleamaoknicmilbjibgebmdloken`) is **v1.32.0, updated 27 June 2026** — in
  sync with `extension/manifest.json`. The build shipped over a month ago.

  It carries **zero ratings ("Brak ocen")** and no reviews. So the shipped
  extension produced no measurable adoption, which retires the old "THE
  distribution unlock" framing: publishing was never the bottleneck, and the
  next resubmit should be treated as a *copy* fix (the Śląsk-only description
  above), not a feature catch-up. Install count is visible only in the developer
  dashboard — the public page renders it client-side.
- ~~**Widen `PUBLIC_VOIVODESHIPS` + `CITY_LOC`**~~ — **SHIPPED 2026-07-27.**
  `PUBLIC_VOIVODESHIPS` is now `null` (all of Poland) and a second gate,
  `MIN_PUBLIC_AUCTIONS = 10` (live + archived), keeps thin cities unlisted so
  widening can't resurface empty pages. **12 → 54 published cities across 15
  voivodeships**; live auctions shown 61 → 205; archive rows 1 158 → 2 716;
  sitemap 1 090 → 2 273 URLs. `CITY_LOC` covers all 54 (unmapped cities fall back
  to the safe nominative apposition). Gate is self-healing — a city appears and
  disappears on its own as its board fills and empties.
- **Google Search Console [ACCOUNT] — current account check needed.** On
  18 October DNS contains `google-site-verification`; August's missing-TXT
  diagnosis is historical. Confirm ownership, sitemap acceptance and indexed
  URLs inside Search Console. The live sitemap has 2,873 URLs and current
  Cloudflare analytics records Google referrals. A search-engine `site:` query
  is not an index census. Browser analytics cannot establish crawler coverage;
  use Search Console and OVH access logs for that question.
- ~~**IndexNow**~~ — **SHIPPED 2026-08-02 (`ba318b83`).** Key file at
  `site/d69b65d9b31a3b7c9c794c9f2ffb5d7b.txt` + `scripts/indexnow-submit.mjs`;
  **2 296 URLs submitted and accepted (HTTP 200)**. Needs no account — ownership
  is proved by serving the key. Covers Bing/Yandex/Seznam only; **Google never
  joined IndexNow**, which is why the Search Console item above is still the
  blocker. Re-run after a big city-build wave, not on every data refresh.
- ~~**Canonical host + cacheable HTML**~~ — **SHIPPED 2026-08-02 (`ba318b83`).**
  `www.` used to answer 200 alongside the apex (OVH Multi-site roots both at the
  same folder) — now a one-hop 301 to the final https:// URL. HTML/JSON moved off
  `no-cache, must-revalidate`, which forced a blocking round-trip on every view
  for a freshness guarantee a once-daily pipeline cannot need, to
  `max-age=300, stale-while-revalidate=3600`; icons/og:image get a week.
  Validated against `httpd:2.4-alpine` before deploy, then verified live.
- **Analytics — Cloudflare Web Analytics is live (verified 18 October).**
  `ANALYTICS_PROVIDER=cloudflare` and the public `ANALYTICS_ID` are repository
  Variables; the current production HTML contains `data-cf-beacon`. Configuration
  changed on 3 August, superseding the former Umami setup. The dated seven-day
  traffic baseline and its limitations are in the current review above.
  `site/privacy/index.html` now discloses Cloudflare (`6ac3fd36c`). The optional
  alert-interest draft and received-confirmation validation gate are implemented;
  conversion is not established by the page-view beacon. With no ID the
  builder deliberately omits analytics; supported providers are `umami`,
  `plausible` and `cloudflare`, with `ANALYTICS_HOST` used for Umami.
- **Historical B2G workflow discovery [superseded by October self-service selection]:** the source-linked
  Gliwice report is a free proof of capability, not a paid public-data product.
  Validate whether ZGM has a repeated register/reconciliation/reporting task
  before defining any service or price; do not broaden outreach from data quality
  alone. The withdrawn July assets remain unusable. Kamil's current Gliwice
  letter, official contacts and owner actions live only in the private vault note
  `40-projects/przetargimiejskie/b2g-pilot.md`.

## 5 · Historical consumer monetization proposals — decision-gated

The October self-service alert-interest validation in [ALERT-VALIDATION.md](ALERT-VALIDATION.md)
is the selected commercial slice. Earlier B2G, lead resale, broker-call and
newsletter proposals below do not authorize outreach, billing or sending.

The B2G workflow-service discovery is the only active commercial track. Newsletter, partner lead-gen,
sponsorship and donation tasks below are historical/deferred context; none is a
current owner action or a prerequisite for the municipal pilot.

- **Newsletter go-live [ACCOUNT]:** generator is live — `newsletter.yml` runs
  Mondays 06:00 UTC, baseline seeded 2026-07-06; **first real digest generates
  Mon 2026-07-13** — but nothing sends it and the site has no signup form.
  Kamil: pick ESP (Resend/Buttondown/MailerLite), account + API key as repo
  secret. Agent: send step in newsletter.yml + **double-opt-in signup form** on
  site/index.html. **HARD-BLOCKED by the RODO policy.**
- **RODO/GDPR policy — DRAFT WRITTEN 2026-07-10 (`RODO-DRAFT.md`) [RPI5]:** a full
  Polish site-policy draft covering the newsletter (double-opt-in, consent basis
  art. 6(1)(a) + UŚUDE/PT, ESP as processor), the partner lead form (consent;
  partner = **separate controller** hand-off), server logs, cookieless analytics,
  data-subject rights + UODO complaint. The extension stays zero-data (PRIVACY.md
  unchanged). **Needs Kamil (deferred):** legal review (+ ideally a lawyer) and
  filling the «placeholders» — controller legal identity/JDG, chosen ESP + its
  DPA/EEA location, partner name(s), analytics tool. Publish only the sections
  whose flow is live, then port into `site/privacy/index.html`. Still the hard
  blocker for newsletter send AND any lead capture until published.
- **FUNDING.yml + tip jar [ACCOUNT]:** no `.github/FUNDING.yml` exists. Kamil
  creates GitHub Sponsors + PL tip jar (BuyCoffee/BLIK); agent commits
  FUNDING.yml + a discreet "wesprzyj" footer link. Zero gating.
- **Partner demand test [DEFERRED]:** the former mortgage/renovation CPL call
  script is not a gate for B2G. Revisit only if the municipal pilot is stopped
  and the consumer lead-generation thesis is deliberately resumed.
- **Lead form + labeled partner CTA [RPI5]:** build only after the demand test
  passes — labeled współpraca CTA at high-intent moments, concierge-routed form,
  no trackers. **Blockers:** demand-test pass + RODO policy.
- **FB seeding [ACCOUNT]:** value-first weekly roundups in 3–5 PL real-estate
  groups; agent pre-drafts from `newsletter/latest.md`. **Blockers:** first real
  digest (2026-07-13).
- **Sponsor pitch [ACCOUNT]:** one tasteful labeled sponsor slot, priced against
  reach. **Blockers:** analytics live + traffic/subscriber numbers to quote.
- **JDG [ACCOUNT]:** register before income crosses the działalność
  nierejestrowana quarterly cap (10 813,50 zł as of 2026); confirm ryczałt/VAT
  with an accountant then. **Blockers:** first real revenue — no action until
  money is real.

## 6 · Expansion queues [RPI5]

- **Build the BUILD-ready queue — 0 land-powiat seats remain (95 built & registered: 121 → 216)** (ledger in
  SPIKE-PROGRESS): 95 new cities built across 19 batches of 5:
  - 2026-10-21 batch (121 → 136):
    - Batch 1: dzierzoniow, gora, grodzisk-mazowiecki, otwock, ozarow-mazowiecki
    - Batch 2: chojnice, mogilno, plonsk, malbork, sztum
    - Batch 3: koscierzyna, starogard-gdanski, slubice, luban, ostrzeszow
  - 2026-10-22 batch (136 → 156):
    - Batch 1 (136 → 141): starachowice, wodzislaw-slaski, bedzin, kolobrzeg, jedrzejow
    - Batch 2 (141 → 146): kolno, zgierz, zakopane, bartoszyce, ilawa
    - Batch 3 (146 → 151): lidzbark-warminski, szczytno, nidzica, prudnik, kluczbork
    - Batch 4 (151 → 156): walcz, zlotow, leczyca, grodzisk-wielkopolski, szamotuly
  - 2026-10-30 batch 1 (156 → 176):
    - Batch 1 (156 → 161): brzesko, czluchow, elk, lobez, olawa
    - Batch 2 (161 → 166): sochaczew, staszow, szydlowiec, srem, sroda-slaska
    - Batch 3 (166 → 171): wrzesnia, zary, zyrardow, goleniow, gryfino
    - Batch 4 (171 → 176): olesnica, piaseczno, konin, tarnow, gostynin
  - 2026-10-30 batch 2 (176 → 196):
    - Batch 1 (176 → 181): legionowo, nowy-dwor-mazowiecki, pruszkow, wolomin, radzyn-podlaski
    - Batch 2 (181 → 186): mlawa, inowroclaw, swiecie, tuchola, wadowice
    - Batch 3 (186 → 191): zywiec, myszkow, dzialdowo, kartuzy, pruszcz-gdanski
    - Batch 4 (191 → 196): puck, nowy-dwor-gdanski, krasnystaw, bielsk-podlaski, hajnowka
  - 2026-10-31 batch (196 → 216):
    - Batch 1 (196 → 201): milicz, parczew, wlodawa, siemiatycze, sokolka
    - Batch 2 (201 → 206): sejny, wysokie-mazowieckie, lubartow, swidnik, zamosc
    - Batch 3 (206 → 211): myslenice, nowy-sacz, miechow, krotoszyn, police
    - Batch 4 (211 → 216): swiebodzin, rawicz, ostrow-wielkopolski, zambrow, olecko
  All 95 adapters registered in pipeline/src/cities/index.js, source/asset audits recorded in spikes/master-cities.json, all unit tests and sanity checks green. Total built cities: 216.
  Remaining queue: 0 Medium-effort land-powiat seats in initial queue; continuous expansion to long-tail towns and re-verifying candidate feeds. (ledger in
  SPIKE-PROGRESS): dispatch per `spikes/README.md` + `pipeline/ADAPTER-GUIDE.md`
  via the `przetargi-city-triage` skill, max 3 concurrent Sonnet build-agents on
  the Pi. **PROGRESS 2026-07-16→19: all remaining big cities + city-counties
  built** (wroclaw, elblag, poznan, grudziadz, wloclawek, kalisz, plock,
  jelenia-gora, sopot, biala-podlaska, siedlce, lubin) — **every Wave-A
  city-county (66) is now resolved built-or-no-build**; the queue is 50
  Medium-effort land-powiat seats only (121 built / 50 build in the ledger).
  Batch lessons now baked into the triage skill dispatch prompts: verify the
  CMS family live before cloning the spike's named analog (wrong in 4 of 6
  recent spikes), foreground-only refresh (background runs die silently),
  registry is append-only chronological. Each 0-data build adds an EXEMPT_NEW
  settling window; update master-cities.json + regenerate the ledger per batch.
- **pszczyna — DONE (recovered + registered, see `57b507c6`):** crawl budgets
  were tightened as planned (pages/query 8, index 3 min, article 8 min, 150
  articles as `crawl.js` defaults), then registered with batch 3; 18 unique
  properties committed, 25 tests green. Closure note kept because the entry
  predicted a CI-timeout risk that the tightened defaults resolved.
- **Spiking DONE — all 380 powiat seats spiked** (`spikes/backlog.json`:
  380 done / 0 pending, representing 335 distinct seat cities). This is preserved
  historic evidence, not the complete national city denominator.
- **Phase A national inventory — COMPLETE 2026-09-06:** the reproducible GUS
  TERYT importer maps exactly 1,026 SIMC city identities, preserves all 336
  historic verdicts, repairs all 45 duplicate-seat evidence paths, reconciles all
  619 pipeline IDs and generates a zero-blocker discrepancy report. The annual
  refresh and PR test run entirely on GitHub-hosted infrastructure.
- **Phase B1/B2 — implemented; hosted municipal publication verified.**
  National strict validation now covers all 619 feeds; the quarantine map is
  empty after `6ac3fd36c`. Hosted shards, isolation and the single publisher run
  successfully. Racibórz/Pszczyna remain excluded. Production source health
  is still red; see the current continuation above.
- **Phase B3 — implemented (`6ac3fd36c`):** national website/extension discovery,
  bounded selected-city loading and release package/browser checks are complete.
  Owner store acceptance and ongoing source recovery remain open.
- **Phase C, D & E — completed nationwide expansion (November 2026):**
  - All 50 candidates in the known BUILD queue were delivered, tested and registered.
  - All 165 historical exclusions were re-reviewed across all asset classes (residential, land, commercial, garages, buildings).
  - All 690 remaining official cities in the GUS TERYT denominator were surveyed and audited.
  - Jaworzno, Częstochowa, Ruda Śląska, Piekary Śląskie, Dąbrowa Górnicza and 24 other candidates were promoted to built status with dedicated or platform-engine adapters.
  - Final national resolution: **1,026 official cities** (619 built, 404 no-build audits, 3 dropped, 0 deferred, 0 unresearched). Monitored adapters registered across 12 standardized platform engines in `pipeline/src/cities/index.js`. See [ALL-CITIES-PLAN.md](./ALL-CITIES-PLAN.md) and [spikes/SPIKE-PROGRESS.md](./spikes/SPIKE-PROGRESS.md).

## Review findings and proposals — 2026-11-14 (not accepted work)

These are unselected proposals from a read-only review. They do not change, reorder or extend the queue above; nothing here is accepted work until the owner selects it.

Reviewed 2026-11-14 by Claude Code against commit `d2f0d3c00`. Nothing was fixed and no crawler, live source, workflow or deployment was run. All commands ran under Node 22.23.3 against a scratch `git archive` extract (pipeline, extension, scripts, site, data, spike, spikes, newsletter, root Markdown). The scratch tree's `git status` stayed clean after each run.

- `node --test --test-reporter=dot tests/*.test.js` (in `pipeline/`): exit 0; 4,841 tests, 4,837 passed, 0 failed, 4 skipped, 76 suites. CI's setup job uses Node 20, which was not run here.
- `node scripts/health-check.js` on the committed data: exit 1 with **635 findings across all 619 indexed cities**: 486 `meta-missing`, 130 `stale-data`, 9 `refresh-failed`, 7 `source-degraded`, 2 `exempt-expired` (Racibórz/Pszczyna, 71 days), 1 `empty-data`. Zero cities passed. 129 cities' data is 24 days old (last municipal publication `faec30957`, 21 October); Gliwice is 24 days old.
- `node scripts/provider-health-check.js`: exit 0, with 2 provider feeds healthy. Provider data still publishes daily.
- The comment strip in `d2f0d3c00` (1,106 files) was checked by tokenizing the pre-commit and post-commit versions of all 1,096 changed JS/MJS files with acorn. All 1,096 token streams match exactly. No shebangs were lost, no directive/eslint/global comments existed, and no strings, regexes or URLs were altered. The 7 non-JS files (2 shell, 3 CSS, 2 HTML) lost only comments. No files were added or deleted.
- Sampled, not read in full: `refresh.js`, `refresh-matrix.js`, `refresh-shard.js`, `refresh-artifact.js`, `health-check.js`, `city-catalog.js`, `build-properties.js` (`buildCityData`), the Nefeni engine in full, and the other 11 platform engines by grep. Also `refresh.yml`, the `/alerty/` flow with its reporter, the extension background/archive/manifest, and the escaping in `build-seo-pages.mjs`. Not read: the 600+ city adapters, OCR/PDF parsing, newsletter generator, `ovh-deploy.yml`, `security.yml`, the spike ledgers and most Markdown docs.
- Not checked: Actions run logs (CI was not queried), the live site, the store listing, Node 20 behaviour and browser tests (the 4 skips are env-gated).

### Bugs

- [x] **B1 · High · Municipal publication cannot succeed since 1 November: one shard exceeds the shard runner's 10-city limit.** In `pipeline/scripts/refresh-matrix.js:39`, a host group whose weight is at or above `maxWeight` becomes one dedicated bin with no size cap. The current registry yields 143 shards, and `shard-066` holds **46 cities on `bip.malopolska.pl`**. `pipeline/scripts/refresh-shard.js:17` throws `CITIES_JSON must contain 1-10 city ids` before running any city, so that shard uploads no artifacts. `publish_cities` then rejects the whole national set (`pipeline/scripts/refresh-artifact.js:244`, `artifact set mismatch`), and no city is published. Bisect: 0 oversized shards at `faec30957` and `3dd2cbc19`; 1 at `0d1332f22` and at HEAD. This matches the absence of any `data: refresh cities` commit after 21 October, while provider commits continue daily. Scenario: every daily refresh crawls 571 cities and then publishes nothing. The site keeps claiming "aktualizowane codziennie", and the extension reads frozen `data/` from `main`. **REPRODUCED**: the matrix was computed from the real registry, `refresh-shard.js` exited 1 with that shard's `CITIES_JSON` and wrote 0 files, and `applyCityArtifacts` rejected a synthetic incomplete set. `refresh-matrix.test.js` does not assert a shard-size bound. Acceptance: `buildRefreshMatrix(cities)` never emits a shard that `refresh-shard.js` rejects, a registry-wide test enforces this, and the next scheduled run commits `data: refresh cities`.

- [ ] **B2 (partly addressed 2026-11-14: canonical mapping, address extraction and notice filtering; price/date/area now come from attachments for BIP.INFO and MADKOM only) · High · The 11 platform engines added in October–November emit records that the refresh pipeline cannot turn into properties or land.** `refresh.js:102-107` accepts array-shaped crawls and partitions land only on `x.kind === 'grunt' || x.type === 'land'`. `buildCityData` keys on an address object (`addr.key`) and reads `starting_price_pln`/`kind`. The new engines (`nefeni-bip`, `madkom-bip`, `logonet-bip`, `rekordsi-bip`, `bipinfo-bip`, `biplubelskie-bip`, `systemdobip`, `wokiss-bip` and others; only the older `finn-bip` emits `starting_price_pln`/`kind`) emit `price`, `property_type` and `type: 'announcement'`. `nefeni-bip.js:140`, `rekordsi-bip.js:116` and `bipinfo-bip.js:127` also set `address: address.full`, but `parseAddress` returns no `full` field, so the address is always null. Nefeni additionally runs `parseAddress` on the whole article text, which returns null. Scenario: about 485 of the 619 registered cities would publish 0 properties and 0 land plots even when the source has real auctions. **REPRODUCED**: a synthetic Nefeni article for a flat at "ul. Kościuszki 12" and a land parcel produced 0 properties and 0 land (`buildCityData` dropped 2/2). Committed `data/aleksandrow-lodzki/` (Madkom, crawled 1 November) has 15 active rows, `unique_properties: 0`, every `price`/`address` null, and undecoded `&oacute;` in `raw_text`. Acceptance: a fixture-based test per engine pushes engine output through the real refresh partition and `buildCityData`, and asserts at least one property (and one land plot where applicable) with price, kind and address.

- [x] **B3 · Medium · The property stream is marked `healthy` even when every crawled row is discarded.** `pipeline/src/refresh.js:358` derives `source_checks.property.status` from the raw crawl size (`propertyCrawlEmpty` uses `active.length`), not from the properties actually built. Scenario: the committed `data/aleksandrow-lodzki/meta.json` shows `property: healthy` with `unique_properties: 0`. A parser that drops everything therefore looks healthy to per-stream checks; only the coarse `empty-data` rule catches it, and only when land is also zero. **REPRODUCED** from committed data. Acceptance: a refresh in which `buildCityData` drops all rows records the property stream as degraded (or a distinct status), and a regression test covers it.

- [ ] **B4 (partly addressed 2026-11-14: never-published adapters no longer fail health; time-bounded onboarding and new-versus-standing separation still open) · Medium · The health gate is permanently red, so new failures are indistinguishable from known ones.** `pipeline/scripts/health-check.js:91-94` hard-fails `meta-missing` unless the city is in `EXEMPT_NEW`, and `EXEMPT_NEW` is empty (`:27`). The 1 November expansion registered about 485 adapters that have never published, so health now reports 635 findings with every city failing. Issue sync is opt-in since `343fb8d73`, so the only signal left is a red workflow that has been red every day. Scenario: Gliwice or Kraków breaking tomorrow adds one line to a 635-line failure. **REPRODUCED** (offline health run above). Acceptance: registered-but-never-published adapters have an explicit, time-bounded onboarding state. The health output separates "new failures since the last run" from the standing backlog, and a healthy legacy city flips the run red only on its own regression.

- [x] **B5 · Medium · The shared engine date regex takes the first "dnia …" date, usually the publication date, as the auction date.** The pattern is the same at `nefeni-bip.js:107`, `madkom-bip.js:85`, `bipinfo-bip.js:94`, `biplubelskie-bip.js:87` and `wokiss-bip.js:87`. It is a single alternation, so the earliest match in the text wins. Scenario: "Kowal, dnia 3 listopada 2026 … Przetarg odbędzie się w dniu 15 grudnia 2026" yields `auction_date: 2026-11-03`, and the listing is archived as past before the auction happens. **REPRODUCED** for Nefeni; the other four are code-reading only (same regex). Acceptance: a fixture containing both a publication date and an auction date yields the auction date in every engine.

- [x] **B6 · Medium · Any single missing city artifact blocks publication for all cities, and the shard step timeout is shorter than the per-city budget allows.** `refresh.yml:193` sets a 105-minute step timeout, while `:196` allows 20 minutes per city across up to 10 sequential cities (200 minutes worst case). When the step is killed, cities not yet packed have no artifact, and `refresh-artifact.js:243-244` rejects the whole set. Scenario: one slow host shard turns a partial outage into a national publication freeze. This is independent of B1. **CODE-READING ONLY** (the set rejection itself was reproduced). Acceptance: a timed-out shard still yields `failed` manifests for its unrun cities, or the publisher treats a missing city as `failed` while publishing the rest. Either way, a test covers a killed shard.

- [x] **B7 · Low · Areas given in hectares are stored as square metres.** At `nefeni-bip.js:120`, `rekordsi-bip.js:97` and `bipinfo-bip.js:107`, the area regex accepts `ha` but discards the unit. Scenario: "0,5120 ha" becomes `area: 0.512`, so zł/m² comes out 10,000× too high once these engines publish. **REPRODUCED** for Nefeni. Acceptance: hectare inputs convert to m² (5,120), with a test per engine.

- [ ] **B8 · Low · Catalogue status is computed once at build time and never re-aged by consumers.** `pipeline/src/core/city-catalog.js:8` evaluates the 3-day staleness against `now` during `build-index`. The extension (`extension/catalog.js:4`) and site display the baked `status`. Scenario: if publication stops right after a healthy build, the catalogue keeps saying "Monitorowane" indefinitely. Today the reverse holds: the 1 November manual build marks all 618 runtime cities `unavailable`, including Gliwice, and aleksandrow-lodzki `unknown`. **CODE-READING ONLY**. Acceptance: consumers derive the freshness label from `last_success_at` at view time, or the catalogue carries the threshold and consumers re-evaluate it.

- [ ] **B9 · Low · The new engines spoof a desktop Chrome User-Agent for every host.** The 11 new engine modules in `pipeline/src/core/` (`*-bip.js` and `systemdobip.js`; the older `finn-bip.js` also defines one) define `BROWSER_UA` and pass it on every request, contrary to `pipeline/ADAPTER-GUIDE.md:144`. That rule keeps the identifying `przetargimiejskie-bot` UA as the default and uses a browser UA only for hosts that gate it. Scenario: about 485 municipal hosts are crawled daily without an identifiable bot. **CODE-READING ONLY**. Acceptance: engines default to the bot UA, and a per-host opt-in lists the hosts with recorded gating evidence.

- [ ] **B10 · Low · `d2f0d3c00` left 179 orphaned half-sentence `//` lines in 104 files.** Examples: `pipeline/src/refresh.js:175` "is removed until the next batch. Without this, the preserved listings" and `pipeline/scripts/health-check.js` "last-good data was preserved. The preserve path can refresh generated_at". The strip removed the first lines of multi-line comments and kept the rest. They are behaviour-neutral (token check above) but misleading, and contrary to the repo's no-comments rule. **REPRODUCED** (`git grep -c -E '^\s*//'` on pipeline/src, pipeline/scripts, extension, scripts). Acceptance: no fragmentary comment lines remain, and token streams are still unchanged.

### Next development tasks

- [x] **T1 · Registry-wide refresh contract test (S).** Why: B1 shipped because `refresh-matrix.test.js` checks host grouping but not the runner's own limits. Add one test that builds the matrix from the real registry and asserts that each shard passes `refresh-shard.js` validation and that the worst-case shard runtime fits the step timeout. Acceptance: the test fails on HEAD and passes after B1/B6 are addressed.
- [ ] **T2 (partly done 2026-11-14: shared harness and BIP.INFO and MADKOM are priced with real fixtures; the other nine engines still need real auction fixtures, see Suggestion 2) · Engine conformance suite replacing config-only tests (M).** Why: 403 of 622 `parse-*.test.js` files only assert `id/teryt/label/typeof crawlActive`, yet the 1 November entry describes them as "full mock suites". Add one real saved fixture per engine and one shared conformance harness (engine → refresh partition → `buildCityData`/`buildLand` → `sanity-check`). Acceptance: each of the 12 engines has at least one fixture-backed case producing a priced, addressed, kinded record, and B2/B5/B7 are covered.
- [x] **T3 · Staged enablement for engine-based cities (M).** Why: enabling 485 never-published adapters at once caused B1 and B4 and made health meaningless. Add an explicit `pending_first_publish` lifecycle and enable cohorts (for example 25 per week) only once their engine passes T2 and the cohort's first hosted publish is clean. Acceptance: the health backlog drops to legacy-city findings plus at most one cohort, and the catalogue labels pending cities honestly. Done 2026-11-14: refresh cohort, onboarding list, engine-status gate, first cohort (Ruda Śląska, Limanowa) and the pending-city catalogue label; further cohorts are Suggestion 1.
- [x] **T4 · Publication dead-man check with one summary (S).** Why: the municipal freeze has been invisible for 24 days, and per-city issue sync was deliberately disabled for noise. Add a check in the daily health workflow: fail with one summary line (and at most one rolling issue) when the newest `data: refresh cities` commit is older than 2 days. Acceptance: the check would have fired on 23 October and opens or updates at most one issue.
- [x] **T5 · Truth pass on the 1 November milestone docs and site copy (S).** Why: TODO/ROADMAP state "619 enabled feeds", "All Quality Gates Green" and ">4,900 unit tests". The repo actually has 134 cities with published data, 485 never published, a health run with 635 findings and 4,841 tests. `site/index.html:41` claims daily updates. Acceptance: docs distinguish registered from published from healthy, with dated numbers, and the site copy stops promising daily updates while publication is stale.
- [ ] **T6 · Start and record the alert-interest validation window (S, owner input).** Why: `ALERT-VALIDATION.md` requires the deployment date to be recorded in TODO before the 30-day gate can be evaluated, and no start date is recorded. Acceptance: the TODO entry has the real `/alerty/` availability date and the date of the single planned `report-alert-interest.mjs` evaluation.

### Feature ideas

- [ ] **F1 · Static per-city RSS/Atom feeds of new auctions (S–M).** Problem: people who want alerts today must come back daily or install the extension. Static feeds (`/feed/<city>.xml`, optionally per kind) give self-service alerts with no accounts, no e-mail and no personal data. Signal: feed request counts in Cloudflare (separate from page views) and at least 10 distinct subscribers' readers over 30 days.
- [ ] **F2 · Calendar export for auctions and deposit deadlines (S).** Problem: missing the `wadium_deadline` or `viewing_date` disqualifies a bidder. Add an `.ics` link per active listing and a combined `.ics` for the extension watchlist, generated client-side. Signal: `.ics` downloads per listing view and repeat use from the same watchlist.
- [ ] **F3 · Next-round price expectation (M).** Problem: buyers wonder whether to wait for a cheaper second or third round. Use each city's historical round-to-round reductions, which the data already has as rounds plus starting prices, to show "a typical next round is −X% (n observations)" on active listings, with low-sample suppression. Signal: clicks on the explanation, and backtested error against concluded rounds published in the doc.
- [ ] **F4 · View-time freshness indicator (S).** Problem: users cannot tell whether a city's list is current (see B8 and the current 24-day freeze). Show "source checked N days ago" computed in the browser on city pages, the archive and the popup, with a warning colour after 3 days. Signal: fewer contact-mail questions about missing auctions, and the indicator matching health output.
- [ ] **F5 · Map of active land plots (M).** Problem: land buyers think in locations, not addresses, and ULDK/geoportal enrichment already exists for many plots. Add a lightweight map on the city page (static tiles plus parcel centroids) linking to the existing geoportal deep links. Signal: map interactions per land-page view, and land-page engagement compared with the list-only baseline.
- [ ] **F6 · Watchlist export/import in the extension (S).** Problem: watchlists live only in one browser's `chrome.storage.local` and are lost on a new device. Add JSON export/import (no server, no new permission). Signal: import counts are not measurable without telemetry, so judge by the absence of "lost my watchlist" mails and store-review mentions.

### Unverified suspicions

- No municipal publication happened between 22 October and 1 November either, before B1 existed (0 oversized shards then). B6 (a timed-out shard) is a plausible cause; the Actions logs for those runs were not read.
- `pipeline/src/cities/kowal/index.js` crawls only category `166-2026`. If Nefeni year categories roll over, the feed will go silently empty in 2027.
- Most new engines return `crawlResults = async () => []`, so the 485 engine-based cities would have no sold/unsold outcome history, which the README headline promises. This is a scope gap rather than a defect, and was not confirmed against the plan docs.
- The engines swallow fetch errors (`catch {}` / `catch { break }`), so a partially failed category page looks like a complete, shorter board. For cities with prior data, retention probably masks this; it was not tested.
- Test results under Node 20 (the version CI uses) were not checked.

### Already recorded elsewhere (still open)

- Chrome Web Store v1.33.0 submission and verification (owner account).
- Daily refresh failure triage on quarantined city feeds (Current queue).
- Racibórz/Pszczyna residential-egress exemptions expired: kept as visible hard gaps per `PL-EGRESS-PLAN.md`.
- PKP and Świętochłowice hosted-runner reachability; Brzeg's waiting room.
- Source repairs for Bytom, Ząbkowice Śląskie, Kwidzyn land tables, Trzebnica, Wałbrzych, Zgorzelec, and Kraków/Jarocin incomplete results.
- Search Console ownership and sitemap acceptance (owner account).
- 30-day received-interest evidence for `/alerty/` (external gate; see T6 for the missing start date).
- `RODO-DRAFT.md` awaiting owner and lawyer review; newsletter ESP/send integration (P1-D) not built.
- Per-city issue sync disabled by default since `343fb8d73` (deliberate noise reduction; T4 proposes one summary signal instead).

### Attachment extraction and first cohort — 2026-11-14

- `pipeline/src/core/engine-attachments.js` reads each announcement's PDF/DOC attachment (text layer, OCR fallback; at most 30 attachments per crawl, 3 per notice) and extracts starting price (only when exactly one distinct price appears), deposit, announced auction date, usable area, ownership share and multi-lot land tables (one plot per parcel row). `enrichFromAttachments` merges this into the headline records before canonicalization.
- Real end-to-end proof in an isolated worktree with strict `sanity-check.js` clean: Ruda Śląska (BIP.INFO, scanned OCR notice) published 1 flat: Ryszarda Siekiela 23/6, 1/3 share, 58 000 zł, 43.7 m², auction 2026-12-08; Aleksandrów Łódzki (MADKOM) published 7 active priced plots in Brużyczka (parcels 43/71–43/85, auction 2027-01-12) plus archived history. Fixtures: `tests/fixtures/engines/*attachment*`.
- **BIP.INFO and MADKOM are now `priced`.** Nefeni and REKORD SI stay `headline-only` (REKORD SI notices are multi-lot documents; Nefeni's attachment API is untested), the other seven `unverified`.
- First onboarding cohort (`onboarding-cohort.js`): `ruda-slaska` and `limanowa`; `aleksandrow-lodzki` was already in the cohort through its committed `meta.json`. An isolated refresh of the first six of 69 MADKOM cities found one more qualifier (Limanowa: 3 properties, 2 plots, 1 active priced listing, sanity clean); the others had no active priced listing at the time (Polkowice, Przysucha, Nowy Tomyśl: none; Świątniki Górne: 3 unpriced plots; Alwernia: no data). The batch was stopped by the owner before the remaining 62 were evaluated.
- Catalogue: a registered adapter that never published is now `not_monitored` with `pending_first_publish: true`, no `pipeline_id` and `searchable: false`, so the extension, archive and SEO pages neither fetch nor list it. On the committed index this turns 486 cities from "temporarily unavailable — retained data" into pending, leaves 133 searchable, and needs no extension release because `not_monitored` is an existing label.

### Suggestions — not accepted work (2026-11-14)

1. **Evaluate and enrol the remaining 62 MADKOM cities (M, mostly waiting).** Run isolated refreshes per city (about 2 minutes each on the Pi, two at a time), enrol those with an active priced listing and clean sanity in cohorts of about 25, then repeat for BIP.INFO's other cities. Acceptance: each enrolled city's first hosted publication is clean and health shows no new `meta-missing` or `empty-data`.
2. **Promote the remaining engines (L).** Nefeni (Kowal's attachment API), REKORD SI (multi-lot notices) and the seven unverified engines each need a real auction fixture and attachment text before they can reach `priced`.
3. **Re-render `site/og-image.png` and update the Chrome Web Store text (owner, S).** The image and `extension/manifest.json` / `WEB_STORE_LISTING.md` still say "619 kanałów"; changing the manifest is a versioned extension release, so it was left untouched.
