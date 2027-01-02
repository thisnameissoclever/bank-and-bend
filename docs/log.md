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

## 2026-12-21: stocking summary in the detail panel

- [[STOCKING]](STOCKING.md): the passed-plan rule now reads as AGENTS.md words it, replacing the rule that a passed week stays scheduled until a source confirms it. A new section describes the detail panel summary from `lib/stocking-display.ts`: the last catchable delivery and its "scheduled" marker, ages in months for month windows, the young-fish line and its 3-year window, Next planned decided per water, office rows that are never summed, and source links.
- [[DATA-MODEL]](DATA-MODEL.md): the size table adds put, grow and take as young fish, and 3 fish per pound or fewer, `one-pound`, and a stated weight of 1 to 20 lb as catchable fish. A confirmed week with no reported size may repeat the schedule's label followed by `as scheduled`. The same-water rule says quantities are never added across accesses and Next planned is decided for the whole water.
- [[STOCKING-VIEW]](STOCKING-VIEW.md): a passed plan counts as a delivery for inclusion, the flag, and recency. The size rules are linked from Stocking fields instead of repeated.
- [[STOCKING]](STOCKING.md): the evidence section says which review fields the detail panel shows. The checked date, a status line, the delivery and plan sections, and source titles appear; the review summary, limitation, next review date, event notes, and source descriptions stay in the record and the corpus. The collapsed lists are Later plans and Other deliveries, and an assumed delivery's map flag is dashed and marked "scheduled".
- [[DATA-MODEL]](DATA-MODEL.md): `lib/stocking-display.ts` is listed as a source, and a weight in text that says `total`, such as `15 lb total`, never makes fish catchable.
- [[STOCKING]](STOCKING.md): only `confirmed-record` and `schedule-only` reviews count a passed plan as delivered.
- [[DATA-MODEL]](DATA-MODEL.md): in text that says `total`, only a weight marked per fish, including `/fish` and `avg`, makes fish catchable. [[STOCKING]](STOCKING.md) lists the age wording for a window that reaches the current month.
- [[STOCKING]](STOCKING.md): Stocking sources keep one link per host and path, titled by the first cited title that names the water, otherwise the first that isn't bookkeeping.
- Source cards in `data/spots.json` shared by five or more cards now say what the source covers instead of how it was checked. No page rule changed.
- Research record: [2026-12-21 stocking refresh](research/2026-12-21-stocking.md).
- [[STOCKING-VIEW]](STOCKING-VIEW.md): grouped map markers with the `+N` button, fits that keep markers clear of the map's controls, parking and fishing pins from zoom 13, and the foldable map key, which now shows on phones.
- [[DATA-MODEL]](DATA-MODEL.md): the research log stays in the stored research, `/api/corpus`, and the download; spot pages no longer show it.
- [[ARCHITECTURE]](ARCHITECTURE.md): the map key's fold choice is stored on the device.

## 2026-12-22: high-water check

- [[METHODOLOGY]](METHODOLOGY.md), [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): `scripts/check-water-levels.ts` now compares every place to stand on connected water with the highest water expected. A spot stays available only with a passing result, and its review date cannot pass the end of the forecast. A lake or pond beside a river also uses its own highest surveyed level, and a reason for leaving a spot out can end on a date.
- [[DATA-MODEL]](DATA-MODEL.md): lists `data/water-checks.json`.

## 2026-12-22: USGS readings move to the new service

- [[SOURCES]](SOURCES.md): gives the request for the USGS Water Data API, which replaces `waterservices.usgs.gov`. `scripts/check-water-levels.ts` now reads it.
- [[METHODOLOGY]](METHODOLOGY.md): a gauge whose newest reading is more than 36 hours old has no reading.

## 2026-12-22: Map pins and grouping rules

- [[STOCKING-VIEW]](STOCKING-VIEW.md): parking and fishing pins show from zoom 12 and hang below the selected marker when they would sit under it. Filters and stocking options now regroup markers, and the side detail panel counts as a control a fit avoids.

## 2026-12-22: overlapping plan windows

- [[STOCKING]](STOCKING.md): Later plans can include a window that is already running, which reads "Now through" its last day.
- Research record: the [2026-12-21 stocking refresh](research/2026-12-21-stocking.md) lists the source card and Drano Lake corrections made after the merge.

## 2026-12-22: Pin placement and Inspect on a filtered-out spot

- [[STOCKING-VIEW]](STOCKING-VIEW.md): a pin hangs when its body would cover anything the selected marker draws, a list selection keeps a closer zoom or goes to 11, and Inspect parking & bank moves the map to a spot the filters hide.

## 2026-12-22: C.D. Hale Road and upper Clackamas rules

- Research record: the [2026-12-21 stocking refresh](research/2026-12-21-stocking.md) places C.D. Hale Road on the East Fork Lewis. The Estuary Partnership page says the road ends at the Lewis River, just downstream of the East Fork. The 2012 water trail plan describes the shoreline as the East Fork, and the USGS river lines put the East Fork about 40 meters away and the Lewis River about 290, so the spot follows East Fork rules.
- The same record covers the bull trout warning at 12 Clackamas and North Fork Reservoir spots, the kokanee rule, and which river spots were checked by name only.

## 2026-12-22: permission on public land

- [[METHODOLOGY]](METHODOLOGY.md): bank fishing on public land counts as allowed when a search of the manager’s rules, notices, and pages finds nothing against it. A general rule that limits fishing to designated places does not turn a spot off when the manager promotes that site, or the one beside it, for fishing and no notice bars it.

## 2026-12-22: Pins never overlap

- [[STOCKING-VIEW]](STOCKING-VIEW.md): the two access pins never overlap, and an inspection of a spot the filters hide ends when the selection or the filters change.

## 2026-12-22: One search places the access pins

- [[STOCKING-VIEW]](STOCKING-VIEW.md): a moved pin takes the nearest place clear of the selected marker and the other pin, and points back at its true point.

## 2026-12-22: Inspect and the strip beside the detail panel

- [[STOCKING-VIEW]](STOCKING-VIEW.md): Inspect parking & bank keeps the pins and marker clear of the map controls, and the controls and fits use the strip the side detail panel leaves.

## 2026-12-22: plain text in the spot details

- [[STOCKING]](STOCKING.md): says which events, notes, and summaries the detail panel shows.
- [[DATA-MODEL]](DATA-MODEL.md): research labels and search notes belong in `researchLog`. The heading for `unknowns` is updated.

## 2026-12-22: decision records for the Android and iPhone apps

- Added `adr/` with eleven decision records from the owner's design interview: the map source, the Expo app, updates, offline behavior, comments, accounts and sign-in, notifications, personal scoring weights, the administrator, builds and cost, and store requirements.
- [[IMAGERY]](IMAGERY.md): states that Google's map is the primary map and that the USGS layers are the fallback, with a warning that links the map-source record.
- `index.md` lists the records under Decisions, and `CLAUDE.md` adds `adr/` to the layout. `AGENTS.md` carries the map rule and points to the records. The root `CONTEXT.md` holds the glossary.
- [[lessons-learned]](lessons-learned.md): added the lesson to write an owner decision down in the session that hears it.

## 2026-12-22: detail panel after both changes merged

- [[STOCKING]](STOCKING.md): the Stocking section lists deliveries, plans, and sources, and leaves out event notes and summaries, which replaces the earlier entry about them. The Stocking tab shows the section without its heading.
- [[DATA-MODEL]](DATA-MODEL.md): spot pages do not show `researchLog`, and Getting to the water shows each sentence once.
- [[SCORING]](SCORING.md): the Scores tab shows the one-line summary of each score, and scoring settings show the full description.

