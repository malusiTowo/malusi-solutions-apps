import {
  anonymous,
  apiKeyAuth,
  type AuthContext,
  CurrentUser,
  RolePermissions,
  sessionAuth,
} from "@repo/auth";
import { CurrentTenant, type Tenant } from "@repo/db/tenant";
import { Cause, Effect, Exit, Layer } from "effect";
import { beforeEach, describe, expect, it } from "vitest";
import { openBillingPortal, startCheckout, syncSubscriptionEvent } from "./billing";
import { BillingCatalog, makeBillingCatalog } from "./catalog";
import { BillingConfig, type BillingConfigShape, makeBillingConfig } from "./config";
import { Entitlements, EntitlementsLive, requireEntitlement, requirePlan } from "./entitlements";
import { PaymentsError } from "./errors";
import type { BillingEvent } from "./events";
import type { SubscriptionSnapshot, SubscriptionStatus } from "./model";
import type { Payments } from "./service";
import type { BillingStore } from "./store";
import {
  type FakePayments,
  makeFakePayments,
  makeMemoryBillingStore,
  type MemoryBillingStore,
} from "./testing";

const catalog = makeBillingCatalog({
  defaultPlan: "free",
  plans: { free: { rank: 0, features: [] }, pro: { rank: 1, features: ["reports"] } },
  prices: [{ priceId: "price_pro", plan: "pro" }],
});

const ACME: Tenant = { tenantId: "org_acme", kind: "org" };
const member = (role: "owner" | "admin" | "member", orgId = "org_acme"): AuthContext =>
  sessionAuth({
    userId: `user_${role}`,
    sessionId: "sess_1",
    orgId,
    orgRole: role,
    orgPermissions: RolePermissions[role],
  });

let store: MemoryBillingStore;
let payments: FakePayments;
let config: BillingConfigShape;

beforeEach(() => {
  store = makeMemoryBillingStore();
  payments = makeFakePayments();
  config = makeBillingConfig({ appUrl: "https://app.example", limiter: { limit: 3 } });
});

const layer = () =>
  Layer.mergeAll(
    store.layer,
    payments.layer,
    Layer.succeed(BillingCatalog, catalog),
    Layer.succeed(BillingConfig, config),
    EntitlementsLive.pipe(
      Layer.provide(Layer.merge(store.layer, Layer.succeed(BillingCatalog, catalog))),
    ),
  );

const run = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    CurrentUser | Payments | BillingStore | BillingCatalog | BillingConfig | Entitlements
  >,
  auth: AuthContext = member("admin"),
) =>
  Effect.runPromiseExit(
    effect.pipe(Effect.provideService(CurrentUser, auth), Effect.provide(layer())),
  );

const failure = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined;

const snapshot = (
  status: SubscriptionStatus,
  overrides: Partial<SubscriptionSnapshot> = {},
): SubscriptionSnapshot => ({
  subscriptionId: "sub_1",
  customerId: "cus_test_1",
  status,
  priceIds: ["price_pro"],
  currentPeriodEnd: new Date("2027-12-01T00:00:00Z"),
  cancelAtPeriodEnd: false,
  ...overrides,
});

let eventCount = 0;
const changed = (
  status: SubscriptionStatus,
  at: number,
  type: "created" | "updated" | "deleted" = "updated",
  overrides: Partial<SubscriptionSnapshot> = {},
): BillingEvent => ({
  _tag: "SubscriptionChanged",
  eventId: `evt_${++eventCount}`,
  eventType: `customer.subscription.${type}`,
  occurredAt: new Date(at * 1000),
  subscription: snapshot(status, overrides),
});

const link = () => Effect.runPromise(store.linkCustomer(ACME, "cus_test_1"));
const sync = (...events: ReadonlyArray<BillingEvent>) =>
  Effect.runPromise(Effect.forEach(events, syncSubscriptionEvent).pipe(Effect.provide(layer())));

