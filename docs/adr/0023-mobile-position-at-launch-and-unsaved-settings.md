---
title: Read the position when the app opens, and ask before leaving unsaved notification settings
type: reference
status: accepted
created: 2026-12-26
updated: 2026-12-26
sources:
  - code: mobile/src/use-travel.ts
  - code: mobile/src/NotificationSettingsScreen.tsx
  - code: mobile/src/unsaved-guard.ts
  - code: mobile/src/toast.tsx
verified_at: 3892b72
---

# Read the position when the app opens, and ask before leaving unsaved notification settings

The owner settled both points on December 26, 2026, after testing the release build on a Pixel Tablet and a Pixel 11 Pro Fold.

## Position when the app opens

When foreground location is already allowed, the Android and iPhone apps read the current position as the app opens and use it for road times and distance sorting. No tap is needed. Before this, drive times stayed empty until the visitor tapped **Center on my location**.

- The app never asks for location permission at this point. A visitor who has not allowed location still gets the **Use my location** offer from [[0015-mobile-spot-details-and-filters]](0015-mobile-spot-details-and-filters.md).
- The position used for road times stays in memory. The copy kept on the device is for nearby notifications only, as [[0007-notifications]](0007-notifications.md) records, and is never used as the starting point for road times.
- Opening the app sends the coordinates to the routing service for road estimates. Nothing reaches the database.

## Unsaved notification settings

Changes on **Notifications & refresh** take effect when **Save changes** is tapped. Leaving with unsaved changes opens a prompt titled "Save changes before leaving?" with **Save changes**, **Discard**, and **Keep editing**. The owner approved this design over saving each switch as it is flipped.

- Every way out goes through the prompt: the back control, the system back gesture, a tapped notification, and **Sign in**.
- If a save fails, the prompt closes, the visitor stays on the screen, and the screen scrolls to the card that failed.
- A successful save shows a brief "Saved!" toast. The owner asked for the toast in place of the "Settings saved." line.
