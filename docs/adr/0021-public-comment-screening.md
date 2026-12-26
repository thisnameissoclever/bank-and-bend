---
title: Screen public comments before publication
type: reference
status: accepted
created: 2026-12-24
updated: 2026-12-25
sources:
  - code: lib/comment-screening.ts
verified_at: 184b51f
---

# Screen public comments before publication

On 2026-12-25, the owner switched public comment and photo screening from OpenAI to OpenRouter zero-cost multimodal `:free` models (`google/gemma-4-31b-it:free` with `openrouter/free` fallback) using the vaulted `OPENROUTER_API_KEY`. The earlier OpenAI moderation endpoint charges $0 per call, yet `platform.openai.com` requires a $5 minimum prepaid credit deposit on a $0-balance organization. The check applies to photo-only comments as well as comments with text.

`lib/comment-screening.ts` refuses any model ID other than `openrouter/free` or IDs ending in `:free` before sending a network request, preventing accidental paid charges. Hold the entire comment and its photos for owner review if screening flags any part or if all free routes fail, including during an outage or rate limit. Never retry a flagged result on a fallback model. Keep private comments and their photos out of OpenRouter screening and the owner's review queue. Only their authors can read them.
