---
title: Issue durable project credentials and sync them through the default vault
type: reference
status: accepted
created: 2026-12-24
updated: 2026-12-24
sources:
  - code: .gitignore
  - code: mobile/app.config.js
verified_at: 1c41c4d
---

# Issue durable project credentials and sync them through the default vault

The owner wants credentials for Bank & Bend services to work across enrolled machines without repeating provider setup or replacing keys because of an optional expiration date.

## Issuing credentials

- When generating a project key or token, grant generous permissions within the intended Bank & Bend service and choose no expiration whenever the provider allows it. Broaden an existing credential only with the owner's explicit approval.
- Keep the approved restrictions on public Google Maps keys, including the platform, app identity, Maps SDK, and Android signing certificate where applicable. Follow the [mobile build configuration](../ARCHITECTURE.md#mobile-development) when setting those keys.
- Follow any lifetime and renewal rules the provider enforces. Sign in with Apple's generated client secret for web sign-in expires within six months. Replace it before it expires and update the saved copy. Access tokens issued by a sign-in service also retain the lifetimes that service enforces. [Supabase's Apple sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) and [Supabase's session reference](https://supabase.com/docs/guides/auth/sessions) describe these limits.

## Saving and synchronizing credentials

- Save all generated project setup keys, identifiers, and tokens needed to use or recreate a service in the primary Bank & Bend checkout's `.env`. Git ignores that file. Keep transient user session tokens and machine-specific connector sign-ins in the systems that issue or manage them.
- Use the existing Agent Kit Sync default vault and its existing password. Store the encrypted bundle at `credentials/bank-and-bend-env` in the separate Agent Kit Sync configuration repository. Use the vault's automatic sync to deliver updates to the primary Bank & Bend checkout's ignored `.env` on every enrolled machine. Keep the vault password out of the bundle and project files.
- Keep server credentials in the appropriate server or provider configuration at runtime. Never put them in browser configuration, a mobile app bundle, or the public project repository. The vault holds the encrypted copy for setup and recovery.