## 2026-12-22: the open items in the app decision records are settled

- [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md): the list file and detail files are no longer a proposal.
- [[0007-notifications]](adr/0007-notifications.md): moving to a new place sends no nearby notification.
- [[0008-personal-scoring-weights]](adr/0008-personal-scoring-weights.md): the research file uses the default weights, and the administrator can change the defaults in the admin panel.

## 2026-12-22: the detail panel takes its width from the map

- [[STOCKING-VIEW]](STOCKING-VIEW.md): from 761 px up the map sits beside the panel, Inspect hides the panel up to 1120 px, a day filter shows only deliveries within it, and a confirmed range counts from its first day.
- [[STOCKING-VIEW]](STOCKING-VIEW.md): the list steps aside for the panel from 761 to 1000 px, cut counts are hidden, the key names the symbols in view, and stocking cards read “Next planned” and name the previous fish.

## 2026-12-22: ten-mile outward coverage expansion

- [[COVERAGE]](COVERAGE.md): updated geographic scope and maintenance links for the December 22, 2026 ten-mile outward expansion from the 487-location catalog to 533 locations, referencing `docs/research/2026-12-22-coverage-expansion.md` and `data/coverage-expansion-2026-12-22.json`.

## 2026-12-22: interior coverage-gaps review

- [[COVERAGE]](COVERAGE.md): recorded the December 22, 2026 interior coverage-gaps review across the 533-location envelope with zero outward buffer, adding 51 accesses (14 in Washington and 37 in Oregon) to reach 584 locations, referencing `docs/research/2026-12-22-coverage-omissions.md` and `data/coverage-omissions-2026-12-22.json`.

## 2026-12-23: counts and tags after a move

- [[STOCKING-VIEW]](STOCKING-VIEW.md): a marker’s count and tag hide together at the map’s edge, fits keep clear of the imagery note, and the list steps aside for the panel up to 1100 px.

## 2026-12-23: canceled and diverted stockings

- [[STOCKING-VIEW]](STOCKING-VIEW.md) explains where to record a cancellation or diversion and how it affects upcoming plans and spot eligibility.

## 2026-12-23: overlapping Oregon stocking lists

- [[STOCKING]](STOCKING.md) explains how to preserve each office’s counts and show young fish separately when lists may overlap.

## 2026-12-23: coverage expansion corrections

- The [coverage expansion report](research/2026-12-22-coverage-expansion.md) records the corrected fishing and parking points, high-water decisions, and counts of disabled directions.
- [[lessons-learned]](lessons-learned.md) records how to check the pin against the actual standing position and confirm which water level applies there.

## 2026-12-23: interior coverage research corrections

- [[lessons-learned]](lessons-learned.md): recorded how to verify fishing rules and advisories at water boundaries, distinguish pin support from directions availability, and check suggested fishing alternatives against the catalog. The interior coverage report, ledgers, and spot records reflect those corrections.
- [[lessons-learned]](lessons-learned.md) records how to verify posted release-site boundaries and align regional labels after a location moves. The interior report and ledgers also document the corrected Lake Harriet trout limits and the withheld Gust Backstrom fishing pin.

## 2026-12-23: stocking schedule links

- [[STOCKING]](STOCKING.md) explains how the panel keeps separate schedule pages for the same water.

## 2026-12-23: mobile account verification

- [[ARCHITECTURE]](ARCHITECTURE.md) explains how the server verifies app access tokens and when it uses a website session.

## 2026-12-23: expand-coverage skill name

- [[METHODOLOGY]](METHODOLOGY.md): the coverage-expansion skill is now `$tw-expand-fishing-area` at `.agents/skills/tw-expand-fishing-area/SKILL.md`.

## 2026-12-23: Eugene, Springfield, and Harrisburg coverage expansion

- [[COVERAGE]](COVERAGE.md), [[DATA-MODEL]](DATA-MODEL.md), and [[METHODOLOGY]](METHODOLOGY.md) update the southern marker latitude bound from 44.0 to 43.8 degrees north to match `tests/model.test.ts`.
- The [2026-12-23 Eugene, Springfield, and Harrisburg coverage expansion](research/2026-12-23-eugene-harrisburg-coverage-expansion.md) records 44 new Oregon accesses (35 in Eugene and Springfield and 9 along the Harrisburg and Willamette River corridor north to Peoria Park), high-water checks, 15-meter inland bank moves, and two live high-water pauses in Washington.

## 2026-12-23: removed automated high-water gate

- Added [[0012-no-automated-high-water-gate]](adr/0012-no-automated-high-water-gate.md) recording the owner's decision to remove the automated lidar and river-gauge high-water check and deleting `lib/water-check.ts`, `scripts/check-water-levels.ts`, `tests/water-check.test.ts`, and `data/water-checks.json`.
- Updated [[METHODOLOGY]](METHODOLOGY.md), [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md), [[DATA-MODEL]](DATA-MODEL.md), and [[lessons-learned]](lessons-learned.md) (plus `index.md`, `AGENTS.md`, and the research skills) to remove the high-water gate steps and keep river levels as spot-note context.
- Reactivated the 13 open Harrisburg, Eugene, and Springfield spots from the December 23 expansion plus the 2 Washington spots (`grays-covered-bridge-north-bank` and `elochoman-beaver-creek-easement`) paused in that run.

## 2026-12-23: website accounts

- [[ARCHITECTURE]](ARCHITECTURE.md) describes sign-in, password recovery, public usernames, and removal of an account and its private records.
- [[lessons-learned]](lessons-learned.md) covers a switch of accounts while a deletion confirmation is open.
- [[0006-accounts-sign-in-and-onboarding]](adr/0006-accounts-sign-in-and-onboarding.md) records the sender decision. [[ARCHITECTURE]](ARCHITECTURE.md) lists the delivery limits and the Apple renewal deadline.

## 2026-12-23: account changes in another tab

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how password changes and sign-out stay tied to the verified session.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how the map checks who owns each save when accounts change between tabs.
- [[ARCHITECTURE]](ARCHITECTURE.md) explains how the browser recovers older preferences and confirms sign-out.
- [[lessons-learned]](lessons-learned.md) describes how to check the account header with larger text.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how two tabs can preserve unsent settings and how deletion clears them.
- [[0018-website-favorite-sign-in]](adr/0018-website-favorite-sign-in.md) records the guest favorite prompt and how the site resumes the save after sign-in.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how the site keeps pending favorites with the right sign-in and protects preference saves across tabs.
- Linked [[0018-website-favorite-sign-in]](adr/0018-website-favorite-sign-in.md) to the sign-in and save paths. [[ARCHITECTURE]](ARCHITECTURE.md) describes what happens to older unsent settings when an account connects.

## 2026-12-23

- [[0013-mobile-app-identity]](adr/0013-mobile-app-identity.md) records the approved Android package, iOS bundle, and app name.
- [[lessons-learned]](lessons-learned.md) explains how to verify delivery separately from planning.
- [[ARCHITECTURE]](ARCHITECTURE.md) describes the shared package, versioned downloads, and offline snapshots.
- [[0014-open-explore-on-the-map]](adr/0014-open-explore-on-the-map.md) records the map as the default on every app launch.
- [[lessons-learned]](lessons-learned.md) adds a comparison of the same spot on the website and in the mobile design so an overall score cannot hide a weak factor.
- [[0015-mobile-spot-details-and-filters]](adr/0015-mobile-spot-details-and-filters.md) records the phone and tablet layouts for Overview, Scores, and Filters.
- [[lessons-learned]](lessons-learned.md) records the Android startup failure caused by a missing database constructor.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how to keep the summary small and verify that Android packages the current offline catalog.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how the catalog keeps access records and the audit revision together during a refresh.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how to verify compressed catalog downloads.

