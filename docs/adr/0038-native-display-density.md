---
title: Share one display density across the native app
type: reference
status: accepted
created: 2027-01-01
updated: 2027-01-01
sources:
  - code: mobile/App.tsx
  - code: mobile/src/DisplayDensity.tsx
  - code: mobile/src/display-density.ts
  - code: mobile/src/MapScoreSpacing.tsx
  - code: mobile/src/map-score-spacing.ts
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/NotificationSettingsScreen.tsx
  - code: mobile/src/menu-styles.ts
  - code: mobile/src/ExploreList.tsx
  - code: mobile/src/ExploreCard.tsx
  - code: mobile/src/explore-styles.ts
  - code: mobile/src/StockingList.tsx
  - code: mobile/src/StockingCard.tsx
  - code: mobile/src/stocking-styles.ts
  - code: mobile/src/FilterControls.tsx
  - code: mobile/src/Filters.tsx
  - code: mobile/src/StockingFilters.tsx
  - code: mobile/src/SpotPreview.tsx
  - code: mobile/src/SpotDetails.tsx
  - code: mobile/src/SpotOverview.tsx
verified_at: 0357479
---

# Share one display density across the native app

On January 1, 2027, the owner approved one **Display density** setting for Android and iPhone so anglers can use the same preference for map scores and the space between items on screen. Choose **Comfy** for more space, **Balanced** for the default, or **Dense** for less space. Apply the choice to Explore and Stocking cards, Settings, filters, spot previews, and spot details. Keep text sizes and touch targets at their existing sizes.

Use the device preference from the former **Map score spacing** setting, including choices saved by earlier app versions. It works offline and while signed out. Settings previews a draft choice as soon as it is selected. **Save changes** applies the choice throughout the app and saves it on the device. **Discard** keeps the previous saved choice.

Use the [existing placement rules](0034-mobile-map-score-spacing.md) for scores on both maps. Keep individual pins at their fishing positions and preserve the [existing flow between the cards and maps](0036-mobile-map-and-results.md). Center **Show on map** in its row on Explore and Stocking cards. Remove excess space below the label while preserving the touch target. Follow the [rendered spacing review](0037-interface-spacing-review.md).
