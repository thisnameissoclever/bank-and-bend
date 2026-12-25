---
title: Application architecture
type: reference
created: 2026-11-02
updated: 2026-12-24
sources:
  - code: lib/auth
  - code: lib/database.ts
  - code: lib/database-ca.ts
  - code: lib/database-configuration.ts
  - code: lib/runtime.ts
  - code: lib/store.ts
  - code: lib/availability-store.ts
  - code: db
  - code: app/mcp
  - code: app/auth
  - code: scripts/migrate.mjs
  - code: app/api/scoring
  - code: app/api/me
  - code: lib/preferences.ts
  - code: app/FishingFinder.tsx
  - code: scripts/availability-maintenance.ts
  - code: lib/package.json
  - code: lib/catalog.ts
  - code: app/api/catalog
  - code: mobile/index.ts
  - code: mobile/src
  - code: mobile/app.config.js
  - code: mobile/plugins
  - code: scripts/build-mobile-seed.ts
verified_at: 8c7b4f2
---

# Application architecture

Next.js serves the public map and authenticated APIs on Vercel. Supabase PostgreSQL stores private journals and preferences, shared scoring settings, availability overrides, and the availability audit trail. Supabase Auth verifies Google sign-in. The same-origin OAuth callback exchanges a single-use code using PKCE; protected APIs call getUser before resolving account ownership. The me, availability, and scoring APIs also accept a bearer access token verified by Supabase Auth. An explicit Authorization header takes precedence over cookies and must contain a valid bearer token. No request header may supply a trusted user identity.

## Data boundaries

