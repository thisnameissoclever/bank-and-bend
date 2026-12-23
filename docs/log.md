# Wiki log

One entry per change to the wiki, newest last. Correct an earlier entry by adding a new one.

## 2026-12-21: started in grow mode

- Added `index.md`, `CLAUDE.md`, this log, the `/docs-*` commands, and the linter.
- Added frontmatter to the 13 existing pages in place. Their names, headings, and links are unchanged.
- Turned one existing warning each in `ARCHITECTURE.md` and `IMAGERY.md` into a trap paragraph.
- Left `docs/research/` out of the wiki as dated history.

## 2026-12-21: data typing and stocking species

- [[DATA-MODEL]](DATA-MODEL.md): stocking species are stored in lowercase in the spelling the filter shows. Legacy fields are now typed, and a test rejects untyped keys. `waterSpeedBasis` also allows `unknown`.
- [[SCORING]](SCORING.md): the two retired-score archives are described as not kept, with no file names.
- [[ARCHITECTURE]](ARCHITECTURE.md): read against the sign-in page change in #11. The text still holds, so only `verified_at` moved.

## 2026-12-21: review backlog check

- [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): added the review backlog check, `scripts/check-review-backlog.ts`. Each update starts from its list of due and undated reviews and unapplied proposals, and finishes only when it exits 0.
- [[METHODOLOGY]](METHODOLOGY.md), [[DATA-MODEL]](DATA-MODEL.md): a spot counts as checked when its sources were swept and reported nothing new. Every swept record gets new `checkedAt` and `nextReviewAt` dates. A proposal's `applied` key is a note.
- [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): the check also lists active spots whose status summary is 14 or more days old, counts a newer published record as replacing a proposal for a spot with no shared record, and names the option for each process, including the new `audit-overdue-spots` skill.
- [[METHODOLOGY]](METHODOLOGY.md): each run starts with the listed records and continues through the full catalog in scope. The skill list links `audit-overdue-spots`, the full-detail check of every overdue or undated spot.
- [[STOCKING]](STOCKING.md): the Thursday stocking automation starts and finishes with the check.
- [[DATA-MODEL]](DATA-MODEL.md): among the docs pages, the freshness rules state when a record counts as checked and which dates a sweep saves. The other pages and the skills link to them, and AGENTS.md keeps the principle. `accessAudit.checkedAt` moves only when parking, the route, and the bank are re-verified. A coverage search that writes an availability proposal runs the check with `--kinds proposals`.

## 2026-12-21: 14-day water-quality cadence and passed stocking plans

- [[DATA-MODEL]](DATA-MODEL.md): a swept water-quality record gets its next review 14 days out, matching the advisory panel's 14-day age notice. The example spot uses that date.
- [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): the review backlog check also lists a water-quality record checked 14 or more days ago, from the first day the advisory panel shows "Review is over 14 days old". The audit skills set that 14-day date.
- [[METHODOLOGY]](METHODOLOGY.md), [[SCORING]](SCORING.md): a passed scheduled stocking window keeps its stored `scheduled` status. Unless a source shows it was canceled or diverted, or a confirmed delivery of the same species already covers it, display and scoring treat it as delivered on its last day, labeled as a planned date. AGENTS.md holds the rule.

## 2026-12-21: plain availability wording

- [[DATA-MODEL]](DATA-MODEL.md): the generic `currentStatus` labels are hidden, other labels show in sentence case, an empty `currentStatus.label` shows no heading, and the status box is hidden when both `label` and `summary` are empty. Generic candidate labels and dated review summaries were cleared from the research so the detail panel shows only facts a visitor can use.

## 2026-12-21: second proposal file on one date

- [[DATA-MODEL]](DATA-MODEL.md): a run that needs a second availability proposal on one date names its file with the next free date.

## 2026-12-22: high-water check

- [[METHODOLOGY]](METHODOLOGY.md), [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): `scripts/check-water-levels.ts` now compares every place to stand on connected water with the highest water expected. A spot stays available only with a passing result, and its review date cannot pass the end of the forecast. A lake or pond beside a river also uses its own highest surveyed level, and a reason for leaving a spot out can end on a date.
- [[DATA-MODEL]](DATA-MODEL.md): lists `data/water-checks.json`.

## 2026-12-22: USGS readings move to the new service

- [[SOURCES]](SOURCES.md): gives the request for the USGS Water Data API, which replaces `waterservices.usgs.gov`. `scripts/check-water-levels.ts` now reads it.
- [[METHODOLOGY]](METHODOLOGY.md): a gauge whose newest reading is more than 36 hours old has no reading.

