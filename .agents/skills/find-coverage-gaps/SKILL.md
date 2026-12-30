---
name: find-coverage-gaps
description: Find omitted Bank & Bend access points inside the existing Washington and Oregon coverage envelope without enlarging it.
---

# TW Find Fishing Coverage Gaps

Use `$find-coverage-gaps` to look for omitted bank access within the current coverage area.

During a full update, return evidence, proposed research edits, and any revision-checked availability proposals to the coordinator. The coordinator owns publication, deployment verification, and shared availability writes. Follow the publication and write steps below when running this skill on its own. When the search runs on its own and writes an availability proposal, run the [review backlog check](../../../docs/UPDATE-PROTOCOL.md#review-backlog-check) with `--kinds proposals` after publication, and report the search finished only when it exits 0.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Read docs/COVERAGE.md, docs/ACCESS.md, the [coverage steps](../../../docs/METHODOLOGY.md#expand-coverage) and the latest dated coverage inventory. [Sources](../../../docs/SOURCES.md#inventories-for-finding-places) lists the inventory services, and [Spot records and research files](../../../docs/DATA-MODEL.md#avoiding-duplicates) covers duplicate checks and new-record fields. Reuse the documented envelope, public screening origin and road-time method. Prioritize interior gaps within 90 minutes, then the existing outer range. Do not add another buffer merely because the last expansion used one. A drive filter is not a coverage polygon.

Compare existing IDs, coordinates, aliases and unresolved/excluded leads with WDFW water-access sites, ODFW fishing inventories, Oregon Marine Board launches, parks, ports, utilities, land trusts, easements and paid operators. Use the source URLs in data/coverage-audit.json and prior expansion files. Search by corridor and county in all directions, including east and west along the Columbia. Check launches for a legal adjacent bank; distinguish a pier fishing the mainstem from access to a tributary. Check land-manager trail maps and walk-in banks independently of boating inventories. Record the planned counties, corridors, and sources in each state. Run a second independent inventory across those areas, then reconcile every planned search with dated leads, zero results, or a specific blocker.

For each lead, record included, duplicate, excluded or unresolved with a reason and evidence. In `data/coverage-audit.json`, an included lead has the status `added`, and a lead that matches a spot already on the map has the status `existing`. Separate banks only if they offer materially different access. Verify keeper species, manager, legal parking, walk, dry casting position, rules, fees and imagery. Do not guess pins. Keep unresolved access inactive and explain it. When adding a deactivated or seasonally closed spot, record `reactivateAt` (with `activeReason`) when a confirmed reopening date and time exists, `closureSchedules` or `recurringClosures` for confirmed annual seasonal closures (never daily park hours such as dusk closures), and an `internalNote` explaining why it is deactivated, citing the source, and pointing future reviewers where to recheck ([ADR 0028](../../../docs/adr/0028-timed-and-recurring-spot-deactivations.md)). Use the existing spot schema and stable IDs, assess every applicable score, and update coverage/access audits and research notes. Follow docs/UPDATE-PROTOCOL.md through tests and live readback.

Inventory every boat launch in scope, including municipal ramps, hand launches, port facilities and launches found under local map names. Follow the boat-launch checklist in docs/ACCESS.md. Record a decision for each side, including launches inside parks already on the map.

For each duplicate, identify the catalog spot ID or the other named lead for the same bank. Verify the match against the saved inventory, parking entrance, and shoreline. Count each distinct named access once and keep its observations from all search passes. Check that every reference to a launch-side observation resolves in the committed ledger. Reopen any lead whose supposed match is missing.

For every named lead left off the map, have the reviewer check whether its sources already support a general-area listing under docs/COVERAGE.md. If so, add the record and document any unresolved direction or access question on it. Otherwise record the missing evidence for map inclusion itself, such as whether a historic facility still exists, whether the name duplicates a listed bank, or whether anyone fishes from land there.

Before publishing, have the independent reviewer trace each claimed new fishing access to evidence for the place, permission to fish, and the approach. For unresolved leads, name the established facts, the specific unanswered question, and the additional sources checked. Report questions about unnamed sites separately from counts of identifiable places.

Read any dated follow-ups to the inventory before carrying a lead forward. When one search entry covers several banks, give each bank its own finding and retain the link to the original entry. A confirmed bank and an unresolved neighboring approach can share that entry.
