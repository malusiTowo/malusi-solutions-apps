import { createRequire } from "node:module";
import { defineConfig, devices } from "@playwright/test";
import { controlPort, mode, siteUrl } from "./e2e/support/deployment";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");

/** What each kind of deployment is given. The values are fake; the build is the real one. */
const environments = {
  live: {
    VERCEL_ENV: "production",
    // Set by mistake on purpose: production has to ignore it.
    SITE_PREVIEW_MODE: "1",
    NEXT_PUBLIC_SITE_URL: "https://malusi.test",
    DATABASE_URL: "postgresql://site:secret@ep-site.db.test/site",
    RESEND_API_KEY: "re_test",
    CONTACT_RECIPIENT_EMAIL: "leads@malusi.test",
    CONTACT_FROM_EMAIL: "Malusi Solutions <website@malusi.test>",
    CONTACT_HASH_SECRET: "e2e-only-secret-with-32-characters",
    CRON_SECRET: "e2e-only-cron-secret",
    TURNSTILE_SECRET_KEY: "test-secret",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "test-site-key",
    NEXT_PUBLIC_POSTHOG_KEY: "phc_test",
    NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  },
  /** No secrets at all, as on a private Vercel preview. The PostHog key is there to be ignored. */
  preview: {
    VERCEL_ENV: "preview",
    SITE_PREVIEW_MODE: "1",
    NEXT_PUBLIC_POSTHOG_KEY: "phc_test",
    NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  },
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: mode === "live" ? "live/*.spec.ts" : "preview/*.spec.ts",
  outputDir: `./test-results/${mode}`,
  // One server and one database are shared, and some tests break them on purpose.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: `playwright-report/${mode}` }]]
    : "list",
  use: { baseURL: siteUrl, trace: "retain-on-failure" },
  projects: [
    {
      name: "desktop",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
  ].map(({ name, use }) => ({
    name,
    use: { ...use, video: { mode: "on" as const, size: use.viewport } },
  })),
  webServer: {
    command: [
      "vp run build",
      `node --import ./e2e/support/stand-ins.mjs ${next} start --port ${new URL(siteUrl).port}`,
    ].join(" && "),
    url: siteUrl,
    timeout: 300_000,
    stdout: "pipe",
    env: { ...environments[mode], E2E_CONTROL_PORT: String(controlPort) },
  },
});
