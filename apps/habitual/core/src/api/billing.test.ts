import { CurrentTenant, type Tenant } from "@repo/db";
import { decodeBillingEvent, requirePlan, Stripe } from "@repo/payments";
import { type FakePayments, makeFakePayments } from "@repo/payments/testing";
import { defineWebhook } from "@repo/webhooks";
import { stripeWebhook } from "@repo/webhooks/stripe";
import { Cause, Effect, Exit } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleStripeEvent } from "../billing";
import { entitlements, organizations, subscriptions, webhookEvents } from "../db";
import { syncClerkEvent } from "../identity";
import {
  anonymousCaller,
  asMember,
  asUser,
  type GraphQLHarness,
  makeGraphQLHarness,
} from "./test-graphql";

/**
 * Billing end to end: GraphQL through the real schema and auth guards, and the
 * Stripe route's pipeline — signature, ledger (Habitual's `webhook_events`),
 * sync into `subscriptions`/`entitlements`/`organizations.plan` — over PGlite.
 */

const ACME = "org_acme";
const GLOBEX = "org_globex";
const WEBHOOK_SECRET = "whsec_billing_test";
const APP = "https://habitual.test";

let harness: GraphQLHarness;
let payments: FakePayments;

const admin = asMember("user_ada", ACME, "admin");
const member = asMember("user_mo", ACME, "member");
const globexOwner = asMember("user_gil", GLOBEX, "owner");

beforeAll(async () => {
  payments = makeFakePayments();
  harness = await makeGraphQLHarness({
    payments: payments.layer,
    billing: { appUrl: APP, limiter: { limit: 100 } },
    proPriceId: "price_pro",
  });
}, 60_000);
afterAll(async () => {
  await harness.dispose();
});
beforeEach(async () => {
  await harness.database.pg.exec(
    "truncate organizations, billing_customers, subscriptions, entitlements, webhook_events",
  );
  payments.calls.length = 0;
  payments.stripeSubscriptions.clear();
  for (const id of [ACME, GLOBEX]) {
    await harness.runtime.runPromise(
      syncClerkEvent({
        _tag: "OrganizationUpserted",
        organization: { id, name: id, slug: id },
        version: new Date(1),
      }),
    );
  }
});

const CHECKOUT = /* GraphQL */ `
  mutation ($input: CreateCheckoutSessionInput!) {
    createCheckoutSession(input: $input) {
      id
      url
    }
  }
`;
const PORTAL = /* GraphQL */ `
  mutation ($input: CreateBillingPortalSessionInput) {
    createBillingPortalSession(input: $input) {
      url
    }
  }
`;
const BILLING = /* GraphQL */ `
  query {
    billing {
      plan
      features
      subscription {
        status
        plan
        cancelAtPeriodEnd
      }
    }
    organization {
      plan
    }
  }
`;

const codeOf = (result: { errors?: ReadonlyArray<{ extensions: Record<string, unknown> }> }) =>
  result.errors?.[0]?.extensions["code"];

const route = () =>
  defineWebhook({
    ...stripeWebhook({ decode: decodeBillingEvent }),
    secret: WEBHOOK_SECRET,
    runtime: harness.runtime,
    handle: handleStripeEvent,
    onOutcome: () => {},
  });

const deliver = (event: Record<string, unknown>) => {
  const payload = JSON.stringify(event);
  return route()(
    new Request("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: payload,
      headers: {
        "stripe-signature": Stripe.webhooks.generateTestHeaderString({
          payload,
          secret: WEBHOOK_SECRET,
        }),
      },
    }),
  );
};

const subscriptionEvent = (
  id: string,
  type: "created" | "updated" | "deleted",
  status: string,
  created: number,
  customer = "cus_test_1",
) => ({
  id,
  object: "event",
  type: `customer.subscription.${type}`,
  created,
  data: {
    object: {
      object: "subscription",
      id: "sub_1",
      customer,
      status,
      cancel_at_period_end: false,
      items: { data: [{ price: { id: "price_pro" }, current_period_end: 1_900_000_000 }] },
    },
  },
});

