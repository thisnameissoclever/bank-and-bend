---
title: The apps meet both stores' rules, and the listings say no account, no ads, and no subscription
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# The apps meet both stores' rules, and the listings say no account, no ads, and no subscription

Each release must satisfy the Apple App Store and Google Play. The requirements below were read on 2026-12-22; reread the current rules before each submission.

## Requirements that shaped the design

- **More than a website.** Apple rejects apps that are a repackaged website. The native interface, notifications, and offline use answer this.
- **Sign-in.** Apple requires a privacy-limited sign-in beside Google. Both stores require account deletion in the app, and Google also requires a web page for it. See [[0006-accounts-sign-in-and-onboarding]](0006-accounts-sign-in-and-onboarding.md).
- **Public content.** Both stores require terms accepted before posting, reporting, blocking, filtering, and a published contact. See [[0005-comments]](0005-comments.md).
- **Over-the-air code.** Both stores allow interpreted code delivered outside review when it keeps the app's advertised purpose.
- **Privacy forms.** Each store needs a privacy policy and a data form listing what leaves the device. Location stays on the phone ([[0007-notifications]](0007-notifications.md)); photos and account details are collected.
- **Permissions.** Location and notification prompts follow each platform's rules, including the limit on asking again.

## Listing claims

The store listings and marketing images highlight that no account is required, that the app has no advertisements, and that no paid subscription is required or offered. Advertisements and a paid subscription are possible later; when either arrives, change the listings and this record first.
