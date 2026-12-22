---
title: Stocking maintenance
type: guide
created: 2026-11-02
updated: 2026-12-21
sources:
  - code: lib/stocking.ts
verified_at: 698e6cb
---

# Stocking maintenance

Read `docs/UPDATE-PROTOCOL.md` before updating research. [Research methodology](METHODOLOGY.md#check-existing-stocking-details) gives the review steps, [Sources](SOURCES.md#stocking) gives the queries, and [Stocking fields](DATA-MODEL.md#stocking) gives the field rules, including the size wording that the Catchable filter reads. Stocking reviews cover every lake, pond and reservoir, including inactive accesses. Match access records to the same waterbody and apply the same stocking facts to each one. Keep the access-specific ratings and restrictions separate.

## Evidence and fields

Store the current review in each location's `stocking` field. Include the waterbody name, status, summary, limitations, checked date, next review date, source IDs and events. The public corpus exports these fields. The detail panel shows upcoming events and the last 60 days, or the newest past event when there are neither, puts older events under "Past stocking", and shows the summary only when a location has no events. `GENERIC_STOCKING_SENTENCES` in `lib/stocking.ts` lists caveats that fit every record, which the panel leaves out. Write only notes that are specific to the location. Use `confirmed-record` when an agency or fishery manager reports a completed release. Use `schedule-only` when the evidence is a plan. Use `no-record` for a completed search without a matching event, `discontinued` for affirmative evidence that stocking stopped, `private-managed` for a managed paid fishery without public delivery records, and `unavailable` for a material source failure after trying reasonable alternatives. A missing record does not establish that a water has never been stocked. Each event has a start date, optional end date, `confirmed` or `scheduled` status, species, quantity or null, size or null, and source IDs. Use notes for annual allocations, imprecise windows and special restrictions. Keep event dates separate from retrieval dates. When a bulletin confirms delivery within a month without giving a day, use the month’s first day and the earliest confirmed upper bound as the window, with `datePrecision: "month"`. Keep the bulletin’s publication date with the source. Leave the count unknown when the source gives none. A past scheduled week remains scheduled until a source confirms delivery. Avoid representing an annual allocation as the number still due in a later window. WDFW's catchable-plant view omits smaller releases. Read the underlying public fish-plant data when reviewing fry, fingerlings or kokanee, and match county and waterbody identifiers. ODFW's schedule gives planned weeks and size categories. Check the current regional recreation report for a completed-stocking statement. Use private fishery managers for managed ponds. Try aliases and additional sources when a query returns no rows. Check pagination and result limits before claiming a complete search.

## Ratings and preservation

A fry release does not create immediate dinner-size fish. Neither an allocation nor a catchable delivery establishes how many fish remain, where they can be caught, or whether an access is open. Reconsider seasonal judgments only when the new evidence changes likely bank prospects. Keep unknown ratings null and use a short, dated override when warranted. Preserve monthly profiles unless new evidence changes the usual annual pattern. Preserve historical sources and research logs. Replace the current structured review after a new check, and retain a dated evidence record when correcting earlier claims. Update only dates for claims actually checked. Preserve availability overrides, access restrictions, private journals, favorites, filters and shared weights.

## Weekly publication

The Thursday stocking automation performs research and publishes accepted changes. It starts with the records that the [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) lists with `--kinds stocking`, continues through every remaining stocked or planned water, and reports the run finished only when that check exits 0 after publication. The next review date is a research reminder. Follow the currently authoritative deployment's publishing workflow. Run model, seasonal, and stocking tests, typecheck, and the production build. Verify successful deployment and reread changed research. After a hosting migration, update the automation destination only after verifying the new production site and its source repository.
