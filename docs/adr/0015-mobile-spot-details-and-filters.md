---
title: Show all eight scores on the spot and in Filters
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: mobile/src/SpotOverview.tsx
  - code: mobile/src/ScoreDetails.tsx
  - code: mobile/src/Filters.tsx
verified_at: 9b1f9ae
---

# Show all eight scores on the spot and in Filters

The first phone design showed only overall fit and current-season prospects. That hid tradeoffs an angler can see on the website. On December 23, 2026, the owner approved the revised Overview, Scores, and Filters layouts for phones and tablets.

Overview shows overall fit, all eight scores, and each factor's share of the result. Selecting a score opens its explanation. Scores shows what each factor measures, the evidence for the rating, and any limit on overall fit. Keep the underlying access, seasonal, advisory, stocking, and source information available on the device. See [[SCORING]](../SCORING.md) and [[0004-local-first-data-and-offline]](0004-local-first-data-and-offline.md).

Filters shows the minimum overall fit and all eight factor thresholds before category choices. Use the short label **Access** for parking and fishing pins and the visual bank check. Offer **Use my location** when the app needs a position to estimate drive times. Preview the count using the same choices the map and list will apply.
