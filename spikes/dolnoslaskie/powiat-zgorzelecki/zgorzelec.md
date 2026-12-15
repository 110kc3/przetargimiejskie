# Spike — Zgorzelec (Dolnośląskie · powiat zgorzelecki)
> **Status:** spike LIVE — 2026-07-08. VERDICT: BUILD (Low effort).

## TL;DR
Gmina Miejska Zgorzelec (Urząd Miasta) sells municipal property — including **lokale mieszkalne** — via *ustny przetarg nieograniczony na sprzedaż*. Announcements and results are published on the city BIP `zgorzelec.bip.info.pl`, which runs the **bip.info.pl** hosted CMS: clean server-rendered HTML, dated article lists, comma-path document URLs (`dokument,iddok,NNNN,idmp,MM,r,r`). Dedicated "Ogłoszenia o przetargu" board plus a separate "Rozstrzygnięcia" (results) board. Volume is low-to-modest and mixed with land; current active board skews to land, but flat sales recur (Kościuszki 2/3, Staszica 5/4, Domańskiego 2/1 confirmed). Closest analog: any small Dolnośląskie bip.info.pl gmina (Złotoryja / Lwówek Śląski pattern). No technical blockers.

## 1. Sells municipal property at auction?
**YES — confirmed, incl. flats.** The Urząd Miasta Zgorzelec (Wydział Gospodarki Nieruchomościami, symbol WGN) runs `ustny przetarg nieograniczony` for sale of municipal property. A standing procedural page is titled **"Sprzedaż lokali mieszkalnych i niemieszkalnych oraz nieruchomości zabudowanych i niezabudowanych w drodze przetargu"** — flats are an explicit, recurring category. Confirmed lokal-mieszkalny sale auctions (via search index + BIP):
- ul. Kościuszki 2/3 — I ustny przetarg nieograniczony na sprzedaż lokalu mieszkalnego (BIP dokument iddok 5842, legacy host).
- ul. Staszica 5/4 — ustny przetarg nieograniczony na sprzedaż lokalu mieszkalnego + oddanie w użytkowanie wieczyste udziału w gruncie.
- ul. Domańskiego 2/1 — ustny przetarg nieograniczony na sprzedaż lokalu mieszkalnego (grunt UM Zgorzelec).

The active "Ogłoszenia o przetargu" board on the day of this spike carried 1 land auction (ul. Francuska, III ustny przetarg na sprzedaż nieruchomości niezabudowanej, ważne do 04.08.2026) + 1 conservation-works contract — i.e. flat auctions cycle in and out rather than being permanently open, and the mix includes land. Both natural and legal persons may bid; 10% wadium.

## 2. Where published? (hosts + boards, URLs)
**Primary — city BIP (bip.info.pl CMS):**
- Ogłoszenia o przetargu (announcements): `https://zgorzelec.bip.info.pl/index,idmp,32,r,r`
- Rozstrzygnięcia (results / informacja o wyniku): `https://zgorzelec.bip.info.pl/index,idmp,34,r,r`
- Standing sale-procedure page: `https://zgorzelec.bip.info.pl/dokument,iddok,51,idmp,589,r,r`
- Tablica ogłoszeń: `https://zgorzelec.bip.info.pl/index.php?idmp=50&r=r`
- Yearly archives: `https://zgorzelec.bip.info.pl/index.php?r=r&idmp=714` (2023), `idmp,394` (archive)
- Document URL pattern: `dokument,iddok,NNNN,idmp,MM,r,r` (also `dokument.php?iddok=NNNN&idmp=32&r=r`, printable `dokument_druk.php?iddok=NNNN`).

**Legacy host (older notices, still indexed):** `bip.um-zgorzelec.dolnyslask.pl` (dolnyslask.pl regional BIP) — e.g. `dokument_druk.php?iddok=5842` (Kościuszki 2/3 flat). New authoritative source is `zgorzelec.bip.info.pl`.

**Do NOT confuse** with `bip.gmina.zgorzelec.pl` — that is the rural **Gmina Zgorzelec** (separate JST), out of scope; our target is the town Gmina Miejska Zgorzelec.

Contact: Wydział Gospodarki Nieruchomościami, tel. 75 77 59 900 w. 0174/0175/0170; ul. Domańskiego 6.

## 3. Format + rendering
- **Server-rendered HTML** — bip.info.pl hosted CMS. Article lists are dated HTML; individual notices are HTML documents at `dokument,iddok,...`. Confirmed live via fetch of the announcements board and the sale-procedure page (both plain server HTML, no JS gate).
- **No SPA, no auth, no CAPTCHA** observed.
- Full ogłoszenia are typically inline HTML text; some longer notices may attach a **born-digital PDF** — handle with `pdfText` if encountered (OCR unlikely on this CMS).
- Printable variant (`dokument_druk.php`) offers a clean text version if the styled page is noisy.

## 4. Volume + achieved-price stream
- **Volume:** Low-to-modest. A handful of property auctions run per year across the mixed board (flats + land + occasional lokal użytkowy). Flat auctions recur but are not high-frequency; expect ~a few flats/year, some as II/III przetarg (repeat when unsold).
- **Achieved-price stream:** YES — a dedicated **Rozstrzygnięcia** board (`idmp,34`) publishes `informacja o wyniku przetargu` notices (cena osiągnięta / nabywca, or wynik negatywny). Announcement board carries `cena wywoławcza`; result board carries the hammer price. Both parseable from server HTML.

