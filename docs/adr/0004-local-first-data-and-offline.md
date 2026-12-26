---
title: Every screen draws from on-device data before any network request
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-26
sources:
  - code: mobile/App.tsx
  - code: mobile/src/open-catalog.ts
  - code: mobile/src/catalog-cache.ts
  - code: mobile/src/offline-tracker.ts
  - code: mobile/src/catalog-storage.ts
  - code: scripts/build-mobile-seed.ts
verified_at: a8295d0
---

# Every screen draws from on-device data before any network request

Anglers open the app at the water, where the signal is weak or absent. The owner made offline use a requirement from the start: the app must never hold a screen while a request struggles.

## Details

- Every screen draws from data stored on the device. A request never blocks a screen, and a slow connection is treated as offline.
- Stored data of any age shows at once, and the app refreshes it in the background without interrupting the person. The app ships with a starting copy of the research.
- Offline, the app shows a small **Offline** label and nothing more. The label also shows when the device reports a connection but a catalog refresh cannot reach the server. While it shows for that reason, the open app retries every 30 seconds and removes the label on the first refresh that gets through.
- Background refresh has a setting for how often it runs, with a default of every 6 hours. Android and iOS decide the real timing, so the setting is a minimum interval. The app also refreshes when it opens and when the server wakes it.
- The device holds every spot's full detail. The starting copy includes it, background refresh keeps it current, and opening a spot reads the stored copy without waiting.
- The research data is published as a small list file for the map, filters, and scores, plus detail files, each with a version tag so an unchanged file costs one small request. The owner was shown this on 2026-12-22 and raised no objection.
- No map is stored for offline use ([[0001-google-or-apple-maps]](0001-google-or-apple-maps.md)). Offline, the list, spot details, scores, stocking, loaded comments, and directions links work, and the map shows pins over whatever the map component still holds from recent viewing.

## Considered options

Storing satellite imagery for a 50-mile radius was rejected: at the zoom where a bank is readable it is about 7 to 11 GB.
