import { Context } from "effect";
import { isEntitling, type StoredSubscription } from "./model";

/**
 * A product's plans: what each one is called, how they rank, and which features
 * each grants. The product defines the plans in its `core` package; the price
 * ids that sell them are per environment and arrive from configuration.
 *
 * Plans and features are server-side vocabulary only. A client never names a
 * price, and never tells the server what plan it is on.
 */

export interface PlanDefinition {
  /** Higher outranks lower. `requirePlan(p)` passes for any plan ranked at or above `p`. */
  readonly rank: number;
  readonly features: ReadonlyArray<string>;
}

export interface BillingCatalogShape {
  /** The plan of a tenant with no entitling subscription. */
  readonly defaultPlan: string;
  readonly plans: Readonly<Record<string, PlanDefinition>>;
  /** Price id → plan. */
  readonly prices: ReadonlyMap<string, string>;
}

export class BillingCatalog extends Context.Tag("@repo/payments/BillingCatalog")<
  BillingCatalog,
  BillingCatalogShape
>() {}

export interface BillingCatalogInput {
  readonly defaultPlan: string;
  readonly plans: Readonly<Record<string, PlanDefinition>>;
  /** Unconfigured prices (`priceId: undefined`) are skipped, so a plan can be unsold in an environment. */
  readonly prices: ReadonlyArray<{ readonly priceId: string | undefined; readonly plan: string }>;
}

/** Throws on an inconsistent catalog: it is static configuration, wrong at boot or never. */
export const makeBillingCatalog = (input: BillingCatalogInput): BillingCatalogShape => {
  if (!Object.hasOwn(input.plans, input.defaultPlan)) {
    throw new Error(`billing catalog: default plan "${input.defaultPlan}" is not defined`);
  }
  const prices = new Map<string, string>();
  for (const { priceId, plan } of input.prices) {
    if (!Object.hasOwn(input.plans, plan)) {
      throw new Error(`billing catalog: price for unknown plan "${plan}"`);
    }
    const id = priceId?.trim();
    if (id) prices.set(id, plan);
  }
  return { defaultPlan: input.defaultPlan, plans: input.plans, prices };
};

export const isPlan = (catalog: BillingCatalogShape, plan: string): boolean =>
  Object.hasOwn(catalog.plans, plan);

export const rankOf = (catalog: BillingCatalogShape, plan: string): number =>
  isPlan(catalog, plan) ? (catalog.plans[plan]?.rank ?? 0) : Number.NEGATIVE_INFINITY;

/** The price that sells `plan` in this environment, if any. */
export const priceForPlan = (catalog: BillingCatalogShape, plan: string): string | null => {
  for (const [priceId, candidate] of catalog.prices) if (candidate === plan) return priceId;
  return null;
};

/**
 * The highest-ranked plan any of `priceIds` sells, and the price that decided
 * it. Null when none is in the catalog — an unknown price grants nothing.
 */
export const planForPrices = (
  catalog: BillingCatalogShape,
  priceIds: ReadonlyArray<string>,
): { readonly plan: string; readonly priceId: string } | null => {
  let best: { plan: string; priceId: string } | null = null;
  for (const priceId of priceIds) {
    const plan = catalog.prices.get(priceId);
    if (plan === undefined) continue;
    if (best === null || rankOf(catalog, plan) > rankOf(catalog, best.plan)) {
      best = { plan, priceId };
    }
  }
  return best;
};

export interface DerivedEntitlement {
  readonly feature: string;
  readonly sourceSubscriptionId: string;
  /** Null while the subscription renews; its period end once it is set to cancel. */
  readonly expiresAt: Date | null;
}

export interface DerivedEntitlements {
  readonly plan: string;
  readonly entitlements: ReadonlyArray<DerivedEntitlement>;
}

/** Later is better; `null` (no end) beats any date. */
const outlasts = (a: Date | null, b: Date | null): boolean =>
  a === null ? b !== null : b !== null && a.getTime() > b.getTime();

/**
 * A tenant's plan and features, from its synced subscriptions alone. Pure, so a
 * store can run it inside the transaction that wrote the subscription and the
 * result can never disagree with the rows it came from.
 *
 * A subscription counts when its status entitles, its price is in the catalog,
 * and — if set to cancel — its period has not ended by `now`. When several grant
 * one feature, the longest-lasting is its source.
 */
export const deriveEntitlements = (
  catalog: BillingCatalogShape,
  subscriptions: ReadonlyArray<
    Pick<
      StoredSubscription,
      "subscriptionId" | "status" | "plan" | "currentPeriodEnd" | "cancelAtPeriodEnd"
    >
  >,
  now: Date,
): DerivedEntitlements => {
  let plan = catalog.defaultPlan;
  const byFeature = new Map<string, DerivedEntitlement>();

  for (const subscription of subscriptions) {
    if (!isEntitling(subscription.status) || subscription.plan === null) continue;
    const definition = isPlan(catalog, subscription.plan)
      ? catalog.plans[subscription.plan]
      : undefined;
    if (definition === undefined) continue;

    const expiresAt = subscription.cancelAtPeriodEnd ? subscription.currentPeriodEnd : null;
    if (expiresAt !== null && expiresAt.getTime() <= now.getTime()) continue;

    if (rankOf(catalog, subscription.plan) > rankOf(catalog, plan)) plan = subscription.plan;
    for (const feature of definition.features) {
      const current = byFeature.get(feature);
      if (current === undefined || outlasts(expiresAt, current.expiresAt)) {
        byFeature.set(feature, {
          feature,
          sourceSubscriptionId: subscription.subscriptionId,
          expiresAt,
        });
      }
    }
  }

  return {
    plan,
    entitlements: [...byFeature.values()].sort((a, b) => a.feature.localeCompare(b.feature)),
  };
};