## 2026-12-23: Stocking on phones and tablets

- [[0016-mobile-stocking]](adr/0016-mobile-stocking.md) records the first view of each tab and how anglers choose between nearby stocked spots.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how the mobile catalog handles closure updates that commit out of order and how it chooses between two local copies.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) describe how to keep pins usable before the first map loads.
- [[0017-tablets-and-foldables]](adr/0017-tablets-and-foldables.md) records support for tablet and unfolded phone screens.
- Linked the map, shared package, offline catalog, and [Explore launch decision](adr/0014-open-explore-on-the-map.md) to the mobile files that implement them.
- [[lessons-learned]](lessons-learned.md) records the check for research diagnostics in mobile source descriptions.

## 2026-12-23: shared emulator reservations

- [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md) describes how to reserve the Android emulator and verify ownership in both projects.

## 2026-12-23: first launch

- [[0020-first-launch-choice]](adr/0020-first-launch-choice.md) records the approved account choices and the return to Explore Map on later launches.

## 2026-12-23: first-launch recovery

- Added the permission order and storage recovery behavior to [[0020-first-launch-choice]](adr/0020-first-launch-choice.md) and the failed-read test case to [[lessons-learned]](lessons-learned.md).

## 2026-12-24: comment screening and first iOS build

- Recorded the public comment screening decision in [[0021-public-comment-screening]](adr/0021-public-comment-screening.md) and linked it from [[0005-comments]](adr/0005-comments.md).
- [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md) records the decision to wait for the account screens before the first iOS Simulator compile.

## 2026-12-24: stocking delivery and advisory IDs

- [[DATA-MODEL]](DATA-MODEL.md) explains how to preserve a delivery's identity through corrections and distinguish replacement water advisories. [[METHODOLOGY]](METHODOLOGY.md) links to the delivery rules from the stocking checks.

## 2026-12-24: project credentials

- [[0022-credential-storage]](adr/0022-credential-storage.md) records credential permissions, lifetimes, and encrypted synchronization. [[ARCHITECTURE]](ARCHITECTURE.md) links to the decision from the environment reference.

## 2026-12-24: mobile account configuration

- [[ARCHITECTURE]](ARCHITECTURE.md) lists the public build settings, sign-in callback, website dependencies, and session recovery behavior.

## 2026-12-24: mobile background catalog refresh

- [[ARCHITECTURE]](ARCHITECTURE.md) describes how the app schedules background catalog refresh and coordinates writes from separate runtimes. [[lessons-learned]](lessons-learned.md) records the checks for competing reads, unchanged responses, and older server revisions.

## 2026-12-24: resume offline

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how a running app picks up background downloads when the connection stalls or fails.

## 2026-12-24: mobile build checks

- [[lessons-learned]](lessons-learned.md) covers the website compiler’s checks on mobile tests and how to catch long native paths in a fresh checkout.

## 2026-12-24: custom weights

- [[SCORING]](SCORING.md) describes how custom weights inherit default weights. [[ARCHITECTURE]](ARCHITECTURE.md) covers account reads, saves, resets, and conflicting edits.
- [[lessons-learned]](lessons-learned.md) records how to check old scoring choices after preference cleanup.
- [[SCORING]](SCORING.md) explains how the website applies custom weights. [[lessons-learned]](lessons-learned.md) covers slider spacing and button alignment on the built page.

## 2026-12-25: store listing copy

- Added [[store-listing]](store-listing.md) with the Apple App Store and Google Play titles, descriptions, promotional text, and Oregon and Washington city coverage list.

## 2026-12-25: mobile store updates

- [[0003-app-updates-and-version-compatibility]](adr/0003-app-updates-and-version-compatibility.md) covers staggered store releases, minimum versions, and how to withdraw an update.

## 2026-12-25: mobile account settings and custom weights

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[SCORING]](SCORING.md) document `defaultWeightsRevision` in `/api/me`, mobile **Account & settings** (username, custom weights, sign-out, account deletion, and privacy link), offline weight storage, and revision-ordered default weights for signed-out refreshes.

## 2026-12-25: website comments and photos

- [[ARCHITECTURE]](ARCHITECTURE.md) describes comment tables, private photo storage proxying, EXIF and GPS stripping, OpenAI screening, account deletion cleanup, and the legacy notes migration script.

## 2026-12-25: mobile comments and photos

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[0005-comments]](adr/0005-comments.md) cover `X-Guest-Token` header issuance for native guest comments, on-device photo metadata stripping before upload, and viewer-scoped SQLite offline comment caching cleared on sign-out or account switch.

## 2026-12-25: administrator panel

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[0009-administrator-and-admin-panel]](adr/0009-administrator-and-admin-panel.md) document `/admin`, `/api/admin/*`, administrator photo access scoped to public comments only, and blocking enforcement.

## 2026-12-25: favorite notifications and push delivery

- [[ARCHITECTURE]](ARCHITECTURE.md), [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md), and [[0007-notifications]](adr/0007-notifications.md) document `db/003-notifications.sql`, RFC 8291 Web Push encryption, Expo push registration and silent catalog wakes, daily Pacific-day scheduling (`vercel.json`), availability and research triggers, and baseline handling that prevents backlogs.

## 2026-12-25: on-device nearby notifications and manual refresh

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[0007-notifications]](adr/0007-notifications.md) cover on-device `nearby-last-position-v1` storage, coordinate-free nearby baselines, silent deduplication against `Favorite stocked`, grouped local notifications on wake, and the `Manual only` background refresh mode (`mobile/src/nearby-notifications.ts`, `mobile/src/refresh-policy.ts`).

## 2026-12-25: privacy policy disclosures and store data forms

- [[store-listing]](store-listing.md) adds the Apple App Store App Privacy and Google Play Data Safety answers matching the updated `/privacy` disclosures (`app/privacy/page.tsx`) for accounts, comments and photos, FOSSGIS drive-time routing, on-device nearby location, push tokens, and account deletion.

## 2026-12-25: OpenRouter free multimodal comment screening

- [[0021-public-comment-screening]](adr/0021-public-comment-screening.md), [[ARCHITECTURE]](ARCHITECTURE.md), and [[store-listing]](store-listing.md) switch public comment and photo screening from OpenAI to OpenRouter zero-cost `:free` models (`google/gemma-4-31b-it:free` with `openrouter/free` fallback) via `OPENROUTER_API_KEY`, matching `app/privacy/page.tsx`.

## 2026-12-25: physical Android device checks

- `scripts/android-emulator.mjs` adds `claim-physical` and `release-physical`, and [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md) documents them. [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md) and `AGENTS.md` require agents to test release builds on attached, unlocked Android devices before handoff. [[lessons-learned]](lessons-learned.md) records the handoff that skipped it.

## 2026-12-25: favorites stored as JSON strings

- [[ARCHITECTURE]](ARCHITECTURE.md) warns against casting a bound parameter straight to `jsonb` and lists `lib/favorite-store.ts` and `lib/preference-storage.ts` as sources. [[lessons-learned]](lessons-learned.md) records the favorite that was saved as a string. `db/004-repair-string-favorites.sql` converts the affected records back to booleans.

## 2026-12-26: mobile Offline retry

