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
| New spot nearby | Off | Its own distance | Phone | No |
| Good spot nearby: a spot's overall score reaches a threshold | Off | Distance, default 20 miles; threshold, default 8 | Phone | No |
| Favorite notifications (group toggle) | On | | Server | Yes |
| Favorite stocked | On | | Server | Yes |
| Favorite's current-season prospects reach a threshold | On | Threshold, default 8 | Server | Yes |
| Favorite reopens (inactive to active) | On | | Server | Yes |
| Favorite advisory (water quality or high water) | On | | Server | Yes |

## Rules

- **One notification per event.** When a favorite is stocked and also falls inside the stocking distance, the person gets the favorite notification only. The interface never explains this.
- **Stocking means a confirmed delivery.** A notification goes out when a source confirms the delivery and that confirmation is published, even when the delivery date has passed. A scheduled window that the app counts as delivered sends nothing.
- **No backlog.** Signing in, installing, or turning a notification on never releases earlier events.
- **Thresholds fire on a crossing.** A threshold notification fires once when the score goes from below the threshold to at or above it, and can fire again after the score drops below and climbs back.
- **Grouping.** One research publish that affects several spots produces one grouped notification.
- **Settings page.** The site and the apps each have a notification settings page.

## Consequences

- The server tells subscribed phones that research changed, and each phone compares the change with its own location. The phone registers only a push address, so nearby notifications work without an account.
- Nearby notifications exist in the apps only. The site has no location to decide with.
- An iPhone can deliver nearby notifications late, because iOS limits background wake-ups.
- The good-spot notification uses the person's own weights, which is another reason it is decided on the phone.
- On the site, favorite notifications use browser push. On iPhone, browser push works only for a site added to the Home Screen.
- Notifications reflect when research is published, which can be days after a stocking truck's visit.
