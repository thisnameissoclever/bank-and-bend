---
title: Every screen draws from on-device data and never waits for the network
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# Every screen draws from on-device data and never waits for the network

Anglers open the app at the water, where the signal is weak or absent. The owner made offline use a requirement from the start: the app must never hold a screen while a request struggles.

## Details

- Every screen draws from data stored on the device. A request never blocks a screen, and a slow connection is treated as offline.
- Stored data of any age shows at once, and the app refreshes it in the background without interrupting the person. The app ships with a starting copy of the research.
- Offline, the app shows a small connection message and nothing more.
- Background refresh has a setting for how often it runs, with a default of every 6 hours. Android and iOS decide the real timing, so the setting is a minimum interval. The app also refreshes when it opens and when a push arrives.
- The research data is split into a small list file for the map, filters, and scores, and per-spot detail fetched when a spot opens. Each file has a version tag, so an unchanged file costs one small request.
- No map is stored for offline use, because Google's and Apple's maps cannot be stored ([[0001-google-or-apple-maps]](0001-google-or-apple-maps.md)). Offline, the list, spot details, scores, stocking, loaded comments, and directions links work, and the map shows pins over whatever the map component still holds from recent viewing.

## Considered options

Storing satellite imagery for a 50-mile radius was rejected: at the zoom where a bank is readable it is about 7 to 11 GB.
