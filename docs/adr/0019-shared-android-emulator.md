---
title: Share Android emulator reservations with STFUAI
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: scripts/android-emulator.mjs
  - code: tests/android-emulator.test.mjs
verified_at: 5ae2e8b
---

# Share Android emulator reservations with STFUAI

Bank & Bend and STFUAI use the same local Android emulator. The build queue limits machine load. The device registry tells both projects which session owns the emulator. A Bank & Bend test once held the queue while STFUAI showed the running emulator as unclaimed. The owner asked for both projects to register emulator use in the same place.

## Reserve and release

> ⚠️ Register before boot and shut down before releasing the reservation. The registry refuses to adopt a running emulator with no recorded owner.

Use a trusted local checkout of `STFUAI-Podcasts-Mobile` beside the main Bank & Bend checkout. For a different location, set `STFUAI_MOBILE_ROOT` to the absolute path of that checkout. Run the following commands from the Bank & Bend worktree in the same agent session.

1. Run `npm run devices` to see the shared owner and whether an emulator is running. If someone else is using it, coordinate with them first.
2. Start `npm run devices -- hold phone-01` in a background terminal. Use a fresh run name each time. Wait for `.local-build/hold-phone-01.start` and confirm the holder is still running before opening the emulator. The holder takes the queue slot and registers ownership. It leaves device startup to the caller.
3. Open the emulator through the device panel. Keep the holder running throughout testing. Allow time for shutdown within the 22-minute reservation.
4. Restore any settings you changed and shut down the emulator. Run `npm run devices -- stop phone-01`, wait for the holder to exit, and confirm with `npm run devices` that the emulator is off and unclaimed.

An early stop request keeps the queue slot until the emulator is off or the 22-minute limit expires. At the limit the queue slot expires even if the device is still running. The registry retains the device claim if it cannot confirm shutdown. After confirming shutdown, run `npm run devices -- release` from the original session and worktree to clear a remaining claim. If the owner or device state is uncertain, leave the claim intact and check with the holder.

## Verify interoperability

Run `npm run test:devices` with `STFUAI_MOBILE_ROOT` set to include checks against the actual STFUAI implementation. The tests use a temporary ownership record and simulated device state.
