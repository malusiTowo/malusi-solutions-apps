# Malusi Solutions — Apps Monorepo

A pnpm + Vite+ **project factory** for Malusi Solutions products (mobile, web,
and future platforms). It is built around reusable **logic bricks**, and
`pnpm factory new <name>` produces not just the code but a real project in every
third-party service the product needs — database, auth, payments, email, analytics,
errors, hosting, DNS — with the credentials already wired in.

The first product is **Habitual** — a dark, gamified, AI-powered habit tracker. The
company website lives here too, in [`apps/mso-site`](apps/mso-site/api/README.md).

## Stack

| Concern              | Choice                                                        |
| -------------------- | ------------------------------------------------------------- |
| Monorepo             | pnpm workspaces + Vite+ (`vp` — task runner, lint, fmt, test) |
| Language             | TypeScript (strict)                                           |
| Business logic       | Effect TS                                                     |
| Data                 | Neon Postgres + Drizzle ORM (wrapped in Effect)               |
| API                  | GraphQL (Pothos + Yoga), served from each product's Next app  |
| Auth                 | Clerk                                                         |
| Payments             | Stripe                                                        |
| Email                | Resend + react-email                                          |
| Analytics            | PostHog (web + native)                                        |
| AI                   | Provider-agnostic engine (`@repo/ai`) — Anthropic by default  |
| Messaging            | Sent.dm via `@repo/sms` — SMS · WhatsApp · RCS                |
| Mobile               | Expo + expo-router + Unistyles                                |
| Web                  | Next.js 16 + Tailwind v4 + shadcn/ui                          |
| Errors               | Sentry                                                        |
| Secrets              | Infisical (source of truth) → per-app `.env`                  |
| Infra / hosting      | Vercel · Neon · Cloudflare DNS · EAS                          |
| Provisioning         | `tooling/factory` — a driver per service, plain TS            |
| Env                  | `@t3-oss/env` (validated), one `.env` per deployable          |
| Lint / Format / Test | oxlint · oxfmt · Vitest — all via Vite+ (`vp`)                |

## Layout

```
apps/
  habitual/
    core/     @habitual/core — all product logic (models, GraphQL schema, AI modules)
    api/      @habitual/api  — Next.js: hosts /api/graphql + Stripe webhooks + landing page
    mobile/   @habitual/mobile — Expo app
  mso-site/   the Malusi Solutions company website — see apps/mso-site/api/README.md
    core/     @mso-site/core — content, contact form logic
    api/      @mso-site/api  — Next.js: the site's pages and form endpoint
packages/     generic logic bricks — no product-specific code
  api  auth  db  design  ui  ai  analytics  email  payments  notifications  sms  webhooks
  annotate     dev-only point-and-comment overlay for prototypes (web + native)
tooling/
  typescript/  shared tsconfigs
  factory/     the project factory — provisioning drivers + `pnpm factory` CLI
  generators/  file scaffolding (pnpm gen — plain Plop)
  mutation/    StrykerJS mutation testing — `pnpm test:mutation`
```

Per product, the factory also writes:

```
apps/<product>/
  product.manifest.ts        which services this product wants (committed)
  .factory/state.json        remote resource ids — no secrets (committed)
  .factory/manual-steps.md   the punch-list for providers with no create API
  api/.env  mobile/.env      credentials (gitignored, generated)
  api/vite.config.ts  mobile/vite.config.ts   that app's tasks + env cache keys
```

**Boundary rule:** `packages/*` are generic and never import from `apps/*`. Anything
product-specific ("habit", "streak", "coach") lives in that product's `core` package.

## Getting started

```bash
pnpm install
cp .env.factory.example .env.factory   # org tokens the factory provisions WITH

# run the Habitual API (Next.js) — http://localhost:3000
pnpm --filter @habitual/api dev

# run the Habitual mobile app (Expo)
pnpm --filter @habitual/mobile dev
```

