import { describe, expect, it } from "vitest";
import { isProduction, resolveSiteUrl } from "./deployment";

const placeholder = "https://domain-to-be-supplied.invalid";

describe("isProduction", () => {
  it.each([undefined, "", "preview", "development", "Production", " production"])(
    "treats %j as not the public site",
    (value) => expect(isProduction({ VERCEL_ENV: value })).toBe(false),
  );

  it("needs VERCEL_ENV, not NODE_ENV", () => {
    expect(isProduction({ NODE_ENV: "production" })).toBe(false);
    expect(isProduction({ VERCEL_ENV: "production" })).toBe(true);
  });
});

describe("resolveSiteUrl", () => {
  const production = { VERCEL_ENV: "production" };

  it("prefers the environment over the content", () => {
    const env = { NEXT_PUBLIC_SITE_URL: "https://env.test" };
    expect(resolveSiteUrl(env, "https://content.test").host).toBe("env.test");
    expect(resolveSiteUrl({}, "https://content.test").host).toBe("content.test");
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: " " }, "https://content.test").host).toBe(
      "content.test",
    );
  });

  it("refuses a production build without a real address", () => {
    expect(() => resolveSiteUrl(production, placeholder)).toThrow("real address");
    expect(resolveSiteUrl({}, placeholder).host).toContain(".invalid");
    expect(resolveSiteUrl(production, "https://content.test").host).toBe("content.test");
  });

  it.each(["malusi.test", "http://malusi.test", "https://malusi.test/home", "javascript:0"])(
    "refuses %s anywhere",
    (value) =>
      expect(() => resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: value }, placeholder)).toThrow(
        "NEXT_PUBLIC_SITE_URL",
      ),
  );
});
