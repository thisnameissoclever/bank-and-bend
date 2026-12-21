---
name: refresh-stocking
description: Refresh stocking history, confirmed deliveries and scheduled plants for existing Bank & Bend waters in Oregon and Washington.
---

# TW Refresh Fish Stocking

Use `$refresh-stocking` to review confirmed releases and planned stocking.

During a full update, return evidence, proposed research edits, and any revision-checked availability proposals to the coordinator. The coordinator owns publication, deployment verification, and shared availability writes. When running this skill on its own, follow the publication and write steps below. Start with every due or undated record that the [review backlog check](../../../docs/UPDATE-PROTOCOL.md#review-backlog-check) lists with `--kinds stocking`, if any exist, then continue through every remaining stocked or planned water so the run sweeps the full catalog in scope. When the run writes an availability proposal, add `proposals` to the kinds. Report the run finished only when the same check exits 0 after publication.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Read AGENTS.md, docs/STOCKING.md and docs/UPDATE-PROTOCOL.md. The methodology gives the steps for [checking saved stocking](../../../docs/METHODOLOGY.md#check-existing-stocking-details) and [finding new stocking](../../../docs/METHODOLOGY.md#look-for-new-stocking-information). [Sources](../../../docs/SOURCES.md#stocking) has example queries, and [Stocking fields](../../../docs/DATA-MODEL.md#stocking) gives the field rules, including the size words that decide whether an event appears under Catchable fish. Start with the latest stocking audit. Generate the full list of already cited stocking and event URLs with `python3 scripts/research-sources.py stocking --state WA` and again with OR. Add `--spot ID` for a single access. Read each distinct water's sources once. On Windows, use the Python launcher `py -3` if `python3` is unavailable.

| Start here | What it establishes |
|---|---|
| [WDFW Fish Plants data](https://data.wa.gov/resource/6fex-3r7d.json) | Completed releases. Use the saved waterbody and county queries, date filters and pagination. Includes smaller fish omitted by the catchable table. |
| [WDFW catchable reports](https://wdfw.wa.gov/fishing/reports/stocking/trout-plants/all) | Delivery date, count, hatchery and fish per pound. Reciprocal gives average pounds per fish. |
| [WDFW annual plan, 2026 edition](https://wdfw.wa.gov/sites/default/files/publications/02693/wdfw02693.pdf) | Planned allocations. Select the applicable year's plan; check agency announcements for changes. |
| [ODFW water-specific schedule](https://myodfw.com/fishing/species/trout/stocking-schedule) and [printable schedule](https://myodfw.com/fishing/species/trout/stocking-schedule-print) | Planned weeks, counts and size classes. |
| [ODFW regional recreation reports](https://myodfw.com/recreation-report) | Look for explicit completed stocking in the correct water and week. |
| [ODFW private hatcheries](https://www.dfw.state.or.us/fish/license_permits_apps/fish_propagation.asp) and saved operator/property URLs | Directory identifies operators. Only the operator or delivery evidence confirms a private plant. |

Inventory every existing stocked or planned water, including inactive, club-managed, and river/canal entries. A water whose stocking sources you swept and found nothing new is verified unchanged: save a new `stocking.checkedAt` and `nextReviewAt` on every access to it. Sweep agency releases for matches to previously unlisted stocking at existing spots. Match county, waterbody, aliases, and operator; two Turner Lakes are distinct. Group accesses only after matching the actual water.

Compare the latest agency delivery at each named water with its saved events, including deliveries before the statewide search window. Retrieve the batch details for any missing date. Read the year heading for each annual-plan figure. When multiple offices list the same scheduled week, preserve each entry and leave the combined count unknown until the agency explains how the entries relate.

Compare every agency schedule row for each reviewed water and year with the saved plans. Include past scheduled weeks and rows with a blank district or office. Track the publication date separately when a bulletin confirms a transfer without a delivery date. Save both bounds of a confirmed delivery range because Stocking uses its last day for recency. For a confirmed month without a delivery day, use the [stocking window procedure](../../../docs/STOCKING.md#evidence-and-fields) and leave unreported counts unknown.

Retain historical batches. Deduplicate by water, date/window, species, size class and hatchery where available. Record quantity, life stage, source IDs and date precision. Write species in lowercase as `stockingSpecies` returns it, such as `rainbow trout`, and put a hatchery name in `notes`. Never invent a delivery day for a reported week. Keep the stored event status `scheduled` until a source confirms delivery; display and scoring treat a passed scheduled window as delivered on its last day unless a source shows it was canceled or diverted, or a confirmed delivery of the same species already covers it. Small fish do not immediately improve dinner prospects. Apply shared facts to every matching access. Report distinct waters and accesses reviewed, new batches, and failed sources separately. Follow the protocol's tests, deployment and production readback.
