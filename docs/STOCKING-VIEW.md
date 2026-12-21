---
title: Stocking view
type: reference
created: 2026-11-03
updated: 2026-12-19
sources:
  - code: lib/stocking-view.ts
  - code: app/StockingView.tsx
verified_at: 698e6cb
---

# Stocking view

The Stocking tab uses the same filtered locations as its map. The score circle shows overall fit. Its green flag shows the age of an exact-day delivery or the reported month or date range when the delivery day is unknown. The flag shows “Planned” when the filters match only current or upcoming stocking plans. A matching confirmed delivery takes precedence. Past plans stay in stocking history with their scheduled status.

## Inclusion and filters

A stocked access has a nonzero confirmed delivery in the last 365 days or a current/upcoming schedule within the next year. Explicitly discontinued programs are excluded. This is a discovery window, not evidence fish remain or the stocking program will continue. Inactive access points retain their status and can be excluded with Open accesses only.

Catchable fish is the initial size filter. Agency labels including legals, catchable, jumbo, adult, broodstock, and trophy qualify. Young fish includes fry, fingerlings, smolts, juveniles, and yearlings. A fry, fingerling, smolt, or juvenile label takes precedence over a catchable-size label, and a catchable-size label takes precedence for yearlings. An event with none of these words in its size or life stage has an unknown size and remains selectable. [Stocking fields](DATA-MODEL.md#stocking) gives the exact word list. “Catchable” describes the stocking record and does not establish legal retention. Size and species selections match OR within each group. Recency requires a confirmed delivery, so planned-only records disappear when a recency limit is applied.

Dates use Pacific calendar days. Same-day deliveries of different species or sizes remain separate. Multiple bank accesses at the same waterbody can display the same stocking record; quantities describe the waterbody delivery and must not be summed across access cards. Stocking history retains source links, checked dates, historical deliveries and plans.

Any confirmed delivery that matches the size and species filters can satisfy a lookback. For a reported delivery range, the last day counts for inclusion and recent sorting, including the cutoff day. A range is eligible on or after its last day. The card and map still show the reported range or month.

## Persistence

Stocking recency, size/species selections and sort live in the authenticated preference JSON under `stocking`. Explore sorting stays independent. Existing general filters apply in both views. Signed-out use saves locally; shared links can carry both sets of filters. The selected tab stays device-local. No schema migration or new service is required.

## Verification

The model tests cover DST calendar arithmetic, invalid/future dates, plans versus delivery, OR filtering, multi-species deliveries, discontinued programs, recent sorting, shared links and preference validation. Browser QA covers score-plus-age flags, recency filtering, history navigation, scrolling and the narrow layout.
