---
title: Scoring definitions and settings
type: reference
created: 2026-11-02
updated: 2027-01-01
sources:
  - code: lib/model.ts
  - code: lib/personal-scoring.ts
  - code: lib/scoring-settings.ts
  - code: lib/seasonality.ts
  - code: lib/score-definitions.ts
  - code: lib/travel.ts
  - code: lib/corpus.ts
  - code: app/FishingFinder.tsx
  - code: app/PersonalWeights.tsx
  - code: lib/effective-personal-weights.ts
  - code: lib/personal-weights-client.ts
  - code: app/ScoringSettingsPanel.tsx
verified_at: c5b0006
---

# Scoring definitions and settings

Scores describe the specified bank or shore access under ordinary conditions. A rating is a judgment supported by attached evidence and must be reconsidered when the evidence or location changes. Use null when there is no useful basis for a judgment. Missing recent catch reports alone do not establish poor fishing.

## Contents

- [Independent importance settings](#independent-importance-settings)
- [Starting baseline](#starting-baseline)
- [Definitions and anchors](#definitions-and-anchors)
- [Factor boundaries](#factor-boundaries)
- [Overall fit and hard limits](#overall-fit-and-hard-limits)
- [Seasonal changes](#seasonal-changes)
- [Calculations](#calculations)
- [Maintenance](#maintenance)
- [October 31 score removal](#october-31-score-removal)
- [November 1 score removal](#november-1-score-removal)

## Independent importance settings

Each factor has an independent importance from 0 to 100. Two factors at 80 have equal influence. For each location, multiply each available score by its importance, add the results, and divide by the sum of those available factors’ importances. A missing score contributes to neither sum. Saving a custom set requires at least one positive weight. If no weighted factor has a rating, overall fit is unknown.

Guests, research tools, and `/api/corpus` use the default weights. Only the signed-in administrator can change the default weights. On the website in **Your account**, or in the mobile app in **Account & settings**, each person can adjust **Custom weights** or select **Restore default weights** (**Reset to defaults** in the app) to review the default weights before saving.

The website and mobile app use the verified account's custom weights for overall fit in Explore, Stocking, map markers, and spot details. The same values determine which spots meet an overall fit filter and how they rank. The website checks the account when it opens, regains focus, or reconnects, and every five minutes while visible. The app saves the account's custom weights and the latest default weights locally for offline launches, refreshes custom weights on startup, sign-in, reconnect, and foreground return, and compares `/api/scoring` revisions against catalog default revisions so signed-out phones pick up changed default weights on their next refresh. Until a device confirms custom weights, it uses the newest default weights. See [[0008-personal-scoring-weights]](adr/0008-personal-scoring-weights.md).

The server keeps each account’s saved custom weights, including explicit zeros. If an older record contains only some factors, the missing factors take their values from the default weights. If this leaves every weight at zero, the account keeps its custom weights and overall fit is unknown. An old record that matches a previous set of default weights follows the current default weights. Resetting custom weights also restores the link to the default weights, including later changes. [[ARCHITECTURE]](ARCHITECTURE.md) describes the account checks and conflict handling.

## Starting baseline

| Factor | Importance |
| --- | ---: |
| Privacy & space | 12 |
| Usable bank | 16 |
| Casting quality | 3 |
| Ease of access | 7 |
| Manageable water | 10 |
| Scenery | 7 |
| Current-season prospects | 20 |
| Research confidence | 0 |

Travel time has no score. It remains visible and available for filtering and sorting. Restoring the starting baseline uses this table; later research releases preserve saved owner choices.

## Definitions and anchors

### Privacy & space

How likely you are to fish without being seen by other people, with room to spread out as a secondary consideration. Judge screening and sightlines from paths, lawns, roads, buildings, opposite banks, boats and other fishing positions, together with how often people use them. An open bank can have plenty of space and little privacy.

1-2: exposed shared positions with frequent observers. 3-4: readily visible from public activity or routes. 5-6: partial screening, intermittent passersby, or an uncrowded exposed bank. 7-8: screened or recessed positions with few likely observers and workable separation. 9-10: strong screening or remoteness with very few likely sightlines. High ratings require a useful basis for low visual exposure. Trees behind the angler do not establish screening from a path beside the water. Consider leaf loss, elevated paths, open lawns and changing water levels where they affect the view. A quiet visit supports low observed use during that visit; it does not prove the bank is hidden. Use null when neither the layout nor visitor-use evidence supports a practical judgment.

### Usable bank

The amount of legally reachable shoreline with usable places to stand and fish. Count distinct bank openings and continuous usable stretches, with vegetation, barriers and seasonal water levels reducing the available area.

1-3: one very small usable position. 4-6: a short stretch or a few openings. 7-8: several substantial areas. 9-10: extensive continuous usable shoreline.

### Casting quality

How comfortably the selected position lets you stand, cast, retrieve and land a fish. Consider footing, room behind the cast, overhead branches, shoreline obstructions and the height of the bank or dock above the water.

1-3: awkward footing or severe casting obstructions. 4-6: usable with care or restricted casts. 7-8: comfortable with minor obstacles. 9-10: stable, clear casting and landing space.

### Ease of access

The physical effort and complexity of getting from legal parking to the fishing position. Consider walking distance, slope, surface, route clarity, steps, gates and obstacles along the approach.

1-3: difficult terrain or a complicated approach. 4-6: a noticeable walk, slope or rough section. 7-8: a straightforward short approach. 9-10: very short, clear and easy access.

### Manageable water

How easily a beginner can keep bait, a bobber, a spinner or a conventional lure in a useful fishing area from this position. Judge ordinary current, turbulence, wind exposure and waves at the castable bank water; gentle water that permits simple presentations scores highly.

1-3: flow or waves regularly defeat a simple presentation. 4-6: control requires frequent adjustment or a narrow sheltered pocket. 7-8: ordinary gear controls the presentation with modest adjustment. 9-10: calm or gently moving water makes control straightforward.

### Scenery

The visual appeal of the setting from the fishing position. Consider the water, trees, terrain, views and visible development.

1-3: heavily industrial or visually unpleasant. 4-6: ordinary developed surroundings. 7-8: attractive natural setting. 9-10: exceptional scenery.

### Current-season prospects

The chance of catching an accepted fish worth keeping for dinner from this bank now. Consider useful fish size, legal retention, bank reach, stocking, reported catches and seasonal timing together. Monthly estimates change by Pacific date, and recent evidence can adjust them until its stated expiry.

1-3: closed target season or very weak present opportunity. 4-6: marginal to reasonable timing. 7-8: favorable season. 9-10: a particularly strong current window supported by the fishery and timing.

### Research confidence

How well the access details and fishing assessment are supported by relevant sources and observations. Consider source quality, dates, directness, agreement and unresolved questions that affect a trip decision.

1-3: major claims lack a useful basis. 4-6: several important facts are supported with material gaps. 7-8: most practical claims have good support. 9-10: strong, relevant and current evidence covers the important claims.

## Factor boundaries

Privacy & space primarily measures the likelihood of being seen at the fishing position. Physical separation remains secondary. Road traffic affects privacy only when people on the road have a plausible view of the angler. Usable bank measures the amount of fishable shoreline. Ease of access covers the approach from legal parking; casting quality covers the position after arrival. Legal access is a separate requirement. Manageable water concerns control of a fishing presentation. Gentle bank water can score 9 or 10 even beside a faster river channel. A general swimming warning does not establish difficult lure or float control. Explain actual currents, waves, turbulence and exposure at the supported bank. Preserve dated firsthand observations and distinguish them from layout-based inference. Current-season prospects is the only fishing-prospects score. It combines the opportunity for an accepted dinner-size fish with the current month and recent conditions. Research confidence describes support for the assessment and starts at zero importance.

## Overall fit and hard limits

Round overall badges and filter thresholds to one decimal place; sort using the unrounded capped score. A 7 means a good fit, 8 excellent with ordinary trade-offs, 9 outstanding and 10 exceptional. These anchors do not force a score distribution. Physical-separation or water-manageability ratings of 1-2 cap overall fit at 4; a rating of 3 caps fit at 5; a rating of 4 caps fit at 6. These caps preserve the established physical-space and manageable-water requirements even when their importance is set to zero. For privacy-reviewed records, the earlier physical-separation judgment is retained separately in privacyReview.physicalSpaceScore with its rationale. The new privacy rating affects the weighted score and filters; it has no separate hard cap. Reconsider that retained physical judgment when new room or crowding evidence becomes available. Show the applicable cap in score details. Casting quality has no separate cap. Availability, fishing regulations, retention and consumption advisories remain explicit trip conditions.

## Seasonal changes

`lib/seasonality.ts` selects the current Pacific month from twelve monthly judgments. A dated recent-evidence override applies only within its stated interval. An active, sourced catch-and-release advisory keeps keeper prospects unknown from its checked date. Ordinary scoring resumes when the issuing authority lifts or replaces the advice or publishes a last day for the advice and that day passes. An estimated date or the end of a separate water hazard leaves the advice in effect. The interface recalculates at date changes and on returning to the tab. A passed scheduled stocking window counts as delivered on its last day unless a source shows it was canceled or diverted, or a confirmed delivery of the same species already covers it. Its stored status remains `scheduled` and its display date is labeled as planned. A seasonal score never reopens an inactive access point.

## Calculations

This section gives the exact arithmetic in `lib/model.ts`, `lib/seasonality.ts`, and `lib/travel.ts`. [Spot records and research files](DATA-MODEL.md#scores-stored-on-a-spot) lists the stored fields these calculations read.

### Inputs

Seven factor scores come straight from the spot's `scores`: `seclusion` (Privacy & space), `bankQuantity` (Usable bank), `bankQuality` (Casting quality), `accessEase` (Ease of access), `waterManageability` (Manageable water), `scenery`, and `evidence` (Research confidence). Each is an integer from 1 to 10 or `null`. A value outside 1 to 10 is read as `null`.

The eighth, Current-season prospects, is calculated for today's date. The stored `scores.seasonalProspects` is ignored while the spot has a `seasonality` profile, and is kept `null`.

### Current-season prospects calculation

`seasonAssessment` uses today's date in the `America/Los_Angeles` time zone and returns the first result that applies:

1. Unknown (`null`), when `waterQuality.status` is `active`, `waterQuality.mealAdvice` is `catch-and-release`, its `checkedAt` is today or earlier, and it cites at least one source ID, all of which exist on the spot. Skip this rule beginning the day after a valid published `advisoryEnd.through` in Pacific time if either the advisory kind is `fish-consumption` (read `advisoryKind`, falling back to `category`) or `advisoryEnd.includesMealAdvice` is `true`.
2. `seasonalOverride.score`, when the override is valid, `mealAdviceOnly` is absent, and `checkedAt` and `from` are today or earlier and `through` is today or later. The score may be `null`.
3. `seasonality.monthlyScores[month - 1]`, where January is month 1. The result is unknown when the profile is malformed or its `reviewedAt` is later than today.
4. For a spot with no `seasonality` profile only: `scores.seasonalProspects`, for 14 days after `seasonalCheckedAt`, then unknown. Every published spot has a profile, so this step does not run for published data.

Monthly and override scores are numbers from 1 to 10 and may be decimals. An override is valid when `from` is on or before `through`, `checkedAt` is on or before `through`, and it has a reason and a source list.

### Overall fit calculation

For factor $i$ with score $s_i$ and importance $w_i$, taking only the factors whose score is not `null`:

$$\text{raw} = \frac{\sum_i s_i w_i}{\sum_i w_i}$$

If no factor with an importance above zero has a score, overall fit is unknown.

Two ratings set a cap:

- Physical separation: `privacyReview.physicalSpaceScore`. The code falls back to `scores.seclusion` for a spot with no `privacyReview`, and every published spot has one.
- Manageable water: `scores.waterManageability`.

| Rating | Cap |
| --- | ---: |
| 1 or 2 | 4 |
| 3 | 5 |
| 4 | 6 |
| 5 to 10, or `null` | none |

The lower of the two caps applies. Then:

- `value` = the smaller of `raw` and the cap. Sorting uses this unrounded number.
- `score` = `Math.round(value * 10) / 10`. Badges, filters, and the corpus field `overallScore` use this one-decimal number.

Worked example with the starting importances, which sum to 75 (Research confidence is 0):

| Factor | Score | Importance | Product |
| --- | ---: | ---: | ---: |
| Privacy & space | 3 | 12 | 36 |
| Usable bank | 8 | 16 | 128 |
| Casting quality | 8 | 3 | 24 |
| Ease of access | 9 | 7 | 63 |
| Manageable water | 10 | 10 | 100 |
| Scenery | 7 | 7 | 49 |
| Current-season prospects | 8 | 20 | 160 |
| Research confidence | 6 | 0 | 0 |

The products sum to 560, so `raw` is 560 / 75 = 7.4667. With a physical-separation rating of 8 there is no cap, and the badge shows 7.5. If Ease of access were `null`, its importance would leave both sums: 497 / 68 = 7.3088, shown as 7.3. If the physical-separation rating were 3, the cap of 5 would apply and the badge would show 5.0.

### Filters, sorting, and display

- A minimum-score filter passes a spot when the minimum is 1, or the score is at least the minimum. An unknown score passes only when the visitor includes unknowns.
- The default order is overall fit, highest first, using the unrounded capped value. Ties fall to shorter drive time, then name. Unknown values sort last.
- A score displays with one decimal, and an unknown displays as `?`.
- The importance share shown for a factor is its importance divided by the total importance. For one spot, the share uses only the factors that spot has scores for.
- `currentStatus.checkedAt` is flagged as old when it is more than 14 days before now.

### Travel estimates

Travel has no score. `lib/travel.ts` produces the numbers used for the drive filter and sort.

- The destination is the supported parking pin. Without one, it is the area marker, labeled approximate.
- Road minutes are the routing service's seconds divided by 60, rounded, with a minimum of 1. Road miles are meters divided by 1,609.344.
- A road result is discarded as unknown when the service placed the origin more than 2,000 meters from a road or the destination more than 1,500 meters from one.
- Until a road time arrives, filtering and sorting use straight-line miles divided by 0.5 miles per minute. Straight-line miles use the haversine formula with an Earth radius of 3,958.7613 miles.
- The drive filter allows up to 150 minutes and starts at 90. A spot with an unknown drive time always passes.
- The walk filter compares the higher value of `walk.minutes`. A spot with unknown walk minutes always passes.

[Stocking view](STOCKING-VIEW.md) gives the rules for stocking recency, size classes, and the stocked-water window.

## Maintenance

`lib/score-definitions.ts` supplies the full descriptions in scoring settings, the descriptions and score anchors in Research, and the short `summary` for each score on the Scores tab. The structured corpus includes all three fields. Keep this document consistent with those definitions. Do not reuse a rating or its explanation as independent evidence. Record changed reasoning, source checks, and unresolved questions in each location’s research log.

## October 31 score removal

an angler removed separate keeper potential and quiet setting. Their sliders, thresholds and contribution to fit are retired. Remaining custom importance values are preserved, including the current-season importance. Old keeper sorts map to current-season prospects; quiet-setting sorts map to overall. Retired thresholds are removed without adding new restrictions. The historical score judgments were not kept in this repository. Useful general fishery reasoning remains as unscored fishingBackground. Existing seasonal profiles already assess current keeper opportunity and remain unchanged; this model change does not refresh fishing evidence.

## November 1 score removal

Species fit is retired. Species remain selectable filters and location attributes. Current scores, reasons, settings, calculations, sort choices and score thresholds exclude this factor. Old saved weights, thresholds, sort choices and shared links are migrated on read or write; remaining custom importance values are preserved. The historical species-fit judgments were not kept in this repository. The compatibility parser accepts the old key only to discard it.
