---
name: audit-overdue-spots
description: Run a thorough, full-detail check of every Bank & Bend fishing spot with an overdue or missing review date or an unapplied availability proposal.
---

# TW Audit Overdue Fishing Spots

Use `$audit-overdue-spots` for a thorough, full-detail check of every overdue or undated spot.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Read AGENTS.md and docs/{METHODOLOGY,UPDATE-PROTOCOL,ACCESS,IMAGERY,SCORING,STOCKING,DATA-MODEL}.md. [Sources](../../../docs/SOURCES.md) says what each source establishes.

## Scope

Work from current `main`. Run this from the repository root:

```sh
node --experimental-strip-types scripts/check-review-backlog.ts --kinds availability,stocking,waterQuality,proposals --json
```

The check reads live `bankandbend.com` `/api/corpus` and `/api/availability`. Limit the work to the spots it lists: each spot with an availability, water-quality, or stocking `nextReviewAt` that is today or earlier in Pacific time or missing, and each spot with an open availability proposal. When the check exits 0, report zero overdue spots and stop. Record the baseline commit, the global availability revision, and each listed spot's revision.

## Check every detail of each listed spot

Apply the [high-water decision](../../../docs/adr/0012-no-automated-high-water-gate.md). Check the reason in both the access audit and the live availability record. Where a hold relied only on water levels, recover previously verified access evidence and check current rules and manager notices before restoring the route, pins, and status.

For [deep snow](../../../docs/adr/0027-deep-snow-and-access.md), credible local estimates can justify making a spot unavailable when access is likely impractical. Identify the affected approach or bank, distinguish measurements from estimates, and explain the uncertainty.

1. Access. Re-verify the land manager, hours, fees, seasonal schedule, gates, and visitor permissions. For every existing deactivation, `reactivateAt` timestamp, fixed closure, and recurring closure schedule, start from its `internalNote` to confirm whether it still applies and remains accurate ([ADR 0028](../../../docs/adr/0028-timed-and-recurring-spot-deactivations.md)). Keep daily park hours such as dusk closures in access notes instead of deactivation schedules. Require an `internalNote` on every active or new deactivation and closure schedule stating why it applies, citing the source or rule, and telling the next reviewer where to check. Re-verify the legal parking pin, the continuous lawful walk, and the dry shore-entry or casting pin. Inspect a fresh, centered aerial, parcel maps, and ground imagery, following [Imagery](../../../docs/IMAGERY.md). Check the margins on both sides of any boat launch with the [boat-launch checklist](../../../docs/ACCESS.md). Open the live directions for each supported pin and confirm each `pinGaps` explanation.
2. Rules and water. Verify the accepted species, methods, harvest seasons and limits, and WDFW and ODFW emergency orders. Verify the water type, the current at the bank, and seasonal water levels. Check water-contact, bloom, and fish-consumption advisories separately from access, following the advisory monitoring queries in `docs/research/2026-10-27-advisories.md`. Set `waterQuality.nextReviewAt` 14 days after `waterQuality.checkedAt`.
3. Stocking and prospects. Verify completed plants and schedules across every sibling access on the same water, following [Stocking](../../../docs/STOCKING.md). Reassess `seasonality.monthlyScores`, any `seasonalOverride` and its Pacific window, and catch-and-release meal advice, following [Scoring](../../../docs/SCORING.md).
4. Scores. Reconsider every suitability score and its confidence with `lib/score-definitions.ts`, including privacy sightlines at the fishing position and the separate physical-space rating.

Save a new `checkedAt` and `nextReviewAt` on every record you checked, and a new `currentStatus.checkedAt` on an active spot whose status summary still holds. Keep the earlier dates on a record whose sources could not be read, and record the failed request, its result, and the alternatives you tried.

## Publish and verify

1. Update `data/spots.json` and `data/access-audit.json`. Write the dated ledger in `data/` and the report in `docs/research/`, following [Dated ledgers and reports](../../../docs/DATA-MODEL.md#dated-ledgers-and-reports). Put each availability change for a spot with a saved shared record, including new dates on an unchanged record, in `data/availability-proposals-YYYY-MM-DD.json` with its expected revision.
2. Run the [checks before opening a pull request](../../../docs/METHODOLOGY.md#checks-before-opening-a-pull-request) and deploy as the [update protocol](../../../docs/UPDATE-PROTOCOL.md) describes.
3. Apply authorized shared availability writes through the `bank-bend-supabase` connector or the operator command line, following [Apply a shared availability proposal](../../../docs/UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal). Resolve each open earlier proposal as the [review backlog check](../../../docs/UPDATE-PROTOCOL.md#review-backlog-check) describes. Verify the database readback and the live directions.
4. Run the same check again. Report the audit finished when it exits 0. Otherwise report it unfinished and give each remaining spot with its exact blocker.

Give each listed ID a disposition of verified unchanged, changed, or unresolved, and name what stays open on each unresolved ID. Keep private journals, favorites, identities, visitor origins, filter preferences, and custom weights out of research outputs.
