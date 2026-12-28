import { describe, expect, it } from "vitest";
import {
  deriveEntitlements,
  makeBillingCatalog,
  planForPrices,
  priceForPlan,
  rankOf,
} from "./catalog";
import { type SubscriptionStatus, SubscriptionStatuses } from "./model";

const catalog = makeBillingCatalog({
  defaultPlan: "free",
  plans: {
    free: { rank: 0, features: [] },
    pro: { rank: 1, features: ["reports", "sms"] },
    team: { rank: 2, features: ["reports", "sms", "seats"] },
  },
  prices: [
    { priceId: "price_pro", plan: "pro" },
    { priceId: "price_team", plan: "team" },
    { priceId: undefined, plan: "team" },
  ],
});

const NOW = new Date("2026-12-28T00:00:00Z");
const later = new Date("2027-01-28T00:00:00Z");
const earlier = new Date("2026-12-01T00:00:00Z");

const sub = (
  overrides: Partial<{
    subscriptionId: string;
    status: SubscriptionStatus;
    plan: string | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
  }> = {},
) => ({
  subscriptionId: "sub_1",
  status: "active" as SubscriptionStatus,
  plan: "pro",
  currentPeriodEnd: later,
  cancelAtPeriodEnd: false,
  ...overrides,
});

describe("billing catalog", () => {
  it("rejects an inconsistent catalog at construction", () => {
    expect(() =>
      makeBillingCatalog({
        defaultPlan: "none",
        plans: { free: { rank: 0, features: [] } },
        prices: [],
      }),
    ).toThrow(/default plan/);
    expect(() =>
      makeBillingCatalog({
        defaultPlan: "free",
        plans: { free: { rank: 0, features: [] } },
        prices: [{ priceId: "price_x", plan: "ghost" }],
      }),
    ).toThrow(/unknown plan/);
  });

  it("maps prices both ways and skips unconfigured ones", () => {
    expect(priceForPlan(catalog, "pro")).toBe("price_pro");
    expect(priceForPlan(catalog, "free")).toBeNull();
    expect(catalog.prices.size).toBe(2);
    expect(rankOf(catalog, "constructor")).toBe(Number.NEGATIVE_INFINITY);
  });

  it("resolves a multi-item subscription to its best-ranked known price", () => {
    expect(planForPrices(catalog, ["price_addon", "price_pro", "price_team"])).toEqual({
      plan: "team",
      priceId: "price_team",
    });
    expect(planForPrices(catalog, ["price_unknown"])).toBeNull();
    expect(planForPrices(catalog, [])).toBeNull();
  });
});

describe("deriveEntitlements", () => {
  it("grants features only for entitling statuses", () => {
    const entitled = SubscriptionStatuses.filter(
      (status) => deriveEntitlements(catalog, [sub({ status })], NOW).plan === "pro",
    );
    expect(entitled).toEqual(["trialing", "active", "past_due"]);
  });

  it("falls back to the default plan, and ignores unknown plans", () => {
    expect(deriveEntitlements(catalog, [], NOW)).toEqual({ plan: "free", entitlements: [] });
    expect(deriveEntitlements(catalog, [sub({ plan: null })], NOW).plan).toBe("free");
    expect(deriveEntitlements(catalog, [sub({ plan: "toString" })], NOW).plan).toBe("free");
  });

  it("bounds a cancelling subscription by its period end, and drops it once ended", () => {
    const cancelling = deriveEntitlements(catalog, [sub({ cancelAtPeriodEnd: true })], NOW);
    expect(cancelling.entitlements[0]).toMatchObject({ feature: "reports", expiresAt: later });
    const ended = deriveEntitlements(
      catalog,
      [sub({ cancelAtPeriodEnd: true, currentPeriodEnd: earlier })],
      NOW,
    );
    expect(ended).toEqual({ plan: "free", entitlements: [] });
  });

  it("takes the best plan and the longest-lasting source across subscriptions", () => {
    const derived = deriveEntitlements(
      catalog,
      [
        sub({ subscriptionId: "sub_pro" }),
        sub({ subscriptionId: "sub_team", plan: "team", cancelAtPeriodEnd: true }),
      ],
      NOW,
    );
    expect(derived.plan).toBe("team");
    expect(derived.entitlements).toEqual([
      { feature: "reports", sourceSubscriptionId: "sub_pro", expiresAt: null },
      { feature: "seats", sourceSubscriptionId: "sub_team", expiresAt: later },
      { feature: "sms", sourceSubscriptionId: "sub_pro", expiresAt: null },
    ]);
  });
});