describe("startCheckout", () => {
  it("needs a signed-in member holding billing:manage", async () => {
    expect(failure(await run(startCheckout({ plan: "pro" }), anonymous))).toMatchObject({
      _tag: "UnauthorizedError",
    });
    expect(failure(await run(startCheckout({ plan: "pro" }), member("member")))).toMatchObject({
      _tag: "ForbiddenError",
    });
    const key = apiKeyAuth({ apiKeyId: "k", orgId: "org_acme", scopes: ["billing:manage"] });
    expect(failure(await run(startCheckout({ plan: "pro" }), key))).toMatchObject({
      _tag: "ForbiddenError",
    });
    const solo = sessionAuth({ userId: "user_solo", sessionId: "s" });
    expect(failure(await run(startCheckout({ plan: "pro" }), solo))).toMatchObject({
      _tag: "ForbiddenError",
    });
    expect(payments.calls).toEqual([]);
  });

  it("links a customer to the org first, then opens a subscription checkout for it", async () => {
    const exit = await run(startCheckout({ plan: "pro" }), member("owner"));
    expect(exit).toEqual(
      Exit.succeed({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }),
    );
    expect(payments.calls.map((call) => call.operation)).toEqual([
      "createCustomer",
      "createCheckoutSession",
    ]);
    expect(payments.calls[1]?.input).toMatchObject({
      priceId: "price_pro",
      customerId: "cus_test_1",
      clientReferenceId: "org_acme",
      metadata: { tenant_id: "org_acme", tenant_kind: "org" },
      successUrl: "https://app.example/account?billing=success",
      cancelUrl: "https://app.example/account?billing=cancelled",
    });
    expect(payments.calls[0]?.input).toMatchObject({
      idempotencyKey: expect.stringMatching(/^billing-customer:[0-9a-f]{64}$/),
    });

    await run(startCheckout({ plan: "pro" }));
    expect(payments.calls.filter((call) => call.operation === "createCustomer")).toHaveLength(1);
  });

  it("refuses unknown and unsellable plans, foreign return URLs, and a second subscription", async () => {
    expect(failure(await run(startCheckout({ plan: "enterprise" })))).toMatchObject({
      reason: "invalid_request",
    });
    expect(failure(await run(startCheckout({ plan: "free" })))).toMatchObject({
      reason: "invalid_request",
      message: "That plan cannot be purchased",
    });
    expect(
      failure(await run(startCheckout({ plan: "pro", successUrl: "https://evil.example/" }))),
    ).toMatchObject({
      reason: "invalid_request",
      message: "successUrl is not an allowed return URL",
    });

    await link();
    await sync(changed("active", 100, "created"));
    expect(failure(await run(startCheckout({ plan: "pro" })))).toMatchObject({
      reason: "conflict",
    });
    expect(payments.calls.filter((call) => call.operation === "createCheckoutSession")).toEqual([]);
  });

  it("rate-limits session creation per tenant", async () => {
    for (let i = 0; i < 3; i++) await run(startCheckout({ plan: "pro" }));
    expect(failure(await run(startCheckout({ plan: "pro" })))).toMatchObject({
      reason: "rate_limited",
    });
  });
});

describe("openBillingPortal", () => {
  it("returns a portal URL for the org's own customer, only for billing managers", async () => {
    expect(failure(await run(openBillingPortal({})))).toMatchObject({ reason: "not_found" });
    await link();
    expect(await run(openBillingPortal({}))).toEqual(
      Exit.succeed({ url: "https://billing.stripe.com/p/session/test_1" }),
    );
    expect(payments.calls.at(-1)?.input).toEqual({
      customerId: "cus_test_1",
      returnUrl: "https://app.example/account",
    });
    expect(failure(await run(openBillingPortal({}), member("member")))).toMatchObject({
      _tag: "ForbiddenError",
    });
    // Another org's admin gets its own (missing) customer, never Acme's.
    expect(failure(await run(openBillingPortal({}), member("admin", "org_globex")))).toMatchObject({
      reason: "not_found",
    });
    expect(
      failure(await run(openBillingPortal({ returnUrl: "https://evil.example/" }))),
    ).toMatchObject({ reason: "invalid_request" });
  });
});

