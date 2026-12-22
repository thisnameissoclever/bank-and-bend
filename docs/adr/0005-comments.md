---
title: Comments live in our own database and are public or private
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# Comments live in our own database and are public or private

Comments are stored in the project's Supabase database, with photos in Supabase Storage. The owner chose this over his existing Hyvor Talk subscription on 2026-12-22, because Hyvor has no comments that only their author can read, links to our accounts only on its Business plan, and has no mobile SDK.

## Details

- A comment is public or private. Everyone can read a public comment, including people who are signed out. Only its author can read a private comment.
- A signed-out person posts public comments only. A signed-in person sees two side-by-side radio buttons under the comment box, "Public" (the default) and "Private".
- A comment needs text, or one or more photos, or both. A photo alone is a complete comment.
- Photos need an account. When a signed-out person tries to add a photo, the sign-in dialog opens. A photo is public or private with its comment.
- A signed-out person types a name with each comment and is marked as a guest. A signed-in person chooses a display name once and can change it on the settings page in the account menu.
- Comments are a flat list, newest first. Authors edit and delete their own comments. Anyone can report a comment.
- The notes that existed before this change all belong to the owner's account. They are split at their date lines and become public comments under his display name.

## Consequences

Both app stores set rules for public content: terms accepted before posting, a report button, a way to block a user, content filtering, and a published contact. The administrator moderates comments and accounts ([[0009-administrator-and-admin-panel]](0009-administrator-and-admin-panel.md)). Location data is stripped from uploaded photos.
