---
title: Share one website display density
type: reference
status: accepted
created: 2027-01-01
updated: 2027-01-01
sources:
  - code: app/FishingFinder.tsx
  - code: app/globals.css
  - code: app/GoogleFishingMap.tsx
  - code: app/LeafletFishingMap.tsx
  - code: lib/marker-groups.ts
verified_at: 3fb95dc
---

# Share one website display density

On January 1, 2027, the owner chose one website setting for the spacing of the interface and the number of visible map points. Set **Display density** in Settings to **Comfy**, **Balanced** (default), or **Dense**. Store the choice in the browser on that device.

Apply the choice to the header, list, filters, settings, and spot details. Use it for marker grouping on the Explore and Stocking maps, including the fallback map. Comfy increases spacing and groups more nearby points. Dense reduces spacing and shows more points when their markers fit. Keep the numeric score circles. See [the grouped marker rules](../STOCKING-VIEW.md#grouped-markers).
