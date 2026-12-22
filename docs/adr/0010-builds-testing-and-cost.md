---
title: iPhone builds run on paid cloud machines, in batches
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# iPhone builds run on paid cloud machines, in batches

No Mac is available to this project, so iPhone builds and iPhone simulators run on hosted machines that cost money. Changes are batched into one build instead of building after each change, and an agent asks the owner before starting hosted work that is billed.

## Details

- **Expo's build service.** On 2026-12-22 an iPhone build cost USD 2 on a medium machine and USD 4 on a large one, and an Android build USD 1 or 2, drawn from the monthly credit in the owner's paid plan. It manages signing and sends builds to TestFlight.
- **GitHub's Mac runner.** Standard GitHub-hosted runners are free for public repositories, and this repository is public. A build there takes more setup, including signing credentials stored as repository secrets. Use it when the Expo credit runs out or proves more expensive.
- **Android.** Android builds and the Android emulator run on the local Windows machine at no cost.
- **iPhone checks.** Agents check iPhone screens on Expo's cloud simulators, which are billed by session.
- **Test devices.** The owner tests on an Android phone, an Android tablet, and an iPhone. Layouts account for tablets.
- **Accounts.** The owner has an Apple Developer membership and a Google Play developer account that is exempt from the closed-test requirement for new personal accounts.

## Consequences

Android comes first in each cycle, because its builds are free and Play review is faster. Compare the real cost of the two iPhone build routes after the first few builds and keep the cheaper one.
