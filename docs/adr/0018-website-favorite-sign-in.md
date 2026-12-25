---
title: Resume saving a favorite after sign-in
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: app/FishingFinder.tsx
  - code: app/FavoritePrompt.tsx
  - code: app/auth/sign-in/page.tsx
  - code: app/auth/callback/route.ts
  - code: app/auth/complete/page.tsx
  - code: lib/favorites.ts
  - code: lib/favorite-intent.ts
  - code: lib/favorite-store.ts
verified_at: f38377b
---

# Resume saving a favorite after sign-in

The owner approved this website interaction on December 23, 2026, for phones, unfolded phones, tablets, and desktops. The [account decision](0006-accounts-sign-in-and-onboarding.md) requires sign-in to save favorites.

When a guest taps a heart, the dialog names the spot and offers **Log in**, **Sign up**, and **Cancel**. After the guest completes the chosen sign-in or signup, save that spot once. Cancel returns to the map without changing the guest's selection or saving the spot.

Keep a new request to save a spot separate from the favorites a guest stored under the old rules. Those older favorites move to the first verified account. An interrupted transfer must stay with that account.
