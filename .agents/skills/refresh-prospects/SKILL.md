---
name: refresh-prospects
description: Reassess current-season keeper prospects and monthly profiles for every existing Bank & Bend fishing access.
---

# TW Refresh Fishing Prospects

Use `$refresh-prospects` to review current and monthly keeper prospects.

During a full update, return evidence, proposed research edits, and any revision-checked availability proposals to the coordinator. The coordinator owns publication, deployment verification, and shared availability writes. When running this skill on its own, follow the publication and write steps below. Start with every due or undated record that the [review backlog check](../../../docs/UPDATE-PROTOCOL.md#review-backlog-check) lists with `--kinds waterQuality`, if any exist, then continue through every remaining spot so the run sweeps the full catalog in scope. When the run writes an availability proposal, add `proposals` to the kinds. Report the run finished only when the same check exits 0 after publication.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Read docs/SCORING.md and docs/UPDATE-PROTOCOL.md. The app calculates the current-season score from `seasonality.monthlyScores`, `seasonalOverride`, and catch-and-release advice, as [the calculation](../../../docs/SCORING.md#current-season-prospects-calculation) describes. It ignores the stored `scores.seasonalProspects`, which stays `null`. [Sources](../../../docs/SOURCES.md#catch-evidence) says what each kind of catch evidence can establish. Enumerate every spot ID including null ratings and inactive locations. Check expiring overrides first. Run `python3 scripts/research-sources.py prospects --state OR` and repeat for WA to list existing profile, override, stocking, and catch-and-release advisory links. For a spot's wider evidence, use `all --spot ID`. On Windows, use the Python launcher `py -3` if `python3` is unavailable.

Start with [WDFW Southwest bank and boat creel reports](https://wdfw.wa.gov/fishing/reports/creel/southwest), [WDFW stocking](https://wdfw.wa.gov/fishing/reports/stocking/trout-plants), [WA emergency rules](https://wdfw.wa.gov/fishing/regulations/emergency-rules), [ODFW regional reports](https://myodfw.com/recreation-report), [ODFW rule updates](https://myodfw.com/articles/regulation-updates), and [ODFW stocking](https://myodfw.com/fishing/species/trout/stocking-schedule). Follow saved hatchery, fishway, dam count and local angler sources. Check warmwater species separately using agency species guidance, seasonal patterns and dated catches. A salmon survey cannot measure perch catches.

Group evidence by water, reach, species and date; apply judgments at the bank. Compare kept fish per surveyed bank angler with counts, dates and sample size. Separate releases, boats and jacks. Passage counts show fish movement; they cannot establish bites. Weigh legal retention, useful size, methods, historical seasonality and firsthand experience. Separate research confidence from suitability. Missing evidence can warrant null. Track access separately.

Use monthlyScores for typical seasonal patterns. A recent seasonalOverride needs score or explicit null, from, through, checkedAt, sourceIds, and reason. Choose a short evidence-based window on Pacific dates. Let stale overrides expire. Preserve the old evidence; never roll an expiry forward without fresh support. Record reviewed-unchanged, changed, and unresolved IDs so every location is accounted for. A profile whose sources you swept and found nothing new is reviewed unchanged: set its `seasonality.reviewedAt` to the run date. Publish and verify following the update protocol.

Record explicit catch-and-release meal advice from an issuing authority as `waterQuality.mealAdvice: catch-and-release` with active status, the checked date, and source references. At the scheduled review, open the issuing authority's advisory and check whether the advice is still in effect. A review reminder leaves the advice in effect. Mark any retained short override based solely on that advice with `mealAdviceOnly: true`. When the authority lifts or replaces the advice, update the water quality record so ordinary score rules apply. Keep the evidence in the research history.
