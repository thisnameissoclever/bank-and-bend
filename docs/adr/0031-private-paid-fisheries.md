---
title: List private paid fisheries in Explore
type: reference
status: accepted
created: 2027-01-01
updated: 2027-01-01
sources:
  - code: lib/model.ts
  - code: lib/stocking-view.ts
  - code: scripts/check-review-backlog.ts
verified_at: 3fb95dc
---

# List private paid fisheries in Explore

On January 1, 2027, the owner chose to list private paid fisheries in Explore, including Oregon Fishing Club waters and Indian Springs Trout Farm. The weekly public stocking review had treated member-only schedules and the farm's private deliveries as research obligations. Anglers need the fee, access terms, and fishing conditions to plan a visit.

Set `paidFishing.privateWater: true` when evidence shows a private operator manages the fishery as a paid service. Use the same classification for a licensed pay-by-catch business such as Zeek Creek while current access is unconfirmed. List these fisheries on the web and in the apps under Explore's existing paid fishing filter. Guests can view the listings without a Bank & Bend account. State any membership requirement for entry and omit private gate codes.

Omit the `stocking` object and the associated public stocking claims and review dates. Check publicly available operator information during access, fee, safety, and seasonal reviews. Keep operator information with the paid fishing evidence and preserve historical facts in research logs. Use public sources for these reviews without requiring a club login.

When documenting a dock fee, day pass, or required lodging, confirm who manages the fishery before setting the private-water flag. Keep the full agency stocking review for public waters, including inactive banks and waters with both free and paid access. Turner Lake's public bank and the Oregon Fishing Club's Turner Lake are on different waters. Match agency events to the public lake.

See the [paid fishing and stocking fields](../DATA-MODEL.md#spot-fields) and the [stocking maintenance guide](../STOCKING.md).