- The mobile app now retries while it is marked offline because a refresh could not reach the server. The logic lives in `mobile/src/offline-tracker.ts`.

## 2026-12-26: mobile unsaved settings prompt, Saved toast, and position at launch

- Leaving Notifications & refresh with unsaved changes now asks whether to save, discard, or keep editing. The decision logic is in `mobile/src/unsaved-guard.ts`. A toast from `mobile/src/toast.tsx` replaces the inline saved note. With location already allowed, `mobile/src/use-travel.ts` reads the current position when the app opens.
- [[0023-mobile-position-at-launch]](adr/0023-mobile-position-at-launch.md) and [[0024-unsaved-notification-settings]](adr/0024-unsaved-notification-settings.md) record the owner's two decisions. [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md) now names `npm run android:release`.

## 2026-12-26: check that a physical device is idle before driving it

- [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md) adds the `device-idle` step and the rule against driving a device someone is using. `AGENTS.md` carries the same rule, and [[lessons-learned]](lessons-learned.md) records what prompted it.
- [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md) now says when the Offline label shows and lists `mobile/src/offline-tracker.ts`. [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md) lists the release build script as its source.

## 2026-12-26: match the store listing page to Google Play

- [[store-listing]](store-listing.md) now gives the Google Play name, short description, and feature graphic text the owner chose, and the rule to say "fishing", never "shore fishing".

## 2026-12-26: allow every Google Play signing certificate on the Maps key

- [[ARCHITECTURE]](ARCHITECTURE.md) now says which certificate fingerprints the Android Maps key needs, and [[lessons-learned]](lessons-learned.md) records the blank map in the first Google Play install.

## 2026-12-26: Google Play reviewer access and Maps disclosures

- [[store-listing]](store-listing.md) covers the reviewer login and the Android Maps SDK data included in the submission. [[lessons-learned]](lessons-learned.md) explains how to check the Play preview.

## 2026-12-26: mobile map and menu

- [[0025-mobile-map-and-menu]](adr/0025-mobile-map-and-menu.md) records the decision to remove mobile marker groups and close the menu by default.
- [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md) and [[lessons-learned]](lessons-learned.md) explain how to distinguish a failed download from slow local work.
- [[ARCHITECTURE]](ARCHITECTURE.md) and [[store-listing]](store-listing.md) give the new menu paths for notifications, account settings, and reviewer sign-in.

## 2026-12-26: iPhone build inputs

- [[ARCHITECTURE]](ARCHITECTURE.md) and [[lessons-learned]](lessons-learned.md) explain how Expo builds get the fishing catalog and how to check it before a paid build.

## 2026-12-26: Salem 20-mile coverage expansion

- [[COVERAGE]](COVERAGE.md) adds the 20-mile search around Salem to the geographic scope and evidence history. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md) holds the decisions, sources, and open questions.

## 2026-12-27: website deployment inputs

- [[ARCHITECTURE]](ARCHITECTURE.md#website-deployments) and [[lessons-learned]](lessons-learned.md) describe when Vercel skips a website build and how to check the decision.

## 2026-12-27: Salem expansion, review and pin corrections

- [[COVERAGE]](COVERAGE.md) counts 20 Salem additions, 7 active and 13 inactive, and 648 locations. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md) records 137 decisions and 13 activated existing banks. Hall's Ferry is off the map. The one angler account found, from 2013, describes carp and little bank access, and no source names bank fishing there for an accepted species.
- [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md) lists the 12 parking and bank pins corrected on centered 2024 state imagery, plus the two moved in a later check. It also updates the Independence trail notice and the Sports Park land sale.
- The later check moved the Sheridan Pond fishing pin off a small roofed structure and the Filbert Grove parking pin out of the accessible stall. It restored the opening on the southeast bank of Woodburn Pond, corrected the dog rule at Spong's Landing, and updated the Sports Park ramp and parking notes. Parking for bank anglers at Sports Park is unconfirmed.

## 2026-12-27: best-effort parking and latest imagery

- [[0026-best-effort-parking-and-latest-imagery]](adr/0026-best-effort-parking-and-latest-imagery.md) records the owner's decision that a parking pin is a best-effort position in the legal parking area, and that access reviews use the latest available imagery. [[ACCESS]](ACCESS.md), [[DATA-MODEL]](DATA-MODEL.md), and [AGENTS.md](../AGENTS.md) carry the same rules.

## 2026-12-27: Salem access rejudgment

- [[COVERAGE]](COVERAGE.md) counts 22 Salem additions, 19 active and 3 inactive, 650 locations, and 37 unresolved leads. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-access-rejudgment) lists the 17 activated listings, the two added banks, the listings kept inactive, and the withheld pins.

## 2026-12-27: Salem leftover-lead decisions

- [[COVERAGE]](COVERAGE.md) counts 28 Salem additions, 23 active and 5 inactive, 656 locations, and no unresolved leads. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-leftover-lead-decisions) records the activation of Walling Pond, the Jefferson ramp, and Upper Mill Creek BLM Park, the six added listings, and the missing fact behind each of the 30 excluded leads.

## 2026-12-27: Salem remaining inactive review

- [[COVERAGE]](COVERAGE.md) counts 28 Salem additions, 25 active and 3 inactive, and 656 locations. The three inactive additions are Dallas City Park, Bluegill Lake, and Luckiamute West Pond. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-remaining-inactive-review) records that Eola Bend and Lincoln Access became active, that Walling Pond now lists trout, and why six listings stayed inactive.

## 2026-12-27: Independence Sports Park and Luckiamute West Pond activated

- [[COVERAGE]](COVERAGE.md) counts 28 Salem additions, 26 active and 2 inactive, and 656 locations. The two inactive additions are Dallas City Park and Bluegill Lake. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-remaining-inactive-review) records why Independence Sports Park and Luckiamute West Pond became active, the new West Pond bank pin, and the reasons and latest image dates for the four inactive listings in the circle: Bluegill Lake, Dallas City Park, Turner Lake at the Oregon Fishing Club, and Joe Dancer Park.
- [[METHODOLOGY]](METHODOLOGY.md) links AGENTS.md with a regular Markdown link.

## 2026-12-27: latest imagery recheck

- Twelve listings that still cited only 2024 imagery were rechecked on the latest Esri image. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-latest-imagery-recheck) names each image date and what the image shows. Woodburn Pond was rechecked later the same day on the September 16, 2025 Esri image.

## 2026-12-27: Eola Bend, Lincoln Access, and latest pond pins

- [[COVERAGE]](COVERAGE.md) counts 28 Salem additions, 24 active and 4 inactive, and 656 locations. The four inactive additions are Dallas City Park, Bluegill Lake, Eola Bend, and Lincoln Access. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-remaining-inactive-review) records why those two banks stay inactive, the 20-mile and 20.5-mile circle totals, the West Pond sign wording, and the latest-image checks of the St. Louis and Sheridan fishing pins.
- [[0026-best-effort-parking-and-latest-imagery]](adr/0026-best-effort-parking-and-latest-imagery.md) is numbered after the mobile-map record already on `main`.

## 2026-12-27: Salem expansion, source and wording repairs

- The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md) marks its two inactive-additions tables and its list of seven inactive listings as second-review results. It says the update stays unfinished until the December 27 proposal is applied and the review backlog check exits 0, and it cites two accounts of the short, steep path at Mill Creek Park.
- Silverton Reservoir and Stayton Riverfront Park have their earlier source records and retrieval dates back. The newer Stayton findings have their own source IDs. Mill Creek Park and Nesmith Park cite sources for the walk to the creek. The status reasons at Woodburn Pond and Luckiamute West Pond no longer include dated imagery sentences.

