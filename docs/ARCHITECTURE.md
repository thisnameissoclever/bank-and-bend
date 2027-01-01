---
title: Application architecture
type: reference
created: 2026-11-02
updated: 2026-12-30
sources:
  - code: lib/auth
  - code: lib/database.ts
  - code: lib/database-ca.ts
  - code: lib/database-configuration.ts
  - code: lib/runtime.ts
  - code: lib/store.ts
  - code: lib/favorite-store.ts
  - code: lib/preference-storage.ts
  - code: lib/availability-store.ts
  - code: lib/photo-sanitize.ts
  - code: lib/comment-photo-storage.ts
  - code: lib/comment-screening.ts
  - code: lib/guest-commenter.ts
  - code: lib/comment-store.ts
  - code: lib/comment-routes.ts
  - code: lib/legacy-notes-migration.ts
  - code: db
  - code: app/mcp
  - code: app/auth
  - code: app/api/comments
  - code: app/api/admin
  - code: app/admin
  - code: lib/admin-store.ts
  - code: lib/admin-routes.ts
  - code: app/SpotComments.tsx
  - code: app/PostingTermsDialog.tsx
  - code: scripts/migrate.mjs
  - code: scripts/migrate-legacy-notes.ts
  - code: app/api/scoring
  - code: app/api/me
  - code: app/api/account
  - code: lib/account-profile.ts
  - code: lib/account-deletion.ts
  - code: lib/browser-push-cleanup.ts
  - code: lib/preferences.ts
  - code: lib/personal-scoring.ts
  - code: lib/preference-storage.ts
  - code: lib/personal-session.ts
  - code: app/FishingFinder.tsx
  - code: scripts/availability-maintenance.ts
  - code: lib/package.json
  - code: lib/catalog.ts
  - code: app/api/catalog
  - code: mobile/index.ts
  - code: mobile/src
  - code: mobile/src/SpotComments.tsx
  - code: mobile/src/comments-client.ts
  - code: mobile/src/comments-cache.ts
  - code: mobile/src/notifications-client.ts
  - code: mobile/src/NotificationSettingsScreen.tsx
  - code: lib/web-push.ts
  - code: lib/expo-push.ts
  - code: lib/notification-service.ts
  - code: lib/notification-routes.ts
  - code: app/api/notifications
  - code: app/account/notifications
  - code: public/sw.js
  - code: scripts/run-notifications.ts
  - code: mobile/app.config.js
  - code: mobile/plugins
  - code: mobile/package.json
  - code: mobile/eas.json
  - code: scripts/build-mobile-seed.ts
  - code: scripts/ignore-website-build.mjs
  - code: vercel.json
  - code: tsconfig.web.json
  - code: lib/research-snapshot.ts
  - code: db/005-research-catalog.sql
  - code: next.config.ts
verified_at: 8c7b4f2
---

# Application architecture

Next.js serves the public map and authenticated APIs on Vercel. Supabase PostgreSQL stores private journals and preferences, shared scoring settings, availability overrides, and the availability audit trail. Supabase Auth verifies sign-ins. The same-origin OAuth callback exchanges a single-use code using PKCE; protected APIs call getUser before resolving account ownership. The me, availability, and scoring APIs also accept a bearer access token verified by Supabase Auth. An explicit Authorization header takes precedence over cookies and must contain a valid bearer token. No request header may supply a trusted user identity.

## Website deployments

Vercel installs the website and its shared library with `pnpm --filter bank-and-bend... install --frozen-lockfile`. Next.js uses `tsconfig.web.json` to check the site without installing the mobile app. Keep the full workspace install and root `pnpm typecheck` for local verification of the app, scripts, and tests.

Vercel automatically deploys Git pushes only from `main`. The [branch rules](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled) in `vercel.json` disable automatic deployments for `**`, including branches with slashes. The explicit `main` rule takes precedence. Older branches need to incorporate these rules before their next push. See [[0029-manual-website-previews]](adr/0029-manual-website-previews.md) for the decision.

