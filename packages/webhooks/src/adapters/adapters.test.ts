import { createHmac, randomBytes } from "node:crypto";
import type { ClerkSyncEvent } from "@repo/auth/webhook";
import { decodeBillingEvent, type BillingEvent, Stripe } from "@repo/payments";
import type { SmsWebhookEvent } from "@repo/sms/webhook";
import { Effect, Either, ManagedRuntime } from "effect";
import { afterAll, describe, expect, it } from "vitest";
import { defineWebhook } from "../define";
import type { WebhookLedger } from "../ledger";
import { makeMemoryLedger } from "../testing";
import { clerkWebhook } from "./clerk";
import { sentWebhook } from "./sent";
import { stripeWebhook } from "./stripe";

const runtimes: Array<ManagedRuntime.ManagedRuntime<WebhookLedger, never>> = [];
afterAll(async () => {
  await Promise.all(runtimes.map((runtime) => runtime.dispose()));
});
const freshRuntime = () => {
  const runtime = ManagedRuntime.make(makeMemoryLedger().layer);
  runtimes.push(runtime);
  return runtime;
};

const post = (path: string, body: string, headers: Record<string, string>) =>
  new Request(`http://localhost/api/webhooks/${path}`, { method: "POST", body, headers });

const nowSeconds = () => Math.floor(Date.now() / 1000);

// -- Stripe ----------------------------------------------------------------------

