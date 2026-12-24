---
title: Offer guest access on first launch and open the map on later launches
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: mobile/src/FirstLaunch.tsx
  - code: mobile/src/first-launch.ts
  - code: mobile/src/onboarding-permissions.ts
verified_at: 184b51f
---

# Offer guest access on first launch and open the map on later launches

The owner approved the first-launch screen for Android and iPhone on December 23, 2026, including tablets and unfolded phones. An angler can explore without creating an account. Saving favorites requires signing in.

The opening screen says “Explore fishing spots. Sign in to save favorites.” It offers **Sign up**, **Log in**, and **Continue without an account**, in that order. Keep the guest choice visible below both account actions. On wider screens, place the introduction beside the choices.

After the visitor chooses guest access or completes authentication, offer the [[0006-accounts-sign-in-and-onboarding]](0006-accounts-sign-in-and-onboarding.md) permission choices. Declining a permission leaves the map available. Canceling sign-in returns to the choices.

Remember completion on the device. Later launches open [[0014-open-explore-on-the-map]](0014-open-explore-on-the-map.md) directly, even if the last session ended in List. A visitor without service can use the [[0004-local-first-data-and-offline]](0004-local-first-data-and-offline.md) catalog.

The controller checks foreground location and notifications in sequence. A refusal or error on either leaves the other choice available. If the device cannot save completion, the controller checks again when the app returns to the foreground. Closing the app before storage recovers can lose that first-launch choice.

Create one first-launch session when the app starts. Pass it to each new instance of the opening screen. Rebuilding the screen during sign-in, a permission prompt, or a save then reconnects it to the same operation.
