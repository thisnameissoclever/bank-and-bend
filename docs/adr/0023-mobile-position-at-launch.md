---
title: Read the position when the app opens
type: reference
status: accepted
created: 2026-12-26
updated: 2026-12-30
sources:
  - code: mobile/src/use-travel.ts
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/location-dot.ts
verified_at: 4709dee
---

# Read the position when the app opens

The owner settled this on December 26, 2026, after testing the release build on a Pixel Tablet and a Pixel 11 Pro Fold.

When foreground location is already allowed, the Android and iPhone apps read the current position as the app opens and use it for road times and distance sorting. No tap is needed. Before this, drive times stayed empty until the visitor tapped **Center on my location**.

- The app never asks for location permission at this point. A visitor who has not allowed location still gets the **Use my location** offer from [[0015-mobile-spot-details-and-filters]](0015-mobile-spot-details-and-filters.md).
- The position used for road times stays in memory. The copy kept on the device is for nearby notifications only, as [[0007-notifications]](0007-notifications.md) records, and is never used as the starting point for road times.
- Opening the app sends the coordinates to the routing service for road estimates. Nothing reaches the database.

## Current position on the map

On December 30, 2026, the owner chose a blue dot on the mobile maps so anglers can see their position alongside fishing spots. The website stays unchanged.

Explore and Stocking use Google's location indicator on the loaded map. While the app draws its own pins, it uses a foreground location watch and projects the dot with the same coordinates as the pins. The app checks existing permission silently and stops the watch when the map closes, the app goes into the background, or Google takes over. The dot never uses the saved notification position. Movement alone does not recenter the map or request new road estimates.
