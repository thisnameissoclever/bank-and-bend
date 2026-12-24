---
title: The map uses Google's maps, and OpenStreetMap-based maps are ruled out
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-23
sources:
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/app.config.js
  - code: app/GoogleFishingMap.tsx
  - code: app/FishingMap.tsx
  - code: app/LeafletFishingMap.tsx
  - code: lib/travel.ts
verified_at: a8295d0
---

# The map uses Google's maps, and OpenStreetMap-based maps are ruled out

People judge a bank, a path, and a parking spot at close zoom, so the map and satellite views must stay sharp there. The owner rejected OpenStreetMap-based maps and every other map or imagery source that loses detail when zoomed in, and chose Google's maps. He restated the decision on 2026-12-22 and asked that it never be raised again.

## Details

- The site uses the Google Maps JavaScript API. Keep the USGS topographic and imagery layers in the Leaflet map as the fallback for when Google's map cannot load.
- The Android and iPhone apps use Google's map through the mobile Maps SDK, with keys from the existing Google project restricted to the Android package and the iOS bundle. Google's price list showed unlimited free usage for the mobile Maps SDK on 2026-12-22; recheck it before release.
- Apple's built-in map is an acceptable substitute on iPhone. It needs no key.
- This rule covers what the map draws. Road-time estimates use an OpenStreetMap routing service today, and this decision leaves that unchanged.

## Consequences

Google's terms forbid storing its map or satellite tiles, and Apple gives apps no access to its offline maps. An app cannot keep either map for offline use, and no substitute map may stand in for it offline. [[0004-local-first-data-and-offline]](0004-local-first-data-and-offline.md) describes what the app shows offline.
