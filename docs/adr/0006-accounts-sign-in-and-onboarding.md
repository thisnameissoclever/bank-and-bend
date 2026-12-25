---
title: No account is required, and sign-in offers Google, Apple, and a password
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-23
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

- People sign in with their email address and a password. The username is a separate public name shown on comments ([[0005-comments]](0005-comments.md)).
- The site offers the same methods, because the apps and the site share accounts.
- Apple requires a second, privacy-limited sign-in beside Google on iPhone, which Sign in with Apple provides. Google blocks its sign-in inside app web views, so the apps use the native Google and Apple sign-in flows.

## Account email

Supabase sends confirmation and password reset links through Resend from `auth.bankandbend.com`. The owner approved using the last available domain on the existing free plan. [Supabase's default sender](https://supabase.com/docs/guides/auth/auth-smtp) limits delivery to project team members, so it cannot serve public sign-ups.

Use a sending-only key restricted to that subdomain. Leave existing mail routing alone. The owner approved no additional charges. Check [[ARCHITECTURE]](../ARCHITECTURE.md) for limits and renewal steps.

## Onboarding and permissions

- The first launch offers sign up, log in, and continue without an account. Continuing without an account is prominent, clearly labeled, and visually obvious, and sits below the sign-up and log-in options.
- Onboarding asks for the permissions the app needs, such as location and notifications.
- The app handles any permission being off. When a person turns on a feature that needs a missing permission, the app asks for that permission again. If the person accepts, the feature turns on. If the person declines, its toggle stays off. When the OS no longer shows its prompt, the app sends the person to the system settings.

## Favorites

Saving a favorite requires an account, on the site and in the apps. The owner gave this instruction without stating a reason. It leaves one saved list per person, which the server needs for favorite notifications. Favorites saved on a device before this rule move into the account at the first sign-in.

## Account deletion

Both stores require account deletion inside the app, and Google also requires a web page for it. A person can delete their account and its data in the app and through a page on the site.
