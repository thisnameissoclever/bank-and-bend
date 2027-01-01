---
title: Publish research separately from the website
type: reference
status: accepted
created: 2026-12-30
updated: 2026-12-30
sources:
  - code: scripts/publish-research.ts
  - code: lib/research-snapshot.ts
  - code: db/005-research-catalog.sql
verified_at: 95140b3
---

# Publish research separately from the website

On December 30, 2026, the owner chose a checked [publication command](../UPDATE-PROTOCOL.md#publish-the-catalog) after each research merge. The updating agent publishes to Supabase and verifies the live revision. This saves website build minutes and keeps publishing credentials out of GitHub.

One revision contains all three research files and their date. Readers can use a consistent set even when another publication is in progress. The website, mobile downloads, and notification jobs share that source. Phones retain their last complete offline copy if a refresh fails.