/** Checkout once as Acme's admin, which links `cus_test_1` to Acme. */
const linkAcme = async () => {
  const result = await harness.execute(admin, CHECKOUT, { input: { plan: "pro" } });
  expect(result.errors).toBeUndefined();
};

describe("checkout and portal mutations", () => {
  it("are refused to anyone without billing:manage", async () => {
    for (const [caller, code] of [
      [anonymousCaller, "UNAUTHENTICATED"],
      [asUser("user_solo"), "FORBIDDEN"],
      [member, "FORBIDDEN"],
    ] as const) {
      expect(codeOf(await harness.execute(caller, CHECKOUT, { input: { plan: "pro" } }))).toBe(
        code,
      );
      expect(codeOf(await harness.execute(caller, PORTAL, {}))).toBe(code);
    }
    expect(payments.calls).toEqual([]);
  });

  it("start a checkout for the caller's organization only", async () => {
    const result = await harness.execute(admin, CHECKOUT, { input: { plan: "pro" } });
    expect(result.data).toEqual({
      createCheckoutSession: {
        id: "cs_test_1",
        url: "https://checkout.stripe.com/c/pay/cs_test_1",
      },
    });
    expect(payments.calls.at(-1)?.input).toMatchObject({
      clientReferenceId: ACME,
      successUrl: `${APP}/account?billing=success`,
    });
    const [customer] = await harness.database.pg
      .query<{ tenant_id: string; tenant_kind: string }>(
        "select tenant_id, tenant_kind from billing_customers",
      )
      .then((r) => r.rows);
    expect(customer).toEqual({ tenant_id: ACME, tenant_kind: "org" });
  });

  it("reject a foreign return URL and a plan that is not for sale", async () => {
    expect(
      codeOf(
        await harness.execute(admin, CHECKOUT, {
          input: { plan: "pro", successUrl: "https://evil.example/" },
        }),
      ),
    ).toBe("BAD_USER_INPUT");
    expect(codeOf(await harness.execute(admin, CHECKOUT, { input: { plan: "free" } }))).toBe(
      "BAD_USER_INPUT",
    );
    // Not a `BillingPlan` at all: refused by GraphQL's own variable coercion.
    const unknown = await harness.execute(admin, CHECKOUT, { input: { plan: "gold" } });
    expect(unknown.data).toBeUndefined();
    expect(unknown.errors?.[0]?.message).toMatch(/BillingPlan/);
  });

  it("open the portal only for an organization that has a customer", async () => {
    expect(codeOf(await harness.execute(admin, PORTAL, {}))).toBe("NOT_FOUND");
    await linkAcme();
    const result = await harness.execute(admin, PORTAL, {
      input: { returnUrl: `${APP}/settings` },
    });
    expect(result.data).toEqual({
      createBillingPortalSession: { url: "https://billing.stripe.com/p/session/test_1" },
    });
    expect(payments.calls.at(-1)?.input).toEqual({
      customerId: "cus_test_1",
      returnUrl: `${APP}/settings`,
    });
    expect(codeOf(await harness.execute(globexOwner, PORTAL, {}))).toBe("NOT_FOUND");
  });
});

