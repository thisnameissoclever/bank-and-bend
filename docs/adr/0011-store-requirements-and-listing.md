---
title: The apps meet both stores' rules, and the listings can say no account, no ads, and no subscription
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# The apps meet both stores' rules, and the listings can say no account, no ads, and no subscription

Each release must satisfy the Apple App Store and Google Play. The requirements below were read on 2026-12-22; reread the current rules before each submission.

## Requirements that shaped the design

- **More than a website.** Apple rejects apps that are a repackaged website. The native interface, notifications, and offline use answer this.
- **Sign-in and account deletion.** [[0006-accounts-sign-in-and-onboarding]](0006-accounts-sign-in-and-onboarding.md) lists what each store requires. Google also requires a web page for deletion requests.
- **Public content.** [[0005-comments]](0005-comments.md) lists what both stores require.
- **Over-the-air code.** Both stores allow interpreted code delivered outside review when it keeps the app's advertised purpose.
- **Privacy forms.** Each store needs a privacy policy and a data form listing what leaves the device. A person's location is never stored on our server ([[0007-notifications]](0007-notifications.md)). Road-time estimates send the person's position to the routing service, and photos and account details are collected, so the policy and the forms must say so.
- **Permissions.** Location and notification prompts follow each platform's rules, including the limit on asking again.

## Listing claims

The store listings and marketing images can highlight that no account is required, that the app has no advertisements, and that no paid subscription is required or offered. Advertisements and a paid subscription are possible later; when either arrives, change the listings and this record first.
