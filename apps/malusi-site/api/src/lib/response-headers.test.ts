import { describe, expect, it } from "vitest";
import { responseHeaders } from "./response-headers";

const headers = (env: Record<string, string>) =>
  Object.fromEntries(responseHeaders(env).map(({ key, value }) => [key, value]));
const policy = (env: Record<string, string>) => headers(env)["Content-Security-Policy"] ?? "";

const services = {
  NEXT_PUBLIC_POSTHOG_KEY: "phc_test",
  NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.sentry.io/1",
};

describe("responseHeaders", () => {
  it.each<Record<string, string>>([{}, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }])(
    "keeps %j out of search indexes",
    (env) => expect(headers(env)["X-Robots-Tag"]).toBe("noindex, nofollow"),
  );

  it("lets production be indexed", () => {
    expect(headers({ VERCEL_ENV: "production" })).not.toHaveProperty("X-Robots-Tag");
  });

  it("allows no other site when no service is configured", () => {
    expect(policy({ VERCEL_ENV: "production" })).not.toContain("http");
    expect(policy({ VERCEL_ENV: "production" })).toContain("frame-ancestors 'none'");
  });

  it("allows PostHog on production only, and Sentry wherever it is set", () => {
    const production = policy({ ...services, VERCEL_ENV: "production" });
    expect(production).toContain("https://eu.i.posthog.com https://eu-assets.i.posthog.com");
    expect(production).toContain("https://o1.ingest.sentry.io");
    const preview = policy({ ...services, VERCEL_ENV: "preview" });
    expect(preview).not.toContain("posthog");
    expect(preview).toContain("https://o1.ingest.sentry.io");
  });

  it("never puts the Sentry key in the policy, or eval outside development", () => {
    expect(policy({ ...services, VERCEL_ENV: "production" })).not.toContain("key@");
    expect(policy({ NODE_ENV: "production" })).not.toContain("unsafe-eval");
    expect(policy({ NODE_ENV: "development" })).toContain("unsafe-eval");
  });

  it("ignores an address it cannot read", () => {
    expect(policy({ NEXT_PUBLIC_SENTRY_DSN: "nonsense; script-src *" })).not.toContain("nonsense");
  });
});
