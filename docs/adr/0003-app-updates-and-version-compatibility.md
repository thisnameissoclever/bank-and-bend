---
title: Interface updates reach apps over the air, pinned to the native version
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-23
sources:
  - code: app/api/mobile/v1/releases/route.ts
  - code: lib/mobile-release.ts
  - code: mobile/App.tsx
  - code: mobile/app.config.js
  - code: mobile/src/StoreUpdate.tsx
  - code: mobile/src/store-update.ts
  - code: tests/mobile-release.test.ts
  - code: tests/store-update.test.ts
verified_at: 5ae2e8b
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

## Release procedure

The release endpoint and comparison logic can be tested independently. Store prompts, native store integration, and over-the-air delivery still need verification in installed builds.

1. Check whether the change affects native code, permissions, or a native dependency. For a native change, build both apps and record each store version, build number, and [Expo runtime version](https://docs.expo.dev/eas-update/runtime-versions/). Keep the previous runtime and catalog schema available. Test a cold start in airplane mode before submitting either build.
2. Check that an ordinary customer can install each release from its store. If one store is still reviewing the app or rolling it out, leave that platform’s entry alone. In `app/api/mobile/v1/releases/route.ts`, set only the available platform’s `latest` to its public version, such as `1.10.0`. Use the numeric App Store listing ID for `ios.appStoreId`. A null `latest` leaves that platform unpublished.
3. Keep `minimum` null while older builds still work. Before requiring an update, verify the target release is available to every affected user. Set the minimum to the oldest version still supported, at or below `latest`. Use a separate value for each platform.
4. Run the release tests, then verify the deployed response at `/api/mobile/v1/releases` for both platforms. Test an older build, one at the minimum, and one at the latest version. Below the minimum the update is required. At or above the minimum, only an older build gets an optional prompt. An unavailable or invalid response must leave offline use intact.
5. Once both native releases are available, test the matching over-the-air update on a test channel. Confirm that a build on the previous runtime ignores it. Verify the correct app opens from the local catalog while the update downloads and uses the update on its next launch. Publish only to the tested runtime and channel. Follow [[0010-builds-testing-and-cost]](0010-builds-testing-and-cost.md) before using hosted services.

## Withdraw an update

If a store release becomes unavailable, clear its minimum and restore its previous available version, or set both version fields to null. Keep the registered App Store ID. Keep the `minimum` field present even when its value is null. Verify the live response and recheck a previously blocked device. A lower minimum removes the requirement even if a newer version remains optional.

If an over-the-air release fails, republish the last verified update for the same runtime and channel. Confirm the installed version, local data, and offline startup on both platforms. A broken native binary needs a corrected store build.
