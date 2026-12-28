import { Either } from "effect";
import { describe, expect, it } from "vitest";
import { makeBillingConfig, makeSessionLimiter, resolveRedirect } from "./config";
import { PaymentsError, toPaymentsError } from "./errors";
import { Stripe } from "./stripe";

const config = makeBillingConfig({
  appUrl: "https://habitual.app",
  portalReturnUrl: "https://habitual.app/settings/billing",
});

describe("resolveRedirect", () => {
  it("defaults under the app URL, or to an explicit fallback URL", () => {
    expect(resolveRedirect(config, undefined, "/account?billing=success")).toEqual(
      Either.right("https://habitual.app/account?billing=success"),
    );
    expect(resolveRedirect(config, "  ", "/account")).toEqual(
      Either.right("https://habitual.app/account"),
    );
    expect(resolveRedirect(config, null, new URL("https://habitual.app/x"))).toEqual(
      Either.right("https://habitual.app/x"),
    );
    expect(resolveRedirect(makeBillingConfig(), undefined, "/account")).toEqual(
      Either.left("no_app_url"),
    );
  });

  it("accepts only allow-listed origins", () => {
    expect(resolveRedirect(config, "https://habitual.app/done?x=1", "/")).toEqual(
      Either.right("https://habitual.app/done?x=1"),
    );
    for (const hostile of [
      "https://evil.example/phish",
      "https://habitual.app.evil.example/",
      "http://habitual.app/",
      "https://user:pass@habitual.app/",
      "javascript:alert(1)",
      "//evil.example",
      "/relative/path",
      "data:text/html,hi",
      `https://habitual.app/${"a".repeat(3000)}`,
    ]) {
      expect(resolveRedirect(config, hostile, "/")).toEqual(Either.left("invalid_redirect"));
    }
  });

  it("ignores unusable configured URLs instead of allowing them", () => {
    const odd = makeBillingConfig({ appUrl: "ftp://habitual.app", portalReturnUrl: "not a url" });
    expect(odd.allowedOrigins).toEqual([]);
  });
});

describe("session limiter", () => {
  it("allows `limit` per window per key, then resets", () => {
    const limiter = makeSessionLimiter({ limit: 2, windowMs: 1000 });
    expect([limiter.take("a", 0), limiter.take("a", 1), limiter.take("a", 2)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.take("b", 2)).toBe(true);
    expect(limiter.take("a", 1001)).toBe(true);
  });

  it("stays bounded under many keys", () => {
    const limiter = makeSessionLimiter({ limit: 1, maxKeys: 2 });
    limiter.take("a", 0);
    limiter.take("b", 0);
    limiter.take("c", 0);
    // "a" was evicted, so it starts a fresh window.
    expect(limiter.take("a", 1)).toBe(true);
  });
});

describe("PaymentsError", () => {
  const raw = { message: "No such customer: 'cus_secret'", statusCode: 404 };

  it("classifies Stripe's errors and never echoes their messages", () => {
    const cases = [
      [new Stripe.errors.StripeConnectionError({ message: "down" }), "connection", true],
      [
        new Stripe.errors.StripeRateLimitError({ message: "slow", statusCode: 429 }),
        "rate_limited",
        true,
      ],
      [new Stripe.errors.StripeIdempotencyError({ message: "reuse" }), "conflict", false],
      [new Stripe.errors.StripeInvalidRequestError(raw), "not_found", false],
      [
        new Stripe.errors.StripeInvalidRequestError({ ...raw, statusCode: 400 }),
        "invalid_request",
        false,
      ],
      [new Stripe.errors.StripeAPIError({ message: "oops", statusCode: 500 }), "provider", true],
      [
        new Stripe.errors.StripeAuthenticationError({ message: "bad key", statusCode: 401 }),
        "provider",
        false,
      ],
      [new Error("anything"), "provider", false],
    ] as const;
    for (const [cause, reason, retryable] of cases) {
      const error = toPaymentsError("op", cause);
      expect(error.reason).toBe(reason);
      expect(error.retryable).toBe(retryable);
      expect(error.message).not.toContain("cus_secret");
    }
  });

  it("prefers a public message written by the call site", () => {
    const error = new PaymentsError({
      reason: "conflict",
      detail: "x",
      publicMessage: "Already subscribed",
    });
    expect(error.message).toBe("Already subscribed");
  });
});
