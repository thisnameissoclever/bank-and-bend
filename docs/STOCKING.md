---
title: Stocking maintenance
type: guide
created: 2026-11-02
updated: 2026-12-21
sources:
  - code: lib/stocking.ts
  - code: lib/stocking-display.ts
verified_at: 8550fd2
---

# Stocking maintenance

Read `docs/UPDATE-PROTOCOL.md` before updating research. [Research methodology](METHODOLOGY.md#check-existing-stocking-details) gives the review steps, [Sources](SOURCES.md#stocking) gives the queries, and [Stocking fields](DATA-MODEL.md#stocking) gives the field rules, including the size wording that the Catchable filter reads. Stocking reviews cover every lake, pond, and reservoir, including inactive accesses. Match access records to the same waterbody and apply the same stocking facts to each one. Keep the access-specific ratings and restrictions separate.

## Evidence and fields

Store the current review in each location's `stocking` field. Include the waterbody name, status, summary, limitation, checked date, next review date, source IDs, and events. The public corpus exports all of these fields. The detail panel's Stocking section shows the checked date, a status line for some statuses, the delivery and plan sections described below, and the source titles as links. The review summary, limitation, next review date, event notes, and source descriptions stay in the record and the corpus without appearing in the panel. Use `confirmed-record` when an agency or fishery manager reports a completed release. Use `schedule-only` when the evidence is a plan. Use `no-record` for a completed search without a matching event, `discontinued` for affirmative evidence that stocking stopped, `private-managed` for a managed paid fishery without public delivery records, and `unavailable` for a material source failure after trying reasonable alternatives. A missing record does not establish that a water has never been stocked. Each event has a start date, optional end date, `confirmed` or `scheduled` status, species, quantity or null, size or null, and source IDs. Use notes for annual allocations, imprecise windows, and special restrictions. Keep event dates separate from retrieval dates. When a bulletin confirms delivery within a month without giving a day, use the month’s first day and the earliest confirmed upper bound as the window, with `datePrecision: "month"`. Keep the bulletin’s publication date with the source. Leave the count unknown when the source gives none. Treat a passed scheduled stocking window as delivered on the window's last day unless a source shows it was canceled or diverted, or a confirmed delivery of the same species already covers it. Keep the stored event status scheduled. The display and scoring use the assumed delivery, marked "scheduled". Only `confirmed-record` and `schedule-only` reviews count a passed plan as delivered. A `no-record`, `discontinued`, `private-managed`, or `unavailable` review does not. Avoid representing an annual allocation as the number still due in a later window. WDFW's catchable-plant view omits smaller releases. Read the underlying public fish-plant data when reviewing fry, fingerlings, or kokanee, and match county and waterbody identifiers. ODFW's schedule gives planned weeks and size categories. Check the current regional recreation report for a completed-stocking statement. Use private fishery managers for managed ponds. Try aliases and additional sources when a query returns no rows. Check pagination and result limits before claiming a complete search.

## Detail panel summary

`lib/stocking-display.ts` builds the detail panel's Stocking section from the stored events. [Stocking fields](DATA-MODEL.md#stocking) gives the rules that sort an event into catchable fish, young fish, or unknown size.

- **Last catchable fish stocked** shows the newest delivery of catchable fish, recorded or assumed. A recorded delivery ranks by its last day and an assumed plan window by its first day, so a recorded delivery dated on or after a window's first day comes ahead of it. An assumed delivery's age counts from the window's last day and carries the marker "scheduled", as in "24 days ago · scheduled".
- **Age.** A window known only by month, either `datePrecision: "month"` or a plan running from the 1st to a month's last day, shows its age in calendar months: "this month", "last month", "3 months ago", or "3 to 5 months ago", then years after 24 months. A day-dated delivery shows days under 45, then months, then years.
- **Young fish** is a line below the catchable delivery. It lists the young-fish deliveries from the catchable delivery onward, or the newest one when no catchable delivery exists, and shows only when the newest ended within the last 3 years. Older young deliveries stay in Other deliveries. With several dates, each count carries its date.
- **Next planned** shows the first upcoming or running plan window. A running window reads "Now through" its last day and is never treated as covered. With no upcoming window, it reads "None announced" when the water has a plan source and "No schedule published" when it has none. This is decided per water: accesses with the same state and `stocking.waterbody` share their stored plans and sources. A plan source is a source whose kind or title names a plan, a schedule, or a weekly listing. Sources whose kind or title names a management plan or a method are excluded. Discontinued, private-managed, and unavailable reviews show no Next planned line.
- **Office rows.** When several ODFW offices list the same window and a note says the combined quantity is unknown, each office's rows show under "Listed by ODFW" and the stored office name, or "Listed by ODFW" alone when the office is blank. Quantities from different offices are never summed.
- **Later plans** lists the remaining upcoming windows in date order, and **Other deliveries** lists every other recorded or assumed delivery, newest first. Both start collapsed.
- **Stocking sources** is a collapsed list with one link per host and path. Each link takes the first cited title for that page that names the water, otherwise the first title that isn't bookkeeping, such as a cross-check or regional query note. A link whose title matches an earlier one is left out, and links that name the water come first.

On the Stocking tab's map, the flag for an assumed delivery is dashed and marked "scheduled".

## Ratings and preservation

A fry release does not create immediate dinner-size fish. Neither an allocation nor a catchable delivery establishes how many fish remain, where they can be caught, or whether an access is open. Reconsider seasonal judgments only when the new evidence changes likely bank prospects. Keep unknown ratings null and use a short, dated override when warranted. Preserve monthly profiles unless new evidence changes the usual annual pattern. Preserve historical sources and research logs. Replace the current structured review after a new check, and retain a dated evidence record when correcting earlier claims. Update only dates for claims actually checked. Preserve availability overrides, access restrictions, private journals, favorites, filters, and shared weights.

## Weekly publication

The Thursday stocking automation performs research and publishes accepted changes. It starts with the records that the [review backlog check](UPDATE-PROTOCOL.md#review-backlog-check) lists with `--kinds stocking`, continues through every remaining stocked or planned water, and reports the run finished only when that check exits 0 after publication. The next review date is a research reminder. Follow the currently authoritative deployment's publishing workflow. Run model, seasonal, and stocking tests, typecheck, and the production build. Verify successful deployment and reread changed research. After a hosting migration, update the automation destination only after verifying the new production site and its source repository.
