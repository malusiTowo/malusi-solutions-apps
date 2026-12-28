import { createHmac } from "node:crypto";
import { Effect, Either, Layer } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { syncSubscriptionEvent } from "./billing";
import { BillingCatalog, makeBillingCatalog } from "./catalog";
import { makeBillingConfig, resolveRedirect } from "./config";
import { decodeBillingEvent, type BillingEvent } from "./events";
import { type SubscriptionStatus, TerminalStatuses } from "./model";
import { parseStripeSignature, Stripe, verifyStripeWebhook } from "./stripe";
import { makeFakePayments, makeMemoryBillingStore } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const catalog = makeBillingCatalog({
  defaultPlan: "free",
  plans: { free: { rank: 0, features: [] }, pro: { rank: 1, features: ["reports"] } },
  prices: [{ priceId: "price_pro", plan: "pro" }],
});

describe("billing boundary", () => {
  it("decodes any JSON without throwing, and only ever yields well-formed events", async () => {
    const stripeLike = fc.record(
      {
        id: fc.oneof(fc.string(), fc.constant("evt_1")),
        object: fc.oneof(fc.constant("event"), fc.string()),
        type: fc.constantFrom(
          "customer.subscription.updated",
          "checkout.session.completed",
          "invoice.paid",
        ),
        created: fc.oneof(fc.integer(), fc.double(), fc.string()),
        data: fc.record({ object: fc.jsonValue() }),
      },
      { requiredKeys: [] },
    );
    await fc.assert(
      fc.property(fc.oneof(fc.jsonValue(), stripeLike), (json) => {
        const decoded = decodeBillingEvent(json);
        if (Either.isRight(decoded)) {
          expect(decoded.right.eventId).toMatch(/^[A-Za-z0-9_]+$/);
          expect(Number.isNaN(decoded.right.occurredAt.getTime())).toBe(false);
        }
      }),
    );
  });

  it("never resolves a return URL outside the allow-list", async () => {
    const config = makeBillingConfig({ appUrl: "https://app.example" });
    await fc.assert(
      fc.property(fc.oneof(fc.webUrl({ withQueryParameters: true }), fc.string()), (requested) => {
        const resolved = resolveRedirect(config, requested, "/account");
        if (Either.isRight(resolved))
          expect(new URL(resolved.right).origin).toBe("https://app.example");
      }),
    );
  });

  it("never verifies a Stripe signature it did not compute", async () => {
    const secret = "whsec_fuzz";
    await fc.assert(
      fc.property(fc.string(), fc.string(), (payload, signature) => {
        expect(Either.isLeft(verifyStripeWebhook({ payload, signature, secret }))).toBe(true);
      }),
    );
    await fc.assert(
      fc.property(fc.string({ minLength: 1 }), (payload) => {
        const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
        const tampered = `${payload} `;
        expect(
          Either.isLeft(verifyStripeWebhook({ payload: tampered, signature: header, secret })),
        ).toBe(true);
      }),
    );
  });
});

type SubscriptionEvent = Extract<BillingEvent, { readonly _tag: "SubscriptionChanged" }>;

