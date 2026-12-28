import { createHmac, randomBytes } from "node:crypto";
import { decodeBillingEvent, Stripe } from "@repo/payments";
import { Effect, ManagedRuntime } from "effect";
import * as fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { clerkWebhook } from "./adapters/clerk";
import { sentWebhook } from "./adapters/sent";
import { stripeWebhook } from "./adapters/stripe";
import { receiveWebhook, type WebhookAdapter, webhookResponse } from "./define";
import type { WebhookLedger } from "./ledger";
import { makeMemoryLedger } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const runtimes: Array<ManagedRuntime.ManagedRuntime<WebhookLedger, never>> = [];
afterAll(async () => {
  await Promise.all(runtimes.map((runtime) => runtime.dispose()));
});

const STRIPE_SECRET = `whsec_${randomBytes(16).toString("hex")}`;
const SVIX_SECRET = `whsec_${randomBytes(24).toString("base64")}`;

const svixSign = (prefix: "svix" | "x-webhook", body: string, id: string) => {
  const ts = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from(SVIX_SECRET.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return {
    [`${prefix}-id`]: id,
    [`${prefix}-timestamp`]: ts,
    [`${prefix}-signature`]: `v1,${signature}`,
  };
};

interface Provider {
  readonly name: string;
  readonly adapter: WebhookAdapter<unknown, unknown>;
  readonly secret: string;
  readonly sign: (body: string, id: string) => Record<string, string>;
  readonly headerNames: ReadonlyArray<string>;
}

const providers: ReadonlyArray<Provider> = [
  {
    name: "stripe",
    adapter: stripeWebhook({ decode: decodeBillingEvent }) as WebhookAdapter<unknown, unknown>,
    secret: STRIPE_SECRET,
    sign: (body) => ({
      "stripe-signature": Stripe.webhooks.generateTestHeaderString({
        payload: body,
        secret: STRIPE_SECRET,
      }),
    }),
    headerNames: ["stripe-signature"],
  },
  {
    name: "sent",
    adapter: sentWebhook() as WebhookAdapter<unknown, unknown>,
    secret: SVIX_SECRET,
    sign: (body, id) => svixSign("x-webhook", body, id),
    headerNames: ["x-webhook-id", "x-webhook-timestamp", "x-webhook-signature"],
  },
  {
    name: "clerk",
    adapter: clerkWebhook() as WebhookAdapter<unknown, unknown>,
    secret: SVIX_SECRET,
    sign: (body, id) => svixSign("svix", body, id),
    headerNames: ["svix-id", "svix-timestamp", "svix-signature"],
  },
];

const headerValue = fc.string({ maxLength: 120 }).filter((value) => /^[\t\x20-\x7E]*$/.test(value));
const body = fc.oneof(
  fc.string({ maxLength: 2000 }),
  fc.jsonValue().map((value) => JSON.stringify(value)),
);

const receive = async (provider: Provider, request: Request) => {
  const ledger = makeMemoryLedger();
  const runtime = ManagedRuntime.make(ledger.layer);
  runtimes.push(runtime);
  let ran = 0;
  const outcome = await receiveWebhook(request, {
    ...provider.adapter,
    secret: provider.secret,
    runtime,
    handle: () => Effect.sync(() => (ran += 1)),
  });
  return { outcome, ran, ledger, status: webhookResponse(outcome).status };
};

const post = (provider: Provider, payload: string, headers: Record<string, string>) =>
  new Request(`http://localhost/api/webhooks/${provider.name}`, {
    method: "POST",
    body: payload,
    headers,
  });

describe("webhook boundary", () => {
  for (const provider of providers) {
    it(`${provider.name}: never runs the handler or touches the ledger for a forged request`, async () => {
      await fc.assert(
        fc.asyncProperty(
          body,
          fc.record(Object.fromEntries(provider.headerNames.map((name) => [name, headerValue])), {
            requiredKeys: [],
          }),
          async (payload, forged) => {
            const { outcome, ran, ledger, status } = await receive(
              provider,
              post(provider, payload, forged as Record<string, string>),
            );
            expect(outcome._tag).toBe("Rejected");
            expect([400, 401, 413]).toContain(status);
            expect(ran).toBe(0);
            expect(ledger.rows.size).toBe(0);
          },
        ),
      );
    }, 300_000);

    it(`${provider.name}: answers any signed body with 200 or 413, never 500`, async () => {
      await fc.assert(
        fc.asyncProperty(
          body,
          fc.stringMatching(/^msg_[A-Za-z0-9]{1,20}$/),
          async (payload, id) => {
            const { status, ran, outcome } = await receive(
              provider,
              post(provider, payload, provider.sign(payload, id)),
            );
            expect([200, 413]).toContain(status);
            expect(ran).toBeLessThanOrEqual(1);
            if (outcome._tag !== "Processed") expect(ran).toBe(0);
          },
        ),
      );
    }, 300_000);
  }

  it("stripe: never runs the handler for a duplicate t= or an empty v1", async () => {
    const provider = providers[0];
    if (provider === undefined) throw new Error("unreachable");
    const event = (id: string) =>
      JSON.stringify({
        id,
        object: "event",
        type: "customer.subscription.updated",
        created: 1,
        data: {
          object: {
            object: "subscription",
            id: "sub_1",
            customer: "cus_1",
            status: "active",
            items: { data: [{ price: { id: "price_pro" } }] },
          },
        },
      });
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^evt_[A-Za-z0-9]{1,12}$/),
        fc.integer({ min: 1, max: 365 * 86400 }),
        fc.constantFrom("dup-new-first", "dup-old-first", "empty-v1"),
        async (id, age, attack) => {
          const payload = event(id);
          const now = Math.floor(Date.now() / 1000);
          const old = now - age;
          const v1 = Stripe.webhooks
            .generateTestHeaderString({ payload, secret: STRIPE_SECRET, timestamp: old })
            .split(",")
            .find((part) => part.startsWith("v1="));
          const signature =
            attack === "empty-v1"
              ? `t=${now},v1=`
              : attack === "dup-new-first"
                ? `t=${now},t=${old},${v1}`
                : `t=${old},t=${now},${v1}`;
          const { status, ran, ledger } = await receive(
            provider,
            post(provider, payload, { "stripe-signature": signature }),
          );
          expect(status).toBe(401);
          expect(ran).toBe(0);
          expect(ledger.rows.size).toBe(0);
        },
      ),
    );
  }, 300_000);

  it("runs the handler exactly once for any number of concurrent identical deliveries", async () => {
    const provider = providers[2];
    if (provider === undefined) throw new Error("unreachable");
    const event = JSON.stringify({
      type: "user.updated",
      data: { id: "user_1", updated_at: 1_700_000_000_000 },
    });
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 12 }), async (copies) => {
        const ledger = makeMemoryLedger();
        const runtime = ManagedRuntime.make(ledger.layer);
        runtimes.push(runtime);
        let ran = 0;
        const headers = provider.sign(event, "msg_same");
        const statuses = await Promise.all(
          Array.from(
            { length: copies },
            async () =>
              webhookResponse(
                await receiveWebhook(post(provider, event, headers), {
                  ...provider.adapter,
                  secret: provider.secret,
                  runtime,
                  handle: () => Effect.sleep("1 millis").pipe(Effect.andThen(() => (ran += 1))),
                }),
              ).status,
          ),
        );
        expect(ran).toBe(1);
        expect(statuses.every((status) => status === 200 || status === 409)).toBe(true);
      }),
      { numRuns: Math.min(Number(process.env.FUZZ_RUNS ?? 100), 50) },
    );
  }, 300_000);
});
