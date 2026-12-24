---
title: Bank & Bend uses com.bankandbend.app on both platforms
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: mobile/app.config.js
  - code: mobile/package.json
verified_at: 9b1f9ae
---

# Bank & Bend uses com.bankandbend.app on both platforms

On December 23, 2026, the owner chose **Bank & Bend** for the store name and `com.bankandbend.app` for both the Android package and the iOS bundle. The identifiers tie updates to the original app, so use them from the first development build onward. Store registration and name availability still need verification before publication.

The owner approved a shared workspace package and the first Expo development build with React Native, Google Maps, and SQLite. Use separate Google Maps keys restricted to each platform as described in [[0001-google-or-apple-maps]](0001-google-or-apple-maps.md). The approval requirements for hosted builds remain in [[0010-builds-testing-and-cost]](0010-builds-testing-and-cost.md).
