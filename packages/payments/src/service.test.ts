import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Cause, ConfigProvider, Effect, Exit, Layer } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makePayments, Payments, PaymentsLive } from "./service";

/** A local stand-in for api.stripe.com, scripted per test. */
type Reply = { readonly status: number; readonly body: unknown; readonly delayMs?: number };

let server: Server;
let port = 0;
let replies: Array<Reply> = [];
let seen: Array<{
  readonly method: string;
  readonly path: string;
  readonly idempotencyKey?: string;
}> = [];

const subscription = {
  object: "subscription",
  id: "sub_1",
  customer: "cus_1",
  status: "active",
  cancel_at_period_end: false,
  items: {
    object: "list",
    data: [{ price: { id: "price_pro" }, current_period_end: 1_900_000_000 }],
  },
};

beforeAll(async () => {
  server = createServer((request: IncomingMessage, response) => {
    request.resume();
    request.on("end", () => {
      const key = request.headers["idempotency-key"];
      seen.push({
        method: request.method ?? "",
        path: request.url ?? "",
        ...(typeof key === "string" ? { idempotencyKey: key } : {}),
      });
      const reply = replies.shift() ?? { status: 500, body: { error: { message: "unscripted" } } };
      setTimeout(() => {
        response.writeHead(reply.status, { "content-type": "application/json" });
        response.end(JSON.stringify(reply.body));
      }, reply.delayMs ?? 0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(() => {
  replies = [];
  seen = [];
});

const payments = (options: { timeout?: number; maxRetries?: number } = {}) =>
  makePayments({
    secretKey: "sk_test_local",
    host: "127.0.0.1",
    port,
    protocol: "http",
    timeout: options.timeout ?? 2000,
    ...(options.maxRetries === undefined ? {} : { maxRetries: options.maxRetries }),
  });

const squash = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined;

const unavailable: Reply = { status: 503, body: { error: { type: "api_error", message: "busy" } } };

describe("Payments over HTTP", () => {
  it("retries transient failures and returns a normalised snapshot", async () => {
    replies = [unavailable, unavailable, { status: 200, body: subscription }];
    const snapshot = await Effect.runPromise(payments().getSubscription("sub_1"));
    expect(seen).toHaveLength(3);
    expect(snapshot).toEqual({
      subscriptionId: "sub_1",
      customerId: "cus_1",
      status: "active",
      priceIds: ["price_pro"],
      currentPeriodEnd: new Date(1_900_000_000_000),
      cancelAtPeriodEnd: false,
    });
  });

  it("gives up after the retry budget, and never retries a client error", async () => {
    replies = [unavailable, unavailable, unavailable];
    expect(squash(await Effect.runPromiseExit(payments().getSubscription("sub_1")))).toMatchObject({
      reason: "provider",
    });
    expect(seen).toHaveLength(3);

    seen = [];
    replies = [
      {
        status: 404,
        body: {
          error: { type: "invalid_request_error", message: "No such subscription: 'sub_x'" },
        },
      },
    ];
    const missing = squash(await Effect.runPromiseExit(payments().getSubscription("sub_x")));
    expect(missing).toMatchObject({ reason: "not_found", message: "Billing record not found" });
    expect(seen).toHaveLength(1);
  });

  it("times out a slow Stripe as a connection failure", async () => {
    replies = [{ status: 200, body: subscription, delayMs: 1500 }];
    const exit = await Effect.runPromiseExit(
      payments({ timeout: 200, maxRetries: 0 }).getSubscription("sub_1"),
    );
    expect(squash(exit)).toMatchObject({ reason: "connection" });
  });

  it("keeps one idempotency key across the retries of a create", async () => {
    replies = [
      unavailable,
      {
        status: 200,
        body: { id: "cs_1", object: "checkout.session", url: "https://pay.example/cs_1" },
      },
    ];
    const session = await Effect.runPromise(
      payments().createCheckoutSession({
        priceId: "price_pro",
        customerId: "cus_1",
        successUrl: "https://app.example/ok",
        cancelUrl: "https://app.example/no",
        clientReferenceId: "org_1",
        metadata: { tenant_id: "org_1", tenant_kind: "org" },
      }),
    );
    expect(session).toEqual({ id: "cs_1", url: "https://pay.example/cs_1" });
    expect(seen).toHaveLength(2);
    expect(seen[0]?.idempotencyKey).toBeDefined();
    expect(seen[1]?.idempotencyKey).toBe(seen[0]?.idempotencyKey);
  });

  it("fails a hosted checkout that comes back without a URL", async () => {
    replies = [{ status: 200, body: { id: "cs_1", object: "checkout.session", url: null } }];
    const exit = await Effect.runPromiseExit(
      payments().createCheckoutSession({
        priceId: "price_pro",
        customerId: "cus_1",
        successUrl: "https://app.example/ok",
        cancelUrl: "https://app.example/no",
        clientReferenceId: "org_1",
        metadata: {},
      }),
    );
    expect(squash(exit)).toMatchObject({ reason: "provider" });
  });

  it("rejects a subscription response it cannot decode", async () => {
    replies = [{ status: 200, body: { ...subscription, status: "something_new" } }];
    expect(squash(await Effect.runPromiseExit(payments().getSubscription("sub_1")))).toMatchObject({
      reason: "provider",
    });
  });
});

describe("PaymentsLive", () => {
  it("builds without a key, and fails each call with not_configured", async () => {
    for (const env of [new Map<string, string>(), new Map([["STRIPE_SECRET_KEY", "  "]])]) {
      const layer = PaymentsLive.pipe(
        Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(env))),
      );
      const exit = await Effect.runPromiseExit(
        Effect.flatMap(Payments, (live) => live.getSubscription("sub_1")).pipe(
          Effect.provide(layer),
        ),
      );
      expect(squash(exit)).toMatchObject({ reason: "not_configured" });
    }
  });
});
