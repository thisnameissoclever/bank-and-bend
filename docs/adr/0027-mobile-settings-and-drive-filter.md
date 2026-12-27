---
title: Keep app preferences in Settings and put drive time first in Filters
type: reference
status: accepted
created: 2026-12-27
updated: 2026-12-27
sources:
  - code: mobile/App.tsx
  - code: mobile/src/AccountSettingsScreen.tsx
  - code: mobile/src/ExploreHeader.tsx
  - code: mobile/src/NotificationSettingsScreen.tsx
  - code: mobile/src/Filters.tsx
  - code: mobile/src/FilterControls.tsx
verified_at: b390533
---

# Keep app preferences in Settings and put drive time first in Filters

On December 27, 2026, the owner chose a dedicated **Settings** page. Putting map spacing beside search and filters crowded the menu. **Settings** opens from the menu even when signed out. Signed-in anglers can also reach it from **Account**.

One **Save changes** action covers [map score spacing](0026-mobile-map-score-spacing.md), background refresh, and [notification preferences](0007-notifications.md). Keep the [unsaved changes prompt](0024-unsaved-notification-settings.md) on every exit. Profile and scoring weight edits stay in **Account**.

Name the alert in each switch label. Someone looking at a single row must be able to tell that switching off stocking alerts leaves the Stocking tab and its data available. Show a permission action only when the device needs one. If the device blocks delivery, keep the saved choices visible and offer a way to open device settings. Once permission is granted, remove the entire permission row.

Put **Maximum drive** first in the shared [spot filters](0015-mobile-spot-details-and-filters.md), above **Minimum scores**. Show **Use my location** in its place until the app has a position. Keep drive time in minutes. A tap sets the value, a horizontal drag moves the thumb, and a vertical gesture scrolls the sheet without changing the value. The same gestures apply to account weights.
