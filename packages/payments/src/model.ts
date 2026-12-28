import { Either, ParseResult, Schema } from "effect";

/**
 * Subscription state as Stripe reports it, normalised to what billing needs. A
 * product never reads a Stripe object directly: it reads these, synced into its
 * own tables.
 */

/** Stripe's subscription statuses, in its own spelling. */
export const SubscriptionStatuses = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
] as const;
export type SubscriptionStatus = (typeof SubscriptionStatuses)[number];

/**
 * Statuses that grant a plan's features. `past_due` is included on purpose:
 * Stripe is still retrying the payment, and cutting a customer off mid-retry
 * punishes an expired card. `unpaid` (retries exhausted) does not.
 */
export const EntitlingStatuses: ReadonlyArray<SubscriptionStatus> = [
  "trialing",
  "active",
  "past_due",
];

/**
 * Final in Stripe: a subscription in one of these can never become active
 * again — a returning customer gets a new subscription id. A stored row in a
 * terminal status is therefore never overwritten, which is what stops a late
 * `updated` from resurrecting a cancelled plan.
 */
export const TerminalStatuses: ReadonlyArray<SubscriptionStatus> = [
  "canceled",
  "incomplete_expired",
];

export const isEntitling = (status: SubscriptionStatus): boolean =>
  EntitlingStatuses.includes(status);
export const isTerminal = (status: SubscriptionStatus): boolean =>
  TerminalStatuses.includes(status);

export interface SubscriptionSnapshot {
  readonly subscriptionId: string;
  readonly customerId: string;
  readonly status: SubscriptionStatus;
  /** Every item's price, in Stripe's order. A subscription may carry several. */
  readonly priceIds: ReadonlyArray<string>;
  /** The latest period end across items; null when Stripe reports none. */
  readonly currentPeriodEnd: Date | null;
  readonly cancelAtPeriodEnd: boolean;
}

/** A synced subscription row, as a store returns it. */
export interface StoredSubscription extends SubscriptionSnapshot {
  /** The catalog plan the subscription resolved to; null for an unknown price. */
  readonly plan: string | null;
  /** The item price that decided `plan`. */
  readonly priceId: string | null;
  /** `created` of the newest Stripe event applied to the row. */
  readonly lastEventAt: Date;
}

// -- decoding Stripe objects -------------------------------------------------------

/** `cus_…`, `sub_…`, `price_…`, `cs_…`, `evt_…`. */
export const StripeId = Schema.String.pipe(
  Schema.minLength(1),
  Schema.maxLength(255),
  Schema.pattern(/^[A-Za-z0-9_]+$/),
);

/** A field Stripe returns either as an id or, when expanded, as the object. */
export const Expandable = Schema.Union(StripeId, Schema.Struct({ id: StripeId }));
export const expandedId = (value: typeof Expandable.Type): string =>
  typeof value === "string" ? value : value.id;

export const UnixSeconds = Schema.Number.pipe(Schema.int(), Schema.nonNegative());

/** Stripe caps a subscription at 20 items; anything near this is not one. */
export const MAX_SUBSCRIPTION_ITEMS = 100;

// Excess properties are ignored, so a field Stripe adds does not break decoding.
const SubscriptionItem = Schema.Struct({
  price: Schema.Struct({ id: StripeId }),
  // API 2025-03-31 moved the billing period from the subscription to its items.
  current_period_end: Schema.optional(Schema.NullOr(UnixSeconds)),
});

export const StripeSubscription = Schema.Struct({
  object: Schema.Literal("subscription"),
  id: StripeId,
  customer: Expandable,
  status: Schema.Literal(...SubscriptionStatuses),
  cancel_at_period_end: Schema.optional(Schema.Boolean),
  current_period_end: Schema.optional(Schema.NullOr(UnixSeconds)),
  items: Schema.Struct({
    data: Schema.Array(SubscriptionItem).pipe(Schema.maxItems(MAX_SUBSCRIPTION_ITEMS)),
  }),
});
export type StripeSubscription = typeof StripeSubscription.Type;

const seconds = (value: number): Date => new Date(value * 1000);

export const toSnapshot = (subscription: StripeSubscription): SubscriptionSnapshot => {
  const ends = [
    subscription.current_period_end,
    ...subscription.items.data.map((item) => item.current_period_end),
  ].filter((end): end is number => typeof end === "number");
  return {
    subscriptionId: subscription.id,
    customerId: expandedId(subscription.customer),
    status: subscription.status,
    priceIds: subscription.items.data.map((item) => item.price.id),
    currentPeriodEnd: ends.length === 0 ? null : seconds(Math.max(...ends)),
    cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
  };
};

const decodeSubscription = Schema.decodeUnknownEither(StripeSubscription);

/** `Left` with a schema summary (for logs) when `value` is not a subscription we model. */
export const decodeSubscriptionSnapshot = (
  value: unknown,
): Either.Either<SubscriptionSnapshot, string> =>
  Either.match(decodeSubscription(value), {
    onLeft: (error) =>
      Either.left(ParseResult.TreeFormatter.formatErrorSync(error).slice(0, 500)),
    onRight: (subscription) => Either.right(toSnapshot(subscription)),
  });
