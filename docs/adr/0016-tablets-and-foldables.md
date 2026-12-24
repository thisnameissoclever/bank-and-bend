---
title: Support tablets and the inside screens of foldable phones
type: reference
status: accepted
created: 2026-12-23
updated: 2026-12-23
sources:
  - code: mobile/src/responsive-layout.ts
  - code: mobile/src/use-responsive-layout.ts
verified_at: d4231aa
---

# Support tablets and the inside screens of foldable phones

The owner asked for tablet and unfolded phone support on December 23, 2026. Someone comparing spots can open a foldable phone for a wider view, turn a tablet, or put the app beside another window.

Choose the layout from the space the app can use and the current text size. A wide list can show two spots side by side. The search box can still use its own row if the controls need the space. Keep the selected spot, current tab, map position, and filter choices through a resize.

Check the [[Explore map]](0013-open-explore-on-the-map.md), [[details and filters]](0014-mobile-spot-details-and-filters.md), and [[Stocking]](0015-mobile-stocking.md) on narrow and wide windows. Include the transition between them, with a detail or filter open. Distinguish layout tests from checks on a device with a hinge.