describe("stripeWebhook", () => {
  const secret = `whsec_${randomBytes(16).toString("hex")}`;
  const subscriptionEvent = (id = "evt_1") =>
    JSON.stringify({
      id,
      object: "event",
      type: "customer.subscription.updated",
      created: nowSeconds(),
      data: {
        object: {
          object: "subscription",
          id: "sub_1",
          customer: "cus_1",
          status: "active",
          cancel_at_period_end: false,
          items: {
            data: [{ price: { id: "price_pro" }, current_period_end: nowSeconds() + 86400 }],
          },
        },
      },
    });

  const header = (payload: string, timestamp = nowSeconds(), key = secret) =>
    Stripe.webhooks.generateTestHeaderString({ payload, secret: key, timestamp });

  const setup = () => {
    const handled: Array<BillingEvent> = [];
    const route = defineWebhook({
      ...stripeWebhook({ decode: decodeBillingEvent }),
      secret,
      runtime: freshRuntime(),
      handle: (event) => Effect.sync(() => handled.push(event)),
      onOutcome: () => {},
    });
    return { route, handled };
  };

  it("verifies, decodes and processes a subscription event once", async () => {
    const { route, handled } = setup();
    const body = subscriptionEvent();
    expect((await route(post("stripe", body, { "stripe-signature": header(body) }))).status).toBe(
      200,
    );
    const again = await route(post("stripe", body, { "stripe-signature": header(body) }));
    expect(await again.json()).toEqual({ received: true, duplicate: true });
    expect(handled).toHaveLength(1);
    expect(handled[0]).toMatchObject({
      _tag: "SubscriptionChanged",
      eventId: "evt_1",
      subscription: { subscriptionId: "sub_1", customerId: "cus_1", status: "active" },
    });
  });

  it("rejects a missing header (400), a tampered body or wrong key (401)", async () => {
    const { route, handled } = setup();
    const body = subscriptionEvent();
    expect((await route(post("stripe", body, {}))).status).toBe(400);
    expect((await route(post("stripe", body, { "stripe-signature": " " }))).status).toBe(400);
    const tampered = body.replace("active", "canceled");
    expect(
      (await route(post("stripe", tampered, { "stripe-signature": header(body) }))).status,
    ).toBe(401);
    expect(
      (
        await route(
          post("stripe", body, { "stripe-signature": header(body, nowSeconds(), "whsec_other") }),
        )
      ).status,
    ).toBe(401);
    expect(handled).toEqual([]);
  });

  it("rejects malformed headers: no timestamp, a non-numeric one, no v1", async () => {
    const { route } = setup();
    const body = subscriptionEvent();
    const valid = header(body);
    const v1 = valid.split(",").find((part) => part.startsWith("v1="));
    for (const signature of ["garbage", `t=abc,${v1}`, `t=${nowSeconds()}`, `${v1}`]) {
      expect((await route(post("stripe", body, { "stripe-signature": signature }))).status).toBe(
        401,
      );
    }
  });

  it("acknowledges a signed empty body as ignored, like any non-JSON body", async () => {
    const { route, handled } = setup();
    const response = await route(post("stripe", "", { "stripe-signature": header("") }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, ignored: true });
    expect(handled).toEqual([]);
  });

  it("refuses a duplicate t= that would pass an old signature off as fresh", async () => {
    const { route, handled } = setup();
    const body = subscriptionEvent();
    const old = nowSeconds() - 30 * 86400;
    const v1 = header(body, old)
      .split(",")
      .find((part) => part.startsWith("v1="));
    for (const signature of [
      `t=${nowSeconds()},t=${old},${v1}`,
      `t=${old},t=${nowSeconds()},${v1}`,
    ]) {
      expect((await route(post("stripe", body, { "stripe-signature": signature }))).status).toBe(
        401,
      );
    }
    expect(handled).toEqual([]);
  });

  it("refuses an empty or malformed v1, even with a body that is not JSON", async () => {
    const { route } = setup();
    for (const body of [subscriptionEvent(), "{not json", ""]) {
      for (const signature of [
        `t=${nowSeconds()},v1=`,
        `t=${nowSeconds()},v1=zz`,
        `t=${nowSeconds()},v1=${"g".repeat(64)}`,
        `t=${nowSeconds()},v1=${"a".repeat(63)}`,
        `t=${nowSeconds()},v0=${"a".repeat(64)}`,
        `t=${nowSeconds()},,v1=${"a".repeat(64)}`,
      ]) {
        const response = await route(post("stripe", body, { "stripe-signature": signature }));
        expect(response.status).toBe(401);
      }
    }
  });

  it("accepts any one of several v1 signatures, as during a secret rotation", async () => {
    const { route } = setup();
    const body = subscriptionEvent();
    const valid = header(body);
    const rotated = `${valid},v1=${"0".repeat(64)}`;
    expect((await route(post("stripe", body, { "stripe-signature": rotated }))).status).toBe(200);
  });

  it("is stale outside the tolerance, in the past and in the future", async () => {
    const { route } = setup();
    const body = subscriptionEvent();
    for (const at of [nowSeconds() - 3600, nowSeconds() + 3600]) {
      const response = await route(post("stripe", body, { "stripe-signature": header(body, at) }));
      expect(response.status).toBe(401);
      expect(await response.text()).toBe("Stale webhook");
    }
  });

  it("acknowledges signed invalid JSON, other event types and unknown shapes", async () => {
    const { route, handled } = setup();
    const bodies = [
      "{not json",
      JSON.stringify({ id: "evt_2", object: "event", type: "invoice.paid", created: 1, data: {} }),
      JSON.stringify({ id: "evt_3", object: "event", type: "customer.subscription.updated" }),
      JSON.stringify({ object: "event", type: "customer.subscription.updated" }),
    ];
    for (const body of bodies) {
      const response = await route(post("stripe", body, { "stripe-signature": header(body) }));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true, ignored: true });
    }
    expect(handled).toEqual([]);
  });
});

// -- Sent ------------------------------------------------------------------------

describe("sentWebhook", () => {
  const secret = `whsec_${randomBytes(24).toString("base64")}`;
  const sign = (id: string, ts: string, body: string) => {
    const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const digest = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
    return { "x-webhook-id": id, "x-webhook-timestamp": ts, "x-webhook-signature": `v1,${digest}` };
  };
  const delivered = JSON.stringify({
    field: "message",
    event: "message.delivered",
    payload: { message_id: "msg_1" },
  });

  it("dedupes on the signed delivery id, and keeps the status codes", async () => {
    const handled: Array<SmsWebhookEvent> = [];
    const route = defineWebhook({
      ...sentWebhook(),
      secret,
      runtime: freshRuntime(),
      handle: (event) => Effect.sync(() => handled.push(event)),
      onOutcome: () => {},
    });
    const ts = String(nowSeconds());
    expect((await route(post("sent", delivered, sign("wh_1", ts, delivered)))).status).toBe(200);
    expect((await route(post("sent", delivered, sign("wh_1", ts, delivered)))).status).toBe(200);
    expect(handled).toHaveLength(1);

    expect((await route(post("sent", delivered, {}))).status).toBe(400);
    const forged = { ...sign("wh_2", ts, delivered), "x-webhook-signature": "v1,AAAA" };
    expect((await route(post("sent", delivered, forged))).status).toBe(401);
    const old = String(nowSeconds() - 3600);
    expect((await route(post("sent", delivered, sign("wh_3", old, delivered)))).status).toBe(401);
    const odd = JSON.stringify({ field: "other" });
    const ignored = await route(post("sent", odd, sign("wh_4", ts, odd)));
    expect(await ignored.json()).toEqual({ received: true, ignored: true });
    expect(handled).toHaveLength(1);
  });
});