Each deployable reads its own `.env` (`apps/<product>/api/.env`,
`apps/<product>/mobile/.env`) — see [Environment](#environment). Both are generated;
`pnpm factory sync <product>` writes them from Infisical.

## Common commands

```bash
pnpm typecheck     # vp run: tsc across all workspaces, cached (runs codegen first)
pnpm lint          # vp lint (oxlint)
pnpm format        # vp fmt --check   (pnpm format:fix to write)
pnpm test          # vp test (Vitest, all packages from the root config)
pnpm test:fuzz     # only *.fuzz.test.ts (fast-check), at FUZZ_RUNS=1000 by default
pnpm test:mutation # StrykerJS on @repo/api + @repo/sms — see Mutation testing below
pnpm codegen       # schema.graphql from Pothos, then typed documents for mobile
pnpm build         # vp run: Next build + Expo export, cached
pnpm annotate:check-bundles   # after build: no dev annotation code in production output
```

Both codegen artifacts — `apps/<product>/core/schema.graphql` and
`apps/<product>/mobile/src/gql/` — are **committed**, so a fresh clone can run
`pnpm dev` without generating anything first. CI fails if they drift from the schema.

After `pnpm gen product`, run `pnpm codegen` (the new app has no generated types yet)
and `pnpm format:fix` (oxfmt sorts `package.json` dependencies, and where the
product's own `@<name>/core` sorts depends on its name, so no template can be
pre-sorted correctly for every product).

## New product in 10 minutes

This repo is a **project factory**: it creates the code _and_ a real project in each
third-party service, then wires the credentials back into the app.

```bash
pnpm factory new acme      # scaffold apps/acme, then provision everything
```

That one command:

1. scaffolds `apps/acme/{core,api,mobile}` (via `pnpm gen product`) on a free dev port,
2. writes `apps/acme/product.manifest.ts` declaring which services the product wants,
3. creates a GitHub repo, an Infisical project, a Neon Postgres project, a Vercel
   project linked to the repo, Sentry projects for web and mobile, a PostHog project,
   a Resend domain + key, Cloudflare DNS, an EAS project, a Clerk application, Stripe
   Products/Prices/webhook, and (opt-in) a Sent.dm delivery webhook,
4. stores every credential in Infisical and fans it out to `api/.env`, `mobile/.env`,
   Vercel project env, GitHub Actions secrets and EAS env vars,
5. prints a short checklist for anything no provider exposes an API for.

```bash
pnpm factory plan acme       # what would change; touches nothing
pnpm factory apply acme      # provision (idempotent — safe to re-run)
pnpm factory verify acme     # health-check every credential for real
pnpm factory sync acme       # pull Infisical -> the two .env files
pnpm factory destroy acme --yes
```

Add `--env=preview` or `--env=prod` to target another environment; `dev` is the default.

### What is and isn't automated

| Automated                                                                                                                                        | Manual (no create API)                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| GitHub, Infisical, Neon, Vercel, Sentry, PostHog, Resend, Cloudflare, Expo/EAS, Clerk application, Stripe Product/Price/webhook, Sent.dm webhook | Anthropic API key (console only) · Sent.dm API key (dashboard only) |

Manual steps never block `apply` — the rest of the graph provisions regardless, the
steps land in `apps/<product>/.factory/manual-steps.md` with deep links, and re-running
`apply` picks up whatever you pasted into Infisical.

**Clerk** needs `CLERK_PLATFORM_API_KEY` (Platform API, beta) and the `clerk` CLI on
`PATH`. With it, the factory creates one Clerk application per product and pulls that
instance's keys. Without it, Clerk degrades to a manual step rather than failing.
`dev` and `preview` share the application's development instance; `prod` uses its
production instance, and picks up `domain` from the manifest if set.

**Stripe** provisions into your existing account — it never creates accounts. Each
product's Product / Price / webhook endpoint is tagged
`malusi_factory_product: <product>-<env>`, so objects stay attributable in one
dashboard. Sandboxes would give real key isolation but are capped at five and are
test-mode only; a separate account per product is dashboard-only and is Stripe's
one-per-legal-entity model.

### Prerequisites

Fill in `.env.factory` (see `.env.factory.example`). A driver whose token is missing is
skipped with a clear message and blocks only its dependents, so you can start with two
or three services and add the rest later. The `gh`, `eas`, `infisical` and `clerk`
CLIs must be on `PATH`.

Prefer just the code, with no remote resources? `pnpm gen product` still works
standalone, and `pnpm gen package` scaffolds a new generic brick under `packages/`.

## Database

Neon Postgres with Drizzle. `@repo/db` is generic — it owns the connection and the
Effect wrapper and names no table; each product declares its own `Database` tag and
schema in `core/src/db/`.

One handle exposes all three access paths, and the choice matters:

| Handle | Endpoint  | Use for                                                        |
| ------ | --------- | -------------------------------------------------------------- |
| `db`   | HTTP      | writes and one-shot reads; one round-trip, no session          |
| `read` | HTTP      | reads; routed to a replica when `DATABASE_REPLICA_URLS` is set |
| `pool` | WebSocket | interactive transactions — the only handle that supports them  |

Tenant-owned tables are queried through a scope, never with a hand-written owner
filter. The scope adds the tenant predicate to every statement and stamps the tenant
on inserts; the tenant itself comes from the verified session via `withUserTenant`
(or `withTenant`) in the resolver:

```ts
// core/src/db/scopes.ts
export const habitScope = tenantScope(habits, { column: "userId", kind: "user" });

// core/src/db/habits.ts
export const listHabits = () =>
  scopedQuery("habit.list", habitScope, (t) => t.select().orderBy(desc(habits.createdAt)));

// core/src/api/habit.ts
resolve: (_parent, _args, ctx) => runEffect(ctx, withUserTenant(listHabits()));
```

Paths that legitimately cross tenants (webhooks, identity tables) use
`unsafeUnscopedQuery(operation, justification, f)`, so every one is greppable.

Migrations live in `apps/<product>/core/drizzle/` and are committed:

```bash
pnpm --filter @habitual/core db:generate   # diff the schema -> a new .sql file
pnpm --filter @habitual/core db:migrate    # apply (uses DATABASE_URL_UNPOOLED)
pnpm --filter @habitual/core db:studio     # browse
pnpm --filter @habitual/core db:seed       # demo data, idempotent
```

`db:generate` needs no database. Production migrations run from the manually
dispatched `.github/workflows/migrate.yml`, never from CI or a Vercel build — CI has
no database and `next build` must never need one.

For local work, give each developer their own Neon branch
(`neonctl branches create --name dev-$(whoami)`) rather than sharing one: the HTTP
driver only speaks to a Neon endpoint, so there is no plain local Postgres fallback.

## Messaging

`@repo/sms` wraps [Sent.dm](https://docs.sent.dm) — one API for SMS, WhatsApp and RCS
with routing and fallback handled upstream. It is opt-in per product (`sent` in the
manifest, `@repo/sms` in the product's dependencies, `SentLive` in `AppLive`).

A body is either free-form text or a template, never both, and the type makes the
invalid combination unrepresentable:

```ts
yield * provider.send({ to: ["+27831234567"], body: text("Your code is 4291"), idempotencyKey });
```

Delivery status arrives by webhook at `/api/webhooks/sent`. `@repo/sms/webhook` verifies
the HMAC signature and decodes the event; the product upserts it into `sms_messages`
under a rank guard, so redelivered and out-of-order events converge on the right status
rather than overwriting a `delivered` with a late `sent`.

## Webhooks and billing

Every webhook route is a `defineWebhook` from `@repo/webhooks`: it verifies the
signature, records the event in the product's `webhook_events` ledger and runs the
handler once, however often the provider redelivers. Stripe events sync into
`subscriptions` and `entitlements` through `@repo/payments`; owners and admins start a
checkout or open the billing portal with the `createCheckoutSession` and
`createBillingPortalSession` mutations, and resolvers gate paid features with
`requirePlan` / `requireEntitlement`.

## Auth and organizations

`@repo/auth` gives every product Clerk sessions with organizations, roles and
permissions, organization API keys for machine callers, and a Clerk → database sync.
Resolvers opt in per field with Pothos scopes:

```ts
builder.queryField("invoices", (t) =>
  t.withAuth({ permission: "billing:manage" }).field({
    type: [InvoiceType],
    resolve: (_p, _a, ctx) => runEffect(ctx, withOrgTenant(listInvoices())),
  }),
);
```

API keys are sent as `x-api-key: mso_live_…` or `Authorization: Bearer mso_live_…` and
act only for their organization, with only their scopes. Owners and admins manage them
at `/account` (Habitual) or through the `createApiKey` / `revokeApiKey` mutations; the
secret is returned once and never stored.

Clerk dashboard steps per product (not automated):

1. Enable **Organizations**. Optionally add an `org:owner` role; `org:admin` already
   holds every permission except `org:delete`.
2. Add a webhook endpoint at `<api url>/api/webhooks/clerk`, subscribed to `user.*`,
   `organization.*` and `organizationMembership.*`, and store its signing secret as
   `CLERK_WEBHOOK_SIGNING_SECRET`.
3. Optionally store the instance's JWT public key as `CLERK_JWT_KEY` (networkless
   verification) and the web origins as `CLERK_AUTHORIZED_PARTIES`.
4. Set `API_KEY_PEPPER` before the first key is issued, if you want one.

## Prototype annotations

In development every product carries a point-and-comment overlay (`@repo/annotate`).
On the web, press **Alt+Shift+A** (or the floating **Annotate** button), hover to
highlight, click to comment. On mobile, tap **Annotate**, then tap an element. Each
note records the route, a locator (selector / `data-testid` on web, `testID` /
`nativeID` on native), the element's box, a screenshot, and the `file:line` the dev
transforms stamped as `data-source` — so the builder bot can go straight to the code.

Notes are written by the api dev server to `apps/<product>/.prototype/annotations.json`
(committed) through `/api/dev/annotations`; screenshots stay local in
`.prototype/screenshots/`. The overlay, the transforms and the API exist only in
development: production builds drop them, the route answers 404 in production and on
Vercel, and CI scans the build output to prove it. For a phone on your LAN, point
`EXPO_PUBLIC_ANNOTATE_API_URL` at your machine and set a shared `ANNOTATE_DEV_TOKEN` /
`EXPO_PUBLIC_ANNOTATE_TOKEN`.

## Environment

There is **no root `.env`**. Each deployable owns its own:

```
apps/<product>/api/.env       server secrets   (gitignored, generated)
apps/<product>/mobile/.env    EXPO_PUBLIC_*    (gitignored, generated)
.env.factory                  org tokens the FACTORY uses to create resources
```

Variable names are deliberately **not** prefixed per product — `DATABASE_URL` means this
app's database. Isolation comes from which file an app loads, which is why nothing in
`packages/*` has to know a product exists.

Infisical is the source of truth (one project per product; `dev`/`preview`/`prod`;
folders `/api` and `/mobile`). Edit values there, then `pnpm factory sync <product>`.
Local keys the factory doesn't own — a LAN IP for `EXPO_PUBLIC_API_URL`, say — survive
a sync.

## Mutation testing

Coverage shows which code ran, not whether a test would notice it breaking.
[StrykerJS](https://stryker-mutator.io/) makes small changes ("mutants") to production
code and reruns the related tests; a mutant that no test fails on points to a missing
or weak assertion. It covers `@repo/api` and `@repo/sms` (the list lives in
`tooling/mutation/src/targets.ts`), using the Vitest runner and the TypeScript checker.

```bash
pnpm test:mutation                          # every production source in both packages
pnpm test:mutation --package @repo/sms      # one package
pnpm test:mutation --since origin/develop   # only files changed since the merge base
```

Reports land in `reports/mutation/<package>/mutation.{html,json}` (gitignored). A full
run takes about two minutes per package on a GitHub-hosted runner and roughly ten on a
two-core machine, most of it in the TypeScript checker.

**What is mutated.** Production sources only: `src/**/*.ts`, excluding `*.test.ts`
(and so `*.fuzz.test.ts`), `*.d.ts` and `*.gen.ts`. Mutants that do not type-check are
reported as _compile errors_ by the checker and count neither for nor against the
score. The fuzz tests stay in the test run, at their default `FUZZ_RUNS=100`, because
they kill mutants the example tests miss; their random seeds mean a score can move by
a point or two between identical runs.

Stryker runs Vitest from a sandbox copy of each package with
`tooling/mutation/vitest.stryker.config.ts`, which layers the harness settings over
the package's own `vite.config.ts` (or `vitest.config.*`). Package-level test settings,
such as `@repo/api` inlining Pothos so it shares one copy of `graphql` with the tests,
apply to mutation runs exactly as they do under `vp test`.

Every test in the package runs in Stryker's initial (dry) run, not only tests that
import a mutated file, so a run over files no test imports reports their mutants as
_no coverage_ instead of aborting with "No tests were executed". A Vitest setup file
(`tooling/mutation/vitest.stryker.setup.ts`) works around a Stryker Vitest-runner gap:
when no test loads any mutated file, the dry run reports no coverage data at all, and
Stryker would otherwise run every mutant against every test and call them _survived_.

Changed files are handed to Stryker as exact patterns, with glob characters wrapped in
character classes (`src/[id].ts` becomes `src/[[]id[]].ts`). Stryker cannot be made to
select a name containing a backslash, a hidden (`.`) path segment, or a comma list in
braces (`{a,b}`), so such files are listed as _not mutated_ in the job summary and
flagged with a warning rather than mutated wrongly or dropped silently.

**In CI** (`.github/workflows/mutation.yml`, on PRs into `main`, `develop` and
`staging`), the job mutates only the production sources the PR changes in the target
packages, and passes with "nothing to mutate" when there are none. A change to the
harness itself (`tooling/mutation/` or the workflow) mutates everything instead. The
HTML and JSON reports are uploaded as the `mutation-reports` artifact (kept 14 days).
The job summary lists the score per package and per file, then surviving and uncovered
mutants in separate sections, each capped at 50 per package, so untested code never
pushes the survivors out.

**Report-only for now.** Every package's `breakThreshold` is `null`, so a low score
never fails the job. A Stryker crash or configuration error still does; the other
packages still run, and the summary marks the crashed one as failed.

### Baseline

Full runs on `develop` at `dea037c`, 28 December 2026:

| Package     |  Score | Killed | Timeout | Survived | No coverage | Compile errors | Mutants |
| ----------- | -----: | -----: | ------: | -------: | ----------: | -------------: | ------: |
| `@repo/api` | 47.19% |     42 |       0 |        4 |          43 |             72 |     161 |
| `@repo/sms` | 29.92% |     38 |       0 |       25 |          64 |            152 |     279 |

The low totals are mostly untested files, not weak assertions. In `@repo/api`,
`errors.ts` scores 95.83% and `builder.ts` 94.44%; `context.ts` scores 40% with 3
survivors, and `plugins.ts` and `yoga.ts` have no tests. In `@repo/sms`, `webhook.ts`
scores 67–71% with 15–17 survivors, and `providers/sent.ts` has no tests.

`@repo/sms` sources have not changed since mutation testing was added, and its runs
have scored between 29.92% and 31.50%: a mutant or two moves between killed, timed out
and survived with the fuzz tests' random seeds. The table keeps the lowest figure, so
set thresholds a couple of points below it. `@repo/api` was 30.26% before `develop`
added tests for `builder.ts` and `context.ts`.

### Enforcing a minimum score

After the baseline period, once the surviving mutants have been reviewed and tests
added:

1. Set `breakThreshold` for each package in `tooling/mutation/src/targets.ts` to the
   agreed minimum, at or a little below its baseline. A score below it makes Stryker,
   and therefore the job, exit 1.
2. Ask a repo admin to add the `mutation` check to the required status checks for
   `develop` in branch protection. A PR cannot change that setting.

To unblock PRs quickly, set the thresholds back to `null` or remove the required check.

## Mobile ops (EAS)

`apps/*/mobile/eas.json` defines `development` / `preview` / `production` build profiles
with EAS Update (OTA) channels. The `expo` driver runs `eas init` (which writes
`extra.eas.projectId` into `app.config.ts`) and pushes each environment's
`EXPO_PUBLIC_*` values as EAS environment variables, so a build gets the same config as
local. Store submission credentials are added when you first run `eas submit`, which
prompts for anything missing.
