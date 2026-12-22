---
title: Each person sets private scoring weights, starting from the owner's values
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
sources:
  - code: lib/scoring-settings.ts
  - code: app/ScoringSettingsPanel.tsx
verified_at: a8295d0
---

# Each person sets private scoring weights, starting from the owner's values

Today the owner's account sets one shared set of importance values for everyone. The owner decided on 2026-12-22 that each account holder sets custom weights in a separate section of their settings page, and that his weights become the default for everyone else. He gave the instruction without stating a reason.

## Details

- The default weights are a copy of the owner's weights as they stand when this is built. From then on the owner's weights are his own custom weights, like anyone's.
- The overall score is personal. Anything that compares an overall score with a threshold uses that person's weights.
- A person without an account sees scores from the default weights.
- The downloadable research file, which the site serves at `/api/corpus` for the Research download and the research tools, carries an overall score for each spot. That score uses the default weights. The owner accepted this on 2026-12-22 and expects the file to see little use.
- The administrator can change the default weights later, in the admin panel (owner, 2026-12-22).

## Consequences

[[SCORING]](../SCORING.md) and [[ARCHITECTURE]](../ARCHITECTURE.md) describe the shared, owner-set values. Update both when this is built.
