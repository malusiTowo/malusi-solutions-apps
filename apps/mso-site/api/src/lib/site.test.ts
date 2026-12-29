import { afterEach, beforeEach, expect, it, vi } from "vitest";

const load = async (env: Record<string, string>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import("./site");
};

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

it.each([
  [true, { VERCEL_ENV: "production" }],
  [true, { VERCEL_ENV: "production", SITE_PREVIEW_MODE: "1" }],
  [true, { VERCEL_ENV: "preview", SITE_PREVIEW_LIVE_SERVICES: "1" }],
  [false, { VERCEL_ENV: "preview" }],
  [false, { VERCEL_ENV: "preview", SITE_PREVIEW_MODE: "1" }],
  [false, { VERCEL_ENV: "preview", SITE_PREVIEW_MODE: "1", SITE_PREVIEW_LIVE_SERVICES: "1" }],
])("offers analytics: %j, for a deployment with a PostHog key and %j", async (offered, env) => {
  const site = await load({ ...env, NEXT_PUBLIC_POSTHOG_KEY: "phc_test" });
  expect(site.analyticsAvailable).toBe(offered);
});

it("offers no analytics without a key", async () => {
  const site = await load({ VERCEL_ENV: "production", NEXT_PUBLIC_POSTHOG_KEY: "" });
  expect(site.analyticsAvailable).toBe(false);
});
