import type { DeploymentEnv } from "@mso-site/core/deployment";
import { expect, it } from "vitest";
import { responseHeaders } from "./response-headers";

const headersFor = (env: DeploymentEnv) =>
  new Map(responseHeaders(env).map(({ key, value }) => [key, value]));

it("keeps everything but production out of search results", () => {
  expect(headersFor({ VERCEL_ENV: "production" }).has("X-Robots-Tag")).toBe(false);
  for (const env of [{}, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }]) {
    expect(headersFor(env).get("X-Robots-Tag")).toBe("noindex, nofollow");
  }
});

it("allows no third party until one is configured", () => {
  const policy = headersFor({ VERCEL_ENV: "production" }).get("Content-Security-Policy");
  expect(policy).not.toContain("http");
  expect(policy).not.toContain("unsafe-eval");
  expect(policy).toContain("frame-src 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
});

it("allows exactly the services in use", () => {
  const policy = headersFor({
    VERCEL_ENV: "production",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
    NEXT_PUBLIC_POSTHOG_KEY: "phc",
    NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
    NEXT_PUBLIC_SENTRY_DSN: "https://abc@o1.ingest.sentry.io/2",
  }).get("Content-Security-Policy");
  const hosts = new Set(policy?.match(/https:\/\/[^\s;]+/g));
  expect(hosts).toEqual(
    new Set([
      "https://challenges.cloudflare.com",
      "https://eu.i.posthog.com",
      "https://eu-assets.i.posthog.com",
      "https://o1.ingest.sentry.io",
    ]),
  );
});