For an approved, one-time preview, run `vercel deploy --scope tw-labs --project bank-and-bend --target=preview` from a clean checkout of the desired revision. Use an isolated database or leave the preview disconnected. Each preview uses build minutes.

For eligible Git pushes, Vercel runs `node scripts/ignore-website-build.mjs` before installing dependencies. It skips changes confined to research JSON, the research date, mobile files, documentation, tests, design assets, and known maintenance files. Changes to the site, other shared code, public files, or deployment settings trigger a build. If the site starts reading another file, check its classification in `tests/ignore-website-build.test.mjs`.

The comparison starts at the [last successful deployment on the branch](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_git_previous_sha). Vercel builds if the comparison fails, a path is unknown, or someone redeploys the same revision. The [ignored build step](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step) can leave a canceled entry in Vercel.

## Published research

> ⚠️ Before the first deployment that reads a database catalog, apply `db/005-research-catalog.sql` and [publish the current main catalog](UPDATE-PROTOCOL.md#publish-the-catalog) through the database readback in step 2. Confirm the saved digest and spot count match the dry run. An empty table prevents the home page from loading. Run step 3 against the live endpoints after deployment.

Git holds the reviewed sources. The [publication procedure](UPDATE-PROTOCOL.md#publish-the-catalog) saves the spots, coverage audit, access audit, and research date together in one protected PostgreSQL row. Each revision carries its source commit and a digest of the uncompressed JSON. The server checks the current revision and reuses a decoded snapshot when the digest matches. A missing or damaged publication fails the read. Local development without a database reads the working files.

The website and APIs use the published snapshot, then apply the existing privacy filters and live overrides. The mobile list and research export identify the snapshot in `X-Research-Revision` and `X-Research-Digest`. Availability and scoring revisions are independent. If an update lands between mobile requests, the existing detail hash checks protect the last complete offline copy.

## Data boundaries

- `data/spots.json`, access audits, coverage audits and research documents are public. Keep observations anonymous and personal visit flags empty.
- `personal_records` and `preferences` are scoped to the verified account. Every query includes the resolved user ID.
- `account_links` maps a verified new account to its migrated identity. Only an operator may create a link after verifying account ownership. Never assign old records to the first signup or accept a client-supplied legacy identity.
- Web and MCP writes to shared scoring defaults and availability require the configured administrator. Authorized deployment operators can apply a checked-in [availability proposal](UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal) through the trusted PostgreSQL connection. Availability changes and audit records commit in one transaction after revision checks. Operator writes use `operator:availability-maintenance` as the audit actor.
- Row-level security is enabled with no public policies. The trusted server connection owns the tables. Never expose its URL or grant browser roles direct table access.
- The map view, panel dimensions, detail presentation, and map key’s fold choice stay on the device. Cloud preferences contain filters, sorting, map layer, stocking options, and custom weights. Browser GPS positions remain in memory; the mobile apps store only the last foreground position on the phone for nearby notifications ([[0007-notifications]](adr/0007-notifications.md)).

## Custom weights

`GET /api/me` returns the account's effective weights in `preferences.weights`, the default weights in `defaultWeights`, the default weights revision in `defaultWeightsRevision`, and a `customWeights` flag. The response also includes `preferenceVersion`, the version of the entire preference row. See [[SCORING]](SCORING.md) for how the server handles historical weights.

To change custom weights, send `POST /api/me` with `kind` set to `scoring`. The `command` object must contain the complete `weights` object and the `expectedPreferenceVersion` from the last read. Use a null version only when the read found no row. A null `weights` value clears the custom weights and their format revision. Other preferences survive the reset. The next read uses the default weights.

The server checks the same account identity and deletion lock as for journal writes. A concurrent edit returns HTTP 409. Read the current row before resolving a conflict or repeating a save whose outcome is uncertain. Older clients can still include weights in a general preference patch.

## Website accounts

The map is open to guests. The site offers Google, Apple, and email with a password. Supabase must have each provider enabled before it can accept that method. The callback exchanges the code for a session and checks the recovery type returned by Supabase. A password reset requires a valid session. Test the confirmation and recovery links in the browser that started each request.

When someone submits a new password or signs out, the browser verifies the session token with Supabase and compares the returned account ID with the one that opened the form. It uses that same token for the request. Explicit sign-out asks Supabase to revoke all sessions for that account and requires confirmation before leaving the page. After a reset or deletion, the browser requests sign-out for the captured session only. It checks each session cookie before removing it so a later sign-in in another tab can stay active. If Supabase is unreachable, local cleanup alone cannot confirm that the server revoked the session.

The first request for a profile assigns a three-word username. The server uses the verified account to read or change it at `/api/account/profile`. PostgreSQL enforces uniqueness without regard to case. The response contains the public username only. See [[0005-comments]](adr/0005-comments.md) for its use on comments.

The deletion page at `/account/delete` requires confirmation before it sends an empty `DELETE /api/account` request. For profile reads, profile changes, and deletion, the browser sends the account ID it verified when the page opened in `X-Confirmed-Account`. The server verifies the current session independently. If another tab switched accounts, the IDs differ and the server refuses the request. A native client sending a bearer token can omit the header. When present, it must match the verified identity.

The map gets the verified Auth ID in the `X-Confirmed-Account` response header from `GET /api/me`. It sends that ID back when saving journal entries, favorites, and preferences. The server rejects a missing or mismatched confirmation on a cookie-based write. The same bearer token rules apply as for profiles. The browser keeps pending preference changes separate for each account.

Each signed-in change has a separate entry in browser storage. A successful save removes only the entries it included. Other tabs can recover unsent changes after a reload. Confirmed account deletion clears that account’s unsent changes on this browser.

The browser uses Web Locks to serialize preference saves for the same account. Where that API is unavailable, it fetches the version of the saved settings before reading the queue. The server accepts the write only if that version still matches. A conflict leaves the edits queued for another attempt. Each top-level preference is one choice, so changing the filters saves the complete filter set, including cleared values.

The [favorite prompt](adr/0018-website-favorite-sign-in.md) remembers the selected spot in the initiating browser. The guest has 30 minutes to start signing in. Once an email confirmation or provider redirect is underway, the browser keeps the request for up to 24 hours. Password sign-in verifies the returned account. A redirect must match the verifier for the original sign-in attempt. A link opened in a different browser cannot resume that save.

The first verified account claims older device favorites. Automatic transfers send the journal revision they read and leave other journal fields intact. Repeating an already saved favorite leaves its revision unchanged.

Older unsent preferences had no owner. The browser recovers those settings on the device and leaves them out of account uploads. The tab that recovers them keeps showing those choices when the account connects. The same applies to choices made before the map verifies the account. Editing the same setting while signed in replaces the temporary choice and saves the new value to that account.

When saving a journal entry, favorite, preference, or username, the server takes a shared lock on the Auth user and verifies the migration link inside the same transaction. Deletion takes an exclusive lock on that row first. This lets an earlier save finish before deletion reads the records, and prevents a later save from recreating them.

The server uses the verified Auth ID to check the migration link and remove the Auth user, the link, personal records, preferences, profile, comments, comment photos metadata, terms acceptance records, report rows filed by the account, block rows involving the account, and moderation status in one transaction. Stored comment photo objects are removed immediately after commit, with one retry on failure. A conflicting identity blocks deletion. Shared availability, scoring defaults, and the audit trail remain.

Before deploying, apply the migrations in `db/` in sorted order (`scripts/migrate.mjs`), confirm the server database role has the required access, configure `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `OPENROUTER_API_KEY`, and `COMMENT_GUEST_SECRET` in server configuration only, and test deletion with synthetic accounts in an isolated database.

## Comments and photos

Spot comments live in PostgreSQL (`db/002-comments.sql`) with photo bytes in the private `comment-photos` Supabase Storage bucket. Every comment photo read goes through `GET /api/comments/photos/[id]` so no direct public storage URL exists; the route enforces visibility, moderation status, and viewer block rules, and responds with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'`.

Uploaded JPEG, PNG, and WebP photos pass through `lib/photo-sanitize.ts`, which rejects corrupt or unsupported files and strips EXIF, GPS, XMP, IPTC, ICC, and comment metadata segments before storing the bytes. Only signed-in accounts can upload photos or save private comments. Guests receive an HMAC-signed `HttpOnly` cookie (`bb_guest_commenter`) and `X-Guest-Token` header for native clients that omit cookies, must provide a typed name, and may post public text comments after accepting the public posting terms (`POST /api/comments/terms`).

In the Expo app, `mobile/src/comments-client.ts` runs `sanitizeCommentPhoto` from `@bank-and-bend/core/photo-sanitize` on the device before uploading bytes to `POST /api/comments/photos`. `mobile/src/comments-cache.ts` stores loaded comments and authorized photo data URIs in SQLite (`comments.db`) scoped by viewer (`account:<userId>` or `guest`) so comments stay readable offline; signing out, switching accounts, or deleting an account deletes cached account rows while leaving guest entries separate.

Public comment text and attached photos are screened by OpenRouter zero-cost multimodal `:free` models (`google/gemma-4-31b-it:free` with `openrouter/free` fallback) via `lib/comment-screening.ts` before publication ([[0021-public-comment-screening]](adr/0021-public-comment-screening.md)). Non-free model IDs are rejected without issuing a request. If `OPENROUTER_API_KEY` is missing, all free routes fail, or any part is flagged, the comment and its photos are saved as `held` so only their author can read them pending owner review; a flagged response never retries on the fallback model. Private comments never invoke OpenRouter screening. Editing a public comment re-runs screening.

`scripts/migrate-legacy-notes.ts` copies `personal_records.notes` into `spot_comments` idempotently without changing `personal_records`, defaulting to `--dry-run`. Non-owner drafts always migrate as `private`; owner drafts migrate as `public` only when their SHA-256 hash matches an entry in the operator-supplied `--approved-hashes-file`.

## Administrator panel

The site-only administrator panel lives at `/admin` and calls `/api/admin`, `/api/admin/moderation`, `/api/admin/accounts`, `/api/scoring`, and `/api/availability`. Every `/api/admin*` handler and every `POST` to `/api/scoring` or `/api/availability` verifies the caller via Supabase Auth and checks `AVAILABILITY_EDITOR_ID` against the resolved storage ID, returning HTTP 401 when signed out and HTTP 403 for non-admin accounts or an empty configuration. `GET /api/scoring` and `GET /api/availability` remain public reads returning `canEdit: false` for non-administrators. The administrator can inspect photos attached to `public` comments held by screening, while `private` comments, private photos, and private comment counts remain inaccessible to the administrator. `/api/admin*` writes require same-origin checks and `X-Confirmed-Account` on cookie requests (`412` on missing or mismatched); `POST /api/scoring` and `POST /api/availability` reject mismatched `X-Confirmed-Account` headers with `412`.

## Favorite notifications and push delivery

Favorite notification preferences, push subscriptions, and the server run baseline live in `db/003-notifications.sql` with row-level security enabled and direct `anon` and `authenticated` access revoked. None of those tables store coordinates or visitor locations. `push_subscriptions` stores Web Push subscriptions tied to an account (`channel = 'web'`) and Expo push tokens (`channel = 'expo'`), where `user_id` may be null so signed-out phones still receive silent `catalog-wake` pushes.

`lib/web-push.ts` encrypts Web Push payloads per RFC 8291 (`aes128gcm`) and signs VAPID headers per RFC 8292 (`ES256`) using Node's built-in `node:crypto`, and restricts endpoints to known HTTPS push services. `lib/expo-push.ts` sends visible grouped favorite notifications and silent wake messages to Expo's push endpoint and reports `DeviceNotRegistered` tokens for cleanup.

Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`, and `CRON_SECRET` on the server before turning on push delivery. `GET` or `POST /api/notifications/run` requires `Authorization: Bearer <CRON_SECRET>` and executes once each Pacific day through the `vercel.json` cron entry (`15 14 * * *`). Saving an availability revision through `/api/availability` or `scripts/apply-availability.mjs --apply`, and running `npm run notifications:run` after a research publish, invoke the same job, which acquires a leased row in `notification_job_lock`, records `last_lock_token` alongside `run_version` on `notification_run_state` inside a single transaction, and guards every user baseline update and subscription deletion by `last_lock_token` so an expired run cannot overwrite newer state. Account deletion removes `notification_settings` and `push_subscriptions` rows belonging to the deleted account inside the same transaction while leaving unbound Expo tokens untouched; baseline updates during a job run never re-insert a deleted account's row.

Website visitors manage browser push and favorite rules at `/account/notifications` using `public/sw.js` and verify endpoint ownership against `webEndpoints` returned for the signed-in account. Web sign-out and account deletion clean up and unsubscribe the active browser push endpoint (`lib/browser-push-cleanup.ts`). App users open [Settings](adr/0032-mobile-settings-and-drive-filter.md) from the menu or, when signed in, from **Account**. Each user's first server run records a baseline without sending earlier events, and turning a rule on or changing a threshold intersects the stored baseline flags so no backlog fires.

### On-device nearby notifications and background refresh

Per [[0007-notifications]](adr/0007-notifications.md), the Expo apps persist only the last foreground position seen while open in local SQLite key-value storage (`nearby-last-position-v1`), clearing it when foreground location permission is denied and never requesting background location or sending coordinates to Bank & Bend. Nearby notification toggles (**Nearby stocking alerts**, **New spot alerts**, and **Overall fit alerts**), distance and score thresholds, and a coordinate-free catalog baseline (`nearby-notification-baseline-v1`) live on the device (`mobile/src/nearby-notifications.ts`). Moving to a new place updates `nearby-last-position-v1` only and schedules nothing. After each background catalog refresh or silent `catalog-wake` push, the app evaluates `notificationSnapshotPair` with the current effective weights on both sides, skips a nearby stocking alert when the signed-in user already gets a stocking alert for that favorite, and schedules at most one grouped local notification. Users can also set background refresh to `Manual only` (`'manual'`), which unregisters the periodic task (`mobile/src/refresh-policy.ts`, `mobile/src/background-refresh.ts`).

### Sign-in maintenance

Renew the [Apple web client secret](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) before **June 16, 2027 at 23:08 UTC**. Generate a replacement with the protected Sign in with Apple key and the website Services ID. Update the Apple provider in Supabase, keeping the Services ID first and the iPhone bundle ID second. Confirm that the website returns from Apple to the correct account and record the new expiry here. A redirect to Apple alone tests only the start of sign-in.

The sender is `noreply@auth.bankandbend.com`. Supabase limits authentication mail to 30 messages per hour. The current Resend plan shares 100 emails a day and 3,000 a month across all domains. If users stop getting links, check both limits and the [Resend delivery errors](https://resend.com/docs/api-reference/errors) before requesting more emails. Confirm delivery with a test account and follow the link in the browser that requested it. See [[0006-accounts-sign-in-and-onboarding]](adr/0006-accounts-sign-in-and-onboarding.md) for the approved scope.

## Shared logic and offline research

The website and the Expo project import `@bank-and-bend/core` from the `lib` workspace. Its export list separates portable modules from server code in the same directory. Keep database access, environment variables, and browser APIs outside that list. The package test checks imports across the shared modules.

`/api/catalog/v1/list` serves the public spot summaries, default weights, live availability records, revisions, and content tags for 32 detail files. A spot's stable ID determines which file holds its detail. The files run from `/api/catalog/v1/0` through `/api/catalog/v1/31`. Each response has an ETag. A matching `If-None-Match` returns 304 without a body. The Research download still uses `/api/corpus`.

The mobile cache reads a complete snapshot from SQLite or the bundled copy before requesting updates. A refresh fetches the list and only the detail files whose tags changed. Compression can add a `W/` prefix to a quoted ETag. Both the app and the release script check the SHA-256 digest of the decoded body against the tag in either format. The app reassembles the spots before replacing the saved snapshot in a single write. It can recalculate scores and scheduled closures from the stored evidence as the Pacific date changes.

For local development, `node --experimental-strip-types scripts/build-mobile-seed.ts` generates the bundled copy from sanitized repository data and baseline weights. It omits live overrides. For a release, add `--live` to obtain the published catalog with current overrides and default weights. A failed download stops generation. Keep the generated file out of Git.

Expo builds run the live catalog generator from the mobile package’s [post-install hook](https://docs.expo.dev/build-reference/npm-hooks/) before bundling the app. The production profile enables store update checks. Development and preview builds leave them off.

The server reads the current access records and their audit revision in one SQL statement. The mobile catalog uses the count of committed rows in the append-only availability audit. Two transactions can commit in the opposite order from their assigned IDs. Counting the rows advances the revision on either commit. The website and research export keep the highest audit ID as their revision.

When both local copies are valid, the app uses the one with the newer availability revision. The research date breaks ties, followed by the default weights revision. If all three match, the app keeps the saved copy. Content tags can distinguish same-day edits but cannot establish their order, so the next successful refresh resolves those ties. This lets a new app release bring a closure to a phone that has no signal. A download with an older availability revision cannot replace the current copy. At the same availability revision, the server can restore earlier research or default weights to correct a bad release.

The mobile entry point loads the background catalog task definition. On foreground launch, the app restores its schedule when the platform allows it, with a default minimum interval of 360 minutes (six hours). Android and iOS decide when the task runs. Registration runs separately from opening the local catalog. [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md)

Within one JavaScript runtime, foreground and background calls use the same catalog opener and join any refresh already in progress. When separate runtimes refresh, each SQLite write checks that the stored snapshot still matches the one it read, or that the row is still absent on a first save. If the row has changed, the cache validates the competing snapshot before adopting it. A 304 response with a clean cache and no competing write leaves the stored snapshot untouched.

When the app returns to the foreground, it shows the in-memory catalog immediately and checks SQLite for changes before requesting an update. It also checks SQLite after a failed request so a background download remains usable offline. Local reads and writes run in order while network requests can continue independently. If a competing update and the response have different availability revisions, the higher revision wins. If the revisions match and the content tags differ, the app checks the server once more with the competing copy’s tag. Both requests share the original time limit.

## Mobile development

The app stores [map score spacing](adr/0031-mobile-map-score-spacing.md) separately in SQLite under `map-score-spacing-v1`. Older preferences can supply the initial value from `mapScoreSpacing` in `explore-preferences`.

For mobile sign-in, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `mobile/.env.local` or in the environment that builds the app. Use the same project URL and publishable key as the website. Expo includes these values in the app, so never use a service key. Check both settings in the built app before distributing it.

Allow the exact redirect `com.bankandbend.app://auth/callback` in Supabase. Google sign-in returns to that address with a one-time code. The app verifies the callback and exchanges the code using the proof key for that attempt. Apple sign-in uses the native iOS dialog. Password reset opens the website at `/auth/sign-in?mode=reset`. Deploy that route and the account-aware favorites API before distributing a build that uses them.

The app keeps the session in the device's secure store. It can open the map while the session loads. If the network prevents a refresh, the app checks again when connectivity returns or the app comes back to the foreground. A new sign-in takes precedence over a pending restore.

Signed-in users open **Account** from the menu. There they can change their public username (`GET`/`POST /api/account/profile`), edit custom weights (`GET`/`POST /api/me` with `kind: 'scoring'`, one automatic HTTP 409 retry, and conflict recovery), sign out, delete their account (`DELETE /api/account`), or open the privacy policy. The app stores the current account's custom weights and the latest default weights locally for offline launches, clears account weights when switching accounts or signing out, and compares `/api/scoring` revisions against catalog default revisions so signed-out phones pick up changed default weights on refresh. `EXPO_PUBLIC_API_ORIGIN` defaults to `https://bankandbend.com` and accepts only `https://bankandbend.com` or an explicit `http://127.0.0.1:<port>` loopback origin for local tests.

The workspace uses separate lockfiles so the website and React Native can use their own compatible React versions. Install from the repository root with `pnpm install --frozen-lockfile --strict-peer-dependencies`. In deep Windows checkouts, follow that with `pnpm --filter @bank-and-bend/mobile install --frozen-lockfile --strict-peer-dependencies --config.node-linker=hoisted` before building Android. This shortens the paths that Gradle passes to Windows. The phone and tablet use the same Expo project in `mobile`.

The app reassembles each spot before it calculates scores or filters results. Access audits, privacy reviews, and water quality records travel in the detail files to keep the summary download small.

Explore and Stocking draw local pins while Google loads the map. Panning, zooming, and selecting a spot work on this surface even on a first launch in airplane mode. When Google finishes loading, the map uses the current position and zoom. If the connection drops after that, the app keeps the loaded map in place so any imagery the SDK still holds can stay visible.

Both maps read the same [[0031-mobile-map-score-spacing]](adr/0031-mobile-map-score-spacing.md) choice from the device's Explore preferences. Changing the spacing leaves the scoring weights and filters alone.

After changing Expo plugins, run `pnpm exec expo prebuild --platform android --no-install --no-clean` from `mobile` to update an existing Android project in place. The catalog plugin tells Gradle to rebuild the bundle when the generated catalog or shared TypeScript changes.

Set `GOOGLE_MAPS_ANDROID_KEY` and `GOOGLE_MAPS_IOS_KEY` in the private mobile build environment. Each key must be restricted to its platform, SDK, and [[0013-mobile-app-identity]](adr/0013-mobile-app-identity.md). The Android key also needs the SHA-1 fingerprint of every certificate that signs an installed copy: the debug and upload certificates, and every certificate listed under **App signing** in Play Console. Copy those with **Copy all certificate fingerprints**, because Google Play can sign with more than one. Rebuild the native app after changing keys. A development build without a key uses the local pins without imagery. Check map imagery with a configured build before release.

## Environment

[[0022-credential-storage]](adr/0022-credential-storage.md) specifies how to issue project credentials, save them in the primary checkout's ignored `.env`, and distribute them through the existing encrypted vault.

`SUPABASE_DATABASE_URL` connects the server to PostgreSQL. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are intentionally public client configuration. Never put a secret or service-role key in either variable. Use the transaction pooler with prepared statements disabled and verified TLS for server PostgreSQL connections. The public Supabase CA in lib/database-ca.ts is scoped to this client, with certificate-chain and hostname validation enabled. `AVAILABILITY_EDITOR_ID` selects the resolved owner identity. `GOOGLE_MAPS_BROWSER_KEY` is a domain-restricted browser API key served at runtime.

> ⚠️ Never disable certificate validation to fix a connection failure. Get the updated certificate from the project Database Settings page.

> ⚠️ Never cast a bound parameter straight to `json` or `jsonb`. The server's database driver encodes every value bound to such a parameter as JSON, so text that is already JSON arrives as a JSON string: a favorite was saved as `"true"` in place of `true`, and a preference update would append a string to an array instead of merging an object. Bind the JSON text and cast it through text, as in `$3::text::jsonb`. The PGlite tests pass either way unless they apply the driver's encoding first, as the favorite and preference tests in `tests/postgres.test.ts` do.

Optional private research-redaction values can remove an old name or travel origin from migrated shared records. Do not store those values in source. Historical private data and database connection snippets must never enter the public repository, build output or logs.

Preview deployments must use an isolated development database or remain disconnected. Supabase database branching is not included in the Free plan. Do not give every preview production database credentials. Tests use synthetic data in PGlite. Production credentials are unnecessary for CI.

## Migration and rollback

Import legacy records with their stable keys, revisions, timestamps and audit history. Compare every imported field with the private export. Keep the old service available until new-account linking, signed-in sync, public map behavior and production routing are verified. Before final cutover, reconcile any changes written to the old service since the export.

The two services do not share authentication. A browser's device-local viewport and panel settings also belong to its original domain. Cloud preferences and journals move through the database import; device-local preferences need an explicit export/import if they must move.

The `/mcp` endpoint exposes the existing research tool protocol and currently authenticates with the web session. External connector authentication must be configured and verified before moving scheduled writers from the old service. Do not silently direct an old connector to a new endpoint with incompatible authentication.
