import { type CurrentTenant, provideTenant, type Tenant, type TenantError } from "@repo/db/tenant";
import { Effect } from "effect";
import {
  CurrentUser,
  type ForbiddenError,
  requireOrg,
  requireUserId,
  UnauthorizedError,
} from "./context";

/**
 * Where a request's `CurrentTenant` comes from. `@repo/db` owns the tenant and
 * enforces it; this module is the only place that decides which tenant a verified
 * auth context acts as, so a tenant can never be built from client input.
 *
 * Resolution is lazy — a program is wrapped with `withTenant`/`withUserTenant`
 * rather than `runEffect` providing a tenant up front — so an anonymous field that
 * touches no tenant data (`dbPing`) still runs, while anything that does fails with
 * `UNAUTHENTICATED` before a query is built.
 */

/** The signed-in user as a tenant. Its id is exactly what `requireUserId` returns. */
export const resolveUserTenant: Effect.Effect<Tenant, UnauthorizedError, CurrentUser> = Effect.map(
  requireUserId,
  (userId): Tenant => ({ tenantId: userId, kind: "user" }),
);

/**
 * The organization as a tenant: a session's verified active `org_id`, or the
 * organization an API key is bound to. A signed-in user with no active org fails
 * with `FORBIDDEN`.
 */
export const resolveOrgTenant: Effect.Effect<
  Tenant,
  UnauthorizedError | ForbiddenError,
  CurrentUser
> = Effect.map(requireOrg, (org): Tenant => ({ tenantId: org.orgId, kind: "org" }));

/**
 * The tenant the request acts for: the organization when one is active (or the
 * caller is an API key), otherwise the signed-in user.
 *
 * Data owned by users (Habitual's) should use `withUserTenant`, so that switching
 * an organization never changes whose rows it reads.
 */
export const resolveTenant: Effect.Effect<Tenant, UnauthorizedError, CurrentUser> = Effect.flatMap(
  CurrentUser,
  (auth): Effect.Effect<Tenant, UnauthorizedError> => {
    if (auth.orgId) return Effect.succeed({ tenantId: auth.orgId, kind: "org" });
    if (auth.userId) return Effect.succeed({ tenantId: auth.userId, kind: "user" });
    return Effect.fail(new UnauthorizedError({ message: "Not authenticated" }));
  },
);

const withResolved =
  <E>(resolve: Effect.Effect<Tenant, E, CurrentUser>) =>
  <A, E2, R>(
    effect: Effect.Effect<A, E2, R>,
  ): Effect.Effect<A, E2 | E | TenantError, Exclude<R, CurrentTenant> | CurrentUser> =>
    Effect.flatMap(resolve, (tenant) => provideTenant(effect, tenant));

/** Run `effect` as the request's tenant (see `resolveTenant`). */
export const withTenant = withResolved(resolveTenant);

/** Run `effect` as the signed-in user, whatever organization is active. */
export const withUserTenant = withResolved(resolveUserTenant);

/** Run `effect` as the caller's organization; `FORBIDDEN` when none is active. */
export const withOrgTenant = withResolved(resolveOrgTenant);
