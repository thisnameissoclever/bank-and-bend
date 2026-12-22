---
title: Favorite notifications come from the server, and nearby notifications are decided on the phone
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
sources:
  - code: app/useTravel.ts
  - code: lib/location-watch.ts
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
| Favorite advisory (a water-quality advisory or a high-water reading) | On | | Server | Yes |

The owner set these values, with two exceptions that are proposals awaiting his word: the good-spot notification starting off, and the 25-mile default for a new spot.

## Rules

- **One notification per event.** When a favorite is stocked and also falls inside the stocking distance, and the favorite-stocked notification is on, the person gets the favorite notification only. The interface never explains this.
- **Stocking means a confirmed delivery.** A notification goes out when a source confirms the delivery and that confirmation is published, even when the delivery date has passed. A scheduled window that the app counts as delivered sends no stocking notification.
- **No backlog.** Signing in, installing, or turning a notification on never releases earlier events.
- **Thresholds fire on a crossing.** A threshold notification fires once when the score goes from below the threshold to at or above it, and can fire again after the score drops below and climbs back.
- **What triggers a check.** A notification reports a change in what the app would show, whether an edit or the passing of a date caused it. The server job runs after every research publish and every saved availability revision, and at least once each Pacific day. Each run compares current results with those of the previous run, sends the favorite notifications that follow, and wakes subscribed phones. Each phone then checks its nearby notifications with its own position.
- **A person's own changes.** Proposed, awaiting the owner's word: a person's own change to weights, a threshold, or a distance sends nothing, and neither does moving to a new place.
- **High water.** The app shows water-quality advisories today. The water-level check runs only as a research script, and the app does not show its results. Undecided: which change in those results counts as a high-water reading. Until the owner says, the advisory notification covers water-quality advisories only.
- **Grouping.** One run that affects several spots produces one grouped notification.
- **Settings page.** The site and the apps each have a notification settings page.

## Location

- The phone uses the last position it saw while the app was open, and keeps it only on the phone.
- Proposed, awaiting the owner's word: the apps do not ask for background location, which would bring extra store review.
- AGENTS.md limits visitor location to browser memory for road estimates. This decision relaxes that limit for the apps: the last position is stored on the phone, for nearby notifications only. AGENTS.md carries the exception. [[ARCHITECTURE]](../ARCHITECTURE.md) says positions stay in memory; update it when this is built.

## Consequences

- The phone registers only a push address, so nearby notifications work without an account.
- Nearby notifications exist in the apps only. The site reads location only while its page is open, so it cannot decide one in the background.
- An iPhone can deliver nearby notifications late, because iOS limits background wake-ups.
- The good-spot notification depends on each person's weights ([[0008-personal-scoring-weights]](0008-personal-scoring-weights.md)), another reason it is decided on the phone.
- On the site, favorite notifications use browser push. On iPhone, browser push works only for a site added to the Home Screen.
- Notifications reflect when research is published, which can be days after a stocking truck's visit.
