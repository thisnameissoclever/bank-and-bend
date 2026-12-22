---
title: No account is required, and sign-in offers Google, Apple, and a password
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
sources:
  - code: lib/auth
  - code: lib/favorites.ts
verified_at: a8295d0
---

# No account is required, and sign-in offers Google, Apple, and a password

People can use the map and read research without an account. The owner wants the store listings to be able to say that no account is required ([[0011-store-requirements-and-listing]](0011-store-requirements-and-listing.md)). Other records say what an account adds: comments in [[0005-comments]](0005-comments.md), notifications in [[0007-notifications]](0007-notifications.md), and custom weights in [[0008-personal-scoring-weights]](0008-personal-scoring-weights.md). Favorites are below.

## Sign-in methods

| Where | Methods |
| --- | --- |
| Android app | Google, or email and password |
| iPhone app | Google, Apple, or email and password |
| Site | Google, Apple, or email and password |

- The owner asked for "username and password". Proposed, awaiting his word: the email address serves as the username, because the sign-in service has no separate username and adding one needs custom work.
- The owner confirmed Google and Apple for the site. Proposed, awaiting his word: the site also offers a password, because the apps and the site share accounts.
- Apple requires a second, privacy-limited sign-in beside Google on iPhone, which Sign in with Apple provides. Google blocks its sign-in inside app web views, so the apps use the native Google and Apple sign-in flows.

## Onboarding and permissions

- The first launch offers sign up, log in, and continue without an account. Continuing without an account is prominent, clearly labeled, and visually obvious, and sits below the sign-up and log-in options.
- Onboarding asks for the permissions the app needs, such as location and notifications.
- The app handles any permission being off. When a person turns on a feature that needs a missing permission, the app asks for that permission again. If the person accepts, the feature turns on. If the person declines, its toggle stays off. When the OS no longer shows its prompt, the app sends the person to the system settings.

## Favorites

Saving a favorite requires an account, on the site and in the apps. The owner gave this instruction without stating a reason. It leaves one saved list per person, which the server needs for favorite notifications. Favorites saved on a device before this rule move into the account at the first sign-in.

## Account deletion

Both stores require account deletion inside the app, and Google also requires a web page for it. A person can delete their account and its data in the app and through a page on the site.
