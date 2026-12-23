---
title: Application architecture
type: reference
created: 2026-11-02
updated: 2026-12-23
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

## Environment

`SUPABASE_DATABASE_URL` connects the server to PostgreSQL. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are intentionally public client configuration. Never put a secret or service-role key in either variable. Use the transaction pooler with prepared statements disabled and verified TLS for server PostgreSQL connections. The public Supabase CA in lib/database-ca.ts is scoped to this client, with certificate-chain and hostname validation enabled. `AVAILABILITY_EDITOR_ID` selects the resolved owner identity. `GOOGLE_MAPS_BROWSER_KEY` is a domain-restricted browser API key served at runtime.

> ⚠️ Never disable certificate validation to fix a connection failure. Get the updated certificate from the project Database Settings page.

Optional private research-redaction values can remove an old name or travel origin from migrated shared records. Do not store those values in source. Historical private data and database connection snippets must never enter the public repository, build output or logs.

Preview deployments must use an isolated development database or remain disconnected. Supabase database branching is not included in the Free plan. Do not give every preview production database credentials. Tests use synthetic data in PGlite. Production credentials are unnecessary for CI.

## Migration and rollback

Import legacy records with their stable keys, revisions, timestamps and audit history. Compare every imported field with the private export. Keep the old service available until new-account linking, signed-in sync, public map behavior and production routing are verified. Before final cutover, reconcile any changes written to the old service since the export.

The two services do not share authentication. A browser's device-local viewport and panel settings also belong to its original domain. Cloud preferences and journals move through the database import; device-local preferences need an explicit export/import if they must move.

The `/mcp` endpoint exposes the existing research tool protocol and currently authenticates with the web session. External connector authentication must be configured and verified before moving scheduled writers from the old service. Do not silently direct an old connector to a new endpoint with incompatible authentication.
