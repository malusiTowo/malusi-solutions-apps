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

const services = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
  NEXT_PUBLIC_POSTHOG_KEY: "phc",
  NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  NEXT_PUBLIC_SENTRY_DSN: "https://abc@o1.ingest.sentry.io/2",
};

it.each([{ SITE_PREVIEW_MODE: "1" }, {}])(
  "blocks analytics and Turnstile on a preview with %j, whatever keys it has",
  (flags) => {
    const policy = headersFor({ ...services, ...flags, VERCEL_ENV: "preview" }).get(
      "Content-Security-Policy",
    );
    expect(policy).not.toContain("posthog");
    expect(policy).not.toContain("cloudflare");
  },
);

it("allows exactly the services in use", () => {
  const policy = headersFor({ ...services, VERCEL_ENV: "production" }).get(
    "Content-Security-Policy",
  );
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
