---
name: tw-expand-fishing-area
description: Discover Bank & Bend spots in a requested region or extend its current coverage boundary after confirming the search area with the user.
---

# TW Expand Fishing Coverage

Use `$tw-expand-fishing-area` for a targeted search or an approved coverage expansion.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Ask the user which area to search and whether this is a targeted pass or a permanent expansion. Resolve only missing details: named river/corridor/counties or center, endpoints, boundary or drive-time limit, states and whether the existing footprint stays in scope. Confirm the resulting scope before searching or modifying coverage. If already explicitly supplied and approved, use it. In a noninteractive run without an agreed area, leave coverage unchanged.

Read docs/COVERAGE.md, the [coverage steps](../../../docs/METHODOLOGY.md#expand-coverage), and the latest coverage inventory. [Adding a spot](../../../docs/DATA-MODEL.md#adding-a-spot) lists the fields a new record needs and the duplicate checks. Save the agreed boundary and public reference point. Search official angling, boating, agency, county and private operator inventories within that area using the find-coverage-gaps workflow. Check border cases by road to the legal parking point. Keep public map data free of personal origin coordinates. For a new jurisdiction, identify its licensing, retention, emergency-rule, stocking and health authorities before adding locations.

Record old and new boundaries separately, candidates examined and reasons for inclusion or exclusion. A targeted search need not change the permanent envelope or app filter limits. Preserve existing IDs and saved filters. Verify accessible banks, attach sources, score each new spot, reconcile overlaps, and follow docs/UPDATE-PROTOCOL.md through production verification. When adding a deactivated or seasonally closed spot, record `reactivateAt` (with `activeReason`) for confirmed timed closures, `closureSchedules` or `recurringClosures` for confirmed annual seasonal closures (never daily park hours such as dusk closures), and an `internalNote` stating why it applies, citing the source, and pointing future reviewers where to check ([ADR 0028](../../../docs/adr/0028-timed-and-recurring-spot-deactivations.md)). When the search runs on its own and writes an availability proposal, run the [review backlog check](../../../docs/UPDATE-PROTOCOL.md#review-backlog-check) with `--kinds proposals` after publication, and report the search finished only when it exits 0.

Include every boat launch in the agreed area in the candidate inventory. Use the boat-launch checklist in docs/ACCESS.md for both sides, including launches with no fishing designation. Record each decision in the coverage ledger.

For each new spot, follow the [water advisory review procedure](../../../docs/METHODOLOGY.md#review-water-advisories) to record applicable advisories and their display end dates.
