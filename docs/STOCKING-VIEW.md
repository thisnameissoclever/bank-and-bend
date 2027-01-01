---
title: Stocking view
type: reference
created: 2026-11-03
updated: 2027-01-01
sources:
  - code: lib/stocking-view.ts
  - code: app/StockingView.tsx
  - code: lib/stocking-display.ts
  - code: lib/marker-groups.ts
  - code: lib/map-overlay.ts
  - code: app/FishingFinder.tsx
  - code: app/FishingMap.tsx
  - code: app/LeafletFishingMap.tsx
  - code: app/GoogleFishingMap.tsx
  - code: app/globals.css
verified_at: 698e6cb
---

# Stocking view

The Stocking tab uses the same filtered locations as its map. The score circle shows overall fit.

A card leads with the age of the latest delivery, then its date, date range or month, using the same words as the detail panel. Its fish rows also match the panel. An upcoming plan with no stated quantity reads “Next planned”, the panel’s name for it. “Previous” names the fish and is history, so it can be older than the day filter.

The green map flag shows the same age in short form, such as “11d”, “8mo”, “2y”, “10-14d” or “this mo”. It shows “Planned” when the filters match only current or upcoming stocking plans.

A passed plan counts as a delivery on its window's last day, under the conditions in [Stocking](STOCKING.md#evidence-and-fields). Only a review with a confirmed-record or schedule-only status counts one. The card shows the plan's window marked “scheduled” in place of “Confirmed”, and marks a previous delivery the same way. On the map the flag has a dashed border, the marker's title and accessible name end with “· scheduled”, and the map key reads “Dashed: scheduled”. When a passed plan and a recorded delivery compete for the latest one, a delivery recorded on or after the plan window's first day comes first.

## Grouped markers

Both website tabs group map markers at the current zoom. The [Display density setting](adr/0033-website-display-density.md) adjusts grouping on both map providers. The spot the list ranks first leads its group and keeps its own score and flag. A selected spot always leads. A `+N` button after the flag counts the other spots. They leave the map and the tab order, and the list still shows each one. `lib/marker-groups.ts` holds the rules for both map providers.

“Fit all visible spots” and `+N` choose the closest zoom step at which every spot is on the map and every drawn marker, with its flag, badge, and `+N`, is inside it and clear of the top controls, the active-filter bar, the map key, the map tools, the zoom buttons, the scale bar, the attribution, and the imagery note. From 761 px up, the side detail panel takes its width from the map, so the whole map and its controls, scale bar, attribution, and imagery note stay beside it. From 761 to 1100 px, the list also steps aside while the panel is open, and returns where it was when the panel closes. “Back to details” refits the inspected spot only when the returning panel or list would cut or cover its score or pins. When the map’s edge would cut a marker’s `+N` count or stocking tag, both are hidden, so neither reads as a smaller number or stands alone. A selected or unavailable marker without a stocking tag starts its count farther out, clear of its larger circle or dashed ring. A map under 260 px wide hides the key and the scale bar, and the Map and Satellite buttons stack under 160 px. The phone's detail sheet does not count. Each zoom is tried centered first, then shifted just enough to clear those controls. When no view qualifies, the map uses a plain bounds fit, and a map under 260 px wide then shows the selected marker, or else the one that stands for the most spots, centering the score of a marker too wide to fit. The Google map uses whole zooms.

`+N` fits its group up to zoom 15. When that would not zoom in, the map zooms in two levels around the leader, up to 18. From zoom 18, overlapping spots are drawn ungrouped.

> ⚠️ The width `countWidth` gives a `+N` tab decides how many markers a regional view can hold. A few pixels wider folded the default desktop view from 19 markers to 15.

Markers regroup when display density, zoom, the set of spots, the sort choice, selection, filters or stocking options, scoring weights, or a flag changes. A pan or a reorder alone, such as an arriving road time, keeps the leaders. A road time that moves a spot past the drive filter changes the set of spots, so the map regroups.

