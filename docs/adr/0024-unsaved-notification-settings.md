---
title: Ask before leaving unsaved notification settings
type: reference
status: accepted
created: 2026-12-26
updated: 2026-12-27
sources:
  - code: mobile/src/NotificationSettingsScreen.tsx
  - code: mobile/src/unsaved-guard.ts
  - code: mobile/src/toast.tsx
verified_at: 4709dee
---

# Ask before leaving unsaved notification settings

The owner settled this on December 26, 2026, after testing the release build on a Pixel Tablet and a Pixel 11 Pro Fold. [[0007-notifications]](0007-notifications.md) records what the settings do.

On December 27, the owner extended **Save changes** to cover map score spacing alongside refresh and notification choices on the [Settings page](0032-mobile-settings-and-drive-filter.md). Leaving with unsaved changes opens a prompt titled "Save changes before leaving?" with **Save changes**, **Discard**, and **Keep editing**.

- Every way out goes through the prompt: the back control, the system back gesture, a tapped notification, and **Sign in**.
- If a save fails, the prompt closes, the visitor stays on the screen, and the screen scrolls to the card that failed.
- A successful save shows a brief "Saved!" toast. The owner asked for the toast in place of the "Settings saved." line.
