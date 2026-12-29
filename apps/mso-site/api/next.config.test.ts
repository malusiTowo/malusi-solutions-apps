import { afterEach, beforeEach, expect, it, vi } from "vitest";

const live = {
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://malusi.test",
  DATABASE_URL: "postgresql://user:pass@db.test/site",
  RESEND_API_KEY: "re_test",
  CONTACT_RECIPIENT_EMAIL: "leads@malusi.test",
  CONTACT_FROM_EMAIL: "Malusi Solutions <website@malusi.test>",
  CONTACT_HASH_SECRET: "a-secret-with-at-least-32-characters",
  CRON_SECRET: "a-cron-secret-value",
};

const loadConfig = (env: Record<string, string>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import("./next.config");
};

beforeEach(() => {
  vi.resetModules();
  for (const name of Object.keys(live)) vi.stubEnv(name, "");
});
afterEach(() => vi.unstubAllEnvs());

it("builds a preview without a single secret", async () => {
  await expect(
    loadConfig({ VERCEL_ENV: "preview", SITE_PREVIEW_MODE: "1" }),
  ).resolves.toHaveProperty("default");
});

it("builds production once everything is configured", async () => {
  await expect(loadConfig(live)).resolves.toHaveProperty("default");
});

it.each(Object.keys(live).filter((name) => name !== "VERCEL_ENV"))(
  "stops a production build without %s, whatever the preview and skip flags say",
  async (missing) => {
    await expect(
      loadConfig({ ...live, [missing]: "", SITE_PREVIEW_MODE: "1", SKIP_ENV_VALIDATION: "1" }),
    ).rejects.toThrow(missing);
  },
);