## 5. Adapter effort + verdict (closest analog; blockers)
- **Closest analog:** Small Dolnośląskie **bip.info.pl** gmina — **Złotoryja** / **Lwówek Śląski** pattern (identical CMS: `index,idmp,NN,r,r` boards + `dokument,iddok,...` docs + separate results board). Clone that shape.
- **CMS family:** bip.info.pl hosted BIP (server-rendered HTML; WordPress/custom-HTML family in ADAPTER-GUIDE §3 terms — plain HTML tables/articles).
- **Effort:** **LOW.** List board (idmp,32) → article fetch → regex/DOM parse (address via parseAddress, powierzchnia użytkowa, cena wywoławcza, wadium, date, round); second pass over results board (idmp,34) for cena osiągnięta. Filter out land/dzierżawa/contracts. Optionally crawl yearly archives for backfill (bounded).
- **Blockers:** None. No rate-limit/auth signals. Only watch-item: separate announcement vs result boards, and a mixed property/land/procurement stream (classify + drop non-flat where flats are the target — though land is also in-scope for the wider dataset).

**VERDICT: BUILD (Low effort)** — recurring municipal flat auctions on a clean bip.info.pl server-HTML BIP with a dedicated results board; standard Dolnośląskie analog, no blockers.

## Partial source/asset audit — 2026-10-19 (Codex)

The [current announcement board](https://zgorzelec.bip.info.pl/index.php?idmp=32&r=r)
has two rows: land sale `iddok=18421` (Francuska, IV auction, 20 October 2026),
and procurement `iddok=16040` (organ-conservation work). No current flat was
observed. The procurement row must not become a property sale.

The [announcement archive index](https://zgorzelec.bip.info.pl/dokument.php?iddok=10598&idmp=394&r=r)
links year boards 2026→2020. Its [2026 board](https://zgorzelec.bip.info.pl/index.php?idmp=836&r=r)
has three sale documents (18437, 18282, 18281), including two built properties.
The existing adapter does not walk these year boards, so its current-board
success is not an exhaustive source-coverage claim.

The [result root](https://zgorzelec.bip.info.pl/index.php?idmp=34&r=r) asks the
reader to select a subcategory. The [result archive index](https://zgorzelec.bip.info.pl/dokument.php?iddok=11762&idmp=402&r=r)
links 2025/2024/2023 using `/admin/mp.php?idmp=807/740/716` URLs. Public board
views for those identifiers returned `brak dokumentów` in this probe. Neither
that placeholder nor a zero parser count proves complete result discovery.
Keep degraded property coverage visible until an explicit complete-source check
and archive policy are implemented. Full review remains open and its deadline
is not renewed by this partial check.


## Archive and parcel repair — 2026-10-20 (Codex, partial audit)

The announcement archive explicitly links 2026–2020; discovery now follows those
year boards, including 2026 board 836. Board/form page identities, known document
routes and printable article IDs are validated. Only actual source page links
are followed; absent, ignored, failed or capped pages cannot prove completeness.
The crawl remains bounded by 12 pages, eight year boards and 120 documents per
stream. Later refreshes merge retained land history.

[Banacha notice 18437](https://zgorzelec.bip.info.pl/dokument.php?iddok=18437&idmp=836&r=r)
contains two individually priced rows: **15/57, district I, 1,006 m² / 113,100 zł**
and **15/58, district I, 978 m² / 112,100 zł**, auction 13 October 2026. They are
separate lots, not one combined plot carrying only the first price/area.
[Armii Krajowej 48 / 18282](https://zgorzelec.bip.info.pl/dokument.php?iddok=18282&idmp=836&r=r)
explicitly gives usable residential floor area **99.30 m²** (parcel **792 m²**),
while [Reja 4 / 18281](https://zgorzelec.bip.info.pl/dokument.php?iddok=18281&idmp=836&r=r)
gives **90.70 m²** (parcel **636 m²**). Cellars and outbuildings do not supply
the floor area. Exact source-region fixtures cover all three.

The current result root still says to select a subcategory. Its archive links
administrative URLs; the adapter never requests those administrative paths, only
corresponding public board probes. Their availability is not assumed, and the
result stream remains incomplete. Missing achieved prices or cancellation alone
cannot create an unsold result. Parsed results retain canonical source provenance.

Full isolated refresh: **4 properties / 3 plots** (previously one plot), all prior
keys and listing dates retained, strict integrity passes. Property/land checks
are healthy while coverage health reports only result incompleteness. No local
crawl data is published, no runtime/review deadline is promoted, and other asset
classes/full result discovery remain open.


## Hosted follow-up — 2026-10-20

Scheduled municipal publication `9f9d754d4` confirms **4 properties / 3 plots**,
healthy property/land checks and explicitly incomplete results. This confirms
one successful publication, without establishing full source coverage.


## Source migration — 2026-12-15

`zgorzelec.bip.info.pl` now answers "Strona nie istnieje", which left the city
52 days stale. The BIP moved to `bip.zgorzelec.eu`, a server-rendered CMS that
keeps the old menu ids as path suffixes: announcements
`/przetargi-21z/ogloszenia-o-przetargu-32z` (archive `archiwum-394z`, year
board `2026-836z`) and results `/przetargi-21z/rozstrzygniecia-34z` (archive
`archiwum-402z`, year board `2026-837z`). Year boards are linked only from the
site-wide menu on the home page. Notice bodies are the `<section>` of the
`#ssr-content` block.

The adapter was rewritten for the new site with fixtures captured from it. Live
crawl: 5 flat/building listings (including flat Reymonta 32/1, 57.61 m²,
140,000 zł, auction 2027-01-19) and 3 land plots. Only 2026 boards exist on the
new site, lists show at most 10 rows (a full list is treated as incomplete), the
Jagodzina 60 village house has no street address and is not parsed, and results
stay incomplete.