## 2026-12-27: Salem imagery sources and border distances

- Nineteen listings that named a dated Esri image now cite that image. Walling Pond also cites the later summer 2024 state image. The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md#december-27-latest-imagery-recheck) says where high water or trees hide the bank. No pin moved.
- [[COVERAGE]](COVERAGE.md) and the Salem coverage expansion give 20.08 miles for Sheridan Pond and 20.11 miles for Lafayette Locks, measured to the parking pins.
- The status text at Luckiamute West Pond carries the reported request to keep back from the turtle-nesting area. The listing stays active.
- The [Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md) counts 17 older audit rows updated. The expansion ledger gives 20.08 miles for Sheridan Pond and 20.11 miles for Lafayette Locks.

## 2026-12-27: mobile map score spacing

- [[0034-mobile-map-score-spacing]](adr/0034-mobile-map-score-spacing.md) describes the shared Explore and Stocking setting and how each choice affects crowded maps.

## 2026-12-27: mobile Settings review

- [[lessons-learned]](lessons-learned.md#read-each-alert-switch-without-its-heading) covers alert switches, permission actions, heading spacing, and slider gestures.
- [[0035-mobile-settings-and-drive-filter]](adr/0035-mobile-settings-and-drive-filter.md) records the new Settings page and the position of Maximum drive in Filters.
- [[0036-mobile-map-and-results]](adr/0036-mobile-map-and-results.md) records the connected map and list, the selected spot preview, and the empty results bar.
## 2026-12-27: Lincoln Access activated

- [[COVERAGE]](COVERAGE.md) counts 28 Salem additions, 25 active and 3 inactive, and 656 locations. The three inactive additions are Dallas City Park, Bluegill Lake, and Eola Bend. The [Lincoln Access and Bluegill Lake recheck](research/2026-12-27-lincoln-bluegill-recheck.md) records the entrance, lot, and path evidence for Lincoln Access, its new parking pin, and why Bluegill Lake stays inactive. The [follow-up ledger](../data/coverage-followup-2026-12-27-lincoln-bluegill.json) holds both decisions and the current counts.

## 2026-12-27: finding Daybreak

- [[lessons-learned]](lessons-learned.md) records how to check earlier access decisions and search for both banks by the full park and launch name.

## 2026-12-27: correct water-level availability

- [[0012-no-automated-high-water-gate]](adr/0012-no-automated-high-water-gate.md) requires a confirmed access barrier before high water changes an existing verified listing.
- The [water-level availability review](research/2026-12-27-water-level-availability.md) records the catalog corrections, shared availability changes, and remaining access questions.

## December 28, 2026. Deep snow and fishing access

- [[0027-deep-snow-and-access]](adr/0027-deep-snow-and-access.md) records when credible local estimates can justify an unavailable listing and how to explain uncertainty.
- [[lessons-learned]](lessons-learned.md) explains how to keep both copies of the spot audit current.

## 2026-12-28: due spot review

- The [due spot review](research/2026-12-28-due-spot-review.md) covers 208 spots due by December 30. The Kelley Point canoe access is available again. Day use at Millersylvania remains unconfirmed. Bank & Bend will mark Rooster Rock lagoon unavailable from January 1 through April 30 unless Oregon confirms fishing is allowed there.

## 2026-12-28: Corvallis, Albany, and Linn County coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 10 Oregon additions (3 active records and 7 inactive) inside the existing geographic bounds and 150-minute road screen, bringing the catalog from 656 to 666 locations (239 Washington and 427 Oregon). Active records are Sunnyside Park Pond (with 32 scheduled 2026 and 2027 Oregon Department of Fish and Wildlife rainbow trout events), Adair Pond (Oregon Parklands E.E. Wilson parcel with special warmwater limits), and Thompson's Mills State Heritage Site (currently closed by dated schedule November 1 through May 21 for the Calapooia River stream closure and on New Year's Day). All 43 screened candidates are reconciled in the [Corvallis, Albany, and Linn County coverage expansion](research/2026-12-28-corvallis-albany-linn-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-corvallis-albany-linn.json](../data/coverage-expansion-2026-12-28-corvallis-albany-linn.json).

## 2026-12-28: South Pierce, Thurston, and Mason coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 3 Washington additions (2 active: Wapato Lake eligible-angler dock and Steilacoom Lake at Edgewater Park; 1 inactive: Island Lake in Mason County) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 666 to 669 locations (242 Washington and 427 Oregon) with 21 confirmed 2025-2026 trout deliveries. Long Lake Park in Lacey moves from unresolved to excluded under City of Lacey swim-area fishing rules, and all 21 screened candidates are reconciled in the [South Pierce, Thurston, and Mason coverage expansion](research/2026-12-28-south-puget-mason-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-south-puget-mason.json](../data/coverage-expansion-2026-12-28-south-puget-mason.json).

## 2026-12-28: Southwest Washington Coast, Lower Chehalis, and Satsop coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 4 Washington additions (all inactive unresolved: Black Lake southwest dock in Ilwaco, Chehalis River at Fuller Bridge, Satsop River at Double Bridges, and Satsop River at Wharton) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 669 to 673 locations (246 Washington and 427 Oregon) with 19 confirmed 2025-2026 Nemah Hatchery rainbow trout deliveries at Black Lake. All 31 screened candidates are reconciled in the [Southwest Washington Coast, Lower Chehalis, and Satsop coverage expansion](research/2026-12-28-sw-wa-coast-lower-chehalis-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-sw-wa-coast-lower-chehalis.json](../data/coverage-expansion-2026-12-28-sw-wa-coast-lower-chehalis.json).

## 2026-12-28: full research refresh

- The [full research refresh](research/2026-12-28-research-refresh.md) reconciles all 656 baseline Washington and Oregon listings from `60fa8b2` (the 17 expansion additions from pull requests #94, #95, and #97 landed separately the same day, bringing the catalog to 673), records five confirmed December 23 and December 24 Washington Department of Fish and Wildlife trout plants with distinct delivery IDs for same-day jumbo lots (Lake St. Clair, Icehouse Lake, and Little Ash Lake), aligns Foster Reservoir sibling scheduled size formatting, adds the December 17 joint Bonneville Pool (18 records) and The Dalles Pool (6 records) white sturgeon retention delays across 24 Columbia River listings, refreshes Kingsley Reservoir snow data and status summary in plain language with dated December 28 source entries, sweeps 660 governing land-manager and operator URLs live (preserving closure-boundary and season-transition review dates before January 11), retains earlier dates on 90 failed-source records (88 unresolved plus 2 changed Foster siblings), and proposes refreshed review dates for 110 shared availability overrides in [data/availability-proposals-2026-12-30.json](../data/availability-proposals-2026-12-30.json) (unfinished on the live site until applied post-merge and the review backlog check exits 0).

## 2026-12-28: Oregon North Coast coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 10 Oregon additions (1 active: Little Nestucca Boat Launch east bank; 9 inactive: Steiner, Roy Creek, Burton Fraser, Parks Landing, Bixby, Sue H. Elmore Park, Siskeyville Slide, Morrison Eddy Campground closed for the season, and Peninsula Day-use Area and Boat Launch) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 673 to 683 locations (246 Washington and 437 Oregon). Broadway Park in Seaside is excluded because Neawanna Creek above the 12th Avenue Bridge is closed to fishing, three prior 90-minute outside-range entries were re-screened, and the bundled December 22 North Coast entry was unpacked into individual records. All 22 screened candidates are reconciled in the [Oregon North Coast coverage expansion](research/2026-12-28-oregon-north-central-coast-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-oregon-north-central-coast.json](../data/coverage-expansion-2026-12-28-oregon-north-central-coast.json).

## 2026-12-29: Follow-up research refresh

- The [December 29 follow-up refresh](research/2026-12-29-followup-refresh.md) sweeps all 136 pre-December 28 availability records, all 162 pre-December 28 water-quality records, 16 older stocking records, and 30 older seasonality records across the 683-spot catalog using direct requests and headless Chromium for blocked agency pages. Availability dates moved to December 29 on 133 records (bringing December 28 or newer coverage from 547 to 680 of 683), water-quality dates moved to December 29 on all 162 records (521 to 683 of 683), and status summaries moved on 41 records (37 effectively active listings, raising December 28 or newer coverage from 329 to 365 of 365 while refreshing `lost-lake-clatsop-east-inlet-bank` from December 28 to December 29, plus 4 inactive records). Fresh December 28 snow station measurements and December 29 National Weather Service estimates updated Frog Lake, Mirror Lake, and Lower Twin Lake. Three availability records (`round-lake-west-bank`, `or-elk-rock-bank`, and `salmon-river-knight-park-bank`) retain earlier dates because governing pages hit a login gate, HTTP 403/404 responses, or an interactive CAPTCHA, and 16 stocking and 30 seasonality private/club records retain earlier dates because club reports require sign-in or the farm domain failed to resolve. Eleven shared availability updates sit in [data/availability-proposals-2026-12-31.json](../data/availability-proposals-2026-12-31.json) (unfinished on the live site until applied post-merge and the review backlog check exits 0).

## 2026-12-28: Upper Cowlitz corridor coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 3 Washington additions (all inactive unresolved: Leonard Bud Allen Park / Cowlitz Falls Campground on the Upper Cowlitz River, Harmony Lakeside Resort on Mayfield Lake sharing all 24 Mayfield Lake stocking events (22 confirmed rainbow trout deliveries, 1 confirmed tiger muskie delivery, and 1 scheduled annual-plan allocation), and Maple Grove Resort on the Upper Cowlitz River) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 683 to 686 locations (249 Washington and 437 Oregon). All 33 reconciled candidates are recorded in the [Upper Cowlitz corridor coverage expansion](research/2026-12-28-upper-cowlitz-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-upper-cowlitz.json](../data/coverage-expansion-2026-12-28-upper-cowlitz.json).

## 2026-12-28: Eastern Columbia Gorge corridor coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 6 additions (2 active: Columbia River at LePage Park and Railroad Island Park; 4 inactive unresolved: Columbia River at Cliffs Park and The Wall, Deschutes River at Heritage Landing west bank, and Little Klickitat River at Ekone Park with four confirmed 2025-2026 Goldendale Hatchery rainbow trout deliveries) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 686 to 692 locations (253 Washington and 439 Oregon). All 43 screened entries are recorded in the [Eastern Columbia Gorge corridor coverage expansion](research/2026-12-28-eastern-columbia-gorge-coverage-expansion.md) and [data/coverage-expansion-2026-12-28-eastern-columbia-gorge.json](../data/coverage-expansion-2026-12-28-eastern-columbia-gorge.json).

## 2026-12-29: Lincoln County and Oregon Central Coast coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 2 Oregon additions (both inactive unresolved on the Salmon River: Salmon River Hatchery and H.B. Van Duzer Wayside) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 692 to 694 locations (253 Washington and 441 Oregon). All 53 screened entries (11 inside 150 minutes and 42 outside) are recorded in the [Lincoln County and Oregon Central Coast coverage expansion](research/2026-12-29-lincoln-central-coast-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-lincoln-central-coast.json](../data/coverage-expansion-2026-12-29-lincoln-central-coast.json).

## 2026-12-29: Santiam Canyon, Detroit Lake, and Foster Reservoir coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 13 Oregon additions (1 active supported: Canyon Creek Recreation Site on the Little North Santiam River; 11 inactive unresolved: Elkhorn Valley Recreation Site, North Fork Park, Bear Creek Park, Salmon Falls Park, Hammond Park in Mill City, Minto Park in Gates, Big Cliff Reservoir hand-carry portage, Upper Arm Day Use Area, Santiam Flats Campground, Humbug Campground on the Breitenbush River, and Shea Point Viewpoint on Foster Reservoir; and 1 inactive blocked: Niagara County Park closed due to wildfire damage) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 694 to 707 locations (253 Washington and 454 Oregon). All 55 screened entries (31 inside 150 minutes and 24 outside) are recorded in the [Santiam Canyon, Detroit Lake, and Foster Reservoir coverage expansion](research/2026-12-29-santiam-detroit-foster-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-santiam-detroit-foster.json](../data/coverage-expansion-2026-12-29-santiam-detroit-foster.json).

## 2026-12-29: North Pierce, South King, Green and Puyallup Rivers, and Kitsap Peninsula coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 2 Washington additions (1 active supported: Waughop Lake at Fort Steilacoom Park; 1 inactive unresolved: Black Lake at Guerin Park west shore) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 707 to 709 locations (255 Washington and 454 Oregon). All 66 screened entries (16 inside 150 minutes and 50 outside across North Tacoma, Puyallup River, Lake Tapps, Pierce foothills, Anderson Island, Key Peninsula, South King County, Green River, North Mason / Tahuya Peninsula, and Kitsap Peninsula) are recorded in the [North Pierce, South King, Green and Puyallup Rivers, and Kitsap Peninsula coverage expansion](research/2026-12-29-north-pierce-south-king-kitsap-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-north-pierce-south-king-kitsap.json](../data/coverage-expansion-2026-12-29-north-pierce-south-king-kitsap.json).

## 2026-12-29: Yamhill, Molalla, Pudding River, and Upper Clackamas coverage expansion

- [[COVERAGE]](COVERAGE.md) counts 10 Oregon additions (0 active, 10 inactive: 2 supported winter-closed Timothy Lake accesses and 8 unresolved accesses) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 709 to 719 locations (255 Washington and 464 Oregon) with 22-event Timothy Lake stocking parity across North Arm, Oak Fork, and Stone Creek. All 39 screened entries (32 inside 150 minutes and 7 outside) are recorded in the [Yamhill, Molalla, Pudding River, and Upper Clackamas coverage expansion](research/2026-12-29-yamhill-molalla-upper-clackamas-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-yamhill-molalla-upper-clackamas.json](../data/coverage-expansion-2026-12-29-yamhill-molalla-upper-clackamas.json).

## 2026-12-29: Lane County, McKenzie River, Eugene, Springfield, and Harrisburg coverage revisit

- [[COVERAGE]](COVERAGE.md) counts 6 Oregon additions (1 active supported: Alton Baker Canoe Canal Midpoint Pond bank; 5 inactive unresolved: Eastgate Woodlands canal east end, Downtown Riverfront Park, Valley River greenway launch, Deadmonds Ferry Landing, and Monroe City Park on the Long Tom River) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 719 to 725 locations (255 Washington and 470 Oregon) with 66-event Alton Baker Canal stocking parity. All 62 screened entries (27 inside 150 minutes and 35 outside) and all 49 reconciled audit rows are recorded in the [Lane County, McKenzie River, Eugene, Springfield, and Harrisburg coverage revisit](research/2026-12-29-lane-mckenzie-eugene-revisit-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-lane-mckenzie-eugene-revisit.json](../data/coverage-expansion-2026-12-29-lane-mckenzie-eugene-revisit.json).

## 2026-12-29: Washington interior coverage revisit

- [[COVERAGE]](COVERAGE.md) counts 10 Washington additions (1 active supported: Mayfield Lake Ike Kinswa boat launch peninsula with 24-event stocking parity; 9 inactive with unresolved access audits: 6 unresolved or seasonal-closure listings at Rock Creek in Stevenson, North Toutle Hatchery on the Green River, Wind River Beaver Campground, Old Naselle Bridge, Knappton, and Clear Lake near Yelm with 12 confirmed rainbow trout releases, plus 3 emergency-closed Black River launches at Gate, Littlerock, and Old Highway 9) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 725 to 735 locations (265 Washington and 470 Oregon) and clearing all 72 legacy deferred and unresolved entries across the seven named Washington groups. All 30 freshly routed candidates and 48 existing matches are recorded in the [Washington interior coverage revisit](research/2026-12-29-wa-interior-revisit-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-wa-interior-revisit.json](../data/coverage-expansion-2026-12-29-wa-interior-revisit.json).

## 2026-12-29: Portland Metro, Columbia Gorge, Clark County, and west-side deferred backlog revisit

- [[COVERAGE]](COVERAGE.md) counts 5 Oregon additions (all inactive with unresolved access audits: Columbia River at Laurel Beach south of Rainier, Sandy River at Sharon Nesbit Heritage Park on the west bank, Clackamas River Milo McIver Hatchery and Riverside reach between the upper ramp and Riverbend launch, Columbia River at Eagle Creek mouth, and Columbia River at Astoria Sixth Street Riverwalk) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 735 to 740 locations (265 Washington and 475 Oregon). All 51 reconciled legacy deferred rows (`5` added, `24` existing, `7` excluded, and `15` unresolved; zero deferred rows remaining in those groups, total deferred reduced from `84` to `33`) and 3 updated sibling unresolved rows (`1263`, `1266`, and `1269`) are recorded in the [Portland Metro, Columbia Gorge, Clark County, and west-side deferred backlog revisit](research/2026-12-29-metro-gorge-west-revisit-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json](../data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json).

## 2026-12-29: timed reactivations, recurring closures, and reviewer notes

- Added [[0028-timed-and-recurring-spot-deactivations]](adr/0028-timed-and-recurring-spot-deactivations.md) documenting `availability.reactivateAt` and `activeReason`, `RecurringClosure` schedules (`availability.closureSchedules` and `Spot.recurringClosures`), the rule prohibiting daily-hour deactivations such as dusk closures, mandatory `internalNote` reviewer notes, and mandatory rechecking during refreshes and audits.
- Updated `AGENTS.md`, `index.md`, [[METHODOLOGY]](METHODOLOGY.md), [[DATA-MODEL]](DATA-MODEL.md), [[ACCESS]](ACCESS.md), [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md), and the source skills in `.agents/skills/` to match the new schema, evaluation order, and reviewer workflow.

## 2026-12-29: remaining deferred backlog reconciliation

- [[COVERAGE]](COVERAGE.md) counts 2 Oregon additions (both inactive with unresolved access audits: North Fork Nehalem River at North Nehalem Hatchery bank and platform, and Lewis and Clark River at Clatsop County boat ramp bank) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 740 to 742 locations (265 Washington and 477 Oregon). All 33 remaining deferred rows (`27` matched directly to existing listings, `1` added, `3` bundled rows unpacked into `5` individual rows, and `2` Oregon Fishing Club login-gated summary rows moved to unresolved; `0` deferred rows remaining across `1,810` audit rows) and 2 refreshed sibling summary rows (`1274` and `1285`) are recorded in the [remaining deferred Oregon audit backlog reconciliation](research/2026-12-29-remaining-deferred-reconciliation-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json](../data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json).

## 2026-12-29: unresolved audit revisit and coastal municipal and port shore-access gaps

- [[COVERAGE]](COVERAGE.md) counts 5 Oregon additions (all inactive with unresolved access audits: Nestucca River at Three Rivers Boat Launch, Nehalem Bay at Tillamook County Boat Launch, Nehalem Bay at Wheeler Waterfront Park, Nehalem River at City of Nehalem H Street and Tohls Street docks, and Columbia River at Port of Astoria East Basin ramp bank) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 742 to 747 locations (265 Washington and 482 Oregon). All 15 revisited unresolved rows (`9` matched existing, `1` bundled duplicate on row `804`, `1` moved outside-range on row `1007`, and `4` refreshed unresolved) and 14 newly screened county, municipal, port, and state leads (`5` added, `1` paired existing, `2` excluded, `2` off-map unresolved, and `4` outside-range; unresolved lowered from `93` to `84` across `1,824` audit rows with `0` deferred) are recorded in the [unresolved audit revisit and coastal municipal and port shore-access gaps](research/2026-12-29-unresolved-revisit-coastal-port-gaps-coverage-expansion.md) and [data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json](../data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json).

## 2026-12-30: Southwest Washington and Washington Columbia Gorge unresolved audit revisit and shore-access gaps

- [[COVERAGE]](COVERAGE.md) counts 9 Washington additions (all inactive with unresolved access audits: Columbia River at St. Cloud Day-Use shore, White Salmon River at Husum Boating Site and BZ Launch Site, Forlorn Lakes Campground northeast shore with 10 confirmed June 24, 2026 Goldendale Hatchery fry deliveries totaling 8,002 fry, Big Mosquito Lake east boating-site shore with 2 confirmed July 22, 2026 fry deliveries totaling 4,870 fry, Trout Lake Creek Campground bank, Cowlitz River Winters state access, Klickitat River Lyle Trailhead bank, and Cowlitz River Catlin Rotary Park bank) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 747 to 756 locations (274 Washington and 482 Oregon). All 20 targeted Washington unresolved rows (`1` excluded, `2` added, and `17` refreshed unresolved), two promoted legacy outside-range Gifford Pinchot rows (`228` and `230`), and 11 newly screened port, municipal, county, state, and federal leads (`5` added, `2` excluded, `2` paired existing, and `2` unresolved; unresolved lowered from `84` to `83` across `1,835` audit rows with `0` deferred) are recorded in the [Southwest Washington and Washington Columbia Gorge unresolved audit revisit and shore-access gaps](research/2026-12-30-sw-wa-gorge-unresolved-gaps-coverage-expansion.md) and [data/coverage-expansion-2026-12-30-sw-wa-gorge-unresolved-gaps.json](../data/coverage-expansion-2026-12-30-sw-wa-gorge-unresolved-gaps.json).

## 2026-12-30: Oregon Willamette Valley, South, and West-Central unresolved audit revisit and shore-access gaps

- [[COVERAGE]](COVERAGE.md) counts 7 Oregon additions (all inactive with unresolved access audits: Beaver Creek at Hudson-Parcher Park, North Santiam River at Big Cliff lower put-in, Little Luckiamute River at Michael Harding Memorial Park and Fay Wilson Memorial Park, Willamette River at Parrett Mountain Access and French Prairie Access, and Willamette River east bank at Orleans Natural Area) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 756 to 763 locations (274 Washington and 489 Oregon). All 20 targeted Oregon unresolved rows (`2` added and `18` refreshed unresolved), 8 reconciled legacy Yamhill and Salem outside-range rows (`1` added, `1` existing, `5` excluded, and `1` unresolved), and 14 newly screened municipal, county, state, and federal leads (`4` added, `7` excluded, and `3` unresolved; `1,849` total audit rows, `85` unresolved, `289` outside-range, and `0` deferred) are recorded in the [Oregon Willamette Valley, South, and West-Central unresolved audit revisit and shore-access gaps](research/2026-12-30-or-willamette-south-unresolved-gaps-coverage-expansion.md) and [data/coverage-expansion-2026-12-30-or-willamette-south-unresolved-gaps.json](../data/coverage-expansion-2026-12-30-or-willamette-south-unresolved-gaps.json).

## 2026-12-30: Northwest Oregon, Portland Metro, and Columbia River unresolved audit revisit and shore-access gaps

- [[COVERAGE]](COVERAGE.md) counts 5 Oregon additions (`1` active supported: Columbia River at Trestle Beach; `4` inactive unresolved: Columbia River at Columbia View Park riverfront, Willamette River at McCarthy Park greenway shore, Willamette River at Eco Park north shore, and Wilson River at Elk Creek Campground gravel bar) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 763 to 768 locations (274 Washington and 494 Oregon). All 44 pre-December-30 and undated unresolved rows (`7` moved to `duplicate` and `37` refreshed to `2026-12-30` with explicit `state` values) and 18 appended gap and unpacked rows (`5` added, `1` existing match, `10` excluded, and `2` unpacked Washington unresolved entries; `1,867` total audit rows, `80` unresolved, all dated `2026-12-30`, `49` duplicate, `289` outside-range, and `0` deferred) are recorded in the [Northwest Oregon, Portland Metro, and Columbia River unresolved audit revisit and shore-access gaps](research/2026-12-30-nw-oregon-metro-columbia-gaps-coverage-expansion.md) and [data/coverage-expansion-2026-12-30-nw-oregon-metro-columbia-gaps.json](../data/coverage-expansion-2026-12-30-nw-oregon-metro-columbia-gaps.json).

## 2026-12-30: Cascade foothill, hydro-utility reservoir, and national-forest shore-access gaps

- [[COVERAGE]](COVERAGE.md) counts 6 inactive unresolved additions (`4` Oregon: Lost Lake Resort North Day-Use shore, Timothy Lake Meditation Point peninsula shore, Black Lake campground and day-use shore, and Rainy Lake campground shore; `2` Washington: Thomas Lake Trail 111 shore with 6 confirmed Goldendale Hatchery fry deliveries and Placid Lake Trail 29 shore with 6 consecutive annual cutthroat fry deliveries) inside existing bounds and the 150-minute non-live road screen, bringing the catalog from 768 to 774 locations (276 Washington and 498 Oregon). Across `21` updated baseline rows (`16` legacy outside-range and `5` parcel-rechecked unresolved) and `10` newly screened gap rows (`3` added, `5` excluded, and `2` outside-range; `1,877` total audit rows, `81` unresolved all dated `2026-12-30`, `278` outside-range, `50` duplicate, and `0` deferred), details are recorded in the [Cascade foothill, hydro-utility reservoir, and national-forest shore-access gaps](research/2026-12-30-cascade-foothill-reservoirs-gaps-coverage-expansion.md) and [data/coverage-expansion-2026-12-30-cascade-foothill-reservoirs-gaps.json](../data/coverage-expansion-2026-12-30-cascade-foothill-reservoirs-gaps.json).

## 2026-12-30: attach pull request screenshots with gh --attach

- Updated `AGENTS.md` and [[lessons-learned]](lessons-learned.md) to require native `gh --attach` uploads to GitHub `user-attachments`, forbid committing screenshots into the repository or pushing orphan screenshot branches, and require checking CLI `--help` output before claiming a tool lacks a feature.

## 2026-12-30: website previews on request

- Recorded the [preview decision](adr/0029-manual-website-previews.md) and the [manual preview procedure](ARCHITECTURE.md#website-deployments). Production deployments from `main` stay automatic.

## 2026-12-30: website build dependencies

- Documented the [website installation](ARCHITECTURE.md#website-deployments) and the [local type checks](lessons-learned.md#check-mobile-tests-with-the-root-compiler) that cover mobile tests.

## 2026-12-30: independent research publication

- Added the [publication decision](adr/0030-independent-catalog-publication.md), the [operator procedure](UPDATE-PROTOCOL.md#publish-the-catalog), and the [server read path](ARCHITECTURE.md#published-research). Updated the research and deployment checks.

## 2026-12-30: current position on the mobile maps

- Documented the [blue dot](adr/0023-mobile-position-at-launch.md#current-position-on-the-map) on the Explore and Stocking maps.

## 2026-12-31: full research refresh

- The [December 31 full research refresh](research/2026-12-31-research-refresh.md) sweeps all 774 Washington and Oregon listings from `1c8b427`. Availability dates moved to December 31 on 766 listings. Eight listings keep earlier availability dates because a governing source failed. December 28 Washington trout plants are recorded, and the week of December 21 Oregon table rows stay scheduled, and the Willamette Mission flood closures are cleared after the live park notices dropped them. Shared availability updates sit in [data/availability-proposals-2027-01-01.json](../data/availability-proposals-2027-01-01.json). Twelve unmatched Oregon State Marine Board leads stay off the map as unresolved rows in `data/coverage-audit.json`, with the missing parking, permission, or route named in [data/coverage-omissions-2026-12-31.json](../data/coverage-omissions-2026-12-31.json).

## 2026-12-31: stillwater stocking review

- The [December 31 stillwater stocking review](research/2026-12-31-stocking.md) records the stillwater stocking sweep that landed on main in `9c25a0c`. This branch keeps that review and the full research refresh together. Lake St. Clair keeps the yearling life-stage correction. Icehouse Lake keeps the stillwater prospects override through January 7. Battle Ground Lake keeps the full-refresh prospects override through January 11. The 15 stillwater `ofc-*` stocking dates stay at the earlier check because club stocking schedules remain behind member login. Nine stillwater records keep the stillwater next stocking review of January 7, 2027, including Meditation Point on Timothy Lake and the north day-use bank on Lost Lake in Hood River County.

## 2026-12-31: coastal 2027 stocking schedule correction

- The [December 31 stocking schedule correction](research/2026-12-31-stocking-schedule-correction.md) updates ten Tillamook-office stillwaters after a later reading of the ODFW 2027 printable schedule. Historical 2026 events stay. Club and Indian Springs stocking dates stay at the earlier check because member schedules and the farm site could not be read. The stocking run stays unfinished while those 15 records remain due.

## 2027-01-01: private paid fisheries

- [The private paid fisheries decision](adr/0031-private-paid-fisheries.md) puts Oregon Fishing Club waters, Indian Springs Trout Farm, and similar facilities in Explore's paid fishing filter. Updated the stocking review scope, evidence rules, and catalog fields.

## 2027-01-01: advisory warnings and website density

- [The advisory decision](adr/0032-water-advisory-end-dates.md) keeps meal limits in spot details and gives water advisory warnings an end date when the evidence supports one. The research procedure covers published and estimated dates.
- [The website density decision](adr/0033-website-display-density.md) uses one setting for interface spacing and marker grouping on the Explore and Stocking maps.

## 2027-01-01: interface spacing review

- Added [rendered spacing checks](adr/0037-interface-spacing-review.md) for the coordinator and both interface reviewers, including measurements from the last visible action to the card edge.

## 2027-01-01 Native display density

- [The native display density decision](adr/0038-native-display-density.md) applies the existing map preference to app spacing and records how Settings previews and saves a choice. The [water advisory decision](adr/0032-water-advisory-end-dates.md) records where the through date appears in native spot details.
