---
title: Each person sets private scoring weights, starting from the owner's values
type: reference
status: accepted
created: 2026-12-22
updated: 2026-12-22
verified_at: a8295d0
---

# Each person sets private scoring weights, starting from the owner's values

Until now the owner's account set one shared set of importance values for everyone. The owner decided on 2026-12-22 that each account holder sets private weights in a separate section of their settings page. His weights at the time of the change become the default for everyone else.

## Consequences

- The overall score is personal. Anything that compares an overall score with a threshold uses that person's weights.
- A person without an account sees scores from the default weights.
- [[SCORING]](../SCORING.md) and AGENTS.md describe the shared, owner-set values. Update both when this is built.
