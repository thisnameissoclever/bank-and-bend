---
title: The owner's account is the administrator and the only one that reaches the admin panel
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-25
sources:
  - code: app/AvailabilityPanel.tsx
  - code: lib/availability-store.ts
  - code: app/admin
  - code: app/api/admin
  - code: lib/admin-store.ts
  - code: lib/admin-routes.ts
verified_at: a8295d0
---

# The owner's account is the administrator and the only one that reaches the admin panel

Public comments and accounts need moderation ([[0005-comments]](0005-comments.md)). The owner assigned it to his own account on 2026-12-22: that account is the administrator, and an admin panel that only it can reach holds moderation of comments, management of user accounts, and every other owner-only function.

## Details

- The availability editor on a spot's Overview tab exists today and is limited to the owner's account. It moves into the panel or is linked from it.
- [[0008-personal-scoring-weights]](0008-personal-scoring-weights.md) covers the default weights.
- The admin panel exists only on the site.
