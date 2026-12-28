import type { Tenant } from "@repo/db/tenant";
import { Effect, Layer, Option } from "effect";
import { PaymentsError } from "./errors";
import { isTerminal, type StoredSubscription, type SubscriptionSnapshot } from "./model";
import { Payments, type PaymentsShape } from "./service";
import { BillingStore, type BillingStoreShape, type StoredEntitlement } from "./store";

/**
 * Test-only doubles. `makeMemoryBillingStore` holds to the `BillingStore`
 * contract (forward-only rows, terminal statuses final, no tenant moves,
 * entitlements derived in the same step), so billing logic can be tested
 * without a database. `makeFakePayments` stands in for Stripe.
 */

const tenantKey = (tenant: Tenant) => `${tenant.kind}:${tenant.tenantId}`;

export interface MemoryBillingStore extends BillingStoreShape {
  readonly layer: Layer.Layer<BillingStore>;
  readonly subscription: (subscriptionId: string) => StoredSubscription | undefined;
  readonly plans: ReadonlyMap<string, string>;
}

export const makeMemoryBillingStore = (): MemoryBillingStore => {
  const customers = new Map<string, { tenant: Tenant; stripeCustomerId: string }>();
  const subscriptions = new Map<string, { tenant: Tenant; row: StoredSubscription }>();
  const entitlements = new Map<string, Map<string, StoredEntitlement>>();
  const plans = new Map<string, string>();

  const store: BillingStoreShape = {
    findCustomer: (tenant) =>
      Effect.sync(() => Option.fromNullable(customers.get(tenantKey(tenant)))),
    linkCustomer: (tenant, stripeCustomerId) =>
      Effect.sync(() => {
        const existing = customers.get(tenantKey(tenant));
        if (existing !== undefined) return existing;
        const linked = { tenant, stripeCustomerId };
        customers.set(tenantKey(tenant), linked);
        return linked;
      }),
    findTenantByCustomer: (stripeCustomerId) =>
      Effect.sync(() =>
        Option.fromNullable(
          [...customers.values()].find((customer) => customer.stripeCustomerId === stripeCustomerId)
            ?.tenant,
        ),
      ),
    applySubscription: (input) =>
      Effect.sync(() => {
        const existing = subscriptions.get(input.snapshot.subscriptionId);
        if (existing !== undefined) {
          const current = existing.row;
          const newer = input.allowEqual
            ? current.lastEventAt.getTime() <= input.observedAt.getTime()
            : current.lastEventAt.getTime() < input.observedAt.getTime();
          if (
            !newer ||
            isTerminal(current.status) ||
            tenantKey(existing.tenant) !== tenantKey(input.tenant)
          ) {
            return { _tag: "Stale", current } as const;
          }
        }
        subscriptions.set(input.snapshot.subscriptionId, {
          tenant: input.tenant,
          row: {
            ...input.snapshot,
            plan: input.plan,
            priceId: input.priceId,
            lastEventAt: input.observedAt,
          },
        });
        const rows = [...subscriptions.values()]
          .filter((entry) => tenantKey(entry.tenant) === tenantKey(input.tenant))
          .map((entry) => entry.row);
        const derived = input.derive(rows);
        const owned = entitlements.get(tenantKey(input.tenant)) ?? new Map();
        for (const [feature, row] of owned) owned.set(feature, { ...row, active: false });
        for (const entitlement of derived.entitlements) {
          owned.set(entitlement.feature, { ...entitlement, active: true });
        }
        entitlements.set(tenantKey(input.tenant), owned);
        plans.set(tenantKey(input.tenant), derived.plan);
        return { _tag: "Applied", derived } as const;
      }),
    listSubscriptions: (tenant) =>
      Effect.sync(() =>
        [...subscriptions.values()]
          .filter((entry) => tenantKey(entry.tenant) === tenantKey(tenant))
          .map((entry) => entry.row),
      ),
    listEntitlements: (tenant) =>
      Effect.sync(() => [...(entitlements.get(tenantKey(tenant))?.values() ?? [])]),
  };

  return {
    ...store,
    layer: Layer.succeed(BillingStore, store),
    subscription: (subscriptionId) => subscriptions.get(subscriptionId)?.row,
    plans,
  };
};

export interface FakePayments extends PaymentsShape {
  readonly layer: Layer.Layer<Payments>;
  /** What `getSubscription` returns, by id. Missing ids fail with `not_found`. */
  readonly stripeSubscriptions: Map<string, SubscriptionSnapshot>;
  readonly calls: Array<{ readonly operation: string; readonly input: unknown }>;
  /** Make the next calls to `operation` fail with `error`. */
  readonly failNext: (operation: keyof PaymentsShape, error: PaymentsError) => void;
}

export const makeFakePayments = (): FakePayments => {
  const stripeSubscriptions = new Map<string, SubscriptionSnapshot>();
  const calls: Array<{ operation: string; input: unknown }> = [];
  const failures = new Map<string, PaymentsError>();
  // Like Stripe, a repeated idempotency key returns the original customer.
  const customers = new Map<string, string>();

  const record = <A>(operation: keyof PaymentsShape, input: unknown, result: () => A) =>
    Effect.suspend(() => {
      calls.push({ operation, input });
      const failure = failures.get(operation);
      if (failure !== undefined) {
        failures.delete(operation);
        return Effect.fail(failure);
      }
      return Effect.sync(result);
    });

  const payments: PaymentsShape = {
    createCustomer: (input) =>
      record("createCustomer", input, () => {
        const id = customers.get(input.idempotencyKey) ?? `cus_test_${customers.size + 1}`;
        customers.set(input.idempotencyKey, id);
        return { id };
      }),
    createCheckoutSession: (input) =>
      record("createCheckoutSession", input, () => ({
        id: "cs_test_1",
        url: "https://checkout.stripe.com/c/pay/cs_test_1",
      })),
    createPortalSession: (input) =>
      record("createPortalSession", input, () => ({
        url: "https://billing.stripe.com/p/session/test_1",
      })),
    getSubscription: (subscriptionId) =>
      Effect.flatMap(
        record("getSubscription", subscriptionId, () => stripeSubscriptions.get(subscriptionId)),
        (snapshot) =>
          snapshot === undefined
            ? Effect.fail(
                new PaymentsError({ reason: "not_found", detail: `no ${subscriptionId}` }),
              )
            : Effect.succeed(snapshot),
      ),
  };

  return {
    ...payments,
    layer: Layer.succeed(Payments, payments),
    stripeSubscriptions,
    calls,
    failNext: (operation, error) => failures.set(operation, error),
  };
};
