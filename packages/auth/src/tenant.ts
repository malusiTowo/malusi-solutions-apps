import { type CurrentTenant, provideTenant, type Tenant, type TenantError } from "@repo/db/tenant";
import { Effect } from "effect";
import { type CurrentUser, requireUserId, type UnauthorizedError } from "./context";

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
 * The tenant the request acts for. Today that is always the signed-in user; once
 * `AuthContext` carries a verified active organization this resolves to
 * `{ kind: "org", tenantId: orgId }` when one is present, and to the user otherwise.
 * Data owned by users (Habitual's) should use `withUserTenant`, so that switching
 * an organization never changes whose rows it reads.
 */
export const resolveTenant: Effect.Effect<Tenant, UnauthorizedError, CurrentUser> =
  resolveUserTenant;

const withResolved =
  (resolve: Effect.Effect<Tenant, UnauthorizedError, CurrentUser>) =>
  <A, E, R>(
    effect: Effect.Effect<A, E, R>,
  ): Effect.Effect<
    A,
    E | UnauthorizedError | TenantError,
    Exclude<R, CurrentTenant> | CurrentUser
  > =>
    Effect.flatMap(resolve, (tenant) => provideTenant(effect, tenant));

/** Run `effect` as the request's tenant (see `resolveTenant`). */
export const withTenant = withResolved(resolveTenant);

/** Run `effect` as the signed-in user, whatever organization is active. */
export const withUserTenant = withResolved(resolveUserTenant);
