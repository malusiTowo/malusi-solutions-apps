# CLAUDE.md — conventions for this monorepo

## Architecture

- **pnpm workspaces + Vite+ (`vp`).** Workspaces: `apps/*/*`, `packages/*`, `tooling/*`.
  The `vite-plus` root devDependency pins the toolchain version; the global `vp` shim
  defers to it. Task graph, lint, format, and test config all live in `vite.config.ts`
  files (root + one per deployable). Use `vp run <name>`, never bare `vp dev`/`vp build` —
  built-ins can't be overridden and always launch Vite's own server, which no app here uses.
- **Products** live at `apps/<product>/` and contain multiple deployables plus a domain
  package: `core/` (logic), `api/` (Next.js), `mobile/` (Expo).
- **Packages** (`packages/*`) are generic **logic bricks**. Hard rule:
  - `packages/*` may depend on other `packages/*` and **never** on `apps/*`.
  - No product-specific naming or logic in `packages/*`. If it says "habit", it belongs
    in `apps/habitual/core`.
- Packages ship **raw TypeScript** via their `exports` map (no build step). Apps transpile
  them (`transpilePackages` in Next; Metro watches the workspace).

## Where things go

- **Domain models, GraphQL schema, AI modules, analytics event maps** → the product's
  `core` package (e.g. `@habitual/core`). The schema is assembled in `core/src/api/`,
  one module per feature, each registering fields on the shared Pothos builder.
- **The GraphQL transport, Pothos builder factory, Yoga handler, Effect runtime
  bridge** → `@repo/api` (generic, no schema).
- **Database connection + Effect query helpers** → `@repo/db` (generic, no tables).
  A product declares its own `Database` tag and drizzle schema in `core/src/db/`.
- **SMS/WhatsApp/RCS transport** → `@repo/sms` (generic, no templates or numbers).
- **Webhook pipeline + processed-events ledger** → `@repo/webhooks` (generic, no
  table). A product declares `webhook_events` with `webhookEventColumns()`.
- **Stripe billing, plans, entitlements** → `@repo/payments` (generic, no tables or
  prices). A product supplies a `BillingStore`, its plan catalog and its tables.
- **Design tokens** → `@repo/design`; they feed the Unistyles theme (native) and the
  Tailwind preset (web). Do not hardcode colors in apps.

## Effect

- Business logic is written as Effect programs. Services are `Context.Tag`s provided by
  `Layer`s; apps build a `ManagedRuntime` from their layers (see `core/src/api/runtime.ts`).
- Resolvers call `runEffect(ctx, program)` from `@repo/api`, which provides
  `CurrentUser` from the request auth and maps failures to `GraphQLError`.
- Layers read config at **construction** time, never at import time, so `next build`
  needs no credentials. Neither Neon driver dials on construction either, so building
  the database layer opens no socket.
- `health` deliberately bypasses `runEffect` so it answers on an unconfigured box;
  `dbPing` is the probe that actually touches Postgres.
- `core/src/api/runtime.ts` is kept out of the schema's import graph on purpose, so
  `pnpm codegen` can emit the SDL without constructing a runtime or reading any env.

## GraphQL (`@repo/api` + `core/src/api`)

- Pothos (code-first) + GraphQL Yoga, served from one route per product at
  `/api/graphql`. Root fields are **flat** — no namespace object types.
- **Two generated artifacts, both committed**: `core/schema.graphql` (emitted from the
  Pothos schema) and `mobile/src/gql/` (graphql-codegen client preset). `typecheck`
  and `build` depend on the `codegen` task; CI fails if either is stale. They are
  committed so a fresh clone can `pnpm dev` without running codegen first.
- `defaultFieldNullability: false` is set in `@repo/api`. Pothos v4 defaults fields to
  _nullable_; without this every field in every product's schema becomes optional.
- Enums read their members from the tuple the domain already declares (`HabitColors`,
  `SmsStatuses`, `SmsChannels`, `SmsDirections`) — never restate the strings.
- Expose helpers (`t.exposeIntList`) reject a `ReadonlyArray`. Use
  `t.field({ type: ["Int"], resolve })`, which is checked covariantly, rather than
  copying the array.
- **Error masking is driven by `originalError`.** A classified client fault is built
  without one and reaches the caller verbatim; anything unclassified carries the
  original and Yoga replaces it with a generic message. Getting this backwards either
  leaks a `DbError`'s SQL or turns every validation failure into "Unexpected error."
  `errors.test.ts` guards both directions.
