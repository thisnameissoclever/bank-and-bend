---
title: Date water advisory warnings
type: reference
status: accepted
created: 2027-01-01
updated: 2027-01-01
sources:
  - code: lib/model.ts
  - code: lib/seasonality.ts
  - code: lib/notification-snapshot.ts
  - code: app/WaterQualityDetails.tsx
  - code: mobile/src/SpotOverview.tsx
  - code: mobile/src/spot-presentation.ts
verified_at: 3fb95dc
---

# Date water advisory warnings

On January 1, 2027, the owner asked to remove fish consumption limits from spot card warnings and to stop showing active water advisory warnings after their published or reasonably estimated end. Reserve card warnings for current water hazards. Keep meal limits and general guidance in the spot details. When a review includes both meal guidance and a water hazard, the hazard can still warn on the card.

Use a dated [water-quality record](../DATA-MODEL.md#water-quality) so a hazard warning can display through its last Pacific calendar day. After that day, keep dated evidence in the details as history. Explain an estimate as an expected end. Keep access and fishing rules separate from the display date.

In the Android and iPhone spot details, show the applicable **Through** or **Expected through** date directly below the warning label in **Water quality**, before the summary and any meal guidance it contains.

For keeper prospects, honor a published last day for a fish-consumption advisory. For another advisory kind, the date ends catch-and-release advice only when the issuing authority specifies that the date also applies to that advice. Estimates leave the meal advice in effect. See [how the score applies the advice](../SCORING.md#current-season-prospects-calculation).

Use [the advisory review procedure](../METHODOLOGY.md#review-water-advisories) to choose and update an end date. Keep review reminders and notification identity separate from the display date.