// -- Clerk -----------------------------------------------------------------------

describe("clerkWebhook", () => {
  const secret = `whsec_${randomBytes(24).toString("base64")}`;
  const svix = (body: string, id = "msg_1", at = nowSeconds()) => {
    const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const signature = createHmac("sha256", key).update(`${id}.${at}.${body}`).digest("base64");
    return { "svix-id": id, "svix-timestamp": String(at), "svix-signature": `v1,${signature}` };
  };
  const userCreated = JSON.stringify({
    type: "user.created",
    data: { id: "user_1", first_name: "Zoë", updated_at: 1_700_000_000_000 },
  });

  const setup = (handle?: (event: ClerkSyncEvent) => Effect.Effect<void, string>) => {
    const handled: Array<ClerkSyncEvent> = [];
    const route = defineWebhook({
      ...clerkWebhook(),
      secret,
      runtime: freshRuntime(),
      handle: handle ?? ((event) => Effect.sync(() => void handled.push(event))),
      onOutcome: () => {},
    });
    return { route, handled };
  };

  it("keeps the Clerk route's status codes: 501, 400, 401, 413, 200 ignored, 500", async () => {
    const { route, handled } = setup();
    const unconfigured = defineWebhook({
      ...clerkWebhook(),
      secret: undefined,
      runtime: freshRuntime(),
      handle: () => Effect.void,
      onOutcome: () => {},
    });
    expect((await unconfigured(post("clerk", userCreated, svix(userCreated)))).status).toBe(501);
    expect((await route(post("clerk", userCreated, {}))).status).toBe(400);
    const { "svix-signature": _omit, ...partial } = svix(userCreated);
    expect((await route(post("clerk", userCreated, partial))).status).toBe(400);
    expect(
      (
        await route(
          post("clerk", userCreated, { ...svix(userCreated), "svix-signature": "v1,AAAA" }),
        )
      ).status,
    ).toBe(401);
    expect(
      (await route(post("clerk", userCreated, svix(userCreated, "msg_2", nowSeconds() - 3600))))
        .status,
    ).toBe(401);
    const big = JSON.stringify({ type: "user.created", pad: "x".repeat(300 * 1024) });
    expect((await route(post("clerk", big, svix(big)))).status).toBe(413);
    const unknown = JSON.stringify({ type: "email.created", data: {} });
    expect(await (await route(post("clerk", unknown, svix(unknown)))).json()).toEqual({
      received: true,
      ignored: true,
    });
    expect(handled).toEqual([]);

    const { route: failing } = setup(() => Effect.fail("db down"));
    expect((await failing(post("clerk", userCreated, svix(userCreated)))).status).toBe(500);
  });

  it("applies an event once however often Svix redelivers it", async () => {
    const { route, handled } = setup();
    for (let i = 0; i < 3; i++) {
      expect((await route(post("clerk", userCreated, svix(userCreated, "msg_9")))).status).toBe(
        200,
      );
    }
    expect(handled).toHaveLength(1);
    expect(handled[0]).toMatchObject({ _tag: "UserUpserted", user: { id: "user_1" } });
  });
});

describe("decode passthrough", () => {
  it("only hands the handler events the decoder accepted", () => {
    expect(Either.isLeft(decodeBillingEvent({ id: "evt_1", object: "event", type: "x" }))).toBe(
      true,
    );
  });
});
