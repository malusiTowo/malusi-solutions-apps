import { Either } from "effect";
import { describe, expect, it } from "vitest";
import { decodeBillingEvent } from "./events";
import { decodeSubscriptionSnapshot } from "./model";

const subscription = (overrides: Record<string, unknown> = {}) => ({
  object: "subscription",
  id: "sub_1",
  customer: "cus_1",
  status: "active",
  cancel_at_period_end: false,
  items: {
    data: [
      { price: { id: "price_a" }, current_period_end: 1_800_000_000 },
      { price: { id: "price_b" }, current_period_end: 1_800_000_500 },
    ],
  },
  ...overrides,
});

const event = (type: string, object: unknown, extra: Record<string, unknown> = {}) => ({
  id: "evt_1",
  object: "event",
  type,
  created: 1_766_000_000,
  data: { object },
  ...extra,
});

describe("decodeBillingEvent", () => {
  it("decodes a subscription change, normalising items, period end and customer", () => {
    const decoded = decodeBillingEvent(event("customer.subscription.updated", subscription()));
    expect(decoded).toEqual(
      Either.right({
        _tag: "SubscriptionChanged",
        eventId: "evt_1",
        eventType: "customer.subscription.updated",
        occurredAt: new Date(1_766_000_000_000),
        subscription: {
          subscriptionId: "sub_1",
          customerId: "cus_1",
          status: "active",
          priceIds: ["price_a", "price_b"],
          currentPeriodEnd: new Date(1_800_000_500_000),
          cancelAtPeriodEnd: false,
        },
      }),
    );
  });

  it("accepts an expanded customer and a pre-2025 subscription-level period end", () => {
    const decoded = decodeBillingEvent(
      event(
        "customer.subscription.created",
        subscription({
          customer: { id: "cus_9", object: "customer" },
          current_period_end: 1_900_000_000,
          items: { data: [{ price: { id: "price_a" } }] },
        }),
      ),
    );
    expect(Either.getOrThrow(decoded)).toMatchObject({
      subscription: { customerId: "cus_9", currentPeriodEnd: new Date(1_900_000_000_000) },
    });
  });

  it("decodes every status Stripe documents, including trial and dunning states", () => {
    for (const status of ["trialing", "past_due", "unpaid", "incomplete", "canceled", "paused"]) {
      expect(
        Either.isRight(
          decodeBillingEvent(event("customer.subscription.updated", subscription({ status }))),
        ),
      ).toBe(true);
    }
  });

  it("decodes checkout completion with and without a subscription", () => {
    const session = {
      object: "checkout.session",
      id: "cs_1",
      customer: "cus_1",
      subscription: "sub_1",
    };
    expect(
      Either.getOrThrow(decodeBillingEvent(event("checkout.session.completed", session))),
    ).toMatchObject({
      _tag: "CheckoutCompleted",
      customerId: "cus_1",
      subscriptionId: "sub_1",
    });
    const oneOff = { object: "checkout.session", id: "cs_2", customer: null, subscription: null };
    expect(
      Either.getOrThrow(decodeBillingEvent(event("checkout.session.completed", oneOff))),
    ).toMatchObject({
      customerId: null,
      subscriptionId: null,
    });
  });

  it("ignores other types, unknown statuses, malformed ids and non-events", () => {
    const cases: ReadonlyArray<readonly [unknown, string]> = [
      [event("invoice.paid", {}), "unhandled_event_type"],
      [
        event("customer.subscription.updated", subscription({ status: "brand_new" })),
        "unrecognised_event_shape",
      ],
      [
        event("customer.subscription.updated", subscription({ id: "sub 1; drop" })),
        "unrecognised_event_shape",
      ],
      [
        event("customer.subscription.updated", subscription(), { created: -1 }),
        "unrecognised_event_shape",
      ],
      [
        { ...event("customer.subscription.updated", subscription()), id: undefined },
        "not_a_stripe_event",
      ],
      [null, "not_a_stripe_event"],
      ["evt_1", "not_a_stripe_event"],
    ];
    for (const [input, reason] of cases)
      expect(decodeBillingEvent(input)).toEqual(Either.left(reason));
  });

  it("refuses an absurd number of items", () => {
    const items = { data: Array.from({ length: 101 }, () => ({ price: { id: "price_a" } })) };
    expect(Either.isLeft(decodeSubscriptionSnapshot(subscription({ items })))).toBe(true);
  });
});
