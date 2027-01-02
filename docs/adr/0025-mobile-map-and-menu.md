---
title: Show each fishing spot and collapse the mobile controls
type: reference
status: accepted
created: 2026-12-26
updated: 2026-12-27
sources:
  - code: mobile/src/ExploreHeader.tsx
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/map-layout.ts
  - code: mobile/src/marker-layout.ts
  - code: mobile/src/menu-layout.ts
verified_at: b390533
---

# Show each fishing spot and collapse the mobile controls

On December 26, 2026, the owner reported that a single marker near Klineline stood in for 56 spots and that the controls took up too much of the screen.

Give each filtered spot its own marker at every zoom level in Explore and Stocking, including when the app draws pins offline. A tap opens the spot preview. Keep the marker at its geographic position even when there is no room for its name.

An offline icon beside search indicates a lost connection. The menu and screen readers identify it as **Offline**.

The [connected map and list](0036-mobile-map-and-results.md) keep search, filters, and the view switch within reach. The menu holds Explore, Stocking, map style, Settings, and account access. Opening the menu must preserve the current map position, search, filters, and tab. Close it with the X, by tapping outside it, or with Android Back. The website has a separate map.

Use small score-colored dots where nearby badges would overlap. Add the score and stocking flag when there is room, then the spot name if it clears nearby markers and map controls. A spot near the edge keeps its marker even if the name would be cut off. [[0034-mobile-map-score-spacing]](0034-mobile-map-score-spacing.md) describes how anglers choose the spacing.

This replaces the group selection behavior in [[0016-mobile-stocking]](0016-mobile-stocking.md).