describe("Stripe signature header", () => {
  const secret = "whsec_fuzz_header";
  const now = new Date("2026-12-28T12:00:00Z");
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const sign = (payload: string, at: number) =>
    createHmac("sha256", secret).update(`${at}.${payload}`).digest("hex");
  const verify = (payload: string, signature: string) =>
    verifyStripeWebhook({ payload, signature, secret, now });

  const timestamp = fc.integer({ min: 0, max: 4_000_000_000 });
  const payload = fc.oneof(
    fc.string({ maxLength: 300 }),
    fc.jsonValue().map((v) => JSON.stringify(v)),
  );
  const hex64 = fc.stringMatching(/^[0-9a-f]{64}$/);
  const junk = fc.string({ maxLength: 80 }).filter((value) => !/^[0-9a-fA-F]{64}$/.test(value));

  it("never verifies a header with more than one t=, whatever it signs", async () => {
    await fc.assert(
      fc.property(
        payload,
        timestamp,
        timestamp,
        fc.boolean(),
        (body, signedAt, decoy, decoyFirst) => {
          const v1 = `v1=${sign(body, signedAt)}`;
          const ts = decoyFirst ? [`t=${decoy}`, `t=${signedAt}`] : [`t=${signedAt}`, `t=${decoy}`];
          expect(verify(body, [...ts, v1].join(","))).toEqual(Either.left("invalid_signature"));
        },
      ),
    );
  });

  it("never verifies with an empty or malformed v1, JSON body or not", async () => {
    await fc.assert(
      fc.property(payload, junk, fc.option(hex64, { nil: undefined }), (body, bad, other) => {
        const parts = [
          `t=${nowSeconds}`,
          `v1=${bad}`,
          ...(other === undefined ? [] : [`v1=${other}`]),
        ];
        expect(Either.isLeft(verify(body, parts.join(",")))).toBe(true);
      }),
    );
  });

  it("only ever verifies the signed t, and only within the tolerance either way", async () => {
    await fc.assert(
      fc.property(
        payload,
        fc.integer({ min: -2000, max: 2000 }),
        fc.array(fc.oneof(hex64, junk, fc.constant("")), { maxLength: 3 }),
        (body, skew, extras) => {
          const at = nowSeconds + skew;
          const header = [`t=${at}`, `v1=${sign(body, at)}`, ...extras.map((x) => `v1=${x}`)].join(
            ",",
          );
          const result = verify(body, header);
          if (Either.isRight(result)) {
            expect(result.right.timestamp).toBe(at);
            expect(Math.abs(skew)).toBeLessThanOrEqual(300);
          } else if (extras.every((x) => /^[0-9a-f]{64}$/i.test(x))) {
            // A well-formed header with a valid signature fails only for freshness.
            expect(result.left).toBe("stale");
            expect(Math.abs(skew)).toBeGreaterThan(300);
          }
        },
      ),
    );
  });

  it("parses any string without throwing", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (header) => {
        const parsed = parseStripeSignature(header);
        if (parsed !== null) expect(parsed.signatures.every((sig) => sig.length === 32)).toBe(true);
      }),
    );
  });
});

describe("subscription sync under arbitrary delivery order", () => {
  const live: ReadonlyArray<SubscriptionStatus> = [
    "incomplete",
    "trialing",
    "active",
    "past_due",
    "unpaid",
    "paused",
  ];

  /** A plausible history: distinct seconds, live statuses, optionally ending terminal. */
  const history = fc
    .tuple(
      fc.uniqueArray(fc.integer({ min: 1, max: 10_000 }), { minLength: 1, maxLength: 8 }),
      fc.array(fc.constantFrom(...live), { minLength: 8, maxLength: 8 }),
      fc.option(fc.constantFrom(...TerminalStatuses), { nil: undefined }),
    )
    .map(([times, statuses, ending]) => {
      const sorted = [...times].sort((a, b) => a - b);
      return sorted.map((at, index): SubscriptionEvent => {
        const last = index === sorted.length - 1;
        const status = last && ending !== undefined ? ending : (statuses[index] ?? "active");
        return {
          _tag: "SubscriptionChanged",
          eventId: `evt_${at}`,
          eventType:
            last && ending !== undefined
              ? "customer.subscription.deleted"
              : "customer.subscription.updated",
          occurredAt: new Date(at * 1000),
          subscription: {
            subscriptionId: "sub_1",
            customerId: "cus_1",
            status,
            priceIds: ["price_pro"],
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
          },
        };
      });
    });

  it("converges on the newest event's state whatever the order, with duplicates", async () => {
    await fc.assert(
      fc.asyncProperty(
        history.chain((events) =>
          fc.tuple(
            fc.constant(events),
            fc.shuffledSubarray([...events, ...events], { minLength: events.length * 2 }),
          ),
        ),
        async ([events, deliveries]) => {
          const store = makeMemoryBillingStore();
          const payments = makeFakePayments();
          const newest = events.at(-1);
          // A redelivery ties with itself and is re-fetched; Stripe holds the newest state.
          if (newest !== undefined) payments.stripeSubscriptions.set("sub_1", newest.subscription);
          await Effect.runPromise(store.linkCustomer({ tenantId: "org_1", kind: "org" }, "cus_1"));
          const layer = Layer.mergeAll(
            store.layer,
            payments.layer,
            Layer.succeed(BillingCatalog, catalog),
          );
          await Effect.runPromise(
            Effect.forEach(deliveries, syncSubscriptionEvent, { discard: true }).pipe(
              Effect.provide(layer),
            ),
          );
          expect(store.subscription("sub_1")?.status).toBe(newest?.subscription.status);
          const entitled = ["trialing", "active", "past_due"].includes(
            newest?.subscription.status ?? "",
          );
          expect(store.plans.get("org:org_1")).toBe(entitled ? "pro" : "free");
        },
      ),
    );
  }, 300_000);
});
