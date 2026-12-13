---
name: tw-refresh-fishing-research
description: Run a manual, full Bank & Bend research refresh for every listed access and search for omissions within the current Washington and Oregon coverage area.
---

# TW Refresh Bank & Bend Research

Use `$tw-refresh-fishing-research` to start a manual review. Keep the existing footprint, public screening origin, road-time method, filter limits, and schedules. Use the separate `$expand-fishing-area` skill for an approved change in geographic scope.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

## Establish what needs review

Read [AGENTS.md](../../../AGENTS.md), the [update protocol](../../../docs/UPDATE-PROTOCOL.md), and [migration status](../../../docs/MIGRATION-STATUS.md). Read current `main`, [the public corpus](../../../data/spots.json), and production `/api/corpus` and `/api/availability` on `bankandbend.com`. Record the baseline commit, lists of stable IDs by state, effective availability, the shared availability revision, and per-record revisions for proposed writes. Reconcile differences between the source and live records in the review inventory. If production is unreachable, continue source research and record which live facts remain unverified.

Include every original ID in Washington and Oregon, including open, inactive, temporarily or seasonally closed, paid, and unresolved locations. Before searching for omissions, list the in-scope counties and corridors in each state and the inventories to search there, including agency angling lists, boating inventories, land-manager trail maps, and paid fisheries where applicable. For each planned search, record the date, geographic bounds, source, and leads found, including zero results or the precise blocker. Reconcile both search passes against this list before reporting coverage. Track candidate decisions as omissions research proceeds. Add each new spot ID to the same review inventory and take it through the same applicable checks. Adopt a new ID for a materially distinct access and retain the original ID when correcting an existing access or matching an alias.

## Run the four existing procedures

Read and apply all four specialist skills in both states. Carry their findings and proposed changes into one update. During a combined run, specialists collect evidence and prepare edits and availability proposals. The coordinator alone publishes the integrated research and applies authorized shared availability changes. As soon as a specialist confirms a current closure at an existing live access, send the evidence to the coordinator to apply the authorized revision-checked closure and verify its readback immediately, including while other research continues. Verify any prerequisite access correction in the deployed corpus before reopening its shared status.

| Procedure | Required work |
| --- | --- |
| [`$audit-spots`](../audit-spots/SKILL.md) | Verify each location's manager notices, hours, fees, current and planned closures, and dated reopening evidence. Visually inspect each access, including legal parking, the continuous lawful route, and the actual shore entry or fishing position. Verify directions and record the imagery and its limits. Explain each missing pin and each inactive access with its specific obstacle. Check current water-contact, bloom, and fish-consumption guidance separately from access and fishing restrictions. Reconsider every score using position-specific evidence, including privacy sightlines and the separate physical-space rating. |
| [`$find-coverage-gaps`](../find-coverage-gaps/SKILL.md) | Compare both states' mapped accesses with agency and manager inventories across the current footprint, then run an independent inventory for omissions. Revisit prior exclusions and open leads. Inspect both sides of every launch, including launches at sites already listed. Record each lead's disposition and evidence, and put any added access through the full location review. |
| [`$refresh-stocking`](../refresh-stocking/SKILL.md) | Check existing and newly found waters for confirmed deliveries, scheduled releases, and changes in stocking programs. Preserve historical events and date precision. Reconcile waterbody identity before applying shared facts to every sibling access, including inactive records and newly added banks. |
| [`$refresh-prospects`](../refresh-prospects/SKILL.md) | Check current and recurring seasons, emergency rules, methods, legal keeper species and limits, useful fish size, and bank catch evidence. Use the stocking findings where they affect current keeper prospects. Review monthly profiles and dated overrides, including expiry in Pacific time. Keep unsupported ratings null when the record lacks a useful basis. |

Reuse source retrieval where one source supports multiple locations. Apply the evidence only to the waterbody, reach, access, period, and claim it actually covers. Reconcile lake-wide stocking, advisories, and rules across all affected sibling accesses while retaining access-specific routes, restrictions, and scores.

## Account for the evidence

Reuse the dated review formats under [`data`](../../../data) and [`docs/research`](../../../docs/research). Use the [November 5 per-ID inventory](../../../data/research-refresh-2026-11-05.json) as a starting format for a new `research-refresh-YYYY-MM-DD.json`. Follow the existing stocking refresh and availability proposal formats for their respective evidence. Update the [coverage audit](../../../data/coverage-audit.json), [access audit](../../../data/access-audit.json), and affected spot research logs as appropriate. Retain historical evidence and anonymous firsthand observations.

Reconcile the full starting ID set plus every added ID with the final inventory. Give each ID a disposition of verified unchanged, changed, added, or unresolved. List any unresolved claim even when other claims on the same record changed. For each applicable claim, record what was checked, the source and relevant dates, what it supports, and the outcome. Record the basis for an inapplicable check. Link coverage leads to an ID where one exists. Keep excluded, duplicate, and unresolved leads in the coverage audit with the evidence and reason.

Record the exact failed source request and its result, the alternatives checked, and the remaining evidence gap. Preserve prior checked dates for claims the new evidence could not verify. Distinguish retrieval, publication, sampling, event, and existing review dates. An expired notice alone cannot establish that an access reopened or a health advisory cleared. Give counts by state and disposition, identify unresolved IDs and leads, and describe the limits of the inventory. Claim full completion only where the reconciled evidence supports it.

## Integrate and verify once

For a changed closure, route, or keeper advisory, check what visitors would see with the candidate data and the current shared availability record. Verify parking directions, fishing directions, the closure reason, and the effective keeper score. For dated changes, repeat the check on the first day, the last day, and the day after expiry in Pacific time. Verify that a still-active catch-and-release advisory keeps the keeper score unknown after a short override expires. Record any discrepancy that still needs an owner write.

Record a manager's confirmed, fixed closure dates in the spot's `scheduledClosures`. Give the first and last closed days, the reason, the checked date, and the source IDs. An open-ended closure still needs evidence of reopening. Keep meal limits in the water-quality and keeper assessments. If a bulletin confirms a delivery without giving its date, retain the confirmation and the bulletin date in the history and summary. Only use a supported delivery date or window in the dated stocking events.

Combine accepted research from the four procedures. Check stable IDs, duplicate accesses, sibling consistency, date changes, scores, pin evidence, and private-data exclusion. Compare imported spot names and date ranges with their sources after saving the JSON. For example, the March 15 to 19 stocking window at Loren's Pond once appeared as `March 15?19` in the saved record. Follow the update protocol and repository checks for one integrated verification and Vercel publication. Reread the changed public records after deployment before reporting them live.

Apply authorized shared availability writes through the current revision-checked owner workflow. Reopen only when dated evidence addresses the original obstacle, and publish any prerequisite corpus correction before restoring shared availability. Preserve applicable future closures and clear obsolete closure dates on reopening. Reconcile conflicts against fresh revisions, then read back every accepted write and verify effective availability in the deployed corpus. Save dated proposals with the expected revisions and evidence when writes are unauthorized or blocked. Report their status separately from published research. Keep private journals, favorites, identities, visitor origins, filter preferences, and custom weights out of research outputs.
