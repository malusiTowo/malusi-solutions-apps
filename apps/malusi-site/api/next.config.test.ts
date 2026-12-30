import { siteContentSource } from "@malusi-site/core/content/data";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const DATA = "@malusi-site/core/content/data";

const loadConfig = (env: Record<string, string>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import("./next.config");
};
const withContent = (change: object) =>
  vi.doMock(DATA, () => ({ siteContentSource: { ...siteContentSource, ...change } }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
});
afterEach(() => {
  vi.doUnmock(DATA);
  vi.unstubAllEnvs();
});

it("builds a preview with nothing configured", async () => {
  await expect(loadConfig({ VERCEL_ENV: "preview" })).resolves.toHaveProperty("default");
});

it("stops a production build without a real address, even when validation is skipped", async () => {
  await expect(loadConfig({ VERCEL_ENV: "production", SKIP_ENV_VALIDATION: "1" })).rejects.toThrow(
    "NEXT_PUBLIC_SITE_URL",
  );
});

it("stops any build on invalid content, even when validation is skipped", async () => {
  withContent({ categories: [{ slug: "Not A Slug" }] });
  await expect(loadConfig({ SKIP_ENV_VALIDATION: "1" })).rejects.toThrow("categories.0.slug");
});

it("stops any build on a picture that isn't there", async () => {
  const [item] = siteContentSource.items;
  const image = { kind: "asset", src: "/not-there.jpg", alt: "Any", aspect: "1:1" };
  withContent({ items: [{ ...item, image }] });
  await expect(loadConfig({})).rejects.toThrow("/not-there.jpg is not in public/");
});

it("tells browser code which deployment it is on, and says nothing when unsure", async () => {
  const { default: unset } = await loadConfig({});
  expect(unset).toHaveProperty("env.NEXT_PUBLIC_VERCEL_ENV", "");
  vi.resetModules();
  const { default: preview } = await loadConfig({ VERCEL_ENV: "preview" });
  expect(preview).toHaveProperty("env.NEXT_PUBLIC_VERCEL_ENV", "preview");
});