- GraphQL cannot express refinements like an E.164 pattern, so inputs are decoded a
  second time with Effect Schema. Route those through `decodeInput` (not
  `Schema.decodeUnknownSync` directly) — `runEffect`'s error mapping only sees
  failures that travel through an Effect. Bind each input's two declarations with an
  `$inferInput` → `Schema.Type` assignability check so drift is a typecheck failure.
- **Query depth/cost limiting is deliberately deferred.** The schema currently has no
  object-to-object edges, so it cannot be nested into. The first relation field
  (`Habit.user`, a per-habit list, anything resolving by id inside a list) inherits
  both a DataLoader task and a depth-limiting task.

## GraphQL compatibility (`tooling/schema-compat`)

Installed mobile apps lag the API (store review, EAS Update adoption), so a merged
schema must keep answering the operations older builds send.

- **Deprecate before removing.** Mark a field `deprecationReason` first, ship the
  client that stops using it, and remove it only once mobile adoption allows.
  Removing a deprecated field is still a breaking change and still needs approval.
- **Add, don't change.** Need a different type or a required argument? Add a new
  field (or an optional argument) alongside the old one instead of editing it in place.
  Removing an enum value or input field, or renaming anything, is a removal.
- The `schema-compat` workflow (`.github/workflows/schema-compat.yml`) diffs every
  `apps/*/core/schema.graphql` with GraphQL Inspector and fails on breaking changes.
  The comparison is against the **merge base** of `HEAD` and the target branch (the
  commit the PR's merge commit was built on, or a local branch's fork point), not the
  branch tip, so base commits that landed later never show up as reverted. Base
  schemas and base approvals are both read at that commit. Run it locally with
  `vp run @tooling/schema-compat#compat --base origin/develop`.
- Dangerous changes (e.g. an added enum value, a new default) are listed in the job
  summary but pass. A schema missing on the base is reported as new; a deleted schema
  is breaking. A break inside a type no client can use is downgraded to non-breaking.
  "Can use" is computed by our own `reachableTypes`, not Inspector's: it starts from
  the root types **and every directive's arguments** (executable ones come from client
  operations; type-system ones are included to fail closed) and follows fields,
  arguments, input fields, union members, interface implementations, an object's
  interfaces and the unions containing it (fragment type conditions). Directive
  changes, schema-level changes and anything whose type it can't identify are never
  downgraded.
- **Approving an intentional break**: add one entry per breaking change to
  `.github/schema-breaking-approvals.json` in the same PR. The failing job summary
  prints the entries to paste; fill in each `reason` (empty is rejected):
  `{ "product": "habitual", "type": "FIELD_REMOVED", "path": "Query.habit", "reason": "…" }`.
  Matching on product, type and path is exact and case-sensitive, and **one entry
  approves exactly one change**. Every change has its own path: union members,
  implemented interfaces and directive locations/arguments are addressed as
  `Result.Member`, `Type.Interface`, `@directive.LOCATION` / `@directive.arg`, and any
  other collision gets a `#2` suffix. An exact copy of an entry, or a key repeated
  inside an object, is rejected.
- Only entries **added by the PR** count; entries already at the merge base are
  history and approve nothing, so a stale approval cannot wave through a later PR.
  Leave merged entries in place as the audit trail. **Re-approving** a change that
  comes back: keep the old entry and add a new one for the same target with a new
  `reason`. Two entries for the same target both added by one PR are ambiguous and
  fail the job. A malformed file in the PR fails the job. A malformed file on the base
  only warns, so it cannot block its own repair; while it is broken, a PR entry whose
  values all appear in it counts as stale.
- **Who approves:** a reviewer other than the author, by approving the PR whose
  diff contains the entry. `.github/CODEOWNERS` routes the file to the repo owner.
  The allow-list was chosen over a PR label because GitHub cannot limit labelling
  to reviewers (anyone with triage access can label, and a label leaves no diff).
- An invalid head schema fails outright and is not approvable. An unparseable base
  schema becomes an approvable `BASE_SCHEMA_INVALID` change so a repair PR is never
  locked out. Renaming a product directory reads as a deletion plus a new product.

## Database (`@repo/db` + `core/src/db`)

