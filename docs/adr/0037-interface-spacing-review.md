---
title: Review alignment, visual balance, and wasted space
type: reference
status: accepted
created: 2027-01-01
updated: 2027-01-01
verified_at: 89781ce
---

# Review alignment, visual balance, and wasted space

On January 1, 2027, the owner rejected the excess space below **Show on map** in the Explore and Stocking mockup and asked for a specific spacing check in interface reviews.

The coordinator and both interface reviewers perform three separate checks on the rendered web or native screens in every reviewed state, theme, viewport, display density, and text size.

1. **Alignment.** Compare text baselines and shared edges across related rows and controls. Measure between visible content and its surrounding dividers or container edges.
2. **Symmetry and visual balance.** For a centered action, treat the visible label and icon as one unit. Compare the gaps above and below it and on its left and right. Allow for the shape of the letters and icons. Keep intentional asymmetry when it helps people see which items belong together, find the primary action, or read the content.
3. **Wasted space.** Inspect the largest gaps even when both sides match. For **Show on map**, compare the gap from the divider above the action to its visible content with the gap from that content to the card's inner bottom edge. Trace excess space through padding on the control and its container, minimum heights, nested margins, and flexible rows that reserve space when empty. Remove redundant space while preserving the tappable area and text size.

Measure the last action against the surrounding edges even when its tap target is centered. For web pages and HTML mockups, use rendered text and icon bounds and confirm the result in the screenshot. For native screens, measure the visible gaps in the screenshot at its original scale.

Each reviewer and the coordinator record the screen state, control, opposing gap measurements with units, and the largest questionable gap. Explain any imbalance or large gap kept on purpose. If no gap needs a fix, give the measurements for the most uneven pair checked. After a fix, render the affected states again, repeat the independent checks, and record the new measurements before showing the result.
