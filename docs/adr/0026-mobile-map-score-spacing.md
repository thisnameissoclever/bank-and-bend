---
title: Choose how many scores to show on the mobile map
type: reference
status: accepted
created: 2026-12-27
updated: 2026-12-27
sources:
  - code: mobile/App.tsx
  - code: mobile/src/MapScoreSpacing.tsx
  - code: mobile/src/map-score-spacing.ts
  - code: mobile/src/marker-layout.ts
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/MapPin.tsx
verified_at: b390533
---

# Choose how many scores to show on the mobile map

On December 27, 2026, the owner asked for more scores on crowded maps. Two nearby spots could each hide the other's score even when both numbers would fit.

**Map score spacing** appears in the map menu below **Map style** and in **Account & settings**. The map menu works without an account and offline. The app remembers one choice on the device for both Explore and Stocking. A device with no saved choice starts on **Balanced**.

| Setting | How the map places scores |
| --- | --- |
| Comfy | Keep the more widely spaced scores from Balanced. |
| Balanced | Try above, below, and on either side of each dot. |
| Dense | Keep the Balanced scores in place and fill smaller gaps, including diagonal positions. |

At a fixed zoom and position, increasing density keeps the scores already visible in place. When the spots are far enough apart, all three choices can show every score. The number of labels depends on the available screen space, including the room needed for stocking flags.

Keep each marker at its fishing spot as described in [[0025-mobile-map-and-menu]](0025-mobile-map-and-menu.md). If a number would cover another spot, leave the dot. Place names after scores. Tapping a dot still opens that spot.
