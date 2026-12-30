import { afterEach, beforeEach, expect, it, vi } from "vitest";

const posthog = {
  opt_out_capturing: vi.fn(),
  opt_in_capturing: vi.fn(),
  has_opted_out_capturing: vi.fn(() => false),
};
const capture = vi.fn();
const initWebAnalytics = vi.fn(() => ({ capture }));
vi.mock("@repo/analytics/web", () => ({ initWebAnalytics, posthog }));

const load = (deployment: string, key = "phc_test") => {
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", deployment);
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", key);
  return import("./analytics");
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

it.each([
  ["preview", "phc_test"],
  ["", "phc_test"],
  ["production", ""],
])("stays off on %j with key %j, even after a yes", async (deployment, key) => {
  const { analytics, analyticsAvailable, applyChoice } = await load(deployment, key);
  await applyChoice("granted");
  analytics().capture("page_viewed", { path: "/" });
  expect(analyticsAvailable).toBe(false);
  expect(initWebAnalytics).not.toHaveBeenCalled();
});

it("loads nothing on production before a yes", async () => {
  const { analytics, applyChoice } = await load("production");
  for (const choice of [null, "denied"] as const) await applyChoice(choice);
  analytics().capture("page_viewed", { path: "/" });
  expect(initWebAnalytics).not.toHaveBeenCalled();
});

it("counts after a yes, and stops at once when it is withdrawn", async () => {
  const { analytics, applyChoice } = await load("production");
  await applyChoice("granted");
  analytics().capture("page_viewed", { path: "/" });
  expect(capture).toHaveBeenCalledTimes(1);
  await applyChoice("denied");
  analytics().capture("page_viewed", { path: "/films" });
  expect(capture).toHaveBeenCalledTimes(1);
  expect(posthog.opt_out_capturing).toHaveBeenCalled();
});

it("does not start when the answer changes while the library loads", async () => {
  const { applyChoice } = await load("production");
  await Promise.all([applyChoice("granted"), applyChoice("denied")]);
  expect(initWebAnalytics).not.toHaveBeenCalled();
});