## 2026-12-22: permission on public land

- [[METHODOLOGY]](METHODOLOGY.md): bank fishing on public land counts as allowed when a search of the manager’s rules, notices, and pages finds nothing against it. A general rule that limits fishing to designated places does not turn a spot off when the manager promotes that site, or the one beside it, for fishing and no notice bars it.

## 2026-12-22: plain text in the spot details

- [[STOCKING]](STOCKING.md): says which events, notes, and summaries the detail panel shows.
- [[DATA-MODEL]](DATA-MODEL.md): research labels and search notes belong in `researchLog`. The heading for `unknowns` is updated.

## 2026-12-22: decision records for the Android and iPhone apps

- Added `adr/` with eleven decision records from the owner's design interview: the map source, the Expo app, updates, offline behavior, comments, accounts and sign-in, notifications, personal scoring weights, the administrator, builds and cost, and store requirements.
- [[IMAGERY]](IMAGERY.md): states that Google's map is the primary map and that the USGS layers are the fallback, with a warning that links the map-source record.
- `index.md` lists the records under Decisions, and `CLAUDE.md` adds `adr/` to the layout. `AGENTS.md` carries the map rule and points to the records. The root `CONTEXT.md` holds the glossary.
- [[lessons-learned]](lessons-learned.md): added the lesson to write an owner decision down in the session that hears it.

## 2026-12-22: the open items in the app decision records are settled

- [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md): the list file and detail files are no longer a proposal.
- [[0007-notifications]](adr/0007-notifications.md): moving to a new place sends no nearby notification.
- [[0008-personal-scoring-weights]](adr/0008-personal-scoring-weights.md): the research file uses the default weights, and the administrator can change the defaults in the admin panel.

## 2026-12-22: ten-mile outward coverage expansion

- [[COVERAGE]](COVERAGE.md): updated geographic scope and maintenance links for the December 22, 2026 ten-mile outward expansion from the 487-location catalog to 533 locations, referencing `docs/research/2026-12-22-coverage-expansion.md` and `data/coverage-expansion-2026-12-22.json`.

## 2026-12-23: coverage expansion corrections

- The [coverage expansion report](research/2026-12-22-coverage-expansion.md) records the corrected fishing and parking points, high-water decisions, and counts of disabled directions.
- [[lessons-learned]](lessons-learned.md) records how to check the pin against the actual standing position and confirm which water level applies there.

## 2026-12-22: interior coverage-gaps review

- [[COVERAGE]](COVERAGE.md): recorded the December 22, 2026 interior coverage-gaps review across the 533-location envelope with zero outward buffer, adding 51 accesses (14 in Washington and 37 in Oregon) to reach 584 locations, referencing `docs/research/2026-12-22-coverage-omissions.md` and `data/coverage-omissions-2026-12-22.json`.

## 2026-12-23: interior coverage research corrections

- [[lessons-learned]](lessons-learned.md): recorded how to verify fishing rules and advisories at water boundaries, distinguish pin support from directions availability, and check suggested fishing alternatives against the catalog. The interior coverage report, ledgers, and spot records reflect those corrections.
- [[lessons-learned]](lessons-learned.md) records how to verify posted release-site boundaries and align regional labels after a location moves. The interior report and ledgers also document the corrected Lake Harriet trout limits and the withheld Gust Backstrom fishing pin.

## 2026-12-23: mobile account verification

- [[ARCHITECTURE]](ARCHITECTURE.md) explains how the server verifies app access tokens and when it uses a website session.

## 2026-12-23

- [[0012-mobile-app-identity]](adr/0012-mobile-app-identity.md) records the approved Android package, iOS bundle, and app name.
- [[lessons-learned]](lessons-learned.md) explains how to verify delivery separately from planning.
- [[ARCHITECTURE]](ARCHITECTURE.md) describes the shared package, versioned downloads, and offline snapshots.
- [[0013-open-explore-on-the-map]](adr/0013-open-explore-on-the-map.md) records the map as the default on every app launch.
- [[lessons-learned]](lessons-learned.md) adds a comparison of the same spot on the website and in the mobile design so an overall score cannot hide a weak factor.
- [[0014-mobile-spot-details-and-filters]](adr/0014-mobile-spot-details-and-filters.md) records the phone and tablet layouts for Overview, Scores, and Filters.
- [[lessons-learned]](lessons-learned.md) records the Android startup failure caused by a missing database constructor.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how to keep the summary small and verify that Android packages the current offline catalog.
