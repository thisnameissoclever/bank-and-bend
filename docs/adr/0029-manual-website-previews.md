---
title: Website previews run on request
type: reference
status: accepted
created: 2026-12-30
updated: 2026-12-30
sources:
  - code: vercel.json
  - code: tests/ignore-website-build.test.mjs
verified_at: 53b1ca1
---

# Website previews run on request

On December 30, 2026, the owner chose to keep automatic production deployments from `main` and request previews individually. This saves build minutes on branch pushes that need no hosted preview.

Use the [website deployment procedure](../ARCHITECTURE.md#website-deployments) when a change needs a hosted preview.
