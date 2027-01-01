---
title: Research updates
type: guide
created: 2026-11-02
updated: 2027-01-01
sources:
  - code: scripts/apply-availability.mjs
  - code: scripts/publish-research.ts
  - code: scripts/availability-maintenance.ts
  - code: scripts/check-review-backlog.ts
  - code: app/api/availability
  - code: lib/score-definitions.ts
verified_at: c5b0006
---

# Research updates

[Research methodology](METHODOLOGY.md) is the step-by-step playbook for each kind of update. This document covers what every update must preserve and how to publish it.

The public corpus lives in `data/spots.json`; related coverage and access audits live alongside it. Keep location IDs stable. Record source URLs, sample dates, retrieval dates, visual inspection methods, limitations and concise rating reasons. Do not place journals, home locations or identities in public research.

1. Run the [review backlog check](#review-backlog-check). Start with every due or undated record and every open availability proposal it lists, if any exist, then continue through every remaining record in scope so the run sweeps the full catalog. Read current research and shared availability revisions. Preserve personal data and custom scoring weights.
2. Sweep the sources that would report a change at each spot: land-manager access and closure notices, seasonal and emergency fishing rules, and relevant water advisories. Re-verify legal parking, the continuous parking-to-bank route, and the bank, and inspect imagery and ground photographs, when the [freshness rules](DATA-MODEL.md#sources-dates-and-freshness) call for it. A launch marker does not establish fishable bank access.
3. Consider at least one useful source beyond the previous list. Record what it contributes, including an unsuccessful search when relevant.
4. Reconsider previous rating reasons as judgments. Missing reports do not mean poor fishing. Keep confidence separate from suitability, and use null when there is no evidence for a rating.
5. Current-season prospects combine present fishing opportunity and useful keeper size. Monthly profiles follow Pacific dates automatically. A recent override requires score or explicit null, from, through, checkedAt, sourceIds and a concise reason. Do not extend an expired report without new evidence.
6. Distinguish scheduled stocking from confirmed delivery. Update every access to each water in the [stocking review](STOCKING.md) and retain the historical records. Continue access, fee, safety, and seasonal reviews for [private paid fisheries](adr/0031-private-paid-fisheries.md).
7. Follow the [water advisory review procedure](METHODOLOGY.md#review-water-advisories) for published or reasonably estimated display end dates and independent review reminders. Keep water quality and access separate. Missing testing is not an active advisory. Distinguish an authority reporting no advisory from a search that found none.
8. Reopen an inactive access when dated evidence supports usable legal bank access and addresses the original obstacle. For every deactivation, `reactivateAt` date, and closure schedule, start from its `internalNote` to check whether the closure still applies and remains accurate ([ADR 0028](adr/0028-timed-and-recurring-spot-deactivations.md)). Keep daily park hours such as dusk closures out of deactivation schedules. For a hold based on water levels alone, use earlier verified access evidence and check current rules and manager notices for any confirmed barrier. See [the high-water decision](adr/0012-no-automated-high-water-gate.md). Clear obsolete `inactiveFrom` and `reactivateAt` values, preserve applicable future or recurring closures, update `internalNote` on every remaining or new deactivation and schedule, and give the next review a sensible date. If an obstacle remains, state what it blocks and cite the evidence. Shared writes require the current expected revision and readback verification. Reconcile newer data after a conflict.
9. Save new dates on every record whose sources this run swept, as the [freshness rules](DATA-MODEL.md#sources-dates-and-freshness) describe: in `data/spots.json`, and also in this run's proposal when the spot has a saved shared record. Append concise source and reasoning notes; preserve historical facts and anonymous firsthand observations.
10. Set `CORPUS_DATE` in `lib/corpus-date.ts` to the research date. Run `pnpm test`, `pnpm typecheck`, and `pnpm build`, and work through the [checks before opening a pull request](METHODOLOGY.md#checks-before-opening-a-pull-request). Review the changed data, commit to the existing repository with `[skip ci]` at the end of the subject once the local checks pass, then [publish the catalog](#publish-the-catalog) after merge. If the same update changes the website, confirm the new Vercel deployment before live verification.
11. Apply this run's availability proposal, resolve each open earlier proposal as the [review backlog check](#review-backlog-check) describes, and run the check again. After research publication or availability application changes live spot data, run `npm run notifications:run` against the target database (or call `POST /api/notifications/run` with `CRON_SECRET`) so favorite notifications and silent phone catalog wakes fire for the published update. The update is finished only when the check exits 0. Otherwise report the update as unfinished and give each remaining item with its exact blocker.

Score definitions and anchors are in lib/score-definitions.ts and docs/SCORING.md. Availability is independent of a suitability score. Privacy concerns observer sightlines and likely traffic at the specific fishing position, with physical spacing secondary. Never use traffic noise as a personal-space penalty.

Check boat launches and nearby banks when reviewing coverage. Evaluate separate access points individually. A public park address is insufficient when its shore is inaccessible. Give each missing pin and inactive record a specific, grammatical explanation.

Keep weekly research schedules pointed at the authoritative deployment and use the operator procedure below for authorized shared writes. Change scheduled destinations only after the migration is verified. Report source-access failures precisely and leave unsupported changes unapplied.

## Publish the catalog

The updating agent owns publication and live verification. A research merge alone leaves the previous catalog online. Use a trusted checkout with the project credentials described in [credential storage](adr/0022-credential-storage.md). Keep the secret key in the operator environment.

1. Fetch `origin/main` and check out the merged revision. Run `node --experimental-strip-types scripts/publish-research.ts`. Match the source commit, spot count, and digest to the intended update. The command reads the committed spot file, both audits, and the research date from main and checks that the mobile catalog reassembles.
2. Run `node --experimental-strip-types scripts/publish-research.ts --apply` with `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_PROJECT_REF`, and `SUPABASE_SECRET_KEY` configured for the same project. It checks the existing revision before saving and reads back the result. An identical catalog keeps its revision.
3. Run `node --experimental-strip-types scripts/publish-research.ts --verify` to compare the live research export and mobile list with main. Confirm the revision matches the saved result. Reread the changed records, check directions, and continue with availability proposals, notifications, and the backlog check in step 11.

If main advances or another publisher wins, fetch and check the latest merge before repeating the procedure. After an uncertain write, read back the saved revision and digest before retrying. For a rollback, restore the last valid research through a reviewed commit on main and publish it as a new revision. Leave shared availability revisions and private records intact.

## Review backlog check

```sh
node --experimental-strip-types scripts/check-review-backlog.ts
```

The check reads production `/api/corpus` and `/api/availability` and the proposal files in `data/`. It lists:

- every availability, stocking, and water-quality record whose `nextReviewAt` is today or earlier in Pacific time, or that has no `nextReviewAt`. A saved shared record supplies the availability date. For a spot without one, the published corpus supplies it, and during a current scheduled closure the checked-in file record supplies it. The published `stocking` object supplies the stocking date. [Private paid fisheries](adr/0031-private-paid-fisheries.md) omit that object. A `waterQuality` record checked 14 or more days ago is also listed, from the first day the advisory panel shows "Review is over 14 days old".
- every active spot whose `currentStatus.checkedAt` is 14 or more days old, from the first day the detail panel can mark it as an old check.
- every proposal record the live site does not hold. A record counts as applied when the governing live record matches it. A later check replaces it when the governing live record has a later `checkedAt`, from a shared write or, for a spot without a shared record, from the published corpus. A later proposal for the same spot replaces an earlier one. The `applied` key in a proposal file is a note for readers.

It exits 0 when nothing is listed and 1 while any item remains. It exits 2 when it cannot run, for example when an endpoint or a file cannot be read or an argument is invalid. `--json` prints the same lists as data. `--kinds` limits the check to the kinds one process covers: `availability`, `status`, `stocking`, `waterQuality`, and `proposals`.

| Process | Option |
| --- | --- |
| Combined refresh | none |
| [Overdue spot audit](../.agents/skills/audit-overdue-spots/SKILL.md) | `--kinds availability,stocking,waterQuality,proposals --json` |
| Spot audit, reactivation, and deactivation | `--kinds availability,status,waterQuality,proposals` |
| Stocking checks | `--kinds stocking` |
| Prospects refresh | `--kinds waterQuality` |
| Coverage searches | `--kinds proposals` |

A stocking, prospects, or coverage run that writes an availability proposal adds `proposals` to its kinds. A coverage run that writes none skips the check.

> ⚠️ During a fixed or recurring closure, `/api/corpus` shows the closure in place of the availability record and drops that record's `nextReviewAt`. The check then reads the date from `data/spots.json`, so run it from a checkout of current `main`.

Treat each listed item as open work for this run:

- A due or undated review, or an old status summary: sweep its sources and save new dates, or record the exact blocker.
- An open proposal for a spot with a saved shared record: apply it after reconciling revisions when its evidence still holds. When its evidence is out of date, recheck the spot and put the result in this run's proposal, which replaces the earlier record.
- An open proposal for a spot with no saved shared record (expected revision `0`): recheck the spot and publish the result in `data/spots.json` with this run's dates. The published record replaces the proposal. Leave the spot out of this run's proposal so its file record keeps governing the live site.
- A `conflict`: the live record moved after the proposal was written. Read the live record and reconcile before applying.

A run that cannot apply its proposal, for want of authorization or because a write failed, is unfinished. Report the blocker and each pending record. The next run starts from them.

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

4. The command reads the proposal and access evidence from the current commit and checks that the spots match the published catalog. It checks per-spot revisions against the database and commits all changes and their audit records together. An identical stored payload keeps its existing revision and audit history. A different payload at an unexpected revision rolls back the batch. Read the affected record, reconcile the proposal, and commit the correction before retrying. The proposal's `baseGlobalRevision` is a research reference.
5. After commit, read the saved revisions from the database. A PostgreSQL `DO` block returns no rows. Use a separate connector query or the trusted shell to read every affected row from `public.availability_overrides` with a `LEFT JOIN` to `public.availability_audit` on `spot_id`, `revision`, and `change_id` for the affected IDs. For each write, require a matching audit row, compare both payloads to the validated record, and check the actor and timestamp. For an identical record, verify the unchanged revision and payload even if no audit row exists. Record the saved revisions and verify them through `/api/availability`. Check effective availability, the closure reason, and directions on the deployed map. Report corpus publication and persisted availability separately. The proposal file and dry-run output record intent. The database readback establishes what was saved, and the deployed map establishes what visitors see.
