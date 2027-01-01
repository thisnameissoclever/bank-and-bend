---
title: Research methodology
type: guide
created: 2026-12-19
updated: 2027-01-01
sources:
  - code: lib/model.ts
  - code: lib/seasonality.ts
  - code: lib/stocking-display.ts
  - code: scripts/research-sources.py
verified_at: c5b0006
---

# Research methodology

This is the working playbook for updating Bank & Bend data: checking stocking, finding new stocking, reactivating and deactivating accesses, and expanding coverage. It describes how the project works today, grounded in the code and tests. Treat the steps as starting points. Follow the evidence, use judgment, and record what you checked and what stayed open.

## Contents

- [What to read](#what-to-read)
- [How the data fits together](#how-the-data-fits-together)
- [Active, inactive, and temporarily closed](#active-inactive-and-temporarily-closed)
- [How every process starts and ends](#how-every-process-starts-and-ends)
- [Review water advisories](#review-water-advisories)
- [Check existing stocking details](#check-existing-stocking-details)
- [Look for new stocking information](#look-for-new-stocking-information)
- [Check inactive spots for reactivation](#check-inactive-spots-for-reactivation)
- [Check active spots for deactivation](#check-active-spots-for-deactivation)
- [Expand coverage](#expand-coverage)
- [Checks before opening a pull request](#checks-before-opening-a-pull-request)

## What to read

| Question | Document |
| --- | --- |
| Which source answers this, how do I query it, and what if sources conflict? | [Sources](SOURCES.md) |
| Which fields, values, dates, and coordinates does a spot need? How do I avoid a duplicate? | [Spot records and research files](DATA-MODEL.md) |
| What does each score mean and how is it calculated? | [Scoring](SCORING.md) |
| What proves parking, a route, and a place to stand? | [Access](ACCESS.md) |
| Which places belong on the map? | [Coverage](COVERAGE.md) |
| How is stocking evidence recorded and shown? | [Stocking](STOCKING.md), [Stocking view](STOCKING-VIEW.md) |
| How do I publish, and how do shared availability writes work? | [Update protocol](UPDATE-PROTOCOL.md) |

Each process below has a skill in `.agents/skills` that runs it: [`refresh-stocking`](../.agents/skills/refresh-stocking/SKILL.md), [`refresh-prospects`](../.agents/skills/refresh-prospects/SKILL.md), [`audit-spots`](../.agents/skills/audit-spots/SKILL.md), [`audit-overdue-spots`](../.agents/skills/audit-overdue-spots/SKILL.md) for a full-detail check of every overdue or undated spot, [`find-coverage-gaps`](../.agents/skills/find-coverage-gaps/SKILL.md), [`tw-expand-fishing-area`](../.agents/skills/tw-expand-fishing-area/SKILL.md), and the combined [`tw-refresh-fishing-research`](../.agents/skills/tw-refresh-fishing-research/SKILL.md).

## How the data fits together

- `data/spots.json` holds one public record per access: a bank or shore position and the legal route to it. Two accesses on one lake are two records.
- Shared availability records live in PostgreSQL. `https://bankandbend.com/api/availability` returns them as `records[spotId]`, each with its own `revision`, plus one global `revision`. Only the site owner or an authorized operator can write them.
- Dated ledgers in `data/` and reports in `docs/research/` hold what each review checked and decided.
- Visitors see computed values: effective availability, current-season prospects, and overall fit. `https://bankandbend.com/api/corpus` returns the published records with those values applied. Read both endpoints before and after a change.

## Active, inactive, and temporarily closed

An **active** spot is a current recommendation with directions to its supported pins. An **inactive** spot stays on the map and in the research with directions disabled and a stated reason. The default filter hides inactive spots, and visitors can include them.

`availabilityFor` in `lib/model.ts` decides the state at the current Pacific date and time (and accepts an explicit `Date`, epoch ms, `YYYY-MM-DD`, or ISO timestamp with offset). It applies these checks in order:

1. Take the saved shared record for the spot when one exists. Otherwise take `availability` from `data/spots.json`. A saved record replaces the file's record completely.
2. If today's Pacific date falls inside a fixed `scheduledClosures` period, the spot is inactive and shows that closure's reason (even when `accessAudit` is unsupported, keeping posted park-closure notices visible).
3. If `accessAudit.status` is anything other than `supported`, or `routeVerified` is false, the spot is inactive. An active availability record or a past `reactivateAt` cannot change that. The audit summary shows as the reason, unless the availability record is already inactive and its `checkedAt` is on or after the audit's. When you refresh an audit on such a spot, refresh the availability record's `checkedAt` too if its reason should keep showing.
4. If `availability.reactivateAt` is set (and any `inactiveFrom` start date has arrived) and the current time is before `reactivateAt`, the spot is inactive.
5. If today's Pacific date matches an annual entry in `availability.closureSchedules` or `Spot.recurringClosures`, the spot is inactive and shows that schedule's reason.
6. If `availability.reactivateAt` has been reached or passed and no fixed or recurring closure includes now, the spot automatically becomes active (unless a newer `inactiveFrom` date strictly after `reactivateAt` has started; any strictly future `inactiveFrom` stays on the returned record). Its visitor-facing reason switches to `activeReason` when set, falling back to `reason` if `active` is already `true` or to the access audit summary so stale closure wording never appears under an Available heading.
7. When `reactivateAt` is blank, null, or omitted, an `inactiveFrom` date on or before today makes the spot inactive; otherwise the record's `active` value applies.

The data has no separate "temporarily restricted" state. A temporary closure is an inactive period recorded with one of the mechanisms below. A restriction that leaves the bank open and legal to fish is recorded elsewhere and leaves availability alone. Every deactivation and closure schedule requires an `internalNote` explaining why the spot is deactivated, the source or rule citation behind it, and where a future reviewer should start when confirming whether it still applies. Visitors never see `internalNote`.

| What the evidence shows | Record it as | How it ends |
| --- | --- | --- |
| A temporary closure with a confirmed reactivation date and optional time (such as park maintenance) | `availability.reactivateAt` (Pacific `YYYY-MM-DD` for `00:00` or ISO-8601 timestamp with offset), plus `activeReason` and `internalNote` | Automatically at `reactivateAt` unless a fixed or recurring closure includes now or `accessAudit` is unsupported |
| A confirmed fixed single-year closure window | An entry in `scheduledClosures` with `internalNote` | Automatically, the day after `through` |
| A confirmed annual seasonal closure (fixed `MM-DD` or floating weekday anchor, winter wrap-around allowed) or predictable full-day weekday closure within a season | An entry in `availability.closureSchedules` or `Spot.recurringClosures` (`startMonthDay`/`startAnchor` through `throughMonthDay`/`throughAnchor`, optional `wrapsYear` and full-day `daysOfWeek`, plus `internalNote`). Keep current-year `scheduledClosures` alongside newly added recurring entries until older mobile binaries age out. | Automatically outside the schedule window; recheck each year's rule |
| A closure or loss of access with a known start and no confirmed end | `availability.inactiveFrom` for a future start, or `availability.active: false` with `internalNote` | A new availability record backed by dated evidence |
| Legal parking, the route, or a usable bank is unsupported or blocked | `accessAudit.status` of `unresolved` or `blocked` | A corrected audit published in `data/spots.json`, then an active availability record |

If both `reactivateAt` and a closure schedule are set and either includes now, the spot is inactive. Never use scheduled or recurring deactivations for daily time-of-day hours, such as parks closing at dusk or overnight ([ADR 0028](adr/0028-timed-and-recurring-spot-deactivations.md)). Anglers often browse at night while planning daytime trips; record daily hours in the spot's access notes instead.

Recorded elsewhere: water advisories go in `waterQuality`, harvest and size limits go in `retentionNotes` and the prospects scores, stocking changes go in `stocking`, and a missing exact pin goes in `pinGaps`, which disables only that pin's button. Limit an "only" or "nothing" claim to the group of fish the rule covers, such as "hatchery steelhead are the only salmon or steelhead you may keep".

### Edge cases

| Case | Treatment |
| --- | --- |
| A holiday or seasonal facility closure with posted dates | Add a `scheduledClosures` entry and leave `availability.active` as it was. Add `inactiveFrom` on the first closed day only when reopening needs a gate or notice check. |
| A fishing rule closes the bank to all fishing between posted dates | Add a `scheduledClosures` entry that cites the rule. Recheck each year's rule before carrying it forward. |
| The harvest season is closed for every accepted species the bank offers, and the access is open | Make the spot inactive until the season reopens, even when catch and release is legal. With confirmed first and last closed days, use a `scheduledClosures` entry that cites the rule. Otherwise use the availability record and set `nextReviewAt` near the expected opening. |
| The harvest season is closed for some of the bank's species | Keep the spot active. Lower the monthly prospects to reflect what can legally be kept. Follow [AGENTS.md](../AGENTS.md). |
| An emergency closure "until further notice" | Make the spot inactive from the first closed day and set a near `nextReviewAt`. Reopen on a new notice. |
| A health authority advises catch and release | Record it in `waterQuality` with `status: "active"` and `mealAdvice: "catch-and-release"`. Keep the access decision separate and use the [keeper scoring rule](SCORING.md#current-season-prospects-calculation). |
| A swim or water-contact advisory | Record it in `waterQuality`. Check whether the same notice also restricts fishing or closes the park. |
| Public land open to visitors, where a search of the manager's rules, notices, and pages finds nothing about fishing | Treat bank fishing as allowed. Record what was searched in `researchLog`. The spot can be active once parking, the walk, and dry footing are supported. |
| A general rule that allows fishing only in designated places, with no list of those places | Leave the spot off unless the manager promotes that site, or the one beside it, for fishing and no notice bars it. When both hold, it can be active, and the reason states the rule. A ban beside boat ramps or on docks still applies. |
| Private land where permission was withdrawn or never documented | Set `accessAudit` to `blocked` when evidence shows the obstacle and `unresolved` when permission is an open question. A documented paid or member arrangement stays eligible and gets a `paidFishing` record. |
| Stocking stopped, or a year passed with no plants | Update `stocking.status` and the monthly prospects. A stocking change alone never changes availability. |
| High or low water, gauge readings, forecasts, or a lack of imagery at a particular water level | Record river-level context in the spot notes. Keep previously verified access and supported pins unless dated evidence confirms an actual obstacle at the bank or on its route. Follow [[0012-no-automated-high-water-gate]](adr/0012-no-automated-high-water-gate.md). |
| Credible local estimates of deep snow at a previously verified spot | Marking the spot unavailable is justified when the estimates indicate that access is likely impractical. Explain what was measured, what was estimated, and how snow likely affects this access. Follow [[0027-deep-snow-and-access]](adr/0027-deep-snow-and-access.md). |
| An unverified report, such as a forum post about a locked gate | Treat it as a lead and check the manager. Log it in `unknowns` or `researchLog` with a near `nextReviewAt`. Change the status when a manager source or direct evidence confirms it. |
| Daily park hours, such as closing at dusk or overnight | Record them in the spot's access notes. Never use `reactivateAt`, `scheduledClosures`, `closureSchedules`, or `recurringClosures` to hide a spot based on time of day ([ADR 0028](adr/0028-timed-and-recurring-spot-deactivations.md)). |
| A closure notice that expired, or a `reactivateAt` timestamp that passed | Start from the closure's `internalNote` and check the issuing manager source for extensions, early reopenings, or schedule changes. For open-ended notices without a confirmed end date, verify reopening before activating. |
| A supported route with an unknown exact pin | The spot can be active. Keep the pin `null` with a `pinGaps` explanation. |
| A new place with an open access question | Add it as an inactive general-area listing and state the question in the audit summary. See [Coverage](COVERAGE.md#how-to-decide-inclusion). |
| A published spot that no longer qualifies | Keep the record and its ID and make it inactive with the reason. Journals and favorites are keyed to the ID. |

## How every process starts and ends

Start:

1. Work from current `main`. Run the [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) with the option for this process. Start with every due or undated record and every open availability proposal it lists, if any exist.
2. Read production `/api/corpus` and `/api/availability`. Note the baseline commit, the global availability revision, and the revision of each spot you may change. A spot with no saved record has revision `0`.
3. List every spot ID in scope, including inactive, paid, and unresolved ones. Put the IDs the check listed first, then continue through every remaining ID so the run sweeps the full catalog in scope. Account for each ID at the end.
4. Read a spot's saved evidence before searching again. `python3 scripts/research-sources.py all --spot <id>` prints its source titles and URLs. On Windows use `py -3` when `python3` is unavailable.

While working:

- Sweep the sources that would report a change for each record, and save new dates on every swept record, as the [freshness rules](DATA-MODEL.md#sources-dates-and-freshness) describe. A spot with a saved shared record also needs a proposal entry for its availability dates.
- Add each new source to the spot's `sources` and cite it by ID from the field it supports.
- When a source fails, record the request, the result, and the alternatives you tried. Leave the claim and its earlier date as they were.
- Append a dated line to `researchLog` for each material change.

Finish:

1. Give each ID a disposition: verified unchanged, changed, added, or unresolved. A verified unchanged ID carries its new dates. Name what stays open on each unresolved ID.
2. Write the dated ledger in `data/` and the report in `docs/research/`. [Dated ledgers and reports](DATA-MODEL.md#dated-ledgers-and-reports) lists the formats.
3. Run the [checks before opening a pull request](#checks-before-opening-a-pull-request).
4. Publish and reread the live records as the [update protocol](UPDATE-PROTOCOL.md) describes. Apply the availability proposal and resolve each open earlier proposal as the [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) describes. Corpus publication, a saved shared availability record, and what the live map shows are three separate facts. Report each one from its own evidence.
5. Run the review backlog check again with the same option. Report the process finished only when it exits 0. Otherwise report it unfinished and list each remaining item with its blocker.

In a combined refresh, the specialists return evidence and proposed edits, and the coordinator publishes and applies shared availability writes. The coordinator runs the backlog check for every kind at the start and the end, and reports the refresh finished only when it exits 0.

## Review water advisories

1. Check the issuing authority's current notices, sample results, and update history for the applicable reach, species, or activity. Follow the [water-quality source guidance](SOURCES.md#water-quality-and-fish-consumption). Verify separately whether any rule closes the access or restricts fishing.
2. In a combined `active` or `caution` record, identify the issue in `advisoryKind`. Use `fish-consumption` for meal guidance alone, `cyanobacteria` or `bacteria` for those hazards, and `general` for general information. When a review covers meal guidance and a separate water hazard, classify the hazard and retain the meal guidance in the details.
3. For `active` or `caution`, use the published last day when available. Otherwise make a reasonable estimate when evidence about this incident supports one. Use facts such as an operator's expected duration or a dated outlook from the issuing authority. Save the last display day, basis, and reason in `advisoryEnd`, and cite the evidence in `sourceIds`. Set `advisoryEnd.includesMealAdvice: true` only if the authority's published last day also covers the catch-and-release advice. A bacteria advisory's last day, for example, cannot establish when meal advice ends. Leave the date absent only when the evidence gives no reasonable basis. Explain the gap in `limitation` and schedule a recheck.
4. At each review, look for a new start, extension, or lifting notice. Change an end date only when fresh evidence supports the change. Set `nextReviewAt` independently, using 14 days as a starting point and an earlier date when a scheduled update or changing conditions warrant it. Preserve the dated history. Treat meal advice as current until the issuing authority lifts or replaces it or the official last day for that advice passes. An estimate or another hazard's end leaves the meal advice in effect.

See the [advisory decision](adr/0032-water-advisory-end-dates.md) for display behavior and the [data model](DATA-MODEL.md#water-quality) for fields.

## Check existing stocking details

Match each saved public stocking event to the latest evidence.

1. List the waters in the [stocking review](STOCKING.md). Run `python3 scripts/research-sources.py stocking --state WA`, then `--state OR`, to print the saved stocking sources. Include inactive accesses and river or canal records with a `stocking` field.
2. Group accesses by the actual waterbody. Match on name, county, and agency district before sharing facts, because several waters share a name.
3. For each water, read completed releases and current plans from the [stocking sources](SOURCES.md#stocking).
4. Compare them with the saved `stocking.events`: `date`, `through`, `species`, `quantity`, `size`, and `status`. Correct mismatches, keep the historical events, and preserve each [delivery's identity](DATA-MODEL.md#stocking) before editing its identifying fields.
5. Change `scheduled` to `confirmed` only when a source reports the delivery. A passed scheduled window keeps its stored `scheduled` status; unless a source shows it was canceled or diverted, or a confirmed delivery of the same species already covers it, display and scoring treat it as delivered on its last day and mark it "scheduled".
6. Update `status`, `summary`, `limitation`, `checkedAt`, and `nextReviewAt`. Apply the same events to every access on that water.
7. When a confirmed delivery or a passed, uncanceled scheduled window changes likely bank prospects, pass it to the prospects review. A short `seasonalOverride` carries the change. See [Scoring](SCORING.md#current-season-prospects-calculation).

Field rules and the wording that controls the Catchable filter are in [Stocking](DATA-MODEL.md#stocking).

## Look for new stocking information

Goal: find deliveries, plans, and newly published schedules that the saved records do not yet hold.

1. Sweep agency releases for the whole region since the last review, without limiting the query to saved waters. The Washington fish-plant data can be queried by date and county. The Oregon schedule can be queried by date range.
2. Confirm that the result is complete. Compare the row count with a count query and page through paginated listings.
3. Match each row to the catalog by water name, county, and district. Check aliases and abbreviations.
4. For a match on a water whose status is `no-record`, add the events and update the status.
5. Check whether the agency has posted the next year's plan or schedule. Add its rows as `scheduled` events and read the year heading on each figure.
6. Treat a stocked water that is absent from the catalog as a coverage lead and send it through [Expand coverage](#expand-coverage).
7. Send new evidence about [private paid fisheries](adr/0031-private-paid-fisheries.md) to the access, fee, safety, or seasonal review that uses it. Record relevant public operator information as paid fishing evidence or research history.

## Check inactive spots for reactivation

Candidates are all spots whose effective availability is inactive. Start with those whose `nextReviewAt` is due, those with a closure whose `through` date passed, and those whose season is about to open.

1. Read the stated obstacle in `availability.reason`, `accessAudit.summary`, or the closure reason, and start from `internalNote` (when present) to see the governing source and where to verify whether the deactivation or closure schedule still applies and remains accurate.
2. Look for dated evidence that addresses that obstacle. Sources include a manager's reopening notice, current season rules, or direct evidence that a blocked route is usable again. For a hold based only on water levels, recover the earlier supported access evidence and check current rules and notices. Restore that access when the check finds no confirmed barrier.
3. Before reactivating, verify these again:
   - The access audit is `supported` with `routeVerified: true`, and each shown pin is verified.
   - No other closure applies: fixed `scheduledClosures`, recurring `closureSchedules` or `recurringClosures`, emergency rules, and the facility's own season.
   - Fishing is legal at that bank today.
   - Parking is still legal, and any fee or pass is current.
4. If the audit was the obstacle, correct `accessAudit` in `data/spots.json` and publish it first. The site rejects an active shared record or a `reactivateAt` timestamp while the published audit is unsupported.
5. Write the availability record with `active: true`, a reason that states the evidence, `checkedAt`, `nextReviewAt`, and `sourceUrls`. Remove an obsolete `inactiveFrom` or expired `reactivateAt`. Keep valid future fixed closures and accurate recurring closure schedules (updating each schedule's `internalNote` if the rule or source moved). Fill `waterSpeed` if it is empty, because an active spot needs exactly one value (tested).
6. Update the record in `data/spots.json`. If the spot also has a saved shared record, add it to a dated proposal with its expected revision. The saved record governs the live site until the proposal is applied. See [Apply a shared availability proposal](UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal).
7. If the evidence falls short, leave the spot inactive. Tighten the reason to the exact remaining obstacle and set the next review date.

These signals are insufficient alone: an expired notice, a favorable seasonal score, a stocking delivery, or a calendar date passing where reopening depends on a gate or a notice.

## Check active spots for deactivation

Candidates are all active spots. Start with those whose `nextReviewAt` is due, facilities with seasonal schedules, reaches under emergency rules, and sites with construction or closure notices.

1. Check the manager's notices and alerts, the state's emergency rules, and the facility's seasonal schedule. For any existing deactivation, `reactivateAt` timestamp, fixed closure, or recurring closure schedule, start from its `internalNote` to confirm whether it still applies and remains accurate ([ADR 0028](adr/0028-timed-and-recurring-spot-deactivations.md)).
2. If the sources report nothing new and the route remains supported, save new dates under the [freshness rules](DATA-MODEL.md#sources-dates-and-freshness) and move on. Otherwise identify the effect on legal parking, the route, the usable bank, or permission to fish there. For [water levels](adr/0012-no-automated-high-water-gate.md), require a confirmed obstacle at that access. For [deep snow](adr/0027-deep-snow-and-access.md), credible local estimates can justify deactivation when they indicate access is likely impractical. Explain the uncertainty. For other conditions, keep the spot active unless the evidence establishes an obstacle or restriction.
3. Choose the mechanism from the [table above](#active-inactive-and-temporarily-closed). Never encode daily time-of-day park hours such as dusk closures as deactivations or schedules; keep daily hours in access notes.
4. Write the visitor-facing reason in plain sentences naming the affected access, the obstacle, the dates, and the sources. Write `internalNote` with why the spot is deactivated or scheduled closed, the governing source or rule citation, and where the next reviewer should check whether it still applies. When setting `reactivateAt`, store the open-access visitor text in `activeReason`.
5. Set `nextReviewAt` to when the obstacle could plausibly change.
6. If a live access is closed now and the site still offers directions, tell the coordinator at once. The [closure procedure](ACCESS.md#application-behavior) covers the temporary shared pause.

A spot with a saved shared record needs the same two-part change as a reactivation: the file record and a proposal entry.

## Expand coverage

There are two modes. [`find-coverage-gaps`](../.agents/skills/find-coverage-gaps/SKILL.md) looks for omitted accesses inside the current envelope. [`tw-expand-fishing-area`](../.agents/skills/tw-expand-fishing-area/SKILL.md) changes or extends the search area and needs the owner to confirm the area first.

1. Fix the scope. Record the boundary, the public screening point, and the road-time method. [Coverage](COVERAGE.md) gives the current ones. The code currently accepts only Washington and Oregon spots with a marker between 43.8 and 48 degrees north and 125 and 120 degrees west, and the five species in `SPECIES`. An area outside those limits needs a code and test change, so raise it before adding records.
2. Build the candidate inventory from the [coverage sources](SOURCES.md#inventories-for-finding-places). List the counties, corridors, and inventories you plan to search, then record the result of each search, including zero results. Every boat launch is a lead.
3. Remove duplicates. Compare each candidate with `data/spots.json` and with earlier decisions in `data/coverage-audit.json`. [Avoiding duplicates](DATA-MODEL.md#avoiding-duplicates) gives the comparison.
4. Decide eligibility with [Coverage](COVERAGE.md#how-to-decide-inclusion): a distinct shore fishery, in scope, with an accepted species and lawful entry.
5. Gather the fields in [Adding a spot](DATA-MODEL.md#adding-a-spot). Use `null` and a stated gap where evidence is missing. Never guess a pin.
6. Decide map inclusion, availability, and each directions button separately. A place with an open access question goes on the map as an inactive general-area listing.
7. Record a decision and reason for every candidate, including the ones you leave off.
8. Run a second, independent search of the same area and reconcile it with the first.
9. Send each new water through the stocking and prospects checks.

## Checks before opening a pull request

Run the same checks as CI, locally:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
```

After they pass, end the commit subject with `[skip ci]`. That skips the hosted run of the same three checks, so the local run is the one that counts. After merge, [publish the catalog](UPDATE-PROTOCOL.md#publish-the-catalog). Vercel handles website changes separately.

While iterating on data, the tests that read `data/spots.json` run faster alone:

```sh
node --experimental-strip-types --test tests/model.test.ts tests/access-navigation.test.ts tests/stocking.test.ts tests/paid-fishing.test.ts tests/public-research.test.ts tests/travel.test.ts tests/route-loader.test.ts
```

The tests check structure. Check these by hand:

- Every ID on `main` still exists. This prints the missing ones:

  ```sh
  node -e "const a=JSON.parse(require('child_process').execSync('git show origin/main:data/spots.json',{maxBuffer:1e9}));const b=JSON.parse(require('fs').readFileSync('data/spots.json','utf8'));const ids=new Set(b.map(s=>s.id));console.log(a.filter(s=>!ids.has(s.id)).map(s=>s.id))"
  ```

- No new record duplicates an existing access.
- `CORPUS_DATE` in `lib/corpus-date.ts` is the date of this research.
- Names and date ranges survived the save. Search the changed text for a stray `?` where punctuation or an accent belongs.
- Each record's `history.visited` is `false` and its `driveMinutes` is `null`. New records have an empty `history.notes`. No text names a person, a home origin, or a drive time from one.
- Check that accesses on the same water share applicable stocking events. Match each advisory to the reach, species, and activity that it covers.
- A few tests assert facts about named spots: `battle-ground-lake`, `hornings-hideout-trout`, `indian-springs-trout-farm`, `rainbow-trout-farm-sandy`, `riffe-mossyrock-park-bank`, `silver-lake-resort-docks`, `washougal-county-line-hand-launch`, `washougal-hathaway-bank`, `or-turner-bank`, `or-walter-bank`, `cowlitz-mission-bar`, `klineline-pond`, `east-pond-klineline`, `east-salish-pond-north-bank`, and `west-salish-pond-northwest-platform`. Search `tests/` for a spot's ID before changing its stocking events, fees, or pins. When new evidence changes one of those facts, update the test in the same change.
- For availability changes, the proposal passes the dry run in the [update protocol](UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal).