describe("Stripe webhook → subscriptions, entitlements and the org plan", () => {
  it("syncs a subscription for the linked organization and exposes the plan", async () => {
    await linkAcme();
    expect((await deliver(subscriptionEvent("evt_1", "created", "active", 1_000))).status).toBe(
      200,
    );

    const result = await harness.execute(admin, BILLING);
    expect(result.data).toEqual({
      billing: {
        plan: "pro",
        features: ["coach.unlimited", "sms.reminders"],
        subscription: { status: "active", plan: "pro", cancelAtPeriodEnd: false },
      },
      organization: { plan: "pro" },
    });
    // Globex is untouched.
    const globex = await harness.execute(globexOwner, BILLING);
    expect(globex.data).toMatchObject({ billing: { plan: "free", subscription: null } });

    expect(codeOf(await harness.execute(admin, CHECKOUT, { input: { plan: "pro" } }))).toBe(
      "CONFLICT",
    );
  });

  it("applies a redelivered event once and records the duplicate", async () => {
    await linkAcme();
    const event = subscriptionEvent("evt_1", "created", "active", 1_000);
    expect((await deliver(event)).status).toBe(200);
    const again = await deliver(event);
    expect(await again.json()).toEqual({ received: true, duplicate: true });
    const [row] = await harness.database.orm.select().from(webhookEvents);
    expect(row).toMatchObject({
      provider: "stripe",
      eventId: "evt_1",
      eventType: "customer.subscription.created",
      status: "processed",
      attempts: 1,
      duplicates: 1,
    });
    expect(row?.payloadHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not let a late update re-activate a cancelled plan", async () => {
    await linkAcme();
    await deliver(subscriptionEvent("evt_1", "created", "active", 1_000));
    await deliver(subscriptionEvent("evt_3", "deleted", "canceled", 3_000));
    await deliver(subscriptionEvent("evt_2", "updated", "active", 2_000));
    await deliver(subscriptionEvent("evt_4", "updated", "active", 4_000));

    const [sub] = await harness.database.orm.select().from(subscriptions);
    expect(sub?.status).toBe("canceled");
    const [org] = await harness.database.orm.select().from(organizations).limit(1);
    expect(org?.plan).toBe("free");
    const rows = await harness.database.orm.select().from(entitlements);
    expect(rows.every((row) => !row.active)).toBe(true);
  });

  it("acknowledges events for customers it never linked, and changes nothing", async () => {
    const response = await deliver(subscriptionEvent("evt_9", "created", "active", 1_000, "cus_x"));
    expect(response.status).toBe(200);
    expect(await harness.database.orm.select().from(subscriptions)).toEqual([]);
  });

  it("completes a checkout delivered before `created`, by re-fetching the subscription", async () => {
    await linkAcme();
    payments.stripeSubscriptions.set("sub_1", {
      subscriptionId: "sub_1",
      customerId: "cus_test_1",
      status: "trialing",
      priceIds: ["price_pro"],
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
    const completed = await deliver({
      id: "evt_c",
      object: "event",
      type: "checkout.session.completed",
      created: 1_000,
      data: {
        object: {
          object: "checkout.session",
          id: "cs_1",
          customer: "cus_test_1",
          subscription: "sub_1",
        },
      },
    });
    expect(completed.status).toBe(200);
    expect((await harness.database.orm.select().from(subscriptions))[0]?.status).toBe("trialing");
  });

  it("answers 500 when the re-fetch fails, and processes the retry", async () => {
    await linkAcme();
    const checkout = {
      id: "evt_c2",
      object: "event",
      type: "checkout.session.completed",
      created: 1_000,
      data: {
        object: {
          object: "checkout.session",
          id: "cs_1",
          customer: "cus_test_1",
          subscription: "sub_1",
        },
      },
    };
    expect((await deliver(checkout)).status).toBe(500);
    const [failed] = await harness.database.orm.select().from(webhookEvents);
    expect(failed).toMatchObject({
      status: "failed",
      lastError: expect.stringContaining("PaymentsError: not_found"),
    });

    payments.stripeSubscriptions.set("sub_1", {
      subscriptionId: "sub_1",
      customerId: "cus_test_1",
      status: "active",
      priceIds: ["price_pro"],
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
    expect((await deliver(checkout)).status).toBe(200);
    expect((await harness.database.orm.select().from(webhookEvents))[0]).toMatchObject({
      status: "processed",
      attempts: 2,
    });
  });
});

describe("requirePlan over Habitual's tables", () => {
  const asTenant = (tenant: Tenant) =>
    harness.runtime.runPromiseExit(
      requirePlan("pro").pipe(Effect.provideService(CurrentTenant, tenant)),
    );

  it("is FORBIDDEN until the organization's subscription syncs", async () => {
    const acme: Tenant = { tenantId: ACME, kind: "org" };
    const denied = await asTenant(acme);
    expect(Exit.isFailure(denied) && Cause.squash(denied.cause)).toMatchObject({
      _tag: "ForbiddenError",
    });
    await linkAcme();
    await deliver(subscriptionEvent("evt_1", "created", "active", 1_000));
    expect(await asTenant(acme)).toEqual(Exit.void);
    // The same id as a user tenant is a different tenant.
    expect(Exit.isFailure(await asTenant({ tenantId: ACME, kind: "user" }))).toBe(true);
  });
});
