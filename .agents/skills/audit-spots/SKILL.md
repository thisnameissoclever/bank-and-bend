---
name: audit-spots
description: Audit all details of existing Bank & Bend locations, including pins, routes, scores, rules, advisories and effective availability.
---

# TW Audit Fishing Access

Use `$audit-spots` to review existing access records.

During a full update, return evidence, proposed research edits, and any revision-checked availability proposals to the coordinator. The coordinator owns publication, deployment verification, and shared availability writes. Follow the publication and write steps below when running this skill on its own.

Use T1 or T2 for research exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. Assign T3 or T4 only precisely specified mechanical work with no authorship.

Read AGENTS.md and docs/{METHODOLOGY,MIGRATION-STATUS,UPDATE-PROTOCOL,ACCESS,IMAGERY,SCORING}.md. The [methodology](../../../docs/METHODOLOGY.md#active-inactive-and-temporarily-closed) defines active and inactive spots and gives the [reactivation](../../../docs/METHODOLOGY.md#check-inactive-spots-for-reactivation) and [deactivation](../../../docs/METHODOLOGY.md#check-active-spots-for-deactivation) steps. Use [Sources](../../../docs/SOURCES.md) for what each source establishes and [Spot records and research files](../../../docs/DATA-MODEL.md) for field rules. Start from current main, production /api/corpus and /api/availability. Build a checklist keyed by every stable ID, including inactive and paid properties. Resume from a checkpoint, starting with outstanding IDs. A successful URL fetch alone does not complete a review.

1. Check the manager, hours, fees, season, gate, visitors allowed, parking and continuous legal walk. Inspect aerials, parcel/access maps and ground photos. Verify parking and dry casting positions separately, walking time, steep banks, vegetation, logs, private boundaries and launch interference. Check the general-area map and each supported coordinate destination. Confirm that closure or missing evidence disables directions where the access rules require it. Record imagery date if known and explain missing pins.
2. Verify species, methods, retention, emergency changes, water type, current at the bank, seasonal water levels and consumption or bloom advisories. Use docs/research/2026-10-27-advisories.md for monitoring queries. Separate sample, posting and retrieval dates. Follow up missing data through another useful source. A swim advisory can have different consequences from a fishing closure.
3. Reconsider every current score using lib/score-definitions.ts. Judge visibility from paths and opposite banks, usable shoreline, casting clearance, access effort, water control, scenery, seasonal keeper prospects and confidence. Inspect both physical and privacy limits. Preserve firsthand observations, nulls when warranted and current user weights. Use the stocking and prospects skills for those fields. Verify routing estimates to parking, never publish a home location.
4. When an obstacle blocks access, explain its practical effect. Reopen only on dated evidence resolving the obstacle. Preserve future closures and clear obsolete `inactiveFrom` dates on reopening. Use the [availability proposal procedure](../../../docs/UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal) for authorized operator writes. Reconcile conflicts and reread each accepted revision. When a write is blocked or unauthorized, save the expected revision, proposed status, dates, reason, and source URLs, and report that the proposal is pending.
5. Check duplicate IDs, aliases, shared-water consistency, source links and review dates. Preserve journals, filters, reviews, sharing and schedules. Account for each ID as verified, corrected or incomplete with its exact blocker. Publish tested public research per protocol; verify changed public records.

At every launch or launch-adjacent park, apply the boat-launch checklist in docs/ACCESS.md. Check for omitted fishing banks on both sides, even when one shore already has a record. Add distinct verified approaches and record the outcome of the others.

For a fixed-date closure, follow the [published-date and shared-pause procedure](../../../docs/ACCESS.md#application-behavior). Verify the first closed day, the last closed day, and the following day in Pacific time. Recheck the current manager notice annually for recurring closures and extend or correct the upcoming dated records. For North Netul Landing, recheck the National Park Service compendium before November.
