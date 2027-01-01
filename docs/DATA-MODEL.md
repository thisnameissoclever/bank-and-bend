---
title: Spot records and research files
type: reference
created: 2026-12-19
updated: 2027-01-01
sources:
  - code: lib/model.ts
  - code: lib/availability.ts
  - code: lib/seasonality.ts
  - code: lib/stocking.ts
  - code: lib/notification-snapshot.ts
  - code: lib/stocking-view.ts
  - code: lib/stocking-display.ts
  - code: lib/corpus.ts
  - code: lib/public-research.ts
  - code: app/api/corpus/route.ts
  - code: app/FishingFinder.tsx
verified_at: 7bc210a
---

# Spot records and research files

What a record in `data/spots.json` holds, which values the app accepts, how dates and sources record freshness, and how to add a spot without creating a duplicate. The TypeScript types are in `lib/model.ts`, `lib/seasonality.ts`, `lib/stocking.ts`, and `lib/availability.ts`. The build does not check the JSON against those types, so the tests in `tests/` are the enforcement. Rules marked "tested" fail `pnpm test` when broken.

## Contents

- [Files](#files)
- [Spot fields](#spot-fields)
- [Coordinates and pins](#coordinates-and-pins)
- [Sources, dates, and freshness](#sources-dates-and-freshness)
- [Scores stored on a spot](#scores-stored-on-a-spot)
- [Access audit, availability, and closures](#access-audit-availability-and-closures)
- [Stocking](#stocking)
- [Water quality](#water-quality)
- [Adding a spot](#adding-a-spot)
- [Avoiding duplicates](#avoiding-duplicates)
- [Dated ledgers and reports](#dated-ledgers-and-reports)
- [Fields the app does not read](#fields-the-app-does-not-read)

## Files

| File | Holds |
| --- | --- |
| `data/spots.json` | Every access record. An array of spot objects. |
| `data/coverage-audit.json` | The running ledger of coverage candidates and decisions. |
| `data/access-audit.json` | Summaries and corrections from access reviews. |
| `data/*-YYYY-MM-DD.json` | Dated ledgers: what one review checked, found, and proposed. |
| `docs/research/YYYY-MM-DD-*.md` | The written report for a review. |
| `lib/corpus-date.ts` | `CORPUS_DATE`, the research date shown in the app. Set it to the date of each published research update. |

`/api/corpus` publishes `data/spots.json`, `data/coverage-audit.json`, and `data/access-audit.json`. Keep names of people, home locations, and personal drive times out of all three.

## Spot fields

Every published record has these fields.

| Field | Rule |
| --- | --- |
| `id` | Lowercase words and digits joined by hyphens. Unique (tested). Never changed or reused. |
| `name` | Display name. Most use `Water · access description`. |
| `generalAreaName` | The place name shown with the General area button. |
| `state` | `WA` or `OR` (tested). |
| `region` | Free text, usually `Town · County`. The search box reads it. |
| `waterType` | `lake`, `pond`, `river`, or `reservoir`. See [which waters need a stocking review](#stocking). |
| `waterSpeed` | An array with zero or one of `still`, `slow`, `fast` (tested). It describes the water at the casting position. An active spot needs exactly one value. An empty array passes only while the spot is inactive (tested). |
| `lat`, `lng` | The area marker. See [Coordinates and pins](#coordinates-and-pins). |
| `driveMinutes` | Always `null`. The browser estimates road time from the visitor's location. |
| `species` | Any of `trout`, `smallmouth bass`, `salmon`, `crappie`, `perch` (tested). These are the accepted species that the bank offers. The app has no steelhead value. A steelhead bank carries the tag of the other fish it offers, usually `salmon`, or `trout` where salmon is closed, and its text names steelhead. |
| `description`, `accessNotes`, `retentionNotes`, `seasonNotes`, `crowdNotes` | Text shown in the detail panel. Use an empty string when there is nothing to say. |
| `scores`, `scoreReasons` | All eight score keys in each. See [Scores stored on a spot](#scores-stored-on-a-spot). |
| `sources` | At least two (tested). See [Sources, dates, and freshness](#sources-dates-and-freshness). |
| `parking`, `fishing` | A pin object or `null`. |
| `pinGaps` | `pinGaps.parking` or `pinGaps.fishing` explains each `null` pin in more than 20 characters. Remove the entry when the pin exists (both tested). |
| `visualVerification` | `status`, `method`, `notes`, and `sourceIds`. `status` is `checked` or `partial`, and at least one source ID must resolve (tested). |
| `walk` | `{"minutes": [low, high], "description": "..."}`. Use `"minutes": null` when the route is uncertain. The walk filter compares the high value. |
| `currentStatus` | `label`, `summary`, and `checkedAt`. Display text only; it has no effect on availability, and the detail panel shows it only while the spot is active. The app shows `open` as "Documented access", shows a caution style for `restricted` and `advisory unresolved`, and flags a `checkedAt` older than 14 days. The generic labels `Available candidate` and `Public bank candidate` are hidden. Any other label is shown in sentence case, with only its first letter capitalized. An empty `label` shows no heading, and the box is hidden when both `label` and `summary` are empty. |
| `history` | `visited` must be `false` (tested). Write `{"visited": false, "notes": ""}` on new records. Some older records keep a research note in `notes`, and the public corpus blanks it. Visits belong in private journals. |
| `unknowns` | Open questions, shown as "What we don’t know". |
| `researchLog` | At least one line (tested). Append a dated line for each material check or change. It stays in the stored research, `/api/corpus`, and the download; spot pages do not show it. |
| `checkedAt` | A date. Set it when you add the record. |
| `accessAudit`, `availability`, `privacyReview`, `waterQuality`, `seasonality` | Required objects, described below. |

Additional fields include `scheduledClosures`, `recurringClosures`, `seasonalOverride`, `stocking`, `paidFishing`, `fishingBackground`, `overallReason`, `waterSpeedNote`, `waterSpeedBasis` (`observed`, `inferred`, or `unknown`), and `waterSpeedCheckedAt`.

`paidFishing` has `kind` (`catch`, `day-access`, `membership`, or `stay`), a `summary` of more than 20 characters, `checkedAt`, `sourceIds`, and optional Boolean fields `licenseRequired` and `privateWater` (tested). Set `privateWater: true` only when the evidence supports the [private paid fishery classification](adr/0031-private-paid-fisheries.md). Omit `stocking` on those records (tested).

## Coordinates and pins

Coordinates are decimal degrees with north latitude positive and west longitude negative. Five or six decimal places are enough.

- `lat` and `lng` place the map marker and the General area link. Use a sourced location for the area. When a supported fishing pin exists, the marker normally sits on it. The marker implies no permission to park or stand there. It must fall between 43.8 and 48 degrees north and 125 and 120 degrees west (tested).
- `parking` and `fishing` are pins: `{"lat", "lng", "label", "confidence", "notes", "sourceIds"}`. Each needs at least one source ID that resolves, and must sit within 0.15 degrees of the marker (both tested). Getting to the water shows `walk.description`, `accessNotes`, and the pin notes with each sentence once. A pin gets a row there only when its notes add something or the point is approximate.
- A parking pin sits at a best-effort position inside the supported parking area, pullout, or legal shoulder. Matching a stall stripe is unnecessary. A fishing pin sits on usable land at the bank or on a permitted platform. Never use a waterbody center, a midriver point, or an offset from a launch. Inspect both pins on the latest imagery available for that place.
- A pin's button works only when `accessAudit.status` is `supported`, `routeVerified` is true, and the matching `parkingVerified` or `fishingVerified` is true.
- The words in `confidence` change the label. If it contains `approx`, `area`, `entry`, or `entrance` in any letter case, the app shows the pin as "Approx. point" and marks its road time approximate. Use those words for an approximate point and avoid them for a precisely located one.

## Sources, dates, and freshness

Each spot carries its own `sources` array. Fields cite sources by `id`, and every cited ID must exist in the same spot (tested for pins, audits, closures, reviews, stocking, and seasonal fields).

```json
{
  "id": "example-manager-20261219",
  "title": "County parks: Example Park",
  "url": "https://example.gov/parks/example-park",
  "checkedAt": "2026-12-19",
  "publishedAt": "2026-11-30",
  "kind": "manager",
  "supports": "Park open daily, free parking in the east lot, bank fishing allowed along the mowed shoreline."
}
```

- `id` is unique within the spot. Existing IDs use a short topic prefix, and dated retrievals end in `-YYYYMMDD`. Never change an existing ID.
- `url` starts with `https://` or `http://` (tested). A source used by several spots is copied into each one.
- `checkedAt` is the day you retrieved the source. `publishedAt` is the source's own date, when it has one.
- `supports` states what this source establishes for this spot.
- Keep one record of a page for each finding. A changed advisory, limit, species, date, or place is a different finding and keeps its own record. When two records give the same finding, keep the one with the latest reading. Before removing a duplicate, carry over any limit the kept text lacks, confirm the kept text supports every field that cites it, and point every `sourceIds` reference to the kept record. Log the removed ID, its reading and publication dates, and the kept ID in `researchLog`. A removed ID is retired and never reused. A test rejects two records of one page with the same `supports` text.
- `kind` is a short free-text class such as `agency`, `manager`, `regulations`, `advisory`, `aerial imagery`, or `angler report`. One value has behavior: `user` marks an anonymous firsthand observation, may have an empty `url`, and is published as "Angler field observation".

All dates are `YYYY-MM-DD` Pacific calendar days. Each date answers one question:

| Field | Question it answers |
| --- | --- |
| `sources[].checkedAt` | When was this source last retrieved? |
| `accessAudit.checkedAt` | When were parking, the route, and the bank last reviewed? |
| `availability.checkedAt`, `nextReviewAt` | When was the status checked, and when should it be checked again? |
| `currentStatus.checkedAt` | When was the status summary written? |
| `scheduledClosures[].checkedAt` | When was the closure notice confirmed? |
| `waterQuality.checkedAt`, `nextReviewAt` | When were advisories checked, and when are they due again? |
| `waterQuality.advisoryEnd.through` | What is the last Pacific calendar day for the active display? |
| `waterQuality.lastSampleDate`, `sourceUpdatedAt` | When was the water sampled, and when did the authority last post? |
| `stocking.checkedAt`, `nextReviewAt` | When were stocking sources checked, and when are they due again? |
| `stocking.events[].date`, `through` | When did or will the fish arrive? |
| `seasonality.reviewedAt` | When was the monthly profile reviewed? |
| `seasonalOverride.checkedAt`, `from`, `through` | When was the recent evidence checked, and which days does it cover? |
| `privacyReview.checkedAt`, `paidFishing.checkedAt`, `waterSpeedCheckedAt` | When was that judgment or fee checked? |

Rules for freshness:

- A record counts as checked when its sources, such as WDFW and ODFW pages and emergency rules, the land manager's notices, closure notices, and advisories, were swept and reported nothing new. Re-verify parking, the route, and the bank when the access is added, during the [overdue spot audit](../.agents/skills/audit-overdue-spots/SKILL.md), or when a source or observation gives reason to doubt them.
- Each record's dates cover its own sources, so a sweep moves the dates of the records whose sources it read. `accessAudit.checkedAt` moves only when parking, the route, and the bank are re-verified.
- A `nextReviewAt` on or before today marks a record as due. It is a reminder of the next review. The [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) lists every due or undated record.
- Every swept record gets a new `checkedAt` and `nextReviewAt`, including records with no change. An active spot whose status summary still holds also gets a new `currentStatus.checkedAt`. A record whose sources could not be read keeps its earlier dates.
- Keep retrieval, publication, sample, and event dates separate.
- Earlier reviews set the next stocking review about a week out, the next water-quality review 14 days out, matching the advisory panel's 14-day age notice, and the next availability review at the date the obstacle could change. Use those as starting points.

Confidence is recorded in four places: `scores.evidence` for the record as a whole, each pin's `confidence` text, `visualVerification.status` (`checked` or `partial`), and `waterSpeedBasis`. Put specific doubts in `unknowns`, a `limitation` field, or `privacyReview.limitations`. Write every field a visitor reads as plain sentences about the place. Labels such as "Judgment:" and "Access review, <date>:" are allowed only in `researchLog` (tested), and notes about how a search was run belong there too.

## Scores stored on a spot

`scores` has the eight keys `seclusion`, `bankQuantity`, `bankQuality`, `accessEase`, `waterManageability`, `scenery`, `seasonalProspects`, and `evidence`. Each value is an integer from 1 to 10 or `null` (tested). `scoreReasons` has the same keys with a short explanation for each. The `seclusion` reason must be longer than 30 characters (tested). Use `null` when there is no useful basis, and say so in the reason.

[Scoring](SCORING.md) defines each score and gives the calculations. Three stored fields feed those calculations in ways the names do not show:

- `seasonality.monthlyScores` is the source of the current-season score. It has twelve values, January first, each a number from 1 to 10 or `null`. Decimals are accepted. It also needs a `rationale`, at least one resolving source ID, and a `reviewedAt` date (tested). A `reviewedAt` in the future makes the score unknown.
- `scores.seasonalProspects` is ignored while the spot has a `seasonality` profile, which every published spot does. Keep it `null` (tested). Change the monthly profile or add an override to change what visitors see.
- `privacyReview.physicalSpaceScore` is the physical-separation rating behind the overall-fit cap. It is an integer from 1 to 10 or `null` (tested), with its reason in `physicalSpaceReason`. Every spot needs a `privacyReview` with a `checkedAt` date, and a non-null `seclusion` score needs at least one source ID there (tested).

`seasonalOverride` adjusts the current-season score for a short period:

```json
{
  "score": 8,
  "from": "2026-12-03",
  "through": "2026-12-11",
  "checkedAt": "2026-12-03",
  "reason": "WDFW confirms 2,850 legal-size rainbow trout delivered November 24 to 27.",
  "sourceIds": ["wdfw-completed-plants-20261203"]
}
```

`score` is a number from 1 to 10, or `null` to show unknown. `from` must be on or before `through`, and `checkedAt` on or before `through`. It needs a reason and at least one resolving source ID (tested). The override applies only from `from` through `through`. Leave an expired override in place as history until new evidence replaces it. `"mealAdviceOnly": true` marks an override kept only as a record of catch-and-release advice; the app never applies it.

## Access audit, availability, and closures

`accessAudit` is required (tested):

| Field | Rule |
| --- | --- |
| `status` | `supported`: evidence establishes a legal approach and usable bank. `unresolved`: a material part lacks support after reasonable research. `blocked`: evidence establishes an obstacle. |
| `routeVerified` | Must be `true` when `status` is `supported` (tested). |
| `parkingVerified`, `fishingVerified` | `true` only when that pin exists and is supported (tested: a `true` flag needs its pin). |
| `summary` | More than 15 characters (tested). Shown as the reason when the audit makes the spot inactive. The availability record's own reason shows only when that record is inactive and its `checkedAt` is on or after the audit's `checkedAt`. |
| `findings` | At least one (tested). |
| `sourceIds` | At least one, all resolving (tested). |
| `checkedAt` | The review date. |

`availability` in the file is the status used when no shared record has been saved for the spot:

```json
{
  "active": false,
  "reason": "Tacoma Power lists the day-use area closed for the season. Wait for the spring reopening notice.",
  "activeReason": "Tacoma Power opens the day-use lot and bank approach.",
  "checkedAt": "2026-12-16",
  "nextReviewAt": "2027-04-15",
  "inactiveFrom": "2026-11-01",
  "reactivateAt": "2027-04-16T08:00:00-07:00",
  "closureSchedules": [
    {
      "startMonthDay": "11-01",
      "throughMonthDay": "03-31",
      "reason": "The day-use park is closed for the season November 1 through March 31.",
      "checkedAt": "2026-12-16",
      "internalNote": "Closed annually per utility recreation schedule. Recheck the park status page before November and before April reopening.",
      "sourceUrls": ["https://example.com/park-status"]
    }
  ],
  "internalNote": "Closed for scheduled dock maintenance through April 16 at 8:00 a.m. PT. Recheck the park status page for delays or early reopening.",
  "sourceUrls": ["https://example.com/park-status"]
}
```

`active`, `reason`, `checkedAt`, and `sourceUrls` are required. `sourceUrls` holds URLs, where other fields hold source IDs. `activeReason`, `nextReviewAt`, `inactiveFrom`, `reactivateAt`, `closureSchedules`, and `internalNote` are optional at the schema level so older records and unapplied proposals stay valid. `inactiveFrom` starts a closure from that Pacific calendar day onward. `reactivateAt` accepts a `YYYY-MM-DD` date (midnight `00:00:00` Pacific) or an ISO-8601 timestamp with an explicit offset, or `null` / blank (treated as unset). Once `now >= reactivateAt`, the spot automatically becomes active again unless `accessAudit` is unsupported or blocked, a fixed or recurring closure includes today, or a later `inactiveFrom` applies; `activeReason` supplies the visitor-facing open reason so expired closure text never appears under an Available heading. `internalNote` explains why the spot is deactivated, the governing source or rule citation, and where a future reviewer should check. Public visitor endpoints (`app/page.tsx`, `GET /api/corpus`, unauthenticated `GET /api/availability`, mobile catalogs, and notification baselines) strip `internalNote`, while authenticated admin/editor surfaces retain it (`publicResearch` also scrubs configured private names and origins from server copies).

A shared availability write through the schema validates a reason of 3 to 1,600 characters, any `activeReason` of 3 to 1,600 characters, any `internalNote` of 3 to 2,000 characters, any `nextReviewAt` on or after `checkedAt` (compared in Pacific calendar days, or by instant when both are timestamps on the same Pacific day), rejects `active: true` combined with `reactivateAt`, rejects `reactivateAt` at or before `inactiveFrom`, allows at most 20 public `http` or `https` URLs and at most 24 `closureSchedules` entries, and rejects unknown keys. Interactive writes (`POST /api/availability`, `/mcp` `update_fishing_availability`, and the `/admin` editor) additionally require an `internalNote` (at least 10 characters) on every deactivation (`!active`, `reactivateAt`, or `inactiveFrom`) and every recurring closure, and require `reactivateAt` to be after `checkedAt`. Any write is rejected when `active` is `true` OR `reactivateAt` is set while the published access audit is unsupported.

A proposal file is named `data/availability-proposals-YYYY-MM-DD.json`. When that date already has an applied file, use the next free date: the apply script accepts only this name, and the review backlog check treats the file whose name sorts later as the newer proposal. The apply script reads `records[]`, and from each record only `spotId`, `expectedRevision`, and `availability`. Spot IDs must exist in `data/spots.json` and appear once. `expectedRevision` is the spot's current revision from `/api/availability`, or `0` when it has no saved record. Other keys, such as `checkedAt` and `baseGlobalRevision` at the top, are notes for readers. So is `applied`: the [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) compares each record with the live site. [Apply a shared availability proposal](UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal) covers the write.

`scheduledClosures` is an optional array of fixed single-year closures with confirmed dates:

```json
{
  "from": "2026-12-20",
  "through": "2027-01-01",
  "checkedAt": "2026-12-16",
  "reason": "Tacoma Power closes the day-use lot and bank approach from December 20 through January 1.",
  "internalNote": "Fixed holiday closure posted on the park calendar. Check the utility notice page each autumn for next year's dates.",
  "sourceIds": ["tpu-mayfield-lake-park-bank-20261216"]
}
```

`from` and `through` are the first and last closed Pacific days, with `from` on or before `through` (kept strictly `YYYY-MM-DD` for v1 mobile catalog compatibility). Each entry needs a reason, an optional `internalNote`, and at least one source ID that resolves to a source with a URL (tested).

`recurringClosures` on a spot (and `closureSchedules` on `availability`) hold optional `RecurringClosure` entries for confirmed annual seasonal closures or predictable full-day closures within a season:

- `startMonthDay` or `startAnchor`, and `throughMonthDay` or `throughAnchor` (exactly one of each): inclusive Pacific `MM-DD` dates (`02-29` is allowed and clamped to `03-01` for start and `02-28` for end in non-leap years) or floating weekday `CalendarAnchor` objects (`{ month: 1..12, weekday: 0..6, occurrence: 1 | 2 | 3 | 4 | 'last', offsetDays?: -7..7 }`). Cross-year winter wrap-around ranges work automatically across adjacent nominal cycle years; optional `wrapsYear` boolean is required when a same-month closure uses a floating weekday anchor with distinct start and end boundaries.
- `daysOfWeek`: optional non-empty array of integers `0` (Sunday) through `6` (Saturday) for full-day weekday closures inside the seasonal window (such as Wednesday-only closures from April through June).
- `reason`: visitor-facing explanation (3 to 1,600 characters).
- `checkedAt`: review date or offset timestamp.
- `internalNote`: reviewer note explaining why it applies, the source or rule citation, and where to recheck annually (never shown to visitors).
- `sourceIds` and `sourceUrls`: supporting citations (`sourceIds` resolve in `spot.sources`; `sourceUrls` are public HTTP or HTTPS URLs).

Never encode daily time-of-day park hours (such as dusk or overnight closures) in `scheduledClosures`, `closureSchedules`, `recurringClosures`, or `reactivateAt` ([ADR 0028](adr/0028-timed-and-recurring-spot-deactivations.md)). The schema strictly rejects time-of-day keys on recurring closure objects.

## Stocking

Every lake, pond, and reservoir in the public stocking review needs `stocking`, including inactive accesses and fee-charging accesses to public waters (tested). The field is optional for rivers and canals in that review. [Private paid fisheries](adr/0031-private-paid-fisheries.md) omit it.

| Field | Rule |
| --- | --- |
| `waterbody` | The water's name as the agency lists it, with aliases where helpful. |
| `status` | `confirmed-record`, `schedule-only`, `no-record`, `discontinued`, or `unavailable`. Older snapshots may contain `private-managed`. [Stocking](STOCKING.md#evidence-and-fields) defines each. |
| `summary`, `limitation` | What the evidence shows and what it leaves open. `summary` is required. |
| `checkedAt`, `nextReviewAt` | `nextReviewAt` must be later than `checkedAt` (tested). |
| `sourceIds` | At least one, all resolving (tested). |
| `events` | The deliveries and plans. May be empty. |

Each event:

| Field | Rule |
| --- | --- |
| `deliveryId` | Optional stable string that identifies one delivery. Keep the same value as evidence improves. |
| `date` | The delivery day, or the first day of a reported range or planned week. |
| `through` | The last day of the range. Must be on or after `date` (tested). The Stocking view measures recency from this day. |
| `datePrecision` | `"month"` when a bulletin confirms a month without a day. Then `date` is the month's first day and `through` is the earliest confirmed upper bound. |
| `status` | `confirmed` or `scheduled`. A confirmed event cannot end after the review's `checkedAt` (tested). |
| `species` | The full species name in lowercase, such as `rainbow trout`, `kokanee`, or `tiger muskie`. Write a bare agency `Rainbow`, `Brown`, `Cutthroat`, `Brook`, or `Tiger` as that trout. The species filter and the detail panel show this text, and a test requires the spelling `stockingSpecies` produces. |
| `quantity` | A whole number, or `null` when the source gives none (tested). The Stocking view ignores an event with a quantity of `0`. |
| `size` | Text or `null`. See the wording rule below. |
| `fishPerPound`, `lifeStage`, `notes` | Optional detail from the source. |
| `sourceIds` | At least one, all resolving (tested). |

Without `deliveryId`, [`deliveryIdentity(event)`](../lib/notification-snapshot.ts) uses `date`, `through`, `datePrecision`, and the species name after normalizing its case and spaces. Before correcting any of those fields on an existing delivery with no ID, save the function's exact result from the original event as its `deliveryId`. Give a separate, documented delivery its own stable ID if it would otherwise share that identity. Changes to count, size, notes, or sources keep the same delivery identity. Confirmation can make the delivery eligible for notification, so retain its ID when changing a plan to `confirmed`.

`stockingSize` in `lib/stocking-view.ts` sorts each event into a size class by searching `lifeStage` and `size` together, applying these rules in order:

| Order | Rule | Class |
| --- | --- | --- |
| 1 | `fry`, `fingerling`, `smolt`, `juvenile`, or `put, grow and take` (also without commas or with `&`) | Young fish |
| 2 | `fishPerPound` of 3 or fewer, so each fish weighs at least a third of a pound | Catchable fish |
| 3 | `legal`, `catchable`, `jumbo`, `brood`, `adult`, `trophy`, or the word `one-pound` | Catchable fish |
| 4 | A stated weight of 1 to 20 lb per fish, such as `1 lbs`, `1.5 lb`, `2-pound`, or `at least 1 lb`. The figure must not follow a digit, comma, or period, so `0.1 lb` does not count, and a figure over 20 is read as a total. A total weight such as `15 lb total` is the weight of the whole load. When the text contains `total`, a stated weight counts only if it is marked per fish with `each`, `apiece`, `per fish`, `/fish`, `average`, or `avg`, as in `1.5 lb each, 15 lb total`. | Catchable fish |
| 5 | `yearling` | Young fish |
| 6 | None of these | Unknown size |

Catchable fish is the default filter, so an event no rule places is hidden until the visitor selects Unknown size. Keep the agency's size label in `size` or `lifeStage`. When a report confirms a scheduled week without giving a size, `size` may repeat the schedule's label followed by `as scheduled`, and the note says the report gives no size.

Give every access on one water the same events. Quantities describe the waterbody delivery, so never add them across accesses. `stockingDisplay` uses the selected access's own plan events for Next planned. `stockingWaterContext` checks for a stored plan or cited plan source across accesses on the same water to choose the message when the selected access has no upcoming or running plan. [`stockingDisplay` and `stockingWaterContext`](../lib/stocking-display.ts)

## Water quality

`waterQuality` records advisories separately from access:

| Field | Rule |
| --- | --- |
| `status` | `none-reported`: the authority reports no advisory. `none-found`: the checked notices list none. `caution`: a precaution or limit is in effect. `active`: an advisory is in effect. `unavailable`: a material source failed (tested values). |
| `advisoryId` | Optional stable string for the current advisory. Use a distinct ID for a new or replacement advisory, even when its category, status, and meal advice match the previous one. |
| `category` | `fish-consumption`, `cyanobacteria`, `bacteria`, or `combined`. Optional. |
| `advisoryKind` | `fish-consumption`, `cyanobacteria`, `bacteria`, or `general`. Use it to identify the issue behind an active or caution review with a combined category. Older combined records may omit it and still show a card warning until classified. |
| `advisoryEnd` | Optional object with `through` (last display day in Pacific time as `YYYY-MM-DD`), `basis` (`published` or `estimated`), `reason` (what supports that date), and optional Boolean `includesMealAdvice`. Set `includesMealAdvice: true` only when the issuing authority's published last day also covers the catch-and-release advice. Cite its evidence in `sourceIds`. Follow the [advisory review procedure](METHODOLOGY.md#review-water-advisories). |
| `mealAdvice` | `"catch-and-release"` only when the issuing authority advises it. Follow the [scoring rule](SCORING.md#current-season-prospects-calculation) for active advice and published end dates. |
| `summary`, `limitation` | The finding and its limits. |
| `checkedAt`, `nextReviewAt`, `nextReviewAction` | `nextReviewAt` must be on or after `checkedAt` (tested). |
| `lastSampleDate`, `sourceUpdatedAt` | Optional. Neither may be later than `checkedAt` (tested). |
| `sourceIds` | At least one, each resolving to a source with a URL (tested). |

For an edit to the same advisory, keep its ID or leave it absent if it had none. The [notification comparison](../lib/notification-snapshot.ts) identifies a current `caution` or `active` advisory by its category, status, meal advice, and ID. Edits to the summary, dates, or sources alone leave that identity unchanged while the advisory stays current. A past display end date removes the advisory from current notifications.

## Adding a spot

Lessons from earlier additions: include the complete shape, keep `walk` present with `"minutes": null` when the route is uncertain, and give `waterSpeed` at most one value.

This skeleton is an inactive general-area river listing, the usual starting state for a place with an open access question. It passes the data tests. Replace every value.

```json
{
  "id": "example-river-county-park-bank",
  "name": "Example River · County Park bank",
  "generalAreaName": "County Park",
  "state": "WA",
  "region": "Exampleville · Example County",
  "waterType": "river",
  "waterSpeed": [],
  "lat": 46.1234,
  "lng": -122.9876,
  "driveMinutes": null,
  "species": ["salmon"],
  "description": "County park on the lower Example River where the county lists bank fishing.",
  "scores": {"seclusion": null, "bankQuantity": null, "bankQuality": null, "accessEase": null, "waterManageability": null, "scenery": null, "seasonalProspects": null, "evidence": 4},
  "scoreReasons": {
    "seclusion": "No basis yet. The bank position has not been located.",
    "bankQuantity": "No basis yet.",
    "bankQuality": "No basis yet.",
    "accessEase": "No basis yet.",
    "waterManageability": "No basis yet.",
    "scenery": "No basis yet.",
    "seasonalProspects": "No basis yet.",
    "evidence": "The county names the park for bank fishing. Parking and the route are unconfirmed."
  },
  "sources": [
    {"id": "example-county-20261219", "title": "County parks: County Park", "url": "https://example.gov/parks/county-park", "checkedAt": "2026-12-19", "kind": "manager", "supports": "Names the park for bank fishing."},
    {"id": "example-aerial-20261219", "title": "Aerial image centered on County Park", "url": "https://example.gov/imagery/export", "checkedAt": "2026-12-19", "kind": "aerial imagery", "supports": "Shows a lot and tree cover along the river."}
  ],
  "parking": null,
  "fishing": null,
  "pinGaps": {
    "parking": "The lot visible in the aerial is not confirmed as public day-use parking.",
    "fishing": "Tree cover hides the bank, and no map shows a path to the water."
  },
  "visualVerification": {"status": "partial", "method": "Centered aerial image.", "notes": "Canopy hides the bank.", "sourceIds": ["example-aerial-20261219"]},
  "walk": {"minutes": null, "description": "Route not yet established."},
  "accessNotes": "",
  "retentionNotes": "",
  "seasonNotes": "",
  "crowdNotes": "",
  "currentStatus": {"label": "Access needs confirmation", "summary": "The county lists bank fishing. Parking and the route need evidence.", "checkedAt": "2026-12-19"},
  "history": {"visited": false, "notes": ""},
  "unknowns": ["Which lot is public, and where does the path reach the bank?"],
  "researchLog": ["2026-12-19: Added as a general-area listing from the county park inventory."],
  "checkedAt": "2026-12-19",
  "accessAudit": {"status": "unresolved", "checkedAt": "2026-12-19", "summary": "The county names the park for bank fishing. Public parking and the path to the bank are unconfirmed.", "parkingVerified": false, "fishingVerified": false, "routeVerified": false, "sourceIds": ["example-county-20261219", "example-aerial-20261219"], "findings": ["The county page names bank fishing without a map."]},
  "availability": {"active": false, "reason": "Public parking and the path to the bank at County Park are unconfirmed.", "checkedAt": "2026-12-19", "nextReviewAt": "2027-01-19", "sourceUrls": ["https://example.gov/parks/county-park"]},
  "privacyReview": {"checkedAt": "2026-12-19", "sourceIds": [], "limitations": ["The bank position is unknown."], "physicalSpaceScore": null, "physicalSpaceReason": "No basis yet."},
  "waterQuality": {"status": "none-found", "category": "combined", "summary": "The checked state and county notices list no advisory for this reach.", "checkedAt": "2026-12-19", "nextReviewAt": "2027-01-02", "nextReviewAction": "Recheck state and county advisories.", "sourceIds": ["example-county-20261219"]},
  "seasonality": {"monthlyScores": [null, null, null, null, null, null, null, null, null, null, null, null], "rationale": "No basis yet for a monthly pattern at this bank.", "sourceIds": ["example-county-20261219"], "reviewedAt": "2026-12-19"}
}
```

When the evidence supports more, fill it in: pins with their sources, `accessAudit.status: "supported"` with the verified flags, scores with reasons, a monthly profile, and for a stillwater a `stocking` review. After adding the record, add its coverage decision to `data/coverage-audit.json` and the dated ledger.

## Avoiding duplicates

One record is one access: a parking place, a route, and a bank. Before adding a candidate:

1. Search `data/spots.json` for the water name, the park or facility name, and any alias, in `name`, `generalAreaName`, and `description`.
2. List the spots near the candidate's coordinates. This prints every spot within one mile:

   ```sh
   node -e "const [lat,lng]=[46.3278,-123.6495];const s=JSON.parse(require('fs').readFileSync('data/spots.json','utf8'));for(const x of s){const d=Math.hypot((x.lat-lat)*69.1,(x.lng-lng)*48.3);if(d<1)console.log(d.toFixed(2)+' mi',x.id,x.name)}"
   ```

3. Search `data/coverage-audit.json` and the latest dated coverage files for the name. An earlier decision may already match it to a spot or exclude it.
4. Decide:
   - Same parking, route, and bank as an existing record: correct that record and keep its ID.
   - Another name for an existing access: record the alias in the ledger as a duplicate, with the matching spot ID.
   - A materially different access on the same water, such as the other side of a ramp, a different lot or trail, or a separate bank: add a new record with a new ID.
5. Build a new ID from the water, the place, and the feature, such as `grays-river-kandoll-farm-bank`. Confirm that it is unused.

## Dated ledgers and reports

Each review writes a dated JSON ledger and a Markdown report. The shapes have grown over time, so copy the most recent file of the same kind and keep its top-level keys.

| File | Purpose |
| --- | --- |
| `data/research-refresh-YYYY-MM-DD.json` | The per-ID inventory of a full refresh: baseline commit, live revisions, one entry per spot with its disposition, changed fields, and open claims. |
| `data/stocking-refresh-YYYY-MM-DD.json` | Waters reviewed, deliveries added, source requests with results, and failed sources. |
| `data/availability-proposals-YYYY-MM-DD.json` | Proposed shared availability records with expected revisions. |
| `data/coverage-omissions-YYYY-MM-DD.json`, `data/coverage-followup-YYYY-MM-DD-*.json`, `data/coverage-expansion-YYYY-MM-DD.json` | Search passes, leads, decisions, and added spots for a coverage review. |
| `data/coverage-audit.json` | The running list of candidates. Each has `name`, `region`, `status`, `reason`, `sourceUrls`, and `matchedSpotId` when it matches a spot. |
| `docs/research/YYYY-MM-DD-<topic>.md` | What the review found, in prose, with links to the ledgers. |

Statuses in use in `data/coverage-audit.json`: `added` (now a spot), `existing` (matches a spot already on the map), `duplicate` (the same access as another lead), `excluded` (reviewed and left off, with the reason), `deferred` (an inventory lead kept for an individual bank review), `outside-range` (beyond the road screen), and `unresolved` (reviewed, with a named open question).

A dated ledger describes the catalog on its date. Leave earlier ledgers as they are and write a new one.

## Fields the app does not read

Some records carry `ratingBasis`, `updateProtocol`, `currentStatusLabel`, or `accessHours`, and some stocking events carry `hatchery`. They are typed in `lib/model.ts` and `lib/stocking.ts`, but the app ignores them. Leave existing ones in place and omit them from new records. A test in `tests/model.test.ts` rejects any spot or stocking-event key missing from its key lists, and typecheck fails when those lists and the types disagree. Add a new field to the type, the key list, and this page first. The app also ignores `overallReason`, the top-level `checkedAt`, and, while a monthly profile exists, `seasonalCheckedAt`.
