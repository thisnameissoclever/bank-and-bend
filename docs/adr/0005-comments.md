---
title: Comments live in our own database and are public or private
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-24
sources:
  - code: lib/comments.ts
  - code: lib/store.ts
  - code: mobile/src/SpotComments.tsx
  - code: mobile/src/comments-client.ts
  - code: mobile/src/comments-cache.ts
verified_at: a8295d0
---

# Comments live in our own database and are public or private

Comments are stored in the project's Supabase database, with photos in Supabase Storage. The owner chose this over his existing Hyvor Talk subscription on 2026-12-22, because Hyvor has no comments that only their author can read, links to our accounts only on its Business plan, and has no mobile SDK.

## Details

- A comment is public or private. Everyone can read a public comment, including people who are signed out. Only its author can read a private comment.
- A signed-out person posts public comments only. A signed-in person sees two side-by-side radio buttons under the comment box, "Public" (the default) and "Private".
- A comment needs text, **or** one or more photos, **or** both. A photo alone is a complete comment.
- Photos need an account. When a signed-out person tries to add a photo, the sign-up or log-in dialog opens. A photo is public or private with its comment.
- A signed-out person types a name with each comment and is marked as a guest.
- A signed-in person's comments show their username. Every account starts with a randomly generated username of two or three words, unique across accounts, with uniqueness checked and enforced. The person can change it on the settings page in the account menu. An email address is never shown to other people.
- Comments are a flat list, newest first. Authors edit and delete their own comments. Anyone can report a comment.

## Existing notes

Before this change each account keeps one private block of notes per spot. On 2026-12-22 every such note belonged to the owner's account.

- The owner's notes become public comments under his username. Each note is split at its date lines, text before the first date line becomes one comment dated by the record's last update, and he reviews the result before it is published, because the notes were written as private.
- Notes saved by any other account before the change become private comments.
- The original notes are kept. Visit, rating, and last-visited entries stay as they are.

## Consequences

Both app stores set rules for public content: terms accepted before posting, a report button, a way to block a user, content filtering, and a published contact. [[0021-public-comment-screening]](0021-public-comment-screening.md) covers checks before publication. [[0009-administrator-and-admin-panel]](0009-administrator-and-admin-panel.md) covers the admin panel. Location data is stripped from uploaded photos.