> ⚠️ `+N` is its own marker beside the leader. Both are buttons, and a button inside a button breaks keyboard and screen-reader use.

## Parking and fishing pins

A selected spot's parking and fishing pins show from zoom 12 on both maps. Selecting from the list goes to the closer of the current zoom and 11, so the pins show at once for a visitor already at 12 or closer and stay hidden otherwise. “Inspect parking & bank on satellite” lands at 12 or closer and keeps both pins, and the selected marker with its flag and `+N`, clear of the same controls as a fit, for every spot with both pins, which a test checks against `data/spots.json`. A map too narrow for that shows the pins in its middle. From 761 to 1120 px wide, Inspect hides the detail panel and shows “Back to details”, as on a phone, and leaves the list as it was. It also moves the map to an open spot that the filters hide, and shows that spot's pins without a marker until another spot is selected or the filters change.

A pin sits on its point, tip down, unless it would cover the selected marker or the two pins need room. A clear pin can then move a little too, because the search keeps the two moves small in total. A pin moves at most 96 px, preferring places that cover no other marker and keep the two pins' lines from crossing, and its sharp corner points back at its true point. `lib/marker-groups.ts` holds the search and works it out again at each zoom.

## Map key

While they are in view, the key names the parking and fishing pins, the dashed ring of an unavailable spot, and the “?” of a spot with no score.

The key's header folds it to its title. It starts open on desktop and folded on phones, in both tabs, and the device remembers the visitor's choice. The map never pans on its own to clear the key.

## Inclusion and filters

A spot qualifies with a delivery in the last 365 days or a current or upcoming stocking window that starts within the next year. The delivery can be confirmed or assumed under the [passed plan rules](STOCKING.md#evidence-and-fields). Zero quantities and discontinued programs are excluded. When an agency cancels or diverts a release, record that in the event notes. The app excludes that plan from upcoming stockings and assumed deliveries. Other qualifying events at the same spot still count.

[Private paid fisheries](adr/0031-private-paid-fisheries.md) appear in Explore under the paid fishing filter.

The date range alone cannot tell you whether fish remain or stocking will continue. Use Open access only to exclude inactive spots.

Catchable fish is the initial size filter. [Stocking fields](DATA-MODEL.md#stocking) gives the rules that sort an event into catchable fish, young fish, or unknown size. An event no rule places has an unknown size and remains selectable. “Catchable” describes the stocking record and does not establish legal retention. Size and species selections match OR within each group. Recency requires a delivery, recorded or a passed plan, so records with only current or upcoming plans disappear when a recency limit is applied.

Dates use Pacific calendar days. Same-day deliveries of different species or sizes remain separate. Multiple bank accesses at the same waterbody can display the same stocking record; quantities describe the waterbody delivery and must not be summed across access cards. Stocking history opens the detail panel's Stocking section, which [Stocking](STOCKING.md#detail-panel-summary) describes.

Any delivery that matches the size and species filters, recorded or a passed plan, can satisfy a lookback. With a day filter, the card, map flag, and recent sorting use only deliveries whose last day is within those days, even when an older one would otherwise lead. For a reported delivery range, the last day counts for inclusion and recent sorting, including the cutoff day. A confirmed range is eligible from its first day and counts as today until its last day, as in the detail panel, and the card and map still show the reported range or month. A passed plan is eligible from the day after its window ends.


## Persistence

Stocking recency, size/species selections and sort live in the authenticated preference JSON under `stocking`. Explore sorting stays independent. Existing general filters apply in both views. Signed-out use saves locally; shared links can carry both sets of filters. The selected tab stays device-local. No schema migration or new service is required.

## Verification

`tests/stocking-view.test.ts` covers DST calendar arithmetic, invalid/future dates, plans versus delivery, OR filtering, multi-species deliveries, discontinued programs, recent sorting, shared links and preference validation. `tests/marker-groups.test.ts` covers grouping, leaders, and fit zooms. Browser QA covers grouping, focus after `+N`, the folded key, score-plus-age flags, recency filtering, history navigation, scrolling and the narrow layout.
