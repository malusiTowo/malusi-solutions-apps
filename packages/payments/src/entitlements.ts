import { ForbiddenError } from "@repo/auth";
import { type CurrentTenant, requireTenant, type Tenant, type TenantError } from "@repo/db/tenant";
import { Clock, Context, Effect, Layer } from "effect";
import {
  BillingCatalog,
  type BillingCatalogShape,
  deriveEntitlements,
  isPlan,
  rankOf,
} from "./catalog";
import { BillingStore, type BillingStoreError } from "./store";

/**
 * What a tenant may use, computed server-side from synced subscription state.
 * Nothing a client sends — and nothing on `AuthContext` — is consulted: a plan
 * check reads the database every time.
 */

export interface EntitlementsShape {
  /** The tenant's plan now: the best entitling subscription's, else the default. */
  readonly planOf: (tenant: Tenant) => Effect.Effect<string, BillingStoreError>;
  readonly hasEntitlement: (
    tenant: Tenant,
    feature: string,
  ) => Effect.Effect<boolean, BillingStoreError>;
  readonly activeFeatures: (
    tenant: Tenant,
  ) => Effect.Effect<ReadonlyArray<string>, BillingStoreError>;
}

export class Entitlements extends Context.Tag("@repo/payments/Entitlements")<
  Entitlements,
  EntitlementsShape
>() {}

const isLive = (entitlement: { active: boolean; expiresAt: Date | null }, now: number) =>
  entitlement.active && (entitlement.expiresAt === null || entitlement.expiresAt.getTime() > now);

export const EntitlementsLive: Layer.Layer<Entitlements, never, BillingStore | BillingCatalog> =
  Layer.effect(
    Entitlements,
    Effect.gen(function* () {
      const store = yield* BillingStore;
      const catalog = yield* BillingCatalog;

      const activeFeatures = (tenant: Tenant) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const rows = yield* store.listEntitlements(tenant);
          return [
            ...new Set(rows.filter((row) => isLive(row, now)).map((row) => row.feature)),
          ].sort();
        });

      return {
        planOf: (tenant) =>
          Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis;
            const subscriptions = yield* store.listSubscriptions(tenant);
            return deriveEntitlements(catalog, subscriptions, new Date(now)).plan;
          }),
        hasEntitlement: (tenant, feature) =>
          Effect.map(activeFeatures(tenant), (features) => features.includes(feature)),
        activeFeatures,
      };
    }),
  );

const forbidden = (detail: string) => new ForbiddenError({ detail });

/** `FORBIDDEN` unless the current tenant holds `feature`. */
export const requireEntitlement = (
  feature: string,
): Effect.Effect<
  void,
  ForbiddenError | TenantError | BillingStoreError,
  Entitlements | CurrentTenant
> =>
  Effect.gen(function* () {
    const tenant = yield* requireTenant();
    const entitlements = yield* Entitlements;
    if (!(yield* entitlements.hasEntitlement(tenant, feature))) {
      return yield* forbidden(`missing entitlement ${feature}`);
    }
  });

const assertPlan = (catalog: BillingCatalogShape, plan: string): Effect.Effect<void> =>
  isPlan(catalog, plan) ? Effect.void : Effect.dieMessage(`requirePlan: unknown plan "${plan}"`);

/**
 * `FORBIDDEN` unless the current tenant's plan ranks at or above `plan`. Naming
 * a plan the catalog does not define is a programming error, not a denial.
 */
export const requirePlan = (
  plan: string,
): Effect.Effect<
  void,
  ForbiddenError | TenantError | BillingStoreError,
  Entitlements | BillingCatalog | CurrentTenant
> =>
  Effect.gen(function* () {
    const catalog = yield* BillingCatalog;
    yield* assertPlan(catalog, plan);
    const tenant = yield* requireTenant();
    const current = yield* Effect.flatMap(Entitlements, (entitlements) =>
      entitlements.planOf(tenant),
    );
    if (rankOf(catalog, current) < rankOf(catalog, plan)) {
      return yield* forbidden(`plan ${current} is below ${plan}`);
    }
  });
