---
title: Stocking view
type: reference
created: 2026-11-03
updated: 2026-12-21
sources:
  - code: lib/stocking-view.ts
  - code: app/StockingView.tsx
verified_at: 8550fd2
---

# Stocking view

The Stocking tab uses the same filtered locations as its map. The score circle shows overall fit.

A card leads with the age of the latest delivery, then its date, date range or month, using the same words as the detail panel. Its fish rows also match the panel.

The green map flag shows the same age in short form, such as “11d”, “8mo”, “2y”, “10-14d” or “this mo”. It shows “Planned” when the filters match only current or upcoming stocking plans.

A passed plan counts as a delivery on its window's last day, under the conditions in [Stocking](STOCKING.md#evidence-and-fields). Only a review with a confirmed-record or schedule-only status counts one. The card shows the plan's window marked “scheduled” in place of “Confirmed”, and marks a previous delivery the same way. On the map the flag has a dashed border, the marker's title and accessible name end with “· scheduled”, and the legend reads “Dashed: scheduled”. The legend is hidden on narrow screens. When a passed plan and a recorded delivery compete for the latest one, a delivery recorded on or after the plan window's first day comes first.

## Inclusion and filters

A stocked access has a nonzero confirmed delivery or a passed plan window that ended in the last 365 days, or a current or upcoming schedule within the next year. Explicitly discontinued programs are excluded. This is a discovery window, not evidence fish remain or the stocking program will continue. Inactive access points retain their status and can be excluded with Open access only.

Catchable fish is the initial size filter. [Stocking fields](DATA-MODEL.md#stocking) gives the rules that sort an event into catchable fish, young fish, or unknown size. An event no rule places has an unknown size and remains selectable. “Catchable” describes the stocking record and does not establish legal retention. Size and species selections match OR within each group. Recency requires a delivery, recorded or a passed plan, so records with only current or upcoming plans disappear when a recency limit is applied.

Dates use Pacific calendar days. Same-day deliveries of different species or sizes remain separate. Multiple bank accesses at the same waterbody can display the same stocking record; quantities describe the waterbody delivery and must not be summed across access cards. Stocking history opens the detail panel's Stocking section, which [Stocking](STOCKING.md#detail-panel-summary) describes.

Any delivery that matches the size and species filters, recorded or a passed plan, can satisfy a lookback. For a reported delivery range, the last day counts for inclusion and recent sorting, including the cutoff day. A confirmed range is eligible on or after its last day, and the card and map still show the reported range or month. A passed plan is eligible from the day after its window ends.


## Persistence

Stocking recency, size/species selections and sort live in the authenticated preference JSON under `stocking`. Explore sorting stays independent. Existing general filters apply in both views. Signed-out use saves locally; shared links can carry both sets of filters. The selected tab stays device-local. No schema migration or new service is required.

## Verification

`tests/stocking-view.test.ts` covers DST calendar arithmetic, invalid/future dates, plans versus delivery, OR filtering, multi-species deliveries, discontinued programs, recent sorting, shared links and preference validation. Browser QA covers score-plus-age flags, recency filtering, history navigation, scrolling and the narrow layout.
