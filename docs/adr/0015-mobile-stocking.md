---
title: Browse stocking across fishing spots
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: mobile/App.tsx
  - code: mobile/src/StockingList.tsx
  - code: mobile/src/StockingFilters.tsx
  - code: lib/stocking-view.ts
verified_at: 882f697
---

# Browse stocking across fishing spots

On December 23, 2026, the owner approved the phone and tablet Stocking designs. Anglers can compare recent deliveries across spots before choosing one to visit.

Every launch starts on the [[Explore map]](0013-open-explore-on-the-map.md). The first visit to Stocking opens its list. The map and list show the same results. Stocking adds choices for the date window, fish size, and stocked species to the shared spot filters.

Each card shows the latest matching delivery, the overall fit score, and the available history and directions. A marker pairs the score with the time since stocking. A dashed flag distinguishes a passed schedule from a confirmed delivery. Follow the same date and fish-size rules as the [[Stocking view]](../STOCKING-VIEW.md).

Selecting a group zooms in first. If the pins still overlap at maximum zoom, the app offers a list of the nearby spots. When offline, the app can show pins without underlying imagery. The list remains available.
