# Workflow catalog

Eight workflows, numbered so the Actions sidebar sorts in pipeline order.
The daily chain is **1 → (data commits) → 3**, guarded by **2**; everything
else is periodic or PR-gated.

> **Renaming rule:** `3. Deploy site to OVH` triggers off workflow **1 by its
> display name** (`workflow_run` resolves names, not filenames). If you rename
> `1. Refresh auction data`, update the `workflows: [...]` list in
> `ovh-deploy.yml` in the same commit or the site stops deploying after crawls.

| # | File | Name | Triggers | What it does |
|---|---|---|---|---|
| 1 | `refresh.yml` | Refresh auction data | daily 04:00 UTC · push to `main` touching pipeline code · manual | The main crawl. A bounded matrix runs source-aware shards on read-only hosted jobs; each city still receives an isolated worktree, subprocess, timeout, log and outcome, so one failure cannot stop the shard. Racibórz/Pszczyna require residential egress and remain excluded with last-good status; there is no local production fallback. One write-enabled municipal publisher requires the exact artifact set, applies only hashed/allowlisted validated files, preserves failed cities' last-good files, records every attempt in the index and commits once. Providers use the same trust separation and retain PKP's fresh-runner retries. `triage` files/updates/closes per-city `[city-broken]` issues (opt-in via `ENABLE_ISSUE_SYNC=true` / `sync_issues` input to eliminate automated email flooding). The matrix covers the refresh cohort (published cities plus ids in `pipeline/src/cities/onboarding-cohort.js`), shards hold at most 10 cities, and each shard has a 90-minute budget so unrun cities are reported failed instead of blocking publication. |
| 2 | `health.yml` | Data health check | daily 07:00 UTC · PRs touching `data/**` · manual | Silent-breakage guard over the *committed* data (no network): checks national integrity status, capability-aware property/land counts, land schema/identity, valid-empty evidence, failed attempts, per-source degradation and freshness; provider freshness/count/identity/deduplication remains separate. City FAILs feed the `[city-broken]` issue pipeline (label `health-check`, opt-in via `ENABLE_ISSUE_SYNC=true` / `sync_issues`); a provider failure currently fails the workflow without masquerading as a city incident. The daily run also fails when the newest `data: refresh cities` commit is older than 2 days and maintains a single `publication-stalled` issue (edited in place, closed on recovery). |
| 3 | `ovh-deploy.yml` | Deploy site to OVH | after workflow 1 completes (`workflow_run`) · push to `main` touching `site/`/`data/`/`extension/` · manual | **The only deploy.** Builds `_site/` via `build-site.sh` and SFTP-mirrors it to OVH shared hosting (DNS points there). Secrets: `OVH_FTP_SERVER/USERNAME/PASSWORD`. |
| 4 | `newsletter.yml` | Weekly newsletter digest | Mondays 06:00 UTC · manual (`include_concluded` input) | Renders the "new auctions this week per city" Markdown/HTML digest into `newsletter/` and commits the `seen.json` delta state. Generation only — no ESP/send integration yet (TODO P1-D). |
| 5 | `extension-ci.yml` | Extension CI | PRs touching `extension/**` or its guard files · manual | `web-ext lint` (Firefox-only errors allowlisted in `check-extension-lint.mjs`) + manifest validation + the normalize-parity and version-lockstep tests. PR gate for the user-facing artifact. Pinned to `ubuntu-24.04` because Playwright cannot install Chromium on `ubuntu-latest` (26.04). |
| 6 | `security.yml` | Security | push to `main` · every PR (including stacked reviews) · Mondays 07:00 UTC · manual | Enforces GitHub-hosted runners (`ubuntu-latest` or a pinned `ubuntu-YY.MM`; rule in `pipeline/src/core/workflow-runner-policy.js`), runs CodeQL, requires zero open CodeQL alerts on `main` for non-PR runs, and runs blocking Trivy dependency/secret scanning at medium severity or above. Findings are also uploaded to the Security tab. |
| 7 | `backfill.yml` | Backfill (manual) | manual only | Bounded historical refresh that primes cold OCR/text caches for new cities. It uses smaller source-aware hosted shards, an 80-minute per-city timeout inside a 350-minute shard, city isolation and the same exact-set single-publisher boundary as workflow 1; it shares the refresh concurrency lock. |
| 8 | `inventory.yml` | Refresh official city inventory | annual 10 January · relevant PRs · manual | Downloads official GUS TERYT files on a GitHub-hosted read-only job, verifies the 1,026-city SIMC manifest and targeted importer tests, then passes exactly five allowlisted generated files to a separate publisher. PR runs never publish. No private-network credentials or local runner are used. |

## Failure handling & notifications

- A **broken city** does not stop its shard (per-city errors are caught by
  design). Its failed outcome updates public status without replacing last-good
  files. Detection lives in the `triage` job: each city result classifies its
  own log/meta (`pipeline/scripts/triage-report.js`) and a
  broken city gets exactly one open issue —
  `[city-broken] <id>: <classification>` — whose body is a paste-into-Claude-Code
  fix prompt, with the fetched bytes attached as a `triage-<id>` artifact
  (14-day retention). The issue auto-closes when the city refreshes green.
  A green health run with issue sync also closes the issue of an accepted
  permanent gap (`pipeline/scripts/accepted-gaps.js`).
  GitHub's issue notifications are the alert channel.
- Issue sync loads the open city-issue inventory once. Repeat failures produce
  no comments, including when the other monitor also sees the incident. Changing
  stale/recheck/exemption ages and failed-attempt timestamps stay in workflow
  evidence instead of changing titles daily; legacy titles migrate once.
  Changed failure modes update the owning issue in place without an extra
  comment. New incidents and recovery comments/closures remain visible, and
  ownership/empty-data close guards remain in force. Health allows 15 minutes
  overall and bounds issue sync to 10 minutes so notification work cannot consume
  the final health-gate budget. Health enforcement and workflow failure statuses
  remain unchanged. Personal GitHub Actions/watch email preferences are separate
  account settings; this policy reduces automated issue activity at its source.
- The setup test gate runs before any crawl. A setup failure leaves every feed
  unchanged; per-city staleness may therefore have a shared pipeline cause.
  Deployment still runs on refresh completion to publish available data/status;
  a successful deployment is not evidence that the data refreshed.
- Classifications: `source-unreachable`, `layout-change`, `sanity-failure`,
  `adapter-error`, `timeout` (from workflow 1); `stale-data`, `empty-data`,
  `meta-missing`, `land-data`, `source-degraded`, `refresh-failed`,
  `validation-quarantine-expired`, `exempt-expired` (from workflow 2).
- E2E test of the whole loop without breaking anything real:
  `gh workflow run refresh.yml -f only_city=augustow -f force_fail=augustow`
  (opens a test issue) → re-run without `force_fail` (auto-closes it).

## Concurrency locks

- `refresh` — shared by workflows 1 and 7 (one crawl at a time).
- `ovh-deploy`, `newsletter` — serialize their own runs.
- `official-city-inventory` serializes official inventory publication.
- Health / security / extension-ci cancel superseded runs per ref.

## Removed

- `pages.yml` (manual GitHub Pages fallback deploy) — deleted July 2026; OVH is
  the only host. Recover from git history and repoint DNS if OVH ever dies.