- Neon Postgres via Drizzle. `@repo/db` is product-agnostic: it exports
  `layerConfig(tag, schema)` and `makeOps(tag)`, and the **product** owns the
  `Context.Tag` so two products are never confusable in an Effect environment.
- One handle, three paths: `db` (HTTP, writes), `read` (HTTP, replica-routed),
  `pool` (WebSocket, the only one that supports interactive transactions). The HTTP
  driver's own `.transaction()` silently degrades to a batch — do not expose it.
- Import drizzle through `@repo/db/orm` and `@repo/db/pg`, not directly, so the
  workspace provably shares one copy of the types.
- **The Metro boundary is load-bearing.** `db/schema.ts` pulls in
  `drizzle-orm/pg-core`, so nothing under `src/db/` may be reachable from
  `core/models` or the root barrel's value exports. The arrow is
  `db/schema.ts -> models/`, never back.
- Migrations are committed under `core/drizzle/` and applied by the manually
  dispatched `migrate.yml` workflow. Never run them in CI.

## Tenancy (`@repo/db` scoping)

- `CurrentTenant` (`{ tenantId, kind: "user" | "org" }`) lives in `@repo/db` (also
  `@repo/db/tenant`, effect-only). `@repo/auth` is the only thing that builds one:
  resolvers wrap programs in `withTenant` / `withUserTenant`, which resolve it from
  the verified session. A tenant id never comes from a GraphQL argument.
- Tenant-owned tables are declared with `tenantScope(table, { column, kind })` in
  `core/src/db/scopes.ts` and accessed only through `scopedQuery` /
  `scopedTransaction`, which add the predicate to every select/update/delete, stamp
  the tenant on inserts, and refuse a row or update naming another tenant. Data-layer
  functions take no owner parameter.
