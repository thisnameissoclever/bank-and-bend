---
title: Favorite notifications come from the server, and nearby notifications are decided on the phone
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# Favorite notifications come from the server, and nearby notifications are decided on the phone

The project rule is that a person's location never reaches the database. The owner kept that rule on 2026-12-22, so every notification that depends on where the person is gets decided on the phone.

## Notifications

| Notification | Starts | Settings | Decided by | Needs an account |
| --- | --- | --- | --- | --- |
| Stocking nearby | Off | Distance, default 25 miles | Phone | No |
| New spot nearby | Off | Its own distance, default 25 miles | Phone | No |
| Good spot nearby: a spot's overall score reaches a threshold | Off | Distance, default 20 miles; threshold, default 8 | Phone | No |
| Favorite notifications (group toggle) | On | | Server | Yes |
| Favorite stocked | On | | Server | Yes |
| Favorite's current-season prospects reach a threshold | On | Threshold, default 8 | Server | Yes |
| Favorite reopens (inactive to active) | On | | Server | Yes |
| Favorite advisory (water quality or high water) | On | | Server | Yes |

The owner set these values, with two exceptions that are proposals awaiting his word: the good-spot notification starting off, and the 25-mile default for a new spot.

## Rules

- **One notification per event.** When a favorite is stocked and also falls inside the stocking distance, the person gets the favorite notification only. The interface never explains this.
- **Stocking means a confirmed delivery.** A notification goes out when a source confirms the delivery and that confirmation is published, even when the delivery date has passed. A scheduled window that the app counts as delivered sends nothing.
- **No backlog.** Signing in, installing, or turning a notification on never releases earlier events.
- **Thresholds fire on a crossing.** A threshold notification fires once when the score goes from below the threshold to at or above it, and can fire again after the score drops below and climbs back.
- **What triggers a check.** The server job runs whenever something a notification depends on changes: a research publish, a saved availability revision, or a date on which results change with no edit. Those dates are the first day of a Pacific month, the start or end of a dated override, and the end of a scheduled closure. Each run checks favorite thresholds and reopenings and wakes subscribed phones, and each phone checks its nearby notifications with its own position and weights.
- **Grouping.** One run that affects several spots produces one grouped notification.
- **Settings page.** The site and the apps each have a notification settings page.

## Location

- The phone uses the last position it saw while the app was open, and keeps it only on the phone.
- Proposed, awaiting the owner's word: the apps do not ask for background location, which would bring extra store review.
- AGENTS.md limits visitor location to browser memory for road estimates. This decision relaxes that rule for the apps: the last position is stored on the phone, for nearby notifications only. AGENTS.md carries the exception.

## Consequences

- The server wakes subscribed phones on each run, and each phone compares the change with its own position. The phone registers only a push address, so nearby notifications work without an account.
- Nearby notifications exist in the apps only. The site reads location only while its page is open, so it cannot decide one in the background.
- An iPhone can deliver nearby notifications late, because iOS limits background wake-ups.
- The good-spot notification uses the person's own weights, which is another reason it is decided on the phone.
- On the site, favorite notifications use browser push. On iPhone, browser push works only for a site added to the Home Screen.
- Notifications reflect when research is published, which can be days after a stocking truck's visit.
