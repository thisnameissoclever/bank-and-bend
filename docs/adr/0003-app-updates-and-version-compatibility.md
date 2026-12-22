---
title: Interface updates reach apps over the air, pinned to the native version
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# Interface updates reach apps over the air, pinned to the native version

Store review takes days and differs between the two stores, so most changes must reach installed apps without a store release, and an older installed app must keep working until its user updates.

## Details

- **Over-the-air updates.** Interface and logic changes ship through Expo's update service. Each update is tied to a runtime version, so an installed app receives only updates built for its native code.
- **Native releases.** A store release is needed only when native code changes: a new native library, a new permission, or an OS requirement. On Android the app uses Google Play's in-app update flow. Apple offers no equivalent, so on iPhone the app compares its version with one the server publishes and opens the App Store page.
- **Forced update.** The server publishes a minimum supported native version. An app below it shows an update screen.
- **Data format.** The research data carries a schema version. An app asks for the schema it understands, so older apps keep working while the format changes.

## Consequences

A change that needs new native code is a coordinated release: ship the native version to both stores first, and publish the over-the-air update that depends on it only for that runtime version.
