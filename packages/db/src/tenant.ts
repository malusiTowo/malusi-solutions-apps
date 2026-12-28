import { Context, Data, Effect, Either, Option, ParseResult, Schema } from "effect";
import { dual } from "effect/Function";

/**
 * The tenant a request acts for, and the only value the scoped query helpers ever
 * compare a tenant column against.
 *
 * Kept free of drizzle and the Neon drivers (it is also exported as
 * `@repo/db/tenant`) so `@repo/auth` can provide it without pulling a database
 * client into its graph.
 *
 * A tenant is resolved server-side from the verified auth context and nothing
 * else: `kind: "user"` carries the same id `requireUserId` returns, `kind: "org"`
 * the verified organization id. A value taken from client input must never reach
 * `CurrentTenant`.
 */

export const TenantKinds = ["user", "org"] as const;
export type TenantKind = (typeof TenantKinds)[number];

/** Clerk ids are well under this; the cap only bounds what a bad caller can send. */
export const MAX_TENANT_ID_LENGTH = 255;

/**
 * Characters no identity provider puts in an id, and that would let two ids look
 * identical while comparing different: every control character (`Cc`: C0, DEL and
 * C1), every format character (`Cf`: zero-width space/joiners, word joiner, BOM,
 * soft hyphen, bidi overrides) and the line/paragraph separators.
 *
 * Lone UTF-16 surrogates (`Cs`; with the `u` flag a valid pair is one astral code
 * point and does not match) are refused too: UTF-8 cannot encode them, so the
 * driver sends each as U+FFFD and every such id would address the same tenant.
 */
const INVISIBLE_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u;

/**
 * Compared byte-for-byte, so ids differing only by case or padding are different
 * tenants. Padding is rejected rather than trimmed: an id that needs trimming did
 * not come from the identity provider, and silently normalising it would let two
 * spellings address one tenant.
 */
export const TenantId = Schema.String.pipe(
  Schema.minLength(1),
  Schema.maxLength(MAX_TENANT_ID_LENGTH),
  Schema.filter((id) => id.trim() === id, {
    message: () => "tenant id must not have surrounding whitespace",
  }),
  Schema.filter((id) => !INVISIBLE_CHARACTERS.test(id), {
    message: () =>
      "tenant id must be well-formed and contain no control, format or separator characters",
  }),
  Schema.brand("TenantId"),
);
export type TenantId = typeof TenantId.Type;

export const Tenant = Schema.Struct({
  tenantId: TenantId,
  kind: Schema.Literal(...TenantKinds),
});
export interface Tenant {
  readonly tenantId: string;
  readonly kind: TenantKind;
}

const _tenantSchemaAgrees: (decoded: typeof Tenant.Type) => Tenant = (decoded) => decoded;

/**
 * Raised when a scoped operation cannot establish, or would step outside, the
 * current tenant. `reason` uses the names `@repo/api` already maps to transport
 * codes, and `message` is fixed per reason so a denial never echoes the tenant id
 * or the value that was rejected.
 */
export type TenantErrorReason = "unauthenticated" | "forbidden";

export class TenantError extends Data.TaggedError("TenantError")<{
  readonly reason: TenantErrorReason;
  /** Internal detail for logs and tests. Never sent to the caller. */
  readonly detail: string;
}> {
  override get message(): string {
    return this.reason === "unauthenticated" ? "Not authenticated" : "Forbidden";
  }
}

/** Effect service carrying the tenant of the current request. */
export class CurrentTenant extends Context.Tag("@repo/db/CurrentTenant")<CurrentTenant, Tenant>() {}

const decodeTenant = Schema.decodeUnknownEither(Tenant);

/** Validate an untrusted tenant value, failing closed with `forbidden`. */
export const makeTenant = (value: unknown): Effect.Effect<Tenant, TenantError> =>
  Either.match(decodeTenant(value), {
    onLeft: (error) =>
      Effect.fail(
        new TenantError({
          reason: "forbidden",
          detail: `invalid tenant: ${ParseResult.TreeFormatter.formatErrorSync(error)}`,
        }),
      ),
    onRight: (tenant) => Effect.succeed(tenant),
  });

/**
 * Run `effect` as `tenant`. The value is validated first, so a malformed tenant
 * fails before any query is built rather than being compared against a column.
 */
export const provideTenant: {
  (
    tenant: Tenant,
  ): <A, E, R>(
    effect: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | TenantError, Exclude<R, CurrentTenant>>;
  <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    tenant: Tenant,
  ): Effect.Effect<A, E | TenantError, Exclude<R, CurrentTenant>>;
} = dual(
  2,
  <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    tenant: Tenant,
  ): Effect.Effect<A, E | TenantError, Exclude<R, CurrentTenant>> =>
    Effect.flatMap(makeTenant(tenant), (valid) =>
      Effect.provideService(effect, CurrentTenant, valid),
    ),
);

/**
 * The current tenant, re-validated, for an operation on data owned by one of
 * `kinds`. Fails closed:
 *
 * - `unauthenticated` when no tenant was provided at all. The type of every scoped
 *   helper already requires `CurrentTenant`, so this guards the runtime, not the
 *   compiler: a cast, or a context assembled by hand, cannot open a scoped query.
 * - `forbidden` when the tenant is malformed, or is of a kind the data does not
 *   belong to — a user-scoped table must never be compared against an org id.
 */
export const requireTenant = (
  kinds: ReadonlyArray<TenantKind> = TenantKinds,
): Effect.Effect<Tenant, TenantError, CurrentTenant> =>
  Effect.serviceOption(CurrentTenant).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () =>
          Effect.fail(new TenantError({ reason: "unauthenticated", detail: "no current tenant" })),
        onSome: makeTenant,
      }),
    ),
    Effect.filterOrFail(
      (tenant) => kinds.includes(tenant.kind),
      (tenant) =>
        new TenantError({
          reason: "forbidden",
          detail: `tenant kind "${tenant.kind}" cannot access data owned by ${kinds.join("/")}`,
        }),
    ),
  );