- New tables use `tenantId: tenantColumn()` (`tenant_id`), plus
  `tenantKind: tenantKindColumn()` when either kind can own rows. Existing
  owner-keyed tables (Habitual's `user_id`) name their column in the scope.
- User-owned data uses `withUserTenant`, so an active org never changes whose rows
  are read; a scope's `kind` makes a mismatch fail `FORBIDDEN` rather than compare
  an org id against `user_id`.
- There is no plain `query`. Everything not tenant-scoped — webhooks, identity
  tables, probes — uses `unsafeUnscopedQuery(operation, justification, f)`. Habitual's
  `escape-hatch.test.ts` pins every call site; adding one means editing that list.
- Scoped builders are wrappers, not drizzle builders: drizzle's runtime lets a
  second `.where()` replace the first, so nothing that could drop the predicate is
  exposed — awaiting a statement or its `returning()` yields a frozen `{ then }`,
  never a builder. Update/delete filters must be real `SQL` (an `undefined` from
  `and()` is refused, not widened to the whole tenant). Joins and cross-table SQL go
  through the escape hatch.
- `DbError.reason` is classified from the SQLSTATE anywhere in the cause chain
  (`23505` conflict, `23503`/`23502`/`23514` invalid_request, `42501` forbidden) with
  fixed messages; everything else stays unclassified and masked. `requireRow` turns
  an empty required lookup into `not_found`, identical for missing and foreign rows.
- Row-level security is **not** enabled. It needs a non-owner, non-`BYPASSRLS` role
  (Neon's default `neondb_owner` bypasses policies), its own connection string, and
  `set_config('app.tenant_id', $1, true)` inside every statement's transaction — which
  the HTTP driver cannot do outside a batch. Until then the scoped helpers are the
  enforcement layer.
- Integration tests use `@repo/db/testing` (PGlite, migrated with the committed
  migrations). PGlite boots slowly under load, so its `beforeAll` needs a raised
  `hookTimeout`.

## Auth (`@repo/auth`)

- `AuthContext` is `{ userId, sessionId, orgId, orgRole, orgPermissions, actor,
authMethod, apiKeyId?, plan? }`. Build it with `anonymous`, `sessionAuth` and
  `apiKeyAuth`, never by hand. An API key has `userId: null`: `requireUserId` and the
  `authenticated` scope never pass for one.
- Roles (`owner`/`admin`/`member`) and the permission vocabulary live in
  `@repo/auth/permissions` (client-safe). A role's permissions come from
  `RolePermissions`; a custom Clerk permission claim can only add a name already in
  `Permissions`. `billing:manage` is held by owner and admin. Add new permissions to
  the tuple — GraphQL enum, scopes, labels and key scopes all read it.
- Guards: `requireUserId`, `requireOrg` (UNAUTHENTICATED signed out, FORBIDDEN with
  no active org), `requirePermission(p)`. Pothos scopes: `authenticated`, `org`,
  `permission: "x:y"`; a failed scope is UNAUTHENTICATED for anonymous callers and
  FORBIDDEN otherwise. Scopes are UX; the guard or service is the authority.
- `resolveTenant`/`withTenant` act as the active org when there is one (or the API
  key's org), else the user. User-owned data keeps `withUserTenant`; org-only data
  uses `withOrgTenant`.
- Requests are authenticated by the runtime's `Authenticator`
  (`AuthenticatorWithApiKeysLive` over `AuthConfigLive`, which reads `CLERK_*` and
  `API_KEY_PEPPER` at layer construction). The Clerk client is cached per config.
  Every failure resolves to `anonymous`; a request that _presented_ credentials
  which failed is logged (reason only) and counted on `auth_verification_failures`.
  `createGraphQLContext` never builds the runtime for a credential-less request, so
  `health` still answers with no `DATABASE_URL`.
- API keys: `mso_live_`/`mso_test_` + 32 CSPRNG bytes. Only SHA-256 (or HMAC under
  `API_KEY_PEPPER`) is stored, with prefix and last four; the plaintext is a
  `Redacted` returned once. Scopes must be delegable (`api_keys:manage` and
  `org:delete` never are) and held by the creator. The product supplies an
  `ApiKeyStore`; its `insert` must enforce the per-org cap atomically (Habitual locks
  the organization row). The hash lookup reads the primary, not a replica, so a
  revocation takes effect on the next request.
- `@repo/auth/webhook` is SDK-free: `readSvixHeaders`, `verifySvixSignature`,
  `isFreshSvixTimestamp`, `decodeClerkEvent` are separate so `@repo/webhooks/clerk`
  can wrap them; the route itself is a `defineWebhook`. A product implements `ClerkSyncHandler`; every write is
  version-guarded (upserts need a strictly newer Clerk version, deletions an equal or
  newer one) and deletions are tombstones, so redelivered and reordered events
  converge. Sync never writes `organizations.plan` — billing owns it.
- UI: `@repo/auth/next` (themed Clerk pages, `OrgSwitcher`, server `AuthGate`),
  `@repo/auth/next/middleware` (`createAuthMiddleware`: pages protected, webhooks and
  `/api/graphql` always public), `@repo/auth/expo` (headless hooks over the XState
  flows in `@repo/auth/flows`; screens live in the app so they use its Unistyles
  kit). Every post-sign-in redirect goes through `safeRedirectPath`.

## Messaging (`@repo/sms`)

- Sent.dm adapter behind an `SmsProvider` tag, mirroring `@repo/ai`'s provider
  pattern. `@repo/sms/webhook` is dependency-free on purpose so a route can verify
  a signature without bundling the SDK.
- A message body is a discriminated union — text XOR template — because the
  provider rejects a request carrying both.
- `SentLive` uses `Layer.sync` with an env fallback rather than a strict `Config`
  read: it is merged into `AppLive`, which builds every branch on first use, so a
  missing key must not take down unrelated procedures.
- Delivery webhooks are unordered. Status is advanced only by a rank-guarded upsert
  (`SmsStatusRank`), so a late `sent` can never overwrite a `delivered`.

## Webhooks (`@repo/webhooks`)

- Every webhook route is `export const POST = defineWebhook({ ...adapter, secret,
runtime, handle })`. Adapters: `@repo/webhooks/stripe`, `/sent`, `/clerk`.
  Status codes are fixed there: 501 unconfigured (or `enabled: false`), 400 missing
  signature headers, 413 oversized, 401 invalid or stale signature, 200 `ignored` for
  shapes not modelled (and for a missing event id), 200 `duplicate` when already
  processed, **409 while another delivery holds the claim** (a 200 would stop the
  provider retrying an event nobody finished), 500 only for handler or ledger failures.
- Everything before the claim is pure and runs outside the product runtime, so
  unsigned traffic never builds a layer or touches the database. Adapter throws fail
  closed (401 / ignored), never 500.
- The ledger claims with one `INSERT … ON CONFLICT DO UPDATE`: exactly one concurrent
  delivery wins; `failed` rows and `processing` rows past their lease
  (`DEFAULT_LEASE_SECONDS`, database clock) are re-claimed; settling needs the claim
  token. It stores ids, type, attempts, duplicates, a body SHA-256 and a short error
  summary — never the payload. Handlers must still be idempotent: a crash after side
  effects and before settling is retried.

## Payments (`@repo/payments`)

- `Payments` (`PaymentsLive` reads `STRIPE_SECRET_KEY` at construction; a missing key
  fails the first call with `not_configured`, like `SentLive`). Stripe errors become
  `PaymentsError` with fixed messages; transient ones are retried with backoff under
  one idempotency key. `@repo/payments/model` is the SDK-free subpath for schemas.
- State lives in the product's `billing_customers`, `subscriptions`, `entitlements`,
  keyed by `@repo/db`'s tenant (`tenant_id` + `tenant_kind`) behind a `BillingStore`.
  `organizations.plan` (and so an API key's `AuthContext.plan`) is written only by
  `applySubscription`, in the transaction that derives entitlements. Sessions carry no
  plan; gate with `requirePlan` / `requireEntitlement`, which read the database.
- A webhook's tenant comes from `billing_customers`, linked by `ensureCustomer` before
  any checkout exists — never from Stripe metadata. Subscription rows only move
  forward (`last_event_at`), never leave a terminal status (`canceled`), never change
  tenant; a same-second tie re-fetches from Stripe.
- Checkout and the portal require a signed-in member holding `billing:manage` (API
  keys are refused), take the tenant from the verified org, validate return URLs
  against the allow-list (`NEXT_PUBLIC_APP_URL`, `STRIPE_PORTAL_RETURN_URL`), refuse a
  second subscription (`CONFLICT`) and are rate-limited per tenant.
- Tests use `@repo/payments/testing` (`makeMemoryBillingStore`, `makeFakePayments`).

## AI engine (`@repo/ai`)

- Generic engine + module registry. Products define modules (`defineModule`) in their
  `core` package and register them with `registryLayer([...])`.
- `engine.run(name, input)` dispatches directly; `engine.route({ text })` uses a
  deterministic keyword classifier. Providers are adapters — Anthropic is the default.
- Default model id: `claude-opus-4-8` (`DEFAULT_MODEL`).

## Annotation overlay (`@repo/annotate`) — dev only

- Point-and-comment notes on a running prototype. Core (record schema, client, XState
  machines, gating) at `.`, overlays at `./web` and `./native`, the file-backed API at
  `./server`, transforms at `./babel` (Metro) and `./next` (`withAnnotate`).
- Notes land in `apps/<product>/.prototype/annotations.json` — committed, so the
  builder bot reads them on the branch. Screenshots go to `.prototype/screenshots/`,
  gitignored (they can show user data). The file is excluded from `vp fmt`; its
  serializer owns the layout (sorted by `createdAt`, keys in schema order).
- **Production exclusion is load-bearing and fails closed.** Mount only through
  `AnnotateMount` (`./web/mount`) / `AnnotateNativeMount` (`./native/mount`): each
  gates a dynamic `import()` on a literal `process.env.NODE_ENV` / `__DEV__` so the
  bundler drops the overlay. The route gates its `import("@repo/annotate/server")` the
  same way, and the handler re-checks at runtime (404 under `NODE_ENV=production`, on
  Vercel, or with NODE_ENV unset — `ANNOTATE_DEV_API=1` cannot override any of those).
  The transforms only run for `next dev` / Metro `isDev`. `pnpm annotate:check-bundles`
  (a CI step after Build) fails if overlay, store or `data-source` strings ship.
- The dev API refuses non-local Host headers (DNS rebinding), cross-origin browser
  requests, and — when `ANNOTATE_DEV_TOKEN` is set — requests without
  `x-annotate-token`. Payloads go through the Effect Schema with excess keys rejected;
  ids must be UUIDs; every path resolves inside `.prototype/` and screenshots are named
  from the id and magic-byte sniffed.
- `./babel` and `./next/loader` are CommonJS with JSDoc types on purpose: Babel and
  Turbopack `require()` them in plain Node, and packages here have no build step.
- Native hit-testing uses React Native's dev element inspector
  (`react-native/src/private/.../getInspectorDataForViewAtPoint`) and reads
  `testID`/`nativeID`/`data-source` off the fiber chain. The mount must be the **last
  child of the root view** — the inspector searches the overlay's siblings. Both are
  private RN surfaces: re-check `native/inspector.ts` on React Native upgrades.

## Tooling

- **oxlint** and **oxfmt** via `vp lint` / `vp fmt`, configured in the root
  `vite.config.ts` `lint`/`fmt` blocks (no rc files — Vite+ recommends against them).
  Run `pnpm format:fix` before committing.
- **Vitest** via `vp test`, driven entirely by the root `vite.config.ts`
  `test.projects` globs. Packages define **no** test script and no vitest dependency —
  any workspace package with `*.test.ts` files is picked up automatically, so new
  packages are covered from birth.
- **Property-based / adversarial tests** use `fast-check` (root devDependency) in
  `*.fuzz.test.ts` files beside the code. `vp test` runs them at 100 cases each;
  `pnpm test:fuzz` (its own CI job) runs only them at `FUZZ_RUNS` (default 1000).
  Read the count with `fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) })`
  and `await` every `fc.assert` — in v5 it returns a promise, and an unawaited
  failure surfaces as an unhandled rejection instead of a failed test. Any boundary
  an attacker reaches (webhooks, GraphQL inputs, error masking) gets a fuzz file,
  and a counterexample it finds is pinned as a plain unit test alongside the fix.
- **Task running** is `vp run` (Vite Task). Tasks needing `dependsOn`, env cache keys,
  or output restoration are defined in a deployable's `vite.config.ts` `run.tasks`
  (and removed from `package.json` — a name cannot exist in both). Plain scripts
  (`dev`, `clean`, `db:*`) stay in `package.json`, uncached, with a full environment.
  Inputs are fingerprinted automatically (actual file reads, across workspace
  packages), so there is no `^topo`-style synthetic task and no manual `inputs` globs.
  Cached tasks run with a **filtered environment** — see Environment below.
- **Mutation testing** is StrykerJS via `pnpm test:mutation` (`tooling/mutation`), run
  on PRs by the separate `mutation.yml` workflow for changed production sources in the
  packages listed in `tooling/mutation/src/targets.ts`. It is report-only
  (`breakThreshold: null`) during the baseline. Stryker stays on 9.x: 10.x needs Babel 8,
  which pnpm hoists to the root and resolves as the `@babel/core` peer of Next and
  React Native. It runs Vitest through its own `vitest.stryker.config.ts`, because the
  root config's `test.projects` globs resolve against Stryker's sandbox and match nothing.
  That config merges the target package's own `vite.config.ts`, so put a package's test
  settings there (as `@repo/api` does for Pothos) and they apply to both runners.
  Keep `vitest.related: false` and the config's setup file: together they make files no
  test imports report NoCoverage, where Stryker would otherwise abort or call them
  Survived. `mutate` entries escape globs with character classes, never backslashes,
  because Stryker rewrites every `\` to `/`.
- TypeScript configs are in `tooling/typescript`. `declaration` is off (packages are
  consumed as source, never emitted).

## Environment

- **One `.env` per deployable**, not one per repo: `apps/<product>/api/.env` and
  `apps/<product>/mobile/.env`. Both are gitignored and generated — edit values in
  Infisical, then `pnpm factory sync <product>`.
- Variable **names are identical across products** (`MONGODB_URI`, never
  `ACME_MONGODB_URI`). Isolation comes from _which file_ an app loads, which is why
  nothing in `packages/*` needs to know a product exists. Don't add product prefixes.
- Each app's `build` task declares its vars in its `vite.config.ts`
  (`run.tasks.build.env`). Cached tasks run with a **filtered environment**: only
  listed vars (fingerprinted into the cache key) plus vp's common set (`CI`,
  `NEXT_*`, `PATH`, …) reach the task. Add a new var to the list or the cache will
  span changes to it — and the build won't see it at all. `.env` files need no
  declaration; they're read from disk and fingerprinted as file inputs.
- Env vars are validated with `@t3-oss/env`. Never read `process.env` directly in app
  code — import from `~/env`.
- The root `.env.factory` is different in kind: org-level tokens the **factory**
  authenticates with to create resources. Never copy one into an app's `.env`.

## The project factory (`tooling/factory`)

- `pnpm factory new <product>` scaffolds the code (by calling `pnpm gen product`) and
  then provisions a real project in each third-party service, wiring the credentials
  back into the app. `plan` / `apply` / `verify` / `sync` / `destroy` are the rest.
- One **driver** per service in `src/drivers/`, all implementing the `Driver` contract
  in `src/driver.ts`. Drivers are plain async — the factory is build-time tooling with
  no service graph, so the Effect rule above does not apply to it.
- Rules a new driver must hold to: `apply` is lookup-then-create keyed on
  `resourceName(ctx)` so re-running is a no-op; `plan` never writes; `statePatch`
  carries resource ids only (a secret-shaped value is rejected at write time, since
  `state.json` is committed); every env var the driver can produce is declared in
  `outputs` so the runner can catch two drivers claiming one variable.
- Ordering is derived from `dependsOn`, not declaration order. Disabling a service in
  the manifest prunes its edges, so the graph still resolves.
- Two drivers are **CLI-backed rather than HTTP**, deliberately: `expo` (no stable
  public REST surface) and `clerk` (Platform API is beta, and `clerk env pull` is the
  only way to read an instance's keys). Both auth via an env var passed to the child.
- `clerk` and `anthropic` **degrade instead of failing**: they declare no required
  `credentials`, and emit a `ManualStep` when the optional token is absent. Preserve
  that shape — a driver that is merely unconfigured should not block the graph.
- Anthropic API keys are console-only and stay manual. Stripe provisions into the one
  existing account, tagged by metadata — the driver never creates Stripe accounts.
- `src/drivers/index.test.ts` guards the graph (cycles, output collisions, ordering)
  without needing any credentials. Keep it passing when adding a driver.

## Mobile (Expo + Unistyles)

- Styling is **Unistyles v3**, not NativeWind. Theme is registered once in
  `src/theme/unistyles.ts`, imported by the `index.ts` entry (`main`) **before**
  `expo-router/entry`. Importing it only from `_layout.tsx` is not enough: Expo Router
  evaluates route modules first in release builds, and the app opens on a blank screen.
- Breakpoints are intentionally **not** registered (keeps style types assignable to RN).
- Data layer is **Apollo Client**, mounted by `ApiProvider` in `src/lib/api.tsx`; the
  Clerk session token is attached with a `SetContextLink`. Operations live in
  `src/lib/queries.ts` and are typed by `~/gql`, generated by `pnpm codegen`.
- Import **values** from client-safe subpaths (e.g. `@habitual/core/models`) so Metro
  never bundles server code (drizzle, the Neon driver, the Sent SDK) into the app.
  Nothing in the app imports the `@habitual/core` root barrel any more — the wire
  contract arrives through generated GraphQL types instead of an inferred router type.
- New arch is default (SDK 57). Unistyles needs `react-native-nitro-modules` +
  `react-native-edge-to-edge`.

## Mobile UI tests (Maestro)

- Flows live in `apps/<product>/mobile/.maestro/` (top-level `*.yaml`; shared steps in
  `subflows/`). A PR that significantly changes a mobile screen adds or updates a Flow;
  QA reviews it. How to run and author them: `apps/habitual/mobile/.maestro/README.md`.
- Select by `testID` where text is dynamic, make data unique per run, and assert the
  resulting state rather than a screen closing.
- `maestro.yml` validates Flows with `@tooling/maestro` (`flows check`), then runs them
  on an Android emulator against a release APK with no `EXPO_PUBLIC_*` keys, so Flows
  must pass with the relaxed auth gate and no API. The e2e job is **report-only**
  (`continue-on-error`, not required) during the pilot; it uploads an `.mp4`,
  screenshots and the JUnit report. `workflow.test.ts` guards its security shape.

## Scaffolding

- `pnpm gen product` / `pnpm gen package` — plain Plop (`tooling/generators/plopfile.ts`,
  run by `tooling/generators/cli.ts` under tsx); templates in `tooling/generators/templates`.
  Keep templates in sync with the patterns proven in `apps/habitual`.
- `gen product` produces **files only, no side effects**. `pnpm factory new` wraps it
  and adds the remote resources, so templates stay the single source of truth.
- Mobile routes live in `mobile/src/app/` (matching `~/* -> ./src/*` and the Unistyles
  babel `root: "src"`), not a top-level `app/`.
- Every generated api app takes its dev port from the manifest's `devPort`, allocated
  at creation. Never hardcode 3000 in a template — two products must run at once.
