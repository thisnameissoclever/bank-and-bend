---
title: The apps are a native Expo interface that shares logic with the site
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-23
sources:
  - code: lib/package.json
  - code: mobile/package.json
  - code: pnpm-workspace.yaml
  - code: app/api
  - code: lib/model.ts
  - code: lib/seasonality.ts
  - code: lib/stocking.ts
  - code: lib/travel.ts
verified_at: a8295d0
---

# The apps are a native Expo interface that shares logic with the site

The Android and iPhone apps are one Expo (React Native) project with a native interface. The scoring, filter, seasonality, stocking, travel, and data code is shared with the site as one package. The site stays on Next.js. The owner chose this on 2026-12-22 for the most native feel, because Expo builds iPhone apps without a Mac, and because he already pays for an Expo account.

## Moving the site to the same code

The goal is one interface for web and apps, so that a layout change reaches all three together. That move waits for evidence:

1. Build the app's main screen.
2. Measure that screen running as a website against the live site.
3. Verify that every feature and function of the current site exists in the Expo version.
4. The owner decides whether the site moves.

Until the site moves, layout changes are made in both places. Data, scoring, comments, and notifications are shared from the first release.

If the site moves, Vercel can host it: Expo exports the web build as static files, which Vercel serves like any static site, and the existing Next.js API routes keep running behind the same domain. Expo's server-rendering adapter for Vercel is third-party code that Expo does not test, so prefer the static export.

## Considered options

- **Capacitor shell around the site's interface.** Shares layout from the first day with the least new code. It feels like the mobile site, and agents have no first-party way to check iPhone screens.
- **Expo shell showing the site's web components.** Each web view runs separately, storage inside them is unreliable on Android, and over-the-air delivery for them was last described as experimental.
- **Rewrite the site in Expo at once.** One interface soonest. The live site would take the rewrite and any slowdown before there are measurements.

## Build order

1. Shared core: one package of scoring, filter, and data code; smaller versioned data files; token sign-in for the APIs.
2. Site: comments with photos, sign-in for favorites, custom weights, notification settings, new sign-in methods, account deletion, and the admin panel.
3. App: Explore, Stocking, spot detail, comments, and settings, drawing from on-device data.
4. Notifications: the server job, push delivery, phone-decided nearby notifications, and background refresh.
5. Updates: over-the-air channels, store update prompts, and the minimum-version screen.
6. Store release, Android first.
7. Measure the app's main screen as a website for the decision above.

Every new or changed screen goes to the owner as a design for approval before it is built.