- `data/spots.json`, access audits, coverage audits and research documents are public. Keep observations anonymous and personal visit flags empty.
- `personal_records` and `preferences` are scoped to the verified account. Every query includes the resolved user ID.
- `account_links` maps a verified new account to its migrated identity. Only an operator may create a link after verifying account ownership. Never assign old records to the first signup or accept a client-supplied legacy identity.
- Web and MCP writes to scoring and availability require the configured owner identity. Authorized deployment operators can apply a checked-in [availability proposal](UPDATE-PROTOCOL.md#apply-a-shared-availability-proposal) through the trusted PostgreSQL connection. Availability changes and audit records commit in one transaction after revision checks. Operator writes use `operator:availability-maintenance` as the audit actor.
- Row-level security is enabled with no public policies. The trusted server connection owns the tables. Never expose its URL or grant browser roles direct table access.
- Device-local map view, panel dimensions, detail presentation and the map key's fold choice stay local. Cloud preferences contain filters, sorting, map layer and compatible historical preference fields. GPS positions remain in memory.

## Shared logic and offline research

The website and the Expo project import `@bank-and-bend/core` from the `lib` workspace. Its export list separates portable modules from server code in the same directory. Keep database access, environment variables, and browser APIs outside that list. The package test checks imports across the shared modules.

`/api/catalog/v1/list` serves the public spot summaries, default weights, live availability records, revisions, and content tags for 32 detail files. A spot's stable ID determines which file holds its detail. The files run from `/api/catalog/v1/0` through `/api/catalog/v1/31`. Each response has an ETag. A matching `If-None-Match` returns 304 without a body. The Research download still uses `/api/corpus`.

The mobile cache reads a complete snapshot from SQLite or the bundled copy before requesting updates. A refresh fetches the list and only the detail files whose tags changed. Compression can add a `W/` prefix to a quoted ETag. Both the app and the release script check the SHA-256 digest of the decoded body against the tag in either format. The app reassembles the spots before replacing the saved snapshot in a single write. It can recalculate scores and scheduled closures from the stored evidence as the Pacific date changes.

For local development, `node --experimental-strip-types scripts/build-mobile-seed.ts` generates the bundled copy from sanitized repository data and baseline weights. It omits live overrides. For a release, add `--live` to obtain the published catalog with current overrides and default weights. A failed download stops generation. Keep the generated file out of Git.

The server reads the current access records and their audit revision in one SQL statement. The mobile catalog uses the count of committed rows in the append-only availability audit. Two transactions can commit in the opposite order from their assigned IDs. Counting the rows advances the revision on either commit. The website and research export keep the highest audit ID as their revision.

When both local copies are valid, the app uses the one with the newer availability revision. The research date breaks ties, followed by the default weights revision. If all three match, the app keeps the saved copy. Content tags can distinguish same-day edits but cannot establish their order, so the next successful refresh resolves those ties. This lets a new app release bring a closure to a phone that has no signal. A download with an older availability revision cannot replace the current copy. At the same availability revision, the server can restore earlier research or default weights to correct a bad release.

The mobile entry point loads the background catalog task definition. On foreground launch, the app restores its schedule when the platform allows it, with a default minimum interval of 360 minutes (six hours). Android and iOS decide when the task runs. Registration runs separately from opening the local catalog. [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md)

Within one JavaScript runtime, foreground and background calls use the same catalog opener and join any refresh already in progress. When separate runtimes refresh, each SQLite write checks that the stored snapshot still matches the one it read, or that the row is still absent on a first save. If the row has changed, the cache validates the competing snapshot before adopting it. A 304 response with a clean cache and no competing write leaves the stored snapshot untouched.

When the app returns to the foreground, it shows the in-memory catalog immediately and checks SQLite for changes before requesting an update. It also checks SQLite after a failed request so a background download remains usable offline. Local reads and writes run in order while network requests can continue independently. If a competing update and the response have different availability revisions, the higher revision wins. If the revisions match and the content tags differ, the app checks the server once more with the competing copy’s tag. Both requests share the original time limit.

## Mobile development

For mobile sign-in, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `mobile/.env.local` or in the environment that builds the app. Use the same project URL and publishable key as the website. Expo includes these values in the app, so never use a service key. Check both settings in the built app before distributing it.

Allow the exact redirect `com.bankandbend.app://auth/callback` in Supabase. Google sign-in returns to that address with a one-time code. The app verifies the callback and exchanges the code using the proof key for that attempt. Apple sign-in uses the native iOS dialog. Password reset opens the website at `/auth/sign-in?mode=reset`. Deploy that route and the account-aware favorites API before distributing a build that uses them.

The app keeps the session in the device’s secure store. It can open the map while the session loads. If the network prevents a refresh, the app checks again when connectivity returns or the app comes back to the foreground. A new sign-in takes precedence over a pending restore.

The workspace uses separate lockfiles so the website and React Native can use their own compatible React versions. Install from the repository root with `pnpm install --frozen-lockfile --strict-peer-dependencies`. In deep Windows checkouts, follow that with `pnpm --filter @bank-and-bend/mobile install --frozen-lockfile --strict-peer-dependencies --config.node-linker=hoisted` before building Android. This shortens the paths that Gradle passes to Windows. The phone and tablet use the same Expo project in `mobile`.

The app reassembles each spot before it calculates scores or filters results. Access audits, privacy reviews, and water quality records travel in the detail files to keep the summary download small.

Explore and Stocking draw local pins while Google loads the map. Panning, zooming, and selecting a spot work on this surface even on a first launch in airplane mode. When Google finishes loading, the map uses the current position and zoom. If the connection drops after that, the app keeps the loaded map in place so any imagery the SDK still holds can stay visible.

After changing Expo plugins, run `pnpm exec expo prebuild --platform android --no-install --no-clean` from `mobile` to update an existing Android project in place. The catalog plugin tells Gradle to rebuild the bundle when the generated catalog or shared TypeScript changes.

Set `GOOGLE_MAPS_ANDROID_KEY` and `GOOGLE_MAPS_IOS_KEY` in the private mobile build environment. Each key must be restricted to its platform, SDK, and [[0013-mobile-app-identity]](adr/0013-mobile-app-identity.md). Android also needs the signing certificate fingerprint. Rebuild the native app after changing keys. A development build without a key uses the local pins without imagery. Check map imagery with a configured build before release.

## Environment

[[0022-credential-storage]](adr/0022-credential-storage.md) specifies how to issue project credentials, save them in the primary checkout's ignored `.env`, and distribute them through the existing encrypted vault.

`SUPABASE_DATABASE_URL` connects the server to PostgreSQL. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are intentionally public client configuration. Never put a secret or service-role key in either variable. Use the transaction pooler with prepared statements disabled and verified TLS for server PostgreSQL connections. The public Supabase CA in lib/database-ca.ts is scoped to this client, with certificate-chain and hostname validation enabled. `AVAILABILITY_EDITOR_ID` selects the resolved owner identity. `GOOGLE_MAPS_BROWSER_KEY` is a domain-restricted browser API key served at runtime.

> ⚠️ Never disable certificate validation to fix a connection failure. Get the updated certificate from the project Database Settings page.

Optional private research-redaction values can remove an old name or travel origin from migrated shared records. Do not store those values in source. Historical private data and database connection snippets must never enter the public repository, build output or logs.

Preview deployments must use an isolated development database or remain disconnected. Supabase database branching is not included in the Free plan. Do not give every preview production database credentials. Tests use synthetic data in PGlite. Production credentials are unnecessary for CI.

## Migration and rollback

Import legacy records with their stable keys, revisions, timestamps and audit history. Compare every imported field with the private export. Keep the old service available until new-account linking, signed-in sync, public map behavior and production routing are verified. Before final cutover, reconcile any changes written to the old service since the export.

The two services do not share authentication. A browser's device-local viewport and panel settings also belong to its original domain. Cloud preferences and journals move through the database import; device-local preferences need an explicit export/import if they must move.

The `/mcp` endpoint exposes the existing research tool protocol and currently authenticates with the web session. External connector authentication must be configured and verified before moving scheduled writers from the old service. Do not silently direct an old connector to a new endpoint with incompatible authentication.
