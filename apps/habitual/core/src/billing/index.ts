import {
  BillingCatalog,
  type BillingEvent,
  type BillingStore,
  type BillingStoreError,
  makeBillingCatalog,
  type Payments,
  type PaymentsError,
  type SyncResult,
  syncSubscriptionEvent,
} from "@repo/payments";
import { Config, Effect, Layer, Option } from "effect";
import { HabitualPlanDefinitions } from "./plans";

/**
 * Server-only: Habitual's billing wiring. The Stripe route verifies and decodes
 * with `@repo/webhooks/stripe`; `handleStripeEvent` is the product half.
 */
export { HabitualFeatures, type HabitualFeature, HabitualPlans, type HabitualPlan } from "./plans";

export const makeHabitualCatalog = (proPriceId: string | undefined) =>
  makeBillingCatalog({
    defaultPlan: "free",
    plans: HabitualPlanDefinitions,
    prices: [{ priceId: proPriceId, plan: "pro" }],
  });

/** Reads `STRIPE_PRICE_ID` at layer construction; unset means `pro` is not on sale here. */
export const BillingCatalogLive: Layer.Layer<BillingCatalog> = Layer.effect(
  BillingCatalog,
  Config.option(Config.string("STRIPE_PRICE_ID")).pipe(
    Effect.orElseSucceed(() => Option.none<string>()),
    Effect.map((priceId) => makeHabitualCatalog(Option.getOrUndefined(priceId))),
  ),
);

export const handleStripeEvent = (
  event: BillingEvent,
): Effect.Effect<
  SyncResult,
  PaymentsError | BillingStoreError,
  Payments | BillingStore | BillingCatalog
> => syncSubscriptionEvent(event);