describe("syncSubscriptionEvent", () => {
  beforeEach(link);

  it("syncs a subscription and grants the plan's features to the right tenant", async () => {
    const [result] = await sync(changed("active", 100, "created"));
    expect(result).toEqual({ _tag: "Applied", tenant: ACME, plan: "pro" });
    expect(store.plans.get("org:org_acme")).toBe("pro");
    const entitlements = await Effect.runPromise(store.listEntitlements(ACME));
    expect(entitlements).toEqual([
      { feature: "reports", sourceSubscriptionId: "sub_1", active: true, expiresAt: null },
    ]);
  });

  it("walks active → past_due → canceled, revoking access at the end", async () => {
    await sync(changed("active", 100, "created"), changed("past_due", 200));
    expect(store.plans.get("org:org_acme")).toBe("pro");
    await sync(changed("canceled", 300, "deleted"));
    expect(store.plans.get("org:org_acme")).toBe("free");
    expect((await Effect.runPromise(store.listEntitlements(ACME)))[0]?.active).toBe(false);
  });

  it("never lets a late update re-activate a cancelled subscription", async () => {
    await sync(changed("active", 100, "created"), changed("canceled", 300, "deleted"));
    const [late] = await sync(changed("active", 200), changed("active", 400));
    expect(late).toEqual({ _tag: "Stale" });
    expect(store.subscription("sub_1")?.status).toBe("canceled");
    expect(store.plans.get("org:org_acme")).toBe("free");
  });

  it("ignores an older event that arrives after a newer one", async () => {
    await sync(changed("past_due", 200), changed("active", 100, "created"));
    expect(store.subscription("sub_1")).toMatchObject({ status: "past_due" });
  });

  it("re-fetches from Stripe when two events share a second", async () => {
    payments.stripeSubscriptions.set("sub_1", snapshot("active"));
    await sync(changed("active", 100, "created"), changed("past_due", 200));
    // Stripe stamped a second change in the same second; it is the current state.
    const [tie] = await sync(changed("active", 200));
    expect(tie).toMatchObject({ _tag: "Applied" });
    expect(payments.calls.map((call) => call.operation)).toEqual(["getSubscription"]);
    expect(store.subscription("sub_1")?.status).toBe("active");
  });

  it("fails (so Stripe retries) when the re-fetch times out", async () => {
    await sync(changed("active", 100, "created"));
    payments.failNext(
      "getSubscription",
      new PaymentsError({ reason: "connection", detail: "timed out" }),
    );
    const exit = await Effect.runPromiseExit(
      syncSubscriptionEvent(changed("past_due", 100)).pipe(Effect.provide(layer())),
    );
    expect(failure(exit)).toMatchObject({ reason: "connection" });
  });

  it("completes a checkout by re-fetching its subscription, before or after `created`", async () => {
    payments.stripeSubscriptions.set("sub_1", snapshot("active"));
    const checkout: BillingEvent = {
      _tag: "CheckoutCompleted",
      eventId: "evt_checkout",
      eventType: "checkout.session.completed",
      occurredAt: new Date(150_000),
      sessionId: "cs_1",
      customerId: "cus_test_1",
      subscriptionId: "sub_1",
    };
    const [result] = await sync(checkout, changed("active", 100, "created"));
    expect(result).toMatchObject({ _tag: "Applied", plan: "pro" });
    expect(store.subscription("sub_1")?.status).toBe("active");
  });

  it("skips what it cannot attribute: no subscription, no customer, unknown customer", async () => {
    const base = {
      _tag: "CheckoutCompleted",
      eventId: "evt_c",
      eventType: "checkout.session.completed",
      occurredAt: new Date(0),
      sessionId: "cs_1",
    } as const;
    const results = await sync(
      { ...base, customerId: "cus_test_1", subscriptionId: null },
      { ...base, customerId: null, subscriptionId: "sub_1" },
      { ...base, customerId: "cus_stranger", subscriptionId: "sub_1" },
      changed("active", 100, "created", { customerId: "cus_stranger" }),
    );
    expect(results).toEqual([
      { _tag: "Skipped", reason: "no_subscription" },
      { _tag: "Skipped", reason: "no_customer" },
      { _tag: "Skipped", reason: "customer_not_linked" },
      { _tag: "Skipped", reason: "customer_not_linked" },
    ]);
  });

  it("refuses a re-fetched subscription belonging to another customer", async () => {
    payments.stripeSubscriptions.set("sub_1", snapshot("active", { customerId: "cus_other" }));
    const [result] = await sync({
      _tag: "CheckoutCompleted",
      eventId: "evt_c",
      eventType: "checkout.session.completed",
      occurredAt: new Date(0),
      sessionId: "cs_1",
      customerId: "cus_test_1",
      subscriptionId: "sub_1",
    });
    expect(result).toEqual({ _tag: "Skipped", reason: "customer_mismatch" });
  });

  it("handles upgrade and downgrade between known and unknown prices", async () => {
    await sync(changed("active", 100, "created", { priceIds: ["price_legacy"] }));
    expect(store.plans.get("org:org_acme")).toBe("free");
    await sync(changed("active", 200, "updated", { priceIds: ["price_legacy", "price_pro"] }));
    expect(store.plans.get("org:org_acme")).toBe("pro");
    await sync(changed("active", 300, "updated", { priceIds: ["price_legacy"] }));
    expect(store.plans.get("org:org_acme")).toBe("free");
  });
});

describe("requirePlan / requireEntitlement", () => {
  const asTenant = <A, E>(
    effect: Effect.Effect<A, E, Entitlements | BillingCatalog | CurrentTenant>,
    tenant: Tenant = ACME,
  ) =>
    Effect.runPromiseExit(
      effect.pipe(Effect.provideService(CurrentTenant, tenant), Effect.provide(layer())),
    );

  it("denies with FORBIDDEN until the tenant holds the plan, then allows", async () => {
    expect(failure(await asTenant(requirePlan("pro")))).toMatchObject({
      _tag: "ForbiddenError",
      reason: "forbidden",
      message: "Forbidden",
    });
    expect(failure(await asTenant(requireEntitlement("reports")))).toMatchObject({
      _tag: "ForbiddenError",
    });
    expect(await asTenant(requirePlan("free"))).toEqual(Exit.void);

    await link();
    await sync(changed("trialing", 100, "created"));
    expect(await asTenant(requirePlan("pro"))).toEqual(Exit.void);
    expect(await asTenant(requireEntitlement("reports"))).toEqual(Exit.void);
    expect(
      failure(await asTenant(requirePlan("pro"), { tenantId: "org_globex", kind: "org" })),
    ).toMatchObject({ _tag: "ForbiddenError" });
  });

  it("treats an unknown plan name as a defect, not a denial", async () => {
    const exit = await asTenant(requirePlan("platinum"));
    expect(Exit.isFailure(exit) && Cause.isDie(exit.cause)).toBe(true);
  });

  it("needs a current tenant", async () => {
    const exit = await Effect.runPromiseExit(
      // The type demands a tenant; this checks the runtime refuses when one is missing.
      requirePlan("pro").pipe(Effect.provide(layer())) as unknown as Effect.Effect<void, unknown>,
    );
    expect(failure(exit)).toMatchObject({ _tag: "TenantError", reason: "unauthenticated" });
  });
});
