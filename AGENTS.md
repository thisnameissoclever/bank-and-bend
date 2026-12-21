# Bank & Bend maintenance

Read docs/METHODOLOGY.md and docs/UPDATE-PROTOCOL.md before editing research and docs/ARCHITECTURE.md before changing storage or authentication. docs/METHODOLOGY.md gives the steps for each kind of research update and links to the source, data, and scoring references. docs/index.md lists every page, and docs/CLAUDE.md explains how to keep the pages current. Follow any newer owner instructions. Preserve stable location IDs, journals, favorites, filter preferences, custom weights, availability revisions, and source dates.

Use concise, direct prose. Avoid em dashes, canned contrast phrases, filler, and explanations that crowd the interface. Never tell people what they can already see, such as saying inside an open panel that it is open. Check every sentence of a message on its own, and delete any that neither adds a fact nor helps the reader act. Apply the owner's latest supplied writing-style.md when it is available privately. Never commit private writing samples, owner names, a home origin, account IDs, credentials, or migration exports.

Dark mode is the initial appearance on desktop and mobile. Keep score colors and contrast readable. Filters match OR within a category and AND across categories. Score filters precede category checkboxes. The list and map must use the same filtered data.

Current-season prospects is the only fishing-opportunity score. Species and travel are filters, not scores. Privacy primarily measures how likely an angler is to be seen at the specified fishing position. Room to fish is secondary. Noise has no score. Preserve separate physical-space limits used by the overall-fit caps. Null scores are excluded from the weighted denominator. The app calculates current-season prospects from the monthly profile, a dated override, and catch-and-release advice; it ignores the stored scores.seasonalProspects while a monthly profile exists, so keep that stored value null. Custom importance values are independent 0-100 inputs.

Every access requires visual inspection, a supported shore-entry or fishing pin, and legal parking coordinates wherever attainable. Missing pins require specific visible explanations and further research. Never substitute a waterbody center for a standing position. An inactive location needs a concrete reason describing the obstacle. Make a location inactive for a closed harvest season only when no accepted species at that bank can legally be kept; when at least one can, keep it active and lower that month's prospects. A stocking change alone never changes availability.

When reporting possible omissions, cite what establishes the named place, permission to fish from its bank, and the route an angler can use. State which facts still need evidence. Count search leads separately from confirmed fishing accesses. An unnamed property inferred from an inventory total is a question about coverage and supplies no individual location to count.

Map a distinct, in-scope shore fishery at its documented general area when its exact parking or fishing position is unknown. Decide map inclusion, current availability, and each directions button separately. Keep a listing inactive if permission, the walk, or usable footing still needs confirmation. When leaving a named lead off the map, explain what is missing for identifying a distinct eligible fishery.

Use current visitor location only in browser memory for road estimates. No location means unknown drive time. Never restore a private home origin. GPS fixes and movement history must not enter the database or exports. Device-local viewport, panel sizes, detail style and open detail survive refresh. Explicit shared links take precedence.

When a visitor has shared their location, use straight-line distance to filter and sort each spot until its road time is available. Calculate road times for the selected spot and the first results in Explore or Stocking before working through the rest of the catalog. Apply each road estimate as it arrives. Keep straight-line miles labeled separately from road times in both Explore and Stocking.

Public research is stored in data/spots.json and related audit files. Private records live in PostgreSQL. Source files must already be anonymized before committing; runtime redaction is an extra precaution. Old explanations are judgments to reconsider, not independent evidence.

Check the project’s T3 Code connector before requesting credentials. Verify access on each linked machine with this repository by running a scoped read from a fresh session. If sign-in is missing, use the connector’s login flow. Keep credentials on the machine that owns them.

Authorized operators apply checked-in availability proposals through the project connector or the trusted deployment shell as described in docs/UPDATE-PROTOCOL.md. Reconcile revision conflicts and verify each saved revision and the live directions. Use the proposal file to record research and intended changes. Verify what took effect in the database and on the live map.

Required review question for shared updates: Which project connection did the operator verify, and do the saved revisions, audit records, and live directions match the proposal?

Bank & Bend research requires a T1 or T2 model for exploration, investigation, source analysis, judgments, and all human-readable prose, including reviews and notes. T3 and T4 models may carry out precisely specified mechanical work with no authorship, such as comparing two supplied ID lists or validating JSON against an existing schema. This rule applies to research workers and reviewers.

Run the model, seasonal, privacy and storage tests, typecheck, and production build locally after relevant changes, then end the commit subject with [skip ci] so the hosted run of the same checks is skipped. Verify desktop and mobile interaction for UI changes. Confirm the saved Vercel deployment and reread changed research before reporting an update as live. Never claim research, authentication, data migration, or a deployment succeeded without checking its result.
