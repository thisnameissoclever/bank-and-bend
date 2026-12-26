---
title: Share Android emulator and device reservations with STFUAI
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-26
sources:
  - code: scripts/android-emulator.mjs
  - code: tests/android-emulator.test.mjs
verified_at: 4709dee
---

# Share Android emulator and device reservations with STFUAI

Bank & Bend and STFUAI use the same local Android emulator and the same attached Android devices. The build queue limits machine load. The device registry tells both projects which session owns the emulator and which owns the devices. A Bank & Bend test once held the queue while STFUAI showed the running emulator as unclaimed. The owner asked for both projects to register emulator use in the same place.

## Reserve and release

> ⚠️ Register before boot and shut down before releasing the reservation. The registry refuses to adopt a running emulator with no recorded owner.

Use a trusted local checkout of `STFUAI-Podcasts-Mobile` beside the main Bank & Bend checkout. For a different location, set `STFUAI_MOBILE_ROOT` to the absolute path of that checkout. Run the following commands from the Bank & Bend worktree in the same agent session.

1. Run `npm run devices` to see the shared owner and whether an emulator is running. If someone else is using it, coordinate with them first.
2. Start `npm run devices -- hold phone-01` in a background terminal. Use a fresh run name each time. Wait for `.local-build/hold-phone-01.start` and confirm the holder is still running before opening the emulator. The holder takes the queue slot and registers ownership. It leaves device startup to the caller.
3. Open the emulator through the device panel. Keep the holder running throughout testing. Allow time for shutdown within the 22-minute reservation.
4. Restore any settings you changed and shut down the emulator. Run `npm run devices -- stop phone-01`, wait for the holder to exit, and confirm with `npm run devices` that the emulator is off and unclaimed.

An early stop request keeps the queue slot until the emulator is off or the 22-minute limit expires. At the limit the queue slot expires even if the device is still running. The registry retains the device claim if it cannot confirm shutdown. After confirming shutdown, run `npm run devices -- release` from the original session and worktree to clear a remaining claim. If the owner or device state is uncertain, leave the claim intact and check with the holder.

## Physical Android devices

> ⚠️ Leave a locked phone alone. Never uninstall an app from a physical device without asking the owner, because that erases the app's data on it. Never pass `shutdown: true` when closing a physical device in T3 Code's Device panel. Never drive a device someone is using: an unlocked screen is not an idle one. Ask the owner before using the owner's own phone, even when the check below passes.

The registry tracks every attached Android device as one resource, `physical-device`.

1. Run `npm run devices` and `adb devices -l`. If another session holds `physical-device`, coordinate with it first.
2. Run `npm run devices -- claim-physical` from the active worktree. The reservation lasts up to two hours, the registry's limit for one command. Run the command again to renew it during a longer check.
3. For each attached device, run `npm run devices -- device-idle <serial>`. It only reads the device. It exits nonzero when the device needs a PIN or fingerprint, is awake and was touched in the last five minutes, or reports a state the command cannot read. A docked tablet on its screen saver passes, because a tap dismisses it without a PIN; the owner accepted that on 2026-12-26. Skip a refused device and name it in the handoff.
4. Open each device that passed with `device_open`. Exercise the build with the bound `agent-device` command and `device_screenshot`. Your own taps count as touches, so the check refuses for five minutes after your last input. Run it again after any pause longer than that, and stop at the first sign that someone picked the device up: a refusal from that later check, an app you did not open, or a screen that changed between your steps. Close the device with `device_close`.
5. Run `npm run devices -- release-physical` from the same session and worktree. Confirm with `npm run devices` that `physical-device` is unclaimed.

## Verify interoperability

Run `npm run test:devices` with `STFUAI_MOBILE_ROOT` set to include checks against the actual STFUAI implementation. The tests use a temporary ownership record and simulated device state.
