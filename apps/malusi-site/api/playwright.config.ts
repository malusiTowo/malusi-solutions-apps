import { createRequire } from "node:module";
import { defineConfig, devices } from "@playwright/test";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const mode = process.env.E2E_MODE === "preview" ? "preview" : "live";
const baseURL = "http://localhost:3101";

/** Fake services, set in both modes so that a preview has something to ignore. */
const services = {
  NEXT_PUBLIC_SITE_URL: "https://malusi.test",
  NEXT_PUBLIC_POSTHOG_KEY: "phc_test",
  NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  NEXT_PUBLIC_SENTRY_DSN: "https://public@sentry.malusi.test/1",
};

/** Runs against the real production build, as Vercel would build it for each deployment. */
export default defineConfig({
  testDir: `./e2e/${mode}`,
  outputDir: `./test-results/${mode}`,
  // Without a graphics card, recording the sleeves as they turn is slow work.
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: `playwright-report/${mode}` }]]
    : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    // Set to watch along, or to record at a pace people can follow.
    launchOptions: { slowMo: Number(process.env.E2E_SLOW_MO ?? 0) },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ].map(({ name, use }) => ({
    name,
    use: { ...use, video: { mode: "on" as const, size: use.viewport } },
  })),
  webServer: {
    command: `node ${next} build && node ${next} start --port ${new URL(baseURL).port}`,
    url: baseURL,
    timeout: 300_000,
    stdout: "pipe",
    env: { ...services, VERCEL_ENV: mode === "live" ? "production" : "preview" },
  },
});
