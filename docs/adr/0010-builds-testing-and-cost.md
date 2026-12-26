---
title: iPhone builds run on hosted machines, in batches
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-26
sources:
  - code: scripts/android-release-build.mjs
verified_at: 705a357
---

# iPhone builds run on hosted machines, in batches

No Mac is available to this project, so iPhone builds and iPhone simulators run on hosted machines, most of which bill per use. Changes are batched into one build, and an agent asks the owner before starting hosted work that is billed.

## Details

- **Expo's build service.** On 2026-12-22 an iPhone build cost USD 2 on a medium machine and USD 4 on a large one, and an Android build USD 1 or 2, drawn from the monthly credit in the owner's paid plan. It manages signing and sends builds to TestFlight.
- **GitHub's Mac runner.** Standard GitHub-hosted runners are free for public repositories, and this repository is public. A build there takes more setup, including signing credentials stored as repository secrets. Use it when the Expo credit runs out or proves more expensive.
- **Android.** Android builds and the Android emulator run on the local Windows machine at no cost. `npm run android:release` builds the upload-signed Play bundle and a matching APK into `.local-build/`, taking its turn in the shared build queue. It reads the signing settings from the main checkout as [[0022-credential-storage]](0022-credential-storage.md) describes and needs `mobile/android` to exist already with the upload signing block in its `app/build.gradle`. The command bundles the live catalog and stops if the APK is not signed with the upload key.
- **iPhone checks.** Agents check iPhone screens on Expo's cloud simulators, which are billed by session.
- **Test devices.** The owner's Android phone, Android tablet, and iPhone are the acceptance devices. Agents test each release build on the Android ones that are attached and unlocked before handing it to the owner, following the [physical device steps](0019-shared-android-emulator.md#physical-android-devices). The owner expects this and, on 2026-12-25, questioned a release handoff that had skipped it. Installing on the iPhone needs a signed build from one of the hosted routes above. Layouts account for phones, foldables, and tablets.
- **Accounts.** The owner has an Apple Developer membership and a Google Play developer account that is exempt from the closed-test requirement for new personal accounts.

## First iOS Simulator compile

On 2026-12-24, the owner chose to wait for the [account screens](0006-accounts-sign-in-and-onboarding.md) and compile them in the same first iOS Simulator build. Ask the owner for approval before starting that hosted build or any billed session.

## Consequences

Android comes first in each cycle, because its builds are free and Play review is faster. Compare the real cost of the two iPhone build routes after the first few builds and keep the cheaper one.
