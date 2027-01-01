---
title: Timed spot reactivations, recurring seasonal closures, and internal reviewer notes
type: reference
status: accepted
created: 2026-12-29
updated: 2026-12-29
sources:
  - code: lib/model.ts
  - code: lib/seasonality.ts
  - code: lib/availability.ts
  - code: lib/catalog-validation.ts
  - code: scripts/availability-maintenance.ts
  - code: scripts/check-review-backlog.ts
  - code: app/api/availability/route.ts
  - code: app/mcp/route.ts
verified_at: 4be3852
---

# Timed spot reactivations, recurring seasonal closures, and internal reviewer notes

On December 29, 2026, the owner decided how temporary closures, predictable seasonal closures, and reviewer notes work across Bank & Bend.

## Decisions

- **Timed deactivation with automatic reactivation.** A spot whose access or fishing closure has a known end date and optional time uses `availability.reactivateAt`. A `YYYY-MM-DD` date resolves to midnight (`00:00:00`) in Pacific time (`America/Los_Angeles`), and an ISO-8601 timestamp with an explicit offset resolves to that instant. Once the current time reaches or passes `reactivateAt`, the spot automatically becomes active again unless a fixed or recurring closure includes the current day or the `accessAudit` is unsupported or blocked. `availability.activeReason` holds the visitor-facing open reason restored after `reactivateAt` passes so expired closure text never appears under an Available heading. Interactive writes reject `active: true` paired with `reactivateAt`, reject `reactivateAt` at or before `checkedAt` or `inactiveFrom`, and preserve any strictly future `inactiveFrom` when an earlier `reactivateAt` has passed.
- **Recurring seasonal deactivations (fixed `MM-DD` and floating weekday anchors).** Confirmed annual closures for seasonal park access or closed fishing seasons use `RecurringClosure` entries in `availability.closureSchedules` (editable through `/admin` and shared availability proposals) or `Spot.recurringClosures` (in `data/spots.json`). Each boundary uses either an inclusive Pacific `MM-DD` date (`startMonthDay` / `throughMonthDay`, allowing `02-29` clamped to `03-01` for start and `02-28` for end in non-leap years) or a floating weekday `CalendarAnchor` (`{ month, weekday, occurrence: 1 | 2 | 3 | 4 | 'last', offsetDays?: -7..7 }`) so rules such as Washington's fourth Saturday in April opener (`offsetDays: -1`), the Friday before Memorial Day (`last Mon in May`, `offsetDays: -3`), Drano Lake's second Wednesday in April, Labor Day, and Thanksgiving execute automatically every year. Cross-year winter wrap-around ranges work across adjacent nominal cycle years; same-month floating ranges with distinct boundaries require explicit `wrapsYear`. Optional full-day `daysOfWeek` (`0` for Sunday through `6` for Saturday) filters recurring windows to specific weekdays. Existing single-year `scheduledClosures` entries remain intact for fixed calendar windows and pre-release v1 mobile catalog safety.
- **OR combination of closure rules.** If `reactivateAt` is in the future (and any `inactiveFrom` has started) OR any fixed or recurring closure includes the current time, the spot is inactive. A blank, null, or past `reactivateAt` leaves the spot active unless a fixed or recurring closure includes today, `inactiveFrom` started a later indefinite hold, `active` is `false` without a `reactivateAt`, or `accessAudit` is unsupported or blocked.
- **No deactivations for daily park hours.** Scheduled and recurring deactivations must never encode daily time-of-day closures, such as parks closing at dusk or overnight. Anglers frequently browse spots in the evening while planning a morning trip, so hiding spots after dusk interferes with trip planning. Record daily opening and closing hours in the spot's access notes instead.
- **Internal reviewer notes.** Every new deactivation (`!active`, `reactivateAt`, or `inactiveFrom`) and closure schedule saved through `/api/availability`, `/mcp`, or the `/admin` editor requires an `internalNote` (at least 10 characters) explaining why the spot is deactivated, the governing source or rule citation, and where a future reviewer should start to confirm whether the closure still applies and remains accurate. `internalNote` is strictly internal on visitor surfaces: visitor UI, mobile cards, notification baselines, unauthenticated `GET /api/availability`, `GET /api/corpus`, SSR props in `app/page.tsx`, and mobile catalog files all strip `internalNote`, while authenticated admin/editor routes retain it (`publicResearch` also scrubs configured private names and origins from server copies). Existing historical records and older unapplied proposals without `internalNote` remain schema-valid for backwards compatibility.
- **Mandatory recheck during refreshes and audits.** Every spot refresh, update, or audit checks existing deactivations, `reactivateAt` dates, and closure schedules starting from `internalNote` to confirm they still apply and remain accurate.

## Consequences

- Spots with unsupported or blocked `accessAudit` records cannot be activated or given a `reactivateAt` timestamp through `/api/availability`, `/mcp`, or `scripts/availability-maintenance.ts` until a corrected audit is published.
- Fixed `scheduledClosures` stay restricted to `YYYY-MM-DD` ranges with `from <= through` so installed v1 mobile clients continue to parse the catalog cleanly. Retain current-year `scheduledClosures` alongside newly added `recurringClosures` / `closureSchedules` until pre-change mobile binaries age out. Recurring rules travel in `closureSchedules` and `recurringClosures` (with floating-anchor validation built in before any mobile binary ships from this design), and `DETAIL_KEYS` in `lib/catalog.ts` stays unchanged.
- Open web and mobile sessions re-evaluate `availabilityFor` using live `nowMs` plus a bounded timer for the next `reactivateAt` or Pacific midnight transition. Server notification runs persist the exact evaluation instant `afterAt` in `notification_run_state.updated_at` (avoiding commit-time races). Because the scheduled notification cron runs once daily (plus immediately after `/api/availability` writes), sub-day `reactivateAt` pushes wait for either the next write or the next daily cron.
