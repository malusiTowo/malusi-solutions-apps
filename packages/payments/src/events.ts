import { Either, Schema } from "effect";
import {
  Expandable,
  expandedId,
  StripeId,
  StripeSubscription,
  type SubscriptionSnapshot,
  toSnapshot,
  UnixSeconds,
} from "./model";

/**
 * The Stripe events billing reacts to, decoded from a *verified* webhook body.
 * These four are exactly what the factory's `stripe` driver subscribes the
 * endpoint to.
 */
export const BillingEventTypes = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;
export type BillingEventType = (typeof BillingEventTypes)[number];

export type BillingEvent =
  | {
      readonly _tag: "CheckoutCompleted";
      readonly eventId: string;
      readonly eventType: "checkout.session.completed";
      readonly occurredAt: Date;
      readonly sessionId: string;
      readonly customerId: string | null;
      /** Null for a checkout that created no subscription (a one-off payment). */
      readonly subscriptionId: string | null;
    }
  | {
      readonly _tag: "SubscriptionChanged";
      readonly eventId: string;
      readonly eventType: Exclude<BillingEventType, "checkout.session.completed">;
      readonly occurredAt: Date;
      readonly subscription: SubscriptionSnapshot;
    };

const CheckoutSession = Schema.Struct({
  object: Schema.Literal("checkout.session"),
  id: StripeId,
  customer: Schema.optional(Schema.NullOr(Expandable)),
  subscription: Schema.optional(Schema.NullOr(Expandable)),
});

const envelope = <T extends BillingEventType, O extends Schema.Schema.Any>(
  types: readonly [T, ...Array<T>],
  object: O,
) =>
  Schema.Struct({
    id: StripeId,
    object: Schema.Literal("event"),
    type: Schema.Literal(...types),
    created: UnixSeconds,
    data: Schema.Struct({ object }),
  });

const StripeBillingEvent = Schema.Union(
  envelope(["checkout.session.completed"], CheckoutSession),
  envelope(
    [
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
    ],
    StripeSubscription,
  ),
);

const decodeEnvelope = Schema.decodeUnknownEither(StripeBillingEvent);

/** Any event at all: what the Stripe adapter needs to key the ledger. */
const StripeEventEnvelope = Schema.Struct({
  id: StripeId,
  object: Schema.Literal("event"),
  type: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(255)),
});

const isBillingEventType = (type: string): type is BillingEventType =>
  (BillingEventTypes as ReadonlyArray<string>).includes(type);

/**
 * `Left(reason)` for anything billing does not act on — another event type, or
 * one of ours in a shape we do not model (a subscription status Stripe adds
 * later). Both are acknowledged, not retried: a retry would decode the same way.
 */
export const decodeBillingEvent = (json: unknown): Either.Either<BillingEvent, string> => {
  const head = Schema.decodeUnknownEither(StripeEventEnvelope)(json);
  if (Either.isLeft(head)) return Either.left("not_a_stripe_event");
  if (!isBillingEventType(head.right.type)) return Either.left("unhandled_event_type");

  const decoded = decodeEnvelope(json);
  if (Either.isLeft(decoded)) return Either.left("unrecognised_event_shape");

  const event = decoded.right;
  const occurredAt = new Date(event.created * 1000);
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    return Either.right({
      _tag: "CheckoutCompleted",
      eventId: event.id,
      eventType: event.type,
      occurredAt,
      sessionId: session.id,
      customerId: session.customer == null ? null : expandedId(session.customer),
      subscriptionId: session.subscription == null ? null : expandedId(session.subscription),
    });
  }
  return Either.right({
    _tag: "SubscriptionChanged",
    eventId: event.id,
    eventType: event.type,
    occurredAt,
    subscription: toSnapshot(event.data.object),
  });
};
