---
title: Research updates
type: guide
created: 2026-11-02
updated: 2026-12-21
sources:
  - code: scripts/apply-availability.mjs
  - code: scripts/availability-maintenance.ts
  - code: app/api/availability
  - code: lib/score-definitions.ts
verified_at: 698e6cb
---

# Research updates

[Research methodology](METHODOLOGY.md) is the step-by-step playbook for each kind of update. This document covers what every update must preserve and how to publish it.

The public corpus lives in `data/spots.json`; related coverage and access audits live alongside it. Keep location IDs stable. Record source URLs, sample dates, retrieval dates, visual inspection methods, limitations and concise rating reasons. Do not place journals, home locations or identities in public research.

1. Read current research and shared availability revisions. Preserve personal data and custom scoring weights.
2. Check land-manager access notices, legal parking, the continuous parking-to-bank route, seasonal and emergency fishing rules, and relevant water advisories. Visually inspect imagery and ground photographs where available. A launch marker does not establish fishable bank access.
3. Consider at least one useful source beyond the previous list. Record what it contributes, including an unsuccessful search when relevant.
4. Reconsider previous rating reasons as judgments. Missing reports do not mean poor fishing. Keep confidence separate from suitability, and use null when there is no evidence for a rating.
5. Current-season prospects combine present fishing opportunity and useful keeper size. Monthly profiles follow Pacific dates automatically. A recent override requires score or explicit null, from, through, checkedAt, sourceIds and a concise reason. Do not extend an expired report without new evidence.
6. Distinguish scheduled stocking from confirmed delivery. Update every access on the same lake, pond or reservoir and retain the historical records. Follow docs/STOCKING.md.
7. Treat water quality separately from access. Missing testing is not an active advisory. An authority reporting no advisory differs from finding no advisory in searched notices. An expired notice alone does not establish clearance. Follow the dated advisory research for underlying monitoring queries when map interfaces fail.
8. Reopen an inactive access only when dated evidence supports usable legal bank access and addresses the original obstacle. Clear obsolete inactiveFrom dates, preserve applicable future closures, and give the next review a sensible date. Otherwise state the exact obstacle. Shared writes require the current expected revision and readback verification. Reconcile newer data after a conflict.
9. Update only checked dates for claims actually rechecked. Append concise source and reasoning notes; preserve historical facts and anonymous firsthand observations.
10. Set `CORPUS_DATE` in `lib/corpus-date.ts` to the research date. Run `pnpm test`, `pnpm typecheck`, and `pnpm build`, and work through the [checks before opening a pull request](METHODOLOGY.md#checks-before-opening-a-pull-request). Review the changed data, commit to the existing repository with `[skip ci]` at the end of the subject once the local checks pass, and verify Vercel's saved deployment. Reread changed research from the deployed corpus before reporting it live.

Score definitions and anchors are in lib/score-definitions.ts and docs/SCORING.md. Availability is independent of a suitability score. Privacy concerns observer sightlines and likely traffic at the specific fishing position, with physical spacing secondary. Never use traffic noise as a personal-space penalty.

Check boat launches and nearby banks when reviewing coverage. Evaluate separate access points individually. A public park address is insufficient when its shore is inaccessible. Give each missing pin and inactive record a specific, grammatical explanation.

Keep weekly research schedules pointed at the authoritative deployment and use the operator procedure below for authorized shared writes. Change scheduled destinations only after the migration is verified. Report source-access failures precisely and leave unsupported changes unapplied.

## Apply a shared availability proposal

Each spot's `availability` in `data/spots.json` applies only while no shared record has been saved for that spot. Once a shared record exists, it replaces the file's record on the live site until another shared write changes it. A status change for such a spot therefore needs both the corrected file record and a shared write. A spot with no saved record (revision `0`) changes when the corpus is deployed. The access audit and `scheduledClosures` in the file apply in both cases. [Active, inactive, and temporarily closed](METHODOLOGY.md#active-inactive-and-temporarily-closed) gives the full order.

1. Read `/api/availability` for each affected spot's current revision. Use `0` for a spot with no override. Commit the reviewed `data/availability-proposals-YYYY-MM-DD.json` file with each spot's exact ID, expected revision, reason, dates, and sources. Publish any prerequisite corpus correction before restoring an access. For a pause before a dated closure reaches the live corpus, follow the [closure procedure](ACCESS.md#application-behavior).
2. Check the Bank & Bend Supabase connector in T3 Code first. Verify the project and read the affected rows. Use the reviewed commit and its locked dependencies for either procedure below.

   **Project connector.** For existing overrides, use `execute_sql` to select `spot_id, revision, payload` from `public.availability_overrides` for the proposed IDs. Save the result array in a private JSON file outside the checkout. Keep `payload` as JSON text. Run the following from the clean repository root with Node 22. Replace the date and snapshot path. The example prints the dry run and the validated records.

   ```sh
   node --experimental-strip-types --input-type=module -e '
   import { readFileSync } from "node:fs"
   import { validateAvailabilityProposal, processAvailabilityProposal } from "./scripts/availability-maintenance.ts"
   const read = path => JSON.parse(readFileSync(path, "utf8"))
   const records = validateAvailabilityProposal(read(process.argv[1]), read("data/spots.json"))
   const rows = read(process.argv[2])
   const lookup = async (_, [id]) => {
     const found = rows.filter(row => row.spot_id === id)
     if (found.length !== 1) throw Error("Check the snapshot for " + id)
     return found
   }
   const preview = await processAvailabilityProposal(lookup, records, false)
   console.log(JSON.stringify({preview, records}))
   ' data/availability-proposals-YYYY-MM-DD.json /private/path/rows.json
   ```

   Review the preview. Use one `execute_sql` call with a PostgreSQL `DO` block for the entire batch. Pass the validated records and original snapshot as data. Lock existing rows in ID order with `FOR UPDATE`. Compare each locked revision and the exact stored payload text with its snapshot. If either changed, roll back and repeat the dry run on fresh rows. Use the preview’s structural JSON comparison to skip identical records. Write only rows marked `would-write`, using the update, audit insert, and readback in `writeAvailability`. Keep payloads as text throughout SQL processing so escaped nulls survive. Use the trusted shell if the connector cannot preserve the text exactly. Use the same maintenance actor, timestamp, and unique change ID for each update and its audit entry. Raise an exception on any mismatch so the whole batch rolls back. Continue at step 5. Use the command line procedure for new rows or when the connector cannot perform the transaction.

   For the command line option, open the trusted deployment operator shell or task. Check out the reviewed commit and install the locked dependencies. Use the existing secret configuration for the target database to supply `SUPABASE_DATABASE_URL` to the process. The command uses a verified TLS connection and records the operator maintenance actor. Browser sign-in is unnecessary.
3. For the command line option, dry-run the named proposal, then explicitly apply it after checking the current revisions in the output. Substitute the reviewed file's date in both commands.

   ```sh
   node --experimental-strip-types scripts/apply-availability.mjs data/availability-proposals-YYYY-MM-DD.json
   node --experimental-strip-types scripts/apply-availability.mjs data/availability-proposals-YYYY-MM-DD.json --apply
   ```

4. The command reads the proposal and access evidence from the current commit. It checks per-spot revisions against the database and commits all changes and their audit records together. An identical stored payload keeps its existing revision and audit history. A different payload at an unexpected revision rolls back the batch. Read the affected record, reconcile the proposal, and commit the correction before retrying. The proposal's `baseGlobalRevision` is a research reference.
5. After commit, read the saved revisions from the database. A PostgreSQL `DO` block returns no rows. Use a separate connector query or the trusted shell to read every affected row from `public.availability_overrides` with a `LEFT JOIN` to `public.availability_audit` on `spot_id`, `revision`, and `change_id` for the affected IDs. For each write, require a matching audit row, compare both payloads to the validated record, and check the actor and timestamp. For an identical record, verify the unchanged revision and payload even if no audit row exists. Record the saved revisions and verify them through `/api/availability`. Check effective availability, the closure reason, and directions on the deployed map. Report corpus publication and persisted availability separately. The proposal file and dry-run output record intent. The database readback establishes what was saved, and the deployed map establishes what visitors see.
