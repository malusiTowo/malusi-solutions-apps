import type { Tenant } from "@repo/db/tenant";
import { Context, Data, type Effect, type Option } from "effect";
import type { DerivedEntitlements } from "./catalog";
import type { StoredSubscription, SubscriptionSnapshot } from "./model";

/**
 * Where billing state lives. `@repo/payments` owns no table; the product
 * implements this against its own `billing_customers`, `subscriptions` and
 * `entitlements`, keyed by `@repo/db`'s tenant (`tenant_id` + `tenant_kind`).
 *
 * The tenant passed to every method comes from the server: the verified caller
 * for checkout and the portal, the `billing_customers` row a webhook's Stripe
 * customer resolves to. Never from client input, and never from Stripe metadata.
 */

export interface BillingCustomer {
  readonly tenant: Tenant;
  readonly stripeCustomerId: string;
}

export interface StoredEntitlement {
  readonly feature: string;
  readonly sourceSubscriptionId: string | null;
  readonly active: boolean;
  readonly expiresAt: Date | null;
}

export interface ApplySubscriptionInput {
  readonly tenant: Tenant;
  readonly snapshot: SubscriptionSnapshot;
  readonly plan: string | null;
  readonly priceId: string | null;
  /** `created` of the Stripe event the snapshot answers. */
  readonly observedAt: Date;
  /**
   * Also apply when `observedAt` equals the stored `last_event_at`. Set only for
   * a snapshot re-fetched from Stripe, which is at least as fresh as any event
   * stamped with the same second.
   */
  readonly allowEqual: boolean;
  /** Recomputes the tenant's plan and features from all its subscriptions. */
  readonly derive: (subscriptions: ReadonlyArray<StoredSubscription>) => DerivedEntitlements;
}

export type ApplySubscriptionResult =
  | { readonly _tag: "Applied"; readonly derived: DerivedEntitlements }
  | {
      readonly _tag: "Stale";
      /** The row as stored, which the snapshot did not replace. */
      readonly current: StoredSubscription;
    };

export class BillingStoreError extends Data.TaggedError("BillingStoreError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

/**
 * Contract for `applySubscription`, which is what makes unordered and repeated
 * webhooks converge — all of it in one transaction:
 *
 * 1. Upsert the row by Stripe subscription id, but only when `observedAt` is
 *    newer than the stored `last_event_at` (or equal, with `allowEqual`), the
 *    stored status is not terminal (`TerminalStatuses`), and the row belongs to
 *    `tenant`. A subscription never moves between tenants.
 * 2. When it applied, run `derive` over the tenant's subscriptions, replace the
 *    tenant's entitlements with the result, and write the derived plan wherever
 *    the product mirrors it (an organization row's `plan`).
 */
export interface BillingStoreShape {
  readonly findCustomer: (
    tenant: Tenant,
  ) => Effect.Effect<Option.Option<BillingCustomer>, BillingStoreError>;
  /**
   * Record `stripeCustomerId` as `tenant`'s customer. First writer wins: if the
   * tenant already has one, that one is returned and the argument is dropped.
   */
  readonly linkCustomer: (
    tenant: Tenant,
    stripeCustomerId: string,
  ) => Effect.Effect<BillingCustomer, BillingStoreError>;
  /** The tenant a Stripe customer was linked to by `linkCustomer`, if any. */
  readonly findTenantByCustomer: (
    stripeCustomerId: string,
  ) => Effect.Effect<Option.Option<Tenant>, BillingStoreError>;
  readonly applySubscription: (
    input: ApplySubscriptionInput,
  ) => Effect.Effect<ApplySubscriptionResult, BillingStoreError>;
  readonly listSubscriptions: (
    tenant: Tenant,
  ) => Effect.Effect<ReadonlyArray<StoredSubscription>, BillingStoreError>;
  readonly listEntitlements: (
    tenant: Tenant,
  ) => Effect.Effect<ReadonlyArray<StoredEntitlement>, BillingStoreError>;
}

export class BillingStore extends Context.Tag("@repo/payments/BillingStore")<
  BillingStore,
  BillingStoreShape
>() {}
